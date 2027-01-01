import { PGlite, types } from '@electric-sql/pglite'
import type { Banco, Consulta } from './banco.ts'
import preparo from './demo.sql?raw'
import { semear } from './exemplo.ts'

// As mesmas migrações que vão para a nuvem.
const migracoes = import.meta.glob<string>('../../supabase/migrations/*.sql', {
  query: '?raw', import: 'default', eager: true,
})
const NOME = 'controle-pneus-demo'

const criar = (dir?: string) =>
  PGlite.create({ dataDir: dir, parsers: { [types.NUMERIC]: Number, [types.DATE]: (v: string) => v } })

export async function abrirDemo(): Promise<Banco> {
  let pg: PGlite
  try {
    pg = await criar(`idb://${NOME}`)
  } catch {
    pg = await criar() // navegador sem armazenamento: vale só até fechar a aba
  }
  const banco: Banco = {
    async ler<T>(tabela: string, c: Consulta = {}) {
      const v: unknown[] = []
      const onde = [
        ...Object.entries(c.igual ?? {}).map(([k, x]) => `${k} = $${v.push(x)}`),
        ...Object.entries(c.contem ?? {}).map(([k, x]) => `$${v.push(x)} = any(${k})`),
      ]
      const ordem = (c.ordem ?? [['id', 'asc']]).map((o) => o.join(' ')).join(', ')
      const r = await pg.query<T>(
        `select * from ${tabela} ${onde.length ? 'where ' + onde.join(' and ') : ''} order by ${ordem} ${c.limite ? 'limit ' + c.limite : ''}`, v)
      return r.rows
    },
    async chamar<T>(funcao: string, p: object) {
      const r = await pg.query<{ r: T }>(`select public.${funcao}($1::jsonb) as r`, [JSON.stringify(p)])
      return r.rows[0]!.r
    },
    async atualizar(tabela, id, valores) {
      const k = Object.keys(valores)
      await pg.query(`update ${tabela} set ${k.map((c, i) => `${c} = $${i + 2}`).join(', ')} where id = $1`, [id, ...Object.values(valores)])
    },
  }

  // Guarda o que já rodou, para atualizar demonstrações abertas antes sem perder os dados.
  const nomes = Object.keys(migracoes).sort()
  const { rows: [antes] } = await pg.query<{ base: boolean; registro: boolean }>(
    `select to_regclass('public.movimentacoes') is not null as base, to_regclass('auth.migracoes_demo') is not null as registro`)
  // As primeiras demonstrações não tinham registro: elas pararam na quarta migração.
  const feitas = !antes!.base ? 0 : !antes!.registro ? 4
    : (await pg.query<{ n: number }>('select n from auth.migracoes_demo')).rows[0]!.n
  const registrar = `create table if not exists auth.migracoes_demo (n int);
    delete from auth.migracoes_demo; insert into auth.migracoes_demo values (${nomes.length});`
  const pendentes = nomes.slice(feitas).map((k) => migracoes[k])
  if (antes!.base) {
    if (pendentes.length) await pg.exec(`begin;${pendentes.join('\n')}\n${registrar}\ncommit;`)
  } else {
    const passos = [preparo, ...pendentes, registrar]
    passos.push(`insert into auth.users (id, email, raw_user_meta_data)
      values ('00000000-0000-0000-0000-000000000001', 'joao@demo', '{"nome":"João"}');`)
    await pg.exec(`begin;${passos.join('\n')}\ncommit;`)
    await semear(banco)
  }
  apagarTudo = async () => {
    await pg.exec(`truncate movimentacao_itens, movimentacoes, pneus, engates, posicoes, implementos, motoristas restart identity cascade`)
  }
  return banco
}

export let apagarTudo = async () => {}

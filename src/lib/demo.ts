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

  const pronto = await pg.query<{ ok: boolean }>(`select to_regclass('public.movimentacoes') is not null as ok`)
  if (!pronto.rows[0]!.ok) {
    const passos = [preparo, ...Object.keys(migracoes).sort().map((k) => migracoes[k])]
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

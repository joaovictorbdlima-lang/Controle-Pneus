import { readFileSync, readdirSync } from 'node:fs'
import { PGlite, types } from '@electric-sql/pglite'
import { beforeEach, expect, test } from 'vitest'

const ADMIN = '00000000-0000-0000-0000-000000000001'
const OUTRO = '00000000-0000-0000-0000-000000000002'
const dir = 'supabase/migrations/'
const sql = [
  readFileSync('src/lib/demo.sql', 'utf8'),
  ...readdirSync(dir).sort().map((f) => readFileSync(dir + f, 'utf8')),
  `insert into auth.users (id, email) values ('${ADMIN}', 'joao@teste'), ('${OUTRO}', 'outro@teste');`,
].join('\n')

let db: PGlite
const rpc = async <T = number>(fn: string, p: object) =>
  (await db.query<{ r: T }>(`select public.${fn}($1::jsonb) as r`, [JSON.stringify(p)])).rows[0]!.r
const linhas = async (q: string, v: unknown[] = []) => (await db.query<any>(q, v)).rows
const pneu = async (id: number) => (await linhas('select * from v_pneus where id = $1', [id]))[0]
const pos = async (impl: number, codigo: string) =>
  (await linhas('select id from posicoes where implemento_id = $1 and codigo = $2', [impl, codigo]))[0]!.id as number

const carreta = { tipo: 'carreta', placa: 'abc-1d23', modelo: 'Tanque', disposicao: '4 eixos',
  eixos: ['duplo', 'duplo', 'duplo', 'duplo'], estepes: ['liso', 'borrachudo'] }
const cavalo = { tipo: 'cavalo', placa: 'XYZ1234', modelo: 'R 450', km_atual: 5000, disposicao: '6x2',
  eixos: ['simples', 'duplo', 'duplo'], estepes: ['liso'], motorista: 'Carlos' }
const novo = (fogo: string, extra = {}) =>
  ({ marca: 'Michelin', vida: 1, sulco: 15, fogo, data: '2026-01-10', vistoriador: 'João', ...extra })
const mov = (tipo: string, implemento_id: number, itens: object[], extra = {}) =>
  rpc('registrar_movimentacao', { tipo, implemento_id, data: '2026-02-01', km: 2000, vistoriador: 'João', itens, ...extra })

beforeEach(async () => {
  db = new PGlite({ parsers: { [types.NUMERIC]: Number, [types.DATE]: (v: string) => v } })
  await db.exec(sql)
  // Tudo roda como o usuário logado, com as regras de acesso valendo.
  await db.exec('set role authenticated')
}, 60_000)

test('carreta de 4 eixos duplos gera 16 pneus + estepe liso + estepe borrachudo', async () => {
  const id = await rpc('salvar_implemento', carreta)
  const p = await linhas('select * from posicoes where implemento_id = $1 order by ordem', [id])
  expect(p).toHaveLength(18)
  expect(p.slice(0, 4).map((x) => x.codigo)).toEqual(['1EE', '1EI', '1DI', '1DE'])
  expect(p.slice(16).map((x) => x.nome)).toEqual(['Estepe liso', 'Estepe borrachudo'])
})

test('cavalo guarda motorista, valida placa e não repete placa', async () => {
  const id = await rpc('salvar_implemento', cavalo)
  const [i] = await linhas('select * from v_implementos where id = $1', [id])
  expect(i).toMatchObject({ motorista: 'Carlos', placa: 'XYZ1234', total_posicoes: 11, total_pneus: 0 })
  await expect(rpc('salvar_implemento', { ...cavalo, modelo: 'outro' })).rejects.toThrow(/placa_unica/)
  await expect(rpc('salvar_implemento', { ...cavalo, placa: '12' })).rejects.toThrow(/placa_valida/)
})

test('disposição pode mudar enquanto não houver pneu nas posições que saem', async () => {
  const id = await rpc('salvar_implemento', carreta)
  await rpc('cadastrar_pneu', novo('1', { posicao_id: await pos(id, '4EE') }))
  await rpc('salvar_implemento', { ...carreta, id, estepes: ['liso'] })
  expect(await linhas('select 1 from posicoes where implemento_id = $1', [id])).toHaveLength(17)
  await expect(rpc('salvar_implemento', { ...carreta, id, eixos: ['duplo', 'duplo', 'duplo'] })).rejects.toThrow(/disposição/)
})

test('carreta troca de cavalo e mantém o histórico de engates', async () => {
  const r = await rpc('salvar_implemento', carreta)
  const a = await rpc('salvar_implemento', cavalo)
  const b = await rpc('salvar_implemento', { ...cavalo, placa: 'XYZ9999' })
  await rpc('engatar', { cavalo_id: a, carreta_id: r, data: '2026-01-01' })
  await rpc('engatar', { cavalo_id: b, carreta_id: r, data: '2026-02-01', km_cavalo: 6000 })
  const e = await linhas('select * from v_engates order by id')
  expect(e.map((x) => [x.cavalo_id, x.desengatado_em])).toEqual([[a, '2026-02-01'], [b, null]])
  // Bitrem: segunda carreta só fica junto se pedido.
  const r2 = await rpc('salvar_implemento', { ...carreta, placa: 'BBB1B11' })
  await rpc('engatar', { cavalo_id: b, carreta_id: r2, data: '2026-02-02', manter_atuais: true })
  expect((await linhas('select engatados from v_implementos where id = $1', [b]))[0].engatados).toHaveLength(2)
  await expect(rpc('engatar', { cavalo_id: a, carreta_id: r, data: '2026-01-15' })).rejects.toThrow(/posterior/)
})

test('km do cavalo fica guardado no começo e no fim de cada engate', async () => {
  const r = await rpc('salvar_implemento', carreta)
  const a = await rpc('salvar_implemento', cavalo) // 5000 km
  const b = await rpc('salvar_implemento', { ...cavalo, placa: 'XYZ9999' })
  const r2 = await rpc('salvar_implemento', { ...carreta, placa: 'BBB1B11' })
  await rpc('engatar', { cavalo_id: a, carreta_id: r, data: '2026-01-01', km_cavalo: 5000 })
  const troca = { cavalo_id: b, carreta_id: r, data: '2026-02-01', km_cavalo: 6000 }
  await expect(rpc('engatar', { ...troca, km_cavalo_anterior: 4000 })).rejects.toThrow(/menor/)
  await rpc('engatar', { ...troca, km_cavalo_anterior: 7000 })
  await rpc('engatar', { cavalo_id: b, carreta_id: r2, data: '2026-03-01', km_cavalo: 6500 })
  const [ultimo] = await linhas('select id from engates where desengatado_em is null')
  await expect(rpc('desengatar', { engate_id: ultimo.id, data: '2026-04-01', km_cavalo: 6400 })).rejects.toThrow(/menor/)
  await rpc('desengatar', { engate_id: ultimo.id, data: '2026-04-01', km_cavalo: 8000 })
  expect((await linhas('select * from v_engates order by id')).map((x) => [x.km_cavalo, x.km_cavalo_fim])).toEqual([[5000, 7000], [6000, 6500], [6500, 8000]])
  expect((await linhas('select km_atual from implementos where id in ($1, $2) order by id', [a, b])).map((x) => x.km_atual)).toEqual([7000, 8000])
})

test('mapa: um pneu por posição, fogo único e correção do sulco antes de movimentar', async () => {
  const id = await rpc('salvar_implemento', carreta)
  const p = await pos(id, '1EE')
  const t = await rpc('cadastrar_pneu', novo('f1', { posicao_id: p, vida: 2, banda: 'Vipal', serie: 'W19 1E2 874EYA' }))
  expect(await pneu(t)).toMatchObject({ fogo: 'F1', banda: 'Vipal', serie: 'W19 1E2 874EYA', posicao_codigo: '1EE', situacao: 'montado', movimentado: false })
  await expect(rpc('cadastrar_pneu', novo('f2', { posicao_id: p }))).rejects.toThrow(/Já existe/)
  await expect(rpc('cadastrar_pneu', novo('F1'))).rejects.toThrow(/fogo/)
  await rpc('editar_pneu', { ...novo('f1'), id: t, sulco: 9 })
  expect(await pneu(t)).toMatchObject({ sulco_atual: 9, banda: null })
  await rpc('excluir_pneu', { id: t })
  expect(await linhas('select 1 from movimentacoes')).toHaveLength(0)
  await rpc('cadastrar_pneu', novo('f1', { posicao_id: p }))
})

test('entrada, medição, rodízio, troca e saída formam o histórico e podem ser desfeitos', async () => {
  const id = await rpc('salvar_implemento', carreta)
  const [p1, p2, p3] = [await pos(id, '1EE'), await pos(id, '1DE'), await pos(id, 'EL1')]
  const a = await rpc('cadastrar_pneu', novo('A', { posicao_id: p1 }))
  const b = await rpc('cadastrar_pneu', novo('B', { posicao_id: p2 }))
  const c = await rpc('cadastrar_pneu', novo('C'))

  await mov('medicao', id, [{ pneu_id: a, sulco: 10.5 }, { pneu_id: b, sulco: 4 }])
  expect((await pneu(a)).sulco_atual).toBe(10.5)
  await mov('rodizio', id, [{ pneu_id: a, destino_posicao_id: p2 }, { pneu_id: b, destino_posicao_id: p1 }], { km: 2100, data: '2026-02-02' })
  expect((await pneu(a)).posicao_codigo).toBe('1DE')
  await mov('entrada', id, [{ pneu_id: c, destino_posicao_id: p3 }], { km: 2200, data: '2026-02-03' })
  await mov('saida', id, [{ pneu_id: c, destino_situacao: 'estoque' }], { km: 2200, data: '2026-02-03' })
  const troca = await mov('troca', id, [
    { pneu_id: b, destino_situacao: 'recapagem', sulco: 3 }, { pneu_id: c, destino_posicao_id: p1 },
  ], { km: 2300, data: '2026-02-04' })
  expect(await pneu(b)).toMatchObject({ situacao: 'recapagem', sulco_atual: 3, implemento_id: null })
  expect((await linhas('select km from v_movimentacoes where id = $1', [troca]))[0].km).toBeNull()

  const h = await linhas('select tipo, itens from v_movimentacoes where $1 = any(pneu_ids) order by id', [b])
  expect(h.map((x) => x.tipo)).toEqual(['cadastro', 'medicao', 'rodizio', 'troca'])
  expect(h[2].itens.find((x: any) => x.pneu_id === b)).toMatchObject({ origem: 'Eixo 1 · direito externo', destino: 'Eixo 1 · esquerdo externo' })

  await expect(rpc('desfazer_movimentacao', { id: troca - 3 })).rejects.toThrow(/mais novas/)
  await rpc('desfazer_movimentacao', { id: troca })
  expect(await pneu(b)).toMatchObject({ situacao: 'montado', posicao_codigo: '1EE', sulco_atual: 4 })
})

test('recapagem soma uma vida, troca a banda e pode ser desfeita', async () => {
  const t = await rpc('cadastrar_pneu', novo('A'))
  const s = { pneu_id: t, vistoriador: 'João', data: '2026-03-01' }
  await rpc('mudar_situacao_pneu', { ...s, situacao: 'recapagem' })
  const volta = await rpc('mudar_situacao_pneu', { ...s, situacao: 'estoque', recapado: true, banda: 'Bandag', sulco: 18 })
  expect(await pneu(t)).toMatchObject({ vida: 2, banda: 'Bandag', sulco_atual: 18, situacao: 'estoque' })
  await rpc('desfazer_movimentacao', { id: volta })
  expect(await pneu(t)).toMatchObject({ vida: 1, banda: null, sulco_atual: 15, situacao: 'recapagem' })
})

test('recusa movimentações incoerentes', async () => {
  const id = await rpc('salvar_implemento', carreta)
  const [p1, p2] = [await pos(id, '1EE'), await pos(id, '1DE')]
  const a = await rpc('cadastrar_pneu', novo('A', { posicao_id: p1 }))
  await rpc('cadastrar_pneu', novo('B', { posicao_id: p2 }))
  const c = await rpc('cadastrar_pneu', novo('C'))
  await expect(mov('entrada', id, [{ pneu_id: c, destino_posicao_id: p1 }])).rejects.toThrow(/ocupada/)
  await expect(mov('rodizio', id, [{ pneu_id: a, destino_posicao_id: p2 }])).rejects.toThrow(/ocupada/)
  await expect(mov('saida', id, [{ pneu_id: a, destino_posicao_id: p1 }])).rejects.toThrow(/não combinam/)
  await expect(mov('troca', id, [{ pneu_id: a, destino_situacao: 'estoque' }, { pneu_id: c, destino_posicao_id: await pos(id, '2EE') }])).rejects.toThrow(/não combinam/)
  await expect(mov('medicao', id, [{ pneu_id: a, sulco: 9 }], { data: '2026-01-05' })).rejects.toThrow(/10\/01\/2026/)
  await expect(mov('medicao', id, [{ pneu_id: a, sulco: 9 }], { data: '2999-01-01' })).rejects.toThrow(/futuro/)
  await mov('medicao', id, [{ pneu_id: a, sulco: 9 }])
  await mov('saida', id, [{ pneu_id: a, destino_situacao: 'descartado' }], { data: '2026-03-01', km: 2500 })
  await expect(rpc('cadastrar_pneu', novo('D', { posicao_id: p1 }))).rejects.toThrow(/entrada/)
  await expect(mov('entrada', id, [{ pneu_id: a, destino_posicao_id: p1 }], { data: '2026-03-02', km: 2500 })).rejects.toThrow(/estoque/)
})

test('km só no cavalo: obrigatório, coerente entre datas e restaurado ao desfazer', async () => {
  const id = await rpc('salvar_implemento', cavalo)
  const kmAtual = async (x: number) => (await linhas('select km_atual from implementos where id = $1', [x]))[0].km_atual
  const a = await rpc('cadastrar_pneu', novo('A', { posicao_id: await pos(id, '1E') }))
  const b = await rpc('cadastrar_pneu', novo('B', { posicao_id: await pos(id, '1D') }))
  await expect(mov('medicao', id, [{ pneu_id: a, sulco: 9 }], { km: null })).rejects.toThrow(/quilometragem/)
  const m = await mov('medicao', id, [{ pneu_id: a, sulco: 9 }], { km: 6000 })
  expect(await kmAtual(id)).toBe(6000)
  await expect(mov('medicao', id, [{ pneu_id: b, sulco: 9 }], { data: '2026-03-01', km: 5500 })).rejects.toThrow(/quilometragem/)
  await rpc('desfazer_movimentacao', { id: m })
  expect(await kmAtual(id)).toBe(5000)

  const r = await rpc('salvar_implemento', { ...carreta, km_atual: 999 })
  const c = await rpc('cadastrar_pneu', novo('C', { posicao_id: await pos(r, '1EE') }))
  await mov('medicao', r, [{ pneu_id: c, sulco: 9 }], { km: null })
  expect(await kmAtual(r)).toBeNull()
})

test('só o administrador ativo lê e grava; visitante não acessa nada', async () => {
  await rpc('salvar_implemento', cavalo)
  await db.exec(`set app.usuario = '${OUTRO}'`)
  expect(await linhas('select * from v_implementos')).toHaveLength(0)
  expect(await linhas('select papel, ativo from perfis')).toEqual([{ papel: 'motorista', ativo: false }])
  await expect(rpc('salvar_implemento', carreta)).rejects.toThrow(/row-level security/)
  await db.exec(`update perfis set papel = 'admin', ativo = true`)
  expect((await linhas('select ativo from perfis'))[0].ativo).toBe(false)
  await db.exec('set role anon')
  await expect(linhas('select * from v_implementos')).rejects.toThrow(/permission denied/)
  await expect(rpc('salvar_implemento', carreta)).rejects.toThrow(/permission denied/)
})

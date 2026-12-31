import type { Configuracao, Situacao, TipoMov } from './tipos.ts'

const nf = new Intl.NumberFormat('pt-BR')
export const numero = (n: number) => nf.format(n)
export const km = (n: number | null) => (n == null ? '–' : `${nf.format(n)} km`)
export const mm = (n: number | null) => (n == null ? '–' : n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
export const data = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
export const hoje = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** ABC1234 vira ABC-1234; placa Mercosul (ABC1D23) fica como está. */
export const placa = (p: string) => (/^[A-Z]{3}\d{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p)
export const vida = (v: number) => (v === 1 ? '1ª vida (novo)' : `${v}ª vida (${v - 1}ª recapagem)`)
export const nomePneu = (p: { marca: string; modelo: string | null }) => [p.marca, p.modelo].filter(Boolean).join(' ')
export const idPneu = (p: { fogo: string | null; serie: string | null; id?: number; pneu_id?: number }) =>
  p.fogo ? `Fogo ${p.fogo}` : p.serie ? `Série ${p.serie}` : `Sem fogo (nº ${p.id ?? p.pneu_id})`

/** Aceita "8,5" e "8.5". Vazio vira null; texto inválido vira NaN. */
export const lerDecimal = (t: string) => {
  const s = t.trim().replace(',', '.')
  return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN
}
/** Aceita "123.456". Vazio vira null; texto inválido vira NaN. */
export const lerInteiro = (t: string) => {
  const s = t.trim().replace(/[.\s]/g, '')
  return s === '' ? null : /^\d+$/.test(s) ? Number(s) : NaN
}

export type Nivel = 'ok' | 'alerta' | 'critico'
export const nivel = (sulco: number, c: Configuracao): Nivel =>
  sulco <= c.sulco_critico ? 'critico' : sulco <= c.sulco_alerta ? 'alerta' : 'ok'

export const SITUACAO: Record<Situacao, string> = {
  montado: 'Montado', estoque: 'Estoque', recapagem: 'Recapagem', descartado: 'Descartado',
}
export const TIPO_MOV: Record<TipoMov, string> = {
  cadastro: 'Cadastro no mapa', entrada: 'Entrada', saida: 'Saída', rodizio: 'Rodízio',
  troca: 'Troca', medicao: 'Medição de sulco', situacao: 'Fora do veículo',
}

const RESTRICOES: Record<string, string> = {
  implementos_placa_unica: 'Já existe um implemento com esta placa.',
  implementos_placa_valida: 'Placa inválida. Use ABC-1234 ou ABC1D23.',
  pneus_fogo_unico: 'Já existe um pneu com este número de fogo.',
  pneus_posicao_unica: 'Já existe um pneu nesta posição.',
  engates_carreta_ativa: 'Esta carreta já está engatada.',
}
export function mensagemErro(e: unknown): string {
  const m = e && typeof e === 'object' && 'message' in e ? String(e.message) : String(e)
  for (const [k, v] of Object.entries(RESTRICOES)) if (m.includes(k)) return v
  if (/row-level security|permission denied/.test(m)) return 'Você não tem permissão para isso.'
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sem conexão. Nada foi salvo; tente de novo.'
  if (/violates (check|not-null) constraint|invalid input syntax|out of range|overflow/.test(m)) return 'Algum campo tem valor inválido. Confira e tente de novo.'
  return m
}

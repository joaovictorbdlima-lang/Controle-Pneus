// Porta única para os dados. Duas implementações com o mesmo SQL por trás:
// nuvem.ts (Supabase) e demo.ts (Postgres dentro do navegador).

export type Valor = string | number | boolean
export interface Consulta {
  igual?: Record<string, Valor>
  contem?: Record<string, number> // coluna do tipo lista contém o valor
  ordem?: [coluna: string, sentido: 'asc' | 'desc'][]
  limite?: number
}
export interface Banco {
  ler<T>(tabela: string, consulta?: Consulta): Promise<T[]>
  chamar<T = number>(funcao: string, p: object): Promise<T>
  atualizar(tabela: string, id: Valor, valores: Record<string, Valor>): Promise<void>
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_KEY as string | undefined
export const modoDemo = !url || !chave

let instancia: Promise<Banco> | undefined
export const banco = () =>
  (instancia ??= modoDemo
    ? import('./demo.ts').then((m) => m.abrirDemo())
    : import('./nuvem.ts').then((m) => m.bancoNuvem))

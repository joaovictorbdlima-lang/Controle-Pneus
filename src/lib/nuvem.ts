import { createClient } from '@supabase/supabase-js'
import type { Banco } from './banco.ts'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)
const LOTE = 1000 // o Supabase devolve no máximo 1000 linhas por vez

export const bancoNuvem: Banco = {
  async ler<T>(tabela: string, c: import('./banco.ts').Consulta = {}) {
    const tudo: T[] = []
    for (;;) {
      let q = supabase.from(tabela).select('*').match(c.igual ?? {})
      for (const [col, v] of Object.entries(c.contem ?? {})) q = q.contains(col, [v])
      let o = q.order(c.ordem?.[0]?.[0] ?? 'id', { ascending: c.ordem?.[0]?.[1] !== 'desc' })
      for (const [col, s] of c.ordem?.slice(1) ?? []) o = o.order(col, { ascending: s === 'asc' })
      const n = Math.min(LOTE, (c.limite ?? Infinity) - tudo.length)
      const { data, error } = await o.range(tudo.length, tudo.length + n - 1)
      if (error) throw error
      tudo.push(...(data as T[]))
      if (data.length < n || tudo.length >= (c.limite ?? Infinity)) return tudo
    }
  },
  async chamar<T>(funcao: string, p: object) {
    const { data, error } = await supabase.rpc(funcao, { p })
    if (error) throw error
    return data as T
  },
  async atualizar(tabela, id, valores) {
    const { data, error } = await supabase.from(tabela).update(valores).eq('id', id).select('id')
    if (error) throw error
    if (!data.length) throw new Error('Nada foi alterado. Confira se você ainda tem acesso.')
  },
}

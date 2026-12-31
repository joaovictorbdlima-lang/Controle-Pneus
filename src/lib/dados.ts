import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { banco, type Consulta } from './banco.ts'
import type { Configuracao, Engate, Implemento, Motorista, Movimentacao, Pneu, Posicao } from './tipos.ts'

export function useLer<T>(tabela: string, consulta?: Consulta) {
  return useQuery({
    queryKey: [tabela, consulta],
    queryFn: async () => (await banco()).ler<T>(tabela, consulta),
  })
}

export const useImplementos = () => useLer<Implemento>('v_implementos', { ordem: [['placa', 'asc']] })
export const useImplemento = (id: number) => useLer<Implemento>('v_implementos', { igual: { id } })
export const useMotoristas = () => useLer<Motorista>('motoristas', { ordem: [['nome', 'asc']] })
export const useEngates = (coluna: 'cavalo_id' | 'carreta_id', id: number) =>
  useLer<Engate>('v_engates', { igual: { [coluna]: id }, ordem: [['engatado_em', 'desc'], ['id', 'desc']] })
export const usePosicoes = (implemento_id: number) =>
  useLer<Posicao>('v_posicoes', { igual: { implemento_id }, ordem: [['ordem', 'asc']] })
export const usePneus = (igual?: Consulta['igual']) =>
  useLer<Pneu>('v_pneus', { igual, ordem: [['sulco_atual', 'asc'], ['id', 'asc']] })
export const useMovimentacoes = (filtro: Pick<Consulta, 'igual' | 'contem'>, limite: number) => {
  const c: Consulta = { ...filtro, ordem: [['data', 'desc'], ['id', 'desc']], limite }
  return useQuery({
    queryKey: ['v_movimentacoes', c],
    queryFn: async () => (await banco()).ler<Movimentacao>('v_movimentacoes', c),
    placeholderData: keepPreviousData,
  })
}
const PADRAO: Configuracao = { id: true, sulco_alerta: 5, sulco_critico: 3 }
export const useConfiguracao = () => useLer<Configuracao>('configuracoes').data?.[0] ?? PADRAO

/** Grava e recarrega tudo que estiver na tela. */
export function useGravar<P extends object, R = number>(funcao: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: P) => (await banco()).chamar<R>(funcao, p),
    // Sem esperar a recarga: ela pode desmontar o formulário antes de ele avisar que salvou.
    onSuccess: () => { void qc.invalidateQueries() },
  })
}

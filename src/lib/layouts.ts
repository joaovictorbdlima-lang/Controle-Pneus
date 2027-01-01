import type { Estepe, Rodado, TipoImplemento } from './tipos.ts'

const S: Rodado = 'simples'
const D: Rodado = 'duplo'
export interface Disposicao { nome: string; eixos: Rodado[] }

export const DISPOSICOES: Record<TipoImplemento, Disposicao[]> = {
  cavalo: [
    { nome: '4x2', eixos: [S, D] },
    { nome: '6x2', eixos: [S, D, D] },
    { nome: '6x4', eixos: [S, D, D] },
    { nome: '8x2', eixos: [S, S, D, D] },
    { nome: '8x4', eixos: [S, S, D, D] },
  ],
  carreta: [
    { nome: '1 eixo', eixos: [D] },
    { nome: '2 eixos', eixos: [D, D] },
    { nome: '3 eixos', eixos: [D, D, D] },
    { nome: '4 eixos', eixos: [D, D, D, D] },
  ],
}
export const ESTEPES_PADRAO: Record<TipoImplemento, Estepe[]> = { cavalo: ['liso'], carreta: ['liso', 'borrachudo'] }
export const contarPneus = (eixos: Rodado[]) => eixos.reduce((n, e) => n + (e === D ? 4 : 2), 0)
export const TANQUES = ['Combustível', 'Biodiesel', 'Etanol', 'Asfalto', 'Químico', 'Alimentício', 'Água', 'Gás (GLP)']

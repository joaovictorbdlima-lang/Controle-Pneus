export type TipoImplemento = 'cavalo' | 'carreta'
export type Rodado = 'simples' | 'duplo'
export type Estepe = 'liso' | 'borrachudo'
export type Situacao = 'montado' | 'estoque' | 'recapagem' | 'descartado'
export type TipoRegistro = 'entrada' | 'saida' | 'rodizio' | 'troca' | 'medicao'
export type TipoMov = TipoRegistro | 'cadastro' | 'situacao'

export interface Implemento {
  id: number
  tipo: TipoImplemento
  placa: string
  marca: string | null
  modelo: string
  ano: number | null
  km_atual: number | null // só no cavalo
  disposicao: string
  eixos: Rodado[]
  estepes: Estepe[]
  motorista: string | null
  tipo_tanque: string | null
  capacidade_litros: number | null
  numero_frota: string | null
  cor: string | null
  chassi: string | null
  renavam: string | null
  observacoes: string | null
  ativo: boolean
  total_posicoes: number
  total_pneus: number
  menor_sulco: number | null
  engatados: { engate_id: number; id: number; placa: string; modelo: string; desde: string }[]
}

export interface Engate {
  id: number
  cavalo_id: number
  carreta_id: number
  cavalo_placa: string
  carreta_placa: string
  engatado_em: string
  desengatado_em: string | null
  km_cavalo: number | null
  km_cavalo_fim: number | null
}

export interface Posicao {
  id: number
  implemento_id: number
  codigo: string
  nome: string
  ordem: number
  eixo: number | null
  lado: 'E' | 'D' | null
  montagem: 'unico' | 'externo' | 'interno' | null
  estepe: Estepe | null
  usada: boolean
}

export interface Pneu {
  id: number
  marca: string
  modelo: string | null
  vida: number
  sulco_atual: number
  dot: string | null
  fogo: string | null
  banda: string | null
  serie: string | null
  situacao: Situacao
  posicao_id: number | null
  posicao_codigo: string | null
  posicao_nome: string | null
  implemento_id: number | null
  implemento_placa: string | null
  implemento_tipo: TipoImplemento | null
  implemento_ativo: boolean | null
  ultima_medicao: string | null
  movimentado: boolean
}

export interface ItemMov {
  pneu_id: number
  marca: string
  modelo: string | null
  fogo: string | null
  serie: string | null
  origem_situacao: Situacao | null
  origem: string | null
  destino_situacao: Situacao
  destino: string | null
  sulco: number | null
  sulco_antes: number | null
  vida: number
  vida_antes: number | null
}
export interface Movimentacao {
  id: number
  tipo: TipoMov
  data: string
  implemento_id: number | null
  implemento_placa: string | null
  implemento_tipo: TipoImplemento | null
  km: number | null
  vistoriador: string
  observacao: string | null
  itens: ItemMov[]
  pode_desfazer: boolean
}
export interface Configuracao { id: boolean; sulco_alerta: number; sulco_critico: number }
export interface Perfil { id: string; nome: string; papel: string; ativo: boolean }
export interface Motorista { id: number; nome: string }

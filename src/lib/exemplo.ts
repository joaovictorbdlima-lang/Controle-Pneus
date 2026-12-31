import type { Banco } from './banco.ts'
import { hoje } from './formato.ts'
import type { Posicao } from './tipos.ts'

/** Frota fictícia para a demonstração abrir com algo para mexer. */
export async function semear(b: Banco) {
  const dia = (atras: number) => {
    const d = new Date(`${hoje()}T12:00:00`)
    d.setDate(d.getDate() - atras)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const cavalo = await b.chamar('salvar_implemento', {
    tipo: 'cavalo', placa: 'RTK4B21', marca: 'Scania', modelo: 'R 450', ano: 2021, km_atual: 412300,
    disposicao: '6x2', eixos: ['simples', 'duplo', 'duplo'], estepes: ['liso'], motorista: 'Carlos Souza', numero_frota: '12',
  })
  await b.chamar('salvar_implemento', {
    tipo: 'cavalo', placa: 'QOP7741', marca: 'Volvo', modelo: 'FH 540', ano: 2019, km_atual: 688950,
    disposicao: '6x4', eixos: ['simples', 'duplo', 'duplo'], estepes: ['liso'], motorista: 'Antônio Lima', numero_frota: '07',
  })
  const carreta = await b.chamar('salvar_implemento', {
    tipo: 'carreta', placa: 'SGT2F08', marca: 'Randon', modelo: 'Tanque SR TQ', ano: 2020, km_atual: 305800,
    disposicao: '4 eixos', eixos: ['duplo', 'duplo', 'duplo', 'duplo'], estepes: ['liso', 'borrachudo'],
    tipo_tanque: 'Combustível', capacidade_litros: 45000, numero_frota: '31',
  })
  await b.chamar('engatar', { cavalo_id: cavalo, carreta_id: carreta, data: dia(60), km_cavalo: 398000 })

  const marcas = [['Michelin', 'X Multi Z'], ['Pirelli', 'FR85'], ['Bridgestone', 'R268'], ['Goodyear', 'KMax S']]
  const sulcos = [14.2, 13.8, 9.5, 9.1, 8.7, 4.6, 11.3, 10.9, 7.8, 7.4, 2.8, 12.1, 6.9, 8.2]
  let n = 0
  for (const [id, deixarVazias] of [[cavalo, 0], [carreta, 5]] as const) {
    const pos = await b.ler<Posicao>('v_posicoes', { igual: { implemento_id: id }, ordem: [['ordem', 'asc']] })
    for (const p of pos.slice(0, pos.length - deixarVazias)) {
      const [marca, modelo] = marcas[Math.floor(n / 2) % marcas.length]!
      const vida = n % 5 === 3 ? 2 : 1
      await b.chamar('cadastrar_pneu', {
        posicao_id: p.id, data: dia(45), vistoriador: 'João', marca, modelo, vida, sulco: sulcos[n % sulcos.length]! + 0.6,
        dot: `${10 + n}22`, fogo: String(1001 + n), banda: vida > 1 ? 'Vipal' : null, serie: `W19 1E${n % 9} 87${n + 10}EYA`,
      })
      n++
    }
    const montados = await b.ler<{ id: number; sulco_atual: number }>('v_pneus', { igual: { implemento_id: id } })
    await b.chamar('registrar_movimentacao', {
      tipo: 'medicao', implemento_id: id, data: dia(6), km: id === cavalo ? 415120 : 308600, vistoriador: 'Zé Borracheiro',
      itens: montados.map((t) => ({ pneu_id: t.id, sulco: Math.round((t.sulco_atual - 0.6) * 10) / 10 })),
    })
  }
  for (const f of ['2001', '2002', '2003']) {
    await b.chamar('cadastrar_pneu', { marca: 'Michelin', modelo: 'X Multi D', vida: 1, sulco: 18, dot: '3125', fogo: f })
  }
}

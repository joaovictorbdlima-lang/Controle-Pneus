import { useConfiguracao } from '../lib/dados.ts'
import { mm, nivel } from '../lib/formato.ts'
import type { Implemento, Pneu, Posicao } from '../lib/tipos.ts'

const L = 42, A = 74, PASSO = 92 // largura e altura do pneu, distância entre eixos
const X = {
  duplo: { Eexterno: 8, Einterno: 53, Dinterno: 225, Dexterno: 270 },
  simples: { Eunico: 26, Dunico: 252 },
}

interface Props {
  i: Implemento
  posicoes: Posicao[]
  pneuEm: (posicao_id: number) => Pneu | undefined
  aoTocar: (p: Posicao) => void
  pode?: (p: Posicao) => boolean
  marcadas?: number[]
}

/** O implemento visto de cima, frente para o alto. Lado esquerdo do veículo à esquerda. */
export function MapaPneus({ i, posicoes, pneuEm, aoTocar, pode = () => true, marcadas = [] }: Props) {
  const c = useConfiguracao()
  const cavalo = i.tipo === 'cavalo'
  const estepes = posicoes.filter((p) => p.estepe)
  // Eixos dianteiros do cavalo ficam antes dos estepes; o resto, depois.
  const dianteiros = cavalo ? Math.max(1, i.eixos.findIndex((e) => e === 'duplo')) : 0
  const linhas = Math.ceil(estepes.length / 2)
  const topo = cavalo ? 58 : 34
  const yEstepes = topo + dianteiros * PASSO + (cavalo ? 52 : 14)
  const yTraseiros = yEstepes + linhas * 104 + (cavalo && !linhas ? 0 : 8)
  const yEixo = (n: number) => (n < dianteiros ? topo + n * PASSO : yTraseiros + (n - dianteiros) * PASSO)
  const fim = (i.eixos.length > dianteiros ? yEixo(i.eixos.length - 1) + A : yEstepes + linhas * 104) + 14

  const desenhar = (p: Posicao) => {
    const t = pneuEm(p.id)
    const ativo = pode(p)
    const classe = ['pos', t ? nivel(t.sulco_atual, c) : 'vazia', ativo ? '' : 'parada', marcadas.includes(p.id) ? 'marcada' : ''].join(' ')
    const rotulo = `${p.nome}: ${t ? `${t.marca}, sulco ${mm(t.sulco_atual)} mm${t.fogo ? `, fogo ${t.fogo}` : ''}` : 'vazio'}`
    const acao = ativo ? {
      role: 'button', tabIndex: 0, onClick: () => aoTocar(p),
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoTocar(p) } },
    } : { role: 'img' }
    let cx: number, cy: number, forma
    if (p.eixo) {
      const xs: Record<string, number> = X[i.eixos[p.eixo - 1]!]
      const x = xs[`${p.lado}${p.montagem}`]!, y = yEixo(p.eixo - 1)
      cx = x + L / 2; cy = y + A / 2
      forma = <>
        <rect className="corpo" x={x} y={y} width={L} height={A} rx="8" />
        {t && <path className="risco" d={`M${x + 3.5} ${y + 5}v${A - 10}M${x + L - 3.5} ${y + 5}v${A - 10}`} />}
      </>
    } else {
      const n = estepes.indexOf(p)
      const sozinho = estepes.length % 2 === 1 && n === estepes.length - 1
      cx = sozinho ? 160 : n % 2 ? 206 : 114; cy = yEstepes + Math.floor(n / 2) * 104 + 40
      forma = <>
        <circle className="corpo" cx={cx} cy={cy} r="38" />
        {t && <circle className="risco" cx={cx} cy={cy} r="32" />}
        <text x={cx} y={cy + 53} fontSize="13" style={{ fill: 'var(--tinta)', fontWeight: 500 }}>{p.nome.replace('Estepe ', '').replace(/^./, (l) => l.toUpperCase())}</text>
      </>
    }
    return (
      <g key={p.id} className={classe} aria-label={rotulo} aria-pressed={ativo && marcadas.length ? marcadas.includes(p.id) : undefined} {...acao}>
        {forma}
        {t ? <>
          <text x={cx} y={cy + 3} fontSize="15.5">{mm(t.sulco_atual)}</text>
          {t.fogo && <text className="fogo" x={cx} y={cy + 19} fontSize="11">{t.fogo.slice(-6)}</text>}
        </> : <text x={cx} y={cy + 8} fontSize="26">+</text>}
      </g>
    )
  }

  return (
    <div className="mapa">
      <svg viewBox={`0 0 320 ${fim}`} role="group" aria-label={`Pneus de ${i.placa} vistos de cima`}>
        {cavalo ? <>
          <rect x="138" y="60" width="44" height={fim - 74} rx="4" fill="var(--chassi-2)" />
          <rect x="82" y="14" width="156" height="150" rx="16" fill="var(--chassi)" />
          <path d="M94 42q66-22 132 0l-8 26q-58-14-116 0z" fill="var(--chassi-2)" />
          <rect x="96" y="124" width="128" height="26" rx="6" fill="none" stroke="var(--chassi-2)" strokeWidth="2" />
          <path d="M82 62h-12v-16h12M238 62h12v-16h-12" fill="var(--chassi)" />
        </> : i.tipo_tanque || i.capacidade_litros ? <>
          <rect x="100" y="8" width="120" height={fim - 14} rx="52" fill="var(--chassi)" />
          <path d={`M160 40v${Math.max(0, fim - 78)}`} stroke="var(--chassi-2)" strokeWidth="14" strokeLinecap="round" />
        </> : <>
          <rect x="100" y="8" width="120" height={fim - 14} rx="8" fill="var(--chassi)" />
          <path d={`M112 20h96v${fim - 38}h-96z`} fill="none" stroke="var(--chassi-2)" strokeWidth="2" />
        </>}
        <text x="160" y={cavalo ? 34 : 26} fontSize="13" fontWeight="600">Frente</text>
        {i.eixos.map((_, n) => <text key={n} x="160" y={yEixo(n) + A / 2 + (cavalo && n === 0 ? 14 : 5)} fontSize="14" fontWeight="600" style={{ paintOrder: 'stroke', stroke: 'var(--chassi)', strokeWidth: 5 }}>Eixo {n + 1}</text>)}
        {posicoes.map(desenhar)}
      </svg>
      <div className="legenda" aria-hidden="true">
        <span><i /> Sulco (mm) e fogo</span>
        <span><i className="alerta" /> Até {mm(c.sulco_alerta)}</span>
        <span><i className="critico" /> Até {mm(c.sulco_critico)}</span>
        <span><i className="vazia" /> Vazio</span>
      </div>
    </div>
  )
}

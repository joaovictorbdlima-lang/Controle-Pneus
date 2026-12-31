import type { Rodado, TipoImplemento } from '../lib/tipos.ts'

/** Desenho pequeno da disposição, visto de cima, para escolher antes do cadastro. */
export function MiniEixos({ tipo, eixos }: { tipo: TipoImplemento; eixos: Rodado[] }) {
  const frente = tipo === 'cavalo' ? 6 : 26
  const y = (i: number) => frente + 6 + i * 20 + (tipo === 'cavalo' && eixos[i] === 'duplo' ? 10 : 0)
  const fim = y(eixos.length - 1) + 20
  return (
    <svg viewBox={`0 0 56 ${fim + 4}`} aria-hidden="true">
      <rect x="22" y="4" width="12" height={fim - 2} fill="var(--chassi-2)" />
      {tipo === 'cavalo'
        ? <rect x="16" y="2" width="24" height="24" rx="4" fill="var(--suave)" />
        : <rect x="18" y="2" width="20" height={fim} rx="4" fill="var(--chassi-2)" />}
      {eixos.flatMap((e, i) => (e === 'duplo' ? [0, 7.5, 42.5, 50] : [4, 46]).map((x) => (
        <rect key={`${i}-${x}`} x={x} y={y(i)} width="6" height="16" rx="1.5" fill="var(--tinta)" />
      )))}
    </svg>
  )
}

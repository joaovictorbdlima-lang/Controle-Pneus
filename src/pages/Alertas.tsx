import { Aguardar } from '../components/ui.tsx'
import { useConfiguracao, usePneus } from '../lib/dados.ts'
import { mm, nivel } from '../lib/formato.ts'
import { LinhaPneu } from './Pneus.tsx'

/** Pneus montados, em veículos ativos, com sulco dentro dos limites de alerta. */
export function useAlertas() {
  const q = usePneus({ situacao: 'montado' })
  const c = useConfiguracao()
  const baixos = (q.data ?? []).filter((t) => t.implemento_ativo && nivel(t.sulco_atual, c) !== 'ok')
  return { q, c, criticos: baixos.filter((t) => nivel(t.sulco_atual, c) === 'critico'), atencao: baixos.filter((t) => nivel(t.sulco_atual, c) === 'alerta') }
}

export function Alertas() {
  const { q, c, criticos, atencao } = useAlertas()
  return (
    <main>
      <h1>Sulco baixo</h1>
      <Aguardar q={[q]}>{() => !criticos.length && !atencao.length
        ? <p>Nenhum pneu montado com {mm(c.sulco_alerta)} mm ou menos.</p>
        : ([['Críticos', criticos, c.sulco_critico], ['Atenção', atencao, c.sulco_alerta]] as const).map(([r, lista, limite]) => lista.length > 0 && (
          <section key={r} className="secao">
            <div className="cabeca"><h2>{r} ({lista.length})</h2><span className="suave">até {mm(limite)} mm</span></div>
            <ul className="lista">{lista.map((t) => <li key={t.id}><LinhaPneu p={t} /></li>)}</ul>
          </section>
        ))}</Aguardar>
    </main>
  )
}

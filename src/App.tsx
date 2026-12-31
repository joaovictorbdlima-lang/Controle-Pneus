import { lazy, type ReactNode, Suspense, useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { modoDemo } from './lib/banco.ts'
import { Ajustes } from './pages/Ajustes.tsx'
import { Alertas, useAlertas } from './pages/Alertas.tsx'
import { FormImplemento } from './pages/FormImplemento.tsx'
import { Frota } from './pages/Frota.tsx'
import { HistoricoGeral } from './pages/HistoricoGeral.tsx'
import { PaginaImplemento } from './pages/Implemento.tsx'
import { Movimentar } from './pages/Movimentar.tsx'
import { PaginaPneu } from './pages/Pneu.tsx'
import { Pneus } from './pages/Pneus.tsx'

const Portao = modoDemo ? ({ children }: { children: ReactNode }) => children : lazy(() => import('./pages/Entrar.tsx'))

const icone = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
const ICONES = {
  frota: icone('M2 16V6h11v10M13 9h5l4 4v3h-2M9 16h6M2 16h1M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4'),
  pneus: icone('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8'),
  alertas: icone('M12 4 2.5 20h19zM12 10v4M12 17v.01'),
  historico: icone('M4 6h16M4 12h16M4 18h10'),
  ajustes: icone('M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4'),
}

function TotalAlertas() {
  const { criticos, atencao } = useAlertas()
  const n = criticos.length + atencao.length
  return n ? <b aria-label={`${n} com sulco baixo`}>{n}</b> : null
}

export function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <Suspense fallback={<p className="carregando">Carregando…</p>}>
      <Portao>
        <div className="topo"><div>
          <Link to="/" className="marca">Controle de pneus</Link>
          <nav className="nav" aria-label="Principal">
            <NavLink to="/" end>{ICONES.frota}Frota</NavLink>
            <NavLink to="/pneus">{ICONES.pneus}Pneus</NavLink>
            <NavLink to="/alertas">{ICONES.alertas}Alertas<TotalAlertas /></NavLink>
            <NavLink to="/historico">{ICONES.historico}Histórico</NavLink>
            <NavLink to="/ajustes">{ICONES.ajustes}Ajustes</NavLink>
          </nav>
        </div></div>
        {modoDemo && <p className="faixa">Demonstração com dados fictícios, salvos só neste navegador.</p>}
        <Routes>
          <Route path="/" element={<Frota />} />
          <Route path="/implementos/novo" element={<FormImplemento key="novo" />} />
          <Route path="/implementos/:id" element={<PaginaImplemento />} />
          <Route path="/implementos/:id/editar" element={<FormImplemento key="editar" />} />
          <Route path="/pneus" element={<Pneus />} />
          <Route path="/pneus/:id" element={<PaginaPneu />} />
          <Route path="/implementos/:id/movimentar/:tipo" element={<Movimentar />} />
          <Route path="/alertas" element={<Alertas />} />
          <Route path="/historico" element={<HistoricoGeral />} />
          <Route path="/ajustes" element={<Ajustes />} />
        </Routes>
      </Portao>
    </Suspense>
  )
}

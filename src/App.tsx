import { lazy, type ReactNode, Suspense, useEffect } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { modoDemo } from './lib/banco.ts'
import { FormImplemento } from './pages/FormImplemento.tsx'
import { Frota } from './pages/Frota.tsx'
import { PaginaImplemento } from './pages/Implemento.tsx'

const Portao = modoDemo ? ({ children }: { children: ReactNode }) => children : lazy(() => import('./pages/Entrar.tsx'))

export function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <Suspense fallback={<p className="carregando">Carregando…</p>}>
      <Portao>
        <div className="topo"><div>
          <Link to="/" className="marca">Controle de pneus</Link>
          <nav className="nav"><NavLink to="/" end>Frota</NavLink></nav>
        </div></div>
        {modoDemo && <p className="faixa">Demonstração com dados fictícios, salvos só neste navegador.</p>}
        <Routes>
          <Route path="/" element={<Frota />} />
          <Route path="/implementos/novo" element={<FormImplemento key="novo" />} />
          <Route path="/implementos/:id" element={<PaginaImplemento />} />
          <Route path="/implementos/:id/editar" element={<FormImplemento key="editar" />} />
        </Routes>
      </Portao>
    </Suspense>
  )
}

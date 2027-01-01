import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, MemoryRouter } from 'react-router-dom'
import { App } from './App.tsx'
import './estilo.css'

const Rotas = import.meta.env.VITE_ROTAS === 'memoria' ? MemoryRouter : HashRouter
const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } })

createRoot(document.getElementById('app')!).render(
  <StrictMode><QueryClientProvider client={qc}><Rotas><App /></Rotas></QueryClientProvider></StrictMode>,
)

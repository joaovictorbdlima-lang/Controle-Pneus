import { createContext, useContext } from 'react'

export const Sessao = createContext<{ nome: string; email?: string; sair?: () => void }>({ nome: 'João' })
export const useSessao = () => useContext(Sessao)

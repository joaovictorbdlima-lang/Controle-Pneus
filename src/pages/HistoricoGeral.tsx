import { useState } from 'react'
import { Historico } from '../components/Historico.tsx'
import { TIPO_MOV } from '../lib/formato.ts'

const FILTROS = [['', 'Tudo'], ['medicao', 'Medições'], ['rodizio', 'Rodízios'], ['troca', 'Trocas'], ['entrada', 'Entradas'], ['saida', 'Saídas'], ['situacao', TIPO_MOV.situacao], ['cadastro', 'Cadastros']] as const

export function HistoricoGeral() {
  const [tipo, setTipo] = useState('')
  return (
    <main>
      <h1>Histórico</h1>
      <div className="abas">{FILTROS.map(([v, r]) => <button key={v} aria-pressed={tipo === v} onClick={() => setTipo(v)}>{r}</button>)}</div>
      <Historico key={tipo} tipo={tipo || undefined} />
    </main>
  )
}

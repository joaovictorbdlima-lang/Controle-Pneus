import { useState } from 'react'
import { hoje, km as fkm, lerInteiro } from '../lib/formato.ts'
import { useSessao } from '../lib/sessao.ts'
import { Campo } from './ui.tsx'

const CHAVE = 'pneus:vistoriador'
const lembrado = () => { try { return localStorage.getItem(CHAVE) } catch { return null } }

/** Data, km, vistoriador e observação: iguais em toda movimentação. */
export function Cabecalho({ kmAtual }: { kmAtual?: number }) {
  const { nome } = useSessao()
  const [k, setK] = useState('')
  const n = lerInteiro(k)
  return (
    <div className="campos">
      <Campo rotulo="Data"><input type="date" name="data" required defaultValue={hoje()} max={hoje()} /></Campo>
      {kmAtual != null && <Campo rotulo="Km do implemento" dica={`Último: ${fkm(kmAtual)}`}
        aviso={n != null && (n < kmAtual ? `Menor que o último (${fkm(kmAtual)})` : n > kmAtual + 50_000 ? `${fkm(n - kmAtual)} a mais que o último. Confira.` : '')}>
        <input name="km" required inputMode="numeric" autoComplete="off" value={k} onChange={(e) => setK(e.target.value)} />
      </Campo>}
      <Campo rotulo="Quem vistoriou" larga={kmAtual != null}><input name="vistoriador" required defaultValue={lembrado() ?? nome} /></Campo>
      <Campo rotulo="Observação" larga><input name="observacao" autoComplete="off" /></Campo>
    </div>
  )
}

export function lerCabecalho(f: FormData) {
  const vistoriador = String(f.get('vistoriador'))
  try { localStorage.setItem(CHAVE, vistoriador) } catch { /* só uma conveniência */ }
  const k = f.has('km') ? lerInteiro(String(f.get('km'))) : null
  return { erro: Number.isNaN(k) ? 'Use só números no km.' : '', dados: { data: f.get('data'), km: k, vistoriador, observacao: f.get('observacao') } }
}

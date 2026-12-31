import { useState } from 'react'
import { lerDecimal } from '../lib/formato.ts'
import type { Pneu } from '../lib/tipos.ts'
import { Campo } from './ui.tsx'

export type BasePneu = Partial<Pick<Pneu, 'marca' | 'modelo' | 'vida' | 'banda' | 'dot' | 'fogo' | 'serie' | 'sulco_atual'>>

/** Os campos de um pneu. Ficam dentro de um <form>; leia com lerCamposPneu. */
export function CamposPneu({ base = {}, sulcoTravado }: { base?: BasePneu; sulcoTravado?: boolean }) {
  const [v, setV] = useState(base.vida ?? 1)
  return (
    <div className="campos">
      <Campo rotulo="Marca">
        <input name="marca" required list="marcas-pneu" autoComplete="off" defaultValue={base.marca} />
        <datalist id="marcas-pneu">{['Bridgestone', 'Continental', 'Dunlop', 'Firestone', 'Goodyear', 'Michelin', 'Pirelli', 'XBRI'].map((m) => <option key={m} value={m} />)}</datalist>
      </Campo>
      <Campo rotulo="Modelo"><input name="modelo" autoComplete="off" defaultValue={base.modelo ?? ''} /></Campo>
      <Campo rotulo="Vida">
        <select name="vida" value={v} onChange={(e) => setV(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6].concat(v > 6 ? v : []).map((n) => <option key={n} value={n}>{n === 1 ? '1ª (novo)' : `${n}ª vida`}</option>)}
        </select>
      </Campo>
      {!sulcoTravado && <Campo rotulo="Sulco (mm)"><input name="sulco" required inputMode="decimal" autoComplete="off" placeholder="12,5" defaultValue={base.sulco_atual?.toLocaleString('pt-BR')} /></Campo>}
      {v > 1 && <Campo rotulo="Banda" dica="Marca da banda da recapagem">
        <input name="banda" list="bandas" autoComplete="off" defaultValue={base.banda ?? ''} />
        <datalist id="bandas">{['Bandag', 'Moreflex', 'Tipler', 'Vipal'].map((m) => <option key={m} value={m} />)}</datalist>
      </Campo>}
      <Campo rotulo="DOT" dica="Semana e ano, ex.: 3522"><input name="dot" autoComplete="off" defaultValue={base.dot ?? ''} /></Campo>
      <Campo rotulo="Fogo" dica="Número marcado a fogo"><input name="fogo" autoComplete="off" autoCapitalize="characters" defaultValue={base.fogo ?? ''} /></Campo>
      <Campo rotulo="Série" larga dica="Código inteiro, ex.: W19 1E2 874EYA"><input name="serie" autoComplete="off" autoCapitalize="characters" defaultValue={base.serie ?? ''} /></Campo>
    </div>
  )
}

export function lerCamposPneu(form: HTMLFormElement) {
  const f = Object.fromEntries(new FormData(form)) as Record<string, string>
  const sulco = f.sulco == null ? null : lerDecimal(f.sulco)
  const erro = Number.isNaN(sulco) || (sulco ?? 0) > 40 ? 'Sulco inválido. Use milímetros, como 12,5.' : ''
  return { erro, dados: { marca: f.marca, modelo: f.modelo, vida: Number(f.vida), sulco, dot: f.dot, fogo: f.fogo, banda: f.banda ?? null, serie: f.serie } }
}

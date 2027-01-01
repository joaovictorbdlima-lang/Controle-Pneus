import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Aguardar, Placa, Sulco } from '../components/ui.tsx'
import { useImplementos } from '../lib/dados.ts'
import { placa } from '../lib/formato.ts'
import type { Implemento } from '../lib/tipos.ts'

const FILTROS = [['todos', 'Todos'], ['cavalo', 'Cavalos'], ['carreta', 'Carretas'], ['inativo', 'Inativos']] as const

export function Frota() {
  const q = useImplementos()
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number][0]>('todos')
  const [busca, setBusca] = useState('')
  const t = busca.trim().toLowerCase().replace(/-/g, '')
  const mostrar = (i: Implemento) =>
    (filtro === 'inativo' ? !i.ativo : i.ativo && (filtro === 'todos' || i.tipo === filtro)) &&
    [i.placa, i.modelo, i.marca, i.motorista, i.numero_frota].some((x) => x?.toLowerCase().includes(t))

  return (
    <main>
      <div className="cabeca">
        <h1>Frota</h1>
        <Link className="botao primario" to="/implementos/novo">Novo implemento</Link>
      </div>
      <Aguardar q={[q]}>{() => {
        const lista = q.data!.filter(mostrar)
        if (!q.data!.length) return (
          <div className="vazio">
            <h2>Nenhum implemento cadastrado</h2>
            <p>Cadastre o primeiro cavalo ou carreta. Depois disso o mapa de pneus aparece sozinho.</p>
            <Link className="botao primario" to="/implementos/novo">Cadastrar implemento</Link>
          </div>
        )
        return <>
          <div className="busca">
            <input type="search" aria-label="Buscar" placeholder="Placa, modelo, motorista ou nº de frota" value={busca} onChange={(e) => setBusca(e.target.value)} />
            <div className="abas">
              {FILTROS.map(([v, r]) => <button key={v} aria-pressed={filtro === v} onClick={() => setFiltro(v)}>{r}</button>)}
            </div>
          </div>
          {lista.length ? <ul className="lista">{lista.map((i) => <li key={i.id}><Linha i={i} /></li>)}</ul>
            : <p className="suave">Nenhum implemento encontrado.</p>}
        </>
      }}</Aguardar>
    </main>
  )
}

function Linha({ i }: { i: Implemento }) {
  return (
    <Link className={`linha ${i.ativo ? '' : 'inativo'}`} to={`/implementos/${i.id}`}>
      <Placa de={i.placa} />
      <div>
        <strong>{[i.marca, i.modelo].filter(Boolean).join(' ')}</strong>
        <div className="suave pequeno">
          {i.tipo === 'cavalo' ? 'Cavalo' : 'Carreta'} {i.disposicao}{i.motorista && ` · ${i.motorista}`}
        </div>
        {i.engatados.length > 0 && <div className="pequeno">Engatad{i.tipo === 'cavalo' ? 'o com' : 'a em'} {i.engatados.map((e) => placa(e.placa)).join(' e ')}</div>}
      </div>
      <div className="fim">
        {i.menor_sulco != null && <Sulco v={i.menor_sulco} />}
        <div className="suave pequeno num">{i.total_pneus}/{i.total_posicoes} pneus</div>
      </div>
    </Link>
  )
}

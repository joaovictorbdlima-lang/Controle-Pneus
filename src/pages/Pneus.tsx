import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { CamposPneu, lerCamposPneu } from '../components/CamposPneu.tsx'
import { Aguardar, Erro, Janela, Placa, Sulco } from '../components/ui.tsx'
import { useGravar, usePneus } from '../lib/dados.ts'
import { idPneu, nomePneu, SITUACAO } from '../lib/formato.ts'
import type { Pneu, Situacao } from '../lib/tipos.ts'

const FILTROS: [Situacao, string][] = [['montado', 'Montados'], ['estoque', 'Estoque'], ['recapagem', 'Recapagem'], ['descartado', 'Descartados']]

export function Pneus() {
  const q = usePneus()
  const [filtro, setFiltro] = useState<Situacao>('montado')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const t = busca.trim().toLowerCase()
  const bate = (p: Pneu) => [p.fogo, p.serie, p.dot, p.marca, p.modelo, p.banda, p.implemento_placa].some((x) => x?.toLowerCase().includes(t))
  return (
    <main>
      <div className="cabeca"><h1>Pneus</h1><button className="botao primario" onClick={() => setNovo(true)}>Novo pneu no estoque</button></div>
      <Aguardar q={[q]}>{() => {
        // Buscando, procura em todas as situações; o fogo pode estar em qualquer uma.
        const lista = q.data!.filter((p) => (t ? bate(p) : p.situacao === filtro))
        return <>
          <div className="busca">
            <input type="search" aria-label="Buscar" placeholder="Fogo, série, DOT, marca ou placa" value={busca} onChange={(e) => setBusca(e.target.value)} />
            {!t && <div className="abas">{FILTROS.map(([v, r]) => (
              <button key={v} aria-pressed={filtro === v} onClick={() => setFiltro(v)}>{r} <span className="num">{q.data!.filter((p) => p.situacao === v).length}</span></button>
            ))}</div>}
          </div>
          {lista.length ? <ul className="lista">{lista.map((p) => <li key={p.id}><LinhaPneu p={p} /></li>)}</ul>
            : <p className="suave">{t ? 'Nenhum pneu encontrado.' : 'Nenhum pneu nesta situação.'}</p>}
        </>
      }}</Aguardar>
      {novo && <Novo aoFechar={() => { setNovo(false); setFiltro('estoque') }} />}
    </main>
  )
}

export function LinhaPneu({ p }: { p: Pneu }) {
  return (
    <Link className="linha" to={`/pneus/${p.id}`}>
      <strong className="num" style={{ overflowWrap: 'anywhere' }}>{idPneu(p)}</strong>
      <div>
        <strong>{nomePneu(p)}</strong> <span className="suave pequeno">{p.vida}ª vida{p.banda && ` · ${p.banda}`}</span>
        <div className="pequeno">{p.implemento_placa ? <><Placa de={p.implemento_placa} t="mini" /> {p.posicao_nome}</> : SITUACAO[p.situacao]}</div>
      </div>
      <Sulco v={p.sulco_atual} />
    </Link>
  )
}

function Novo({ aoFechar }: { aoFechar: () => void }) {
  const gravar = useGravar<object>('cadastrar_pneu')
  const [invalido, setInvalido] = useState('')
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const { erro, dados } = lerCamposPneu(ev.currentTarget)
    setInvalido(erro)
    if (!erro) gravar.mutate(dados, { onSuccess: aoFechar })
  }
  return (
    <Janela titulo="Novo pneu no estoque" aoFechar={aoFechar}>
      <form onSubmit={enviar}>
        <CamposPneu />
        <Erro de={invalido || gravar.error} />
        <button className="botao primario" disabled={gravar.isPending}>Salvar</button>
      </form>
    </Janela>
  )
}

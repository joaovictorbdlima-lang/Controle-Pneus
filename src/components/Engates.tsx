import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEngates, useGravar, useImplementos } from '../lib/dados.ts'
import { data, hoje, km, lerInteiro, placa } from '../lib/formato.ts'
import type { Implemento } from '../lib/tipos.ts'
import { Campo, Erro, Janela, Placa } from './ui.tsx'

export function Engates({ i }: { i: Implemento }) {
  const [janela, setJanela] = useState<'engatar' | number | null>(null)
  const historico = useEngates(i.tipo === 'cavalo' ? 'cavalo_id' : 'carreta_id', i.id)
  const passados = historico.data?.filter((e) => e.desengatado_em) ?? []
  const fechar = () => setJanela(null)
  return (
    <section className="secao">
      <h2>Engate</h2>
      {i.engatados.length === 0 && <p className="suave">{i.tipo === 'cavalo' ? 'Sem carreta engatada.' : 'Desengatada.'}</p>}
      {i.engatados.map((e) => (
        <div key={e.engate_id} className="acoes">
          <Link to={`/implementos/${e.id}`} style={{ color: 'inherit', textDecoration: 'none' }}><Placa de={e.placa} /></Link>
          <span>{e.modelo}<br /><span className="suave pequeno">desde {data(e.desde)}</span></span>
          <button className="link" style={{ marginLeft: 'auto' }} onClick={() => setJanela(e.engate_id)}>Desengatar</button>
        </div>
      ))}
      {i.ativo && <div><button className="botao" onClick={() => setJanela('engatar')}>
        {i.tipo === 'cavalo' ? (i.engatados.length ? 'Trocar ou somar carreta' : 'Engatar carreta') : i.engatados.length ? 'Trocar de cavalo' : 'Engatar em um cavalo'}
      </button></div>}
      {passados.length > 0 && <details>
        <summary className="link">Engates anteriores ({passados.length})</summary>
        <ul>{passados.map((e) => <li key={e.id} className="pequeno num" style={{ padding: '6px 0' }}>
          <strong>{placa(i.tipo === 'cavalo' ? e.carreta_placa : e.cavalo_placa)}</strong> · {data(e.engatado_em)} a {data(e.desengatado_em!)}{(e.km_cavalo != null || e.km_cavalo_fim != null) && ` · cavalo: ${km(e.km_cavalo)} a ${km(e.km_cavalo_fim)}`}
        </li>)}</ul>
      </details>}
      {janela === 'engatar' && <Engatar i={i} aoFechar={fechar} />}
      {typeof janela === 'number' && <Desengatar engate_id={janela} cavalo_id={i.tipo === 'cavalo' ? i.id : i.engatados.find((e) => e.engate_id === janela)?.id} aoFechar={fechar} />}
    </section>
  )
}

function Engatar({ i, aoFechar }: { i: Implemento; aoFechar: () => void }) {
  const todos = useImplementos()
  const gravar = useGravar<object>('engatar')
  const [outroId, setOutro] = useState('')
  const [manter, setManter] = useState(false)
  const [invalido, setInvalido] = useState('')
  const opcoes = todos.data?.filter((x) => x.tipo !== i.tipo && x.ativo && !i.engatados.some((e) => e.id === x.id)) ?? []
  const outro = opcoes.find((x) => x.id === Number(outroId))
  const cavalo = i.tipo === 'cavalo' ? i : outro
  const carreta = i.tipo === 'carreta' ? i : outro
  const anterior = todos.data?.find((x) => x.id === carreta?.engatados[0]?.id)

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget)
    const k = lerInteiro(String(f.get('km')))
    const ka = lerInteiro(String(f.get('km_anterior') ?? ''))
    if (Number.isNaN(k) || Number.isNaN(ka)) return setInvalido('Use só números no km.')
    setInvalido('')
    gravar.mutate({ cavalo_id: cavalo!.id, carreta_id: carreta!.id, data: f.get('data'), km_cavalo: k, km_cavalo_anterior: ka, manter_atuais: manter }, { onSuccess: aoFechar })
  }
  return (
    <Janela titulo={i.tipo === 'cavalo' ? 'Engatar carreta' : 'Engatar em um cavalo'} aoFechar={aoFechar}>
      <form onSubmit={enviar}>
        <div className="campos">
          <Campo larga rotulo={i.tipo === 'cavalo' ? 'Carreta' : 'Cavalo'}>
            <select required value={outroId} onChange={(e) => setOutro(e.target.value)}>
              <option value="">Escolha…</option>
              {opcoes.map((x) => <option key={x.id} value={x.id}>{placa(x.placa)} · {x.modelo}{x.engatados.length ? ` (com ${x.engatados.map((e) => placa(e.placa)).join(', ')})` : ''}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Data"><input type="date" name="data" required defaultValue={hoje()} max={hoje()} /></Campo>
          <Campo rotulo="Km do cavalo" dica={cavalo && `Atual: ${km(cavalo.km_atual)}`}><input name="km" inputMode="numeric" /></Campo>
        </div>
        {carreta?.engatados[0] && <>
          <p>A carreta {placa(carreta.placa)} será desengatada de {placa(carreta.engatados[0].placa)}.</p>
          <Campo rotulo={`Km de ${placa(carreta.engatados[0].placa)} ao soltar`} dica={anterior && `Atual: ${km(anterior.km_atual)}`}><input key={carreta.id} name="km_anterior" inputMode="numeric" autoComplete="off" /></Campo>
        </>}
        {cavalo && cavalo.engatados.length > 0 && <label className="marcar">
          <input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} />
          Manter {cavalo.engatados.map((e) => placa(e.placa)).join(' e ')} engatada também (bitrem ou rodotrem)
        </label>}
        <Erro de={invalido || gravar.error} />
        <button className="botao primario" disabled={gravar.isPending || !outro}>Engatar</button>
      </form>
    </Janela>
  )
}

function Desengatar({ engate_id, cavalo_id, aoFechar }: { engate_id: number; cavalo_id?: number; aoFechar: () => void }) {
  const gravar = useGravar<object>('desengatar')
  const cavalo = useImplementos().data?.find((x) => x.id === cavalo_id)
  const [invalido, setInvalido] = useState('')
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget)
    const k = lerInteiro(String(f.get('km')))
    if (Number.isNaN(k)) return setInvalido('Use só números no km.')
    setInvalido('')
    gravar.mutate({ engate_id, data: f.get('data'), km_cavalo: k }, { onSuccess: aoFechar })
  }
  return (
    <Janela titulo="Desengatar" aoFechar={aoFechar}>
      <form onSubmit={enviar}>
        <div className="campos">
          <Campo rotulo="Data"><input type="date" name="data" required defaultValue={hoje()} max={hoje()} /></Campo>
          <Campo rotulo="Km do cavalo" dica={cavalo && `Atual: ${km(cavalo.km_atual)}`}><input name="km" inputMode="numeric" autoComplete="off" /></Campo>
        </div>
        <Erro de={invalido || gravar.error} />
        <button className="botao primario" disabled={gravar.isPending}>Desengatar</button>
      </form>
    </Janela>
  )
}

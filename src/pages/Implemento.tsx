import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Engates } from '../components/Engates.tsx'
import { Historico } from '../components/Historico.tsx'
import { Mapa } from '../components/Mapa.tsx'
import { Aguardar, Confirmar, Ficha, Janela, Placa } from '../components/ui.tsx'
import { useGravar, useImplemento } from '../lib/dados.ts'
import { km, numero } from '../lib/formato.ts'
import { contarPneus } from '../lib/layouts.ts'
import type { Implemento } from '../lib/tipos.ts'
import { EscolherTipo } from './Movimentar.tsx'

export function PaginaImplemento() {
  const id = Number(useParams().id)
  const q = useImplemento(id)
  return (
    <main>
      <Aguardar q={[q]}>{() => q.data![0] ? <Detalhe key={id} i={q.data![0]} /> : <p>Implemento não encontrado. <Link to="/">Voltar para a frota</Link></p>}</Aguardar>
    </main>
  )
}

const ABAS = [['mapa', 'Mapa de pneus'], ['historico', 'Histórico'], ['dados', 'Dados']] as const

function Detalhe({ i }: { i: Implemento }) {
  const [params, setParams] = useSearchParams()
  const aba = ABAS.find(([v]) => v === params.get('aba'))?.[0] ?? 'mapa'
  const [movimentando, setMovimentando] = useState(false)
  return <>
    <div>
      <Link className="voltar" to="/">‹ Frota</Link>
      <div className="acoes" style={{ gap: 16 }}>
        <h1><Placa de={i.placa} t="grande" /></h1>
        <div>
          <strong>{[i.marca, i.modelo, i.ano].filter(Boolean).join(' ')}</strong>
          <div className="suave">{i.tipo === 'cavalo' ? 'Cavalo' : 'Carreta'} {i.disposicao}{i.tipo === 'cavalo' && <> · <span className="num">{km(i.km_atual)}</span></>}{!i.ativo && ' · inativo'}</div>
        </div>
      </div>
    </div>
    {i.ativo && <div><button className="botao primario" onClick={() => setMovimentando(true)}>Registrar movimentação</button></div>}
    <div className="abas" role="tablist">
      {ABAS.map(([v, r]) => <button key={v} role="tab" aria-selected={aba === v} onClick={() => setParams({ aba: v }, { replace: true })}>{r}</button>)}
    </div>
    {aba === 'mapa' ? <Mapa i={i} /> : aba === 'historico' ? <Historico implemento_id={i.id} /> : <Dados i={i} />}
    {movimentando && <Janela titulo="Registrar movimentação" aoFechar={() => setMovimentando(false)}><EscolherTipo id={i.id} /></Janela>}
  </>
}

function Dados({ i }: { i: Implemento }) {
  const nav = useNavigate()
  const [excluindo, setExcluindo] = useState(false)
  const excluir = useGravar<object>('excluir_implemento')
  return <>
    <Engates i={i} />
    <section className="secao">
      <h2>Dados</h2>
      <Ficha itens={[
        ['Motorista', i.motorista],
        ['Quilometragem', i.tipo === 'cavalo' && km(i.km_atual)],
        ['Eixos', `${i.eixos.length} (${i.eixos.join(', ')})`],
        ['Pneus', `${contarPneus(i.eixos)} + ${i.estepes.length} ${i.estepes.length === 1 ? 'estepe' : 'estepes'}`],
        ['Tanque', i.tipo_tanque],
        ['Capacidade', i.capacidade_litros && `${numero(i.capacidade_litros)} litros`],
        ['Nº de frota', i.numero_frota], ['Cor', i.cor], ['Chassi', i.chassi], ['Renavam', i.renavam],
        ['Observações', i.observacoes, true],
      ]} />
      <div className="acoes" style={{ gap: 20 }}>
        <Link className="botao" to={`/implementos/${i.id}/editar`}>Editar dados</Link>
        <button className="link perigo" onClick={() => setExcluindo(true)}>Excluir</button>
      </div>
    </section>
    {excluindo && <Confirmar titulo="Excluir implemento" acao="Excluir" ocupado={excluir.isPending} erro={excluir.error}
      texto="Só dá para excluir um implemento sem pneus, engates ou histórico. Use para apagar um cadastro errado."
      aoFechar={() => setExcluindo(false)} aoConfirmar={() => excluir.mutate({ id: i.id }, { onSuccess: () => nav('/', { replace: true }) })} />}
  </>
}

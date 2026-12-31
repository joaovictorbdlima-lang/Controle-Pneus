import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Engates } from '../components/Engates.tsx'
import { Mapa } from '../components/Mapa.tsx'
import { Aguardar, Confirmar, Ficha, Placa } from '../components/ui.tsx'
import { useGravar, useImplemento } from '../lib/dados.ts'
import { km, numero } from '../lib/formato.ts'
import { contarPneus } from '../lib/layouts.ts'
import type { Implemento } from '../lib/tipos.ts'

export function PaginaImplemento() {
  const id = Number(useParams().id)
  const q = useImplemento(id)
  return (
    <main>
      <Aguardar q={[q]}>{() => q.data![0] ? <Detalhe key={id} i={q.data![0]} /> : <p>Implemento não encontrado. <Link to="/">Voltar para a frota</Link></p>}</Aguardar>
    </main>
  )
}

const ABAS = [['mapa', 'Mapa de pneus'], ['dados', 'Dados e engate']] as const

function Detalhe({ i }: { i: Implemento }) {
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>('mapa')
  return <>
    <div>
      <Link className="voltar" to="/">‹ Frota</Link>
      <div className="acoes" style={{ gap: 16 }}>
        <h1><Placa de={i.placa} t="grande" /></h1>
        <div>
          <strong>{[i.marca, i.modelo, i.ano].filter(Boolean).join(' ')}</strong>
          <div className="suave">{i.tipo === 'cavalo' ? 'Cavalo' : 'Carreta'} {i.disposicao} · <span className="num">{km(i.km_atual)}</span>{!i.ativo && ' · inativo'}</div>
        </div>
      </div>
    </div>
    <div className="abas" role="tablist">
      {ABAS.map(([v, r]) => <button key={v} role="tab" aria-selected={aba === v} onClick={() => setAba(v)}>{r}</button>)}
    </div>
    {aba === 'mapa' ? <Mapa i={i} /> : <Dados i={i} />}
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
        ['Quilometragem', km(i.km_atual)],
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

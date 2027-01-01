import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useGravar, useMovimentacoes } from '../lib/dados.ts'
import { data, idPneu, km, mm, nomePneu, SITUACAO, TIPO_MOV } from '../lib/formato.ts'
import type { ItemMov, Movimentacao } from '../lib/tipos.ts'
import { Aguardar, Confirmar, Placa } from './ui.tsx'

const POR_VEZ = 30

/** Lista de movimentações. Com pneu_id, mostra só o que aconteceu com aquele pneu. */
export function Historico({ implemento_id, pneu_id, tipo }: { implemento_id?: number; pneu_id?: number; tipo?: string }) {
  const [limite, setLimite] = useState(POR_VEZ)
  const [desfazer, setDesfazer] = useState<Movimentacao | null>(null)
  const gravar = useGravar<object, null>('desfazer_movimentacao')
  const q = useMovimentacoes({
    igual: { ...(implemento_id ? { implemento_id } : {}), ...(tipo ? { tipo } : {}) },
    contem: pneu_id ? { pneu_ids: pneu_id } : {},
  }, limite)
  return <>
    <Aguardar q={[q]}>{() => q.data!.length === 0 ? <p className="suave">Nenhuma movimentação registrada.</p> : (
      <div>
        <ul className="lista">{q.data!.map((m) => (
          <li key={m.id} className="mov">
            <header>
              <strong>{titulo(m)}</strong>
              <span className="num">{data(m.data)}</span>
              {m.km != null && <span className="num">{km(m.km)}</span>}
              {!implemento_id && m.implemento_placa && <Link to={`/implementos/${m.implemento_id}`}><Placa de={m.implemento_placa} t="mini" /></Link>}
            </header>
            <Itens m={m} pneu_id={pneu_id} />
            {m.observacao && <p>{m.observacao}</p>}
            <div className="cabeca pequeno suave">
              <span>Vistoriado por {m.vistoriador}</span>
              {m.pode_desfazer && <button className="link" onClick={() => { gravar.reset(); setDesfazer(m) }}>Desfazer</button>}
            </div>
          </li>
        ))}</ul>
        {q.data!.length === limite && <button className="botao" disabled={q.isFetching} onClick={() => setLimite(limite + POR_VEZ)}>Mostrar mais</button>}
      </div>
    )}</Aguardar>
    {desfazer && <Confirmar titulo={`Desfazer ${titulo(desfazer).toLowerCase()}`} acao="Desfazer" ocupado={gravar.isPending} erro={gravar.error}
      texto={`O lançamento de ${data(desfazer.data)} será apagado e os pneus voltam para onde estavam antes dele. Use para corrigir um lançamento errado.`}
      aoFechar={() => setDesfazer(null)} aoConfirmar={() => gravar.mutate({ id: desfazer.id }, { onSuccess: () => setDesfazer(null) })} />}
  </>
}

function titulo(m: Movimentacao) {
  if (m.tipo !== 'situacao') return TIPO_MOV[m.tipo]
  const i = m.itens[0]!
  if (i.destino_situacao === 'descartado') return 'Descarte'
  if (i.destino_situacao === 'recapagem') return 'Envio para recapagem'
  return i.vida !== i.vida_antes ? 'Volta da recapagem' : 'Volta sem recapar'
}

function Itens({ m, pneu_id }: { m: Movimentacao; pneu_id?: number }) {
  const itens = pneu_id ? m.itens.filter((i) => i.pneu_id === pneu_id) : m.itens
  const lista = itens.map((i) => <Item key={i.pneu_id} i={i} m={m} mostrarPneu={!pneu_id} />)
  return itens.length > 4 ? <details><summary>{itens.length} pneus</summary>{lista}</details> : <div>{lista}</div>
}

function Item({ i, m, mostrarPneu }: { i: ItemMov; m: Movimentacao; mostrarPneu: boolean }) {
  const de = i.origem ?? (i.origem_situacao && SITUACAO[i.origem_situacao])
  const para = i.destino ?? SITUACAO[i.destino_situacao]
  return (
    <div className="item">
      {mostrarPneu && <Link to={`/pneus/${i.pneu_id}`}>{idPneu(i)}</Link>}
      {mostrarPneu && <span className="suave">{nomePneu(i)}</span>}
      <span>{!de || de === para ? para : `${de} → ${para}`}</span>
      {i.sulco != null && <span className="num"><strong>{mm(i.sulco)} mm</strong>{m.tipo !== 'cadastro' && i.sulco_antes != null && i.sulco_antes !== i.sulco && <span className="suave"> (antes {mm(i.sulco_antes)})</span>}</span>}
      {i.vida_antes != null && i.vida !== i.vida_antes && <span>agora na {i.vida}ª vida</span>}
    </div>
  )
}

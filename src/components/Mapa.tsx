import { type FormEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useGravar, usePneus, usePosicoes } from '../lib/dados.ts'
import { data, hoje, idPneu, nomePneu, vida } from '../lib/formato.ts'
import { useSessao } from '../lib/sessao.ts'
import type { Implemento, Pneu, Posicao } from '../lib/tipos.ts'
import { type BasePneu, CamposPneu, lerCamposPneu } from './CamposPneu.tsx'
import { MapaPneus } from './MapaPneus.tsx'
import { Aguardar, Campo, Erro, Ficha, Janela, Sulco } from './ui.tsx'

export function Mapa({ i }: { i: Implemento }) {
  const pos = usePosicoes(i.id)
  const pneus = usePneus({ implemento_id: i.id })
  const [aberta, setAberta] = useState<number | null>(null)
  const [ultimo, setUltimo] = useState<BasePneu & { data?: string }>({})
  return <Aguardar q={[pos, pneus]}>{() => {
    const posicoes = pos.data!
    const pneuEm = (id: number) => pneus.data!.find((t) => t.posicao_id === id)
    const p = posicoes.find((x) => x.id === aberta)
    const pneu = p && pneuEm(p.id)
    const faltam = posicoes.filter((x) => !x.usada && !pneuEm(x.id))
    const n = posicoes.length - posicoes.filter((x) => !pneuEm(x.id)).length
    const proxima = faltam.find((x) => p && x.ordem > p.ordem) ?? faltam.find((x) => x.id !== p?.id)
    return (
      <div className="duas">
        <MapaPneus i={i} posicoes={posicoes} pneuEm={pneuEm} aoTocar={(x) => setAberta(x.id)} />
        <section className="secao">
          <h2 className="num">{n} de {posicoes.length} pneus no lugar</h2>
          <div className="progresso"><i style={{ width: `${(100 * n) / posicoes.length}%` }} /></div>
          {faltam.length > 0 ? <>
            <p>Toque em um lugar vazio para cadastrar o pneu que está nele. Toque em um pneu para ver os dados.</p>
            <div><button className="botao" onClick={() => setAberta(faltam[0]!.id)}>Cadastrar {faltam[0]!.nome.toLowerCase()}</button></div>
          </> : <p>Toque em um pneu para ver os dados.</p>}
        </section>
        {p && (pneu
          ? <Janela titulo={p.nome} aoFechar={() => setAberta(null)}><Resumo t={pneu} /></Janela>
          : p.usada
            ? <Janela titulo={p.nome} aoFechar={() => setAberta(null)}><Vazia i={i} p={p} /></Janela>
            : <Janela key={p.id} titulo={p.nome} aoFechar={() => setAberta(null)}>
                <NovoPneu p={p} base={ultimo} proxima={proxima}
                  aoSalvar={(b, seguir) => { setUltimo(b); setAberta(seguir ? proxima!.id : null) }} />
              </Janela>)}
      </div>
    )
  }}</Aguardar>
}

const Vazia = ({ i, p }: { i: Implemento; p: Posicao }) => <>
  <p>Este lugar está vazio porque o pneu saiu ou mudou de posição.</p>
  {i.ativo && <div><Link className="botao primario" to={`/implementos/${i.id}/movimentar/entrada?posicao=${p.id}`}>Registrar entrada de pneu</Link></div>}
</>

function Resumo({ t }: { t: Pneu }) {
  return <>
    <div className="cabeca"><strong>{nomePneu(t)}<br />{idPneu(t)}</strong><Sulco v={t.sulco_atual} /></div>
    <Ficha itens={[
      ['Vida', vida(t.vida)], ['Banda', t.banda], ['DOT', t.dot], ['Série', t.serie],
      ['Última medição', t.ultima_medicao && data(t.ultima_medicao)],
    ]} />
    <div className="acoes"><Link className="botao" to={`/pneus/${t.id}`}>Abrir ficha do pneu</Link>
      {t.implemento_ativo && <Link className="botao" to={`/implementos/${t.implemento_id}/movimentar/troca?posicao=${t.posicao_id}`}>Trocar</Link>}</div>
  </>
}

function NovoPneu({ p, base, proxima, aoSalvar }: {
  p: Posicao; base: BasePneu & { data?: string }; proxima?: Posicao
  aoSalvar: (b: BasePneu & { data?: string }, seguir: boolean) => void
}) {
  const gravar = useGravar<object>('cadastrar_pneu')
  const { nome } = useSessao()
  const [invalido, setInvalido] = useState('')
  const seguir = useRef(false)
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const { erro, dados } = lerCamposPneu(ev.currentTarget)
    const dia = String(new FormData(ev.currentTarget).get('data'))
    setInvalido(erro)
    if (erro) return
    gravar.mutate({ ...dados, posicao_id: p.id, data: dia, vistoriador: nome }, {
      // Pneus do mesmo veículo costumam repetir marca, modelo, vida e banda.
      onSuccess: () => aoSalvar({ marca: dados.marca, modelo: dados.modelo, vida: dados.vida, banda: dados.banda, data: dia }, seguir.current),
    })
  }
  return (
    <form onSubmit={enviar}>
      <CamposPneu base={base} />
      <Campo rotulo="Data da conferência"><input type="date" name="data" required defaultValue={base.data ?? hoje()} max={hoje()} /></Campo>
      <Erro de={invalido || gravar.error} />
      <div className="acoes">
        {proxima && <button className="botao primario" disabled={gravar.isPending} onClick={() => { seguir.current = true }}>Salvar e ir para o próximo</button>}
        <button className={`botao ${proxima ? '' : 'primario'}`} disabled={gravar.isPending} onClick={() => { seguir.current = false }}>Salvar</button>
      </div>
    </form>
  )
}

import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Cabecalho, lerCabecalho } from '../components/Cabecalho.tsx'
import { CamposPneu, lerCamposPneu } from '../components/CamposPneu.tsx'
import { MapaPneus } from '../components/MapaPneus.tsx'
import { Aguardar, Campo, Erro, Janela, Placa, Sulco } from '../components/ui.tsx'
import { useGravar, useImplemento, usePneus, usePosicoes } from '../lib/dados.ts'
import { idPneu, lerDecimal, mm, nomePneu, TIPO_MOV } from '../lib/formato.ts'
import type { Implemento, Pneu, Posicao, TipoRegistro } from '../lib/tipos.ts'

const TIPOS: [TipoRegistro, string][] = [
  ['medicao', 'Anotar o sulco medido de vários pneus de uma vez'],
  ['rodizio', 'Mudar pneus de posição dentro deste veículo'],
  ['troca', 'Tirar um pneu e colocar outro no mesmo lugar'],
  ['entrada', 'Colocar um pneu do estoque em um lugar vazio'],
  ['saida', 'Tirar um pneu e deixar o lugar vazio'],
]
export const EscolherTipo = ({ id }: { id: number }) => (
  <div className="tipos">{TIPOS.map(([t, d]) => <Link key={t} to={`/implementos/${id}/movimentar/${t}`}><strong>{TIPO_MOV[t]}</strong><span className="suave">{d}</span></Link>)}</div>
)

export function Movimentar() {
  const { id, tipo } = useParams()
  const n = Number(id)
  const impl = useImplemento(n), pos = usePosicoes(n), pneus = usePneus({ implemento_id: n })
  const t = tipo as TipoRegistro
  return (
    <main>
      <Aguardar q={[impl, pos, pneus]}>{() => {
        const i = impl.data![0]
        if (!i || !TIPOS.some(([x]) => x === t)) return <p>Página não encontrada. <Link to="/">Voltar para a frota</Link></p>
        const p = { i, posicoes: pos.data!, pneus: pneus.data! }
        return <>
          <div>
            <Link className="voltar" to={`/implementos/${n}`}>‹ Voltar</Link>
            <div className="acoes" style={{ gap: 14 }}><h1>{TIPO_MOV[t]}</h1><Placa de={i.placa} /></div>
          </div>
          {t === 'medicao' ? <Medicao {...p} /> : t === 'rodizio' ? <Rodizio {...p} /> : <UmPneu key={t} tipo={t} {...p} />}
        </>
      }}</Aguardar>
    </main>
  )
}

interface Veiculo { i: Implemento; posicoes: Posicao[]; pneus: Pneu[] }
interface Item { pneu_id: number; destino_posicao_id?: number; destino_situacao?: string; sulco?: number | null }

/** Formulário comum: cabeçalho, gravação e volta para o veículo. */
function Registro({ i, tipo, itens, children, bloqueio }: {
  i: Implemento; tipo: TipoRegistro; children: ReactNode; bloqueio?: string
  itens: (f: FormData) => { erro?: string; itens: Item[] }
}) {
  const nav = useNavigate()
  const gravar = useGravar<object>('registrar_movimentacao')
  const [invalido, setInvalido] = useState('')
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget)
    const c = lerCabecalho(f), r = itens(f)
    const erro = r.erro || c.erro
    setInvalido(erro)
    if (!erro) gravar.mutate({ ...c.dados, tipo, implemento_id: i.id, itens: r.itens }, { onSuccess: () => nav(`/implementos/${i.id}?aba=historico`, { replace: true }) })
  }
  return (
    <form onSubmit={enviar}>
      {children}
      <Cabecalho kmAtual={i.tipo === 'cavalo' ? i.km_atual ?? 0 : undefined} />
      <Erro de={invalido || gravar.error} />
      <div className="acoes">
        <button className="botao primario" disabled={gravar.isPending || !!bloqueio}>{gravar.isPending ? 'Registrando…' : `Registrar ${TIPO_MOV[tipo].toLowerCase()}`}</button>
        {bloqueio && <span className="suave">{bloqueio}</span>}
      </div>
    </form>
  )
}

const lerSulco = (t: string) => {
  const n = lerDecimal(t)
  return Number.isNaN(n) || (n ?? 0) > 40 ? NaN : n
}

function Medicao({ i, posicoes, pneus }: Veiculo) {
  const [valores, setValores] = useState<Record<number, string>>({})
  const pneuEm = (id: number) => pneus.find((t) => t.posicao_id === id)
  const feitos = pneus.filter((t) => valores[t.id]?.trim())
  if (!pneus.length) return <p>Este veículo ainda não tem pneus. Cadastre-os no mapa primeiro.</p>
  return (
    <div className="duas">
      <div className="fixo"><MapaPneus i={i} posicoes={posicoes} pneuEm={pneuEm} pode={(p) => !!pneuEm(p.id)} marcadas={feitos.map((t) => t.posicao_id!)}
        aoTocar={(p) => { const e = document.getElementById(`sulco-${pneuEm(p.id)!.id}`); e?.scrollIntoView({ block: 'center' }); e?.focus({ preventScroll: true }) }} /></div>
      <Registro i={i} tipo="medicao" bloqueio={feitos.length ? '' : 'Anote o sulco de pelo menos um pneu.'}
        itens={() => {
          const itens = feitos.map((t) => ({ pneu_id: t.id, sulco: lerSulco(valores[t.id]!) }))
          const ruim = itens.find((x) => Number.isNaN(x.sulco))
          return { itens, erro: ruim && `Sulco inválido em ${idPneu(pneus.find((t) => t.id === ruim.pneu_id)!)}. Use milímetros, como 8,5.` }
        }}>
        <section>
          <h2>Sulco medido (mm)</h2>
          <p className="suave">Toque no pneu do mapa ou preencha a lista. Deixe em branco o que não mediu.</p>
          {posicoes.map((p) => {
            const t = pneuEm(p.id)
            if (!t) return null
            const n = lerSulco(valores[t.id] ?? '')
            return (
              <label key={p.id} className="medir">
                <span><strong>{p.nome}</strong><br /><span className="suave pequeno">{idPneu(t)} · último {mm(t.sulco_atual)} mm</span></span>
                <input id={`sulco-${t.id}`} inputMode="decimal" autoComplete="off" value={valores[t.id] ?? ''} onChange={(e) => setValores({ ...valores, [t.id]: e.target.value })} />
                {n != null && n > t.sulco_atual && <span className="aviso">Maior que a última medição ({mm(t.sulco_atual)} mm). Confira.</span>}
              </label>
            )
          })}
        </section>
      </Registro>
    </div>
  )
}

function Rodizio({ i, posicoes, pneus }: Veiculo) {
  // Onde cada pneu vai ficar. Começa como está hoje.
  const [lugar, setLugar] = useState<Record<number, number>>(() => Object.fromEntries(pneus.map((t) => [t.id, t.posicao_id!])))
  const [passos, setPassos] = useState<Record<number, number>[]>([])
  const [origem, setOrigem] = useState<number | null>(null)
  const pneuEm = (pos: number) => pneus.find((t) => lugar[t.id] === pos)
  const nome = (id: number) => posicoes.find((p) => p.id === id)!.nome
  const mudaram = pneus.filter((t) => lugar[t.id] !== t.posicao_id)
  const tocar = (p: Posicao) => {
    if (origem == null) return pneuEm(p.id) && setOrigem(p.id)
    if (origem === p.id) return setOrigem(null)
    const a = pneuEm(origem)!, b = pneuEm(p.id)
    setPassos([...passos, lugar])
    setLugar({ ...lugar, [a.id]: p.id, ...(b ? { [b.id]: origem } : {}) })
    setOrigem(null)
  }
  return (
    <div className="duas">
      <div className="fixo secao">
        <p role="status"><strong>{origem == null ? 'Toque no pneu que vai mudar de lugar.' : `Agora toque no destino de ${idPneu(pneuEm(origem)!)}.`}</strong></p>
        <MapaPneus i={i} posicoes={posicoes} pneuEm={pneuEm} aoTocar={tocar} pode={(p) => origem != null || !!pneuEm(p.id)}
          marcadas={origem != null ? [origem] : mudaram.map((t) => lugar[t.id]!)} />
      </div>
      <Registro i={i} tipo="rodizio" bloqueio={mudaram.length ? '' : 'Mude pelo menos um pneu de lugar.'}
        itens={(f) => {
          const itens = mudaram.map((t) => ({ pneu_id: t.id, destino_posicao_id: lugar[t.id]!, sulco: lerSulco(String(f.get(`s${t.id}`))) }))
          return { itens, erro: itens.some((x) => Number.isNaN(x.sulco)) ? 'Sulco inválido. Use milímetros, como 8,5.' : '' }
        }}>
        <section className="secao">
          <div className="cabeca"><h2>Mudanças</h2>
            {passos.length > 0 && <button type="button" className="link" onClick={() => { setLugar(passos.at(-1)!); setPassos(passos.slice(0, -1)); setOrigem(null) }}>Desfazer última</button>}</div>
          {mudaram.length === 0 && <p className="suave">Ao tocar em dois pneus, eles trocam de lugar entre si.</p>}
          <div>{mudaram.map((t) => (
            <label key={t.id} className="medir">
              <span><strong>{idPneu(t)}</strong><br /><span className="pequeno">{t.posicao_nome} → {nome(lugar[t.id]!)}</span></span>
              <input name={`s${t.id}`} inputMode="decimal" autoComplete="off" placeholder={`${mm(t.sulco_atual)} mm`} aria-label={`Sulco de ${idPneu(t)}, opcional`} />
            </label>
          ))}</div>
          {mudaram.length > 0 && <p className="suave pequeno">O sulco é opcional: preencha se mediu durante o rodízio.</p>}
        </section>
      </Registro>
    </div>
  )
}

/** Entrada, saída e troca: um lugar por vez. */
function UmPneu({ tipo, i, posicoes, pneus }: Veiculo & { tipo: 'entrada' | 'saida' | 'troca' }) {
  const [params] = useSearchParams()
  const estoque = usePneus({ situacao: 'estoque' })
  const pneuEm = (id: number) => pneus.find((t) => t.posicao_id === id)
  const pode = (p: Posicao) => (tipo === 'entrada' ? !pneuEm(p.id) : !!pneuEm(p.id))
  const [posId, setPosId] = useState<number | null>(() => {
    const p = posicoes.find((x) => x.id === Number(params.get('posicao')))
    return p && pode(p) ? p.id : null
  })
  const [novoId, setNovoId] = useState('')
  const [cadastrando, setCadastrando] = useState(false)
  const pos = posicoes.find((p) => p.id === posId)
  const sai = tipo !== 'entrada' && pos ? pneuEm(pos.id) : undefined
  const entra = estoque.data?.find((t) => t.id === Number(novoId))

  if (!posicoes.some(pode)) return <p>{tipo === 'entrada' ? 'Todos os lugares deste veículo estão ocupados. Use a troca.' : 'Este veículo não tem pneus para tirar.'}</p>
  return (
    <div className="duas">
      <div className="fixo secao">
        <p role="status"><strong>{pos ? pos.nome : tipo === 'entrada' ? 'Toque no lugar vazio que vai receber o pneu.' : 'Toque no pneu que vai sair.'}</strong></p>
        <MapaPneus i={i} posicoes={posicoes} pneuEm={pneuEm} pode={pode} marcadas={posId ? [posId] : []} aoTocar={(p) => setPosId(p.id)} />
      </div>
      <Registro i={i} tipo={tipo} bloqueio={!pos ? 'Escolha o lugar no mapa.' : tipo !== 'saida' && !entra ? 'Escolha o pneu que entra.' : ''}
        itens={(f) => {
          const sulcoSai = lerSulco(String(f.get('sulco_sai') ?? '')), sulcoEntra = lerSulco(String(f.get('sulco_entra') ?? ''))
          return {
            erro: Number.isNaN(sulcoSai) || Number.isNaN(sulcoEntra) ? 'Sulco inválido. Use milímetros, como 8,5.' : '',
            itens: [
              ...(sai ? [{ pneu_id: sai.id, destino_situacao: String(f.get('destino')), sulco: sulcoSai }] : []),
              ...(entra && tipo !== 'saida' ? [{ pneu_id: entra.id, destino_posicao_id: pos!.id, sulco: sulcoEntra }] : []),
            ],
          }
        }}>
        {tipo !== 'entrada' && <section className="secao">
          <h2>Pneu que sai</h2>
          {sai ? <>
            <div className="cabeca"><span><strong>{idPneu(sai)}</strong> · {nomePneu(sai)}</span><Sulco v={sai.sulco_atual} /></div>
            <div className="campos">
              <Campo rotulo="Vai para"><select name="destino" required defaultValue=""><option value="" disabled>Escolha…</option><option value="estoque">Estoque</option><option value="recapagem">Recapagem</option><option value="descartado">Descarte</option></select></Campo>
              <Campo rotulo="Sulco na saída (mm)" dica="Opcional"><input key={sai.id} name="sulco_sai" inputMode="decimal" autoComplete="off" /></Campo>
            </div>
          </> : <p className="suave">Nenhum pneu escolhido ainda.</p>}
        </section>}
        {tipo !== 'saida' && <section className="secao">
          <h2>Pneu que entra</h2>
          <div className="campos">
            <Campo rotulo="Pneu do estoque" larga>
              <select value={novoId} onChange={(e) => setNovoId(e.target.value)}>
                <option value="">{estoque.data?.length === 0 ? 'Estoque vazio' : 'Escolha…'}</option>
                {estoque.data?.map((t) => <option key={t.id} value={t.id}>{idPneu(t)} · {nomePneu(t)} · {t.vida}ª vida · {mm(t.sulco_atual)} mm</option>)}
              </select>
            </Campo>
            {entra && <Campo rotulo="Sulco na entrada (mm)" dica={`Opcional. Último: ${mm(entra.sulco_atual)} mm`}><input key={entra.id} name="sulco_entra" inputMode="decimal" autoComplete="off" /></Campo>}
          </div>
          <div><button type="button" className="link" onClick={() => setCadastrando(true)}>O pneu ainda não está no sistema: cadastrar</button></div>
        </section>}
      </Registro>
      {cadastrando && <Janela titulo="Cadastrar pneu que entra" aoFechar={() => setCadastrando(false)}>
        <CadastroRapido aoSalvar={(id) => { setNovoId(String(id)); setCadastrando(false) }} />
      </Janela>}
    </div>
  )
}

function CadastroRapido({ aoSalvar }: { aoSalvar: (id: number) => void }) {
  const gravar = useGravar<object>('cadastrar_pneu')
  const [invalido, setInvalido] = useState('')
  return (
    <form onSubmit={(ev) => {
      ev.preventDefault()
      const { erro, dados } = lerCamposPneu(ev.currentTarget)
      setInvalido(erro)
      if (!erro) gravar.mutate(dados, { onSuccess: aoSalvar })
    }}>
      <CamposPneu />
      <Erro de={invalido || gravar.error} />
      <button className="botao primario" disabled={gravar.isPending}>Salvar e usar este pneu</button>
    </form>
  )
}

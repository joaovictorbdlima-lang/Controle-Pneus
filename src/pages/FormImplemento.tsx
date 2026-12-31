import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { MiniEixos } from '../components/MiniEixos.tsx'
import { Aguardar, Campo, Erro } from '../components/ui.tsx'
import { useGravar, useImplemento, useMotoristas } from '../lib/dados.ts'
import { lerInteiro } from '../lib/formato.ts'
import { contarPneus, DISPOSICOES, ESTEPES_PADRAO, TANQUES } from '../lib/layouts.ts'
import type { Estepe, Implemento, Rodado, TipoImplemento } from '../lib/tipos.ts'

export function FormImplemento() {
  const { id } = useParams()
  return id ? <Editar id={Number(id)} /> : <Formulario />
}
function Editar({ id }: { id: number }) {
  const q = useImplemento(id)
  return <Aguardar q={[q]}>{() => q.data![0] ? <Formulario atual={q.data![0]} /> : <main><p>Implemento não encontrado.</p></main>}</Aguardar>
}

function Formulario({ atual }: { atual?: Implemento }) {
  const nav = useNavigate()
  const salvar = useGravar<object>('salvar_implemento')
  const motoristas = useMotoristas()
  const [tipo, setTipo] = useState<TipoImplemento>(atual?.tipo ?? 'cavalo')
  const [disposicao, setDisposicao] = useState(atual?.disposicao ?? '')
  const [eixos, setEixos] = useState<Rodado[]>(atual?.eixos ?? [])
  const [estepes, setEstepes] = useState<Estepe[]>(atual?.estepes ?? ESTEPES_PADRAO.cavalo)
  const [tanque, setTanque] = useState(atual ? !!(atual.tipo_tanque || atual.capacidade_litros) : false)
  const [ativo, setAtivo] = useState(atual?.ativo ?? true)
  const [invalido, setInvalido] = useState('')

  const trocarTipo = (t: TipoImplemento) => {
    setTipo(t); setDisposicao(''); setEixos([]); setEstepes(ESTEPES_PADRAO[t]); setTanque(t === 'carreta')
  }
  const mudarEixos = (e: Rodado[]) => {
    setEixos(e)
    const padrao = DISPOSICOES[tipo].filter((d) => d.eixos.join() === e.join())
    if (!padrao.some((d) => d.nome === disposicao)) setDisposicao(padrao[0]?.nome ?? `${e.length} eixos (especial)`)
  }
  const mudarEstepe = (t: Estepe, n: number) => {
    const quantos = (x: Estepe) => (x === t ? n : estepes.filter((e) => e === x).length)
    setEstepes([...Array<Estepe>(quantos('liso')).fill('liso'), ...Array<Estepe>(quantos('borrachudo')).fill('borrachudo')])
  }

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = Object.fromEntries(new FormData(ev.currentTarget)) as Record<string, string>
    const inteiros = { km_atual: lerInteiro(f.km_atual ?? ''), ano: lerInteiro(f.ano ?? ''), capacidade_litros: tanque ? lerInteiro(f.capacidade_litros ?? '') : null }
    const ruim = Object.entries(inteiros).find(([, v]) => Number.isNaN(v))
    if (ruim) return setInvalido(`Use só números em ${{ km_atual: 'quilometragem', ano: 'ano', capacidade_litros: 'capacidade' }[ruim[0]]}.`)
    if (!/^[A-Z]{3}\d[A-Z\d]\d{2}$/.test(f.placa!.toUpperCase().replace(/[^A-Z\d]/g, ''))) return setInvalido('Placa inválida. Use ABC-1234 ou ABC1D23.')
    setInvalido('')
    salvar.mutate(
      { ...f, ...inteiros, tipo_tanque: tanque ? f.tipo_tanque : null, id: atual?.id ?? null, tipo, disposicao, eixos, estepes, ativo },
      { onSuccess: (id) => nav(`/implementos/${id}`, { replace: true }) },
    )
  }

  return (
    <main>
      <div>
        <Link className="voltar" to={atual ? `/implementos/${atual.id}` : '/'}>‹ Voltar</Link>
        <h1>{atual ? 'Editar implemento' : 'Novo implemento'}</h1>
      </div>
      <form onSubmit={enviar}>
        {!atual && (
          <div className="seg" style={{ justifySelf: 'start' }} role="group" aria-label="Tipo">
            {(['cavalo', 'carreta'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={tipo === t} onClick={() => tipo !== t && trocarTipo(t)}>{t === 'cavalo' ? 'Cavalo' : 'Carreta'}</button>
            ))}
          </div>
        )}

        <section className="secao">
          <h2>Disposição dos eixos</h2>
          <div className="opcoes">
            {DISPOSICOES[tipo].map((d) => (
              <button key={d.nome} type="button" className="opcao" aria-pressed={d.nome === disposicao} onClick={() => { setDisposicao(d.nome); setEixos(d.eixos) }}>
                <MiniEixos tipo={tipo} eixos={d.eixos} />{d.nome}<small>{contarPneus(d.eixos)} pneus</small>
              </button>
            ))}
          </div>
          {eixos.length > 0 && <>
            <div>
              {eixos.map((e, i) => (
                <div className="eixo-linha" key={i}>
                  <span>Eixo {i + 1}</span>
                  <div className="seg" role="group" aria-label={`Rodado do eixo ${i + 1}`}>
                    {(['simples', 'duplo'] as const).map((r) => (
                      <button key={r} type="button" aria-pressed={e === r} onClick={() => mudarEixos(eixos.map((x, j) => (j === i ? r : x)))}>{r === 'simples' ? 'Simples' : 'Duplo'}</button>
                    ))}
                  </div>
                </div>
              ))}
              {(['liso', 'borrachudo'] as const).map((t) => {
                const n = estepes.filter((e) => e === t).length
                return (
                  <div className="eixo-linha" key={t}>
                    <span>Estepe {t}</span>
                    <div className="seg" role="group" aria-label={`Quantidade de estepe ${t}`}>
                      <button type="button" aria-label="Menos" disabled={n === 0} onClick={() => mudarEstepe(t, n - 1)}>−</button>
                      <output>{n}</output>
                      <button type="button" aria-label="Mais" disabled={n === 3} onClick={() => mudarEstepe(t, n + 1)}>+</button>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="cabeca">
              <strong>{eixos.length} {eixos.length === 1 ? 'eixo' : 'eixos'}, {contarPneus(eixos)} pneus + {estepes.length} {estepes.length === 1 ? 'estepe' : 'estepes'}</strong>
              <span className="acoes">
                <button type="button" className="link" disabled={eixos.length >= 9} onClick={() => mudarEixos([...eixos, 'duplo'])}>Adicionar eixo</button>
                {eixos.length > 1 && <button type="button" className="link" onClick={() => mudarEixos(eixos.slice(0, -1))}>Remover eixo</button>}
              </span>
            </div>
          </>}
        </section>

        {eixos.length === 0 ? <p className="suave">Escolha a disposição para continuar o cadastro.</p> : <>
          <section className="secao">
            <h2>Dados</h2>
            <div className="campos tres">
              <Campo rotulo="Placa"><input name="placa" required maxLength={8} autoCapitalize="characters" autoComplete="off" defaultValue={atual?.placa} placeholder="ABC1D23" /></Campo>
              {tipo === 'cavalo' && <Campo rotulo="Quilometragem"><input name="km_atual" required inputMode="numeric" defaultValue={atual?.km_atual ?? ''} /></Campo>}
              <Campo rotulo="Marca"><input name="marca" defaultValue={atual?.marca ?? ''} placeholder={tipo === 'cavalo' ? 'Scania' : 'Randon'} /></Campo>
              <Campo rotulo="Modelo"><input name="modelo" required defaultValue={atual?.modelo} placeholder={tipo === 'cavalo' ? 'R 450' : 'Tanque'} /></Campo>
              <Campo rotulo="Ano"><input name="ano" inputMode="numeric" maxLength={4} defaultValue={atual?.ano ?? ''} /></Campo>
              {tipo === 'cavalo' && <Campo rotulo="Motorista">
                <input name="motorista" list="motoristas" autoComplete="off" defaultValue={atual?.motorista ?? ''} />
                <datalist id="motoristas">{motoristas.data?.map((m) => <option key={m.id} value={m.nome} />)}</datalist>
              </Campo>}
            </div>
          </section>

          <section className="secao">
            <label className="marcar"><input type="checkbox" checked={tanque} onChange={(e) => setTanque(e.target.checked)} /> Tem tanque</label>
            {tanque && <div className="campos">
              <Campo rotulo="Tipo do tanque">
                <input name="tipo_tanque" list="tanques" autoComplete="off" defaultValue={atual?.tipo_tanque ?? ''} />
                <datalist id="tanques">{TANQUES.map((t) => <option key={t} value={t} />)}</datalist>
              </Campo>
              <Campo rotulo="Capacidade (litros)"><input name="capacidade_litros" inputMode="numeric" defaultValue={atual?.capacidade_litros ?? ''} /></Campo>
            </div>}
          </section>

          <section className="secao">
            <h2>Outros detalhes</h2>
            <div className="campos tres">
              <Campo rotulo="Nº de frota"><input name="numero_frota" defaultValue={atual?.numero_frota ?? ''} /></Campo>
              <Campo rotulo="Cor"><input name="cor" defaultValue={atual?.cor ?? ''} /></Campo>
              <Campo rotulo="Chassi"><input name="chassi" autoCapitalize="characters" defaultValue={atual?.chassi ?? ''} /></Campo>
              <Campo rotulo="Renavam"><input name="renavam" inputMode="numeric" defaultValue={atual?.renavam ?? ''} /></Campo>
              <Campo rotulo="Observações" larga><textarea name="observacoes" defaultValue={atual?.observacoes ?? ''} /></Campo>
            </div>
            {atual && <label className="marcar"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} /> Ativo na frota (desmarque se foi vendido ou parado)</label>}
          </section>

          <Erro de={invalido || salvar.error} />
          <div className="acoes"><button className="botao primario" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</button></div>
        </>}
      </form>
    </main>
  )
}

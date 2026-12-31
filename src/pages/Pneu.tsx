import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CamposPneu, lerCamposPneu } from '../components/CamposPneu.tsx'
import { ForaDoVeiculo } from '../components/ForaDoVeiculo.tsx'
import { Historico } from '../components/Historico.tsx'
import { Aguardar, Confirmar, Erro, Ficha, Janela, Placa, Sulco } from '../components/ui.tsx'
import { useGravar, usePneus } from '../lib/dados.ts'
import { data, idPneu, nomePneu, SITUACAO, vida } from '../lib/formato.ts'
import type { Pneu } from '../lib/tipos.ts'

export function PaginaPneu() {
  const id = Number(useParams().id)
  const q = usePneus({ id })
  return <main><Aguardar q={[q]}>{() => q.data![0] ? <Detalhe t={q.data![0]} /> : <p>Pneu não encontrado. <Link to="/pneus">Voltar para os pneus</Link></p>}</Aguardar></main>
}

function Detalhe({ t }: { t: Pneu }) {
  const nav = useNavigate()
  const [janela, setJanela] = useState<'editar' | 'excluir' | null>(null)
  const excluir = useGravar<object>('excluir_pneu')
  const fechar = () => setJanela(null)
  return <>
    <div className="secao">
      <button className="link voltar" onClick={() => nav(-1)}>‹ Voltar</button>
      <div className="cabeca"><h1>{idPneu(t)}</h1><Sulco v={t.sulco_atual} /></div>
      {t.implemento_id
        ? <div className="acoes"><Link to={`/implementos/${t.implemento_id}`} style={{ color: 'inherit', textDecoration: 'none' }}><Placa de={t.implemento_placa!} /></Link><strong>{t.posicao_nome}</strong></div>
        : <strong>{SITUACAO[t.situacao]}</strong>}
    </div>
    <Ficha itens={[
      ['Pneu', nomePneu(t)], ['Vida', vida(t.vida)], ['Banda', t.banda], ['DOT', t.dot], ['Fogo', t.fogo], ['Série', t.serie],
      ['Última medição', t.ultima_medicao && data(t.ultima_medicao)],
    ]} />
    <div className="acoes" style={{ gap: 20 }}>
      <button className="botao" onClick={() => setJanela('editar')}>Corrigir dados</button>
      {!t.movimentado && <button className="link perigo" onClick={() => setJanela('excluir')}>Excluir</button>}
    </div>
    <ForaDoVeiculo t={t} />
    <section className="secao"><h2>Histórico</h2><Historico pneu_id={t.id} /></section>
    {janela === 'editar' && <Editar t={t} aoFechar={fechar} />}
    {janela === 'excluir' && <Confirmar titulo="Excluir pneu" acao="Excluir" ocupado={excluir.isPending} erro={excluir.error}
      texto="Use para apagar um cadastro errado. O lugar no mapa volta a ficar livre." aoFechar={fechar}
      aoConfirmar={() => excluir.mutate({ id: t.id }, { onSuccess: () => nav(t.implemento_id ? `/implementos/${t.implemento_id}` : '/pneus', { replace: true }) })} />}
  </>
}

function Editar({ t, aoFechar }: { t: Pneu; aoFechar: () => void }) {
  const gravar = useGravar<object, null>('editar_pneu')
  const [invalido, setInvalido] = useState('')
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const { erro, dados } = lerCamposPneu(ev.currentTarget)
    setInvalido(erro)
    if (!erro) gravar.mutate({ ...dados, id: t.id }, { onSuccess: aoFechar })
  }
  return (
    <Janela titulo="Corrigir dados do pneu" aoFechar={aoFechar}>
      <form onSubmit={enviar}>
        <CamposPneu base={t} sulcoTravado={t.movimentado} />
        {t.movimentado && <p className="suave pequeno">O sulco vem das medições. Para mudar, registre uma medição.</p>}
        <Erro de={invalido || gravar.error} />
        <button className="botao primario" disabled={gravar.isPending}>Salvar</button>
      </form>
    </Janela>
  )
}

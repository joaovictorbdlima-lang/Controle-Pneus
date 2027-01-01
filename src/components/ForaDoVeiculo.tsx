import { type FormEvent, useState } from 'react'
import { useGravar } from '../lib/dados.ts'
import { lerDecimal } from '../lib/formato.ts'
import type { Pneu } from '../lib/tipos.ts'
import { Cabecalho, lerCabecalho } from './Cabecalho.tsx'
import { Campo, Erro, Janela } from './ui.tsx'

type Acao = 'enviar' | 'recapado' | 'recusado' | 'descartar'
const TITULO: Record<Acao, string> = {
  enviar: 'Enviar para recapagem', recapado: 'Voltou recapado', recusado: 'Voltou sem recapar', descartar: 'Descartar',
}

/** Recapagem e descarte de pneus que não estão montados. */
export function ForaDoVeiculo({ t }: { t: Pneu }) {
  const [acao, setAcao] = useState<Acao | null>(null)
  const opcoes: Acao[] = t.situacao === 'estoque' ? ['enviar', 'descartar'] : t.situacao === 'recapagem' ? ['recapado', 'recusado', 'descartar'] : []
  if (!opcoes.length) return null
  return (
    <div className="acoes">
      {opcoes.map((a) => <button key={a} className="botao" onClick={() => setAcao(a)}>{TITULO[a]}</button>)}
      {acao && <Janela titulo={TITULO[acao]} aoFechar={() => setAcao(null)}><Formulario t={t} acao={acao} aoSalvar={() => setAcao(null)} /></Janela>}
    </div>
  )
}

function Formulario({ t, acao, aoSalvar }: { t: Pneu; acao: Acao; aoSalvar: () => void }) {
  const gravar = useGravar<object>('mudar_situacao_pneu')
  const [invalido, setInvalido] = useState('')
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget)
    const { dados } = lerCabecalho(f)
    const sulco = lerDecimal(String(f.get('sulco') ?? ''))
    if (Number.isNaN(sulco) || (sulco ?? 0) > 40) return setInvalido('Sulco inválido. Use milímetros, como 18.')
    setInvalido('')
    gravar.mutate({
      ...dados, pneu_id: t.id, sulco, banda: f.get('banda'), recapado: acao === 'recapado',
      situacao: { enviar: 'recapagem', recapado: 'estoque', recusado: 'estoque', descartar: 'descartado' }[acao],
    }, { onSuccess: aoSalvar })
  }
  return (
    <form onSubmit={enviar}>
      {acao === 'recapado' && <div className="campos">
        <Campo rotulo="Banda" dica={`O pneu passa para a ${t.vida + 1}ª vida`}><input name="banda" required autoComplete="off" /></Campo>
        <Campo rotulo="Sulco novo (mm)"><input name="sulco" required inputMode="decimal" autoComplete="off" /></Campo>
      </div>}
      <Cabecalho />
      <Erro de={invalido || gravar.error} />
      <button className="botao primario" disabled={gravar.isPending}>Registrar</button>
    </form>
  )
}

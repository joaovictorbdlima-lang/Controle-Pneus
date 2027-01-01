import { type ReactNode, useEffect, useRef } from 'react'
import { mensagemErro, mm, nivel, placa } from '../lib/formato.ts'
import { useConfiguracao } from '../lib/dados.ts'

export function Campo(p: { rotulo: string; dica?: ReactNode; aviso?: ReactNode; larga?: boolean; children: ReactNode }) {
  return (
    <label className={`campo ${p.larga ? 'larga' : ''}`}>
      <span>{p.rotulo}</span>
      {p.children}
      {p.aviso ? <small className="aviso">{p.aviso}</small> : p.dica && <small>{p.dica}</small>}
    </label>
  )
}

export function Janela(p: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={p.titulo} onCancel={(e) => { e.preventDefault(); p.aoFechar() }}>
      <div>
        <header>
          <h2>{p.titulo}</h2>
          <button type="button" className="fechar" aria-label="Fechar" onClick={p.aoFechar}>×</button>
        </header>
        {p.children}
      </div>
    </dialog>
  )
}

export function Confirmar(p: { titulo: string; texto: string; acao: string; ocupado: boolean; erro: unknown; aoConfirmar: () => void; aoFechar: () => void }) {
  return (
    <Janela titulo={p.titulo} aoFechar={p.aoFechar}>
      <p>{p.texto}</p>
      <Erro de={p.erro} />
      <div className="acoes">
        <button className="botao perigo" disabled={p.ocupado} onClick={p.aoConfirmar}>{p.acao}</button>
        <button className="botao" onClick={p.aoFechar}>Cancelar</button>
      </div>
    </Janela>
  )
}

export const Erro = ({ de }: { de: unknown }) => (de ? <p className="erro" role="alert">{mensagemErro(de)}</p> : null)
export const Placa = ({ de, t = '' }: { de: string; t?: 'mini' | 'grande' | '' }) => <span className={`placa ${t}`}>{placa(de)}</span>

export function Sulco({ v }: { v: number }) {
  const n = nivel(v, useConfiguracao())
  return <span className={`selo num ${n}`}>{mm(v)} mm<span className="oculto">{n === 'ok' ? '' : n === 'alerta' ? ' (atenção)' : ' (crítico)'}</span></span>
}

/** Mostra carregando, erro ou o conteúdo. */
export function Aguardar(p: { q: { isPending: boolean; error: unknown; refetch: () => unknown }[]; children: () => ReactNode }) {
  const falha = p.q.find((x) => x.error)
  if (falha) return <div className="secao"><Erro de={falha.error} /><button className="botao" onClick={() => p.q.forEach((x) => x.refetch())}>Tentar de novo</button></div>
  if (p.q.some((x) => x.isPending)) return <p className="carregando">Carregando…</p>
  return <>{p.children()}</>
}

export function Ficha({ itens }: { itens: [rotulo: string, valor: ReactNode, larga?: boolean][] }) {
  return (
    <dl className="ficha">
      {itens.filter(([, v]) => v != null && v !== '' && v !== false).map(([r, v, larga]) => (
        <div key={r} className={larga ? 'larga' : ''}><dt>{r}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  )
}

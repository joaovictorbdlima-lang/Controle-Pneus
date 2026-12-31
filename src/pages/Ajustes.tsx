import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Aguardar, Campo, Confirmar, Erro } from '../components/ui.tsx'
import { banco, modoDemo } from '../lib/banco.ts'
import { lerDecimal } from '../lib/formato.ts'
import { useLer } from '../lib/dados.ts'
import { useSessao } from '../lib/sessao.ts'
import type { Configuracao } from '../lib/tipos.ts'

export function Ajustes() {
  const q = useLer<Configuracao>('configuracoes')
  const { nome, email, sair } = useSessao()
  return (
    <main>
      <h1>Ajustes</h1>
      <Aguardar q={[q]}>{() => <Limites c={q.data![0]!} />}</Aguardar>
      {sair && <section className="secao"><h2>Conta</h2><p>{nome}<br /><span className="suave">{email}</span></p><div><button className="botao" onClick={sair}>Sair</button></div></section>}
      {modoDemo && <Apagar />}
    </main>
  )
}

function Limites({ c }: { c: Configuracao }) {
  const qc = useQueryClient()
  const [invalido, setInvalido] = useState('')
  const gravar = useMutation({
    mutationFn: async (v: { sulco_alerta: number; sulco_critico: number }) => (await banco()).atualizar('configuracoes', true, v),
    onSuccess: () => qc.invalidateQueries(),
  })
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget)
    const a = lerDecimal(String(f.get('a'))), k = lerDecimal(String(f.get('k')))
    if (a == null || k == null || !(a <= 40) || !(k <= a)) return setInvalido('Use milímetros, com o crítico menor ou igual ao de atenção.')
    setInvalido('')
    gravar.mutate({ sulco_alerta: a, sulco_critico: k })
  }
  return (
    <form onSubmit={enviar} className="secao" style={{ maxWidth: 520 }} onChange={() => gravar.reset()}>
      <h2>Alerta de sulco baixo</h2>
      <div className="campos">
        <Campo rotulo="Atenção até (mm)" dica="Pneu fica amarelo"><input name="a" inputMode="decimal" required defaultValue={c.sulco_alerta.toLocaleString('pt-BR')} /></Campo>
        <Campo rotulo="Crítico até (mm)" dica="Pneu fica vermelho. O mínimo legal é 1,6 mm"><input name="k" inputMode="decimal" required defaultValue={c.sulco_critico.toLocaleString('pt-BR')} /></Campo>
      </div>
      <Erro de={invalido || gravar.error} />
      <div className="acoes"><button className="botao primario" disabled={gravar.isPending}>Salvar limites</button>{gravar.isSuccess && <span role="status">Limites salvos.</span>}</div>
    </form>
  )
}

function Apagar() {
  const qc = useQueryClient()
  const [aberta, setAberta] = useState(false)
  const apagar = useMutation({
    mutationFn: async () => { await banco(); await (await import('../lib/demo.ts')).apagarTudo() },
    onSuccess: () => { setAberta(false); return qc.invalidateQueries() },
  })
  return (
    <section className="secao">
      <h2>Demonstração</h2>
      <p>Apague a frota de exemplo para testar com os seus próprios veículos.</p>
      <div><button className="botao perigo" onClick={() => setAberta(true)}>Apagar tudo e começar do zero</button></div>
      {aberta && <Confirmar titulo="Apagar tudo" texto="Todos os veículos, pneus e movimentações deste navegador serão apagados." acao="Apagar tudo"
        ocupado={apagar.isPending} erro={apagar.error} aoConfirmar={() => apagar.mutate()} aoFechar={() => setAberta(false)} />}
    </section>
  )
}

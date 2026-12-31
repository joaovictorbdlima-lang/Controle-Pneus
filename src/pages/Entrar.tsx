import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { Aguardar, Campo } from '../components/ui.tsx'
import { mensagemErro } from '../lib/formato.ts'
import { bancoNuvem, supabase } from '../lib/nuvem.ts'
import type { Perfil } from '../lib/tipos.ts'
import { Sessao } from '../lib/sessao.ts'

/** Só na nuvem: pede login e confere se o usuário já foi liberado. */
export default function Portao({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [sessao, setSessao] = useState<Session | null>()
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])
  const uid = sessao?.user.id
  const perfil = useQuery({ queryKey: ['perfil', uid], enabled: !!uid, queryFn: () => bancoNuvem.ler<Perfil>('perfis', { igual: { id: uid! } }) })
  const sair = async () => { await supabase.auth.signOut({ scope: 'local' }); qc.clear() }

  if (sessao === undefined) return <p className="carregando">Carregando…</p>
  if (!sessao) return <Login />
  return <Aguardar q={[perfil]}>{() => {
    const p = perfil.data![0]
    if (!p?.ativo) return <main><h1>Acesso ainda não liberado</h1><p>Peça ao administrador para liberar {sessao.user.email}.</p><button className="botao" onClick={sair}>Sair</button></main>
    return <Sessao value={{ nome: p.nome, email: sessao.user.email, sair }}>{children}</Sessao>
  }}</Aguardar>
}

function Login() {
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const entrar = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget)
    setOcupado(true)
    const { error } = await supabase.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('senha')) })
    setOcupado(false)
    if (error) setErro(error.code === 'invalid_credentials' ? 'E-mail ou senha incorretos.' : mensagemErro(error))
  }
  return (
    <main style={{ maxWidth: 420, paddingTop: '12vh' }}>
      <h1>Controle de pneus</h1>
      <form onSubmit={entrar}>
        <Campo rotulo="E-mail"><input name="email" type="email" required autoComplete="username" /></Campo>
        <Campo rotulo="Senha"><input name="senha" type="password" required autoComplete="current-password" /></Campo>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="botao primario" disabled={ocupado}>Entrar</button>
      </form>
    </main>
  )
}

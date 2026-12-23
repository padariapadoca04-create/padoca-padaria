import { useState } from 'react'
import { sb, erroMsg } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [load, setLoad] = useState(false)
  async function entrar(e: React.FormEvent) {
    e.preventDefault(); setErro(''); setLoad(true)
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha })
    setLoad(false)
    if (error) setErro(erroMsg(error))
  }
  return (
    <div className="login">
      <form className="lbox" onSubmit={entrar}>
        <img src="/img/logo.png" alt="Padoca" />
        <h1 className="logo">PADOCA</h1>
        <small>PANIFICADORA · SISTEMA DE VENDAS</small>
        <div className="fld"><label>E-mail</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required /></div>
        <div className="fld"><label>Senha</label><input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></div>
        {erro && <p className="low">{erro}</p>}
        <button className="btn gold w" disabled={load}>{load ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb } from './lib/supabase'
import { instalarVoltar } from './lib/voltar'
import { AppProvider, useApp } from './store'
import { Ico } from './components/ui'
import { VendaPanel } from './components/VendaPanel'
import Login from './pages/Login'
import Comandas from './pages/Comandas'
import Vendas from './pages/Vendas'
import Produtos from './pages/Produtos'
import Compras from './pages/Compras'
import Ajustes from './pages/Ajustes'

const NAV = [
  { k: 'vender', t: 'Vender' }, { k: 'comandas', t: 'Comandas' }, { k: 'vendas', t: 'Vendas' },
  { k: 'compras', t: 'Compras' }, { k: 'produtos', t: 'Produtos' }, { k: 'ajustes', t: 'Ajustes' },
] as const
type Tela = (typeof NAV)[number]['k']

export default function App() {
  const [sess, setSess] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSess(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSess(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (sess === undefined) return <div className="boot"><img src="/img/logo.png" alt="" /></div>
  if (!sess) return <Login />
  return <AppProvider><Shell /></AppProvider>
}

function Shell() {
  const { cfg } = useApp()
  const [tela, setTelaRaw] = useState<Tela>(() => (localStorage.getItem('tela') as Tela) || 'vender')
  const [abrir, setAbrir] = useState<number | null>(null)
  const pilha = useRef<Tela[]>([])
  const telaRef = useRef(tela); telaRef.current = tela
  const setTela = (t: Tela) => { if (t !== telaRef.current) pilha.current.push(telaRef.current); setTelaRaw(t) }
  useEffect(() => { try { localStorage.setItem('tela', tela) } catch {} }, [tela])
  useEffect(() => instalarVoltar(() => {
    const ant = pilha.current.pop() || (telaRef.current !== 'vender' ? 'vender' : null)
    if (!ant) return false
    setTelaRaw(ant); return true
  }), [])

  return (
    <div className="app">
      <nav className="side">
        {NAV.map((n) => (
          <button key={n.k} className={'nav' + (tela === n.k ? ' on' : '')} onClick={() => setTela(n.k)}>
            {(Ico as any)[n.k]}{n.t}
          </button>
        ))}
      </nav>
      <main className="main">
        <header className="top">
          <div className="brand"><img src="/img/logo.png" alt="" />
            <div><h1 className="logo">PADOCA</h1><small>PANIFICADORA</small></div></div>
          <span className="pill">
            {Ico.vender}
            <span>{cfg?.nfce_ativa ? `NFC-e · ${cfg.nfce_ambiente === 'producao' ? 'Produção' : 'Homologação'}` : 'NFC-e · em breve'}</span>
          </span>
        </header>
        {tela === 'vender' && <VendaPanel modo="caixa" abrir={abrir} onAberto={() => setAbrir(null)} />}
        {tela === 'comandas' && <Comandas noCaixa={(n) => { setAbrir(n); setTela('vender') }} />}
        {tela === 'vendas' && <Vendas />}
        {tela === 'compras' && <Compras />}
        {tela === 'produtos' && <Produtos />}
        {tela === 'ajustes' && <Ajustes />}
      </main>
    </div>
  )
}

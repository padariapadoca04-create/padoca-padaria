import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { sb, type Config, type Produto, type Comanda, type Categoria } from './lib/supabase'

type Ctx = {
  cfg: Config | null
  produtos: Produto[]
  comandas: Comanda[]
  categorias: Categoria[]
  recarregar: () => Promise<void>
  salvarCfg: (c: Partial<Config>) => Promise<void>
  toast: (m: string, erro?: boolean) => void
}
const C = createContext<Ctx>(null as any)
export const useApp = () => useContext(C)

export function AppProvider({ children }: { children: ReactNode }) {
  const [cfg, setCfg] = useState<Config | null>(null)
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [comandas, setComandas] = useState<Comanda[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [t, setT] = useState<{ m: string; e?: boolean } | null>(null)
  const tm = useRef<any>()

  const toast = useCallback((m: string, e?: boolean) => {
    setT({ m, e }); clearTimeout(tm.current); tm.current = setTimeout(() => setT(null), 2600)
  }, [])

  const recarregar = useCallback(async () => {
    const [c, p, k, cat] = await Promise.all([
      sb.from('config').select('*').eq('id', 1).single(),
      sb.from('produtos').select('*').order('categoria').order('nome'),
      sb.from('comandas').select('*').order('numero'),
      sb.from('categorias').select('*').order('ordem').order('nome'),
    ])
    if (cat.data) setCategorias(cat.data as Categoria[])
    if (c.data) setCfg(c.data as Config)
    if (p.data) setProdutos(p.data.map((x: any) => ({ ...x, preco: +x.preco, estoque: +x.estoque, custo: x.custo == null ? null : +x.custo })))
    if (k.data) setComandas(k.data as Comanda[])
  }, [])

  const salvarCfg = useCallback(async (c: Partial<Config>) => {
    const { data, error } = await sb.from('config').update({ ...c, atualizado_em: new Date().toISOString() }).eq('id', 1).select().single()
    if (error) return toast(error.message, true)
    setCfg(data as Config); toast('Ajustes salvos')
  }, [toast])

  useEffect(() => { recarregar() }, [recarregar])

  return (
    <C.Provider value={{ cfg, produtos, comandas, categorias, recarregar, salvarCfg, toast }}>
      {children}
      <div className={'toast' + (t ? ' on' : '') + (t?.e ? ' err' : '')}>{t?.m}</div>
    </C.Provider>
  )
}

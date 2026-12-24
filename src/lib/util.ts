import type { Config, Produto } from './supabase'

export const R = (v: number) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const kg = (v: number) => (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' kg'
export const num = (s: any) => {
  if (typeof s === 'number') return s
  const t = String(s ?? '').trim()
  if (!t) return 0
  // aceita 1.234,56 e 1234.56
  if (t.includes(',')) return parseFloat(t.replace(/\./g, '').replace(',', '.')) || 0
  return parseFloat(t) || 0
}
export const nomeProduto = (p: { nome: string; sub?: string | null }) => p.nome + (p.sub ? ' ' + p.sub : '')
export const qtdFmt = (q: number, un: string) =>
  un === 'KG' ? kg(q) : (Number.isInteger(+q) ? String(+q) : String(q).replace('.', ',')) + ' un'
export const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const desde = (iso: string) => {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  return m < 1 ? 'agora' : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

export function ean13dv(d12: string) {
  let s = 0
  for (let i = 0; i < 12; i++) s += +d12[i] * (i % 2 ? 3 : 1)
  return (10 - (s % 10)) % 10
}

/* ---------- o que foi bipado? ---------- */
export type Leitura =
  | { tipo: 'comanda'; numero: number }
  | { tipo: 'balanca'; plu: number; valor: number; produto?: Produto; quantidade?: number; total?: number; erro?: string }
  | { tipo: 'ean'; codigo: string; produto?: Produto }
  | { tipo: 'texto'; texto: string }

/** Comanda: código de barras CMD0015 (cartão 15) / CMD0903 (mesa 3). Digitando: c15, m3 */
export function lerComanda(s: string): number | null {
  const t = s.trim().toUpperCase()
  let m = t.match(/^CMD0*(\d{1,4})$/)
  if (m) return +m[1]
  m = t.match(/^C(\d{1,3})$/)
  if (m) return +m[1]
  m = t.match(/^M(\d{1,2})$/)
  if (m) return 900 + +m[1]
  return null
}
export const codigoComanda = (n: number) => 'CMD' + String(n).padStart(4, '0')
export const nomeComanda = (n: number) => (n > 900 ? `Mesa ${n - 900}` : `Comanda ${n}`)

/** Etiqueta da balança Toledo: 2 + código(PLU) + valor + DV */
export function lerEtiqueta(code: string, cfg: Pick<Config, 'balanca_digitos' | 'balanca_tipo'>, produtos: Produto[]) {
  if (!/^2\d{12}$/.test(code)) return null
  const d = cfg.balanca_digitos
  const plu = parseInt(code.substr(1, d), 10)
  const valor = parseInt(code.substr(1 + d, 12 - 1 - d), 10)
  const p = produtos.find((x) => x.plu === plu)
  const r: Leitura & { tipo: 'balanca' } = { tipo: 'balanca', plu, valor }
  if (!p) { r.erro = `Código ${plu} da balança não está cadastrado`; return r }
  r.produto = p
  if (cfg.balanca_tipo === 'preco') {
    r.total = valor / 100
    r.quantidade = p.preco > 0 ? +(r.total / p.preco).toFixed(3) : 0
  } else {
    r.quantidade = valor / 1000
    r.total = +(r.quantidade * p.preco).toFixed(2)
  }
  return r
}

/** Código de barras interno (EAN-13 começando com 2900) pra produto feito na padaria */
export function gerarCodigoInterno(existentes: Iterable<string | null | undefined>) {
  const usados = new Set([...existentes].filter(Boolean) as string[])
  for (let i = 0; i < 1000; i++) {
    const base = '2900' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0')
    const cod = base + ean13dv(base)
    if (!usados.has(cod)) return cod
  }
  throw new Error('Não consegui gerar um código')
}

export function interpretar(raw: string, cfg: Config, produtos: Produto[]): Leitura {
  const s = raw.trim()
  const c = lerComanda(s)
  if (c != null) return { tipo: 'comanda', numero: c }
  if (/^\d+$/.test(s)) {
    // código cadastrado no produto tem prioridade sobre a etiqueta da balança
    const exato = produtos.find((x) => x.ean === s)
    if (exato) return { tipo: 'ean', codigo: s, produto: exato }
    const et = lerEtiqueta(s, cfg, produtos)
    if (et) return et
    const p = produtos.find((x) => x.ean === s) || produtos.find((x) => x.plu != null && String(x.plu) === s)
    return { tipo: 'ean', codigo: s, produto: p }
  }
  return { tipo: 'texto', texto: s }
}

export function bip(ok = true) {
  try {
    const a = new (window.AudioContext || (window as any).webkitAudioContext)()
    const o = a.createOscillator()
    o.frequency.value = ok ? 1800 : 300
    o.connect(a.destination); o.start()
    setTimeout(() => { o.stop(); a.close() }, ok ? 90 : 250)
  } catch {}
}

export const CATEGORIAS = ['Pães', 'Salgados', 'Doces', 'Frios', 'Bebidas', 'Mercearia']

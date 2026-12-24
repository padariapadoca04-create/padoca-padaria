import { createClient } from '@supabase/supabase-js'

// Chave publicável: pode ficar no código (o acesso é protegido por login + RLS)
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://oscwkwwfjoygzikwvsxu.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_009CAdEcVTU4hu5qH4Si5Q_0aUoW-Hg'

export const sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true } })

export type Produto = {
  id: string; nome: string; sub: string | null; categoria: string; unidade: 'UN' | 'KG'
  preco: number; plu: number | null; departamento: number | null; validade_dias: number | null
  ean: string | null; ncm: string | null; cfop: string | null; csosn: string | null; cest: string | null
  estoque: number; custo: number | null; imagem_url: string | null; ativo: boolean
}
export type Venda = {
  id: string; comanda_numero: number | null; status: 'aberta' | 'finalizada' | 'cancelada' | 'estornada'
  total: number; pagamento: string | null; valor_recebido: number | null; troco: number | null
  cpf: string | null; com_nota: boolean; nfce_status: string | null; nfce_numero: string | null
  criado_em: string; finalizado_em: string | null
}
export type Item = {
  id: string; venda_id: string; produto_id: string | null; descricao: string; quantidade: number
  unidade: string; preco_unit: number; total: number; origem: string; codigo_lido: string | null; criado_em: string
}
export type Comanda = { numero: number; tipo: 'cartao' | 'mesa'; nome: string | null; ativo: boolean }
export type Categoria = { id: number; nome: string; icone: string; ordem: number; ativo: boolean }
export type Config = {
  id: number; razao_social: string; nome_fantasia: string; cnpj: string | null
  balanca_digitos: number; balanca_tipo: 'preco' | 'peso'; nfce_ambiente: string; nfce_ativa: boolean
}

export function erroMsg(e: any): string {
  const m = e?.message || String(e)
  if (/duplicate key.*plu/i.test(m)) return 'Já existe produto com esse código de balança (PLU)'
  if (/duplicate key.*ean/i.test(m)) return 'Já existe produto com esse código de barras'
  if (/Invalid login/i.test(m)) return 'E-mail ou senha errados'
  return m
}

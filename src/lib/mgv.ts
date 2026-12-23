/* Integração com o MGV 6 (Toledo) pelo arquivo ITENSMGV.TXT
   Layout (posições fixas, manual Toledo MGV6):
   DD(2) departamento | T(1) tipo 0=peso 1=unidade 2=EAN peso 5=EAN unidade | CCCCCC(6) código/PLU
   PPPPPP(6) preço em centavos | VVV(3) validade dias | D1(25) | D2(25) | ... | EAN(12) na posição 139 */
import type { Produto } from './supabase'

export type ItemMGV = {
  departamento: number; tipo: number; plu: number; preco: number; validade: number
  nome: string; unidade: 'UN' | 'KG'; ean: string | null
}

export function lerItensMGV(texto: string): ItemMGV[] {
  const out: ItemMGV[] = []
  for (const linha of texto.split(/\r?\n/)) {
    if (linha.length < 43 || !/^\d{18}/.test(linha)) continue
    const tipo = +linha.substr(2, 1)
    const d1 = linha.substr(18, 25).trim()
    const d2 = linha.substr(43, 25).trim()
    const ean = linha.length >= 150 ? linha.substr(138, 12).trim().replace(/^0+$/, '') : ''
    out.push({
      departamento: +linha.substr(0, 2),
      tipo,
      plu: +linha.substr(3, 6),
      preco: +linha.substr(9, 6) / 100,
      validade: +linha.substr(15, 3),
      nome: [d1, d2].filter(Boolean).join(' ').replace(/\s+/g, ' '),
      unidade: tipo === 1 || tipo === 5 ? 'UN' : 'KG',
      ean: ean || null,
    })
  }
  return out
}

const N = (v: number, t: number) => String(Math.max(0, Math.round(v))).padStart(t, '0').slice(-t)
const A = (s: string, t: number) =>
  (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().padEnd(t, ' ').slice(0, t)

/** Gera ITENSMGV.TXT só com os produtos que têm código de balança */
export function gerarItensMGV(produtos: Produto[]): string {
  const linhas = produtos
    .filter((p) => p.plu != null && p.ativo)
    .sort((a, b) => a.plu! - b.plu!)
    .map((p) => {
      const nome = (p.nome + (p.sub ? ' ' + p.sub : '')).trim()
      const fixo =
        N(p.departamento ?? 1, 2) + (p.unidade === 'KG' ? '0' : '1') + N(p.plu!, 6) + N(p.preco * 100, 6) +
        N(p.validade_dias ?? 0, 3) + A(nome.slice(0, 25), 25) + A(nome.slice(25, 50), 25) +
        N(0, 6) + N(0, 4) + N(0, 6) + '1' + '1' + N(0, 4) + A('', 12) + N(0, 11) + '0' +
        N(0, 4) + N(0, 4) + N(0, 4) + N(0, 4) + N(0, 4) + N(0, 4) + N(0, 12) + N(0, 6)
      const meio = '|01|' + A('', 35) + A('', 35) + N(0, 6) + N(0, 6) + N(0, 6) + N(0, 6) + '0'
      return fixo + meio + '||0||' + N(0, 12) + N(0, 4)
    })
  return linhas.join('\r\n') + '\r\n'
}

export function baixarArquivo(nome: string, conteudo: string) {
  const blob = new Blob([conteudo], { type: 'text/plain;charset=windows-1252' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

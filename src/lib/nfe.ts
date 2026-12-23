/* Leitura do XML da NF-e de compra (fornecedor) */
export type NotaCompra = {
  chave: string; fornecedor: string; cnpj: string; numero: string; serie: string; data: string; total: number
  itens: { cod: string; ean: string; nome: string; ncm: string; un: string; q: number; vu: number; vt: number }[]
}

export function lerXMLCompra(txt: string): NotaCompra {
  const doc = new DOMParser().parseFromString(txt, 'text/xml')
  const inf = doc.getElementsByTagNameNS('*', 'infNFe')[0]
  if (!inf) throw new Error('Esse arquivo não é XML de NF-e')
  const tag = (el: Element | undefined, n: string) => {
    const x = el?.getElementsByTagNameNS('*', n)[0]
    return x ? x.textContent!.trim() : ''
  }
  const emit = inf.getElementsByTagNameNS('*', 'emit')[0]
  const ide = inf.getElementsByTagNameNS('*', 'ide')[0]
  const tot = inf.getElementsByTagNameNS('*', 'ICMSTot')[0]
  const itens = [...inf.getElementsByTagNameNS('*', 'det')].map((d) => {
    const pr = d.getElementsByTagNameNS('*', 'prod')[0]
    const ean = tag(pr, 'cEAN')
    return {
      cod: tag(pr, 'cProd'), ean: /^\d{8,14}$/.test(ean) ? ean : '', nome: tag(pr, 'xProd'), ncm: tag(pr, 'NCM'),
      un: tag(pr, 'uCom'), q: parseFloat(tag(pr, 'qCom')) || 0, vu: parseFloat(tag(pr, 'vUnCom')) || 0,
      vt: parseFloat(tag(pr, 'vProd')) || 0,
    }
  })
  return {
    chave: (inf.getAttribute('Id') || '').replace('NFe', ''),
    fornecedor: tag(emit, 'xFant') || tag(emit, 'xNome'),
    cnpj: tag(emit, 'CNPJ') || tag(emit, 'CPF'),
    numero: tag(ide, 'nNF'), serie: tag(ide, 'serie'),
    data: (tag(ide, 'dhEmi') || tag(ide, 'dEmi')).slice(0, 10),
    total: parseFloat(tag(tot, 'vNF')) || 0,
    itens,
  }
}

const nz = (s: string) =>
  s.toLowerCase().replace(/ç/g, 's').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ss/g, 's')

/** Sugere o produto que combina com o item da nota (EAN, depois nome) */
export function sugerirProduto<T extends { id: string; nome: string; ean: string | null }>(
  it: { ean: string; nome: string }, produtos: T[]
): string | null {
  if (it.ean) { const p = produtos.find((x) => x.ean === it.ean); if (p) return p.id }
  const w = nz(it.nome)
  let best: T | null = null, sc = 0
  for (const p of produtos) {
    const s = nz(p.nome).split(/\s+/).filter((x) => x.length > 3 && w.includes(x)).length
    if (s > sc) { sc = s; best = p }
  }
  return best ? best.id : null
}

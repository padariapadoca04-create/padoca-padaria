import { useMemo, useState } from 'react'
import { sb, erroMsg, type Produto } from '../lib/supabase'
import { R, num, gerarCodigoInterno } from '../lib/util'
import { EtiquetaModal } from '../components/Etiqueta'
import { lerItensMGV, gerarItensMGV, baixarArquivo, type ItemMGV } from '../lib/mgv'
import { useApp } from '../store'
import { Modal } from '../components/ui'

export const VAZIO: Partial<Produto> = { nome: '', sub: '', categoria: 'Pães', unidade: 'UN', preco: 0, ncm: '19059090', cfop: '5102', csosn: '102', estoque: 0, ativo: true, departamento: 1, validade_dias: 0 }

export default function Produtos() {
  const { produtos, recarregar, toast } = useApp()
  const [busca, setBusca] = useState('')
  const [ed, setEd] = useState<Partial<Produto> | null>(null)
  const [imp, setImp] = useState(false)
  const semCodigo = produtos.filter((p) => p.ativo && p.unidade === 'UN' && !p.ean)
  async function gerarTodos() {
    if (!confirm(`Criar código de barras pra ${semCodigo.length} produto(s) sem código?`)) return
    const usados = produtos.map((p) => p.ean)
    for (const p of semCodigo) {
      const cod = gerarCodigoInterno(usados); usados.push(cod)
      await sb.from('produtos').update({ ean: cod }).eq('id', p.id)
    }
    toast(`${semCodigo.length} códigos criados`); recarregar()
  }

  const lista = useMemo(() => {
    const b = busca.toLowerCase().trim()
    return produtos.filter((p) => !b || p.nome.toLowerCase().includes(b) || String(p.plu ?? '') === b || (p.ean || '').includes(b))
  }, [produtos, busca])

  function exportarMGV() {
    const n = produtos.filter((p) => p.plu != null && p.ativo).length
    if (!n) return toast('Nenhum produto com código de balança', true)
    baixarArquivo('ITENSMGV.TXT', gerarItensMGV(produtos))
    toast(`${n} produtos exportados pro MGV`)
  }

  return (
    <div className="page">
      <div className="hrow">
        <div><h2>Produtos</h2><p className="lead">Cadastro com código da balança e dados fiscais.</p></div>
        <div className="acts">
          <button className="btn ghost" onClick={() => setImp(true)}>⬆️ Importar</button>
          <button className="btn ghost" onClick={exportarMGV}>⚖️ Enviar pro MGV</button>
          {semCodigo.length > 0 && <button className="btn ghost" onClick={gerarTodos}>🏷️ Gerar códigos ({semCodigo.length})</button>}
          <button className="btn gold" onClick={() => setEd({ ...VAZIO })}>+ Novo produto</button>
        </div>
      </div>
      <input className="busca" placeholder="Buscar por nome, código da balança ou código de barras" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <table className="tbl">
        <thead><tr><th>Produto</th><th>Preço</th><th>Estoque</th><th>Cód. balança</th><th className="hm">Cód. barras</th><th className="hm">NCM</th><th className="hm">CFOP / CSOSN</th></tr></thead>
        <tbody>
          {lista.map((p) => (
            <tr key={p.id} className={'click' + (p.ativo ? '' : ' off')} onClick={() => setEd({ ...p })}>
              <td><div className="pcell">{p.imagem_url ? <img src={p.imagem_url} alt="" /> : <span className="pimg" />}<div><b>{p.nome}{p.sub ? ' ' + p.sub : ''}</b><div className="note">{p.categoria} · {p.unidade === 'KG' ? 'por kg' : 'unidade'}{p.ativo ? '' : ' · inativo'}</div></div></div></td>
              <td>{R(p.preco)}{p.unidade === 'KG' ? '/kg' : ''}</td>
              <td className={p.estoque <= (p.unidade === 'KG' ? 2 : 5) ? 'low' : ''}>{p.unidade === 'KG' ? p.estoque.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' kg' : p.estoque + ' un'}</td>
              <td className="mono">{p.plu ?? '—'}</td>
              <td className="hm mono">{p.ean || '—'}</td>
              <td className="hm mono">{p.ncm}</td>
              <td className="hm mono">{p.cfop} / {p.csosn}</td>
            </tr>
          ))}
          {!lista.length && <tr><td colSpan={7} className="note center">Nada encontrado.</td></tr>}
        </tbody>
      </table>
      <p className="note mt">⚠️ NCM, CFOP e CSOSN precisam ser conferidos pelo contador antes de emitir NFC-e de verdade.</p>
      {ed && <Editor p={ed} onClose={() => setEd(null)} onSaved={() => { setEd(null); recarregar() }} />}
      {imp && <Importar onClose={() => setImp(false)} onDone={() => { setImp(false); recarregar() }} />}
    </div>
  )
}

export function Editor({ p, onClose, onSaved }: { p: Partial<Produto>; onClose: () => void; onSaved: () => void }) {
  const { toast, categorias, produtos } = useApp()
  const [etq, setEtq] = useState(false)
  const gerar = () => gerarCodigoInterno(produtos.filter((x) => x.id !== p.id).map((x) => x.ean))
  const nomesCat = Array.from(new Set([...categorias.map((c) => c.nome), p.categoria || ''].filter(Boolean)))
  const [f, setF] = useState<any>({ ...p, preco: String(p.preco ?? '').replace('.', ','), estoque: String(p.estoque ?? 0).replace('.', ','), custo: p.custo == null ? '' : String(p.custo).replace('.', ',') })
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const [enviando, setEnviando] = useState(false)
  async function enviarFoto(arq: File) {
    setEnviando(true)
    try {
      const blob = await reduzir(arq)
      const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`
      const { error } = await sb.storage.from('produtos').upload(nome, blob, { contentType: 'image/jpeg' })
      if (error) throw error
      setF((x: any) => ({ ...x, imagem_url: sb.storage.from('produtos').getPublicUrl(nome).data.publicUrl }))
    } catch (e) { toast('Não deu pra enviar a foto: ' + erroMsg(e), true) } finally { setEnviando(false) }
  }

  async function apagar() {
    if (!confirm(`Apagar ${p.nome}?`)) return
    const { error } = await sb.from('produtos').delete().eq('id', p.id!)
    if (error) {
      // já tem venda/compra com ele: esconde em vez de apagar, pra não perder o histórico
      const r = await sb.from('produtos').update({ ativo: false }).eq('id', p.id!)
      if (r.error) return toast(erroMsg(r.error), true)
      toast('Produto tinha vendas, então foi escondido do caixa (o histórico fica salvo)')
    } else toast('Produto apagado')
    onSaved()
  }

  async function salvar() {
    if (!f.nome?.trim()) return toast('Coloque o nome', true)
    // vendido por unidade e sem código: cria um automático
    let ean = f.ean?.trim() || null
    if (!ean && f.unidade === 'UN') ean = gerar()
    const d: any = {
      nome: f.nome.trim(), sub: f.sub?.trim() || null, categoria: f.categoria, unidade: f.unidade,
      preco: num(f.preco), plu: f.plu === '' || f.plu == null ? null : parseInt(f.plu), ean,
      departamento: parseInt(f.departamento) || 1, validade_dias: parseInt(f.validade_dias) || 0,
      ncm: (f.ncm || '').replace(/\D/g, ''), cfop: f.cfop, csosn: f.csosn, cest: (f.cest || '').replace(/\D/g, '') || null,
      estoque: num(f.estoque), custo: f.custo === '' ? null : num(f.custo), imagem_url: f.imagem_url?.trim() || null,
      ativo: !!f.ativo, atualizado_em: new Date().toISOString(),
    }
    const q = p.id ? sb.from('produtos').update(d).eq('id', p.id) : sb.from('produtos').insert(d)
    const { error } = await q
    if (error) return toast(erroMsg(error), true)
    toast('Produto salvo'); onSaved()
  }

  return (
    <Modal open onClose={onClose} title={p.id ? 'Editar produto' : 'Novo produto'} wide>
      <div className="g2f">
        <div className="fld span2"><label>Nome</label><input value={f.nome} onChange={set('nome')} autoFocus /></div>
        <div className="fld"><label>Complemento (ex.: 600 ml)</label><input value={f.sub || ''} onChange={set('sub')} /></div>
        <div className="fld"><label>Categoria</label><select value={f.categoria} onChange={set('categoria')}>{nomesCat.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div className="fld"><label>Vende por</label><select value={f.unidade} onChange={set('unidade')}><option value="UN">Unidade</option><option value="KG">Quilo (balança)</option></select></div>
        <div className="fld"><label>Preço (R$){f.unidade === 'KG' ? ' por kg' : ''}</label><input inputMode="decimal" value={f.preco} onChange={set('preco')} /></div>
        <div className="fld"><label>Código na balança (PLU)</label><input inputMode="numeric" value={f.plu ?? ''} onChange={set('plu')} placeholder="Ex.: 7" /></div>
        <div className="fld"><label>Código de barras</label>
          <div className="inrow">
            <input inputMode="numeric" value={f.ean || ''} onChange={set('ean')} placeholder={f.unidade === 'UN' ? 'Vazio = cria automático' : 'Bipe ou digite'} />
            <button type="button" className="btn ghost sm" onClick={() => setF({ ...f, ean: gerar() })}>Gerar</button>
            {f.ean && <button type="button" className="btn ghost sm" title="Etiqueta" onClick={() => setEtq(true)}>🏷️</button>}
          </div>
        </div>
        <div className="fld"><label>Estoque</label><input inputMode="decimal" value={f.estoque} onChange={set('estoque')} /></div>
        <div className="fld"><label>Custo (R$)</label><input inputMode="decimal" value={f.custo} onChange={set('custo')} /></div>
        <div className="fld"><label>NCM</label><input value={f.ncm || ''} onChange={set('ncm')} /></div>
        <div className="fld"><label>CFOP</label><select value={f.cfop} onChange={(e) => setF({ ...f, cfop: e.target.value, csosn: e.target.value === '5405' ? '500' : '102' })}><option value="5102">5102 – venda normal</option><option value="5405">5405 – com ST (bebidas etc.)</option></select></div>
        <div className="fld"><label>CSOSN</label><select value={f.csosn} onChange={set('csosn')}><option value="102">102</option><option value="500">500</option><option value="103">103</option><option value="300">300</option><option value="400">400</option></select></div>
        <div className="fld"><label>CEST (se tiver ST)</label><input value={f.cest || ''} onChange={set('cest')} /></div>
        <div className="fld"><label>Departamento (MGV)</label><input inputMode="numeric" value={f.departamento ?? 1} onChange={set('departamento')} /></div>
        <div className="fld"><label>Validade em dias (etiqueta)</label><input inputMode="numeric" value={f.validade_dias ?? 0} onChange={set('validade_dias')} /></div>
        <div className="fld span2"><label>Foto</label>
          <div className="foto">
            {f.imagem_url ? <img src={f.imagem_url} alt="" /> : <span className="pimg big">📷</span>}
            <label className="btn ghost sm"><input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && enviarFoto(e.target.files[0])} />{enviando ? 'Enviando…' : f.imagem_url ? 'Trocar foto' : 'Enviar foto'}</label>
            {f.imagem_url && <button type="button" className="lnk red" onClick={() => setF({ ...f, imagem_url: '' })}>Tirar foto</button>}
          </div>
        </div>
        <label className="chk span2"><input type="checkbox" checked={!!f.ativo} onChange={set('ativo')} /> Produto ativo (aparece no caixa)</label>
      </div>
      {etq && <EtiquetaModal p={{ nome: f.nome || 'Produto', sub: f.sub, preco: num(f.preco), unidade: f.unidade, ean: f.ean }} onClose={() => setEtq(false)} />}
      <div className="fin mt">
        <button className="btn gold" onClick={salvar}>Salvar produto</button>
        {p.id && <button className="btn ghost red" onClick={apagar}>🗑️ Apagar produto</button>}
      </div>
    </Modal>
  )
}

/* ---------- importar: MGV (ITENSMGV.TXT) ou planilha ---------- */
type Linha = { nome: string; preco: number; unidade: 'UN' | 'KG'; plu: number | null; ean: string | null; ncm?: string; cfop?: string; csosn?: string; cest?: string; estoque?: number; custo?: number; departamento?: number; validade?: number }

const CAMPOS: [keyof Linha | 'un', RegExp][] = [
  ['nome', /descri|nome|produto/], ['preco', /pre[cç]o.*venda|venda|pre[cç]o|valor/], ['ean', /ean|barra|gtin/],
  ['plu', /plu|balan|^c[oó]d/], ['ncm', /ncm/], ['cfop', /cfop/], ['csosn', /csosn|cst/], ['cest', /cest/],
  ['un', /^un|unid|medida/], ['estoque', /estoq|saldo|qtd|quant/], ['custo', /custo/],
]

function Importar({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { produtos, toast } = useApp()
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [origem, setOrigem] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function arquivo(f: File) {
    try {
      if (/\.txt$/i.test(f.name)) {
        const buf = await f.arrayBuffer()
        let t = new TextDecoder('windows-1252').decode(buf)
        const mgv = lerItensMGV(t)
        if (mgv.length) { setOrigem('MGV 6 (balança)'); return setLinhas(mgv.map(deMGV)) }
        t = new TextDecoder('utf-8').decode(buf)
        return planilha(csv(t), f.name)
      }
      if (/\.xlsx?$/i.test(f.name)) {
        const XLSX = await import('xlsx')
        const wb = XLSX.read(await f.arrayBuffer())
        return planilha(XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false }), f.name)
      }
      const buf = await f.arrayBuffer()
      let t = new TextDecoder('utf-8').decode(buf)
      if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(buf)
      planilha(csv(t), f.name)
    } catch (e: any) { toast('Não consegui ler: ' + e.message, true) }
  }
  const deMGV = (m: ItemMGV): Linha => ({ nome: titulo(m.nome), preco: m.preco, unidade: m.unidade, plu: m.plu, ean: m.ean, departamento: m.departamento, validade: m.validade })
  function planilha(rows: any[][], nome: string) {
    const hd = (rows[0] || []).map((h: any) => String(h ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    const map: any = {}
    CAMPOS.forEach(([k, re]) => { const i = hd.findIndex((h, ix) => re.test(h) && !Object.values(map).includes(ix)); if (i >= 0) map[k] = i })
    if (map.nome == null) return toast('Não achei a coluna com o nome do produto', true)
    const g = (r: any[], k: string) => (map[k] != null ? String(r[map[k]] ?? '').trim() : '')
    setOrigem('Planilha ' + nome)
    setLinhas(rows.slice(1).filter((r) => g(r, 'nome')).map((r) => ({
      nome: g(r, 'nome'), preco: num(g(r, 'preco')), unidade: /kg/i.test(g(r, 'un')) ? 'KG' : 'UN',
      plu: g(r, 'plu') && /^\d{1,6}$/.test(g(r, 'plu')) ? +g(r, 'plu') : null, ean: g(r, 'ean') || null,
      ncm: g(r, 'ncm').replace(/\D/g, '') || undefined, cfop: g(r, 'cfop') || undefined, csosn: g(r, 'csosn') || undefined,
      cest: g(r, 'cest').replace(/\D/g, '') || undefined, estoque: g(r, 'estoque') ? num(g(r, 'estoque')) : undefined,
      custo: g(r, 'custo') ? num(g(r, 'custo')) : undefined,
    })))
  }

  async function importar() {
    if (!linhas) return
    setSalvando(true)
    let novos = 0, atual = 0
    for (const l of linhas) {
      const ex = produtos.find((p) => (l.plu != null && p.plu === l.plu) || (l.ean && p.ean === l.ean))
      const d: any = { nome: l.nome, preco: l.preco, unidade: l.unidade, atualizado_em: new Date().toISOString() }
      if (l.plu != null) d.plu = l.plu
      if (l.ean) d.ean = l.ean
      for (const k of ['ncm', 'cfop', 'csosn', 'cest', 'estoque', 'custo'] as const) if (l[k] != null) d[k] = l[k]
      if (l.departamento != null) d.departamento = l.departamento
      if (l.validade != null) d.validade_dias = l.validade
      if (ex) {
        // não sobrescreve nome/fiscal bonitos já editados: só preço, unidade e códigos
        const { error } = await sb.from('produtos').update({ preco: d.preco, unidade: d.unidade, plu: d.plu ?? ex.plu, ean: d.ean ?? ex.ean, departamento: d.departamento ?? ex.departamento, validade_dias: d.validade_dias ?? ex.validade_dias, ...(d.estoque != null ? { estoque: d.estoque } : {}), ...(d.custo != null ? { custo: d.custo } : {}), atualizado_em: d.atualizado_em }).eq('id', ex.id)
        if (!error) atual++
      } else {
        d.categoria = l.unidade === 'KG' ? 'Pães' : 'Mercearia'
        const { error } = await sb.from('produtos').insert(d)
        if (!error) novos++
      }
    }
    setSalvando(false)
    toast(`${novos} novos · ${atual} atualizados`)
    onDone()
  }

  return (
    <Modal open onClose={onClose} title="Importar produtos" wide
      lead="No MGV 6, clique em Exportação e escolha os itens: ele gera o ITENSMGV.TXT. Também aceita planilha (Excel ou CSV) do sistema atual.">
      <label className="btn gold"><input type="file" hidden accept=".txt,.csv,.xlsx,.xls" onChange={(e) => e.target.files?.[0] && arquivo(e.target.files[0])} />📄 Escolher arquivo</label>
      {linhas && (
        <>
          <p className="note mt">{origem}: {linhas.length} produtos encontrados. Produtos com o mesmo código da balança ou de barras são atualizados (preço e códigos); os outros entram como novos.</p>
          <div className="tscroll"><table className="tbl"><thead><tr><th>Cód.</th><th>Produto</th><th>Venda</th><th>Preço</th><th>Situação</th></tr></thead><tbody>
            {linhas.slice(0, 200).map((l, i) => {
              const ex = produtos.find((p) => (l.plu != null && p.plu === l.plu) || (l.ean && p.ean === l.ean))
              return <tr key={i}><td className="mono">{l.plu ?? l.ean ?? '—'}</td><td>{l.nome}</td><td>{l.unidade === 'KG' ? 'kg' : 'un'}</td><td>{R(l.preco)}</td><td>{ex ? <span className="badge s">atualiza</span> : <span className="badge g">novo</span>}</td></tr>
            })}
          </tbody></table></div>
          <div className="fin mt"><button className="btn nf" disabled={salvando} onClick={importar}>{salvando ? 'Importando…' : 'Importar produtos'}</button></div>
        </>
      )}
    </Modal>
  )
}

function titulo(s: string) {
  return s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()).replace(/\b(De|Da|Do|Com|E)\b/g, (m) => m.toLowerCase())
}
function csv(t: string): string[][] {
  const l0 = t.split('\n')[0]
  const sep = (l0.match(/;/g) || []).length >= (l0.match(/,/g) || []).length ? ';' : ','
  return t.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    const r: string[] = []; let c = '', q = false
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { r.push(c); c = '' } else c += ch }
    r.push(c); return r.map((x) => x.trim())
  })
}

/** Reduz a foto pra no máximo 900px (fica leve e rápida no caixa) */
async function reduzir(arq: File): Promise<Blob> {
  const img = await createImageBitmap(arq, { imageOrientation: 'from-image' } as any)
  const esc = Math.min(1, 900 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return await new Promise((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.82))
}

import { useEffect, useState } from 'react'
import { sb, erroMsg } from '../lib/supabase'
import { R } from '../lib/util'
import { lerXMLCompra, sugerirProduto, type NotaCompra } from '../lib/nfe'
import { useApp } from '../store'
import { Modal } from '../components/ui'

type Compra = { id: string; fornecedor: string; numero: string; serie: string; data_emissao: string; total: number; itens: number }

export default function Compras() {
  const { toast } = useApp()
  const [lista, setLista] = useState<Compra[]>([])
  const [nota, setNota] = useState<{ n: NotaCompra; xml: string } | null>(null)
  const [hov, setHov] = useState(false)

  async function carregar() {
    const { data } = await sb.from('compras').select('id, fornecedor, numero, serie, data_emissao, total, compra_itens(count)').order('criado_em', { ascending: false }).limit(100)
    setLista((data || []).map((c: any) => ({ ...c, total: +c.total, itens: c.compra_itens?.[0]?.count || 0 })))
  }
  useEffect(() => { carregar() }, [])

  async function arquivos(fs: File[]) {
    for (const f of fs) {
      try {
        const xml = await f.text()
        const n = lerXMLCompra(xml)
        if (n.chave) {
          const { data } = await sb.from('compras').select('id').eq('chave', n.chave).maybeSingle()
          if (data) { toast(`Nota ${n.numero} já foi lançada`, true); continue }
        }
        setNota({ n, xml }); return
      } catch (e: any) { toast(f.name + ': ' + e.message, true) }
    }
  }

  return (
    <div className="page">
      <h2>Notas de compra</h2>
      <p className="lead">Importe o XML da nota do fornecedor: o estoque e o custo atualizam sozinhos.</p>
      <div className="acts">
        <label className="btn gold"><input type="file" hidden multiple accept=".xml" onChange={(e) => { arquivos([...(e.target.files || [])]); e.target.value = '' }} />📄 Importar XML da nota</label>
      </div>
      <div className={'drop' + (hov ? ' hov' : '')}
        onDragOver={(e) => { e.preventDefault(); setHov(true) }} onDragLeave={() => setHov(false)}
        onDrop={(e) => { e.preventDefault(); setHov(false); arquivos([...e.dataTransfer.files]) }}>
        Arraste os XMLs das notas aqui
      </div>
      <table className="tbl">
        <thead><tr><th>Data</th><th>Fornecedor</th><th className="hm">Nº / Série</th><th>Itens</th><th>Total</th></tr></thead>
        <tbody>
          {lista.map((c) => (
            <tr key={c.id}><td>{c.data_emissao?.split('-').reverse().join('/')}</td><td><b>{c.fornecedor}</b></td>
              <td className="hm mono">{c.numero} / {c.serie}</td><td>{c.itens}</td><td><b>{R(c.total)}</b></td></tr>
          ))}
          {!lista.length && <tr><td colSpan={5} className="note center">Nenhuma nota lançada ainda.</td></tr>}
        </tbody>
      </table>
      {nota && <Conferir nota={nota.n} xml={nota.xml} onClose={() => setNota(null)} onDone={() => { setNota(null); carregar() }} />}
    </div>
  )
}

function Conferir({ nota, xml, onClose, onDone }: { nota: NotaCompra; xml: string; onClose: () => void; onDone: () => void }) {
  const { produtos, recarregar, toast } = useApp()
  const [vinc, setVinc] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    (async () => {
      const { data } = await sb.from('vinculos_fornecedor').select('*').eq('fornecedor_cnpj', nota.cnpj)
      const mapa = new Map((data || []).map((v: any) => [v.codigo_fornecedor, v.produto_id]))
      setVinc(nota.itens.map((it) => mapa.get(it.cod) || sugerirProduto(it, produtos) || 'novo'))
    })()
  }, [nota])

  async function entrada() {
    setSalvando(true)
    try {
      const ids = [...vinc]
      // cria produtos novos
      for (let i = 0; i < nota.itens.length; i++) {
        if (ids[i] !== 'novo') continue
        const it = nota.itens[i]
        const { data, error } = await sb.from('produtos').insert({
          nome: it.nome.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()), categoria: 'Mercearia', unidade: /kg/i.test(it.un) ? 'KG' : 'UN',
          preco: +(it.vu * 1.6).toFixed(2), custo: it.vu, ean: it.ean || null, ncm: it.ncm || null, ativo: true,
        }).select('id').single()
        if (error) throw error
        ids[i] = data.id
      }
      const { data: c, error } = await sb.from('compras').insert({
        chave: nota.chave || null, fornecedor: nota.fornecedor, fornecedor_cnpj: nota.cnpj, numero: nota.numero, serie: nota.serie,
        data_emissao: nota.data || null, total: nota.total, xml,
      }).select('id').single()
      if (error) throw error
      await sb.from('compra_itens').insert(nota.itens.map((it, i) => ({
        compra_id: c.id, produto_id: ids[i] === 'ign' ? null : ids[i], codigo_fornecedor: it.cod, ean: it.ean || null,
        descricao: it.nome, ncm: it.ncm, unidade: it.un, quantidade: it.q, custo_unit: it.vu, total: it.vt,
      })))
      const vincs = nota.itens.map((it, i) => ({ fornecedor_cnpj: nota.cnpj, codigo_fornecedor: it.cod, produto_id: ids[i] })).filter((v) => v.produto_id !== 'ign')
      if (vincs.length) await sb.from('vinculos_fornecedor').upsert(vincs)
      const { error: e2 } = await sb.rpc('dar_entrada_compra', { p_compra: c.id })
      if (e2) throw e2
      await recarregar()
      toast('Entrada feita no estoque'); onDone()
    } catch (e) { toast(erroMsg(e), true) } finally { setSalvando(false) }
  }

  return (
    <Modal open onClose={onClose} title="Conferir nota de compra" wide>
      <div className="nhead">
        <div>Fornecedor<b>{nota.fornecedor}</b></div><div>Nº / Série<b>{nota.numero} / {nota.serie}</b></div>
        <div>Emissão<b>{nota.data.split('-').reverse().join('/')}</b></div><div>Total<b>{R(nota.total)}</b></div>
      </div>
      <p className="note">Ligue cada item ao seu produto. O sistema lembra nas próximas notas desse fornecedor.</p>
      <div className="tscroll mt"><table className="tbl"><thead><tr><th>Item da nota</th><th>Qtd</th><th>Custo un.</th><th>Vincular a</th></tr></thead><tbody>
        {nota.itens.map((it, i) => (
          <tr key={i}><td><b>{it.nome}</b><div className="note mono">{it.ean ? 'EAN ' + it.ean : 'cód. ' + it.cod} · NCM {it.ncm}</div></td>
            <td>{it.q.toLocaleString('pt-BR')} {it.un}</td><td>{R(it.vu)}</td>
            <td><select value={vinc[i] || 'novo'} onChange={(e) => { const v = [...vinc]; v[i] = e.target.value; setVinc(v) }}>
              <option value="novo">➕ Criar produto novo</option><option value="ign">Insumo (não controlar)</option>
              {produtos.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.sub ? ' ' + p.sub : ''}</option>)}
            </select></td></tr>
        ))}
      </tbody></table></div>
      <div className="fin mt"><button className="btn nf" disabled={salvando || !vinc.length} onClick={entrada}>{salvando ? 'Salvando…' : '✅ Dar entrada no estoque'}</button></div>
    </Modal>
  )
}

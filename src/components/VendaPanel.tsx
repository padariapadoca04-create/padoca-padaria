import { useCallback, useEffect, useRef, useState } from 'react'
import { sb, erroMsg, type Item, type Produto, type Venda } from '../lib/supabase'
import { R, kg, num, bip, interpretar, nomeComanda, nomeProduto, qtdFmt } from '../lib/util'
import { useApp } from '../store'
import { Scanner, type ScannerRef } from './Scanner'
import { ProdutoGrid } from './ProdutoGrid'
import { Modal } from './ui'
import { Pagamento, Resultado } from './Pagamento'
import { CaixaModal } from './Caixa'

type Props = { modo: 'caixa' | 'atendente'; abrir?: number | null; onAberto?: () => void }

export function VendaPanel({ modo, abrir, onAberto }: Props) {
  const { cfg, produtos, toast } = useApp()
  const [venda, setVenda] = useState<Venda | null>(null)
  const [itens, setItens] = useState<Item[]>([])
  const [peso, setPeso] = useState<Produto | null>(null)
  const [pagar, setPagar] = useState(false)
  const [fim, setFim] = useState<{ venda: Venda; itens: Item[] } | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [verCaixa, setVerCaixa] = useState(false)
  const scan = useRef<ScannerRef>(null)
  const vendaRef = useRef<Venda | null>(null); vendaRef.current = venda

  const carregar = useCallback(async (id: string) => {
    const [v, i] = await Promise.all([
      sb.from('vendas').select('*').eq('id', id).single(),
      sb.from('venda_itens').select('*').eq('venda_id', id).order('criado_em'),
    ])
    if (v.data) { const nv = { ...(v.data as any), total: +v.data.total }; vendaRef.current = nv; setVenda(nv) }
    if (i.data) {
      const lista = i.data.map((x: any) => ({ ...x, quantidade: +x.quantidade, preco_unit: +x.preco_unit, total: +x.total }))
      itensRef.current = lista
      setItens(lista)
    }
  }, [])

  // tempo real: atendente lança, caixa vê na hora
  useEffect(() => {
    if (!venda?.id) return
    const ch = sb.channel('venda-' + venda.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'venda_itens', filter: `venda_id=eq.${venda.id}` }, () => carregar(venda.id))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'vendas', filter: `id=eq.${venda.id}` }, (p: any) => {
        if (p.new.status !== 'aberta' && !fimRef.current) { toast('Essa comanda foi fechada em outro aparelho'); limpar() }
      })
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [venda?.id, carregar])
  const fimRef = useRef(fim); fimRef.current = fim

  useEffect(() => {
    if (!cartOpen) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.ov.on')) setCartOpen(false) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [cartOpen])

  const limpar = () => { setVenda(null); vendaRef.current = null; itensRef.current = []; setItens([]); setCartOpen(false); scan.current?.focus() }

  const abrirComanda = useCallback(async (n: number) => {
    const atual = vendaRef.current
    if (atual && atual.comanda_numero == null && itensRef.current.length && modo === 'caixa') {
      return toast('Finalize ou limpe a venda de balcão antes de abrir uma comanda', true)
    }
    const { data, error } = await sb.rpc('abrir_comanda', { p_numero: n })
    if (error) { bip(false); return toast(erroMsg(error), true) }
    bip(); await carregar(data as string)
    toast(`${nomeComanda(n)} aberta`)
  }, [carregar, modo, toast])

  useEffect(() => { if (abrir != null) { abrirComanda(abrir); onAberto?.() } }, [abrir])

  async function garantirVenda(): Promise<string | null> {
    if (vendaRef.current) return vendaRef.current.id
    if (modo === 'atendente') { toast('Bipe a comanda primeiro', true); bip(false); return null }
    const { data, error } = await sb.from('vendas').insert({}).select().single()
    if (error) { toast(erroMsg(error), true); return null }
    const nv = { ...(data as any), total: 0 }; vendaRef.current = nv; setVenda(nv)
    return data.id
  }

  // fila: bipes rápidos esperam a vez em vez de serem perdidos
  const fila = useRef<Promise<void>>(Promise.resolve())
  const itensRef = useRef<Item[]>([]); itensRef.current = itens
  function addItem(p: Produto, quantidade: number, total: number, origem: string, codigo?: string) {
    fila.current = fila.current.then(() => addItemAgora(p, quantidade, total, origem, codigo)).catch(() => {})
    return fila.current
  }
  async function addItemAgora(p: Produto, quantidade: number, total: number, origem: string, codigo?: string) {
    {
      const id = await garantirVenda()
      if (!id) return
      // unidade repetida soma na mesma linha
      const igual = origem !== 'balanca' && p.unidade === 'UN' && itensRef.current.find((i) => i.produto_id === p.id && i.origem !== 'balanca')
      if (igual) {
        const q = igual.quantidade + quantidade
        await sb.from('venda_itens').update({ quantidade: q, total: +(q * igual.preco_unit).toFixed(2) }).eq('id', igual.id)
      } else {
        const { error } = await sb.from('venda_itens').insert({
          venda_id: id, produto_id: p.id, descricao: nomeProduto(p), quantidade, unidade: p.unidade,
          preco_unit: p.preco, total: +total.toFixed(2), origem, codigo_lido: codigo || null,
        })
        if (error) { toast(erroMsg(error), true); return }
      }
      bip(); setFlash(p.id); setTimeout(() => setFlash(null), 600)
      await carregar(id)
    }
  }

  function onCode(raw: string) {
    if (!cfg) return
    const l = interpretar(raw, cfg, produtos)
    if (l.tipo === 'comanda') { fila.current = fila.current.then(() => abrirComanda(l.numero)).catch(() => {}); return }
    if (l.tipo === 'balanca') {
      if (l.erro || !l.produto) { bip(false); return toast(l.erro!, true) }
      toast(`${l.produto.nome} · ${kg(l.quantidade!)} · ${R(l.total!)}`)
      return addItem(l.produto, l.quantidade!, l.total!, 'balanca', raw)
    }
    if (l.tipo === 'ean') {
      if (!l.produto) { bip(false); return toast(`Código ${l.codigo} não cadastrado`, true) }
      return escolher(l.produto, raw)
    }
    const t = l.texto.toLowerCase()
    const p = produtos.find((x) => x.ativo && x.nome.toLowerCase().includes(t))
    if (!p) { bip(false); return toast('Nada encontrado', true) }
    escolher(p)
  }

  function escolher(p: Produto, codigo?: string) {
    if (p.unidade === 'KG') return setPeso(p)
    addItem(p, 1, p.preco, codigo ? 'codigo' : 'manual', codigo)
  }

  async function mudarQtd(i: Item, d: number) {
    const q = i.quantidade + d
    if (q <= 0) return remover(i)
    await sb.from('venda_itens').update({ quantidade: q, total: +(q * i.preco_unit).toFixed(2) }).eq('id', i.id)
    carregar(i.venda_id)
  }
  async function remover(i: Item) {
    await sb.from('venda_itens').delete().eq('id', i.id)
    carregar(i.venda_id)
  }
  async function cancelarVenda() {
    if (!venda) return
    if (itens.length && !confirm(venda.comanda_numero ? `Cancelar a ${nomeComanda(venda.comanda_numero)} e apagar os itens?` : 'Cancelar essa venda?')) return
    await sb.from('vendas').update({ status: 'cancelada', finalizado_em: new Date().toISOString() }).eq('id', venda.id)
    toast('Venda cancelada'); limpar()
  }

  const nz = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const termo = nz(busca.trim())
  const buscando = termo.length >= 2 && !/^\d+$/.test(termo) && !/^(cmd|c|m)\d+$/.test(termo)
  const achados = buscando ? produtos.filter((p) => p.ativo && nz(p.nome + ' ' + (p.sub || '') + ' ' + p.categoria).includes(termo)) : []
  const sugestoes = achados.slice(0, 8).map((p) => ({
    id: p.id, titulo: nomeProduto(p), img: p.imagem_url,
    sub: R(p.preco) + (p.unidade === 'KG' ? '/kg' : '') + (p.plu != null ? ` · balança cód. ${p.plu}` : '') + ` · ${p.categoria}`,
  }))

  const total = itens.reduce((a, i) => a + i.total, 0)
  const q = itens.length
  const titulo = venda?.comanda_numero ? nomeComanda(venda.comanda_numero) : modo === 'caixa' ? 'Venda de balcão' : 'Nenhuma comanda'

  return (
    <div className="pdv">
      <div className="left">
        <Scanner ref={scan} onCode={onCode} onBusca={setBusca} sugestoes={sugestoes}
          onEscolher={(id) => { const p = produtos.find((x) => x.id === id); if (p) escolher(p) }}
          placeholder={modo === 'atendente' && !venda ? 'Bipe a comanda do cliente' : undefined} />
        {modo === 'atendente' && (
          <div className={'passo' + (venda ? ' ok' : '')}>
            {venda
              ? <>✅ <b>{titulo}</b> — agora bipe as etiquetas da balança ou toque nos produtos</>
              : <>1️⃣ Bipe a <b>comanda</b> (ou digite c15 / m3) &nbsp;·&nbsp; 2️⃣ Bipe as <b>etiquetas</b></>}
          </div>
        )}
        {buscando
          ? <>
              <p className="note">{achados.length ? `Resultado pra “${busca.trim()}” — toque pra adicionar` : `Nada encontrado pra “${busca.trim()}”`}</p>
              <ProdutoGrid produtos={achados} onPick={(p) => escolher(p)} semAbas />
            </>
          : <ProdutoGrid produtos={produtos} onPick={(p) => escolher(p)} />}
      </div>

      <aside className={'cart' + (cartOpen ? ' open' : '')}>
        <h2>
          <span>{titulo}</span>
          <span>
            {venda && <button className="lnk red" onClick={cancelarVenda}>Cancelar</button>}
            <button className="close" onClick={() => setCartOpen(false)}>Fechar ✕</button>
          </span>
        </h2>
        <div className="items">
          {!q && (
            <div className="empty"><img src="/img/logo.png" alt="" /><br />
              {modo === 'atendente' ? 'Bipe a comanda do cliente pra começar.' : 'Bipe a etiqueta, a comanda ou toque num produto.'}
            </div>
          )}
          {itens.map((i) => (
            <div key={i.id} className={'it' + (i.produto_id === flash ? ' flash' : '')}>
              <div><b>{i.descricao}</b>{i.origem === 'balanca' && <span className="tag">BALANÇA</span>}
                <div className="sub">{qtdFmt(i.quantidade, i.unidade)} × {R(i.preco_unit)}{i.unidade === 'KG' ? '/kg' : ''}</div></div>
              <div className="val">{R(i.total)}</div>
              <div className="ctl">
                {i.unidade === 'UN' && i.origem !== 'balanca' && <>
                  <button onClick={() => mudarQtd(i, -1)}>−</button><b>{i.quantidade}</b><button onClick={() => mudarQtd(i, 1)}>+</button>
                </>}
                <button className="rm" onClick={() => remover(i)}>Remover</button>
              </div>
            </div>
          ))}
        </div>
        <div className="tot">
          <div className="row"><span>Itens</span><span>{q}</span></div>
          <div className="big"><span>Total</span><b>{R(total)}</b></div>
          {modo === 'caixa'
            ? <button className="btn gold w" disabled={!q} onClick={() => setPagar(true)}>Finalizar venda</button>
            : <button className="btn gold w" disabled={!venda} onClick={() => { toast(`${titulo} salva`); limpar() }}>Concluir e liberar balança</button>}
          {modo === 'caixa' && venda?.comanda_numero && (
            <button className="btn ghost w mt" onClick={limpar}>Deixar comanda aberta</button>
          )}
          {modo === 'caixa' && <button className="btn ghost w mt" onClick={() => setVerCaixa(true)}>💰 Ver caixa</button>}
        </div>
      </aside>

      <button className={'mbar' + (q || venda || modo === 'caixa' ? '' : ' hide') + (q ? '' : ' vazio')} onClick={() => setCartOpen(true)}>
        <span>{q ? `${titulo} · ${q} ${q === 1 ? 'item' : 'itens'}` : '💰 Caixa · venda vazia'}</span><span>{R(total)} ›</span>
      </button>

      <PesoModal p={peso} onClose={() => setPeso(null)} onOk={(p, kgv) => { setPeso(null); addItem(p, kgv, kgv * p.preco, 'manual') }} />

      {pagar && venda && (
        <Pagamento venda={venda} total={total} onClose={() => setPagar(false)}
          onOk={(v) => { setPagar(false); setFim({ venda: v, itens }); }} />
      )}
      {verCaixa && <CaixaModal onClose={() => setVerCaixa(false)} />}
      {fim && <Resultado venda={fim.venda} itens={fim.itens} onClose={() => { setFim(null); limpar() }} />}
    </div>
  )
}

function PesoModal({ p, onClose, onOk }: { p: Produto | null; onClose: () => void; onOk: (p: Produto, kg: number) => void }) {
  const [g, setG] = useState('')
  useEffect(() => setG(''), [p])
  if (!p) return null
  const kgv = num(g) / 1000
  return (
    <Modal open onClose={onClose} title={nomeProduto(p)} lead={`${R(p.preco)}/kg · sem etiqueta? Digite o peso.`}>
      <div className="fld"><label>Peso em gramas</label>
        <input autoFocus inputMode="numeric" value={g} onChange={(e) => setG(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && kgv > 0 && onOk(p, kgv)} placeholder="Ex.: 350" /></div>
      <div className="troco"><span>{kg(kgv)}</span><span>{R(kgv * p.preco)}</span></div>
      <div className="fin"><button className="btn gold" disabled={!kgv} onClick={() => onOk(p, kgv)}>Adicionar</button></div>
    </Modal>
  )
}

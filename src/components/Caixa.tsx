import { useCallback, useEffect, useState } from 'react'
import { sb, erroMsg, type Item, type Venda } from '../lib/supabase'
import { R, num, hora, nomeComanda, qtdFmt } from '../lib/util'
import { useApp } from '../store'
import { Modal } from './ui'
import { Resultado } from './Pagamento'

type Caixa = {
  id: string; status: 'aberto' | 'fechado'; aberto_em: string; fechado_em: string | null
  troco_inicial: number; dinheiro_contado: number | null; troco_proximo: number | null; resumo: Resumo | null
}
type Mov = { id: string; tipo: 'sangria' | 'despesa' | 'reforco'; valor: number; descricao: string | null; criado_em: string }
type Resumo = {
  aberto_em: string; fechado_em: string; troco_inicial: number
  vendido: number; qtd_vendas: number; ticket: number; com_nota: number; sem_nota: number
  formas: Record<string, number>
  estornos: { qtd: number; valor: number; lista: { hora: string; valor: number; motivo: string | null }[] }
  movimentos: { tipo: string; valor: number; descricao: string | null; hora: string }[]
  sangrias: number; despesas: number; reforcos: number
  dinheiro_esperado: number; dinheiro_contado: number | null; diferenca: number | null; troco_proximo: number
  por_hora: { hora: string; qtd: number; valor: number }[]
  por_produto: { descricao: string; unidade: string; qtd: number; valor: number }[]
  vendas: { hora: string; origem: string; pagamento: string; valor: number; nota: boolean }[]
}

const FORMAS = ['Dinheiro', 'Pix', 'Débito', 'Crédito']
const NOME_MOV = { sangria: 'Sangria', despesa: 'Despesa', reforco: 'Reforço' }
const n2 = (v: any) => +(+v || 0).toFixed(2)

function montarResumo(cx: Caixa, vendas: Venda[], itens: Item[], movs: Mov[], contado: number | null, trocoProx: number): Resumo {
  const ok = vendas.filter((v) => v.status === 'finalizada')
  const est = vendas.filter((v) => v.status === 'estornada')
  const formas: Record<string, number> = {}
  FORMAS.forEach((f) => (formas[f] = 0))
  ok.forEach((v) => (formas[v.pagamento || 'Outro'] = n2((formas[v.pagamento || 'Outro'] || 0) + v.total)))
  const soma = (t: Mov['tipo']) => n2(movs.filter((m) => m.tipo === t).reduce((a, m) => a + m.valor, 0))
  const sangrias = soma('sangria'), despesas = soma('despesa'), reforcos = soma('reforco')
  const vendido = n2(ok.reduce((a, v) => a + v.total, 0))
  const esperado = n2(cx.troco_inicial + (formas['Dinheiro'] || 0) + reforcos - sangrias - despesas)
  const horas: Record<string, { qtd: number; valor: number }> = {}
  ok.forEach((v) => {
    const h = String(new Date(v.finalizado_em!).getHours()).padStart(2, '0') + 'h'
    horas[h] = horas[h] || { qtd: 0, valor: 0 }; horas[h].qtd++; horas[h].valor = n2(horas[h].valor + v.total)
  })
  const idsOk = new Set(ok.map((v) => v.id))
  const prods: Record<string, { descricao: string; unidade: string; qtd: number; valor: number }> = {}
  itens.filter((i) => idsOk.has(i.venda_id)).forEach((i) => {
    const k = i.descricao + '|' + i.unidade
    prods[k] = prods[k] || { descricao: i.descricao, unidade: i.unidade, qtd: 0, valor: 0 }
    prods[k].qtd = +(prods[k].qtd + i.quantidade).toFixed(3); prods[k].valor = n2(prods[k].valor + i.total)
  })
  return {
    aberto_em: cx.aberto_em, fechado_em: new Date().toISOString(), troco_inicial: cx.troco_inicial,
    vendido, qtd_vendas: ok.length, ticket: ok.length ? n2(vendido / ok.length) : 0,
    com_nota: n2(ok.filter((v) => v.com_nota).reduce((a, v) => a + v.total, 0)),
    sem_nota: n2(ok.filter((v) => !v.com_nota).reduce((a, v) => a + v.total, 0)),
    formas,
    estornos: { qtd: est.length, valor: n2(est.reduce((a, v) => a + v.total, 0)), lista: est.map((v) => ({ hora: hora(v.finalizado_em!), valor: v.total, motivo: (v as any).estorno_motivo })) },
    movimentos: movs.map((m) => ({ tipo: m.tipo, valor: m.valor, descricao: m.descricao, hora: hora(m.criado_em) })),
    sangrias, despesas, reforcos, dinheiro_esperado: esperado,
    dinheiro_contado: contado, diferenca: contado == null ? null : n2(contado - esperado), troco_proximo: trocoProx,
    por_hora: Object.entries(horas).sort().map(([h, x]) => ({ hora: h, ...x })),
    por_produto: Object.values(prods).sort((a, b) => b.valor - a.valor),
    vendas: ok.map((v) => ({ hora: hora(v.finalizado_em!), origem: v.comanda_numero ? nomeComanda(v.comanda_numero) : 'Balcão', pagamento: v.pagamento || '', valor: v.total, nota: v.com_nota })),
  }
}

export function CaixaModal({ onClose }: { onClose: () => void }) {
  const { toast } = useApp()
  const [cx, setCx] = useState<Caixa | null | undefined>(undefined)
  const [vendas, setVendas] = useState<Venda[]>([])
  const [itens, setItens] = useState<Item[]>([])
  const [movs, setMovs] = useState<Mov[]>([])
  const [trocoSug, setTrocoSug] = useState(0)
  const [abrirTroco, setAbrirTroco] = useState('')
  const [mov, setMov] = useState<Mov['tipo'] | null>(null)
  const [ver, setVer] = useState<Venda | null>(null)
  const [fechar, setFechar] = useState(false)
  const [relatorio, setRelatorio] = useState<Resumo | null>(null)
  const [antigos, setAntigos] = useState<Caixa[] | null>(null)

  const carregar = useCallback(async () => {
    const { data: aberto } = await sb.from('caixas').select('*').eq('status', 'aberto').maybeSingle()
    if (!aberto) {
      const { data: ult } = await sb.from('caixas').select('troco_proximo').eq('status', 'fechado').order('fechado_em', { ascending: false }).limit(1).maybeSingle()
      const t = +(ult?.troco_proximo || 0)
      setTrocoSug(t); setAbrirTroco(t ? String(t).replace('.', ',') : ''); setCx(null); return
    }
    const c = { ...aberto, troco_inicial: +aberto.troco_inicial } as Caixa
    const [v, m] = await Promise.all([
      sb.from('vendas').select('*').eq('caixa_id', c.id).in('status', ['finalizada', 'estornada']).order('finalizado_em', { ascending: false }),
      sb.from('caixa_movimentos').select('*').eq('caixa_id', c.id).order('criado_em', { ascending: false }),
    ])
    const vs = (v.data || []).map((x: any) => ({ ...x, total: +x.total }))
    let its: Item[] = []
    if (vs.length) {
      const { data } = await sb.from('venda_itens').select('*').in('venda_id', vs.map((x: any) => x.id))
      its = (data || []).map((x: any) => ({ ...x, quantidade: +x.quantidade, preco_unit: +x.preco_unit, total: +x.total }))
    }
    setVendas(vs); setItens(its); setMovs((m.data || []).map((x: any) => ({ ...x, valor: +x.valor }))); setCx(c)
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function abrir() {
    const { error } = await sb.rpc('abrir_caixa', { p_troco: num(abrirTroco) })
    if (error) return toast(erroMsg(error), true)
    toast('Caixa aberto'); carregar()
  }

  async function verAntigos() {
    const { data } = await sb.from('caixas').select('*').eq('status', 'fechado').order('fechado_em', { ascending: false }).limit(30)
    setAntigos((data || []) as Caixa[])
  }

  if (relatorio) return <RelatorioModal r={relatorio} onClose={() => { setRelatorio(null); carregar() }} />
  if (antigos) return (
    <Modal open onClose={() => setAntigos(null)} title="Fechamentos anteriores" wide>
      <table className="tbl"><thead><tr><th>Dia</th><th>Vendido</th><th className="hm">Diferença</th><th>Troco deixado</th></tr></thead><tbody>
        {antigos.map((c) => (
          <tr key={c.id} className="click" onClick={() => c.resumo && setRelatorio(c.resumo)}>
            <td>{new Date(c.fechado_em!).toLocaleDateString('pt-BR')} <small className="note">{hora(c.aberto_em)}–{hora(c.fechado_em!)}</small></td>
            <td><b>{R(c.resumo?.vendido || 0)}</b></td>
            <td className="hm">{c.resumo?.diferenca == null ? '—' : <span className={c.resumo.diferenca < 0 ? 'low' : ''}>{R(c.resumo.diferenca)}</span>}</td>
            <td>{R(+(c.troco_proximo || 0))}</td>
          </tr>
        ))}
        {!antigos.length && <tr><td colSpan={4} className="note center">Nenhum fechamento ainda.</td></tr>}
      </tbody></table>
    </Modal>
  )

  if (cx === undefined) return <Modal open onClose={onClose} title="Caixa"><p className="note">Carregando…</p></Modal>

  if (cx === null) return (
    <Modal open onClose={onClose} title="Caixa fechado" lead="Abra o caixa pra começar o dia. As vendas também abrem o caixa sozinhas.">
      <div className="fld"><label>Troco inicial na gaveta (R$)</label>
        <input inputMode="decimal" value={abrirTroco} onChange={(e) => setAbrirTroco(e.target.value)} placeholder="0,00" autoFocus /></div>
      {trocoSug > 0 && <p className="note">💰 Troco deixado no último fechamento: <b>{R(trocoSug)}</b></p>}
      <div className="fin mt">
        <button className="btn gold" onClick={abrir}>Abrir caixa</button>
        <button className="btn ghost" onClick={verAntigos}>Fechamentos anteriores</button>
      </div>
    </Modal>
  )

  const r = montarResumo(cx, vendas, itens, movs, null, 0)

  return (
    <>
      <Modal open onClose={onClose} title="Caixa aberto" lead={`Desde ${new Date(cx.aberto_em).toLocaleString('pt-BR')} · troco inicial ${R(cx.troco_inicial)}`} wide>
        <div className="kp">
          <div className="kpi"><small>Vendido</small><b>{R(r.vendido)}</b></div>
          <div className="kpi"><small>Vendas</small><b>{r.qtd_vendas}</b></div>
          <div className="kpi"><small>Ticket médio</small><b>{R(r.ticket)}</b></div>
          <div className="kpi destaque"><small>Dinheiro na gaveta</small><b>{R(r.dinheiro_esperado)}</b></div>
        </div>
        <div className="formas">
          {FORMAS.map((f) => <span key={f}>{f}: <b>{R(r.formas[f] || 0)}</b></span>)}
          {r.estornos.qtd > 0 && <span className="red">Estornos: <b>{r.estornos.qtd} · {R(r.estornos.valor)}</b></span>}
        </div>
        <div className="acts">
          <button className="btn ghost sm" onClick={() => setMov('sangria')}>➖ Sangria</button>
          <button className="btn ghost sm" onClick={() => setMov('despesa')}>🧾 Despesa</button>
          <button className="btn ghost sm" onClick={() => setMov('reforco')}>➕ Reforço</button>
          <button className="btn ghost sm" onClick={verAntigos}>📚 Fechamentos anteriores</button>
          <button className="btn gold sm" onClick={() => setFechar(true)}>🔒 Fechar caixa</button>
        </div>

        {movs.length > 0 && <>
          <h4 className="sec">Sangrias, despesas e reforços</h4>
          <table className="tbl"><tbody>
            {movs.map((m) => (
              <tr key={m.id}><td>{hora(m.criado_em)}</td><td><span className={'badge ' + (m.tipo === 'reforco' ? 'g' : 'y')}>{NOME_MOV[m.tipo]}</span></td>
                <td>{m.descricao || '—'}</td><td className={m.tipo === 'reforco' ? '' : 'low'}><b>{m.tipo === 'reforco' ? '+' : '−'} {R(m.valor)}</b></td>
                <td><button className="lnk red" onClick={async () => { if (!confirm('Apagar esse lançamento?')) return; await sb.from('caixa_movimentos').delete().eq('id', m.id); carregar() }}>apagar</button></td></tr>
            ))}
          </tbody></table>
        </>}

        <h4 className="sec">Vendas do caixa <small className="note">— clique pra ver, reimprimir ou estornar</small></h4>
        <div className="tscroll"><table className="tbl">
          <thead><tr><th>Hora</th><th>Origem</th><th>Pagamento</th><th>Total</th><th></th></tr></thead>
          <tbody>
            {vendas.map((v) => (
              <tr key={v.id} className={'click' + (v.status === 'estornada' ? ' off' : '')} onClick={() => setVer(v)}>
                <td>{hora(v.finalizado_em!)}</td><td>{v.comanda_numero ? nomeComanda(v.comanda_numero) : 'Balcão'}</td>
                <td>{v.pagamento}</td><td><b>{R(v.total)}</b></td>
                <td>{v.status === 'estornada' ? <span className="badge red">Estornada</span> : v.com_nota ? <span className="badge y">NFC-e</span> : ''}</td>
              </tr>
            ))}
            {!vendas.length && <tr><td colSpan={5} className="note center">Nenhuma venda nesse caixa ainda.</td></tr>}
          </tbody>
        </table></div>
      </Modal>

      {mov && <MovModal tipo={mov} caixa={cx.id} onClose={() => setMov(null)} onDone={() => { setMov(null); carregar() }} />}
      {ver && <VendaDetalhe venda={ver} itens={itens.filter((i) => i.venda_id === ver.id)} onClose={() => setVer(null)} onEstornado={() => { setVer(null); carregar() }} />}
      {fechar && <FecharModal cx={cx} vendas={vendas} itens={itens} movs={movs} onClose={() => setFechar(false)}
        onFechado={(res) => { setFechar(false); setRelatorio(res) }} />}
    </>
  )
}

function MovModal({ tipo, caixa, onClose, onDone }: { tipo: Mov['tipo']; caixa: string; onClose: () => void; onDone: () => void }) {
  const { toast } = useApp()
  const [valor, setValor] = useState('')
  const [desc, setDesc] = useState('')
  const lead = { sangria: 'Dinheiro retirado da gaveta (ex.: levar pro cofre).', despesa: 'Algo pago com o dinheiro do caixa (ex.: gás, entrega).', reforco: 'Dinheiro colocado na gaveta (ex.: mais troco).' }[tipo]
  async function salvar() {
    const v = num(valor)
    if (v <= 0) return toast('Coloque o valor', true)
    if (tipo === 'despesa' && !desc.trim()) return toast('Diga com o que foi a despesa', true)
    const { error } = await sb.from('caixa_movimentos').insert({ caixa_id: caixa, tipo, valor: v, descricao: desc.trim() || null })
    if (error) return toast(erroMsg(error), true)
    toast(`${NOME_MOV[tipo]} de ${R(v)} lançada`); onDone()
  }
  return (
    <Modal open onClose={onClose} title={NOME_MOV[tipo]} lead={lead}>
      <div className="fld"><label>Valor (R$)</label><input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus placeholder="0,00" /></div>
      <div className="fld"><label>{tipo === 'despesa' ? 'Com o que foi' : 'Observação (opcional)'}</label><input value={desc} onChange={(e) => setDesc(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && salvar()} /></div>
      <div className="fin"><button className="btn gold" onClick={salvar}>Lançar {NOME_MOV[tipo].toLowerCase()}</button></div>
    </Modal>
  )
}

function VendaDetalhe({ venda, itens, onClose, onEstornado }: { venda: Venda; itens: Item[]; onClose: () => void; onEstornado: () => void }) {
  const { toast, recarregar } = useApp()
  const [estornar, setEstornar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [cupom, setCupom] = useState(false)
  async function confirmar() {
    const { error } = await sb.rpc('estornar_venda', { p_venda: venda.id, p_motivo: motivo })
    if (error) return toast(erroMsg(error), true)
    await recarregar()
    toast(`Venda de ${R(venda.total)} estornada · estoque devolvido`); onEstornado()
  }
  if (cupom) return <Resultado venda={venda} itens={itens} onClose={() => setCupom(false)} reimpressao />
  return (
    <Modal open onClose={onClose} title={`Venda das ${hora(venda.finalizado_em!)}`}
      lead={`${venda.comanda_numero ? nomeComanda(venda.comanda_numero) : 'Balcão'} · ${venda.pagamento}${venda.com_nota ? ' · NFC-e' : ''}`}>
      {venda.status === 'estornada' && <div className="ok red-bg">↩️ Estornada em {new Date((venda as any).estornado_em).toLocaleString('pt-BR')}{(venda as any).estorno_motivo ? ` · ${(venda as any).estorno_motivo}` : ''}</div>}
      <table className="tbl"><tbody>
        {itens.map((i) => <tr key={i.id}><td>{i.descricao}<div className="note">{qtdFmt(i.quantidade, i.unidade)} × {R(i.preco_unit)}</div></td><td className="r"><b>{R(i.total)}</b></td></tr>)}
        <tr><td><b>Total</b></td><td className="r"><b>{R(venda.total)}</b></td></tr>
      </tbody></table>
      {estornar ? (
        <div className="mt">
          <div className="fld"><label>Motivo do estorno</label><input value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus placeholder="Ex.: cliente desistiu, cobrado errado" /></div>
          <p className="note">O valor sai do caixa e os produtos voltam pro estoque.{venda.pagamento !== 'Dinheiro' ? ` Lembre de devolver o ${venda.pagamento} pro cliente.` : ` Devolva ${R(venda.total)} em dinheiro pro cliente.`}</p>
          <div className="fin mt"><button className="btn ghost red" onClick={confirmar}>Confirmar estorno de {R(venda.total)}</button></div>
        </div>
      ) : (
        <div className="fin mt">
          <button className="btn dark" onClick={() => setCupom(true)}>🖨️ Ver / reimprimir cupom</button>
          {venda.status === 'finalizada' && <button className="btn ghost red" onClick={() => setEstornar(true)}>↩️ Estornar venda</button>}
        </div>
      )}
    </Modal>
  )
}

function FecharModal({ cx, vendas, itens, movs, onClose, onFechado }: { cx: Caixa; vendas: Venda[]; itens: Item[]; movs: Mov[]; onClose: () => void; onFechado: (r: Resumo) => void }) {
  const { toast } = useApp()
  const [contado, setContado] = useState('')
  const esperado0 = montarResumo(cx, vendas, itens, movs, null, 0).dinheiro_esperado
  const sug = Math.max(0, Math.min(cx.troco_inicial, esperado0))
  const [troco, setTroco] = useState(sug ? String(sug).replace('.', ',') : '')
  const [salvando, setSalvando] = useState(false)
  const pre = montarResumo(cx, vendas, itens, movs, contado ? num(contado) : null, num(troco))
  async function confirmar() {
    if (num(troco) > (contado ? num(contado) : pre.dinheiro_esperado)) return toast('O troco não pode ser maior que o dinheiro da gaveta', true)
    setSalvando(true)
    const res = montarResumo(cx, vendas, itens, movs, contado ? num(contado) : null, num(troco))
    const { error } = await sb.rpc('fechar_caixa', { p_caixa: cx.id, p_contado: contado ? num(contado) : null, p_troco_proximo: num(troco), p_resumo: res })
    setSalvando(false)
    if (error) return toast(erroMsg(error), true)
    onFechado(res)
  }
  return (
    <Modal open onClose={onClose} title="Fechar caixa" lead="Confira o dinheiro da gaveta e deixe o troco pro próximo dia.">
      <div className="troco"><span>Vendido no caixa</span><span>{R(pre.vendido)}</span></div>
      <table className="tbl"><tbody>
        <tr><td>Troco inicial</td><td className="r">{R(cx.troco_inicial)}</td></tr>
        <tr><td>+ Vendas em dinheiro</td><td className="r">{R(pre.formas['Dinheiro'] || 0)}</td></tr>
        {pre.reforcos > 0 && <tr><td>+ Reforços</td><td className="r">{R(pre.reforcos)}</td></tr>}
        {pre.sangrias > 0 && <tr><td>− Sangrias</td><td className="r low">{R(pre.sangrias)}</td></tr>}
        {pre.despesas > 0 && <tr><td>− Despesas</td><td className="r low">{R(pre.despesas)}</td></tr>}
        <tr><td><b>= Dinheiro que deve ter na gaveta</b></td><td className="r"><b>{R(pre.dinheiro_esperado)}</b></td></tr>
      </tbody></table>
      <div className="fld mt"><label>Dinheiro contado na gaveta (opcional)</label>
        <input inputMode="decimal" value={contado} onChange={(e) => setContado(e.target.value)} placeholder={R(pre.dinheiro_esperado)} autoFocus /></div>
      {pre.diferenca != null && (
        <div className={'troco' + (pre.diferenca < 0 ? ' neg' : '')}><span>{pre.diferenca === 0 ? 'Bateu certinho ✅' : pre.diferenca > 0 ? 'Sobrando' : 'Faltando'}</span><span>{R(Math.abs(pre.diferenca))}</span></div>
      )}
      <div className="fld"><label>💰 Troco para o próximo dia (R$)</label>
        <input inputMode="decimal" value={troco} onChange={(e) => setTroco(e.target.value)} placeholder="0,00" /></div>
      <p className="note">Esse valor aparece sozinho como troco inicial quando o caixa abrir amanhã.</p>
      <div className="fin mt"><button className="btn gold" disabled={salvando} onClick={confirmar}>{salvando ? 'Fechando…' : '🔒 Fechar caixa e ver relatório'}</button></div>
    </Modal>
  )
}

export function RelatorioModal({ r, onClose }: { r: Resumo; onClose: () => void }) {
  const { cfg } = useApp()
  const L = ({ a, b, n }: { a: string; b: string; n?: boolean }) => <tr><td>{n ? <b>{a}</b> : a}</td><td className="r">{n ? <b>{b}</b> : b}</td></tr>
  const maxH = Math.max(1, ...r.por_hora.map((h) => h.valor))
  return (
    <Modal open onClose={onClose} title="Fechamento de caixa" wide>
      <div className="fin"><button className="btn gold" onClick={() => window.print()}>🖨️ Imprimir relatório</button></div>
      <div className="cupom rel" id="cupom">
        <div className="c"><b>{cfg?.nome_fantasia?.toUpperCase()}</b><br />FECHAMENTO DE CAIXA<br />
          {new Date(r.aberto_em).toLocaleString('pt-BR')}<br />até {new Date(r.fechado_em).toLocaleString('pt-BR')}</div>
        <hr />
        <table><tbody>
          <L a="Vendas" b={String(r.qtd_vendas)} />
          <L a="TOTAL VENDIDO" b={R(r.vendido)} n />
          <L a="Ticket médio" b={R(r.ticket)} />
          <L a="Com NFC-e" b={R(r.com_nota)} />
          <L a="Sem nota" b={R(r.sem_nota)} />
        </tbody></table>
        <hr /><div className="c"><b>POR FORMA DE PAGAMENTO</b></div>
        <table><tbody>{Object.entries(r.formas).map(([f, v]) => <L key={f} a={f} b={R(v)} />)}</tbody></table>
        <hr /><div className="c"><b>DINHEIRO NA GAVETA</b></div>
        <table><tbody>
          <L a="Troco inicial" b={R(r.troco_inicial)} />
          <L a="+ Vendas em dinheiro" b={R(r.formas['Dinheiro'] || 0)} />
          {r.reforcos > 0 && <L a="+ Reforços" b={R(r.reforcos)} />}
          {r.sangrias > 0 && <L a="− Sangrias" b={R(r.sangrias)} />}
          {r.despesas > 0 && <L a="− Despesas" b={R(r.despesas)} />}
          <L a="= Esperado" b={R(r.dinheiro_esperado)} n />
          {r.dinheiro_contado != null && <L a="Contado" b={R(r.dinheiro_contado)} />}
          {r.diferenca != null && <L a={r.diferenca === 0 ? 'Diferença (bateu)' : r.diferenca > 0 ? 'Sobra' : 'Falta'} b={R(Math.abs(r.diferenca))} n />}
          <L a="Troco p/ próximo dia" b={R(r.troco_proximo)} n />
        </tbody></table>
        {r.movimentos.length > 0 && <><hr /><div className="c"><b>SANGRIAS / DESPESAS / REFORÇOS</b></div>
          <table><tbody>{r.movimentos.map((m, i) => <L key={i} a={`${m.hora} ${NOME_MOV[m.tipo as Mov['tipo']]}${m.descricao ? ' - ' + m.descricao : ''}`} b={(m.tipo === 'reforco' ? '+' : '-') + R(m.valor)} />)}</tbody></table></>}
        {r.estornos.qtd > 0 && <><hr /><div className="c"><b>ESTORNOS ({r.estornos.qtd})</b></div>
          <table><tbody>{r.estornos.lista.map((e, i) => <L key={i} a={`${e.hora}${e.motivo ? ' - ' + e.motivo : ''}`} b={R(e.valor)} />)}<L a="Total estornado" b={R(r.estornos.valor)} n /></tbody></table></>}
        {r.por_hora.length > 0 && <><hr /><div className="c"><b>VENDAS POR HORA</b></div>
        <table><tbody>{r.por_hora.map((h) => (
          <tr key={h.hora}><td style={{ width: '34px' }}>{h.hora}</td><td><span className="barra" style={{ width: `${(h.valor / maxH) * 100}%` }} /></td><td className="r">{h.qtd}x {R(h.valor)}</td></tr>
        ))}</tbody></table></>}
        {r.por_produto.length > 0 && <><hr /><div className="c"><b>PRODUTOS VENDIDOS</b></div>
        <table><tbody>{r.por_produto.map((p, i) => <L key={i} a={`${p.descricao} (${qtdFmt(p.qtd, p.unidade)})`} b={R(p.valor)} />)}</tbody></table></>}
        {r.vendas.length > 0 && <><hr /><div className="c"><b>TODAS AS VENDAS</b></div>
        <table><tbody>{r.vendas.slice().reverse().map((v, i) => <L key={i} a={`${v.hora} ${v.origem} · ${v.pagamento}${v.nota ? ' · NFC-e' : ''}`} b={R(v.valor)} />)}</tbody></table></>}
        <hr /><div className="c">Conferido por: ____________________</div>
      </div>
    </Modal>
  )
}

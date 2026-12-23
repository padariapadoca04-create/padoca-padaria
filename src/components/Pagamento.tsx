import { useState } from 'react'
import { sb, erroMsg, type Item, type Venda } from '../lib/supabase'
import { R, num, nomeComanda, qtdFmt } from '../lib/util'
import { useApp } from '../store'
import { Modal } from './ui'

const FORMAS = [
  { k: 'Dinheiro', e: '💵' }, { k: 'Pix', e: '⚡' }, { k: 'Débito', e: '💳' }, { k: 'Crédito', e: '💳' },
]

export function Pagamento({ venda, total, onClose, onOk }: { venda: Venda; total: number; onClose: () => void; onOk: (v: Venda) => void }) {
  const { cfg, toast } = useApp()
  const [forma, setForma] = useState('Dinheiro')
  const [rec, setRec] = useState('')
  const [cpf, setCpf] = useState('')
  const [salvando, setSalvando] = useState(false)
  const r = num(rec)

  async function finalizar(comNota: boolean) {
    if (forma === 'Dinheiro' && r && r < total) return toast('Valor recebido menor que o total', true)
    setSalvando(true)
    const { data, error } = await sb.rpc('finalizar_venda', {
      p_venda: venda.id, p_pagamento: forma, p_recebido: forma === 'Dinheiro' && r ? r : null,
      p_cpf: cpf.replace(/\D/g, ''), p_com_nota: comNota,
    })
    setSalvando(false)
    if (error) return toast(erroMsg(error), true)
    onOk({ ...(data as any), total: +data.total })
  }

  return (
    <Modal open onClose={onClose} title="Finalizar venda" lead={(venda.comanda_numero ? nomeComanda(venda.comanda_numero) + ' · ' : '') + 'Total ' + R(total)}>
      <div className="pays">
        {FORMAS.map((f) => (
          <button key={f.k} className={forma === f.k ? 'on' : ''} onClick={() => setForma(f.k)}><span>{f.e}</span>{f.k}</button>
        ))}
      </div>
      {forma === 'Dinheiro' && (
        <div className="fld"><label>Valor recebido</label>
          <input inputMode="decimal" value={rec} onChange={(e) => setRec(e.target.value)} placeholder="0,00" autoFocus /></div>
      )}
      {forma === 'Dinheiro' && r > 0 && (
        <div className="troco"><span>Troco</span><span>{r >= total ? R(r - total) : 'Falta ' + R(total - r)}</span></div>
      )}
      <div className="fld"><label>CPF na nota (opcional)</label>
        <input inputMode="numeric" value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="000.000.000-00" /></div>
      <div className="fin">
        <button className="btn nf" disabled={salvando} onClick={() => finalizar(true)}>
          🧾 Finalizar com NFC-e{!cfg?.nfce_ativa && <small className="soon">em breve</small>}
        </button>
        <button className="btn ghost" disabled={salvando} onClick={() => finalizar(false)}>Finalizar sem nota</button>
      </div>
    </Modal>
  )
}

export function Resultado({ venda, itens, onClose, reimpressao }: { venda: Venda; itens: Item[]; onClose: () => void; reimpressao?: boolean }) {
  const { cfg } = useApp()
  return (
    <Modal open onClose={onClose}>
      {reimpressao ? <h3>Venda de {new Date(venda.finalizado_em!).toLocaleString('pt-BR')}</h3> : venda.com_nota
        ? <div className="ok gray">🧾 Venda finalizada · {R(venda.total)}<br /><small>NFC-e marcada como pendente — a emissão entra na próxima etapa (Focus NFe).</small></div>
        : <div className="ok">✅ Venda finalizada sem nota · {R(venda.total)}</div>}
      {venda.troco ? <div className="troco"><span>Troco</span><span>{R(+venda.troco)}</span></div> : null}
      <div className="cupom" id="cupom">
        <div className="c"><b>{cfg?.nome_fantasia?.toUpperCase()}</b><br />{cfg?.razao_social}{cfg?.cnpj ? <><br />CNPJ {cfg.cnpj}</> : null}</div>
        <hr />
        <div className="c"><b>CUPOM NÃO FISCAL</b><br />{venda.comanda_numero ? nomeComanda(venda.comanda_numero) + ' · ' : ''}{new Date(venda.finalizado_em || Date.now()).toLocaleString('pt-BR')}</div>
        <hr />
        <table><tbody>
          {itens.map((i) => (
            <tr key={i.id}><td>{i.descricao}<br /><small>{qtdFmt(i.quantidade, i.unidade)} × {i.preco_unit.toFixed(2).replace('.', ',')}</small></td>
              <td className="r">{i.total.toFixed(2).replace('.', ',')}</td></tr>
          ))}
        </tbody></table>
        <hr />
        <table><tbody>
          <tr><td><b>TOTAL R$</b></td><td className="r"><b>{(+venda.total).toFixed(2).replace('.', ',')}</b></td></tr>
          <tr><td>Pagamento</td><td className="r">{venda.pagamento}</td></tr>
          {venda.valor_recebido ? <tr><td>Recebido</td><td className="r">{(+venda.valor_recebido).toFixed(2).replace('.', ',')}</td></tr> : null}
          {venda.troco ? <tr><td>Troco</td><td className="r">{(+venda.troco).toFixed(2).replace('.', ',')}</td></tr> : null}
        </tbody></table>
        <hr /><div className="c">Obrigado e volte sempre!</div>
      </div>
      <div className="fin mt">
        <button className="btn dark" onClick={() => window.print()}>🖨️ Imprimir cupom</button>
        <button className="btn gold" autoFocus onClick={onClose}>{reimpressao ? 'Fechar' : 'Nova venda'}</button>
      </div>
    </Modal>
  )
}

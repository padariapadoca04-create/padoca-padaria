import { useEffect, useState } from 'react'
import { sb, type Item, type Venda } from '../lib/supabase'
import { R, hora, nomeComanda } from '../lib/util'
import { Resultado } from '../components/Pagamento'

const hojeISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) }

export default function Vendas() {
  const [dia, setDia] = useState(hojeISO())
  const [vendas, setVendas] = useState<Venda[]>([])
  const [ver, setVer] = useState<{ venda: Venda; itens: Item[] } | null>(null)

  useEffect(() => {
    const ini = new Date(dia + 'T00:00:00'), fim = new Date(dia + 'T23:59:59.999')
    sb.from('vendas').select('*').in('status', ['finalizada', 'estornada'])
      .gte('finalizado_em', ini.toISOString()).lte('finalizado_em', fim.toISOString())
      .order('finalizado_em', { ascending: false })
      .then(({ data }) => setVendas((data || []).map((v: any) => ({ ...v, total: +v.total }))))
  }, [dia])

  async function abrir(v: Venda) {
    const { data } = await sb.from('venda_itens').select('*').eq('venda_id', v.id).order('criado_em')
    setVer({ venda: v, itens: (data || []).map((x: any) => ({ ...x, quantidade: +x.quantidade, preco_unit: +x.preco_unit, total: +x.total })) })
  }

  const vOk = vendas.filter((v) => v.status === 'finalizada')
  const tot = vOk.reduce((a, v) => a + v.total, 0)
  const nf = vOk.filter((v) => v.com_nota).reduce((a, v) => a + v.total, 0)
  const porForma = vOk.reduce((m: any, v) => ((m[v.pagamento || '—'] = (m[v.pagamento || '—'] || 0) + v.total), m), {})

  return (
    <div className="page">
      <div className="hrow">
        <div><h2>Vendas</h2><p className="lead">Tudo que passou no caixa, com e sem nota.</p></div>
        <input type="date" className="date" value={dia} onChange={(e) => setDia(e.target.value)} />
      </div>
      <div className="kp">
        <div className="kpi"><small>Faturado</small><b>{R(tot)}</b></div>
        <div className="kpi"><small>Vendas</small><b>{vOk.length}</b></div>
        <div className="kpi"><small>Com NFC-e</small><b>{R(nf)}</b></div>
        <div className="kpi"><small>Sem nota</small><b>{R(tot - nf)}</b></div>
      </div>
      {!!vendas.length && (
        <div className="formas">{Object.entries(porForma).map(([k, v]: any) => <span key={k}>{k}: <b>{R(v)}</b></span>)}</div>
      )}
      <table className="tbl">
        <thead><tr><th>Hora</th><th>Origem</th><th className="hm">Pagamento</th><th>Total</th><th>Nota</th></tr></thead>
        <tbody>
          {vendas.map((v) => (
            <tr key={v.id} onClick={() => abrir(v)} className={'click' + (v.status === 'estornada' ? ' off' : '')}>
              <td>{hora(v.finalizado_em!)}</td>
              <td>{v.comanda_numero ? nomeComanda(v.comanda_numero) : 'Balcão'}</td>
              <td className="hm">{v.pagamento}</td>
              <td><b>{R(v.total)}</b></td>
              <td>{v.status === 'estornada' ? <span className="badge red">Estornada</span> : v.com_nota ? <span className="badge y">NFC-e {v.nfce_status === 'autorizada' ? 'nº ' + v.nfce_numero : 'pendente'}</span> : <span className="badge s">Sem nota</span>}</td>
            </tr>
          ))}
          {!vendas.length && <tr><td colSpan={5} className="note center">Nenhuma venda nesse dia.</td></tr>}
        </tbody>
      </table>
      {ver && <Resultado venda={ver.venda} itens={ver.itens} onClose={() => setVer(null)} reimpressao />}
    </div>
  )
}

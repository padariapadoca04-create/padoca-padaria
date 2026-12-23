import { useCallback, useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { R, desde, nomeComanda } from '../lib/util'
import { VendaPanel } from '../components/VendaPanel'

type Aberta = { id: string; comanda_numero: number; total: number; criado_em: string; itens: number }

export default function Comandas({ noCaixa }: { noCaixa: (n: number) => void }) {
  const [aba, setAba] = useState<'abertas' | 'lancar'>('abertas')
  const [lista, setLista] = useState<Aberta[]>([])
  const [abrir, setAbrir] = useState<number | null>(null)
  const [, tick] = useState(0)

  const carregar = useCallback(async () => {
    const { data } = await sb.from('vendas').select('id, comanda_numero, total, criado_em, venda_itens(count)')
      .eq('status', 'aberta').not('comanda_numero', 'is', null).order('criado_em')
    setLista((data || []).map((v: any) => ({ ...v, total: +v.total, itens: v.venda_itens?.[0]?.count || 0 })))
  }, [])

  useEffect(() => {
    carregar()
    const ch = sb.channel('comandas-abertas')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendas' }, carregar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'venda_itens' }, carregar)
      .subscribe()
    const t = setInterval(() => tick((x) => x + 1), 30000)
    return () => { sb.removeChannel(ch); clearInterval(t) }
  }, [carregar])

  useEffect(() => { if (aba === 'abertas') carregar() }, [aba, carregar])

  const totalAberto = lista.reduce((a, v) => a + v.total, 0)

  return (
    <div className="col">
      <div className="tabs">
        <button className={aba === 'abertas' ? 'on' : ''} onClick={() => setAba('abertas')}>Comandas abertas</button>
        <button className={aba === 'lancar' ? 'on' : ''} onClick={() => setAba('lancar')}>⚖️ Lançar (balança)</button>
      </div>
      {aba === 'lancar' ? (
        <VendaPanel modo="atendente" abrir={abrir} onAberto={() => setAbrir(null)} />
      ) : (
        <div className="page">
          <div className="kp">
            <div className="kpi"><small>Comandas abertas</small><b>{lista.length}</b></div>
            <div className="kpi"><small>Total em aberto</small><b>{R(totalAberto)}</b></div>
          </div>
          {!lista.length && <p className="note">Nenhuma comanda aberta. Na aba “Lançar”, bipe a comanda do cliente e as etiquetas da balança.</p>}
          <div className="cgrid">
            {lista.map((v) => (
              <div key={v.id} className={'ccard' + (v.comanda_numero > 900 ? ' mesa' : '')}>
                <div className="cn">{v.comanda_numero > 900 ? 'MESA' : 'COMANDA'}<b>{v.comanda_numero > 900 ? v.comanda_numero - 900 : v.comanda_numero}</b></div>
                <div className="ct">{R(v.total)}</div>
                <div className="note">{v.itens} {v.itens === 1 ? 'item' : 'itens'} · aberta há {desde(v.criado_em)}</div>
                <div className="cact">
                  <button className="btn ghost sm" onClick={() => { setAbrir(v.comanda_numero); setAba('lancar') }}>+ Lançar</button>
                  <button className="btn gold sm" onClick={() => noCaixa(v.comanda_numero)}>Cobrar</button>
                </div>
              </div>
            ))}
          </div>
          <p className="note mt">Dica: no caixa, é só bipar a comanda que ela abre com tudo que foi lançado. {lista.length ? '' : ''}</p>
          <p className="note">Atalho digitando: <b>c15</b> = {nomeComanda(15)} · <b>m3</b> = {nomeComanda(903)}</p>
        </div>
      )}
    </div>
  )
}

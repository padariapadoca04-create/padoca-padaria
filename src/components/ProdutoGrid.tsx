import { useMemo, useState } from 'react'
import type { Produto } from '../lib/supabase'
import { R, CATEGORIAS } from '../lib/util'
import { Ico, Modal } from './ui'

const CATS = ['Todos', ...CATEGORIAS]

function Card({ p, onPick, verMais }: { p: Produto; onPick: (p: Produto) => void; verMais?: () => void }) {
  const pr = R(p.preco) + (p.unidade === 'KG' ? '/kg' : '')
  const click = () => (verMais ? verMais() : onPick(p))
  if (p.categoria === 'Bebidas' && p.imagem_url)
    return (
      <div className="prod bev" role="button" onClick={click}>
        <span className="bimg" style={{ backgroundImage: `url(${p.imagem_url})` }} />
        <span className="tx">
          <b>{p.nome}</b><span className="sub2">{p.sub}</span><span className="pr">{pr}</span>
          {verMais && <span className="more">Ver bebidas ›</span>}
        </span>
        <button className="add og" onClick={(e) => { e.stopPropagation(); onPick(p) }}>+</button>
      </div>
    )
  return (
    <div className={'prod' + (p.imagem_url ? '' : ' noimg')} role="button" onClick={click}>
      <span className="ph" style={p.imagem_url ? { backgroundImage: `url(${p.imagem_url})` } : undefined}>
        {!p.imagem_url && (Ico as any)[p.categoria]}
      </span>
      <span className="tx">
        <b>{p.nome}{p.sub ? ' ' + p.sub : ''}</b>
        <span className="pr">{pr}</span>
        <i>{p.unidade === 'KG' ? <>{Ico.balanca} balança{p.plu != null ? ` · cód. ${p.plu}` : ''}</> : 'unidade'}</i>
      </span>
      <button className="add og" onClick={(e) => { e.stopPropagation(); onPick(p) }}>+</button>
    </div>
  )
}

export function ProdutoGrid({ produtos, onPick }: { produtos: Produto[]; onPick: (p: Produto) => void }) {
  const [cat, setCat] = useState('Todos')
  const [beb, setBeb] = useState(false)
  const ativos = useMemo(() => produtos.filter((p) => p.ativo), [produtos])
  const bebidas = ativos.filter((p) => p.categoria === 'Bebidas')
  // em "Todos": todos menos bebidas, e um card de bebida (com foto) que abre a lista
  const capa = bebidas.find((p) => /suco/i.test(p.nome) && p.imagem_url) || bebidas.find((p) => p.imagem_url) || bebidas[0]
  const lista = cat === 'Todos'
    ? [...ativos.filter((p) => p.categoria !== 'Bebidas')].sort((a, b) => +!!b.imagem_url - +!!a.imagem_url)
    : ativos.filter((p) => p.categoria === cat)
  if (cat === 'Todos' && capa) lista.splice(Math.min(4, lista.length), 0, capa)

  return (
    <>
      <div className="cats">
        {CATS.map((c) => (
          <button key={c} className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{(Ico as any)[c]}{c}</button>
        ))}
      </div>
      <div className="grid">
        {lista.map((p) => (
          <Card key={p.id} p={p} onPick={onPick} verMais={cat === 'Todos' && p === capa && bebidas.length > 1 ? () => setBeb(true) : undefined} />
        ))}
        {!lista.length && <p className="note">Nenhum produto nessa categoria.</p>}
      </div>
      <Modal open={beb} onClose={() => setBeb(false)} title="Bebidas" lead="Toque pra adicionar." wide>
        <div className="grid g2">{bebidas.map((p) => <Card key={p.id} p={p} onPick={(x) => onPick(x)} />)}</div>
      </Modal>
    </>
  )
}

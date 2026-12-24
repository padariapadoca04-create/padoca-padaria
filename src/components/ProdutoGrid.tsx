import { useMemo, useState } from 'react'
import type { Produto } from '../lib/supabase'
import { useApp } from '../store'
import { R } from '../lib/util'
import { Ico, ICONES, Modal } from './ui'
import { Editor, VAZIO } from '../pages/Produtos'

function Card({ p, onPick, verMais, icone, onEdit }: { p: Produto; onPick: (p: Produto) => void; verMais?: () => void; icone?: string; onEdit?: (p: Produto) => void }) {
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
        {onEdit && <button className="edt" title="Editar ou apagar" onClick={(e) => { e.stopPropagation(); onEdit(p) }}>✏️</button>}
      </div>
    )
  return (
    <div className={'prod' + (p.imagem_url ? '' : ' noimg')} role="button" onClick={click}>
      <span className="ph" style={p.imagem_url ? { backgroundImage: `url(${p.imagem_url})` } : undefined}>
        {!p.imagem_url && (ICONES[icone || '']?.svg || (Ico as any)[p.categoria] || ICONES.estrela.svg)}
      </span>
      <span className="tx">
        <b>{p.nome}{p.sub ? ' ' + p.sub : ''}</b>
        <span className="pr">{pr}</span>
        <i>{p.unidade === 'KG' ? <>{Ico.balanca} balança{p.plu != null ? ` · cód. ${p.plu}` : ''}</> : 'unidade'}</i>
      </span>
      <button className="add og" onClick={(e) => { e.stopPropagation(); onPick(p) }}>+</button>
      {onEdit && <button className="edt" title="Editar ou apagar" onClick={(e) => { e.stopPropagation(); onEdit(p) }}>✏️</button>}
    </div>
  )
}

export function ProdutoGrid({ produtos, onPick, semAbas }: { produtos: Produto[]; onPick: (p: Produto) => void; semAbas?: boolean }) {
  const { categorias } = useApp()
  const cats = categorias.filter((c) => c.ativo)
  const iconeDe = (nome: string) => categorias.find((c) => c.nome === nome)?.icone
  const [cat, setCat] = useState('Todos')
  const [beb, setBeb] = useState(false)
  const [novo, setNovo] = useState<string | null>(null)
  const [editar, setEditar] = useState<Produto | null>(null)
  const { recarregar, toast } = useApp()
  const ativos = useMemo(() => produtos.filter((p) => p.ativo), [produtos])
  const bebidas = ativos.filter((p) => p.categoria === 'Bebidas')
  // em "Todos": todos menos bebidas, e um card de bebida (com foto) que abre a lista
  const capa = bebidas.find((p) => /suco/i.test(p.nome) && p.imagem_url) || bebidas.find((p) => p.imagem_url) || bebidas[0]
  const lista = semAbas ? [...ativos] : cat === 'Todos'
    ? [...ativos.filter((p) => p.categoria !== 'Bebidas')].sort((a, b) => +!!b.imagem_url - +!!a.imagem_url)
    : ativos.filter((p) => p.categoria === cat)
  if (!semAbas && cat === 'Todos' && capa) lista.splice(Math.min(4, lista.length), 0, capa)

  return (
    <>
      {!semAbas && <div className="cats">
        <button className={cat === 'Todos' ? 'on' : ''} onClick={() => setCat('Todos')}>Todos</button>
        {cats.map((c) => (
          <button key={c.id} className={c.nome === cat ? 'on' : ''} onClick={() => setCat(c.nome)}>{ICONES[c.icone]?.svg}{c.nome}</button>
        ))}
      </div>}
      <div className="grid">
        {lista.map((p) => (
          <Card key={p.id} p={p} icone={iconeDe(p.categoria)} onPick={onPick} onEdit={setEditar} verMais={!semAbas && cat === 'Todos' && p === capa && bebidas.length > 1 ? () => setBeb(true) : undefined} />
        ))}
        {!semAbas && (
          <button className="prod novo" onClick={() => setNovo(cat === 'Todos' ? (cats[0]?.nome || 'Pães') : cat)}>
            <span className="nplus">+</span>
            <b>Criar produto</b>
            <small>{cat === 'Todos' ? 'Novo item no caixa' : `Em ${cat}`}</small>
          </button>
        )}
      </div>
      <Modal open={beb} onClose={() => setBeb(false)} title="Bebidas" lead="Toque pra adicionar." wide>
        <div className="grid g2">{bebidas.map((p) => <Card key={p.id} p={p} icone={iconeDe(p.categoria)} onPick={(x) => onPick(x)} onEdit={setEditar} />)}
          <button className="prod novo" onClick={() => setNovo('Bebidas')}>
            <span className="nplus">+</span><b>Criar bebida</b><small>Em Bebidas</small>
          </button></div>
      </Modal>
      {novo && <Editor p={{ ...VAZIO, categoria: novo }} onClose={() => setNovo(null)}
        onSaved={() => { setNovo(null); recarregar() }} />}
      {editar && <Editor p={{ ...editar }} onClose={() => setEditar(null)}
        onSaved={() => { setEditar(null); recarregar() }} />}
    </>
  )
}

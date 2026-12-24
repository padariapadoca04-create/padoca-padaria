import { useState } from 'react'
import { sb, erroMsg, type Categoria } from '../lib/supabase'
import { useApp } from '../store'
import { ICONES, Modal } from './ui'

/** Cadastro das categorias que aparecem como abas no caixa */
export function CategoriasBox() {
  const { categorias, produtos, recarregar, toast } = useApp()
  const [ed, setEd] = useState<Partial<Categoria> | null>(null)

  async function mover(c: Categoria, d: -1 | 1) {
    const lista = [...categorias]
    const i = lista.findIndex((x) => x.id === c.id), j = i + d
    if (j < 0 || j >= lista.length) return
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
    await Promise.all(lista.map((x, k) => sb.from('categorias').update({ ordem: k + 1 }).eq('id', x.id)))
    recarregar()
  }

  return (
    <div className="box">
      <h4>🗂️ Categorias</h4>
      <p className="note">São as abas do caixa. A ordem aqui é a ordem na tela.</p>
      <div className="catlist mt">
        {categorias.map((c, i) => {
          const n = produtos.filter((p) => p.categoria === c.nome).length
          return (
            <div key={c.id} className={'catrow' + (c.ativo ? '' : ' off')}>
              <span className="catic">{ICONES[c.icone]?.svg}</span>
              <button className="catnome" onClick={() => setEd({ ...c })}>
                <b>{c.nome}</b><small>{n ? `${n} produto${n > 1 ? 's' : ''}` : 'vazia'}{c.ativo ? '' : ' · escondida'}</small>
              </button>
              <button className="mini" disabled={i === 0} onClick={() => mover(c, -1)} aria-label="Subir">▲</button>
              <button className="mini" disabled={i === categorias.length - 1} onClick={() => mover(c, 1)} aria-label="Descer">▼</button>
            </div>
          )
        })}
      </div>
      <button className="btn gold sm mt" onClick={() => setEd({ nome: '', icone: 'estrela', ativo: true })}>+ Nova categoria</button>
      {ed && <Editor c={ed} onClose={() => setEd(null)} onSaved={() => { setEd(null); recarregar(); toast('Categoria salva') }} />}
    </div>
  )
}

function Editor({ c, onClose, onSaved }: { c: Partial<Categoria>; onClose: () => void; onSaved: () => void }) {
  const { categorias, produtos, toast } = useApp()
  const [nome, setNome] = useState(c.nome || '')
  const [icone, setIcone] = useState(c.icone || 'estrela')
  const [ativo, setAtivo] = useState(c.ativo ?? true)
  const qtd = c.id ? produtos.filter((p) => p.categoria === c.nome).length : 0

  async function salvar() {
    const n = nome.trim()
    if (!n) return toast('Coloque o nome', true)
    if (categorias.some((x) => x.nome.toLowerCase() === n.toLowerCase() && x.id !== c.id)) return toast('Já existe essa categoria', true)
    if (c.id) {
      const { error } = await sb.from('categorias').update({ nome: n, icone, ativo }).eq('id', c.id)
      if (error) return toast(erroMsg(error), true)
      // renomeou: leva os produtos junto
      if (n !== c.nome) await sb.from('produtos').update({ categoria: n }).eq('categoria', c.nome!)
    } else {
      const ordem = Math.max(0, ...categorias.map((x) => x.ordem)) + 1
      const { error } = await sb.from('categorias').insert({ nome: n, icone, ativo, ordem })
      if (error) return toast(erroMsg(error), true)
    }
    onSaved()
  }

  async function apagar() {
    if (qtd) return toast(`Tem ${qtd} produto(s) nessa categoria. Mude eles de categoria antes, ou só esconda a categoria.`, true)
    if (!confirm(`Apagar a categoria ${c.nome}?`)) return
    const { error } = await sb.from('categorias').delete().eq('id', c.id!)
    if (error) return toast(erroMsg(error), true)
    onSaved()
  }

  return (
    <Modal open onClose={onClose} title={c.id ? 'Editar categoria' : 'Nova categoria'}>
      <div className="fld"><label>Nome</label><input value={nome} onChange={(e) => setNome(e.target.value)} autoFocus placeholder="Ex.: Cafés" /></div>
      <div className="fld"><label>Ícone</label>
        <div className="icpick">
          {Object.entries(ICONES).map(([k, v]) => (
            <button key={k} type="button" className={k === icone ? 'on' : ''} onClick={() => setIcone(k)} title={v.nome}>{v.svg}</button>
          ))}
        </div>
      </div>
      <label className="chk"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} /> Mostrar no caixa</label>
      {c.id && c.nome !== nome.trim() && qtd > 0 && <p className="note">Os {qtd} produtos dessa categoria vão junto pro nome novo.</p>}
      <div className="fin mt">
        <button className="btn gold" onClick={salvar}>Salvar</button>
        {c.id && <button className="btn ghost" onClick={apagar}>Apagar categoria</button>}
      </div>
    </Modal>
  )
}

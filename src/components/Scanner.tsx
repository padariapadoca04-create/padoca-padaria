import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Ico, Modal } from './ui'

export type ScannerRef = { focus: () => void }

/** Campo que recebe o leitor USB (digita + Enter) e botão da câmera */
export type Sugestao = { id: string; titulo: string; sub: string; img?: string | null }
export const Scanner = forwardRef<ScannerRef, {
  onCode: (c: string) => void; placeholder?: string; autoFocus?: boolean
  onBusca?: (t: string) => void; sugestoes?: Sugestao[]; onEscolher?: (id: string) => void
}>(
  function Scanner({ onCode, placeholder, autoFocus = true, onBusca, sugestoes = [], onEscolher }, ref) {
    const [sel, setSel] = useState(0)
    const limpar = () => { if (inp.current) inp.current.value = ''; onBusca?.(''); setSel(0) }
    const inp = useRef<HTMLInputElement>(null)
    const [cam, setCam] = useState(false)
    const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 901px)').matches
    useImperativeHandle(ref, () => ({ focus: () => desktop && inp.current?.focus() }))

    // no PC, volta o foco pro campo quando clicar fora de outro campo
    useEffect(() => {
      if (!desktop || !autoFocus) return
      inp.current?.focus()
      const h = (e: MouseEvent) => {
        const t = e.target as HTMLElement
        if (t.closest('input,select,textarea,label,.modal,.ov')) return
        setTimeout(() => { if (!document.querySelector('.ov.on')) inp.current?.focus() }, 0)
      }
      document.addEventListener('click', h)
      return () => document.removeEventListener('click', h)
    }, [desktop, autoFocus])

    return (
      <div className="scan">
        <label className="inp">
          {Ico.vender}
          <input
            ref={inp}
            autoComplete="off"
            placeholder={placeholder || 'Bipe a etiqueta, a comanda ou digite o nome do produto'}
            onChange={(e) => { onBusca?.(e.target.value); setSel(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && sugestoes.length) { e.preventDefault(); setSel((s) => Math.min(s + 1, sugestoes.length - 1)) }
              if (e.key === 'ArrowUp' && sugestoes.length) { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
              if (e.key === 'Escape') limpar()
              if (e.key === 'Enter') {
                const v = (e.target as HTMLInputElement).value
                if (sugestoes.length && onEscolher) { const id = sugestoes[sel]?.id; limpar(); if (id) onEscolher(id); return }
                limpar()
                if (v.trim()) onCode(v.trim())
              }
            }}
          />
          <span className="sep" />
          <button type="button" className="camb og" onClick={() => setCam(true)} aria-label="Ler pela câmera">{Ico.camera}</button>
        </label>
        {sugestoes.length > 0 && (
          <div className="sugs">
            {sugestoes.map((s, i) => (
              <button key={s.id} type="button" className={i === sel ? 'on' : ''} onMouseEnter={() => setSel(i)}
                onClick={() => { limpar(); onEscolher?.(s.id); inp.current?.focus() }}>
                {s.img ? <img src={s.img} alt="" /> : <span className="pimg" />}
                <span><b>{s.titulo}</b><small>{s.sub}</small></span>
              </button>
            ))}
          </div>
        )}
        {cam && <Camera onClose={() => setCam(false)} onCode={(c) => { setCam(false); onCode(c) }} />}
      </div>
    )
  }
)

function Camera({ onClose, onCode }: { onClose: () => void; onCode: (c: string) => void }) {
  const v = useRef<HTMLVideoElement>(null)
  const [msg, setMsg] = useState('Abrindo câmera…')
  const cb = useRef(onCode); cb.current = onCode
  useEffect(() => {
    const onCode = (c: string) => cb.current(c)
    let parar: (() => void) | null = null
    let vivo = true
    ;(async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        const r = new BrowserMultiFormatReader()
        setMsg('Aponte para o código de barras')
        const ctl = await r.decodeFromConstraints({ video: { facingMode: 'environment' } }, v.current!, (res) => {
          if (res && vivo) { vivo = false; ctl.stop(); onCode(res.getText()) }
        })
        parar = () => ctl.stop()
        if (!vivo) ctl.stop()
      } catch (e: any) {
        setMsg('Não deu pra abrir a câmera. Permita o acesso à câmera no navegador e tente de novo.')
      }
    })()
    return () => { vivo = false; parar?.() }
  }, [])
  return (
    <Modal open onClose={onClose} title="Ler pela câmera" lead="Etiqueta da balança, comanda ou produto.">
      <div className="cam"><video ref={v} playsInline muted /><div className="aim" /><div className="ln" /></div>
      <p className="note">{msg}</p>
    </Modal>
  )
}

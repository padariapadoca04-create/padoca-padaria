import { useEffect, useRef, useState } from 'react'
import JsBarcode from 'jsbarcode'
import type { Produto } from '../lib/supabase'
import { R, nomeProduto } from '../lib/util'
import { Modal } from './ui'

/** Etiqueta com código de barras do produto: imprimir ou baixar imagem (pra Niimbot) */
export function EtiquetaModal({ p, onClose }: { p: Pick<Produto, 'nome' | 'sub' | 'preco' | 'unidade' | 'ean'>; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const [qtd, setQtd] = useState(1)
  const [comPreco, setComPreco] = useState(true)
  const [img, setImg] = useState('')
  const ean = p.ean || ''
  const formato = /^\d{13}$/.test(ean) ? 'EAN13' : /^\d{8}$/.test(ean) ? 'EAN8' : 'CODE128'

  useEffect(() => {
    // desenha a etiqueta inteira num canvas (500x300 ≈ 50x30 mm em boa resolução)
    const c = cv.current!, W = 600, H = 360
    c.width = W; c.height = H
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#000'; g.textAlign = 'center'
    g.font = 'bold 40px Inter, Arial'
    const nome = nomeProduto(p)
    g.fillText(nome.length > 26 ? nome.slice(0, 25) + '…' : nome, W / 2, 56)
    if (comPreco) { g.font = 'bold 46px Inter, Arial'; g.fillText(R(p.preco) + (p.unidade === 'KG' ? '/kg' : ''), W / 2, 112) }
    const bc = document.createElement('canvas')
    try {
      JsBarcode(bc, ean, { format: formato, width: 4, height: comPreco ? 150 : 200, fontSize: 30, margin: 0, displayValue: true })
      const esc = Math.min(1, (W - 40) / bc.width)
      const w = bc.width * esc, h = bc.height * esc
      g.drawImage(bc, (W - w) / 2, comPreco ? 138 : 90, w, h)
    } catch { g.font = '28px Arial'; g.fillText('Código inválido', W / 2, 220) }
    setImg(c.toDataURL('image/png'))
  }, [p, comPreco, ean, formato])

  function baixar() {
    const a = document.createElement('a')
    a.href = img; a.download = `etiqueta-${nomeProduto(p).replace(/[^\w]+/g, '-').toLowerCase()}.png`; a.click()
  }

  return (
    <Modal open onClose={onClose} title="Etiqueta do produto" lead="Imprima na impressora ou baixe a imagem pra imprimir na Niimbot.">
      <canvas ref={cv} className="etqprev" />
      <label className="chk"><input type="checkbox" checked={comPreco} onChange={(e) => setComPreco(e.target.checked)} /> Mostrar o preço na etiqueta</label>
      <div className="fld"><label>Quantas etiquetas (impressora)</label>
        <input type="number" min={1} max={100} value={qtd} onChange={(e) => setQtd(Math.max(1, Math.min(100, +e.target.value || 1)))} /></div>
      <div className="fin">
        <button className="btn gold" onClick={() => window.print()}>🖨️ Imprimir</button>
        <button className="btn ghost" onClick={baixar}>⬇️ Baixar imagem (Niimbot)</button>
      </div>
      <p className="note mt">Na Niimbot: no app, toque em <b>Imagem</b> e escolha a foto baixada.</p>
      <div className="etqprint" id="etqprint">
        {Array.from({ length: qtd }).map((_, i) => <img key={i} src={img} alt="" />)}
      </div>
    </Modal>
  )
}

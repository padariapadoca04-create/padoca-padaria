import { useEffect, useRef, type ReactNode } from 'react'

const S = ({ d, w = 1.8 }: { d: string; w?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />
)
export const Ico = {
  vender: <S d='<path d="M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M7 8v8M10 8v8M13 8v8M16 8v8"/>' />,
  comandas: <S d='<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h6M9 15h3"/>' />,
  vendas: <S d='<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-3 2-3-2-3 2-3-2-3 2zM8 8h8M8 12h8M8 16h5"/>' />,
  compras: <S d='<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 18v-6M9 15l3 3 3-3"/>' />,
  produtos: <S d='<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"/>' />,
  ajustes: <S d='<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>' />,
  camera: <S w={2} d='<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>' />,
  balanca: <S d='<path d="M12 3v18M7 21h10M5 7h14M12 5l-7 2M12 5l7 2"/><path d="M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>' />,
  sair: <S d='<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>' />,
  Pães: <S w={1.6} d='<path d="M4 15c-1.5-1.5-1-5 2-7s9-3.5 12-1.5 2.5 6 .5 8-6 3-9.5 2.5S5 16 4 15z"/><path d="M8 10l2 3M11.5 8.5l2 3M15 8l1.5 3"/>' />,
  Salgados: <S w={1.6} d='<path d="M3 15c1-5 4-8 9-8s8 3 9 8"/><path d="M3 15c2 2 5 3 9 3s7-1 9-3"/><path d="M7 9.5l2 6M12 7v9M17 9.5l-2 6"/>' />,
  Doces: <S w={1.6} d='<path d="M4 20h16v-6H4z"/><path d="M4 14l2-4h12l2 4"/><path d="M12 10V7"/><path d="M4 17c2 1 4-1 6 0s4 1 6 0 3-1 4 0"/>' />,
  Frios: <S w={1.6} d='<path d="M3 17l9-11 9 5v6z"/><path d="M3 17h18"/><circle cx="10" cy="14" r="1"/><circle cx="15" cy="12" r="1.2"/>' />,
  Bebidas: <S w={1.6} d='<path d="M10 2h4v4l2 3v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z"/><path d="M8 12h8v5H8z"/>' />,
  Mercearia: <S w={1.6} d='<path d="M6 7h12l-1 13H7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>' />,
}

export const ICONES: Record<string, { nome: string; svg: JSX.Element }> = {
  pao: { nome: 'Pão', svg: Ico['Pães'] },
  salgado: { nome: 'Salgado', svg: Ico.Salgados },
  doce: { nome: 'Bolo / doce', svg: Ico.Doces },
  frio: { nome: 'Frios', svg: Ico.Frios },
  bebida: { nome: 'Bebida', svg: Ico.Bebidas },
  mercearia: { nome: 'Sacola', svg: Ico.Mercearia },
  cafe: { nome: 'Café', svg: <S w={1.6} d='<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>' /> },
  pizza: { nome: 'Pizza', svg: <S w={1.6} d='<path d="M12 21L3 6a14 14 0 0 1 18 0z"/><circle cx="10" cy="10" r="1.2"/><circle cx="14" cy="13" r="1.2"/><circle cx="12" cy="16" r=".8"/>' /> },
  lanche: { nome: 'Lanche', svg: <S w={1.6} d='<path d="M4 11a8 5 0 0 1 16 0z"/><path d="M3 14h18M5 17h14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/>' /> },
  sorvete: { nome: 'Sorvete', svg: <S w={1.6} d='<path d="M8 11l4 11 4-11"/><path d="M7 11a5 5 0 0 1 10 0z"/>' /> },
  ovo: { nome: 'Ovos / matinal', svg: <S w={1.6} d='<path d="M12 3c-4 0-7 6-7 10a7 7 0 0 0 14 0c0-4-3-10-7-10z"/>' /> },
  estrela: { nome: 'Destaque', svg: <S w={1.6} d='<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>' /> },
}

export function Modal({ open, onClose, title, lead, wide, children }: {
  open: boolean; onClose: () => void; title?: string; lead?: string; wide?: boolean; children: ReactNode
}) {
  const meu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const todas = document.querySelectorAll('.ov.on')
      if (todas[todas.length - 1] === meu.current) onClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="ov on" ref={meu} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')}>
        <button className="x" onClick={onClose} aria-label="Fechar">✕</button>
        {title && <h3>{title}</h3>}
        {lead && <p className="lead">{lead}</p>}
        {children}
      </div>
    </div>
  )
}

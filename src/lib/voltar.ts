/* Gesto de voltar: arrastar da esquerda pra direita (e botão voltar do celular).
   Ordem: fecha a janela aberta → fecha o carrinho → volta pra tela anterior. */
export function instalarVoltar(voltarTela: () => boolean) {
  const fecharTopo = () => {
    // janelas (Modal) e carrinho escutam Escape
    if (document.querySelector('.ov.on') || document.querySelector('.cart.open')) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      return true
    }
    return false
  }
  const voltar = () => fecharTopo() || voltarTela()

  let x0 = 0, y0 = 0, t0 = 0, ativo = false
  const ini = (e: TouchEvent) => {
    const t = e.touches[0]
    const alvo = e.target as HTMLElement
    // não briga com listas que rolam pro lado (abas de categoria) nem com campos
    if (alvo.closest('.cats, input, textarea, select')) { ativo = false; return }
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); ativo = true
  }
  const fim = (e: TouchEvent) => {
    if (!ativo) return
    ativo = false
    const t = e.changedTouches[0]
    const dx = t.clientX - x0, dy = Math.abs(t.clientY - y0)
    const daBorda = x0 < 40
    if (dx > (daBorda ? 60 : 110) && dy < dx * 0.5 && Date.now() - t0 < 700) voltar()
  }
  document.addEventListener('touchstart', ini, { passive: true })
  document.addEventListener('touchend', fim, { passive: true })

  // botão/gesto voltar do próprio celular ou navegador
  history.pushState({ padoca: 1 }, '')
  const pop = () => { voltar(); history.pushState({ padoca: 1 }, '') }
  window.addEventListener('popstate', pop)

  return () => {
    document.removeEventListener('touchstart', ini)
    document.removeEventListener('touchend', fim)
    window.removeEventListener('popstate', pop)
  }
}

/** Luce «Liquid Glass» alla pressione: segna dove il dito tocca il pulsante (--px/--py), così il riflesso parte da lì (vedi index.css). */
const CONTROLS = '.glass-btn, .chip'

export function startGlassTouch() {
  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element | null)?.closest?.(CONTROLS) as HTMLElement | null
    if (!el) return
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) return
    el.style.setProperty('--px', `${((e.clientX - r.left) / r.width) * 100}%`)
    el.style.setProperty('--py', `${((e.clientY - r.top) / r.height) * 100}%`)
  }, { passive: true, capture: true })
}

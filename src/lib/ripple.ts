/** Onda di Material 3 alla pressione: parte dal punto toccato e si allarga sul controllo. Disegnata sul suo ::after (vedi index.css). */
const CONTROLS = 'button:not(.no-state), a.btn, [data-state-layer]'
const PRESSED = 0.1

export function startRipple() {
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = (e.target as Element | null)?.closest?.(CONTROLS) as HTMLElement | null
    if (!el || (el as HTMLButtonElement).disabled) return
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) return
    el.style.setProperty('--ripple-x', `${e.clientX - r.left}px`)
    el.style.setProperty('--ripple-y', `${e.clientY - r.top}px`)
    el.style.setProperty('--ripple-size', `${Math.hypot(r.width, r.height) * 2.2}px`)
    try {
      el.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.05)', opacity: PRESSED },
          { transform: 'translate(-50%, -50%) scale(1)', opacity: PRESSED, offset: 0.6 },
          { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
        ],
        { duration: 550, easing: 'cubic-bezier(0.2, 0, 0, 1)', pseudoElement: '::after' },
      )
    } catch { /* browser senza animazioni sugli pseudo-elementi: resta il velo di :active */ }
  }, { passive: true, capture: true })
}

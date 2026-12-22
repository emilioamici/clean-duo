import { useEffect } from 'react'

/**
 * Semaforo per l'aggiornamento automatico: finché qualcosa è «occupato» (es. un timer di allenamento aperto)
 * l'app non si ricarica da sola, per non far perdere ciò che l'utente sta facendo.
 */
let busyCount = 0

/** Segna l'app come occupata finché `active` è vero. */
export function useUpdateBusy(active: boolean) {
  useEffect(() => {
    if (!active) return
    busyCount++
    return () => { busyCount-- }
  }, [active])
}

/** Vero se un campo di testo ha il focus e contiene qualcosa (bozza che andrebbe persa). */
function hasDraft(): boolean {
  const el = document.activeElement as HTMLInputElement | HTMLTextAreaElement | HTMLElement | null
  if (!el) return false
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value.trim() !== ''
  return el.isContentEditable && (el.textContent ?? '').trim() !== ''
}

/** L'app può ricaricarsi adesso senza far perdere nulla? */
export function canReloadNow(): boolean {
  return busyCount === 0 && !hasDraft()
}

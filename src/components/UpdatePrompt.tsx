import { RefreshCw } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '../i18n'
import { canReloadNow, useUpdateBusy } from '../lib/updateGuard'
import { useUi } from '../store/UiContext'

const HOUR = 60 * 60 * 1000
/** Entro questi ms dall'apertura, se non hai ancora toccato nulla, l'aggiornamento si applica subito. */
const STARTUP_WINDOW = 10_000

/**
 * Aggiornamento: cerca una nuova versione all'apertura, ogni ora e quando l'app torna in primo piano. Si applica da solo nei
 * momenti sicuri (appena aperta l'app, prima che tocchi qualcosa, o quando l'app va in background), mai con un foglio aperto o
 * una bozza di testo (vedi updateGuard). Negli altri casi compare l'avviso «Nuova versione disponibile» con «Aggiorna». Sta fuori dalla schermata principale: funziona anche prima dell'accesso.
 */
export function UpdatePrompt() {
  const { taskSheet, roomSheet, memberSheet, automationSheet, switcherOpen, roomPicker } = useUi()
  const calm = !(taskSheet || roomSheet || memberSheet || automationSheet || switcherOpen || roomPicker)
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) { registration.current = reg },
  })
  useUpdateBusy(!calm)
  const pending = useRef(false)
  const touched = useRef(false)
  const openedAt = useRef(Date.now())
  pending.current = needRefresh
  const apply = useRef(updateServiceWorker)
  apply.current = updateServiceWorker
  // nuova versione rilevata all'avvio, prima che tocchi qualcosa: aggiorna subito
  useEffect(() => {
    if (needRefresh && !touched.current && Date.now() - openedAt.current < STARTUP_WINDOW && canReloadNow()) void apply.current(true)
  }, [needRefresh])
  useEffect(() => {
    const markTouched = () => { touched.current = true }
    window.addEventListener('pointerdown', markTouched, { once: true, passive: true })
    window.addEventListener('keydown', markTouched, { once: true })
    return () => { window.removeEventListener('pointerdown', markTouched); window.removeEventListener('keydown', markTouched) }
  }, [])
  useEffect(() => {
    const check = () => { void registration.current?.update().catch(() => undefined) }
    const timer = window.setInterval(check, HOUR)
    const onVisible = () => {
      if (document.visibilityState === 'hidden') { if (pending.current && canReloadNow()) void apply.current(true) }
      else check()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [])
  if (!needRefresh || !calm) return null
  return (
    <div className="glass-strong fixed inset-x-4 top-3 z-[60] flex items-center gap-3 p-3" style={{ marginTop: 'env(safe-area-inset-top)' }} role="status" aria-live="polite">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand"><RefreshCw size={18} /></span>
      <p className="min-w-0 flex-1 text-sm font-semibold leading-tight">{t('Nuova versione disponibile')}</p>
      <button type="button" className="glass-btn !px-3 !py-1.5 !text-xs" onClick={() => setNeedRefresh(false)}>{t('Più tardi')}</button>
      <button type="button" className="glass-btn btn-primary !px-3 !py-1.5 !text-xs" onClick={() => void updateServiceWorker(true)}>{t('Aggiorna')}</button>
    </div>
  )
}

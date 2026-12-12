import { RefreshCw } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '../i18n'
import { useUi } from '../store/UiContext'

const HOUR = 60 * 60 * 1000

/**
 * Avviso «Nuova versione disponibile»: l'app non si aggiorna da sola (magari mentre stai scrivendo o a metà di un completamento):
 * lo fa quando tocchi «Aggiorna». Cerca aggiornamenti ogni ora e ogni volta che l'app torna in primo piano.
 * Compare solo se non c'è un foglio aperto. Sta fuori dalla schermata principale: funziona anche prima dell'accesso.
 */
export function UpdatePrompt() {
  const { taskSheet, roomSheet, memberSheet, automationSheet, switcherOpen, roomPicker } = useUi()
  const calm = !(taskSheet || roomSheet || memberSheet || automationSheet || switcherOpen || roomPicker)
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) { registration.current = reg },
  })
  useEffect(() => {
    const check = () => { void registration.current?.update().catch(() => undefined) }
    const timer = window.setInterval(check, HOUR)
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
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

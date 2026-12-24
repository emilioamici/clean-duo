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
    <div className="fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-[560px] flex-wrap items-center justify-end gap-x-2 rounded-xs bg-inverse-surface py-1 pl-4 pr-2 text-inverse-on-surface shadow-3 md:bottom-6" role="status" aria-live="polite">
      <p className="min-w-0 flex-1 whitespace-nowrap py-2.5 text-body-medium">{t('Nuova versione disponibile')}</p>
      <span className="flex">
        <button type="button" className="btn btn-text !text-inverse-on-surface" onClick={() => setNeedRefresh(false)}>{t('Più tardi')}</button>
        <button type="button" className="btn btn-text !text-inverse-primary" onClick={() => void updateServiceWorker(true)}>{t('Aggiorna')}</button>
      </span>
    </div>
  )
}

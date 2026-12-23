import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useId, useState } from 'react'
import { t } from '../i18n'
import { ACCELERATE, SPATIAL } from '../lib/motion'
import { useUpdateBusy } from '../lib/updateGuard'
import { useModal } from './ui'

interface Ask { title: string; text?: string; confirm: string; dismiss?: string; danger?: boolean }
type Pending = Ask & { done: (ok: boolean) => void }

let show: ((p: Pending) => void) | null = null

/** Chiede conferma con un dialog dell'app (al posto di `window.confirm`): vero solo se si tocca il pulsante di conferma. */
export const askConfirm = (ask: Ask): Promise<boolean> => new Promise((resolve) => { if (show) show({ ...ask, done: resolve }); else resolve(false) })

/** Dialog di conferma, uno per tutta l'app. */
export function ConfirmHost() {
  const [ask, setAsk] = useState<Pending | null>(null)
  useEffect(() => { show = (p) => setAsk((cur) => { cur?.done(false); return p }); return () => { show = null } }, [])
  const answer = (ok: boolean) => { ask?.done(ok); setAsk(null) }
  const panel = useModal(!!ask, () => answer(false))
  const id = useId()
  useUpdateBusy(!!ask)
  return (
    <AnimatePresence>
      {ask && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-6">
          <motion.div className="absolute inset-0 bg-scrim/[.32]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => answer(false)} />
          <motion.div ref={panel} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby={id} aria-describedby={ask.text ? `${id}-text` : undefined}
            className="relative w-full min-w-[280px] max-w-[400px] rounded-xl bg-surface-container-high p-6 shadow-3 outline-none"
            initial={{ opacity: 0, scale: 0.9, y: -16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15, ease: ACCELERATE } }} transition={SPATIAL}>
            <h2 id={id} className="text-headline-small">{ask.title}</h2>
            {ask.text && <p id={`${id}-text`} className="mt-4 text-body-medium text-on-surface-variant">{ask.text}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" className="btn btn-text" onClick={() => answer(false)}>{ask.dismiss ?? t('Annulla')}</button>
              <button type="button" className={`btn btn-text ${ask.danger ? 'btn-danger' : ''}`} onClick={() => answer(true)}>{ask.confirm}</button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

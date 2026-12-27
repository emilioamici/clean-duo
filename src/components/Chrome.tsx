import { AnimatePresence, motion } from 'framer-motion'
import { AlarmClock, Bell, BellRing, Check, CheckCheck, CircleAlert, ClipboardPlus, Cloud, CloudOff, LayoutGrid, ListChecks, Plus, RefreshCw, Settings, SquareCheckBig, Star, Trophy, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { TabId } from '../types'
import { urgencyOf } from '../lib/clean'
import { timeAgo } from '../lib/stats'
import { isRunning } from '../lib/timers'
import { personalLateCount } from '../lib/personal'
import { useNow } from '../lib/useNow'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import type { Notif } from '../lib/notifications'
import { t } from '../i18n'
import { ACCELERATE, SPATIAL, SPATIAL_FAST } from '../lib/motion'
import { openSettingsAt } from '../lib/settingsSections'
import { EmptyState, Sheet } from './ui'

/**
 * Pulsante flottante «+»: tocca e scegli cosa aggiungere (FAB menu di M3: una nuova azione di casa o un task personale).
 * Si disegna nello strato fisso della schermata (le pagine hanno animazioni che altrimenti lo farebbero scorrere).
 * Nascosto su tablet/desktop, dove le due azioni sono nella barra laterale. `onClick` apre «Nuova azione».
 */
export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [open, setOpen] = useState(false)
  const { openPersonalSheet } = useUi()
  useEffect(() => setHost(document.getElementById('shell-overlay')), [])
  if (!host) return null
  const choose = (fn: () => void) => () => { setOpen(false); fn() }
  const items = [
    { id: 'personal', label: t('Reminder'), icon: <SquareCheckBig size={24} />, run: choose(() => openPersonalSheet(true)) },
    { id: 'task', label: label, icon: <ClipboardPlus size={24} />, run: choose(onClick) },
  ]
  return createPortal(
    <>
      <AnimatePresence>
        {open && <motion.div key="dim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-auto absolute inset-0 bg-scrim/[.32] md:hidden" onClick={() => setOpen(false)} />}
      </AnimatePresence>
      <div className="fab-stack pointer-events-none absolute right-4 flex flex-col items-end gap-2 md:hidden" style={{ bottom: 'calc(6rem + env(safe-area-inset-bottom))' }}>
        <AnimatePresence>
          {open && items.map((it, i) => (
            <motion.button key={it.id} type="button" style={{ transformOrigin: 'bottom right' }} initial={{ opacity: 0, scale: 0.6, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.7, y: 12, transition: { duration: 0.15, ease: ACCELERATE } }} transition={{ ...SPATIAL_FAST, delay: (items.length - 1 - i) * 0.04 }}
              onClick={it.run} className="pointer-events-auto flex h-14 items-center gap-3 rounded-full bg-primary-container px-6 text-title-medium text-on-primary-container shadow-2">
              {it.icon}{it.label}
            </motion.button>
          ))}
        </AnimatePresence>
        <motion.button
          initial={false} animate={{ borderRadius: open ? 28 : 16 }} transition={SPATIAL_FAST} onClick={() => setOpen((o) => !o)} aria-label={open ? t('Chiudi') : t('Aggiungi')} aria-expanded={open}
          className={`fab pointer-events-auto mt-2 w-14 transition-colors ${open ? '!bg-primary !text-on-primary' : ''}`}
        >
          <motion.span initial={false} animate={{ rotate: open ? 45 : 0 }} transition={SPATIAL_FAST} className="flex"><Plus size={24} /></motion.span>
        </motion.button>
      </div>
    </>,
    host,
  )
}

/** Task personali in ritardo di chi usa l'app (badge della scheda); si aggiorna ogni minuto, perché l'ora di un task può passare. */
function usePersonalLate(): number {
  const { db, me } = useApp()
  const now = useNow(60_000)
  return useMemo(() => personalLateCount(db.personalTasks, me?.id, now), [db.personalTasks, me?.id, now])
}

/** Le destinazioni dell'app con il numero da mostrare sul badge, comuni alle tre forme della navigazione. */
function useDestinations(): { id: TabId; label: string; icon: typeof ListChecks; count: number }[] {
  const { db } = useApp()
  const todo = useMemo(() => db.tasks.filter((x) => ['overdue', 'today'].includes(urgencyOf(x)) && !isRunning(x)).length, [db.tasks])
  const late = usePersonalLate()
  return [
    { id: 'today', label: t('Oggi'), icon: ListChecks, count: todo },
    { id: 'rooms', label: t('Stanze'), icon: LayoutGrid, count: 0 },
    { id: 'personal', label: t('Reminders'), icon: SquareCheckBig, count: late },
    { id: 'ranking', label: t('Sfida'), icon: Trophy, count: 0 },
  ]
}

/** Voce verticale (icona nella pillola, etichetta sotto) di navigation bar e navigation rail. */
function Destination({ label, icon: Icon, count, active, group, onClick, className = '' }: { label: string; icon: typeof ListChecks; count: number; active: boolean; group: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-current={active ? 'page' : undefined} className={`no-state group relative flex flex-col items-center justify-center gap-1 rounded-lg ${className}`}>
      <span className="relative flex h-8 w-16 items-center justify-center rounded-full">
        {active && <motion.span layoutId={group} className="absolute inset-0 rounded-full bg-secondary-container" transition={SPATIAL_FAST} />}
        <span className={`absolute inset-0 rounded-full opacity-0 transition-opacity group-hover:opacity-[.08] group-focus-visible:opacity-10 group-active:opacity-10 ${active ? 'bg-on-secondary-container' : 'bg-on-surface'}`} />
        <Icon size={24} strokeWidth={active ? 2.5 : 2} className={`relative ${active ? 'text-on-secondary-container' : 'text-on-surface-variant'}`} />
        {count > 0 && <span className="badge absolute left-9 top-0">{count}</span>}
      </span>
      <span className={`text-label-medium ${active ? 'font-bold text-on-surface' : 'text-on-surface-variant'}`}>{label}</span>
    </button>
  )
}

/** Navigation bar: finestre compatte (telefono, sotto i 600px). */
export function BottomNav() {
  const { tab, setTab } = useUi()
  const items = useDestinations()
  return (
    <nav className="nav-bar absolute inset-x-0 bottom-0 z-40 bg-surface-container pb-safe md:hidden">
      <div className="flex h-20 items-stretch px-2">
        {items.map((d) => <Destination key={d.id} {...d} active={tab === d.id} group="nav-bar" onClick={() => setTab(d.id)} className="min-w-12 flex-1" />)}
      </div>
    </nav>
  )
}

/** Rail e drawer hanno anche le Impostazioni; sul telefono si aprono dall'ingranaggio in alto a destra in «Oggi». */
const settingsItem = () => ({ id: 'settings' as TabId, label: t('Impostazioni'), icon: Settings as typeof ListChecks, count: 0 })

/** Navigation rail: finestre medie (tablet in verticale, 600–839px). */
export function NavRail() {
  const { tab, setTab, openTaskSheet, openPersonalSheet } = useUi()
  const items = [...useDestinations(), settingsItem()]
  return (
    <aside className="hidden h-full w-24 shrink-0 select-none flex-col items-center gap-1 overflow-y-auto bg-surface-container pb-4 pt-11 md:flex lg:hidden">
      <button type="button" onClick={() => openTaskSheet({})} className="fab mb-2 w-14 shrink-0" aria-label={t('Nuova azione')} title={t('Nuova azione')}><Plus size={24} /></button>
      <button type="button" onClick={() => openPersonalSheet(true)} className="icon-btn mb-6" aria-label={t('Nuovo reminder')} title={t('Nuovo reminder')}><SquareCheckBig size={22} /></button>
      <nav className="flex w-full flex-col gap-1">
        {items.map((d) => <Destination key={d.id} {...d} active={tab === d.id} group="nav-rail" onClick={() => setTab(d.id)} className="h-16 w-full" />)}
      </nav>
    </aside>
  )
}

/** Navigation drawer: finestre espanse (da 840px), sempre aperto. */
export function NavDrawer() {
  const { tab, setTab, openTaskSheet, openPersonalSheet } = useUi()
  const items = [...useDestinations(), settingsItem()]
  return (
    <aside className="hidden h-full w-[17.5rem] shrink-0 select-none flex-col gap-0.5 overflow-y-auto bg-surface-container p-3 lg:flex">
      <p className="px-4 py-[1.125rem] text-title-large">Clean <span className="text-primary">Duo</span></p>
      <button type="button" onClick={() => openTaskSheet({})} className="fab mb-4 ml-1 shrink-0 self-start pl-4 pr-5 !text-title-medium"><Plus size={24} />{t('Nuova azione')}</button>
      <nav className="flex flex-col gap-0.5">
        {items.map(({ id, label, icon: Icon, count }) => {
          const active = tab === id
          return (
            <button key={id} type="button" onClick={() => setTab(id)} aria-label={label} aria-current={active ? 'page' : undefined} data-inset-focus
              className={`flex h-14 items-center gap-3 rounded-full pl-4 pr-6 text-label-large transition-colors ${active ? 'font-bold text-on-secondary-container' : 'text-on-surface-variant'}`}>
              {active && <motion.span layoutId="nav-drawer" className="absolute inset-0 rounded-full bg-secondary-container" transition={SPATIAL} />}
              <Icon size={24} className="relative" />
              <span className="relative flex-1 text-left">{label}</span>
              {count > 0 && <span className="relative">{count}</span>}
            </button>
          )
        })}
      </nav>
      <hr className="mx-4 my-2 border-outline-variant" />
      <button type="button" onClick={() => openPersonalSheet(true)} data-inset-focus className="flex h-14 shrink-0 items-center gap-3 rounded-full pl-4 pr-6 text-label-large text-on-surface-variant"><SquareCheckBig size={24} />{t('Nuovo reminder')}</button>
    </aside>
  )
}

/**
 * Stato della sincronizzazione, come in Money Duo: solo l'icona. Sincronizzato = nuvola con la spunta verde; in corso = frecce che girano;
 * offline, errore o accesso scaduto = cerchio rosso con «!»; modifiche da inviare = puntino. Demo = nuvola barrata.
 * Al tocco sincronizza (le frecce girano almeno 600 ms) o, se l'accesso è scaduto, si riconnette; offline, in errore e nella demo apre i dettagli in Impostazioni.
 */
export function SyncButton() {
  const { status, syncNow, reconnect, mode, lastSyncAt, dirty } = useApp()
  const { setTab } = useUi()
  const [busy, setBusy] = useState(false)
  const spinning = busy || status === 'syncing'
  const text = {
    demo: t('Demo locale'), idle: lastSyncAt ? t('Sync {when}', { when: timeAgo(lastSyncAt) }) : t('Sincronizzato'), syncing: t('Sync…'),
    offline: t('Offline'), auth: t('Riconnetti'), error: t('Errore'),
  }[status]
  const tap = async () => {
    if (status === 'auth') { void reconnect(); return }
    if (mode === 'demo' || status === 'offline' || status === 'error') { openSettingsAt('drive'); setTab('settings'); return }
    if (spinning) return
    setBusy(true)
    await Promise.all([Promise.resolve(syncNow()).catch(() => undefined), new Promise((r) => setTimeout(r, 600))])
    setBusy(false)
  }
  return (
    <button type="button" onClick={() => void tap()} className="icon-btn" aria-label={`${t('Sincronizza')}: ${text}`} title={text} data-status={status}>
      {spinning ? <RefreshCw size={20} className="animate-spin text-warning" />
        : mode === 'demo' ? <CloudOff size={20} />
        : status === 'idle' ? <span className="relative inline-flex"><Cloud size={20} /><Check size={11} strokeWidth={3.5} className="absolute -bottom-0.5 -right-1 text-success" /></span>
        : <CircleAlert size={20} className="text-error" />}
      {dirty && mode === 'drive' && !spinning && <span aria-hidden className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-warning" />}
    </button>
  )
}

/** Ingranaggio in alto a destra, ultimo della fila (solo telefono: su tablet e computer le Impostazioni sono nella barra laterale). */
export function SettingsButton() {
  const { setTab } = useUi()
  return <button type="button" className="icon-btn md:!hidden" onClick={() => setTab('settings')} aria-label={t('Impostazioni')} title={t('Impostazioni')}><Settings size={20} /></button>
}

export function NotificationBell() {
  const { unread, setCenterOpen } = useApp()
  return (
    // il badge sta fuori dal bottone, che ha overflow hidden (per l'onda del tocco) e lo taglierebbe
    <span className="relative inline-flex">
      <button type="button" className="icon-btn" aria-label={unread ? t('Notifiche ({n} non lette)', { n: unread }) : t('Notifiche')} onClick={() => setCenterOpen(true)}>
        <Bell size={20} />
      </button>
      {unread > 0 && <span aria-hidden className="badge pointer-events-none absolute right-0 top-0.5">{unread > 9 ? '9+' : unread}</span>}
    </span>
  )
}

/** Azioni in alto a destra su ogni schermata principale (come in Meal Duo e Money Duo). */
export function HeaderActions() {
  const { tab } = useUi()
  return (
    <>
      <SyncButton />
      <NotificationBell />
      {tab !== 'settings' && <SettingsButton />}
    </>
  )
}

const NOTIF_ICON = { done: CheckCheck, task: ClipboardPlus, member: UserPlus, reminder: BellRing, todo: BellRing, personal: AlarmClock } as const

function NotifIcon({ n }: { n: Notif }) {
  const I = NOTIF_ICON[n.kind]
  return <span className="icon-tile"><I size={20} /></span>
}

/** Elenco delle notifiche; toccandone una si apre l'azione. */
export function NotificationCenter() {
  const { notifications, centerOpen, setCenterOpen, markRead, markAllRead, clearNotifications, unread, db } = useApp()
  const { openTaskSheet, setTab } = useUi()
  const open = (n: Notif) => {
    markRead(n.id)
    if (n.kind === 'personal') { setCenterOpen(false); setTab('personal'); return }
    if (n.taskId && db.tasks.some((x) => x.id === n.taskId)) { setCenterOpen(false); openTaskSheet({ id: n.taskId }) }
  }
  return (
    <Sheet open={centerOpen} onClose={() => setCenterOpen(false)} title={t('Notifiche')}>
      {notifications.length === 0 ? (
        <EmptyState
          className=""
          mascot="spray"
          title={t('Nessuna notifica')}
          text={t('Ti avviso quando un altro membro completa o crea un’azione, quando entra qualcuno in casa e, se vuoi, con un promemoria delle azioni da fare.')}
        />
      ) : (
        <>
          <ul className="-mx-2">
            {notifications.map((n) => (
              <li key={n.id}>
                <button type="button" data-inset-focus className="flex w-full items-start gap-4 rounded-md px-2 py-3 text-left" onClick={() => open(n)}>
                  <NotifIcon n={n} />
                  <span className="min-w-0 flex-1">
                    <span className={`${n.read ? 'text-body-large' : 'text-title-medium'} block`}>{n.title}</span>
                    <span className="block text-body-small text-on-surface-variant">{n.body}</span>
                    <span className="mt-0.5 block text-body-small text-on-surface-variant">{timeAgo(n.at)}</span>
                  </span>
                  {!n.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label={t('Non letta')} />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn btn-tonal flex-1" disabled={unread === 0} onClick={markAllRead}>{t('Segna tutte come lette')}</button>
            <button type="button" className="btn btn-text" onClick={clearNotifications}>{t('Svuota')}</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/** Snackbar in basso: messaggi brevi e, mentre l'app è aperta, le notifiche in arrivo (toccandole si apre il centro notifiche). */
export function Snackbars({ aboveNav = true }: { aboveNav?: boolean }) {
  const { toast, toastNotif, dismissToastNotif, setCenterOpen } = useApp()
  const motionProps = { layout: true, initial: { opacity: 0, y: 24, scale: 0.95 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, transition: { duration: 0.15, ease: ACCELERATE } }, transition: SPATIAL_FAST }
  const bar = 'pointer-events-auto flex min-h-12 w-full max-w-[560px] items-center gap-3 rounded-xs bg-inverse-surface px-4 text-body-medium text-inverse-on-surface shadow-3'
  return (
    // sul telefono sta sopra la navigation bar e il FAB
    <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-4 z-[70] flex flex-col items-center gap-2 md:bottom-6 ${aboveNav ? 'bottom-[calc(10.5rem+env(safe-area-inset-bottom))]' : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'}`}>
      <AnimatePresence>
        {toastNotif && (
          <motion.div key="notif" {...motionProps} className={bar}>
            <button type="button" className="-ml-2 flex min-w-0 flex-1 flex-col rounded-xs px-2 py-2 text-left" onClick={() => { dismissToastNotif(); setCenterOpen(true) }}>
              <span className="block text-title-small">{toastNotif.title}</span><span className="block w-full truncate text-body-small">{toastNotif.body}</span>
            </button>
            <button type="button" className="icon-btn -mr-2 !text-inverse-on-surface" aria-label={t('Chiudi')} onClick={dismissToastNotif}><X size={20} /></button>
          </motion.div>
        )}
        {toast && <motion.div key="toast" {...motionProps} className={`${bar} py-3`}>{toast}</motion.div>}
      </AnimatePresence>
    </div>
  )
}

export function Celebration() {
  const { celebration } = useUi()
  const particles = useMemo(() => {
    if (!celebration) return []
    const n = 8 + celebration.stars * 4
    return Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.5
      const d = 50 + Math.random() * 90
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 30, r: Math.random() * 360, s: 0.6 + Math.random() * 0.9, c: `var(--md-sys-color-${['primary', 'tertiary', 'error', 'secondary', 'success'][i % 5]})` }
    })
  }, [celebration])

  return (
    <AnimatePresence>
      {celebration && (
        <motion.div key={celebration.key} className="pointer-events-none fixed inset-0 z-[80]" initial={{ opacity: 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {particles.map((p, i) => (
            <motion.span
              key={i}
              className="absolute"
              style={{ left: celebration.x, top: celebration.y, color: p.c }}
              initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
              animate={{ x: p.dx, y: p.dy + 40, scale: p.s, rotate: p.r, opacity: 0 }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            >
              <Star size={18} className="fill-current" />
            </motion.span>
          ))}
          <motion.div
            className="absolute -translate-x-1/2 rounded-full bg-primary px-4 py-1 text-title-medium text-on-primary shadow-3"
            style={{ left: celebration.x, top: celebration.y }}
            initial={{ y: 0, scale: 0.4, opacity: 0 }} animate={{ y: -70, scale: 1, opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
          >
            +{celebration.stars} ⭐
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

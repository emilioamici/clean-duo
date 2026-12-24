import { AnimatePresence, motion } from 'framer-motion'
import { AlarmClock, Bell, BellRing, CheckCheck, ClipboardPlus, Cloud, CloudCheck, CloudOff, LayoutGrid, ListChecks, Plus, RefreshCw, SquareCheckBig, Star, TriangleAlert, Trophy, UserPlus, X } from 'lucide-react'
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
import { MascotImg } from './Mascots'
import { ACCELERATE, SPATIAL, SPATIAL_FAST } from '../lib/motion'
import { Avatar, Sheet, Spinner } from './ui'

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

/** Navigation rail: finestre medie (tablet in verticale, 600–839px). */
export function NavRail() {
  const { tab, setTab, openTaskSheet, openPersonalSheet } = useUi()
  const items = useDestinations()
  return (
    <aside className="hidden h-full w-24 shrink-0 select-none flex-col items-center justify-between gap-6 overflow-y-auto bg-surface-container py-6 md:flex lg:hidden">
      <div className="flex flex-col items-center gap-3">
        <MascotImg kind="pair" className="h-10 w-auto" />
        <button type="button" onClick={() => openTaskSheet({})} className="fab mt-2 w-14 !shadow-none" aria-label={t('Nuova azione')} title={t('Nuova azione')}><Plus size={24} /></button>
        <button type="button" onClick={() => openPersonalSheet(true)} className="icon-btn icon-btn-tonal" aria-label={t('Nuovo reminder')} title={t('Nuovo reminder')}><SquareCheckBig size={20} /></button>
        <nav className="mt-4 flex flex-col gap-3">
          {items.map((d) => <Destination key={d.id} {...d} active={tab === d.id} group="nav-rail" onClick={() => setTab(d.id)} className="h-14 w-20" />)}
        </nav>
      </div>
      <div className="flex flex-col items-center gap-1"><SyncPill compact /><NotificationBell /><MeChip /></div>
    </aside>
  )
}

/** Navigation drawer: finestre espanse (da 840px), sempre aperto. */
export function NavDrawer() {
  const { tab, setTab, openTaskSheet, openPersonalSheet } = useUi()
  const { db, me } = useApp()
  const items = useDestinations()
  return (
    <aside className="hidden h-full w-[17.5rem] shrink-0 select-none flex-col justify-between gap-6 overflow-y-auto bg-surface-container-low p-3 lg:flex">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 px-4 pt-3">
          <MascotImg kind="pair" className="h-11 w-auto shrink-0" />
          <div className="min-w-0">
            <p className="text-title-large">Clean Duo</p>
            <p className="truncate text-body-medium text-on-surface-variant">{db.houseName || t('Casa')}</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-3 px-1">
          <button type="button" onClick={() => openTaskSheet({})} className="fab px-4 !text-title-medium !shadow-none"><Plus size={24} />{t('Nuova azione')}</button>
          <button type="button" onClick={() => openPersonalSheet(true)} className="btn btn-tonal"><SquareCheckBig size={18} />{t('Nuovo reminder')}</button>
        </div>
        <nav className="flex flex-col">
          {items.map(({ id, label, icon: Icon, count }) => {
            const active = tab === id
            return (
              <button key={id} type="button" onClick={() => setTab(id)} aria-label={label} aria-current={active ? 'page' : undefined} data-inset-focus
                className={`flex h-14 items-center gap-3 rounded-full pl-4 pr-6 text-label-large transition-colors ${active ? 'text-on-secondary-container' : 'text-on-surface-variant'}`}>
                {active && <motion.span layoutId="nav-drawer" className="absolute inset-0 rounded-full bg-secondary-container" transition={SPATIAL} />}
                <Icon size={24} strokeWidth={active ? 2.5 : 2} className="relative" />
                <span className="relative flex-1 text-left">{label}</span>
                {count > 0 && <span className="relative">{count}</span>}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-2 border-t border-outline-variant px-1 pt-3">
        <div className="flex items-center justify-between gap-1">
          <SyncPill />
          <div className="flex items-center"><NotificationBell /><MeChip /></div>
        </div>
        {me && (
          <div className="flex items-center justify-between px-3 pb-1 text-body-small text-on-surface-variant">
            <span className="truncate">{t('Accesso come')} <b className="text-on-surface">{me.name}</b></span>
            <MascotImg kind="broom" className="h-6 w-auto" />
          </div>
        )}
      </div>
    </aside>
  )
}

/** Stato della sincronizzazione; `compact` = solo icona (navigation rail). */
export function SyncPill({ compact }: { compact?: boolean }) {
  const { status, syncNow, reconnect, mode, lastSyncAt, dirty } = useApp()
  const map = {
    demo: { icon: <CloudOff size={18} />, text: t('Demo locale'), cls: '' },
    idle: { icon: dirty ? <Cloud size={18} /> : <CloudCheck size={18} />, text: lastSyncAt ? t('Sync {when}', { when: timeAgo(lastSyncAt) }) : t('Sync'), cls: '!text-success' },
    syncing: { icon: <Spinner size={18} />, text: t('Sync…'), cls: '' },
    offline: { icon: <CloudOff size={18} />, text: t('Offline'), cls: '!text-tertiary' },
    auth: { icon: <TriangleAlert size={18} />, text: t('Riconnetti'), cls: '!text-error' },
    error: { icon: <TriangleAlert size={18} />, text: t('Errore'), cls: '!text-error' },
  }[status]
  return (
    <button
      type="button" onClick={() => (status === 'auth' ? void reconnect() : mode === 'drive' ? void syncNow() : undefined)}
      className={`${compact ? 'icon-btn' : 'btn btn-text !text-label-medium'} ${map.cls || '!text-on-surface-variant'}`}
      aria-label={t('Sincronizza')} title={map.text}
    >
      {map.icon}{!compact && map.text}
      {!compact && mode === 'drive' && status !== 'syncing' && status !== 'auth' && <RefreshCw size={14} />}
    </button>
  )
}

/**
 * Avatar di chi sta usando l'app, in alto a destra: tocca per aprire le Impostazioni (non sono più nella barra in basso).
 * Il profilo non si cambia da qui: lo decide l'accesso con Google o «Sono io» in Impostazioni.
 */
export function MeChip() {
  const { me } = useApp()
  const { tab, setTab } = useUi()
  const active = tab === 'settings'
  return (
    <button
      type="button" onClick={() => setTab('settings')} aria-current={active ? 'page' : undefined}
      aria-label={me ? t('Impostazioni (profilo: {name})', { name: me.name }) : t('Impostazioni')}
      className={`icon-btn ${active ? 'bg-secondary-container' : ''}`}
    >
      <Avatar member={me} size={32} />
    </button>
  )
}

export function NotificationBell() {
  const { unread, setCenterOpen, mode } = useApp()
  if (mode === 'demo') return null
  return (
    // il badge sta fuori dal bottone, che ha overflow hidden (per l'onda del tocco) e lo taglierebbe
    <span className="relative inline-flex">
      <button type="button" className="icon-btn" aria-label={unread ? t('Notifiche ({n} non lette)', { n: unread }) : t('Notifiche')} onClick={() => setCenterOpen(true)}>
        <Bell size={24} />
      </button>
      {unread > 0 && <span aria-hidden className="badge pointer-events-none absolute right-0 top-0.5">{unread > 9 ? '9+' : unread}</span>}
    </span>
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
        <div className="py-8 text-center text-body-medium text-on-surface-variant">
          <MascotImg kind="spray" className="mx-auto mb-3 h-20 w-auto" />
          <p className="font-medium text-on-surface">{t('Nessuna notifica')}</p>
          <p className="mx-auto mt-1 max-w-xs">{t('Ti avviso quando un altro membro completa o crea un’azione, quando entra qualcuno in casa e, se vuoi, con un promemoria delle azioni da fare.')}</p>
        </div>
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

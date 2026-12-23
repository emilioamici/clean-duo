import { AnimatePresence, motion } from 'framer-motion'
import { AlarmClock, Bell, BellRing, CheckCheck, ClipboardPlus, Cloud, CloudCheck, CloudOff, LayoutGrid, ListChecks, Loader2, Plus, RefreshCw, SquareCheckBig, Star, TriangleAlert, Trophy, UserPlus, X } from 'lucide-react'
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
import { Avatar, Sheet } from './ui'

export function Background() {
  // il vetro ha bisogno di qualcosa da sfocare e rifrangere: tinta del tema con macchie di colore morbide, dietro al contenuto
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-bg">
      <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-brand blur-3xl" style={{ opacity: 'var(--glass-blob)' }} />
      <div className="absolute -right-28 top-1/3 h-96 w-96 rounded-full bg-trf blur-3xl" style={{ opacity: 'calc(var(--glass-blob) * 0.7)' }} />
      <div className="absolute -bottom-28 left-1/4 h-96 w-96 rounded-full bg-inc blur-3xl" style={{ opacity: 'calc(var(--glass-blob) * 0.6)' }} />
    </div>
  )
}

/**
 * Pulsante flottante «+»: tocca e scegli cosa aggiungere, come in Money Duo (due voci di vetro sopra il pulsante: una nuova azione di casa
 * o un task personale). Si disegna nello strato fisso della schermata (le pagine hanno animazioni che altrimenti lo farebbero scorrere).
 * Nascosto su tablet/desktop dove le due azioni sono nella barra laterale. `onClick` apre «Nuova azione».
 */
export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [open, setOpen] = useState(false)
  const { openPersonalSheet } = useUi()
  useEffect(() => setHost(document.getElementById('shell-overlay')), [])
  if (!host) return null
  const choose = (fn: () => void) => () => { setOpen(false); fn() }
  const items = [
    { id: 'personal', label: t('Reminder'), icon: <SquareCheckBig size={18} className="text-brand" />, run: choose(() => openPersonalSheet(true)) },
    { id: 'task', label: label, icon: <ClipboardPlus size={18} className="text-brand" />, run: choose(onClick) },
  ]
  return createPortal(
    <>
      <AnimatePresence>
        {open && <motion.div key="dim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-auto absolute inset-0 bg-ink/30 md:hidden" onClick={() => setOpen(false)} />}
      </AnimatePresence>
      <div className="pointer-events-none absolute right-5 flex flex-col items-end gap-3 md:hidden" style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}>
        <AnimatePresence>
          {open && items.map((it, i) => (
            <motion.button key={it.id} type="button" style={{ transformOrigin: 'bottom right' }} initial={{ opacity: 0, scale: 0.4, y: 28, filter: 'blur(6px)' }} animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.5, y: 18, filter: 'blur(6px)' }} transition={{ type: 'spring', stiffness: 420, damping: 22, delay: (items.length - 1 - i) * 0.04 }}
              onClick={it.run} className="glass-strong pointer-events-auto flex items-center gap-2 !rounded-2xl py-3 pl-4 pr-5 text-sm font-semibold">
              {it.icon}{it.label}
            </motion.button>
          ))}
        </AnimatePresence>
        <motion.button
          whileTap={{ scale: 1.12 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }} onClick={() => setOpen((o) => !o)} aria-label={open ? t('Chiudi') : t('Aggiungi')} aria-expanded={open}
          className="glass-btn btn-primary pointer-events-auto !h-14 !w-14 !p-0 shadow-[0_6px_18px_-6px_rgb(var(--ink)/0.45)]"
        >
          <motion.span animate={{ rotate: open ? 45 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 26 }} className="flex"><Plus size={26} strokeWidth={2.6} /></motion.span>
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

export function BottomNav() {
  const { tab, setTab } = useUi()
  const { db } = useApp()
  const badge = useMemo(() => db.tasks.filter((x) => ['overdue', 'today'].includes(urgencyOf(x)) && !isRunning(x)).length, [db.tasks])
  const late = usePersonalLate()
  const TABS: { id: TabId; label: string; icon: typeof ListChecks }[] = [
    { id: 'today', label: t('Oggi'), icon: ListChecks },
    { id: 'rooms', label: t('Stanze'), icon: LayoutGrid },
    { id: 'personal', label: t('Reminders'), icon: SquareCheckBig },
    { id: 'ranking', label: t('Sfida'), icon: Trophy },
  ]

  return (
    // capsula flottante di vetro, solo icone: la voce attiva ha una capsula più chiara (aria-label per gli screen reader)
    <nav className="glass absolute inset-x-4 bottom-3 z-40 flex md:hidden items-center !rounded-full p-1.5" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = tab === id
        return (
          <button key={id} onClick={() => setTab(id)} aria-label={label} aria-current={active ? 'page' : undefined} className="relative flex flex-1 items-center justify-center rounded-full py-3.5 transition-transform duration-500 [transition-timing-function:var(--spring)] active:scale-110 active:duration-200">
            {active && (
              <motion.span layoutId="nav-drop" className="glass-active absolute inset-0 rounded-full" transition={{ type: 'spring', stiffness: 360, damping: 22, mass: 0.9 }} />
            )}
            <span className={`relative ${active ? 'text-brand' : 'text-muted'}`}>
              <Icon size={24} strokeWidth={active ? 2.7 : 2.1} />
              {(id === 'today' ? badge : id === 'personal' ? late : 0) > 0 && (
                <span className="absolute -right-3 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-exp px-1 text-[10px] font-bold text-onbrand">{id === 'today' ? badge : late}</span>
              )}
            </span>
          </button>
        )
      })}
    </nav>
  )
}

/** Barra di navigazione laterale per desktop e tablet. */
export function SidebarNav() {
  const { tab, setTab, openTaskSheet, openPersonalSheet } = useUi()
  const { db, me } = useApp()
  const badge = useMemo(() => db.tasks.filter((x) => ['overdue', 'today'].includes(urgencyOf(x)) && !isRunning(x)).length, [db.tasks])
  const late = usePersonalLate()
  const TABS: { id: TabId; label: string; icon: typeof ListChecks }[] = [
    { id: 'today', label: t('Oggi'), icon: ListChecks },
    { id: 'rooms', label: t('Stanze'), icon: LayoutGrid },
    { id: 'personal', label: t('Reminders'), icon: SquareCheckBig },
    { id: 'ranking', label: t('Sfida'), icon: Trophy },
  ]

  return (
    <aside className="glass hidden md:flex w-60 lg:w-64 shrink-0 flex-col justify-between p-5 md:rounded-[2.5rem] select-none h-full">
      <div className="flex flex-col gap-6">
        {/* Brand */}
        <div className="flex items-center gap-3 px-1 pt-1">
          <MascotImg kind="pair" className="h-11 w-auto shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold tracking-tight text-ink leading-tight">Clean Duo</h2>
            <p className="truncate text-xs font-semibold text-muted">{db.houseName || t('Casa')}</p>
          </div>
        </div>

        {/* Nuova azione CTA */}
        <button
          onClick={() => openTaskSheet({})}
          className="glass-btn btn-primary w-full !py-3"
        >
          <Plus size={18} strokeWidth={2.6} />
          <span>{t('Nuova azione')}</span>
        </button>
        <button onClick={() => openPersonalSheet(true)} className="glass-btn -mt-3 w-full !py-2.5 text-sm">
          <SquareCheckBig size={16} />
          <span>{t('Nuovo reminder')}</span>
        </button>

        {/* Navigation links */}
        <nav className="flex flex-col gap-1.5">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-3.5 rounded-2xl px-4 py-3 text-sm font-bold transition active:scale-[0.98] ${
                  active ? 'text-brand glass-active' : 'text-muted hover:text-ink hover:bg-surface/50'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="absolute inset-0 rounded-2xl border border-brand/20 bg-brand/10 -z-10"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  />
                )}
                <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                <span className="flex-1 text-left">{label}</span>
                {(id === 'today' ? badge : id === 'personal' ? late : 0) > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-exp px-1.5 text-[11px] font-bold text-onbrand">
                    {id === 'today' ? badge : late}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Footer / Status */}
      <div className="flex flex-col gap-3 pt-4 border-t border-line/60">
        <div className="flex items-center justify-between gap-2">
          <SyncPill />
          <div className="flex items-center gap-1.5">
            <NotificationBell />
            <MeChip />
          </div>
        </div>
        {me && (
          <div className="px-1 text-xs text-muted font-medium flex items-center justify-between">
            <span className="truncate">{t('Accesso come')} <b className="text-ink">{me.name}</b></span>
            <MascotImg kind="broom" className="h-6 w-auto opacity-70" />
          </div>
        )}
      </div>
    </aside>
  )
}

export function SyncPill() {
  const { status, syncNow, reconnect, mode, lastSyncAt, dirty } = useApp()
  const map = {
    demo: { icon: <CloudOff size={15} />, text: t('Demo locale'), cls: '' },
    idle: { icon: dirty ? <Cloud size={15} /> : <CloudCheck size={15} />, text: lastSyncAt ? t('Sync {when}', { when: timeAgo(lastSyncAt) }) : t('Sync'), cls: 'text-inc' },
    syncing: { icon: <Loader2 size={15} className="animate-spin" />, text: t('Sync…'), cls: '' },
    offline: { icon: <CloudOff size={15} />, text: t('Offline'), cls: 'text-brand' },
    auth: { icon: <TriangleAlert size={15} />, text: t('Riconnetti'), cls: 'text-exp' },
    error: { icon: <TriangleAlert size={15} />, text: t('Errore'), cls: 'text-exp' },
  }[status]
  return (
    <button
      onClick={() => (status === 'auth' ? void reconnect() : mode === 'drive' ? void syncNow() : undefined)}
      className={`glass-btn !px-3 !py-1.5 text-xs ${map.cls}`}
      aria-label={t('Sincronizza')}
    >
      {map.icon}{map.text}
      {mode === 'drive' && status !== 'syncing' && status !== 'auth' && <RefreshCw size={12} className="opacity-60" />}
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
      className={`glass-btn !p-1 ${active ? 'ring-2 ring-brand' : ''}`}
    >
      <Avatar member={me} size={30} />
    </button>
  )
}

export function NotificationBell() {
  const { unread, setCenterOpen, mode } = useApp()
  if (mode === 'demo') return null
  return (
    // il pallino sta fuori dal bottone: `.glass-btn` ha overflow hidden (per il riflesso) e lo taglierebbe
    <span className="relative inline-flex">
      <button className="glass-btn !p-2.5" aria-label={unread ? t('Notifiche ({n} non lette)', { n: unread }) : t('Notifiche')} onClick={() => setCenterOpen(true)}>
        <Bell size={20} />
      </button>
      {unread > 0 && <span aria-hidden className="pointer-events-none absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-exp px-1 text-[10px] font-bold leading-none text-onbrand ring-2 ring-bg">{unread > 9 ? '9+' : unread}</span>}
    </span>
  )
}

const NOTIF_ICON = { done: CheckCheck, task: ClipboardPlus, member: UserPlus, reminder: BellRing, todo: BellRing, personal: AlarmClock } as const

function NotifIcon({ n }: { n: Notif }) {
  const I = NOTIF_ICON[n.kind]
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand"><I size={18} /></span>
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
        <div className="py-8 text-center text-sm text-muted">
          <MascotImg kind="spray" className="mx-auto mb-3 h-20 w-auto" />
          <p className="font-semibold text-ink">{t('Nessuna notifica')}</p>
          <p className="mx-auto mt-1 max-w-xs">{t('Ti avviso quando un altro membro completa o crea un’azione, quando entra qualcuno in casa e, se vuoi, con un promemoria delle azioni da fare.')}</p>
        </div>
      ) : (
        <>
          <ul className="-mx-2 divide-y divide-line/50">
            {notifications.map((n) => (
              <li key={n.id}>
                <button className="flex w-full items-start gap-3 rounded-xl px-2 py-3 text-left hover:bg-line/30" onClick={() => open(n)}>
                  <NotifIcon n={n} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.read ? 'font-medium' : 'font-bold'}`}>{n.title}</span>
                    <span className="block text-xs text-muted">{n.body}</span>
                    <span className="mt-0.5 block text-[11px] text-muted">{timeAgo(n.at)}</span>
                  </span>
                  {!n.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand" aria-label={t('Non letta')} />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <button className="glass-btn flex-1" disabled={unread === 0} onClick={markAllRead}>{t('Segna tutte come lette')}</button>
            <button className="glass-btn" onClick={clearNotifications}>{t('Svuota')}</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/** Avviso in primo piano quando arriva una notifica mentre l'app è aperta. */
export function NotificationToast() {
  const { toastNotif, dismissToastNotif, setCenterOpen } = useApp()
  return (
    <AnimatePresence>
      {toastNotif && (
        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -20 }}
          className="glass-strong absolute inset-x-4 top-4 z-[65] flex items-start gap-3 p-3" style={{ marginTop: 'env(safe-area-inset-top)' }} role="status" aria-live="polite"
        >
          <button className="flex min-w-0 flex-1 items-start gap-3 text-left" onClick={() => { dismissToastNotif(); setCenterOpen(true) }}>
            <NotifIcon n={toastNotif} />
            <span className="min-w-0"><span className="block text-sm font-bold">{toastNotif.title}</span><span className="block truncate text-xs text-muted">{toastNotif.body}</span></span>
          </button>
          <button className="rounded-full p-1 text-muted hover:bg-line/60" aria-label={t('Chiudi')} onClick={dismissToastNotif}><X size={16} /></button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Toast() {
  const { toast } = useApp()
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -20 }}
          className="glass-strong absolute inset-x-6 top-4 z-[70] px-4 py-3 text-center text-sm font-semibold"
          style={{ marginTop: 'env(safe-area-inset-top)' }}
        >
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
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
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 30, r: Math.random() * 360, s: 0.6 + Math.random() * 0.9, c: ['#d9772b', '#e6bb78', '#c0283f', '#2a6b99', '#23764b'][i % 5] }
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
            className="absolute -translate-x-1/2 rounded-full bg-brand px-3 py-1 text-base font-extrabold text-onbrand shadow-lg"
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

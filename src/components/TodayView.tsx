import { motion } from 'framer-motion'
import { ChevronDown, Star } from 'lucide-react'
import { useMemo, useState } from 'react'
import { nextDue, urgencyOf } from '../lib/clean'
import { starsSince, weekStart } from '../lib/stats'
import { isRunning } from '../lib/timers'
import { inRoom } from '../lib/rooms'
import { locale, t } from '../i18n'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { Fab, MeChip, NotificationBell, SyncPill } from './Chrome'
import { MascotImg, MascotPeek } from './Mascots'
import { RoomIcon } from './icons'
import { TaskRow } from './TaskRow'
import type { Task } from '../types'
import { MonthWinnerBanner } from './MonthWinner'
import { CleanBar, PageHeader, Segmented, Sheet } from './ui'
import { EditForm, Row as PersonalRow } from './PersonalView'
import { groupPersonal } from '../lib/personal'

type Filter = 'todo' | 'next' | 'all'
const RUNNING_OPEN_KEY = 'cleanduo:runningOpen'

function GoalCard({ todoCount, overdueCount, runningCount, myStars, goal, pct }: {
  todoCount: number
  overdueCount: number
  runningCount: number
  myStars: number
  goal: number
  pct: number
}) {
  return (
    <div className="card p-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-display-small">{todoCount}</p>
          <p className="mt-1 text-body-medium text-on-surface-variant">
            {todoCount === 0 ? t('nulla da fare, che meraviglia') : todoCount === 1 ? t('azione da fare') : t('azioni da fare')}
            {overdueCount > 0 && <span className="font-medium text-error"> · {t('{n} in ritardo', { n: overdueCount })}</span>}
            {runningCount > 0 && <span className="font-medium text-primary"> · {t('{n} in corso', { n: runningCount })}</span>}
          </p>
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-1 text-headline-small">
            {myStars}<span className="text-title-medium text-on-surface-variant">/{goal}</span>
            <Star size={20} className="fill-primary text-primary" />
          </p>
          <p className="text-body-small text-on-surface-variant">{t('obiettivo settimanale')}</p>
        </div>
      </div>
      <div className="mt-3"><CleanBar pct={pct} height={10} /></div>
    </div>
  )
}

/**
 * Le azioni in corso, in una scheda che si apre e si chiude in cima alla pagina (compare solo se ce ne sono).
 * Il gattino con la scopa spazza mentre c'è qualcosa in corso.
 */
function RunningPanel({ tasks }: { tasks: Task[] }) {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(RUNNING_OPEN_KEY) !== 'false' } catch { return true } })
  const flip = () => setOpen((o) => { try { localStorage.setItem(RUNNING_OPEN_KEY, String(!o)) } catch { /* noop */ } return !o })
  const title = tasks.length === 1 ? t('1 azione in corso') : t('{n} azioni in corso', { n: tasks.length })
  return (
    <div className="relative pt-11" data-testid="running-panel">
      <span className="cat-bob absolute left-6 top-0 block"><MascotImg kind="zenitsu" className="h-16 w-auto" /></span>
      {/* la scopa oscilla con il manico come perno, sul bordo della scheda */}
      <span className="broom-sweep pointer-events-none absolute left-[5.4rem] top-0 z-10 block"><MascotImg kind="broom" className="h-[2.9rem] w-auto" /></span>
      <section className="card relative overflow-hidden">
        <button type="button" onClick={flip} aria-expanded={open} data-inset-focus className="flex w-full items-center gap-3 rounded-md p-4 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-title-large">{title}</span>
            {!open && <span className="block truncate text-body-small text-on-surface-variant">{tasks.map((x) => x.name).join(' · ')}</span>}
          </span>
          <ChevronDown size={20} className={`shrink-0 text-on-surface-variant transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && <div className="space-y-3 border-t border-outline-variant p-3">{tasks.map((x) => <TaskRow key={x.id} task={x} />)}</div>}
      </section>
    </div>
  )
}

export function TodayView() {
  const { db, me } = useApp()
  const { openTaskSheet } = useUi()
  const [filter, setFilter] = useState<Filter>('todo')
  const [room, setRoom] = useState<string | 'all'>('all')
  const [editId, setEditId] = useState<string | null>(null)

  const active = useMemo(() => db.tasks.filter((x) => !x.archived), [db.tasks])
  // le azioni in corso stanno nella loro scheda (non tra quelle «da fare»: qualcuno se ne sta già occupando)
  const runningCount = active.filter(isRunning).length
  const todoCount = active.filter((x) => ['overdue', 'today'].includes(urgencyOf(x)) && !isRunning(x)).length
  const overdueCount = active.filter((x) => urgencyOf(x) === 'overdue' && !isRunning(x)).length
  const runningTasks = useMemo(() => active.filter(isRunning), [active])

  const list = useMemo(() => {
    return active
      .filter((x) => room === 'all' || inRoom(x, room))
      .filter((x) => {
        const u = urgencyOf(x)
        if (isRunning(x)) return false // stanno nella scheda «in corso» in cima
        if (filter === 'all') return true
        return filter === 'todo' ? u === 'overdue' || u === 'today' : u === 'soon' || u === 'later'
      })
      .sort((a, b) => (nextDue(a) ?? 8.64e15) - (nextDue(b) ?? 8.64e15) || b.stars - a.stars)
  }, [active, filter, room])

  // i reminder personali di oggi (e in ritardo) di chi sono, con il badge «Personale»
  const personal = useMemo(() => {
    if (room !== 'all' || filter === 'next') return []
    const g = groupPersonal(db.personalTasks, me?.id)
    return [...g.overdue, ...g.today]
  }, [db.personalTasks, me?.id, room, filter])
  const editing = db.personalTasks?.find((x) => x.id === editId && x.memberId === me?.id)

  const myStars = me ? starsSince(db.logs, weekStart())[me.id] ?? 0 : 0
  const goal = db.settings.weeklyGoal || 1
  const pct = Math.min(100, Math.round((myStars / goal) * 100))
  const today = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div>
      <PageHeader
        title={me ? t('Ciao {name}!', { name: me.name }) : t('Oggi')}
        subtitle={today}
        right={
          <div className="flex md:hidden items-center gap-2">
            <SyncPill /><NotificationBell /><MeChip />
          </div>
        }
      />

      <MonthWinnerBanner />

      <div className="grid grid-cols-1 lg:grid-cols-12 lg:gap-8 items-start">
        {/* Colonna Principale: Filtri e Azioni */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          {/* Card obiettivo mostrata in testa su schermi compatti */}
          <div className="lg:hidden">
            <MascotPeek kind="mochi">
              <GoalCard todoCount={todoCount} overdueCount={overdueCount} runningCount={runningCount} myStars={myStars} goal={goal} pct={pct} />
            </MascotPeek>
          </div>

          {runningTasks.length > 0 && <RunningPanel tasks={runningTasks} />}

          <div>
            <Segmented<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { id: 'todo', label: t('Da fare') },
                { id: 'next', label: t('Prossime') },
                { id: 'all', label: t('Tutte') },
              ]}
            />
          </div>

          {/* tab secondarie: testo e una sottolineatura sulla voce attiva */}
          <div role="tablist" className="-mx-4 flex overflow-x-auto border-b border-outline-variant px-2 md:-mx-6 md:px-4 xl:mx-0 xl:px-0">
            {[{ id: 'all', name: t('Tutte le stanze'), icon: null as string | null }, ...db.rooms.map((r) => ({ id: r.id, name: r.name, icon: r.icon }))].map((r) => (
              <button key={r.id} role="tab" aria-selected={room === r.id} onClick={() => setRoom(r.id)}
                className={`-mb-px flex h-12 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-title-small transition-colors ${room === r.id ? 'border-primary text-on-surface' : 'border-transparent text-on-surface-variant'}`}>
                {r.icon && <RoomIcon name={r.icon} size={18} />}{r.name}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {/* niente AnimatePresence: la riga che esce non deve dipendere da un'animazione di uscita */}
            {personal.map((x) => <ul key={x.id}><PersonalRow task={x} badge onEdit={() => setEditId(x.id)} /></ul>)}
            {list.map((x) => <TaskRow key={x.id} task={x} />)}
            {list.length === 0 && personal.length === 0 && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card flex flex-col items-center gap-3 px-6 py-10 text-center">
                <MascotImg kind={todoCount === 0 ? 'spray' : 'zenitsu'} className="h-20 w-auto" />
                <p className="text-title-large">{db.tasks.length === 0 ? t('Nessuna azione ancora') : t('Tutto in ordine!')}</p>
                <p className="text-body-medium text-on-surface-variant max-w-sm">
                  {db.tasks.length === 0 ? t('Crea una stanza e aggiungi la prima faccenda.') : t('Niente da fare in questa vista.')}
                </p>
              </motion.div>
            )}
          </div>
        </div>

        {/* Colonna Laterale: Obiettivo, Statistiche e Mascotte su Desktop/Tablet largo */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-4 space-y-6">
          <MascotPeek kind="mochi">
            <GoalCard todoCount={todoCount} overdueCount={overdueCount} runningCount={runningCount} myStars={myStars} goal={goal} pct={pct} />
          </MascotPeek>

          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-3">
              <MascotImg kind="broom" className="h-16 w-auto shrink-0" />
              <div>
                <h4 className="font-medium text-on-surface">{t('Pulizie di casa')}</h4>
                <p className="text-body-small text-on-surface-variant">{t('Piccole abitudini quotidiane per una casa che splende.')}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="card-filled p-3">
                <p className="text-label-medium text-on-surface-variant">{t('Da fare oggi')}</p>
                <p className="text-title-large text-primary mt-0.5">{todoCount}</p>
              </div>
              <div className="card-filled p-3">
                <p className="text-label-medium text-on-surface-variant">{t('In corso')}</p>
                <p className="text-title-large text-success mt-0.5">{runningCount}</p>
              </div>
            </div>
            {overdueCount > 0 && (
              <div className="notice-error text-label-medium flex items-center gap-2">
                <MascotImg kind="spray" className="h-7 w-auto shrink-0" />
                <span>{t('{n} azioni richiedono attenzione!', { n: overdueCount })}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet form open={!!editing} onClose={() => setEditId(null)} title={t('Modifica reminder')}>
        {editing && <EditForm key={editing.id} task={editing} onClose={() => setEditId(null)} />}
      </Sheet>

      {db.rooms.length > 0 && <Fab label={t('Nuova azione')} onClick={() => openTaskSheet({ roomId: room === 'all' ? undefined : room })} />}
    </div>
  )
}

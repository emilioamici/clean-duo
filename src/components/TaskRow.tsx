import { animate, motion, useMotionValue } from 'framer-motion'
import { Check, ChevronDown, ClipboardList, Link2, Pencil, Trash2, Play, Repeat, StickyNote, Timer, UserCheck, UserX, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Task } from '../types'
import { currentAssignee, dueLabel, nextDue, recurrenceLabel, urgencyOf, type Urgency } from '../lib/clean'
import { t } from '../i18n'
import { canClearTodo, isOnDemand, isWaiting } from '../lib/deps'
import { taskRooms } from '../lib/rooms'
import { durationLabel, isAutoRunning, isRunning, remainingLabel, remainingMs, timeOfDay } from '../lib/timers'
import { useNow } from '../lib/useNow'
import { taskMonthShares } from '../lib/stats'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { RoomIcon } from './icons'
import { SPATIAL } from '../lib/motion'
import { askConfirm } from './Confirm'
import { Avatar, Stars } from './ui'

const URGENCY_STYLE: Record<Urgency, string> = {
  overdue: 'bg-error-container text-on-error-container',
  today: 'bg-secondary-container text-on-secondary-container',
  soon: 'bg-tertiary-container text-on-tertiary-container',
  later: 'bg-surface-container-highest text-on-surface-variant',
}

/** Larghezza dei pulsanti che compaiono scorrendo il task verso sinistra (Modifica, Elimina). */
const SWIPE_W = 160

/**
 * `roomId` = vista di una singola stanza: scadenza e completamento valgono solo per quella stanza.
 * Senza (pagina Oggi): per un'azione con più stanze la scadenza è la più vicina e il completamento vale per tutte.
 */
export function TaskRow({ task, showRoom = true, roomId }: { task: Task; showRoom?: boolean; roomId?: string }) {
  const { db } = useApp()
  const [noteOpen, setNoteOpen] = useState(false)
  const { complete, finish, openTaskSheet } = useUi()
  const { cancelTimer, markTodo, unmarkTodo, assignRunning, deleteTask, notify } = useApp()
  const [expanded, setExpanded] = useState(false)
  const [open, setOpen] = useState(false)
  const sx = useMotionValue(0)
  const dragged = useRef(false) // dopo un trascinamento il tocco che lo chiude non deve aprire il task
  const snap = (o: boolean) => { setOpen(o); void animate(sx, o ? -SWIPE_W : 0, SPATIAL) }
  const guard = (fn: () => void) => () => { if (dragged.current) return; if (open) { snap(false); return } fn() }
  const now = useNow(15_000)
  const running = isRunning(task)
  const before = task.afterTaskId ? db.tasks.find((x) => x.id === task.afterTaskId) : undefined
  const waiting = isWaiting(task)
  const device = task.onEvent ? (db.automations ?? []).find((a) => a.id === task.onEvent) : undefined
  const rooms = taskRooms(task).map((id) => db.rooms.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r)
  const room = (roomId && rooms.find((r) => r.id === roomId)) || rooms[0]
  const roomNames = rooms.length > 2 ? t('{n} stanze', { n: rooms.length }) : rooms.map((r) => r.name).join(', ')
  const assignee = db.members.find((m) => m.id === currentAssignee(task))
  const u = urgencyOf(task, now, roomId)
  // da fare ora: scaduta o di oggi (una «su richiesta» o a evento già attiva ha una scadenza nel passato o oggi)
  const dueNow = nextDue(task, roomId)
  const inTodo = dueNow !== null && (u === 'overdue' || u === 'today')
  const skip = !isOnDemand(task) && !task.afterTaskId && !task.onEvent // con scadenza: si salta
  // «in corso» senza assegnatario (avviata da un'automazione): si prende con «Assegna a me»; «Completa ora» passa allo swipe
  const unassigned = running && !db.members.some((m) => m.id === task.runningBy)
  const holder = running ? db.members.find((m) => m.id === task.runningBy) : undefined
  /** Chi mostrare accanto al task: chi lo sta facendo o, se non è in corso, a chi tocca. */
  const person = holder ?? (running ? undefined : assignee)

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 90, scale: 0.92, transition: { duration: 0.28 } }}
      transition={SPATIAL}
      className="card"
    >
      <div className="relative overflow-hidden rounded-[inherit]">
      {unassigned && <div aria-hidden className="absolute inset-0 flex items-center justify-end gap-2 bg-success-container pr-5 text-title-small text-on-success-container"><Check size={18} strokeWidth={3} />{t('Completa ora')}</div>}
      {!unassigned && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: SWIPE_W }} aria-hidden={!open}>
          <button type="button" tabIndex={open ? 0 : -1} onClick={() => { snap(false); openTaskSheet({ id: task.id }) }} className="flex flex-1 flex-col items-center justify-center gap-1 bg-tertiary-container text-label-medium text-on-tertiary-container">
            <Pencil size={18} />{t('Modifica')}
          </button>
          <button type="button" tabIndex={open ? 0 : -1} onClick={() => void askConfirm({ title: t('Eliminare «{task}»?', { task: task.name }), confirm: t('Elimina'), danger: true }).then((yes) => { if (yes) { deleteTask(task.id); notify(t('Task eliminato')) } else snap(false) })} className="flex flex-1 flex-col items-center justify-center gap-1 bg-error-container text-label-medium text-on-error-container">
            <Trash2 size={18} />{t('Elimina')}
          </button>
        </div>
      )}
      <motion.div
        style={unassigned ? undefined : { x: sx }}
        drag="x" dragDirectionLock dragMomentum={!unassigned ? false : undefined}
        dragConstraints={{ left: unassigned ? 0 : -SWIPE_W, right: 0 }} dragElastic={unassigned ? { left: 0.5, right: 0 } : { left: 0.15, right: 0 }}
        onDragStart={() => { dragged.current = true }}
        onDragEnd={(_, info) => {
          if (unassigned) { if (info.offset.x < -110 || (info.offset.x < -60 && info.velocity.x < -600)) finish(task.id, { x: window.innerWidth / 2, y: window.innerHeight / 2 }) }
          else snap(sx.get() < -SWIPE_W / 2 || info.velocity.x < -500)
          window.setTimeout(() => { dragged.current = false }, 50)
        }}
        className="relative bg-surface-container" data-swipe
      >
      <div className="flex items-center gap-3 p-3">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={expanded} onClick={guard(() => setExpanded((e) => !e))}>
        {(showRoom || task.icon) && room && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-on-custom" style={{ background: room.color }}>
            <RoomIcon name={task.icon ?? room.icon} size={20} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-title-small">{task.name}</span>
          <span className="mt-0.5 flex items-center gap-1.5 truncate text-body-small text-on-surface-variant">
            {showRoom && room && <span className="truncate">{roomNames}</span>}
            {showRoom && <span>·</span>}
            <Repeat size={11} /> <span className="truncate">{task.onEvent ? t('Quando lo segnala «{name}»', { name: device?.name ?? '…' }) : task.afterTaskId ? t('Dopo «{task}»', { task: before?.name ?? '…' }) : recurrenceLabel(task)}</span>
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {running ? (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-secondary-container px-2 py-0.5 text-label-small text-on-secondary-container">
                <Timer size={11} />{isAutoRunning(task)
                  ? t('In corso dalle {time} · attende la fine', { time: timeOfDay(task.autoRunSince!) })
                  : t('In corso · finisce alle {time} ({left})', { time: timeOfDay(task.runningUntil!), left: remainingLabel(remainingMs(task, now)) })}
              </span>
            ) : waiting ? (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-container-highest px-2 py-0.5 text-label-small text-on-surface-variant"><Link2 size={11} />{task.onEvent ? t('In attesa del dispositivo «{name}»', { name: device?.name ?? '…' }) : t('In attesa di «{task}»', { task: before?.name ?? '…' })}</span>
            ) : (
              <span className={`max-w-full truncate rounded-full px-2 py-0.5 text-label-small ${URGENCY_STYLE[u]}`}>{dueLabel(task, now, roomId)}</span>
            )}
            {!running && task.durationMin ? <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-label-small text-on-surface-variant"><Timer size={11} />{durationLabel(task.durationMin)}</span> : null}
            <Stars value={task.stars} size={12} />
          </span>
        </span>
      </button>
      {person && <><Avatar member={person} size={28} /><span className="sr-only">{person.name}</span></>}
      {running ? (
        <span className="flex shrink-0 items-center gap-2">
          <motion.button
            onClick={() => void askConfirm({ title: t('Interrompere l’azione?'), text: t('«{task}» non verrà completata.', { task: task.name }), confirm: t('Interrompi') }).then((yes) => { if (yes) cancelTimer(task.id) })}
            className="icon-btn"
            aria-label={t('Annulla {name}', { name: task.name })}
          >
            <X size={18} strokeWidth={2.6} />
          </motion.button>
          {unassigned ? (
            <motion.button
              onClick={() => assignRunning(task.id)}
              className="icon-btn icon-btn-filled !h-12 !w-12"
              aria-label={t('Assegna «{name}» a me', { name: task.name })}
              title={t('Assegna a me')}
            >
              <UserCheck size={22} strokeWidth={2.6} />
            </motion.button>
          ) : (
            <motion.button
              onClick={(e) => {
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
                finish(task.id, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
              }}
              className="icon-btn icon-btn-filled !h-12 !w-12"
              aria-label={t('Completa ora {name}', { name: task.name })}
            >
              <Check size={24} strokeWidth={3} />
            </motion.button>
          )}
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-2">
        {isOnDemand(task) && nextDue(task, roomId) === null && (
          <motion.button
            onClick={() => { markTodo(task.id); try { navigator.vibrate?.(15) } catch { /* non supportato (iOS) */ } }}
            className="icon-btn"
            aria-label={t('Segna «{name}» da fare', { name: task.name })}
            title={t('Segna da fare')}
          >
            <ClipboardList size={18} />
          </motion.button>
        )}
        {canClearTodo(task, inTodo) && (
          <motion.button
            onClick={() => { unmarkTodo(task.id); try { navigator.vibrate?.(15) } catch { /* non supportato (iOS) */ } }}
            className="icon-btn"
            aria-label={skip ? t('Salta «{name}» questa volta', { name: task.name }) : t('Togli «{name}» dai to-do', { name: task.name })}
            title={skip ? t('Salta questa volta') : t('Togli dai to-do')}
          >
            <X size={18} strokeWidth={2.6} />
          </motion.button>
        )}
        <motion.button
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
            complete(task.id, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, roomId)
          }}
          className="icon-btn icon-btn-filled !h-12 !w-12"
          aria-label={task.durationMin ? t('Avvia {name}', { name: task.name }) : t('Completa {name}', { name: task.name })}
        >
          {task.durationMin ? <Play size={22} strokeWidth={2.6} className="fill-current" /> : <Check size={24} strokeWidth={3} />}
        </motion.button>
        </span>
      )}
      </div>
      {expanded && <TaskMonthBar taskId={task.id} onEdit={guard(() => openTaskSheet({ id: task.id }))} />}
      </motion.div>
      {unassigned && (
        <div className="relative flex items-center gap-2 bg-secondary-container px-3 py-2 text-label-medium text-on-secondary-container"><UserX size={13} className="shrink-0" />{t('Nessuno ci sta lavorando: assegnala a te per avere le stelle. Scorri a sinistra per completarla ora.')}</div>
      )}
      </div>
      {task.notes && (
        <button type="button" onClick={() => setNoteOpen((o) => !o)} aria-expanded={noteOpen}
          className={`flex w-full items-start gap-2 border-t border-outline-variant px-3 py-2 text-left text-body-small text-on-surface-variant`}>
          <StickyNote size={13} className="mt-0.5 shrink-0 text-primary" />
          <span className={noteOpen ? 'whitespace-pre-wrap' : 'line-clamp-1'}>{task.notes}</span>
        </button>
      )}
    </motion.div>
  )
}

/** Barra colorata: quanto ha fatto ogni membro questo task nel mese in corso (in % sul numero di volte). */
function TaskMonthBar({ taskId, onEdit }: { taskId: string; onEdit: () => void }) {
  const { db } = useApp()
  const shares = taskMonthShares(db.logs, taskId, db.members)
  return (
    <div className="space-y-2 border-t border-outline-variant px-3 py-3" data-testid="task-month-bar">
      <div className="flex items-center justify-between text-label-medium text-on-surface-variant">
        <span className="inline-flex items-center gap-1"><ChevronDown size={13} />{t('Chi lo fa di più questo mese')}</span>
        <button type="button" onClick={onEdit} className="btn btn-text -my-1 !h-8"><Pencil size={12} />{t('Modifica')}</button>
      </div>
      {shares.length === 0 ? (
        <p className="text-body-small text-on-surface-variant">{t('Nessuno l\'ha ancora fatto questo mese.')}</p>
      ) : (
        <>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-container-highest" role="img" aria-label={shares.map((s) => `${db.members.find((m) => m.id === s.id)?.name} ${s.pct}%`).join(', ')}>
            {shares.map((s) => <span key={s.id} style={{ width: `${s.pct}%`, background: db.members.find((m) => m.id === s.id)?.color }} />)}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-label-medium">
            {shares.map((s) => { const m = db.members.find((x) => x.id === s.id); return (
              <span key={s.id} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: m?.color }} />{m?.name} {s.pct}% <span className="text-on-surface-variant">({s.count})</span></span>
            ) })}
          </div>
        </>
      )}
    </div>
  )
}

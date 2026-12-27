import { AnimatePresence } from 'framer-motion'
import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { nextDue, roomCleanliness, urgencyOf } from '../lib/clean'
import { t } from '../i18n'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { Fab, HeaderActions } from './Chrome'
import { RoomIcon } from './icons'
import { TaskRow } from './TaskRow'
import { isRunning } from '../lib/timers'
import { inRoom } from '../lib/rooms'
import { CleanBar, EmptyState, PageHeader } from './ui'

export function RoomsView() {
  const { roomId } = useUi()
  return roomId ? <RoomDetail /> : <RoomGrid />
}

function RoomGrid() {
  const { db } = useApp()
  const { openRoom, openRoomSheet } = useUi()
  const overall = db.rooms.length ? Math.round(db.rooms.reduce((s, r) => s + roomCleanliness(r, db.tasks), 0) / db.rooms.length) : 100

  return (
    <div>
      <PageHeader
        title={t('Stanze')}
        subtitle={t('Pulizia media della casa: {n}%', { n: overall })}
        right={<HeaderActions />}
      />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
        {db.rooms.map((r) => {
          const pct = roomCleanliness(r, db.tasks)
          const due = db.tasks.filter((x) => inRoom(x, r.id) && !isRunning(x) && ['overdue', 'today'].includes(urgencyOf(x, Date.now(), r.id))).length
          return (
            <button
              type="button" key={r.id}
              onClick={() => openRoom(r.id)}
              className="card flex flex-col gap-3 p-4 text-left"
            >
              <span className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-lg text-on-custom" style={{ background: r.color }}>
                  <RoomIcon name={r.icon} size={24} />
                </span>
                {due > 0 && <span className="rounded-full bg-error-container px-2 py-0.5 text-label-medium text-on-error-container">{t('{n} da fare', { n: due })}</span>}
              </span>
              <span>
                <span className="block text-title-large">{r.name}</span>
                <span className="text-title-small">{t('{n}% pulita', { n: pct })}</span>
              </span>
              <CleanBar pct={pct} />
            </button>
          )
        })}
        <button onClick={() => openRoomSheet({})} className="flex min-h-[10.5rem] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-outline text-primary">
          <Plus size={26} /><span className="text-title-small">{t('Aggiungi stanza')}</span>
        </button>
      </div>
    </div>
  )
}

function RoomDetail() {
  const { db } = useApp()
  const { roomId, openRoom, openRoomSheet, openTaskSheet } = useUi()
  const room = db.rooms.find((r) => r.id === roomId)
  if (!room) return null
  const pct = roomCleanliness(room, db.tasks)
  const tasks = db.tasks.filter((x) => inRoom(x, room.id) && !x.archived).sort((a, b) => (nextDue(a, room.id) ?? 8.64e15) - (nextDue(b, room.id) ?? 8.64e15))

  return (
    <div>
      <PageHeader
        title={room.name}
        left={<button className="icon-btn -ml-2" onClick={() => openRoom(null)} aria-label={t('Indietro')}><ArrowLeft size={24} /></button>}
        right={<button className="icon-btn" onClick={() => openRoomSheet({ id: room.id })} aria-label={t('Modifica stanza')}><Pencil size={20} /></button>}
      />
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:gap-8 items-start">
        <div className="lg:col-span-4">
          <div className="card flex flex-col gap-4 p-5">
            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg text-on-custom" style={{ background: room.color }}>
                <RoomIcon name={room.icon} size={32} />
              </span>
              <div className="flex-1">
                <p className="text-headline-medium">{pct}%</p>
                <p className="text-body-small text-on-surface-variant">{t('stato di pulizia')}</p>
              </div>
            </div>
            <CleanBar pct={pct} height={10} />
            <div className="border-t border-outline-variant pt-2 text-body-small text-on-surface-variant">
              <span>{t('{n} azioni programmate', { n: tasks.length })}</span>
            </div>
          </div>
        </div>
        <div className="lg:col-span-8 space-y-3 mt-4 lg:mt-0">
          <AnimatePresence mode="popLayout">{tasks.map((x) => <TaskRow key={x.id} task={x} showRoom={false} roomId={room.id} />)}</AnimatePresence>
          {tasks.length === 0 && (
            <EmptyState
              mascot="spray"
              title={t('Nessuna azione in questa stanza.')}
              action={<button type="button" className="btn btn-tonal" onClick={() => openTaskSheet({ roomId: room.id })}><Plus size={18} />{t('Nuova azione')}</button>}
            />
          )}
        </div>
      </div>
      <Fab label={t('Nuova azione')} onClick={() => openTaskSheet({ roomId: room.id })} />
    </div>
  )
}

import type { AppDatabase, Task } from '../types'
import { triggerDependents } from './deps'
import { applyCompletion, taskRooms } from './rooms'

/** Fine delle azioni a tempo, senza dipendenze dall'interfaccia: la usa anche il Worker (widget dell'iPhone). */

/** Se il segnale di fine non arriva, dopo questo tempo lo stato «in corso» del dispositivo si toglie (senza completare). */
export const AUTO_RUN_MAX_MS = 4 * 3600_000

export const isAutoStale = (task: Task, now = Date.now()): boolean => !!task.autoRunSince && task.autoRunSince + AUTO_RUN_MAX_MS <= now

/** Identificativo stabile del completamento a fine timer: due dispositivi che lo registrano insieme producono lo stesso. */
export const timerLogId = (taskId: string, until: number): string => `l-run-${taskId}-${until}`

export function applyFinish(db: AppDatabase, items: Array<{ task: Task; end: number; early?: boolean }>, now: number): AppDatabase {
  const logs = [...db.logs]
  const ids = new Set(items.map((i) => i.task.id))
  const endOf = new Map(items.map((i) => [i.task.id, i]))
  let tasks = db.tasks.map((x) => {
    const it = endOf.get(x.id)
    if (!it) return x
    // senza assegnatario (avviata da un'automazione e non ancora presa da nessuno) si completa senza stelle
    const by = x.runningBy && db.members.some((m) => m.id === x.runningBy) ? x.runningBy : undefined
    // lo stesso id anche se si finisce prima: la notifica del server (se arrivasse) ha lo stesso tag e non si duplica
    const id = timerLogId(x.id, x.runningUntil!)
    const rooms = x.runningRooms && x.runningRooms.length > 0 ? x.runningRooms : taskRooms(x)
    if (!logs.some((l) => l.id === id)) {
      logs.unshift({
        id, taskId: x.id, taskName: x.name, roomId: rooms[0], ...(taskRooms(x).length > 1 ? { roomIds: rooms } : {}), memberId: by ?? '', stars: by ? x.stars : 0, at: it.end, timer: true,
        ...(by ? {} : { auto: true }), ...(it.early ? { early: true } : {}), prev: x.lastCompletedAt, prevTrigger: x.triggeredAt ?? null, prevRoomDone: x.roomDone ?? null,
      })
    }
    return { ...applyCompletion(x, rooms, it.end, now), runningUntil: null, runningBy: undefined, runningRooms: undefined }
  })
  // chi dipende da un'azione a tempo diventa «da fare» quando il tempo è finito (o quando la si completa prima)
  for (const x of db.tasks) if (ids.has(x.id)) tasks = triggerDependents(tasks, x.id, endOf.get(x.id)!.end, now)
  return { ...db, tasks, logs: logs.slice(0, 2000) }
}

/**
 * Completa le azioni il cui tempo è scaduto: segna l'ora di fine come completamento, assegna le stelle a chi l'ha avviata
 * e toglie lo stato «in corso». Ritorna lo stesso oggetto se non c'è nulla da fare (idempotente tra dispositivi).
 */
export function finalizeTimers(db: AppDatabase, now = Date.now()): AppDatabase {
  // «in corso» da dispositivo senza segnale di fine da troppo: si toglie lo stato, ma non si completa (il segnale potrebbe arrivare dopo)
  if (db.tasks.some((x) => isAutoStale(x, now))) {
    db = { ...db, tasks: db.tasks.map((x) => (isAutoStale(x, now) ? { ...x, autoRunSince: null, autoRunRule: undefined, updatedAt: now } : x)) }
  }
  const due = db.tasks.filter((x) => x.runningUntil && x.runningUntil <= now)
  return due.length === 0 ? db : applyFinish(db, due.map((x) => ({ task: x, end: x.runningUntil! })), now)
}

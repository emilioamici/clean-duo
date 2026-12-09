import type { Task } from '../types'
import { isEventDriven } from './deps'
import { lastFor, taskRooms } from './rooms'

/** Calcolo delle scadenze, senza dipendenze dall'interfaccia: lo usano anche il Worker (riepilogo per Alexa) e i test. */

export const DAY = 86_400_000

export function startOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function endOfDay(ts: number): number {
  return startOfDay(ts) + DAY - 1
}

/** Lunedì della settimana contenente ts (00:00 locali) */
export function startOfWeek(ts: number): number {
  const d = new Date(startOfDay(ts))
  const dow = (d.getDay() + 6) % 7 // lun=0
  d.setDate(d.getDate() - dow)
  return d.getTime()
}

export function startOfMonth(ts: number): number {
  const d = new Date(ts)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

function addMonths(ts: number, months: number): number {
  const d = new Date(ts)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, max))
  return d.getTime()
}

/**
 * Prossima scadenza (ms) oppure null se «su richiesta» già fatta. Con `roomId` è quella di quella stanza;
 * senza, per un'azione con più stanze, è la più vicina (la più urgente).
 */
export function nextDue(task: Task, roomId?: string): number | null {
  if (task.archived) return null
  // azione che parte dopo un'altra: «da fare» da quando l'altra è stata completata, altrimenti in attesa
  if (isEventDriven(task)) return task.triggeredAt ? startOfDay(task.triggeredAt) : null
  const rooms = taskRooms(task)
  if (!roomId && rooms.length > 1) {
    const dues = rooms.map((r) => nextDue(task, r)).filter((d): d is number => d !== null)
    return dues.length ? Math.min(...dues) : null
  }
  const { type, every, weekdays } = task.recurrence
  // mai fatta: se ha `since` (azione nuova) conta da lì, come se fosse appena stata fatta; senza, è da fare dal giorno di creazione
  const done = lastFor(task, roomId ?? rooms[0]) ?? (type !== 'once' ? task.since ?? null : null)
  // saltata: vale come un completamento (senza stelle né cronologia) se è più recente dell'ultimo
  const last = type !== 'once' && task.skippedAt && task.skippedAt > (done ?? 0) ? task.skippedAt : done
  const n = Math.max(1, every || 1)
  const ref = last ?? task.createdAt

  // «su richiesta»: da fare finché non è fatta la prima volta e ogni volta che viene segnata «da fare» dopo l'ultimo completamento
  if (type === 'once') {
    if (task.todoAt === null) return null
    return !last ? startOfDay(task.todoAt ?? task.createdAt) : task.todoAt && task.todoAt > last ? startOfDay(task.todoAt) : null
  }

  if (type === 'daily') {
    return last ? startOfDay(ref) + n * DAY : startOfDay(ref)
  }

  if (type === 'weekly') {
    if (weekdays && weekdays.length > 0) {
      const days = [...weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      if (!last) {
        // Mai fatta: prima occorrenza da oggi della creazione in poi
        const base = startOfDay(ref)
        for (let i = 0; i < 7; i++) {
          const t = base + i * DAY
          if (days.includes(new Date(t).getDay())) return t
        }
      }
      const refDay = startOfDay(ref)
      const weekStart = startOfWeek(ref)
      // stessa settimana, giorno successivo a quello di completamento
      for (let i = 0; i < 7; i++) {
        const t = new Date(weekStart)
        t.setDate(t.getDate() + i)
        const ts = t.getTime()
        if (ts > refDay && days.includes(t.getDay())) return ts
      }
      // altrimenti: prima occorrenza di N settimane dopo
      const next = new Date(weekStart)
      next.setDate(next.getDate() + 7 * n)
      for (let i = 0; i < 7; i++) {
        const t = new Date(next)
        t.setDate(t.getDate() + i)
        if (days.includes(t.getDay())) return t.getTime()
      }
    }
    return last ? startOfDay(ref) + n * 7 * DAY : startOfDay(ref)
  }

  // monthly
  return last ? startOfDay(addMonths(ref, n)) : startOfDay(ref)
}


import type { Room, Task } from '../types'
import { locale, t } from '../i18n'
import { isEventDriven } from './deps'
import { inRoom, lastFor, taskRooms } from './rooms'

export * from './due'
import { DAY, endOfDay, nextDue, startOfDay } from './due'

export type Urgency = 'overdue' | 'today' | 'soon' | 'later'

export function urgencyOf(task: Task, now = Date.now(), roomId?: string): Urgency {
  const due = nextDue(task, roomId)
  if (due === null) return 'later'
  if (due < startOfDay(now)) return 'overdue'
  if (due <= endOfDay(now)) return 'today'
  if (due <= endOfDay(now) + 2 * DAY) return 'soon'
  return 'later'
}

/** 0..1 — quanto è "pulita" la task (1 = appena fatta, 0 = scaduta). */
export function taskCleanliness(task: Task, now = Date.now(), roomId?: string): number {
  if (task.archived) return 1
  const rooms = taskRooms(task)
  if (!roomId && rooms.length > 1) return rooms.reduce((s, r) => s + taskCleanliness(task, now, r), 0) / rooms.length
  const due = nextDue(task, roomId)
  if (due === null) return 1
  // la scadenza è a inizio giornata: il "tempo utile" arriva a fine giornata
  const deadline = due + DAY
  const ref = isEventDriven(task) ? task.triggeredAt ?? now : Math.max(lastFor(task, roomId ?? rooms[0]) ?? task.createdAt, task.skippedAt ?? 0)
  const total = task.recurrence.type === 'once' && !isEventDriven(task) ? 7 * DAY : Math.max(DAY, deadline - ref)
  return Math.max(0, Math.min(1, (deadline - now) / total))
}

/** 0..100 — media pesata per difficoltà delle task attive della stanza. */
export function roomCleanliness(room: Room, tasks: Task[], now = Date.now()): number {
  const active = tasks.filter((t) => inRoom(t, room.id) && !t.archived)
  if (active.length === 0) return 100
  let sum = 0
  let weight = 0
  for (const t of active) {
    sum += taskCleanliness(t, now, room.id) * t.stars
    weight += t.stars
  }
  return Math.round((sum / weight) * 100)
}

/** Colore dello stato di pulizia, dai ruoli del tema: sporco = errore, a metà = primario, pulito = successo. */
export function cleanColor(pct: number): string {
  return `var(--md-sys-color-${pct < 35 ? 'error' : pct < 70 ? 'primary' : 'success'})`
}

/** «25 nov», con l'anno se non è quello in corso. */
export function lastDoneLabel(ts: number, now = Date.now()): string {
  const sameYear = new Date(ts).getFullYear() === new Date(now).getFullYear()
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(new Date(ts))
}

export function dueLabel(task: Task, now = Date.now(), roomId?: string): string {
  const due = nextDue(task, roomId)
  if (due === null) {
    // «su richiesta» già fatta: si dice quando è stata fatta l'ultima volta
    const last = lastFor(task, roomId ?? taskRooms(task)[0])
    return last ? t('Ultima volta il {date}', { date: lastDoneLabel(last, now) }) : t('Su richiesta')
  }
  const diff = Math.round((startOfDay(due) - startOfDay(now)) / DAY)
  if (diff < -1) return t('Scaduta da {n} giorni', { n: -diff })
  if (diff === -1) return t('Scaduta ieri')
  if (diff === 0) return t('Oggi')
  if (diff === 1) return t('Domani')
  return t('Tra {n} giorni', { n: diff })
}

/** Nome breve del giorno della settimana (0 = domenica) nella lingua in uso. */
export function weekdayShort(d: number): string {
  return new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(new Date(2024, 0, 7 + d)) // 7 gen 2024 era una domenica
}

export function recurrenceLabel(task: Task): string {
  const { type, every, weekdays } = task.recurrence
  switch (type) {
    case 'once': return t('Su richiesta')
    case 'daily': return every === 1 ? t('Ogni giorno') : t('Ogni {n} giorni', { n: every })
    case 'weekly':
      if (weekdays && weekdays.length) {
        const d = [...weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(weekdayShort).join(' ')
        return every === 1 ? d : t('Ogni {n} sett. · {days}', { n: every, days: d })
      }
      return every === 1 ? t('Ogni settimana') : t('Ogni {n} settimane', { n: every })
    case 'monthly': return every === 1 ? t('Ogni mese') : t('Ogni {n} mesi', { n: every })
  }
}

/** Membro responsabile attuale (per assegnazione a rotazione o fissa). */
export function currentAssignee(task: Task): string | null {
  const a = task.assignment
  if (a.mode === 'member') return a.memberId
  if (a.mode === 'rotation' && a.memberIds.length > 0) {
    return a.memberIds[task.completions % a.memberIds.length]
  }
  return null
}

export function uid(prefix = ''): string {
  return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)
}

/**
 * Stanze già scelte nella richiesta «Quali stanze hai fatto?» al completamento di un'azione con più stanze:
 * dalla singola stanza quella stanza; dalla pagina Oggi quelle da fare adesso (scadute o di oggi), o tutte se nessuna lo è.
 */
export function preselectedRooms(task: Task, roomId?: string, now = Date.now()): string[] {
  const all = taskRooms(task)
  if (roomId && all.includes(roomId)) return [roomId]
  const due = all.filter((r) => { const u = urgencyOf(task, now, r); return u === 'overdue' || u === 'today' })
  return due.length > 0 ? due : all
}

import type { AppDatabase, Task } from '../types'
import { t } from '../i18n'
import { applyFinish } from './finish'

export { AUTO_RUN_MAX_MS, finalizeTimers, isAutoStale, timerLogId } from './finish'

export const MAX_DURATION_MIN = 24 * 60
export const DURATION_PRESETS = [15, 30, 45, 60, 90, 120, 180]

export const isAutoRunning = (task: Task): boolean => !!task.autoRunSince && !task.runningUntil && !task.archived
export const isRunning = (task: Task): boolean => (!!task.runningUntil || !!task.autoRunSince) && !task.archived
export const remainingMs = (task: Task, now = Date.now()): number => Math.max(0, (task.runningUntil ?? 0) - now)

/** «45 min», «1 h», «1 h 30» */
export function durationLabel(min: number): string {
  if (min < 60) return t('{n} min', { n: min })
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? t('{n} h', { n: h }) : t('{h} h {m}', { h, m })
}

/** Tempo che manca, per l'elenco: «tra 23 min», «tra 1 h 05». */
export function remainingLabel(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return t('tra {n} min', { n: min })
  const h = Math.floor(min / 60)
  const m = min % 60
  return t('tra {h} h {m}', { h, m: String(m).padStart(2, '0') })
}

export const timeOfDay = (ts: number): string => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Avvia il timer di un'azione (se ha una durata). */
/** `memberId` vuoto = nessun assegnatario: a fine tempo l'azione si completa senza stelle, finché qualcuno non se la assegna. */
export function startRunning(task: Task, memberId: string | undefined, now = Date.now(), rooms?: string[]): Task {
  const min = Math.min(MAX_DURATION_MIN, Math.max(1, task.durationMin ?? 0))
  return { ...task, runningUntil: now + min * 60_000, runningBy: memberId || undefined, runningRooms: rooms && rooms.length > 0 ? rooms : undefined, updatedAt: now }
}

/** «Completa ora»: finisce subito un'azione in corso, senza aspettare la fine della durata. */
export function finishEarly(db: AppDatabase, taskId: string, now = Date.now(), end = now): AppDatabase {
  const x = db.tasks.find((y) => y.id === taskId)
  return x?.runningUntil ? applyFinish(db, [{ task: x, end, early: true }], now) : db
}

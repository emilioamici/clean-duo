import type { AppDatabase } from '../types'
import { isEventDriven } from './deps'

/**
 * Annulla un completamento dalla cronologia (ci si è sbagliati a spuntare): toglie il log (e quindi le stelle) e fa tornare l'azione
 * «da fare», come prima di quel completamento. Il log si segna come eliminato (lapide) perché non riappaia dagli altri dispositivi.
 */
export function undoCompletion(d: AppDatabase, logId: string, now = Date.now()): AppDatabase {
  const log = d.logs.find((l) => l.id === logId)
  if (!log) return d
  const logs = d.logs.filter((l) => l.id !== logId)
  if (log.skipped) {
    // salto annullata: l'azione torna com'era (solo se non è stata saltata di nuovo dopo)
    const tasks = d.tasks.map((x) => (x.id === log.taskId && x.skippedAt === log.at ? { ...x, skippedAt: log.prevSkip ?? undefined, updatedAt: now } : x))
    return { ...d, tasks, logs, tombstones: { ...d.tombstones, [logId]: now } }
  }
  const tasks = d.tasks.map((x) => {
    if (x.id === log.taskId && x.lastCompletedAt === log.at) {
      // era l'ultimo completamento: si torna al precedente (o a «mai fatta»)
      // il log ricorda lo stato di prima; per i log vecchi si ricava dallo storico
      const rest = logs.filter((l) => l.taskId === x.id).map((l) => l.at)
      const before = log.prev !== undefined ? log.prev : rest.length ? Math.max(...rest) : null
      return {
        ...x, lastCompletedAt: before, roomDone: log.prevRoomDone ?? undefined, completions: Math.max(0, x.completions - 1), archived: false,
        triggeredAt: isEventDriven(x) ? log.prevTrigger ?? x.triggeredAt : x.triggeredAt, updatedAt: now,
      }
    }
    // chi dipendeva da questa azione e si era attivato per quel completamento, torna in attesa
    if (x.afterTaskId === log.taskId && x.triggeredAt === log.at) return { ...x, triggeredAt: null, updatedAt: now }
    return x
  })
  return { ...d, tasks, logs, tombstones: { ...d.tombstones, [logId]: now } }
}

/**
 * Riassegna del tutto un completamento a un altro membro: da ora le stelle sono sue. Chi aveva aiutato resta (se non è il nuovo titolare).
 * Un completamento automatico (da dispositivo, senza membro né stelle) diventa un completamento normale con le stelle dell'azione.
 * Il segno `updatedAt` fa vincere la modifica nel merge.
 */
export function reassignCompletion(d: AppDatabase, logId: string, memberId: string, now = Date.now()): AppDatabase {
  const log = d.logs.find((l) => l.id === logId)
  if (!log || !d.members.some((m) => m.id === memberId) || (log.memberId === memberId && !log.auto)) return d
  const task = d.tasks.find((x) => x.id === log.taskId)
  const logs = d.logs.map((l) => {
    if (l.id !== logId) return l
    const { auto: _auto, ...rest } = l
    return { ...rest, memberId, stars: l.auto || !l.memberId ? (l.stars > 0 ? l.stars : task?.stars ?? 0) : l.stars, with: (l.with ?? []).filter((id) => id !== memberId), updatedAt: now }
  })
  return { ...d, logs }
}

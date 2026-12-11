import type { Task } from '../types'

/** L'azione aspetta il completamento di un'altra e non è ancora stata attivata. */
/** L'azione non ha una scadenza propria: parte quando un'altra azione è completata o quando un dispositivo lo segnala. */
export const isEventDriven = (task: Task): boolean => !!(task.afterTaskId || task.onEvent)

/** «Su richiesta»: senza ricorrenza né attese. Dopo il completamento resta sempre visibile e si può rifare quando serve. */
export const isOnDemand = (task: Task): boolean => task.recurrence.type === 'once' && !isEventDriven(task)

/** Le azioni su richiesta non si archiviano più: quelle già archiviate (versioni precedenti) tornano visibili. */
export const reviveOnDemand = (task: Task): Task => (task.archived && isOnDemand(task) ? { ...task, archived: false } : task)

/**
 * Un'azione «su richiesta» appena creata (o appena resa tale) non va tra le cose da fare: ci va solo quando la si segna «da fare».
 * `null` = non da fare; le azioni più vecchie, senza il campo, restano da fare finché non vengono fatte (vedi `nextDue`).
 */
export const initialTodoAt = (t: Pick<Task, 'recurrence' | 'afterTaskId' | 'onEvent'>): null | undefined => (t.recurrence.type === 'once' && !t.afterTaskId && !t.onEvent ? null : undefined)

/** Un'azione con scadenza appena creata (o resa tale) non va subito tra le cose da fare: la prima scadenza viene dopo un periodo. */
export const initialSince = (t: Pick<Task, 'recurrence' | 'afterTaskId' | 'onEvent'>, now: number): number | undefined => (t.recurrence.type !== 'once' && !t.afterTaskId && !t.onEvent ? now : undefined)

/**
 * Si può togliere dai to-do (senza completarla)? Qualsiasi azione che ora è da fare (`inTodo`): una «su richiesta» segnata da fare, una messa
 * da fare da un'automazione o da un'altra azione, una con scadenza scaduta o di oggi (in quel caso si «salta» questa volta).
 */
export const canClearTodo = (task: Task, inTodo: boolean): boolean => !task.archived && inTodo

/**
 * Toglie l'azione dai to-do: una «su richiesta» torna non da fare, una a evento torna in attesa del prossimo segnale,
 * una con scadenza viene saltata (la prossima scadenza si conta da ora, come dopo un completamento, ma senza stelle).
 */
export const clearTodo = (task: Task, now: number): Task =>
  isOnDemand(task) ? { ...task, todoAt: null, updatedAt: now }
    : isEventDriven(task) ? { ...task, triggeredAt: null, updatedAt: now }
      : { ...task, skippedAt: now, updatedAt: now }

export const isWaiting = (task: Task): boolean => isEventDriven(task) && !task.triggeredAt && !task.archived

/**
 * Quando `doneId` viene completata (o, se a tempo, finisce), le azioni che dipendono da lei diventano «da fare».
 * Se erano già attive resta la data più vecchia (non si rimandano).
 */
export function triggerDependents(tasks: Task[], doneId: string, at: number, now: number): Task[] {
  if (!tasks.some((x) => x.afterTaskId === doneId)) return tasks
  return tasks.map((x) => (x.afterTaskId === doneId && !x.archived ? { ...x, triggeredAt: x.triggeredAt ?? at, updatedAt: now } : x))
}

/** Se l'azione da cui si dipende non esiste più, il legame si toglie (e l'azione torna normale). */
export function unlinkMissing(tasks: Task[]): Task[] {
  const ids = new Set(tasks.map((x) => x.id))
  if (!tasks.some((x) => x.afterTaskId && !ids.has(x.afterTaskId))) return tasks
  return tasks.map((x) => (x.afterTaskId && !ids.has(x.afterTaskId) ? { ...x, afterTaskId: undefined, triggeredAt: null } : x))
}

/** `taskId` può dipendere da `predId`? No se è se stessa o se `predId` dipende (anche da lontano) da `taskId`: sarebbe un giro chiuso. */
export function canDependOn(tasks: Task[], taskId: string | undefined, predId: string): boolean {
  if (!taskId) return true
  if (taskId === predId) return false
  const byId = new Map(tasks.map((x) => [x.id, x]))
  const seen = new Set<string>()
  for (let cur = byId.get(predId); cur?.afterTaskId; cur = byId.get(cur.afterTaskId)) {
    if (cur.afterTaskId === taskId) return false
    if (seen.has(cur.id)) return false
    seen.add(cur.id)
  }
  return true
}

import type { PersonalTask } from '../types'
import { DAY, startOfDay, startOfWeek } from './due'
import { locale, t } from '../i18n'
import { validTime } from './reminders'
import type { ScheduledReminder } from '../services/push'

export type PersonalPriority = PersonalTask['priority']
export type QuickDue = 'none' | 'today' | 'tomorrow' | 'week'

/** Scadenza rapida: inizio del giorno scelto (`week` = lunedì prossimo). */
export function quickDue(kind: QuickDue, now = Date.now()): number | null {
  const today = startOfDay(now)
  if (kind === 'today') return today
  if (kind === 'tomorrow') return today + DAY
  if (kind === 'week') return new Date(startOfWeek(now)).setDate(new Date(startOfWeek(now)).getDate() + 7)
  return null
}

/** «Oggi», «Domani», «Ieri», il giorno della settimana entro 6 giorni, altrimenti la data. */
export function personalDueLabel(dueAt: number, now = Date.now()): string {
  const diff = Math.round((startOfDay(dueAt) - startOfDay(now)) / DAY)
  if (diff === 0) return t('Oggi')
  if (diff === 1) return t('Domani')
  if (diff === -1) return t('Ieri')
  if (diff > 1 && diff < 7) return new Intl.DateTimeFormat(locale(), { weekday: 'long' }).format(new Date(dueAt))
  const sameYear = new Date(dueAt).getFullYear() === new Date(now).getFullYear()
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(new Date(dueAt))
}

/** Momento della notifica: giorno di scadenza all'ora scelta (null se manca la data o l'ora). */
export function personalAlarmAt(x: Pick<PersonalTask, 'dueAt' | 'time'>): number | null {
  if (x.dueAt == null || !x.time || !validTime(x.time)) return null
  const [hh, mm] = x.time.split(':').map(Number)
  return new Date(startOfDay(x.dueAt)).setHours(hh, mm, 0, 0)
}

/** Scadenza con l'ora, se c'è (per ordinare: nello stesso giorno prima quelli con l'ora, in ordine di ora). */
const dueMoment = (x: PersonalTask): number => personalAlarmAt(x) ?? (x.dueAt == null ? 8.64e15 : startOfDay(x.dueAt) + DAY - 1)

/** Prima la priorità (1 è la più alta), poi la scadenza (con l'ora), poi l'ordine di creazione. */
const byUrgency = (a: PersonalTask, b: PersonalTask) =>
  a.priority - b.priority || dueMoment(a) - dueMoment(b) || a.createdAt - b.createdAt

/** Chiave di una notifica: cambia se cambiano giorno o ora, così un task spostato avvisa di nuovo. */
export const personalAlarmKey = (x: PersonalTask, at: number): string => `personal:${x.id}:${at}`

/** Testo della notifica di un task personale. */
export function personalAlarmText(x: PersonalTask): { title: string; body: string } {
  return { title: `⏰ ${x.title}`, body: x.notes?.trim() || t('Task personale delle {time}', { time: x.time ?? '' }) }
}

/** I task da fare di `memberId` con un'ora nei prossimi `days` giorni: il server li notifica anche con l'app chiusa. */
export function buildPersonalAlarms(all: PersonalTask[] | undefined, memberId: string | null | undefined, now = Date.now(), days = 7): ScheduledReminder[] {
  if (!memberId) return []
  const out: ScheduledReminder[] = []
  for (const x of all ?? []) {
    if (x.memberId !== memberId || x.doneAt) continue
    const at = personalAlarmAt(x)
    if (at === null || at <= now + 30_000 || at > now + days * DAY) continue
    out.push({ at, tag: personalAlarmKey(x, at).replace(/:/g, '-'), ...personalAlarmText(x) })
  }
  return out.sort((a, b) => a.at - b.at)
}

/**
 * I task il cui orario è arrivato da meno di `windowMs` e non ancora avvisati su questo dispositivo (`seen`):
 * li mostra l'app aperta (campanella, avviso e, senza server, notifica del telefono).
 */
export function duePersonalAlarms(all: PersonalTask[] | undefined, memberId: string | null | undefined, seen: ReadonlySet<string>, now = Date.now(), windowMs = 3600_000): Array<{ task: PersonalTask; at: number; key: string }> {
  if (!memberId) return []
  const out: Array<{ task: PersonalTask; at: number; key: string }> = []
  for (const x of all ?? []) {
    if (x.memberId !== memberId || x.doneAt) continue
    const at = personalAlarmAt(x)
    if (at === null || at > now || now - at > windowMs) continue
    const key = personalAlarmKey(x, at)
    if (!seen.has(key)) out.push({ task: x, at, key })
  }
  return out.sort((a, b) => a.at - b.at)
}

export interface PersonalGroups {
  overdue: PersonalTask[]
  today: PersonalTask[]
  upcoming: PersonalTask[]
  nodate: PersonalTask[]
  done: PersonalTask[]
}

/** I task di un membro, divisi come in Todoist: in ritardo, oggi, in arrivo, senza data e completati (i più recenti prima). */
export function groupPersonal(all: PersonalTask[] | undefined, memberId: string | null | undefined, now = Date.now(), doneLimit = 30): PersonalGroups {
  const mine = memberId ? (all ?? []).filter((x) => x.memberId === memberId) : []
  const open = mine.filter((x) => !x.doneAt)
  const today = startOfDay(now)
  const due = (x: PersonalTask) => (x.dueAt == null ? null : startOfDay(x.dueAt))
  return {
    overdue: open.filter((x) => due(x) !== null && due(x)! < today).sort((a, b) => (due(a)! - due(b)!) || byUrgency(a, b)),
    today: open.filter((x) => due(x) === today).sort(byUrgency),
    upcoming: open.filter((x) => due(x) !== null && due(x)! > today).sort((a, b) => (due(a)! - due(b)!) || byUrgency(a, b)),
    nodate: open.filter((x) => due(x) === null).sort(byUrgency),
    done: mine.filter((x) => !!x.doneAt).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)).slice(0, doneLimit),
  }
}

/** Quanti ne restano da fare oggi (in ritardo + di oggi). */
export const personalTodayCount = (g: PersonalGroups): number => g.overdue.length + g.today.length

/** In ritardo: scadenza in un giorno passato, oppure oggi con l'ora già passata (come li colora la lista). */
export const isPersonalLate = (x: PersonalTask, now = Date.now()): boolean => {
  if (x.doneAt || x.dueAt == null) return false
  const alarm = personalAlarmAt(x)
  return startOfDay(x.dueAt) < startOfDay(now) || (alarm !== null && alarm < now)
}

/** Quanti task di `memberId` sono in ritardo (il numero sul badge della scheda). */
export const personalLateCount = (all: PersonalTask[] | undefined, memberId: string | null | undefined, now = Date.now()): number =>
  memberId ? (all ?? []).filter((x) => x.memberId === memberId && isPersonalLate(x, now)).length : 0

export interface PersonalSummary {
  /** da fare oggi (in ritardo compresi) */
  todo: number
  /** di cui in ritardo */
  late: number
  /** completati oggi */
  doneToday: number
  /** in arrivo nei prossimi 7 giorni */
  week: number
  /** % della giornata fatta: completati oggi / (completati oggi + da fare oggi); 100 se non c'è nulla */
  pct: number
}

/** Riepilogo in cima alla pagina, come la scheda della pagina Oggi. */
export function personalSummary(all: PersonalTask[] | undefined, memberId: string | null | undefined, now = Date.now()): PersonalSummary {
  const g = groupPersonal(all, memberId, now, Infinity)
  const today = startOfDay(now)
  const todo = g.overdue.length + g.today.length
  const late = personalLateCount(all, memberId, now)
  const doneToday = g.done.filter((x) => (x.doneAt ?? 0) >= today).length
  const week = g.upcoming.filter((x) => startOfDay(x.dueAt!) < today + 8 * DAY).length
  return { todo, late, doneToday, week, pct: todo + doneToday === 0 ? 100 : Math.round((doneToday / (todo + doneToday)) * 100) }
}

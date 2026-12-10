import type { PersonalTask } from '../types'
import { DAY, startOfDay, startOfWeek } from './due'
import { locale, t } from '../i18n'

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

/** Prima la priorità (1 è la più alta), poi la scadenza, poi l'ordine di creazione. */
const byUrgency = (a: PersonalTask, b: PersonalTask) =>
  a.priority - b.priority || (a.dueAt ?? 8.64e15) - (b.dueAt ?? 8.64e15) || a.createdAt - b.createdAt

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

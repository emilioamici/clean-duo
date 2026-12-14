import type { PersonalTask } from '../types'
import { DAY, startOfDay } from './due'
import { validTime } from './reminders'

/** Durata dell'evento per un task con l'ora (minuti). */
const EVENT_MINUTES = 15
/** Senza ora l'evento dura tutto il giorno e l'avviso suona alle 9 di quel giorno. */
const ALL_DAY_ALARM = 'PT9H'

const pad = (n: number) => String(n).padStart(2, '0')
const icsDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
/** Ora locale «fluttuante» (senza fuso): il calendario la legge nel fuso del telefono. */
const icsLocal = (d: Date) => `${icsDate(d)}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const icsUtc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Testo come lo vuole iCalendar (RFC 5545): niente a capo né separatori non protetti. */
export const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')

/** Righe lunghe spezzate a 75 byte, continuando con uno spazio (RFC 5545 §3.1). */
function fold(line: string): string {
  const enc = new TextEncoder()
  if (enc.encode(line).length <= 75) return line
  const parts: string[] = []
  let cur = ''
  let size = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (size + b > (parts.length ? 74 : 75)) { parts.push(cur); cur = ''; size = 0 }
    cur += ch
    size += b
  }
  parts.push(cur)
  return parts.join('\r\n ')
}

/**
 * Evento di calendario (.ics) per un task personale con scadenza, con un avviso del calendario del telefono:
 * suona anche con l'app chiusa, cosa che una web app non può fare da sola. Con l'ora l'evento dura 15 minuti e
 * l'avviso è all'ora del task; senza ora è un evento di tutto il giorno con l'avviso alle 9. `null` senza scadenza.
 * L'UID è fisso per task, così chi lo riesporta dopo una modifica aggiorna lo stesso evento (dove il calendario lo permette).
 */
export function personalTaskIcs(x: Pick<PersonalTask, 'id' | 'title' | 'notes' | 'dueAt' | 'time'>, now = Date.now()): string | null {
  if (x.dueAt == null) return null
  const day = new Date(startOfDay(x.dueAt))
  const timed = !!x.time && validTime(x.time)
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CleanDuo//Personal tasks//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:personal-${x.id}@cleanduo`,
    `DTSTAMP:${icsUtc(now)}`,
  ]
  if (timed) {
    const [hh, mm] = x.time!.split(':').map(Number)
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm)
    lines.push(`DTSTART:${icsLocal(start)}`, `DTEND:${icsLocal(new Date(start.getTime() + EVENT_MINUTES * 60_000))}`)
  } else {
    lines.push(`DTSTART;VALUE=DATE:${icsDate(day)}`, `DTEND;VALUE=DATE:${icsDate(new Date(startOfDay(day.getTime() + DAY + 3_600_000)))}`)
  }
  lines.push(`SUMMARY:${icsEscape(x.title.trim())}`)
  if (x.notes?.trim()) lines.push(`DESCRIPTION:${icsEscape(x.notes.trim())}`)
  lines.push(
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(x.title.trim())}`, `TRIGGER:${timed ? 'PT0M' : ALL_DAY_ALARM}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  )
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** Nome del file: il titolo senza caratteri strani, al massimo 40 caratteri. */
export function icsFileName(title: string): string {
  const base = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40)
  return `${base || 'task'}.ics`
}

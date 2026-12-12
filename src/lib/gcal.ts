import type { PersonalTask } from '../types'
import { DAY, startOfDay } from './due'
import { validTime } from './reminders'

/**
 * Sincronizzazione dei task personali con Google Calendar (calendario principale di chi li ha creati).
 * Ogni task ha un ID evento fisso (ricavato dal suo ID): più dispositivi possono scrivere lo stesso evento senza doppioni.
 * Ogni dispositivo ricorda l'ultima versione che ha scritto (impronta) e rimanda solo ciò che è cambiato.
 */

/** Durata dell'evento di un task con l'ora (minuti). */
export const EVENT_MINUTES = 15
/** Impronta registrata per un task che non deve stare nel calendario (evento tolto o mai creato). */
export const ABSENT = '-'

/** ID evento valido per Google (base32hex minuscolo: 0-9 a-v, 5-1024 caratteri), sempre uguale per lo stesso task. */
export function gcalEventId(taskId: string): string {
  const ALPHA = '0123456789abcdefghijklmnopqrstuv'
  let bits = 0
  let val = 0
  let out = 'cd'
  for (const b of new TextEncoder().encode(taskId)) {
    val = (val << 8) | b
    bits += 8
    while (bits >= 5) { out += ALPHA[(val >>> (bits - 5)) & 31]; bits -= 5 }
  }
  if (bits > 0) out += ALPHA[(val << (5 - bits)) & 31]
  return out.slice(0, 1024)
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const localDateTime = (d: Date) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`

export interface GcalEvent {
  summary: string
  description?: string
  start: { date: string } | { dateTime: string; timeZone: string }
  end: { date: string } | { dateTime: string; timeZone: string }
  reminders: { useDefault: boolean; overrides?: Array<{ method: 'popup'; minutes: number }> }
  status: 'confirmed'
  transparency: 'transparent'
  extendedProperties: { private: { cleanduoTask: string } }
}

/**
 * L'evento di un task da fare con scadenza (null se non deve stare nel calendario).
 * Con l'ora: 15 minuti con l'avviso del telefono all'ora esatta. Senza ora: tutto il giorno, con gli avvisi
 * predefiniti di Google Calendar per gli eventi di un giorno intero (si scelgono nelle impostazioni di Calendar).
 * «Libero» nella disponibilità, così non blocca l'agenda.
 */
export function gcalEventFor(x: PersonalTask, timeZone: string): GcalEvent | null {
  if (x.doneAt || x.dueAt == null) return null
  const day = new Date(startOfDay(x.dueAt))
  const timed = !!x.time && validTime(x.time)
  let start: GcalEvent['start']
  let end: GcalEvent['end']
  if (timed) {
    const [hh, mm] = x.time!.split(':').map(Number)
    const s = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm)
    start = { dateTime: localDateTime(s), timeZone }
    end = { dateTime: localDateTime(new Date(s.getTime() + EVENT_MINUTES * 60_000)), timeZone }
  } else {
    start = { date: ymd(day) }
    end = { date: ymd(new Date(startOfDay(day.getTime() + DAY + 3_600_000))) }
  }
  const notes = x.notes?.trim()
  return {
    summary: x.title.trim(),
    ...(notes ? { description: notes } : {}),
    start, end,
    reminders: timed ? { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] } : { useDefault: true },
    status: 'confirmed',
    transparency: 'transparent',
    extendedProperties: { private: { cleanduoTask: x.id } },
  }
}

/** Impronta di un evento: se non cambia, non si riscrive. */
export function gcalHash(e: GcalEvent | null): string {
  if (!e) return ABSENT
  const s = JSON.stringify(e)
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

const RECENT = 60 * DAY

export type GcalOp =
  | { kind: 'put'; taskId: string; eventId: string; event: GcalEvent; hash: string }
  | { kind: 'del'; taskId: string; eventId: string }

/**
 * Le operazioni da fare per allineare il calendario ai task personali di `memberId`.
 * `synced`: impronte già scritte da questo dispositivo (taskId → impronta o ABSENT).
 * Un task completato, senza data o eliminato che questo dispositivo non conosce ancora si toglie una volta sola
 * (potrebbe averlo messo nel calendario un altro dispositivo), se modificato negli ultimi 60 giorni; poi resta segnato come assente.
 */
export function planGcalSync(all: PersonalTask[] | undefined, memberId: string, synced: Record<string, string>, timeZone: string, now = Date.now(), max = 25): GcalOp[] {
  const ops: GcalOp[] = []
  const seen = new Set<string>()
  for (const x of all ?? []) {
    if (x.memberId !== memberId) continue
    seen.add(x.id)
    const event = gcalEventFor(x, timeZone)
    const hash = gcalHash(event)
    const prev = synced[x.id]
    if (prev === hash) continue
    if (event) ops.push({ kind: 'put', taskId: x.id, eventId: gcalEventId(x.id), event, hash })
    else if (prev !== undefined || (x.dueAt != null && now - x.updatedAt < RECENT)) ops.push({ kind: 'del', taskId: x.id, eventId: gcalEventId(x.id) })
    else ops.push({ kind: 'del', taskId: x.id, eventId: '' }) // mai stato nel calendario: si segna assente senza chiamare Google
  }
  // task eliminati: li conosceva questo dispositivo e non ci sono più
  for (const [taskId, h] of Object.entries(synced)) if (!seen.has(taskId) && h !== ABSENT) ops.push({ kind: 'del', taskId, eventId: gcalEventId(taskId) })
  return ops.slice(0, max)
}

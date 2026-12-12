import { pushUrl } from './push'
import { ABSENT, type GcalOp } from '../lib/gcal'
import { googleFetch } from './googleDriveService'

/**
 * Apertura di un evento .ics nel calendario del telefono.
 * Sull'iPhone, da app installata, un file creato al volo (blob o data:) non apre il calendario: serve un indirizzo vero
 * che risponda `text/calendar`. Se il Worker ha l'endpoint `/ics` lo si usa (l'app prepara il file, il Worker lo rimanda);
 * altrimenti si scarica il file (Safari, Android, computer: aprendolo si aggiunge al calendario).
 */

let availability: Promise<boolean> | null = null
/** Il Worker ha l'endpoint `/ics`? (Chiamata una volta: la si avvia all'apertura della scheda, così il tocco non aspetta.) */
export function icsEndpointAvailable(): Promise<boolean> {
  const base = pushUrl()
  if (!base) return Promise.resolve(false)
  availability ??= fetch(base + '/health').then((r) => (r.ok ? r.json() : null)).then((j) => !!j?.ics).catch(() => false)
  return availability
}

/** base64url di un testo UTF-8. */
export function base64Url(text: string): string {
  let bin = ''
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Indirizzo del Worker che restituisce l'evento, o null se troppo lungo (note molto lunghe). */
export function icsUrl(base: string, ics: string, fileName: string): string | null {
  const d = base64Url(ics)
  if (d.length > 8192) return null
  return `${base}/ics?n=${encodeURIComponent(fileName.replace(/\.ics$/, ''))}&d=${d}`
}

/** Apre l'evento: via Worker se disponibile (risposta già nota), altrimenti scaricando il file. */
export function openIcs(ics: string, fileName: string, viaWorker: boolean): void {
  const url = viaWorker ? icsUrl(pushUrl(), ics, fileName) : null
  if (url) { window.location.href = url; return }
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60_000)
}

/* ---------- sincronizzazione con Google Calendar ---------- */

const CAL_API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const SYNCED_KEY = 'cleanduo:gcalSynced'

/** Manca il permesso del calendario (va chiesto di nuovo a Google). */
export class CalendarPermissionError extends Error {}
/** L'API di Google Calendar non è attiva nel progetto Google Cloud dell'app. */
export class CalendarApiOffError extends Error {}

export function loadGcalSynced(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SYNCED_KEY) || '{}') as Record<string, string> } catch { return {} }
}
export function saveGcalSynced(m: Record<string, string>): void { try { localStorage.setItem(SYNCED_KEY, JSON.stringify(m)) } catch { /* noop */ } }
export function clearGcalSynced(): void { try { localStorage.removeItem(SYNCED_KEY) } catch { /* noop */ } }

async function check(r: Response, okStatuses: number[] = []): Promise<void> {
  if (r.ok || okStatuses.includes(r.status)) return
  if (r.status === 401 || r.status === 403) {
    const body = (await r.json().catch(() => null)) as { error?: { errors?: Array<{ reason?: string }>; status?: string } } | null
    const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status ?? ''
    if (/rateLimit/i.test(reason)) throw new Error('rate limit')
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason)) throw new CalendarApiOffError(reason)
    throw new CalendarPermissionError(reason || String(r.status))
  }
  throw new Error(`Google Calendar ${r.status}`)
}

/** Scrive un evento con il suo ID fisso: aggiorna se c'è già (anche se era stato tolto), altrimenti lo crea. */
async function putEvent(eventId: string, event: unknown): Promise<void> {
  const body = JSON.stringify(event)
  const headers = { 'Content-Type': 'application/json' }
  const r = await googleFetch(`${CAL_API}/${eventId}`, { method: 'PUT', headers, body })
  if (r.status !== 404) return check(r)
  const c = await googleFetch(CAL_API, { method: 'POST', headers, body: JSON.stringify({ ...(event as object), id: eventId }) })
  if (c.status === 409) return check(await googleFetch(`${CAL_API}/${eventId}`, { method: 'PUT', headers, body })) // creato intanto da un altro dispositivo
  return check(c)
}

/**
 * Esegue le operazioni e aggiorna le impronte salvate su questo dispositivo dopo ognuna (così un errore a metà non rifà tutto).
 * Lancia CalendarPermissionError se manca il permesso; gli altri errori interrompono il giro (si riprova alla prossima modifica).
 */
export async function runGcalSync(ops: GcalOp[], liveTaskIds: Set<string>): Promise<number> {
  const synced = loadGcalSynced()
  let done = 0
  for (const op of ops) {
    if (op.kind === 'put') { await putEvent(op.eventId, op.event); synced[op.taskId] = op.hash }
    else {
      if (op.eventId) await check(await googleFetch(`${CAL_API}/${op.eventId}`, { method: 'DELETE' }), [404, 410])
      if (liveTaskIds.has(op.taskId)) synced[op.taskId] = ABSENT
      else delete synced[op.taskId]
    }
    saveGcalSynced(synced)
    done++
  }
  return done
}

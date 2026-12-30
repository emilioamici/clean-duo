import { alexaHandle } from './alexa'
import { hookDelete, hookRegister, hookTrigger, remindAdd, shortcutAct } from './hook'
import { bridgeAccess, bridgeEnabled, dbRead, dbWrite, houseMine, houseRegister } from './bridge'
import { authCallback, authConfigured, authLogout, authRefresh, authStart } from './auth'
import { OPS, TuyaError, deviceInfo, evalCondition, tuyaConfigured, type Condition, type Op } from './tuya'
import { widgetClaim, widgetDone, widgetList, widgetNew, widgetRevoke, widgetStatus } from './widget'
import { sendWebPush, type PushSubscriptionData, type VapidKeys } from './webpush'

/** Minimo indispensabile dell'archivio KV di Cloudflare (così il codice si prova anche in Node). */
export interface KV {
  get(key: string): Promise<string | null>
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>
  delete(key: string): Promise<void>
  list(opts: { prefix: string; limit?: number }): Promise<{ keys: Array<{ name: string }> }>
}

export interface Env {
  SUBS: KV
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_KEY: string
  /** URL https o mailto: di contatto, inviato ai servizi di push (non un dato personale) */
  VAPID_SUBJECT?: string
  /** facoltativo: ID della skill Alexa (amzn1.ask.skill…); scarta le richieste di altre skill */
  ALEXA_SKILL_ID?: string
  /** fuso orario di casa per il riepilogo di Alexa (predefinito Europe/Rome) */
  ALEXA_TZ?: string
  /** origini autorizzate a chiamare il server, separate da virgola (es. https://utente.github.io) */
  ALLOWED_ORIGINS: string
  /** solo per i test in locale: accetta qualsiasi endpoint di push */
  ALLOW_ANY_PUSH_HOST?: string
  /** solo per i test in locale: indirizzo delle API Google (predefinito: https://www.googleapis.com) */
  GOOGLE_API?: string
  // ----- accesso persistente (facoltativo): client OAuth di Google Cloud e chiave per cifrare i token di rinnovo
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** altri Client ID OAuth (separati da virgola) i cui token il ponte accetta, se l'app usa un client diverso da quello del Worker */
  ALLOWED_CLIENT_IDS?: string
  /** 32 byte casuali in base64url (node worker/scripts/generate-session-key.mjs) */
  SESSION_KEY?: string
  /** solo test: indirizzi di Google per OAuth */
  GOOGLE_AUTH_URL?: string
  GOOGLE_OAUTH_API?: string
  // ----- Tuya (facoltativo): chiavi del progetto su Tuya IoT Platform
  TUYA_ACCESS_ID?: string
  TUYA_ACCESS_SECRET?: string
  /** data center, es. https://openapi.tuyaeu.com (Europa, predefinito), https://openapi.tuyaus.com (America), https://openapi.tuyain.com (India) */
  TUYA_ENDPOINT?: string
  /** ogni quanti minuti si controllano i dispositivi (multiplo di 5, predefinito 60 = ogni ora) */
  TUYA_POLL_MINUTES?: string
}

/** Servizi di push dei browser: gli unici indirizzi a cui il server accetta di inviare. */
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'push.apple.com', 'push.services.mozilla.com', 'notify.windows.com']
const MAX_RECIPIENTS = 20
const MAX_DEVICES_PER_USER = 5
const TTL_SECONDS = 90 * 24 * 3600
const RENEW_AFTER_MS = 30 * 24 * 3600 * 1000

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

interface StoredSub extends PushSubscriptionData { added: number }
const key = (fileId: string, email: string) => `s:${fileId}:${email.toLowerCase()}`
export const validFileId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{10,100}$/.test(s)
export const validEmail = (s: unknown): s is string => typeof s === 'string' && s.length < 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

function validSubscription(env: Env, s: unknown): s is PushSubscriptionData {
  const o = s as PushSubscriptionData
  if (!o || typeof o.endpoint !== 'string' || !o.keys || typeof o.keys.p256dh !== 'string' || typeof o.keys.auth !== 'string') return false
  let u: URL
  try { u = new URL(o.endpoint) } catch { return false }
  if (env.ALLOW_ANY_PUSH_HOST === 'true') return true // solo sviluppo locale
  if (u.protocol !== 'https:') return false
  return PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))
}

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  return allowed.includes(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
    : {}
}

/**
 * Verifica il token Google dell'utente: ritorna la sua email (verificata da Google) e controlla che abbia
 * accesso al file del database indicato. Il server non salva mai il token.
 */
export async function authenticate(env: Env, req: Request, fileId: string, directOnly = false): Promise<string> {
  const google = env.GOOGLE_API || 'https://www.googleapis.com'
  const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!token) throw new HttpError(401, 'Accesso mancante')
  const auth = { Authorization: `Bearer ${token}` }
  const about = await fetch(`${google}/drive/v3/about?fields=user(emailAddress)`, { headers: auth })
  if (about.status === 401) throw new HttpError(401, 'Sessione Google non valida o scaduta')
  if (!about.ok) throw new HttpError(502, 'Google non risponde')
  const email = ((await about.json()) as { user?: { emailAddress?: string } }).user?.emailAddress
  if (!email) throw new HttpError(401, 'Account Google non riconosciuto')
  const file = await fetch(`${google}/drive/v3/files/${encodeURIComponent(fileId)}?fields=id&supportsAllDrives=true`, { headers: auth })
  if (file.status === 404 || file.status === 403) {
    // niente accesso diretto (permesso `drive.file`): passa chi ha il file condiviso e la casa collegata al ponte
    if (!directOnly && (await bridgeAccess(env, token, email, fileId))) return email.toLowerCase()
    throw new HttpError(403, 'Nessun accesso al database della famiglia')
  }
  if (!file.ok) throw new HttpError(502, 'Google non risponde')
  return email.toLowerCase()
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const text = await req.text()
    if (text.length > 8000) throw new HttpError(413, 'Richiesta troppo grande')
    const o = JSON.parse(text)
    if (!o || typeof o !== 'object') throw new Error()
    return o as Record<string, unknown>
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, 'Richiesta non valida')
  }
}

export async function loadSubs(env: Env, fileId: string, email: string): Promise<StoredSub[]> {
  try { return (JSON.parse((await env.SUBS.get(key(fileId, email))) ?? '[]') as StoredSub[]) } catch { return [] }
}
const saveSubs = (env: Env, fileId: string, email: string, list: StoredSub[]) =>
  list.length ? env.SUBS.put(key(fileId, email), JSON.stringify(list), { expirationTtl: TTL_SECONDS }) : env.SUBS.delete(key(fileId, email))

/** Registra (o rinnova) un dispositivo dell'utente. Scrive solo se serve: il piano gratuito di KV ha un limite di scritture al giorno. */
async function subscribe(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  if (!validSubscription(env, body.subscription)) throw new HttpError(400, 'Sottoscrizione non valida')
  const email = await authenticate(env, req, body.fileId)
  const sub = body.subscription
  const list = await loadSubs(env, body.fileId, email)
  const known = list.find((s) => s.endpoint === sub.endpoint)
  if (known && known.keys.p256dh === sub.keys.p256dh && known.keys.auth === sub.keys.auth && Date.now() - known.added < RENEW_AFTER_MS) return { ok: true, devices: list.length }
  const next = [{ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, added: Date.now() }, ...list.filter((s) => s.endpoint !== sub.endpoint)].slice(0, MAX_DEVICES_PER_USER)
  await saveSubs(env, body.fileId, email, next)
  return { ok: true, devices: next.length }
}

async function unsubscribe(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId) || typeof body.endpoint !== 'string') throw new HttpError(400, 'Richiesta non valida')
  const email = await authenticate(env, req, body.fileId)
  const list = await loadSubs(env, body.fileId, email)
  await saveSubs(env, body.fileId, email, list.filter((s) => s.endpoint !== body.endpoint))
  return { ok: true }
}

/** Invia una notifica ai dispositivi dei destinatari (che devono essersi iscritti allo stesso database). */
async function notify(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  const recipients = Array.isArray(body.recipients) ? [...new Set(body.recipients.filter(validEmail).map((e) => e.toLowerCase()))] : []
  if (!recipients.length || recipients.length > MAX_RECIPIENTS) throw new HttpError(400, 'Destinatari non validi')
  const title = typeof body.title === 'string' ? body.title.slice(0, 120) : ''
  const text = typeof body.body === 'string' ? body.body.slice(0, 300) : ''
  if (!title) throw new HttpError(400, 'Titolo mancante')
  const tag = typeof body.tag === 'string' ? body.tag.slice(0, 100) : undefined
  const sender = await authenticate(env, req, body.fileId)

  const vapid: VapidKeys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || 'https://example.invalid/' }
  // chi scrive non riceve la propria notifica, tranne nella prova ("test": true) che può indirizzarsi solo a se stesso
  const targets = body.test === true ? recipients.filter((r) => r === sender) : recipients.filter((r) => r !== sender)
  let sent = 0, failed = 0, removed = 0
  const codes: number[] = [] // risposte dei servizi di push per gli invii non riusciti (0 = errore di rete)
  for (const email of targets) {
    const list = await loadSubs(env, body.fileId, email)
    const keep: StoredSub[] = []
    for (const s of list) {
      const r = await sendWebPush(s, { title, body: text, tag }, vapid)
      if (r.status >= 200 && r.status < 300) { sent++; keep.push(s) }
      else if (r.gone) removed++
      else { failed++; codes.push(r.status); keep.push(s) }
    }
    if (keep.length !== list.length) await saveSubs(env, body.fileId, email, keep)
  }
  return codes.length ? { ok: true, sent, failed, removed, codes } : { ok: true, sent, failed, removed }
}

/** Invia una notifica ai dispositivi di alcuni membri (chi non è iscritto si salta). Non lancia: una notifica persa non annulla ciò che la causa. */
export async function pushTo(env: Env, fileId: string, emails: string[], message: { title: string; body: string; tag?: string }): Promise<void> {
  const vapid: VapidKeys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || 'https://example.invalid/' }
  for (const email of emails) for (const s of await loadSubs(env, fileId, email)) await sendWebPush(s, message, vapid).catch(() => undefined)
}

interface ScheduledItem { at: number; title: string; body: string; tag?: string }
const MAX_SCHEDULED = 20
const rkey = (fileId: string, email: string) => `r:${fileId}:${email.toLowerCase()}`

/**
 * Promemoria programmati: il dispositivo dice QUANDO inviare cosa a se stesso (max 8 voci, sostituiscono le precedenti).
 * Il server non conosce il database: invia il testo ricevuto all'ora indicata (cron ogni 5 minuti).
 */
async function schedule(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  const email = await authenticate(env, req, body.fileId)
  const now = Date.now()
  const items: ScheduledItem[] = (Array.isArray(body.items) ? body.items : [])
    .filter((x): x is ScheduledItem => !!x && typeof x.at === 'number' && typeof x.title === 'string' && x.title.length > 0)
    .filter((x) => x.at > now - 60_000 && x.at < now + 10 * 24 * 3600 * 1000)
    .slice(0, MAX_SCHEDULED)
    .map((x) => ({ at: Math.floor(x.at), title: x.title.slice(0, 120), body: typeof x.body === 'string' ? x.body.slice(0, 300) : '', tag: typeof x.tag === 'string' ? x.tag.slice(0, 100) : undefined }))
  if (!items.length) await env.SUBS.delete(rkey(body.fileId, email))
  else {
    await env.SUBS.put(rkey(body.fileId, email), JSON.stringify(items), { expirationTtl: 11 * 24 * 3600 })
    await noteDue(env, Math.min(...items.map((x) => x.at)))
  }
  return { ok: true, scheduled: items.length }
}


interface TimerItem { at: number; title: string; body: string; tag?: string; recipients: string[] }
const tkey = (fileId: string, id: string) => `m:${fileId}:${id}`
const validTimerId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{3,80}$/.test(s)

/**
 * Timer di un'azione con durata: il dispositivo che la avvia dice quando e a chi inviare la notifica di fine
 * (anche con l'app chiusa). Max 24 ore, max 20 destinatari. `cancel: true` lo annulla.
 */
async function timer(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  if (!validTimerId(body.id)) throw new HttpError(400, 'Timer non valido')
  await authenticate(env, req, body.fileId)
  if (body.cancel === true) { await env.SUBS.delete(tkey(body.fileId, body.id)); return { ok: true } }
  const now = Date.now()
  const at = typeof body.at === 'number' ? Math.floor(body.at) : 0
  const recipients = Array.isArray(body.recipients) ? [...new Set(body.recipients.filter(validEmail).map((e) => e.toLowerCase()))] : []
  const title = typeof body.title === 'string' ? body.title.slice(0, 120) : ''
  if (!title || !recipients.length || recipients.length > MAX_RECIPIENTS) throw new HttpError(400, 'Richiesta non valida')
  if (at < now - 60_000 || at > now + 25 * 3600 * 1000) throw new HttpError(400, 'Orario non valido')
  const item: TimerItem = { at, title, body: typeof body.body === 'string' ? body.body.slice(0, 300) : '', tag: typeof body.tag === 'string' ? body.tag.slice(0, 100) : undefined, recipients }
  await env.SUBS.put(tkey(body.fileId, body.id), JSON.stringify(item), { expirationTtl: 27 * 3600 })
  await noteDue(env, at)
  return { ok: true }
}

/**
 * Quando scade la prossima notifica programmata (promemoria o timer). Il cron gira ogni 5 minuti: senza questo segno ogni giro faceva due `list`
 * (576 al giorno su 1000 gratuiti). Ora legge una chiave e si ferma finché non c'è nulla da inviare.
 */
const DUE_KEY = 'due:next'
const NEVER = 8_000_000_000_000_000
async function noteDue(env: Env, at: number): Promise<void> {
  const cur = Number(await env.SUBS.get(DUE_KEY))
  if (!cur || at < cur) await env.SUBS.put(DUE_KEY, String(Math.floor(at)))
}

/** Cron: invia le notifiche di fine durata arrivate a scadenza. */
async function runTimers(env: Env, now: number, vapid: VapidKeys, track: { next: number }): Promise<number> {
  const { keys } = await env.SUBS.list({ prefix: 'm:', limit: 1000 })
  let sent = 0
  for (const { name } of keys) {
    const [, fileId] = name.split(':')
    let item: TimerItem | null = null
    try { item = JSON.parse((await env.SUBS.get(name)) ?? 'null') as TimerItem | null } catch { item = null }
    if (!item) { await env.SUBS.delete(name); continue }
    if (item.at > now) { track.next = Math.min(track.next, item.at); continue }
    await env.SUBS.delete(name) // prima di inviare: se il cron si sovrappone non si duplica
    for (const email of item.recipients) {
      const list = await loadSubs(env, fileId, email)
      const keep: StoredSub[] = []
      for (const s of list) {
        const r = await sendWebPush(s, { title: item.title, body: item.body, tag: item.tag }, vapid)
        if (r.status >= 200 && r.status < 300) { sent++; keep.push(s) } else if (!r.gone) keep.push(s)
      }
      if (keep.length !== list.length) await saveSubs(env, fileId, email, keep)
    }
  }
  return sent
}

/** Cron: invia i promemoria arrivati a scadenza. */
export async function runScheduled(env: Env, now = Date.now()): Promise<{ sent: number }> {
  const vapid: VapidKeys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || 'https://example.invalid/' }
  const nextDue = Number(await env.SUBS.get(DUE_KEY))
  if (nextDue && nextDue > now) return { sent: 0 } // niente da inviare prima di allora: nessun `list`
  const track = { next: NEVER }
  const { keys } = await env.SUBS.list({ prefix: 'r:', limit: 1000 })
  let sent = await runTimers(env, now, vapid, track)
  for (const { name } of keys) {
    const [, fileId, email] = name.split(':')
    let items: ScheduledItem[] = []
    try { items = JSON.parse((await env.SUBS.get(name)) ?? '[]') as ScheduledItem[] } catch { items = [] }
    const due = items.filter((x) => x.at <= now)
    const rest = items.filter((x) => x.at > now)
    for (const x of rest) track.next = Math.min(track.next, x.at)
    if (!due.length) continue
    // un solo promemoria per volta (il più recente): se il cron è rimasto fermo non si inviano raffiche
    const last = due[due.length - 1]
    for (const s of await loadSubs(env, fileId, email)) {
      const r = await sendWebPush(s, { title: last.title, body: last.body, tag: last.tag }, vapid)
      if (r.status >= 200 && r.status < 300) sent++
    }
    if (rest.length) await env.SUBS.put(name, JSON.stringify(rest), { expirationTtl: 11 * 24 * 3600 })
    else await env.SUBS.delete(name)
  }
  await env.SUBS.put(DUE_KEY, String(track.next))
  return { sent }
}

/* ------------------------------------------------------------------ Tuya: regole, polling, eventi */

interface TuyaRule extends Condition {
  fileId: string
  ruleId: string
  deviceId: string
  recipients: string[]
  title: string
  body: string
  /** la condizione era già soddisfatta all'ultimo controllo: si segnala solo al passaggio «non soddisfatta → soddisfatta» */
  active: boolean
}
/** `kind`: solo per gli inizi/fini di ciclo (hook); assente per i segnali dei dispositivi Tuya */
export interface AutomationEventItem { id: string; ruleId: string; at: number; kind?: 'start' | 'finish' | 'act' | 'ptask'; /** `act`: azione (id o nome), comando e membro */ task?: string; do?: 'todo' | 'complete' | 'start' | 'finish'; who?: string; /** `ptask`: task personale da creare */ title?: string; notes?: string; due?: string; time?: string; priority?: 1 | 2 | 3 | 4 }

const TU_INDEX = 'tu-index'
const rulekey = (fileId: string, ruleId: string) => `tu:${fileId}:${ruleId}`
export const evKey = (fileId: string) => `ev:${fileId}` // vecchia coda (un solo elemento con tutta la lista): si legge ancora, ma non ci si scrive più
const evItemKey = (fileId: string, id: string) => `evq:${fileId}:${id}`
const EV_TTL = 14 * 24 * 3600
/** Segno «ci sono eventi in coda» per una casa: l'app chiede gli eventi ogni minuto e un `list` a vuoto consuma il limite giornaliero gratuito di KV (1000). */
const evMarker = (fileId: string) => `evm:${fileId}`
const EV_MAX = 50

/**
 * Mette un evento in coda. Ogni evento ha la sua chiave: due segnali che arrivano nello stesso istante (es. due automazioni di Shortcuts
 * che partono insieme) non si sovrascrivono, cosa che accadeva leggendo e riscrivendo un'unica lista.
 */
export async function pushEvent(env: Env, fileId: string, ev: AutomationEventItem): Promise<void> {
  await env.SUBS.put(evItemKey(fileId, ev.id), JSON.stringify(ev), { expirationTtl: EV_TTL })
  await env.SUBS.put(evMarker(fileId), String(ev.at), { expirationTtl: EV_TTL }) // «c'è qualcosa in coda»: le letture a coda vuota non fanno `list`
}

/** Eventi in attesa per una casa (quelli della vecchia lista più quelli per chiave), in ordine di tempo. */
async function readEvents(env: Env, fileId: string): Promise<AutomationEventItem[]> {
  let out: AutomationEventItem[] = []
  try { out = JSON.parse((await env.SUBS.get(evKey(fileId))) ?? '[]') as AutomationEventItem[] } catch { out = [] }
  if (out.length === 0 && !(await env.SUBS.get(evMarker(fileId)))) return [] // coda vuota: nessun `list`
  const { keys } = await env.SUBS.list({ prefix: `evq:${fileId}:`, limit: 100 })
  for (const { name } of keys) {
    try { const e = JSON.parse((await env.SUBS.get(name)) ?? 'null') as AutomationEventItem | null; if (e && !out.some((x) => x.id === e.id)) out.push(e) } catch { /* evento illeggibile: si ignora */ }
  }
  return out.sort((a, b) => a.at - b.at).slice(-EV_MAX)
}
const validRuleId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{3,80}$/.test(s)
const validDeviceId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{8,64}$/.test(s)

function requireTuya(env: Env) {
  if (!tuyaConfigured(env)) throw new HttpError(503, 'Tuya non è configurato sul server (mancano TUYA_ACCESS_ID e TUYA_ACCESS_SECRET).')
}
function tuyaFail(e: unknown): never {
  if (e instanceof HttpError) throw e
  if (e instanceof TuyaError) throw new HttpError(502, `Tuya: ${e.message} (codice ${e.code})`)
  throw new HttpError(502, 'Tuya non risponde')
}
async function readIndex(env: Env): Promise<string[]> {
  try { return JSON.parse((await env.SUBS.get(TU_INDEX)) ?? '[]') as string[] } catch { return [] }
}
const writeIndex = (env: Env, list: string[]) => (list.length ? env.SUBS.put(TU_INDEX, JSON.stringify(list)) : env.SUBS.delete(TU_INDEX))

function parseCondition(body: Record<string, unknown>): Condition {
  const code = body.code, op = body.op, value = body.value
  if (typeof code !== 'string' || !/^[\w.-]{1,64}$/.test(code)) throw new HttpError(400, 'Codice del dato non valido')
  if (typeof op !== 'string' || !OPS.includes(op as Op)) throw new HttpError(400, 'Operatore non valido')
  if (typeof value !== 'string' || value.length > 64) throw new HttpError(400, 'Valore non valido')
  return { code, op: op as Op, value }
}

/** Legge dal vivo i dati di un dispositivo (e, se indicata, valuta una condizione): serve a scegliere il dato giusto. */
async function tuyaStatus(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  if (!validDeviceId(body.deviceId)) throw new HttpError(400, 'ID del dispositivo non valido')
  await authenticate(env, req, body.fileId)
  requireTuya(env)
  try {
    const info = await deviceInfo(env, body.deviceId)
    const cond = body.condition && typeof body.condition === 'object' ? parseCondition(body.condition as Record<string, unknown>) : null
    return { ok: true, ...info, matched: cond ? evalCondition(info.status, cond) : undefined }
  } catch (e) { return tuyaFail(e) }
}

/** Registra (o aggiorna) la regola: da ora il server controlla il dispositivo e segnala quando la condizione si verifica. */
async function tuyaRule(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  if (!validRuleId(body.ruleId)) throw new HttpError(400, 'Regola non valida')
  if (!validDeviceId(body.deviceId)) throw new HttpError(400, 'ID del dispositivo non valido')
  const cond = parseCondition(body)
  const recipients = Array.isArray(body.recipients) ? [...new Set(body.recipients.filter(validEmail).map((e) => e.toLowerCase()))].slice(0, MAX_RECIPIENTS) : []
  await authenticate(env, req, body.fileId)
  requireTuya(env)
  const key = rulekey(body.fileId, body.ruleId)
  let prev: TuyaRule | null = null
  try { prev = JSON.parse((await env.SUBS.get(key)) ?? 'null') as TuyaRule | null } catch { prev = null }
  const same = prev && prev.deviceId === body.deviceId && prev.code === cond.code && prev.op === cond.op && prev.value === cond.value
  const rule: TuyaRule = {
    ...cond, fileId: body.fileId, ruleId: body.ruleId, deviceId: body.deviceId, recipients,
    title: typeof body.title === 'string' ? body.title.slice(0, 120) : 'Clean Duo',
    body: typeof body.body === 'string' ? body.body.slice(0, 300) : '',
    active: same ? !!prev?.active : false, // se la condizione cambia si ricomincia da «non soddisfatta»
  }
  await env.SUBS.put(key, JSON.stringify(rule))
  const idx = await readIndex(env)
  if (!idx.includes(`${body.fileId}:${body.ruleId}`)) await writeIndex(env, [...idx, `${body.fileId}:${body.ruleId}`])
  return { ok: true }
}

async function tuyaRuleDelete(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId) || !validRuleId(body.ruleId)) throw new HttpError(400, 'Richiesta non valida')
  await authenticate(env, req, body.fileId)
  await env.SUBS.delete(rulekey(body.fileId, body.ruleId))
  const idx = await readIndex(env)
  const next = idx.filter((k) => k !== `${body.fileId}:${body.ruleId}`)
  if (next.length !== idx.length) await writeIndex(env, next)
  return { ok: true }
}

/** Segnali in attesa per questa casa (l'app li applica al database e poi li conferma con /automation/ack). */
async function automationEvents(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  await authenticate(env, req, body.fileId)
  // gli eventi di ciclo li vedono solo le app che li sanno applicare (`v` >= 2), i comandi da Shortcuts quelle con `v` >= 3, i task personali `v` >= 4:
  // una versione vecchia li scaricherebbe e li confermerebbe senza usarli
  const v = typeof body.v === 'number' ? body.v : 1
  return { events: (await readEvents(env, body.fileId)).filter((e) => !e.kind || (e.kind === 'ptask' ? v >= 4 : e.kind === 'act' ? v >= 3 : v >= 2)) }
}

async function automationAck(env: Env, req: Request): Promise<unknown> {
  const body = await readJson(req)
  if (!validFileId(body.fileId) || !Array.isArray(body.ids)) throw new HttpError(400, 'Richiesta non valida')
  await authenticate(env, req, body.fileId)
  const ids = new Set(body.ids.filter((x): x is string => typeof x === 'string'))
  for (const id of ids) await env.SUBS.delete(evItemKey(body.fileId, id))
  // vecchia lista (eventi accodati prima di questa versione)
  let list: AutomationEventItem[] = []
  try { list = JSON.parse((await env.SUBS.get(evKey(body.fileId))) ?? '[]') as AutomationEventItem[] } catch { list = [] }
  const rest = list.filter((e) => !ids.has(e.id))
  if (rest.length === 0 && list.length) await env.SUBS.delete(evKey(body.fileId))
  else if (rest.length !== list.length) await env.SUBS.put(evKey(body.fileId), JSON.stringify(rest), { expirationTtl: EV_TTL })
  // coda svuotata: si toglie il segno (e si ricontrolla, nel caso un evento sia arrivato proprio ora)
  if (rest.length === 0 && (await env.SUBS.list({ prefix: `evq:${body.fileId}:`, limit: 1 })).keys.length === 0) {
    await env.SUBS.delete(evMarker(body.fileId))
    if ((await env.SUBS.list({ prefix: `evq:${body.fileId}:`, limit: 1 })).keys.length > 0) await env.SUBS.put(evMarker(body.fileId), String(Date.now()), { expirationTtl: EV_TTL })
  }
  return { ok: true }
}

/**
 * Cron: controlla i dispositivi collegati. Una chiamata a Tuya per dispositivo, anche con più regole.
 * Il segnale parte solo quando la condizione PASSA da non soddisfatta a soddisfatta (poi si riarma quando torna non soddisfatta).
 */
export async function runTuya(env: Env, now = Date.now(), force = false): Promise<{ fired: number }> {
  if (!tuyaConfigured(env)) return { fired: 0 }
  const every = Math.max(5, Number(env.TUYA_POLL_MINUTES) || 60)
  if (!force && Math.floor(now / 60_000) % every >= 5) return { fired: 0 } // il cron gira ogni 5 minuti: si controlla una volta ogni `every`
  const vapid: VapidKeys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || 'https://example.invalid/' }
  const rules: TuyaRule[] = []
  for (const k of await readIndex(env)) {
    const i = k.indexOf(':')
    try { const r = JSON.parse((await env.SUBS.get(rulekey(k.slice(0, i), k.slice(i + 1)))) ?? 'null') as TuyaRule | null; if (r) rules.push(r) } catch { /* regola illeggibile: si ignora */ }
  }
  const byDevice = new Map<string, TuyaRule[]>()
  for (const r of rules) byDevice.set(r.deviceId, [...(byDevice.get(r.deviceId) ?? []), r])
  let fired = 0
  for (const [deviceId, list] of [...byDevice].slice(0, 20)) {
    let status
    try { status = (await deviceInfo(env, deviceId)).status } catch { continue } // errore di rete o di Tuya: si riprova al prossimo giro
    for (const r of list) {
      const met = evalCondition(status, r)
      if (met === r.active) continue
      await env.SUBS.put(rulekey(r.fileId, r.ruleId), JSON.stringify({ ...r, active: met }))
      if (!met) continue
      fired++
      const ev: AutomationEventItem = { id: `${r.ruleId}-${now}`, ruleId: r.ruleId, at: now }
      await pushEvent(env, r.fileId, ev)
      for (const email of r.recipients) {
        for (const s of await loadSubs(env, r.fileId, email)) await sendWebPush(s, { title: r.title, body: r.body, tag: `auto:${ev.id}` }, vapid).catch(() => undefined)
      }
    }
  }
  return { fired }
}

/** Il calendario passato dall'app in `d` (base64url, al massimo ~6 KB): si accetta solo un VCALENDAR con un solo VEVENT. */
export function icsEcho(q: URLSearchParams): Response {
  const bad = () => new Response('Evento non valido', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
  const d = q.get('d') ?? ''
  if (!d || d.length > 8192 || !/^[\w-]+$/.test(d)) return bad()
  let text: string
  try {
    const bin = atob(d.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (d.length % 4)) % 4))
    text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
  } catch { return bad() }
  if (!text.startsWith('BEGIN:VCALENDAR\r\n') || !text.endsWith('END:VCALENDAR\r\n') || (text.match(/BEGIN:VEVENT/g) ?? []).length !== 1) return bad()
  const name = (q.get('n') ?? '').replace(/[^\w-]/g, '').slice(0, 40) || 'task'
  return new Response(text, { status: 200, headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `inline; filename="${name}.ics"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } })
}

export default {
  async scheduled(_e: unknown, env: Env): Promise<void> { await runScheduled(env); await runTuya(env) },

  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = cors(env, req)
    const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })
    const { pathname } = new URL(req.url)
    if (req.method === 'OPTIONS') return new Response(null, { status: headers['Access-Control-Allow-Origin'] ? 204 : 403, headers })
    if (pathname === '/health') return json(200, { ok: true, auth: authConfigured(env), tuya: tuyaConfigured(env), bridge: bridgeEnabled(env), hooks: true, ics: true, widget: bridgeEnabled(env) })
    // evento di calendario di un task personale: l'app non può aprire il calendario dell'iPhone con un file creato
    // al volo (blob/data), serve un indirizzo vero che risponda text/calendar. Il file lo prepara l'app; qui si controlla e si rimanda.
    if (req.method === 'GET' && pathname === '/ics') return icsEcho(new URL(req.url).searchParams)
    // l'accesso persistente passa da due pagine aperte nel browser (GET): Google rimanda qui dopo il consenso
    if (req.method === 'GET' && pathname === '/auth/start') return authStart(env, req)
    if (req.method === 'GET' && pathname === '/auth/callback') return authCallback(env, req)
    // segnali dei dispositivi (IFTTT, Home Assistant, curl…): niente `Origin`, l'accesso è il codice segreto nell'indirizzo
    const hook = /^\/hook\/([\w-]{20,64})\/(start|finish)$/.exec(pathname)
    if (hook && (req.method === 'GET' || req.method === 'POST')) { const r = await hookTrigger(env, hook[1], hook[2] as 'start' | 'finish'); return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }) }
    const act = /^\/do\/([\w-]{20,64})$/.exec(pathname)
    if (act && (req.method === 'GET' || req.method === 'POST')) { const r = await shortcutAct(env, act[1], new URL(req.url).searchParams); return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }) }
    // promemoria da API (Claude, Alexa, curl…): crea un task personale; l'accesso è il codice segreto nell'indirizzo
    const remind = /^\/remind\/([\w-]{20,64})$/.exec(pathname)
    if (remind && (req.method === 'GET' || req.method === 'POST')) {
      const params = new URL(req.url).searchParams
      if (req.method === 'POST') { try { const b = (await req.json()) as Record<string, unknown>; for (const [k, v] of Object.entries(b ?? {})) if (typeof v === 'string' || typeof v === 'number') params.set(k, String(v)) } catch { /* corpo non JSON: valgono i parametri dell'indirizzo */ } }
      const r = await remindAdd(env, remind[1], params)
      return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    }
    // skill di Alexa: la chiama Amazon, niente `Origin`; l'accesso è il codice segreto nell'indirizzo
    const alexa = /^\/alexa\/([\w-]{20,64})(?:\/([\w-]{1,80}))?$/.exec(pathname)
    if (alexa && req.method === 'POST') {
      let body: unknown = null
      try { body = await req.json() } catch { /* corpo non valido: si risponde 400 sotto */ }
      const r = await alexaHandle(env, alexa[1], alexa[2], body)
      return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    }
    // il widget dell'iPhone chiama da fuori dal browser: nessuna origine, il suo token personale è l'unica credenziale
    const widget = pathname === '/widget/list' && req.method === 'GET' ? widgetList : pathname === '/widget/done' && req.method === 'POST' ? widgetDone : pathname === '/widget/new' && req.method === 'GET' ? widgetNew : null
    if (widget && bridgeEnabled(env)) {
      const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
      try { return reply(200, await widget(env, req)) } catch (e) { return e instanceof HttpError ? reply(e.status, { error: e.message }) : reply(500, { error: 'Errore interno' }) }
    }
    if (req.method !== 'POST') return json(404, { error: 'Non trovato' })
    // le chiamate dal browser devono arrivare da un'origine autorizzata
    if (!headers['Access-Control-Allow-Origin']) return json(403, { error: 'Origine non autorizzata' })
    try {
      if (pathname === '/subscribe') return json(200, await subscribe(env, req))
      if (pathname === '/unsubscribe') return json(200, await unsubscribe(env, req))
      if (pathname === '/notify') return json(200, await notify(env, req))
      if (pathname === '/schedule') return json(200, await schedule(env, req))
      if (pathname === '/timer') return json(200, await timer(env, req))
      if (pathname === '/tuya/status') return json(200, await tuyaStatus(env, req))
      if (pathname === '/tuya/rule') return json(200, await tuyaRule(env, req))
      if (pathname === '/tuya/rule/delete') return json(200, await tuyaRuleDelete(env, req))
      if (pathname === '/automation/events') return json(200, await automationEvents(env, req))
      if (pathname === '/automation/ack') return json(200, await automationAck(env, req))
      if (pathname === '/hook/register') return json(200, await hookRegister(env, req))
      if (pathname === '/hook/delete') return json(200, await hookDelete(env, req))
      if (pathname === '/house/register') return json(200, await houseRegister(env, req))
      if (pathname === '/house/mine') return json(200, await houseMine(env, req))
      if (pathname === '/db/read') return json(200, await dbRead(env, req))
      if (pathname === '/db/write') return json(200, await dbWrite(env, req))
      if (pathname === '/widget/status') return json(200, await widgetStatus(env, req))
      if (pathname === '/widget/claim') return json(200, await widgetClaim(env, req))
      if (pathname === '/widget/revoke') return json(200, await widgetRevoke(env, req))
      if (pathname === '/auth/refresh') { const r = await authRefresh(env, req); return json(r.status, r.body) }
      if (pathname === '/auth/logout') { const r = await authLogout(env, req); return json(r.status, r.body) }
      return json(404, { error: 'Non trovato' })
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message })
      return json(500, { error: 'Errore interno' })
    }
  },
}

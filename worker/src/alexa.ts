import { pushEvent, type AutomationEventItem, type Env } from './index'
import { b64u } from './webpush'
import { readHouseDb } from './bridge'
import { endOfDay, nextDue } from '../../src/lib/due'
import type { Task } from '../../src/types'

/**
 * Skill di Alexa: «Alexa, apri Casa pulita» e poi «ho avviato la lavastoviglie».
 * POST /alexa/<codice>[/<id del membro>]: il codice è quello di un'automazione «Alexa» (o di una «Shortcuts», come prima: stessa coda di comandi,
 * li applica l'app alla prossima apertura). Il membro, se c'è, riceve le stelle. Il Worker legge il database (se la casa è collegata
 * al ponte) per riconoscere il nome dell'azione e per il riepilogo; senza ponte accoda comunque il nome detto a voce.
 * Sicurezza: indirizzo segreto + (consigliato) `ALEXA_SKILL_ID`, che scarta le richieste di altre skill; la richiesta deve essere recente.
 */

const TOKEN = /^[\w-]{20,64}$/
const WHO = /^[\w-]{1,80}$/
const MAX_AGE_MS = 150_000
const sayIt = (text: string, end = true) => ({ version: '1.0', response: { outputSpeech: { type: 'PlainText', text }, shouldEndSession: end } })

type Act = 'start' | 'finish' | 'complete' | 'todo'
const INTENTS: Record<string, Act> = { StartTaskIntent: 'start', FinishTaskIntent: 'finish', DoneTaskIntent: 'complete', TodoTaskIntent: 'todo' }
/** Risposta a voce; `w` è il nome di chi ha parlato (se Alexa lo ha riconosciuto). */
const DONE_TEXT: Record<Act, (n: string, w: string) => string> = {
  start: (n, w) => `Ok${w}, ho avviato ${n}.`, finish: (n, w) => `Ok${w}, ho segnato ${n} come finita.`,
  complete: (n, w) => `Fatto${w}, ${n} è completata.`, todo: (n, w) => `Ok${w}, ${n} è da fare.`,
}

interface Hook { type?: string; fileId: string; ruleId: string }

/** Minuscolo, senza accenti, punteggiatura né articoli: «La Lavastoviglie!» → «lavastoviglie». */
export const norm = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/).filter((w) => w && !['il', 'lo', 'la', 'l', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'del', 'della', 'dei', 'a', 'al', 'alla'].includes(w)).join(' ')

/** L'azione che corrisponde a quel che hai detto: nome uguale, altrimenti l'unica che lo contiene (o che è contenuta). */
export function matchTask(tasks: Array<Pick<Task, 'id' | 'name' | 'archived'>>, spoken: string): { task?: Pick<Task, 'id' | 'name'>; ambiguous?: boolean } {
  const q = norm(spoken)
  if (!q) return {}
  const live = tasks.filter((x) => !x.archived)
  const exact = live.filter((x) => norm(x.name) === q)
  if (exact.length === 1) return { task: exact[0] }
  if (exact.length > 1) return { ambiguous: true }
  const part = live.filter((x) => { const n = norm(x.name); return n.includes(q) || q.includes(n) })
  if (part.length === 1) return { task: part[0] }
  return part.length > 1 ? { ambiguous: true } : {}
}

/** Offset (ms) del fuso orario rispetto a UTC in quel momento: il Worker gira in UTC, le scadenze contano a giorni «da casa». */
function tzOffset(at: number, tz: string): number {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(at)).map((x) => [x.type, x.value]))
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(at / 1000) * 1000
  } catch { return 0 }
}

const shiftN = (v: number | null | undefined, d: number) => (typeof v === 'number' ? v + d : v)
/** Sposta le date dell'azione nel «fuso di casa» così che inizio giornata e fine giornata (calcolati in UTC) coincidano con quelli reali. */
function shifted(t: Task, d: number): Task {
  return {
    ...t, createdAt: t.createdAt + d, lastCompletedAt: shiftN(t.lastCompletedAt, d) ?? null, since: shiftN(t.since, d) ?? undefined,
    todoAt: t.todoAt === null ? null : shiftN(t.todoAt, d), triggeredAt: shiftN(t.triggeredAt, d) ?? undefined,
    roomDone: t.roomDone ? Object.fromEntries(Object.entries(t.roomDone).map(([k, v]) => [k, v + d])) : undefined,
  }
}

/** Azioni da fare oggi o in ritardo (non in corso): quelle di «Da fare». */
export function todoToday(tasks: Task[], now: number, tz = 'Europe/Rome'): Task[] {
  const d = tzOffset(now, tz)
  const local = now + d
  return tasks.filter((x) => {
    if (x.archived || (x.runningUntil && x.runningUntil > now)) return false
    const due = nextDue(shifted(x, d))
    return due !== null && due <= endOfDay(local)
  })
}

const PERSON = /^[\w.-]{10,200}$/
const sha = async (s: string) => b64u.enc(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).slice(0, 22)
/** Chi parla → membro: Alexa riconosce la voce e manda un codice anonimo per persona, qui associato una volta a un membro della casa. */
const personKey = async (fileId: string, personId: string) => `ap:${fileId}:${await sha(personId)}`
/** Se Alexa non manda la persona (succede per le skill in italiano), si ripiega sul dispositivo: «questo Echo è di Sara». */
const deviceKey = async (fileId: string, deviceId: string) => `ad:${fileId}:${await sha(deviceId)}`

/** Il membro che corrisponde al nome detto: uguale, altrimenti l'unico che lo contiene (o inizia così). */
export function matchMember(members: Array<{ id: string; name: string }>, spoken: string): { id: string; name: string } | undefined {
  const q = norm(spoken)
  if (!q) return undefined
  const exact = members.filter((m) => norm(m.name) === q)
  if (exact.length === 1) return exact[0]
  const part = members.filter((m) => { const n = norm(m.name); return n.startsWith(q) || q.startsWith(n) })
  return part.length === 1 ? part[0] : undefined
}

const list = (names: string[]): string => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`)

export function summarySpeech(tasks: Task[], now: number, tz?: string): string {
  const todo = todoToday(tasks, now, tz)
  if (todo.length === 0) return 'Non c’è niente da fare oggi. Bravi!'
  const shown = todo.slice(0, 6).map((x) => x.name)
  const more = todo.length - shown.length
  return `Da fare ci ${todo.length === 1 ? 'è' : 'sono'} ${todo.length === 1 ? 'una azione' : `${todo.length} azioni`}: ${list(shown)}${more > 0 ? ` e altre ${more}` : ''}.`
}

interface AlexaReq {
  context?: { System?: { application?: { applicationId?: string }; person?: { personId?: string }; device?: { deviceId?: string } } }
  session?: { application?: { applicationId?: string } }
  request?: { type?: string; locale?: string; timestamp?: string; intent?: { name?: string; slots?: Record<string, { value?: string }> } }
}

export async function alexaHandle(env: Env, token: string, who: string | undefined, body: unknown, now = Date.now()): Promise<{ status: number; body: unknown }> {
  if (!TOKEN.test(token) || (who !== undefined && !WHO.test(who))) return { status: 404, body: { error: 'Non trovato' } }
  const raw = await env.SUBS.get(`hk:${token}`)
  let rec: Hook | null = null
  try { rec = raw ? (JSON.parse(raw) as Hook) : null } catch { rec = null }
  if (!rec || (rec.type !== 'alexa' && rec.type !== 'shortcut')) return { status: 404, body: { error: 'Non trovato' } }

  const b = (body ?? {}) as AlexaReq
  const app = b.context?.System?.application?.applicationId ?? b.session?.application?.applicationId
  if (env.ALEXA_SKILL_ID && app !== env.ALEXA_SKILL_ID) return { status: 403, body: { error: 'Skill non autorizzata' } }
  const ts = Date.parse(b.request?.timestamp ?? '')
  if (!Number.isFinite(ts) || Math.abs(now - ts) > MAX_AGE_MS) return { status: 400, body: { error: 'Richiesta scaduta' } }

  const req = b.request
  if (req?.type === 'LaunchRequest') return { status: 200, body: sayIt('Dimmi.', false) }
  if (req?.type === 'SessionEndedRequest') return { status: 200, body: { version: '1.0', response: {} } }
  if (req?.type !== 'IntentRequest') return { status: 200, body: sayIt('Non ho capito.') }

  const name = req.intent?.name ?? ''
  const personId = b.context?.System?.person?.personId
  const person = personId && PERSON.test(personId) ? personId : undefined
  const deviceId = b.context?.System?.device?.deviceId
  const device = deviceId && PERSON.test(deviceId) ? deviceId : undefined
  // diagnosi (visibile con `wrangler tail`): solo se c'è il riconoscimento vocale, mai l'identificativo né il contenuto della richiesta
  console.log(JSON.stringify({ alexa: name, locale: req.locale, voiceRecognized: !!person, hasPersonObject: b.context?.System?.person !== undefined }))
  if (name === 'AMAZON.StopIntent' || name === 'AMAZON.CancelIntent') return { status: 200, body: sayIt('Ok.') }
  if (name === 'AMAZON.HelpIntent') return { status: 200, body: sayIt('Puoi dire: ho avviato la lavastoviglie, ho finito il bucato, ho fatto il bagno, oppure cosa c’è da fare.', false) }

  if (name === 'WhoAmIIntent') {
    const spoken = (req.intent?.slots?.member?.value ?? '').trim().slice(0, 60)
    if (!person && !device) return { status: 200, body: sayIt('Non riesco a identificare né la tua voce né questo dispositivo.') }
    const db = await readHouseDb(env, rec.fileId)
    const members = Array.isArray(db?.members) ? (db!.members as Array<{ id: string; name: string }>) : null
    if (!members) return { status: 200, body: sayIt('Non riesco a leggere i membri della casa: collega la casa al server dalle impostazioni dell’app.') }
    const m = matchMember(members, spoken)
    if (!m) return { status: 200, body: sayIt(`Non trovo un membro che si chiami ${spoken || 'così'}.`, false) }
    // con il riconoscimento vocale si associa la voce; altrimenti questo Echo (chi lo usa dopo, lo cambia dicendo «sono …»)
    if (person) await env.SUBS.put(await personKey(rec.fileId, person), m.id)
    else await env.SUBS.put(await deviceKey(rec.fileId, device!), m.id)
    return { status: 200, body: sayIt(person ? `Ok ${m.name}, d’ora in poi ti riconosco dalla voce.` : `Ok ${m.name}, d’ora in poi i comandi da questo Echo sono tuoi. Se lo usa un altro, deve dire sono e il suo nome.`) }
  }

  if (name === 'SummaryIntent') {
    const db = await readHouseDb(env, rec.fileId)
    if (!db || !Array.isArray(db.tasks)) return { status: 200, body: sayIt('Non riesco a leggere le azioni: collega la casa al server dalle impostazioni dell’app.') }
    return { status: 200, body: sayIt(summarySpeech(db.tasks as Task[], now, env.ALEXA_TZ)) }
  }

  const act = INTENTS[name]
  if (!act) return { status: 200, body: sayIt('Non ho capito. Prova a dire: ho avviato la lavastoviglie.', false) }
  const spoken = (req.intent?.slots?.task?.value ?? '').trim().slice(0, 100)
  if (!spoken) return { status: 200, body: sayIt('Quale azione?', false) }

  let target = spoken
  let label = spoken
  const db = await readHouseDb(env, rec.fileId)
  if (db && Array.isArray(db.tasks)) {
    const m = matchTask(db.tasks as Task[], spoken)
    if (m.ambiguous) return { status: 200, body: sayIt(`Ci sono più azioni che si chiamano così: ${spoken}. Dimmi il nome completo.`, false) }
    if (!m.task) return { status: 200, body: sayIt(`Non trovo l’azione ${spoken}.`, false) }
    target = m.task.id; label = m.task.name
  }

  // chi parla: se Alexa lo riconosce e l'ha già associato a un membro, a lui; se lo riconosce ma non lo conosciamo, a nessuno
  // (e gli si dice come presentarsi); senza riconoscimento vocale vale il membro indicato nell'indirizzo
  let by = who
  let hint = ''
  let byName = ''
  const mine = person ? await env.SUBS.get(await personKey(rec.fileId, person)) : device ? await env.SUBS.get(await deviceKey(rec.fileId, device)) : null
  if (person || (device && mine)) {
    by = mine ?? undefined
    if (!mine) hint = ' Non so ancora chi sei: dì «sono» e il tuo nome per associare la tua voce.'
    else if (db && Array.isArray(db.members)) byName = (db.members as Array<{ id: string; name: string }>).find((m) => m.id === mine)?.name ?? ''
  }
  const ev: AutomationEventItem = { id: `${rec.ruleId}-act-${now}-${act}-${Math.random().toString(36).slice(2, 7)}`.slice(0, 120), ruleId: rec.ruleId, at: now, kind: 'act', task: target, do: act, ...(by ? { who: by } : {}) }
  await pushEvent(env, rec.fileId, ev)
  return { status: 200, body: sayIt(`${DONE_TEXT[act](label, byName ? ` ${byName}` : '')}${hint}`) }
}

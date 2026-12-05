import { pushEvent, type AutomationEventItem, type Env } from './index'
import { readHouseDb } from './bridge'
import { endOfDay, nextDue } from '../../src/lib/due'
import type { Task } from '../../src/types'

/**
 * Skill di Alexa: «Alexa, dì a Clean Duo ho avviato la lavastoviglie».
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
const DONE_TEXT: Record<Act, string> = { start: 'Ok, ho avviato {n}.', finish: 'Ok, ho segnato {n} come finita.', complete: 'Fatto, {n} è completata.', todo: 'Ok, {n} è da fare.' }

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

const list = (names: string[]): string => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`)

export function summarySpeech(tasks: Task[], now: number, tz?: string): string {
  const todo = todoToday(tasks, now, tz)
  if (todo.length === 0) return 'Non c’è niente da fare oggi. Bravi!'
  const shown = todo.slice(0, 6).map((x) => x.name)
  const more = todo.length - shown.length
  return `Da fare ci ${todo.length === 1 ? 'è' : 'sono'} ${todo.length === 1 ? 'una azione' : `${todo.length} azioni`}: ${list(shown)}${more > 0 ? ` e altre ${more}` : ''}.`
}

interface AlexaReq {
  session?: { application?: { applicationId?: string } }
  context?: { System?: { application?: { applicationId?: string } } }
  request?: { type?: string; timestamp?: string; intent?: { name?: string; slots?: Record<string, { value?: string }> } }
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
  if (req?.type === 'LaunchRequest') return { status: 200, body: sayIt('Dimmi cosa è successo, per esempio: ho avviato la lavastoviglie. Oppure chiedi cosa c’è da fare.', false) }
  if (req?.type === 'SessionEndedRequest') return { status: 200, body: { version: '1.0', response: {} } }
  if (req?.type !== 'IntentRequest') return { status: 200, body: sayIt('Non ho capito.') }

  const name = req.intent?.name ?? ''
  if (name === 'AMAZON.StopIntent' || name === 'AMAZON.CancelIntent') return { status: 200, body: sayIt('Ok.') }
  if (name === 'AMAZON.HelpIntent') return { status: 200, body: sayIt('Puoi dire: ho avviato la lavastoviglie, ho finito il bucato, ho fatto il bagno, oppure cosa c’è da fare.', false) }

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

  const ev: AutomationEventItem = { id: `${rec.ruleId}-act-${now}-${act}-${Math.random().toString(36).slice(2, 7)}`.slice(0, 120), ruleId: rec.ruleId, at: now, kind: 'act', task: target, do: act, ...(who ? { who } : {}) }
  await pushEvent(env, rec.fileId, ev)
  return { status: 200, body: sayIt(DONE_TEXT[act].replace('{n}', label)) }
}

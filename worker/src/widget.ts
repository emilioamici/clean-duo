import { HttpError, authenticate, pushTo, readJson, validFileId, type Env } from './index'
import { getMeta, houseToken, loadHouse, permissionsOf, readFile, writeFile } from './bridge'
import { b64u } from './webpush'
import { triggerDependents } from '../../src/lib/deps'
import { finalizeTimers } from '../../src/lib/finish'
import { undoCompletion } from '../../src/lib/history'
import { applyCompletion, taskRooms } from '../../src/lib/rooms'
import type { AppDatabase, Member, Task } from '../../src/types'

/**
 * Widget dell'iPhone: reminder personali e azioni di casa, da spuntare dalla schermata Home (stesso collegamento di Meal Duo).
 *  - COLLEGAMENTO: il widget chiede un token casuale (`/widget/new`, che non scrive nulla) e mostra un codice di 8 caratteri ricavato
 *    dall'impronta del token. La persona scrive il codice nell'app (accesso Google): da quel momento il token vale per il suo account.
 *    Il token non passa mai dall'app né dalla chat, e sul server ne resta solo l'hash. Un codice inserito e non usato scade dopo un'ora.
 *  - PERMESSI: il token legge i reminder aperti della persona e le azioni di casa, e li segna come fatti (o annulla), nient'altro.
 *    A ogni chiamata si riverifica, con l'accesso di chi ha creato la casa, che l'account sia ancora tra le condivisioni del file.
 */

const MAX_WIDGETS = 5
const CLAIM_TTL = 3600
const WRITE_TRIES = 4
const UNDO_MS = 24 * 3600_000
const MAX_LOGS = 2000
const WRITE_ROLES = new Set(['owner', 'organizer', 'fileOrganizer', 'writer'])
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 32 simboli, senza I, O, 0, 1

interface Who { fileId: string; email: string }
interface Owned { tokens: string[]; code?: string }
const tokenKey = (hash: string) => `wt:${hash}`
const claimKey = (code: string) => `wc:${code}`
const ownedKey = (w: Who) => `wu:${w.fileId}:${w.email}`

const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const codeOf = (d: Uint8Array): string => Array.from(d.slice(0, 8), (b) => ALPHABET[b & 31]).join('')
const parse = <T>(raw: string | null): T | null => { try { return raw ? (JSON.parse(raw) as T) : null } catch { return null } }

const loadOwned = async (env: Env, w: Who): Promise<Owned> => {
  const o = parse<Owned>(await env.SUBS.get(ownedKey(w)))
  return o && Array.isArray(o.tokens) ? o : { tokens: [] }
}
const saveOwned = (env: Env, w: Who, o: Owned) => (o.tokens.length || o.code ? env.SUBS.put(ownedKey(w), JSON.stringify(o)) : env.SUBS.delete(ownedKey(w)))

async function dropAll(env: Env, w: Who): Promise<void> {
  const o = await loadOwned(env, w)
  for (const h of o.tokens) await env.SUBS.delete(tokenKey(h))
  if (o.code) await env.SUBS.delete(claimKey(o.code))
  await env.SUBS.delete(ownedKey(w))
}

/* ---------------- dall'app (accesso Google) ---------------- */

async function userOf(env: Env, req: Request): Promise<{ who: Who; body: Record<string, unknown> }> {
  const body = await readJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  return { who: { fileId: body.fileId, email: await authenticate(env, req, body.fileId) }, body }
}

/** POST /widget/status {fileId} → quanti widget sono collegati e se la casa è collegata al ponte (senza, il widget non può leggere nulla). */
export async function widgetStatus(env: Env, req: Request): Promise<unknown> {
  const { who } = await userOf(env, req)
  return { ok: true, widgets: (await loadOwned(env, who)).tokens.length, house: !!(await loadHouse(env, who.fileId)) }
}

/** POST /widget/claim {fileId, code}: il widget che mostra quel codice potrà leggere e segnare le cose da fare di chi chiama. */
export async function widgetClaim(env: Env, req: Request): Promise<unknown> {
  const { who, body } = await userOf(env, req)
  const code = typeof body.code === 'string' ? body.code.toUpperCase().replace(/[\s-]/g, '') : ''
  if (code.length !== 8 || [...code].some((c) => !ALPHABET.includes(c))) throw new HttpError(400, 'Codice non valido: sono 8 caratteri, quelli mostrati dal widget.')
  if (!(await loadHouse(env, who.fileId))) throw new HttpError(409, 'La casa non è collegata al server: chi l’ha creata deve riaprire l’app.')
  const owned = await loadOwned(env, who)
  if (owned.code && owned.code !== code) await env.SUBS.delete(claimKey(owned.code))
  await env.SUBS.put(claimKey(code), JSON.stringify(who), { expirationTtl: CLAIM_TTL })
  await saveOwned(env, who, { ...owned, code })
  return { ok: true }
}

/** POST /widget/revoke {fileId}: tutti i widget di chi chiama smettono di funzionare. */
export async function widgetRevoke(env: Env, req: Request): Promise<unknown> {
  await dropAll(env, (await userOf(env, req)).who)
  return { ok: true }
}

/* ---------------- dal widget (token personale) ---------------- */

/** GET /widget/new → {token, code}. Non salva nulla: il token non vale niente finché qualcuno non inserisce il codice nell'app. */
export async function widgetNew(_env?: Env, _req?: Request): Promise<unknown> {
  const token = b64u.enc(crypto.getRandomValues(new Uint8Array(24)))
  return { ok: true, token, code: codeOf(await digest(token)) }
}

async function ownerOf(env: Env, req: Request): Promise<Who | null> {
  const token = /^Bearer ([\w-]{30,60})$/.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!token) return null
  const d = await digest(token)
  const hash = b64u.enc(d)
  const known = parse<Who>(await env.SUBS.get(tokenKey(hash)))
  if (known) return known
  const who = parse<Who>(await env.SUBS.get(claimKey(codeOf(d))))
  if (!who) return null
  // primo uso dopo l'inserimento del codice: da qui conta l'hash intero, non più il codice
  const owned = await loadOwned(env, who)
  const tokens = [hash, ...owned.tokens.filter((h) => h !== hash)]
  for (const h of tokens.splice(MAX_WIDGETS)) await env.SUBS.delete(tokenKey(h))
  await env.SUBS.put(tokenKey(hash), JSON.stringify(who))
  // `wc:` si lascia scadere (o lo toglie /widget/revoke): KV impiega fino a un minuto a mostrare `wt:` ovunque, e nel frattempo vale lui
  await saveOwned(env, who, { ...owned, tokens })
  return who
}

const memberOf = (db: AppDatabase, email: string): Member | undefined => db.members.find((m) => m.email?.toLowerCase() === email)

type Reply = Record<string, unknown>
const NOT_CONNECTED: Reply = { ok: true, connected: false }
/** Collegato, ma per ora non c'è nulla da leggere: `house` = la casa non è più collegata al server, `member` = nessun membro con quell'email. */
const blocked = (reason: 'house' | 'member'): Reply => ({ ok: true, connected: true, reason })

/**
 * Quello che serve al widget e nient'altro: i reminder aperti di chi l'ha collegato, le azioni non archiviate con i soli campi per calcolarne
 * la scadenza (la calcola il widget, nel fuso dell'iPhone), stanze e nomi dei membri. Niente cronologia, note, email né reminder degli altri.
 */
function pictureOf(db: AppDatabase, me: Member, extra: Reply = {}): Reply {
  return {
    ok: true, connected: true, me: me.id,
    members: db.members.map((m) => ({ id: m.id, name: m.name })),
    rooms: db.rooms.map((r) => ({ id: r.id, name: r.name, icon: r.icon, color: r.color })),
    reminders: (db.personalTasks ?? []).filter((x) => x.memberId === me.id && !x.doneAt).map((x) => ({ id: x.id, title: x.title, dueAt: x.dueAt ?? null, time: x.time ?? null, priority: x.priority })),
    tasks: db.tasks.filter((x) => !x.archived).map((x) => ({
      id: x.id, name: x.name, icon: x.icon, roomId: x.roomId, roomIds: x.roomIds, roomDone: x.roomDone, recurrence: x.recurrence, assignment: x.assignment, completions: x.completions,
      createdAt: x.createdAt, lastCompletedAt: x.lastCompletedAt, since: x.since, skippedAt: x.skippedAt, todoAt: x.todoAt, triggeredAt: x.triggeredAt,
      afterTaskId: x.afterTaskId, onEvent: x.onEvent, runningUntil: x.runningUntil, autoRunSince: x.autoRunSince,
    })),
    ...extra,
  }
}

/** Apre la casa per conto del widget, oppure dice perché non si può (sempre 200: iOS rifiuta un widget la cui lettura risponde 4xx). */
async function open(env: Env, req: Request, write: boolean): Promise<{ who: Who; token: string } | { reply: Reply }> {
  const who = await ownerOf(env, req)
  if (!who) return { reply: NOT_CONNECTED }
  const house = await loadHouse(env, who.fileId)
  if (!house) return { reply: blocked('house') }
  let token: string
  try { token = await houseToken(env, who.fileId, house) } catch (e) {
    if (e instanceof HttpError && e.status === 410) return { reply: blocked('house') }
    throw e
  }
  const perm = (await permissionsOf(env, token, who.fileId)).find((p) => p.emailAddress?.toLowerCase() === who.email)
  if (!perm) { await dropAll(env, who); return { reply: NOT_CONNECTED } } // tolto dalla casa
  if (write && !WRITE_ROLES.has(perm.role)) throw new HttpError(403, 'Hai solo accesso in lettura al database: serve il ruolo Editor.')
  return { who, token }
}

const readHouse = async (env: Env, token: string, fileId: string): Promise<AppDatabase> => {
  const db = (await readFile(env, token, fileId)) as AppDatabase
  if (!db || !Array.isArray(db.members) || !Array.isArray(db.tasks) || !Array.isArray(db.rooms) || !Array.isArray(db.logs)) throw new HttpError(502, 'Database non valido')
  return db
}

/** GET /widget/list → {connected, me, members, rooms, reminders, tasks} */
export async function widgetList(env: Env, req: Request): Promise<Reply> {
  const o = await open(env, req, false)
  if ('reply' in o) return o.reply
  const db = finalizeTimers(await readHouse(env, o.token, o.who.fileId))
  const me = memberOf(db, o.who.email)
  return me ? pictureOf(db, me) : blocked('member')
}

interface Change { kind: 'reminder' | 'house'; id: string; done: boolean; last: number | null; log: string }
/** Il database dopo la spunta, con le stesse funzioni dell'app; `null` = non c'è nulla da cambiare (già fatto, eliminato, in corso o non suo). */
function applyChange(db: AppDatabase, me: Member, c: Change, now: number): { db: AppDatabase; log?: string } | null {
  if (c.kind === 'reminder') {
    const x = db.personalTasks?.find((p) => p.id === c.id && p.memberId === me.id)
    if (!x || !!x.doneAt === c.done) return null
    return { db: { ...db, personalTasks: db.personalTasks!.map((p) => (p === x ? { ...p, doneAt: c.done ? now : null, updatedAt: now } : p)) } }
  }
  if (!c.done) {
    const log = db.logs.find((l) => l.id === c.log && l.taskId === c.id && l.memberId === me.id && !l.skipped)
    return log && now - log.at < UNDO_MS ? { db: undoCompletion(db, log.id, now) } : null
  }
  const task = db.tasks.find((x) => x.id === c.id && !x.archived)
  // `last` è l'ultimo completamento che il widget conosceva: se è cambiato, l'ha già fatta qualcun altro
  if (!task || task.runningUntil || task.autoRunSince || (task.lastCompletedAt ?? null) !== c.last) return null
  const id = `l-wid-${task.id}-${now}`
  const rooms = taskRooms(task)
  return {
    log: id,
    db: {
      ...db,
      tasks: triggerDependents(db.tasks.map((x) => (x === task ? applyCompletion(x, rooms, now) : x)), task.id, now, now),
      logs: [{
        id, taskId: task.id, taskName: task.name, roomId: rooms[0], ...(rooms.length > 1 ? { roomIds: rooms } : {}),
        memberId: me.id, stars: task.stars, at: now, prev: task.lastCompletedAt, prevTrigger: task.triggeredAt ?? null, prevRoomDone: task.roomDone ?? null,
      }, ...db.logs].slice(0, MAX_LOGS),
    },
  }
}

/** Avvisa gli altri membri come farebbe l'app: «… ha completato …» e le azioni che ora sono da fare (se lo chiedono). */
async function announce(env: Env, fileId: string, before: AppDatabase, after: AppDatabase, me: Member, logId: string): Promise<void> {
  const log = after.logs.find((l) => l.id === logId)
  if (!log) return
  const others = after.members.filter((m) => m.id !== me.id && m.email)
  const emails = (list: Member[]) => list.map((m) => m.email!.toLowerCase())
  const names = (ids: string[]) => ids.map((id) => after.rooms.find((r) => r.id === id)?.name).filter(Boolean).join(', ')
  await pushTo(env, fileId, emails(others.filter((m) => m.notify?.done !== false)), {
    title: `${me.name} ha completato «${log.taskName}»`, body: [names(log.roomIds ?? [log.roomId]), `+${log.stars} ⭐`].filter(Boolean).join(' · '), tag: `done:${log.id}`,
  })
  const waiting = new Set(before.tasks.filter((x) => x.afterTaskId && !x.triggeredAt).map((x) => x.id))
  for (const x of after.tasks.filter((t: Task) => t.notifyWhenTodo && t.triggeredAt && waiting.has(t.id))) {
    await pushTo(env, fileId, emails(others), { title: `«${x.name}» è ora da fare`, body: [names(taskRooms(x)), `${x.stars} ⭐`].filter(Boolean).join(' · '), tag: `todo:${x.id}:${x.triggeredAt}` })
  }
}

/**
 * POST /widget/done {kind, id, done, last?, log?} → come /widget/list, dopo aver segnato la cosa come fatta (`log` serve ad annullarla) o annullato.
 * Se nel frattempo il file è cambiato si rilegge e si riprova: non si sovrascrive nulla.
 */
export async function widgetDone(env: Env, req: Request): Promise<Reply> {
  const b = await readJson(req)
  if ((b.kind !== 'reminder' && b.kind !== 'house') || typeof b.id !== 'string' || typeof b.done !== 'boolean') throw new HttpError(400, 'Richiesta non valida')
  const change: Change = { kind: b.kind, id: b.id, done: b.done, last: typeof b.last === 'number' ? b.last : null, log: typeof b.log === 'string' ? b.log : '' }
  const o = await open(env, req, true)
  if ('reply' in o) return o.reply
  const { who, token } = o
  for (let i = 0; i < WRITE_TRIES; i++) {
    const { version } = await getMeta(env, token, who.fileId) // prima la versione: una scrittura durante la lettura farà scattare il conflitto
    const now = Date.now()
    const db = finalizeTimers(await readHouse(env, token, who.fileId), now)
    const me = memberOf(db, who.email)
    if (!me) return blocked('member')
    const next = applyChange(db, me, change, now)
    if (!next) return pictureOf(db, me, { changed: false })
    if ((await getMeta(env, token, who.fileId)).version !== version) continue
    await writeFile(env, token, who.fileId, { ...next.db, lastUpdated: now })
    if (next.log) await announce(env, who.fileId, db, next.db, me, next.log).catch(() => undefined)
    return pictureOf(next.db, me, { changed: true, ...(next.log ? { log: next.log } : {}) })
  }
  throw new HttpError(503, 'Il database sta cambiando: riprova.')
}

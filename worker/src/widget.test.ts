import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env, type KV } from './index'
import { seal } from './auth'

const ORIGIN = 'https://utente.github.io'
const FILE = 'file_id_1234567890'
const NOW = Date.parse('2026-12-30T10:00:00Z')
const T0 = NOW - 5 * 86_400_000
class MemKV implements KV {
  data = new Map<string, string>()
  async get(k: string) { return this.data.get(k) ?? null }
  async put(k: string, v: string) { this.data.set(k, v) }
  async delete(k: string) { this.data.delete(k) }
  async list(o: { prefix: string }) { return { keys: [...this.data.keys()].filter((k) => k.startsWith(o.prefix)).map((name) => ({ name })) } }
}
const task = (id: string, o: Record<string, unknown> = {}) => ({ id, name: id, roomId: 'r1', stars: 2, recurrence: { type: 'daily', every: 1 }, assignment: { mode: 'anyone' }, createdAt: T0, lastCompletedAt: T0, completions: 3, archived: false, updatedAt: T0, notes: 'nota segreta', ...o })
const DB = () => ({
  schema: 1, houseName: 'Casa', settings: {}, settingsUpdatedAt: 0, tombstones: {} as Record<string, number>, lastUpdated: 0,
  members: [{ id: 'm1', name: 'Anna', color: '#111111', email: 'Anna@example.com', updatedAt: 0 }, { id: 'm2', name: 'Bruno', color: '#222222', email: 'bruno@example.com', updatedAt: 0 }],
  rooms: [{ id: 'r1', name: 'Cucina', icon: 'bath', color: '#333333', updatedAt: 0 }, { id: 'r2', name: 'Bagno', icon: 'bath', color: '#333333', updatedAt: 0 }],
  tasks: [task('piatti'), task('due', { roomIds: ['r1', 'r2'], roomDone: { r1: T0 } }), task('stendere', { afterTaskId: 'piatti', triggeredAt: null, notifyWhenTodo: true }), task('incorso', { runningUntil: NOW + 60_000 }), task('finita', { runningUntil: NOW - 60_000, runningBy: 'm2' }), task('vecchia', { archived: true })] as any[],
  personalTasks: [{ id: 'p1', memberId: 'm1', title: 'Mio', dueAt: T0, time: '15:40', priority: 4, doneAt: null, createdAt: 0, updatedAt: 0 }, { id: 'p2', memberId: 'm1', title: 'Fatto', priority: 4, doneAt: 5, createdAt: 0, updatedAt: 0 }, { id: 'p3', memberId: 'm2', title: 'Di Bruno', priority: 4, doneAt: null, createdAt: 0, updatedAt: 0 }] as any[],
  logs: [] as any[],
})

let env: Env, kv: MemKV, db: ReturnType<typeof DB>, version: number, perms: { emailAddress: string; role: string }[], onRead: (() => void) | null, writes: number, googleDown: boolean, revokedGrant: boolean

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  kv = new MemKV(); db = DB(); version = 1; onRead = null; writes = 0; googleDown = false; revokedGrant = false
  perms = [{ emailAddress: 'anna@example.com', role: 'owner' }, { emailAddress: 'bruno@example.com', role: 'writer' }]
  env = { SUBS: kv, ALLOWED_ORIGINS: ORIGIN, GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', SESSION_KEY: Buffer.from(new Uint8Array(32).fill(7)).toString('base64url') } as unknown as Env
  kv.data.set(`house:${FILE}`, await seal(env, { rt: 'rt1', email: 'anna@example.com' }))
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const u = new URL(input)
    const bearer = new Headers(init?.headers).get('Authorization')?.slice(7) ?? ''
    const ok = (o: unknown) => new Response(JSON.stringify(o))
    if (u.pathname === '/token') return revokedGrant ? new Response('{"error":"invalid_grant"}', { status: 400 }) : ok({ access_token: 'tok-house' })
    if (u.pathname === '/tokeninfo') return ok({ aud: 'cid' })
    if (u.pathname.endsWith('/about')) return ok({ user: { emailAddress: `${bearer.slice(4)}@example.com` } })
    if (googleDown) return new Response('{}', { status: 500 })
    if (u.pathname.endsWith('/permissions')) return ok({ permissions: perms })
    if (init?.method === 'PATCH') { db = JSON.parse(String(init.body)); version++; writes++; return ok({ version: String(version) }) }
    if (u.searchParams.get('alt') === 'media') { const now = JSON.stringify(db); onRead?.(); return new Response(now) }
    return bearer === 'tok-house' || bearer === 'tok-anna' ? ok({ id: FILE, version: String(version) }) : new Response('{}', { status: 404 })
  }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const json = async (r: Response | Promise<Response>) => (await (await r).json()) as any
const app = (path: string, body: object, who = 'anna', origin: string | null = ORIGIN) =>
  worker.fetch(new Request('https://w.example' + path, { method: 'POST', headers: { ...(origin ? { Origin: origin } : {}), Authorization: `Bearer tok-${who}` }, body: JSON.stringify({ fileId: FILE, ...body }) }), env)
const list = (token: string) => worker.fetch(new Request('https://w.example/widget/list', { headers: { Authorization: `Bearer ${token}` } }), env)
const done = (token: string, body: object) => worker.fetch(new Request('https://w.example/widget/done', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), env)
const fresh = () => json(worker.fetch(new Request('https://w.example/widget/new'), env)) as Promise<{ token: string; code: string }>
const connect = async (who = 'anna') => { const n = await fresh(); expect((await app('/widget/claim', { code: n.code }, who)).status).toBe(200); return n.token }
const find = (id: string) => db.tasks.find((x) => x.id === id)

describe('collegamento del widget', () => {
  it('un token nuovo non vale nulla e non scrive nulla finché il codice non viene inserito nell’app', async () => {
    const before = kv.data.size
    const n = await fresh()
    expect(n.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/); expect(kv.data.size).toBe(before)
    expect(await json(list(n.token))).toEqual({ ok: true, connected: false })
    await app('/widget/claim', { code: `${n.code.slice(0, 4)}-${n.code.slice(4)}`.toLowerCase() })
    expect((await json(list(n.token))).connected).toBe(true)
    expect((await json(app('/widget/status', {})))).toEqual({ ok: true, widgets: 1, house: true })
    expect([...kv.data].flat().some((x) => x.includes(n.token))).toBe(false) // sul server resta solo l'hash
    kv.data.delete(`wc:${n.code}`)
    expect((await json(list(n.token))).connected).toBe(true)
  })
  it('il codice lo inserisce solo chi ha accesso al file, dall’app; codici sbagliati rifiutati', async () => {
    const { code } = await fresh()
    expect((await app('/widget/claim', { code }, 'eve')).status).toBe(403)
    expect((await app('/widget/claim', { code }, 'anna', 'https://evil.test')).status).toBe(403)
    expect((await app('/widget/claim', { code }, 'anna', null)).status).toBe(403)
    for (const bad of ['', 'ABC', 'ABCD-EFG0', 'ABCDEFGHJ', 5]) expect((await app('/widget/claim', { code: bad })).status).toBe(400)
  })
  it('scollegare ferma tutti i widget; al massimo 5; chi viene tolto dalla casa lo perde', async () => {
    const a = await connect(); await list(a)
    await app('/widget/revoke', {})
    expect((await json(list(a))).connected).toBe(false)
    const all: string[] = []
    for (let i = 0; i < 6; i++) { const t = await connect(); await list(t); all.push(t) }
    expect((await json(list(all[0]))).connected).toBe(false); expect((await json(list(all[5]))).connected).toBe(true)
    const b = await connect('bruno')
    expect((await json(list(b))).me).toBe('m2')
    perms = perms.slice(0, 1)
    expect(await json(list(b))).toEqual({ ok: true, connected: false })
  })
  it('senza ponte il server non offre il widget', async () => {
    env.SESSION_KEY = undefined
    expect((await json(worker.fetch(new Request('https://w.example/health'), env))).widget).toBe(false)
    expect((await worker.fetch(new Request('https://w.example/widget/list'), env)).status).toBe(404)
  })
})

describe('elenco', () => {
  it('solo i propri reminder aperti e le azioni attive, senza note, email o cronologia', async () => {
    const r = await json(list(await connect()))
    expect(r.reminders).toEqual([{ id: 'p1', title: 'Mio', dueAt: T0, time: '15:40', priority: 4 }])
    expect(r.tasks.map((x: any) => x.id)).toEqual(['piatti', 'due', 'stendere', 'incorso', 'finita'])
    expect(r.tasks[4].lastCompletedAt).toBe(NOW - 60_000) // tempo scaduto: già finita
    expect(JSON.stringify(r)).not.toMatch(/Di Bruno|example\.com|nota segreta/); expect(writes).toBe(0)
  })
  it('Google giù: 502; casa scollegata: lo dice senza errore', async () => {
    const t = await connect(); await list(t)
    googleDown = true; expect((await list(t)).status).toBe(502); googleDown = false
    revokedGrant = true; expect(await json(list(t))).toEqual({ ok: true, connected: true, reason: 'house' })
  })
})

describe('spuntare', () => {
  it('reminder: fatto e annullato; quelli degli altri non si toccano', async () => {
    const t = await connect()
    expect((await json(done(t, { kind: 'reminder', id: 'p1', done: true }))).reminders).toEqual([])
    expect(db.personalTasks[0]).toMatchObject({ doneAt: NOW, updatedAt: NOW })
    await done(t, { kind: 'reminder', id: 'p1', done: true }); expect(writes).toBe(1)
    expect((await json(done(t, { kind: 'reminder', id: 'p1', done: false }))).reminders).toHaveLength(1)
    expect((await json(done(t, { kind: 'reminder', id: 'p3', done: true }))).changed).toBe(false); expect(writes).toBe(2)
  })
  it('azione: tutte le stanze, stelle a chi ha collegato il widget, chi dipende si attiva; l’annullamento riporta tutto com’era', async () => {
    const t = await connect()
    const before = structuredClone(find('due'))
    const r = await json(done(t, { kind: 'house', id: 'due', done: true, last: T0 }))
    expect(find('due')).toMatchObject({ lastCompletedAt: NOW, completions: 4, roomDone: { r1: NOW, r2: NOW } })
    expect(db.logs.find((l) => l.id === r.log)).toMatchObject({ memberId: 'm1', stars: 2, at: NOW, roomIds: ['r1', 'r2'] })
    await done(t, { kind: 'house', id: 'due', done: false, log: r.log })
    expect(find('due')).toMatchObject({ ...before, updatedAt: NOW }); expect(db.logs.some((l) => l.id === r.log)).toBe(false); expect(db.tombstones[r.log]).toBe(NOW)
    const p = await json(done(t, { kind: 'house', id: 'piatti', done: true, last: T0 }))
    expect(find('stendere').triggeredAt).toBe(NOW)
    await done(t, { kind: 'house', id: 'piatti', done: false, log: p.log })
    expect(find('stendere').triggeredAt).toBeNull()
  })
  it('non completa due volte: già fatta da un altro, in corso o archiviata', async () => {
    const t = await connect()
    for (const [id, last] of [['piatti', 1], ['incorso', T0], ['vecchia', T0], ['nope', null]]) expect((await json(done(t, { kind: 'house', id, done: true, last }))).changed).toBe(false)
    expect(writes).toBe(0)
  })
  it('l’annullamento vale solo per i propri completamenti dell’ultimo giorno', async () => {
    const t = await connect()
    db.logs = [{ id: 'altrui', taskId: 'piatti', memberId: 'm2', at: NOW - 1000 }, { id: 'vecchio', taskId: 'piatti', memberId: 'm1', at: NOW - 2 * 86_400_000 }]
    for (const log of ['altrui', 'vecchio', 'boh']) expect((await json(done(t, { kind: 'house', id: 'piatti', done: false, log }))).changed).toBe(false)
    expect(writes).toBe(0)
  })
  it('se il file cambia mentre scrive, rilegge e tiene la modifica dell’altro', async () => {
    const t = await connect(); await list(t)
    onRead = () => { onRead = null; version++; db.rooms.push({ id: 'r9', name: 'Nuova', icon: 'bath', color: '#333333', updatedAt: 1 }) }
    await done(t, { kind: 'reminder', id: 'p1', done: true })
    expect(db.rooms).toHaveLength(3); expect(db.personalTasks[0].doneAt).toBe(NOW); expect(writes).toBe(1)
    onRead = () => { version++ }
    expect((await done(t, { kind: 'house', id: 'piatti', done: true, last: T0 })).status).toBe(503); expect(writes).toBe(1)
  })
  it('dati sbagliati: 400; chi legge soltanto non scrive; una notifica che non parte non annulla la spunta', async () => {
    const t = await connect()
    expect((await done(t, { kind: 'altro', id: 'p1', done: true })).status).toBe(400)
    expect((await done(t, { kind: 'house', id: 'piatti', done: 'sì' })).status).toBe(400)
    expect((await json(done('x'.repeat(32), { kind: 'house', id: 'piatti', done: true }))).connected).toBe(false)
    kv.data.set(`s:${FILE}:bruno@example.com`, JSON.stringify([{ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'rotto', auth: 'rotto' }, added: 0 }]))
    expect((await json(done(t, { kind: 'house', id: 'piatti', done: true, last: T0 }))).changed).toBe(true); expect(writes).toBe(1)
    const b = await connect('bruno'); perms[1].role = 'reader'
    expect((await done(b, { kind: 'reminder', id: 'p3', done: true })).status).toBe(403); expect(writes).toBe(1)
  })
})

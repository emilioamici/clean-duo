import { describe, expect, it } from 'vitest'
import worker, { runScheduled, type Env } from './index'

const FILE = 'FILEID12345'

/** KV in memoria che conta le operazioni: il piano gratuito ne ammette 1000 al giorno per `list`, scritture e cancellazioni. */
function setup() {
  const kv = new Map<string, string>()
  const ops = { get: 0, put: 0, del: 0, list: 0 }
  const env = {
    SUBS: {
      get: async (k: string) => (ops.get++, kv.get(k) ?? null), put: async (k: string, v: string) => (ops.put++, void kv.set(k, v)), delete: async (k: string) => (ops.del++, void kv.delete(k)),
      list: async ({ prefix }: { prefix: string }) => (ops.list++, { keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
    },
    VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'x', ALLOWED_ORIGINS: 'https://utente.github.io',
  } as unknown as Env
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const u = String(input)
    if (u.includes('/about')) return new Response(JSON.stringify({ user: { emailAddress: 'a@example.com' } }))
    return new Response('{"id":"x"}')
  }) as typeof fetch
  const post = async (path: string, body: unknown) => {
    const r = await worker.fetch(new Request(`https://w.example${path}`, { method: 'POST', headers: { Origin: 'https://utente.github.io', Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env)
    return { status: r.status, json: (await r.json()) as any }
  }
  return { env, kv, ops, post }
}

describe('uso di KV', () => {
  it('il cron non fa `list` finché non c\'è nulla da inviare, poi si rimette in attesa', async () => {
    const s = setup()
    const now = Date.now()
    await s.post('/timer', { fileId: FILE, id: 'timer-1', at: now + 30 * 60_000, title: 'Finito', recipients: ['a@example.com'] })
    s.ops.list = 0
    for (let i = 0; i < 10; i++) await runScheduled(s.env, now + i * 5 * 60_000) // 50 minuti di giri troppo presto: il timer scade tra 30
    expect(s.ops.list).toBeGreaterThan(0) // quando scade (oltre i 30 minuti) il giro completo si fa
    const before = s.ops.list
    for (let i = 0; i < 10; i++) await runScheduled(s.env, now + 60 * 60_000 + i * 5 * 60_000) // niente più in coda
    expect(s.ops.list).toBe(before) // nessun `list` in più
  })

  it('i giri prima della scadenza non fanno nessun `list`', async () => {
    const s = setup()
    const now = Date.now()
    await s.post('/timer', { fileId: FILE, id: 'timer-1', at: now + 60 * 60_000, title: 'Finito', recipients: ['a@example.com'] })
    s.ops.list = 0
    for (let i = 0; i < 6; i++) await runScheduled(s.env, now + i * 5 * 60_000)
    expect(s.ops.list).toBe(0)
  })

  it('senza il segno (dati di prima di questa versione) si fa un giro completo e il segno si crea', async () => {
    const s = setup()
    const now = Date.now()
    s.kv.set(`m:${FILE}:t1`, JSON.stringify({ at: now + 3_600_000, title: 'x', body: '', recipients: ['a@example.com'] }))
    await runScheduled(s.env, now)
    expect(Number(s.kv.get('due:next'))).toBe(now + 3_600_000)
  })

  it('gli eventi: una coda vuota si legge senza `list`; con un evento sì; dopo la conferma si torna a zero', async () => {
    const s = setup()
    const read = async () => (await s.post('/automation/events', { fileId: FILE, v: 3 })).json.events as Array<{ id: string }>
    expect(await read()).toEqual([])
    expect(s.ops.list).toBe(0)
    const { pushEvent } = await import('./index')
    await pushEvent(s.env, FILE, { id: 'rule-act-1', ruleId: 'rule', at: 1, kind: 'act', task: 'x' })
    const got = await read()
    expect(got.map((e) => e.id)).toEqual(['rule-act-1'])
    await s.post('/automation/ack', { fileId: FILE, ids: ['rule-act-1'] })
    s.ops.list = 0
    expect(await read()).toEqual([])
    expect(await read()).toEqual([])
    expect(s.ops.list).toBe(0) // di nuovo a coda vuota, senza `list`
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: Array<{ url: string; method: string }> = []
let responder: (url: string, method: string) => Response = () => new Response('{}')
vi.mock('./googleDriveService', () => ({
  googleFetch: async (url: string, init: RequestInit = {}) => { const method = init.method ?? 'GET'; calls.push({ url, method }); return responder(url, method) },
}))

const store = new Map<string, string>()
globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as Storage

const { runGcalSync, loadGcalSynced, CalendarPermissionError } = await import('./calendar')
const event = { summary: 'x' } as never

describe('scrittura su Google Calendar', () => {
  beforeEach(() => { calls.length = 0; store.clear() })

  it('aggiorna l\'evento con il suo ID; se non esiste lo crea', async () => {
    responder = (_u, m) => new Response('{}', { status: m === 'PUT' ? 404 : 200 })
    await runGcalSync([{ kind: 'put', taskId: 'a', eventId: 'cdabc', event, hash: 'h1' }], new Set(['a']))
    expect(calls.map((c) => c.method)).toEqual(['PUT', 'POST'])
    expect(loadGcalSynced()).toEqual({ a: 'h1' })
  })

  it('togliere un evento già tolto va bene; i task eliminati escono dalla memoria', async () => {
    store.set('cleanduo:gcalSynced', JSON.stringify({ a: 'h1', b: 'h2' }))
    responder = () => new Response('', { status: 410 })
    await runGcalSync([{ kind: 'del', taskId: 'a', eventId: 'cda' }, { kind: 'del', taskId: 'b', eventId: 'cdb' }], new Set(['a']))
    expect(loadGcalSynced()).toEqual({ a: '-' })
  })

  it('senza permesso lancia CalendarPermissionError e non segna nulla', async () => {
    responder = () => new Response(JSON.stringify({ error: { errors: [{ reason: 'insufficientPermissions' }] } }), { status: 403 })
    await expect(runGcalSync([{ kind: 'put', taskId: 'a', eventId: 'cdabc', event, hash: 'h1' }], new Set(['a']))).rejects.toBeInstanceOf(CalendarPermissionError)
    expect(loadGcalSynced()).toEqual({})
  })
})

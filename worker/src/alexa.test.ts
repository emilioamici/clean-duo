import { describe, expect, it } from 'vitest'
import worker, { type Env } from './index'
import { matchTask, norm, summarySpeech } from './alexa'

const FILE = 'FILEID12345'
const NOW = Date.UTC(2026, 11, 4, 10, 0, 0)

function task(over: Record<string, unknown>) {
  return { id: 't1', name: 'Lavastoviglie', roomId: 'r', recurrence: { type: 'daily', every: 1 }, stars: 1, completions: 0, createdAt: NOW - 30 * 86_400_000, lastCompletedAt: null, archived: false, ...over }
}

async function setup(tasks: unknown[] | null, extra: Record<string, unknown> = {}) {
  const kv = new Map<string, string>()
  const env = {
    SUBS: {
      get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => void kv.set(k, v), delete: async (k: string) => void kv.delete(k),
      list: async ({ prefix }: { prefix: string }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
    },
    VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'x', ALLOWED_ORIGINS: 'https://utente.github.io', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's', SESSION_KEY: 'k', ...extra,
  } as unknown as Env
  const token = 'abcdefghijklmnopqrstuvwxyz'
  kv.set(`hk:${token}`, JSON.stringify({ type: 'shortcut', fileId: FILE, ruleId: 'rule-sc', recipients: [], title: '', body: '', state: 'idle', since: 0, lastFinish: 0 }))
  return { env, kv, token, tasks }
}

// la lettura del DB passa dal ponte (house): si prova con la funzione dedicata sostituita da fetch
async function call(s: Awaited<ReturnType<typeof setup>>, req: object, path = '', ts = NOW) {
  const realNow = Date.now
  Date.now = () => NOW
  try {
    const r = await worker.fetch(new Request(`https://w.example/alexa/${s.token}${path}`, { method: 'POST', body: JSON.stringify({ session: { application: { applicationId: 'amzn1.ask.skill.x' } }, request: { timestamp: new Date(ts).toISOString(), ...req } }) }), s.env)
    return { status: r.status, json: (await r.json()) as any }
  } finally { Date.now = realNow }
}
const queued = (kv: Map<string, string>) => [...kv].filter(([k]) => k.startsWith(`evq:${FILE}:`)).map(([, v]) => JSON.parse(v))
const intent = (name: string, task?: string) => ({ type: 'IntentRequest', intent: { name, slots: task ? { task: { value: task } } : {} } })

describe('norm / matchTask', () => {
  it('toglie articoli, accenti e punteggiatura', () => {
    expect(norm('La Lavastoviglie!')).toBe('lavastoviglie')
    expect(norm("l'aspirapolvere")).toBe('aspirapolvere')
  })
  const tasks = [{ id: 'a', name: 'Lavastoviglie', archived: false }, { id: 'b', name: 'Pulire il bagno', archived: false }, { id: 'c', name: 'Pulire la cucina', archived: false }, { id: 'd', name: 'Vecchia', archived: true }]
  it('nome esatto, parziale unico, ambiguo, sconosciuto', () => {
    expect(matchTask(tasks, 'la lavastoviglie').task?.id).toBe('a')
    expect(matchTask(tasks, 'bagno').task?.id).toBe('b')
    expect(matchTask(tasks, 'pulire').ambiguous).toBe(true)
    expect(matchTask(tasks, 'giardino')).toEqual({})
    expect(matchTask(tasks, 'vecchia')).toEqual({})
  })
})

describe('summarySpeech', () => {
  it('elenca le azioni da fare oggi e salta quelle future o in corso', () => {
    const tasks = [
      task({ id: '1', name: 'Lavastoviglie' }), // mai fatta, giornaliera: da fare
      task({ id: '2', name: 'Bagno', recurrence: { type: 'weekly', every: 1 }, lastCompletedAt: NOW - 86_400_000 }), // tra 6 giorni
      task({ id: '3', name: 'Bucato', runningUntil: NOW + 3_600_000 }), // in corso
      task({ id: '4', name: 'Cucina', archived: true }),
    ] as any
    expect(summarySpeech(tasks, NOW)).toBe('Da fare ci è una azione: Lavastoviglie.')
    expect(summarySpeech([], NOW)).toContain('niente da fare')
  })
})

describe('POST /alexa/<codice>', () => {
  it('accoda il comando con il nome detto (casa non collegata al ponte)', async () => {
    const s = await setup(null)
    const r = await call(s, intent('StartTaskIntent', 'la lavastoviglie'), '/m-sara')
    expect(r.status).toBe(200)
    expect(r.json.response.outputSpeech.text).toContain('avviato')
    expect(queued(s.kv)).toEqual([expect.objectContaining({ ruleId: 'rule-sc', kind: 'act', do: 'start', task: 'la lavastoviglie', who: 'm-sara' })])
  })
  it('un intento per ogni comando', async () => {
    const s = await setup(null)
    await call(s, intent('FinishTaskIntent', 'bucato')); await call(s, intent('DoneTaskIntent', 'bagno')); await call(s, intent('TodoTaskIntent', 'cestino'))
    expect(queued(s.kv).map((e) => e.do).sort()).toEqual(['complete', 'finish', 'todo'])
  })
  it('manca il nome: chiede quale azione e non accoda', async () => {
    const s = await setup(null)
    const r = await call(s, intent('StartTaskIntent'))
    expect(r.json.response.shouldEndSession).toBe(false)
    expect(queued(s.kv)).toEqual([])
  })
  it('rifiuta richieste vecchie, codici sbagliati e codici di altro tipo', async () => {
    const s = await setup(null)
    expect((await call(s, intent('StartTaskIntent', 'x'), '', NOW - 10 * 60_000)).status).toBe(400)
    s.token = 'zzzzzzzzzzzzzzzzzzzzzzzzzz'
    expect((await call(s, intent('StartTaskIntent', 'x'))).status).toBe(404)
    const c = await setup(null)
    c.kv.set(`hk:${c.token}`, JSON.stringify({ type: 'cycle', fileId: FILE, ruleId: 'r-cycle' }))
    expect((await call(c, intent('StartTaskIntent', 'x'))).status).toBe(404)
  })
  it('accetta anche un codice di tipo «alexa»', async () => {
    const s = await setup(null)
    s.kv.set(`hk:${s.token}`, JSON.stringify({ type: 'alexa', fileId: FILE, ruleId: 'rule-al' }))
    expect((await call(s, intent('DoneTaskIntent', 'bagno'))).status).toBe(200)
    expect(queued(s.kv)).toEqual([expect.objectContaining({ ruleId: 'rule-al', do: 'complete', task: 'bagno' })])
  })
  it('con ALEXA_SKILL_ID scarta le altre skill', async () => {
    const s = await setup(null, { ALEXA_SKILL_ID: 'amzn1.ask.skill.altra' })
    expect((await call(s, intent('StartTaskIntent', 'x'))).status).toBe(403)
    const ok = await setup(null, { ALEXA_SKILL_ID: 'amzn1.ask.skill.x' })
    expect((await call(ok, intent('StartTaskIntent', 'x'))).status).toBe(200)
  })
  it('lancio, stop e aiuto', async () => {
    const s = await setup(null)
    expect((await call(s, { type: 'LaunchRequest' })).json.response.shouldEndSession).toBe(false)
    expect((await call(s, intent('AMAZON.HelpIntent'))).json.response.outputSpeech.text).toContain('lavastoviglie')
    expect((await call(s, intent('AMAZON.StopIntent'))).json.response.shouldEndSession).toBe(true)
  })
  it('riepilogo senza ponte: lo dice', async () => {
    const s = await setup(null)
    expect((await call(s, intent('SummaryIntent'))).json.response.outputSpeech.text).toContain('collega la casa')
  })
})

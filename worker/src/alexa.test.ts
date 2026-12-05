import { describe, expect, it } from 'vitest'
import worker, { type Env } from './index'
import { matchMember, matchTask, norm, summarySpeech } from './alexa'
import { seal } from './auth'

const FILE = 'FILEID12345'
const NOW = Date.UTC(2026, 11, 4, 10, 0, 0)

function task(over: Record<string, unknown>) {
  return { id: 't1', name: 'Lavastoviglie', roomId: 'r', recurrence: { type: 'daily', every: 1 }, stars: 1, completions: 0, createdAt: NOW - 30 * 86_400_000, lastCompletedAt: null, archived: false, ...over }
}

async function setup(db: { members?: unknown[]; tasks?: unknown[] } | null, extra: Record<string, unknown> = {}) {
  const kv = new Map<string, string>()
  const env = {
    SUBS: {
      get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => void kv.set(k, v), delete: async (k: string) => void kv.delete(k),
      list: async ({ prefix }: { prefix: string }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
    },
    VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'x', ALLOWED_ORIGINS: 'https://utente.github.io', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's', SESSION_KEY: Buffer.from(new Uint8Array(32).fill(7)).toString('base64url'), ...extra,
  } as unknown as Env
  const token = 'abcdefghijklmnopqrstuvwxyz'
  kv.set(`hk:${token}`, JSON.stringify({ type: 'shortcut', fileId: FILE, ruleId: 'rule-sc', recipients: [], title: '', body: '', state: 'idle', since: 0, lastFinish: 0 }))
  if (db) {
    kv.set(`house:${FILE}`, await seal(env, { rt: 'rt1', email: 'owner@example.com' }))
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = new URL(String(input))
      if (u.pathname === '/token') return new Response(JSON.stringify({ access_token: 'tok-house' }))
      if (u.searchParams.get('alt') === 'media') return new Response(JSON.stringify(db))
      return new Response('{}', { status: 404 })
    }) as typeof fetch
  }
  return { env, kv, token, db }
}

// la lettura del DB passa dal ponte (house): si prova con la funzione dedicata sostituita da fetch
async function call(s: Awaited<ReturnType<typeof setup>>, req: object, path = '', ts = NOW, person?: string, device?: string) {
  const realNow = Date.now
  Date.now = () => NOW
  try {
    const r = await worker.fetch(new Request(`https://w.example/alexa/${s.token}${path}`, { method: 'POST', body: JSON.stringify({ session: { application: { applicationId: 'amzn1.ask.skill.x' } }, ...(person || device ? { context: { System: { ...(person ? { person: { personId: person } } : {}), ...(device ? { device: { deviceId: device } } : {}) } } } : {}), request: { timestamp: new Date(ts).toISOString(), ...req } }) }), s.env)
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


describe('riconoscimento della voce', () => {
  const HOUSE = { members: [{ id: 'm-sara', name: 'Sara' }, { id: 'm-luca', name: 'Luca' }], tasks: [task({ id: 'lav', name: 'Lavastoviglie' })] }
  const SARA = 'amzn1.ask.person.SARAAAAAAAAAAAAA'
  const LUCA = 'amzn1.ask.person.LUCAAAAAAAAAAAAA'
  const say = (r: { json: any }) => r.json.response.outputSpeech.text as string

  it('matchMember: nome uguale o unico che inizia così', () => {
    expect(matchMember(HOUSE.members, 'sara')?.id).toBe('m-sara')
    expect(matchMember(HOUSE.members, 'Luca')?.id).toBe('m-luca')
    expect(matchMember(HOUSE.members, 'marco')).toBeUndefined()
  })
  it('«sono Sara» associa la voce al membro; i comandi dopo vanno a lui', async () => {
    const s = await setup(HOUSE)
    expect(say(await call(s, intent('WhoAmIIntent', undefined), '', NOW, SARA))).toContain('Non trovo') // senza nome detto
    const r = await call(s, { type: 'IntentRequest', intent: { name: 'WhoAmIIntent', slots: { member: { value: 'Sara' } } } }, '', NOW, SARA)
    expect(say(r)).toContain('Sara')
    const c = await call(s, intent('DoneTaskIntent', 'la lavastoviglie'), '', NOW, SARA)
    expect(say(c)).toContain('Fatto Sara')
    expect(queued(s.kv)).toEqual([expect.objectContaining({ task: 'lav', do: 'complete', who: 'm-sara' })])
  })
  it('due persone, due membri', async () => {
    const s = await setup(HOUSE)
    for (const [p, n] of [[SARA, 'Sara'], [LUCA, 'Luca']]) await call(s, { type: 'IntentRequest', intent: { name: 'WhoAmIIntent', slots: { member: { value: n } } } }, '', NOW, p)
    await call(s, intent('StartTaskIntent', 'lavastoviglie'), '', NOW, LUCA)
    expect(queued(s.kv).map((e) => e.who)).toEqual(['m-luca'])
  })
  it('voce riconosciuta ma non associata: nessun assegnatario e invito a presentarsi', async () => {
    const s = await setup(HOUSE)
    const r = await call(s, intent('StartTaskIntent', 'lavastoviglie'), '/m-sara', NOW, LUCA)
    expect(say(r)).toContain('dì «sono»')
    expect(queued(s.kv)[0].who).toBeUndefined() // non si usa il membro predefinito dell'indirizzo
  })
  it('senza riconoscimento vocale vale il membro dell\'indirizzo', async () => {
    const s = await setup(HOUSE)
    await call(s, intent('StartTaskIntent', 'lavastoviglie'), '/m-sara')
    expect(queued(s.kv)[0].who).toBe('m-sara')
  })
  it('senza voce né dispositivo non salva nulla', async () => {
    const s = await setup(HOUSE)
    const r = await call(s, { type: 'IntentRequest', intent: { name: 'WhoAmIIntent', slots: { member: { value: 'Sara' } } } })
    expect(say(r)).toContain('Non riesco a identificare')
    expect([...s.kv.keys()].some((k) => k.startsWith('ap:') || k.startsWith('ad:'))).toBe(false)
  })
  const ECHO1 = 'amzn1.ask.device.ECHOCAMERAAAAAA'
  const ECHO2 = 'amzn1.ask.device.ECHOCUCINAAAAAA'
  const sono = (n: string) => ({ type: 'IntentRequest', intent: { name: 'WhoAmIIntent', slots: { member: { value: n } } } })
  it('senza voce, «sono …» associa l\'Echo e i comandi da quell\'Echo vanno al membro', async () => {
    const s = await setup(HOUSE)
    expect(say(await call(s, sono('Sara'), '', NOW, undefined, ECHO1))).toContain('questo Echo')
    await call(s, sono('Luca'), '', NOW, undefined, ECHO2)
    const r = await call(s, intent('DoneTaskIntent', 'lavastoviglie'), '/m-luca', NOW, undefined, ECHO1)
    expect(say(r)).toContain('Fatto Sara')
    await call(s, intent('StartTaskIntent', 'lavastoviglie'), '', NOW, undefined, ECHO2)
    expect(queued(s.kv).map((e) => e.who).sort()).toEqual(['m-luca', 'm-sara'])
  })
  it('Echo non associato: vale il membro dell\'indirizzo, senza inviti a presentarsi', async () => {
    const s = await setup(HOUSE)
    const r = await call(s, intent('StartTaskIntent', 'lavastoviglie'), '/m-sara', NOW, undefined, ECHO1)
    expect(queued(s.kv)[0].who).toBe('m-sara')
    expect(say(r)).not.toContain('dì «sono»')
  })
})

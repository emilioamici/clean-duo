import { describe, expect, it } from 'vitest'
import { createDemoDb } from './demo'
import { applyAutomationEvents, unlinkMissingAutomations } from './automations'
import { isWaiting } from './deps'
import { applyCompletion } from './rooms'
import { nextDue, urgencyOf } from './clean'
import { mergeDb } from './merge'
import type { AppDatabase, Automation } from '../types'

const auto = (over: Partial<Automation> = {}): Automation => ({ id: 'a1', kind: 'tuya', name: 'Distributore', deviceId: 'DEVICE12345', code: 'fault', op: 'bit', value: '1', taskId: 'feed', enabled: true, updatedAt: 1, ...over })
const withAuto = (): AppDatabase => {
  const db = createDemoDb()
  const feed = { ...db.tasks[0], id: 'feed', name: 'Riempire il distributore', onEvent: 'a1', triggeredAt: null, lastCompletedAt: null, recurrence: { type: 'daily' as const, every: 1 } }
  return { ...db, tasks: [feed, ...db.tasks.slice(1)], automations: [auto()] }
}

describe('automazioni con i dispositivi', () => {
  it('l\'azione collegata è in attesa finché il dispositivo non segnala', () => {
    const feed = withAuto().tasks[0]
    expect(isWaiting(feed)).toBe(true)
    expect(nextDue(feed)).toBeNull()
    expect(urgencyOf(feed)).toBe('later')
  })

  it('al segnale va tra le cose da fare; il segnale si applica una volta sola e non si rimanda', () => {
    const db = withAuto()
    const at = Date.now()
    const out = applyAutomationEvents(db, [{ id: 'a1-1', ruleId: 'a1', at }])
    const feed = out.tasks[0]
    expect(feed.triggeredAt).toBe(at)
    expect(isWaiting(feed)).toBe(false)
    expect(urgencyOf(feed, at + 1000)).toBe('today')
    expect(out.automations![0].lastFiredAt).toBe(at)
    // un secondo segnale mentre è ancora da fare: resta la data più vecchia
    expect(applyAutomationEvents(out, [{ id: 'a1-2', ruleId: 'a1', at: at + 600_000 }]).tasks[0].triggeredAt).toBe(at)
  })

  it('un segnale per un\'automazione sconosciuta non fa nulla', () => {
    const db = withAuto()
    expect(applyAutomationEvents(db, [{ id: 'x', ruleId: 'nope', at: Date.now() }])).toBe(db)
    expect(applyAutomationEvents(db, [])).toBe(db)
  })

  it('completandola torna in attesa del prossimo segnale (non si archivia nemmeno se una tantum)', () => {
    const db = withAuto()
    const at = Date.now()
    const triggered = applyAutomationEvents(db, [{ id: 'e', ruleId: 'a1', at }]).tasks[0]
    const done = applyCompletion({ ...triggered, recurrence: { type: 'once', every: 1 } }, [], at + 5000)
    expect(done.triggeredAt).toBeNull()
    expect(done.archived).toBe(false)
    expect(isWaiting(done)).toBe(true)
  })

  it('se l\'automazione viene eliminata l\'azione torna normale', () => {
    const db = withAuto()
    const tasks = unlinkMissingAutomations(db.tasks, [])
    expect(tasks[0].onEvent).toBeUndefined()
    expect(isWaiting(tasks[0])).toBe(false)
  })

  it('merge tra dispositivi: le automazioni si uniscono e una eliminata non riappare', () => {
    const a = withAuto()
    const b = JSON.parse(JSON.stringify(a)) as AppDatabase
    b.automations = [{ ...auto({ id: 'a2', name: 'Fontana', taskId: 't2' }), updatedAt: 5 }]
    expect(mergeDb(a, b).automations!.map((x) => x.id).sort()).toEqual(['a1', 'a2'])
    // eliminata su un dispositivo (lapide): sull'altro non torna, e l'azione collegata si scollega
    const gone = { ...a, automations: [], tombstones: { ...a.tombstones, a1: Date.now() + 10_000 } }
    const m = mergeDb(a, gone)
    expect(m.automations).toEqual([])
    expect(m.tasks.find((x) => x.id === 'feed')!.onEvent).toBeUndefined()
  })
})

describe('ciclo di un dispositivo (Roomba)', () => {
  const setup = () => {
    const db = createDemoDb()
    const task = { ...db.tasks[0], id: 'asp', name: 'Passare l’aspirapolvere', recurrence: { type: 'weekly' as const, every: 1 }, lastCompletedAt: null, completions: 0, durationMin: undefined }
    const auto = { id: 'a-roomba', kind: 'cycle' as const, name: 'Roomba', deviceId: '', code: '', op: 'eq' as const, value: '', taskId: 'asp', enabled: true, hookToken: 'tok', updatedAt: 1 }
    return { ...db, tasks: [task, ...db.tasks.slice(1)], automations: [auto] }
  }
  const now = Date.now()

  it('«start» mette l’azione in corso senza ora di fine, senza cambiare la sua ricorrenza', async () => {
    const { isRunning, isAutoRunning } = await import('./timers')
    const db = applyAutomationEvents(setup(), [{ id: 'e1', ruleId: 'a-roomba', at: now - 60_000, kind: 'start' }], now)
    const t0 = db.tasks[0]
    expect(isRunning(t0)).toBe(true); expect(isAutoRunning(t0)).toBe(true)
    expect(t0.runningUntil).toBeFalsy()
    expect(t0.onEvent).toBeUndefined(); expect(t0.recurrence.type).toBe('weekly')
    expect(db.automations![0].lastFiredAt).toBe(now - 60_000)
  })

  it('«finish» la completa senza membro e senza stelle, e lo stato «in corso» si chiude; è idempotente', () => {
    const started = applyAutomationEvents(setup(), [{ id: 'e1', ruleId: 'a-roomba', at: now - 3_600_000, kind: 'start' }], now)
    const ev = { id: 'e2', ruleId: 'a-roomba', at: now - 60_000, kind: 'finish' as const }
    const done = applyAutomationEvents(started, [ev], now)
    expect(done.tasks[0].autoRunSince).toBeNull()
    expect(done.tasks[0].lastCompletedAt).toBe(ev.at)
    expect(done.tasks[0].completions).toBe(1)
    const log = done.logs[0]
    expect(log).toMatchObject({ taskId: 'asp', memberId: '', stars: 0, auto: true, timer: true })
    // lo stesso segnale applicato di nuovo (altro dispositivo) non cambia nulla
    const again = applyAutomationEvents(done, [ev], now + 1000)
    expect(again.logs.filter((l) => l.taskId === 'asp' && l.auto)).toHaveLength(1)
    expect(again.tasks[0].completions).toBe(1)
  })

  it('segnali fuori ordine o troppo vecchi non lasciano l’azione «in corso» per sempre', () => {
    const old = applyAutomationEvents(setup(), [{ id: 'e1', ruleId: 'a-roomba', at: now - 6 * 3_600_000, kind: 'start' }], now)
    expect(old.tasks[0].autoRunSince).toBeFalsy()
    // «finish» arrivato prima dello «start» nello stesso invio: si ordinano per ora, quindi finisce completata e non in corso
    const both = applyAutomationEvents(setup(), [
      { id: 'e2', ruleId: 'a-roomba', at: now - 10_000, kind: 'finish' }, { id: 'e1', ruleId: 'a-roomba', at: now - 600_000, kind: 'start' },
    ], now)
    expect(both.tasks[0].autoRunSince).toBeNull(); expect(both.tasks[0].completions).toBe(1)
    // automazione disattivata: nessun effetto
    const off = { ...setup(), automations: [{ ...setup().automations[0], enabled: false }] }
    expect(applyAutomationEvents(off, [{ id: 'e', ruleId: 'a-roomba', at: now, kind: 'start' }], now).tasks[0].autoRunSince).toBeFalsy()
  })

  it('se il «finito» non arriva, dopo 4 ore lo stato «in corso» si toglie senza completare; un completamento a mano lo chiude subito', async () => {
    const { finalizeTimers, AUTO_RUN_MAX_MS } = await import('./timers')
    const { applyCompletion } = await import('./rooms')
    const started = applyAutomationEvents(setup(), [{ id: 'e1', ruleId: 'a-roomba', at: now, kind: 'start' }], now)
    expect(finalizeTimers(started, now + AUTO_RUN_MAX_MS - 1000)).toBe(started)
    const stale = finalizeTimers(started, now + AUTO_RUN_MAX_MS + 1000)
    expect(stale.tasks[0].autoRunSince).toBeNull(); expect(stale.tasks[0].completions).toBe(0); expect(stale.logs).toHaveLength(started.logs.length)
    expect(applyCompletion(started.tasks[0], [], now + 5000).autoRunSince).toBeNull()
  })
})

describe('comandi da Shortcuts', () => {
  const now = Date.now()
  const setup = () => {
    const db = createDemoDb()
    const mk = (id: string, name: string, over: object = {}) => ({ ...db.tasks[0], id, name, recurrence: { type: 'weekly' as const, every: 1 }, lastCompletedAt: null, completions: 0, durationMin: undefined, runningUntil: null, autoRunSince: null, notifyWhenTodo: false, ...over })
    const tasks = [mk('tt', 'Lettiera', { recurrence: { type: 'once' as const, every: 1 }, lastCompletedAt: now - 86_400_000, completions: 1 }), mk('lav', 'Lavatrice', { durationMin: 60 }), mk('pia', 'Piatti'), mk('dup', 'Piatti')]
    const auto = { id: 'a-sc', kind: 'shortcut' as const, name: 'Shortcuts', deviceId: '', code: '', op: 'eq' as const, value: '', taskId: '', enabled: true, hookToken: 'tok', updatedAt: 1 }
    return { ...db, tasks, automations: [auto], logs: [] }
  }
  const cmd = (db: AppDatabase, over: object, at = now - 1000) => applyAutomationEvents(db, [{ id: `e-${at}-${Math.random()}`, ruleId: 'a-sc', at, kind: 'act', who: 'm1', ...over } as any], now)
  const get = (db: AppDatabase, id: string) => db.tasks.find((x) => x.id === id)!

  it('un\'automazione «alexa» applica i comandi come una di Shortcuts', () => {
    const db0 = setup()
    const db = { ...db0, automations: [{ ...db0.automations![0], kind: 'alexa' as const }] }
    const out = cmd(db, { task: 'Lettiera', do: 'todo' })
    expect(nextDue(get(out, 'tt'))).not.toBeNull()
    expect(out.automations![0].lastFiredAt).toBeDefined()
  })

  it('«todo» rimette in to-do un\'azione su richiesta e la tiene lì finché non è completata', () => {
    const db = cmd(setup(), { task: 'Lettiera', do: 'todo' })
    expect(nextDue(get(db, 'tt'))).not.toBeNull()
    expect(db.automations![0].lastError).toBeUndefined()
    const done = cmd(db, { task: 'tt', do: 'complete' }, now - 500)
    expect(nextDue(get(done, 'tt'))).toBeNull()
    expect(done.logs[0]).toMatchObject({ memberId: 'm1', stars: get(done, 'tt').stars })
  })

  it('senza «do» decide lo stato: avvia se ha una durata, finisce se è in corso, altrimenti completa', () => {
    const started = cmd(setup(), { task: 'Lavatrice' })
    expect(get(started, 'lav').runningUntil).toBe(now - 1000 + 60 * 60_000)
    expect(get(started, 'lav').runningBy).toBe('m1')
    const finished = cmd(started, { task: 'Lavatrice' }, now + 60_000)
    expect(get(finished, 'lav').runningUntil).toBeNull()
    expect(finished.logs.some((l) => l.taskId === 'lav' && l.memberId === 'm1')).toBe(true)
    const plain = cmd(setup(), { task: 'dup', do: undefined })
    expect(get(plain, 'dup').completions).toBe(1)
  })

  it('lo stesso comando applicato due volte ha un solo effetto (anche dopo il merge)', () => {
    const ev = { id: 'e1', ruleId: 'a-sc', at: now - 1000, kind: 'act' as const, task: 'Lavatrice', who: 'm1' }
    const once = applyAutomationEvents(setup(), [ev], now)
    const twice = applyAutomationEvents(once, [ev], now + 5000)
    expect(get(twice, 'lav').runningUntil).toBe(get(once, 'lav').runningUntil) // non diventa «finisci»
    expect(get(twice, 'lav').lastCommandAt).toBe(ev.at)
    const merged = mergeDb(once, applyAutomationEvents(setup(), [ev], now))
    expect(get(applyAutomationEvents(merged, [ev], now), 'lav').runningUntil).toBe(get(once, 'lav').runningUntil)
  })

  it('nome sbagliato o ambiguo: nessun effetto e l\'errore si vede; membro sconosciuto: nessuna stella', () => {
    const base = setup() // createDemoDb usa l'ora corrente: si confronta con la stessa istanza
    const wrong = cmd(base, { task: 'Inesistente' })
    expect(wrong.automations![0].lastError).toContain('non riconosciuta')
    expect(wrong.tasks).toEqual(base.tasks)
    expect(cmd(setup(), { task: 'Piatti' }).automations![0].lastError).toContain('Più azioni')
    const noStars = cmd(setup(), { task: 'pia', who: 'sconosciuto' })
    expect(noStars.logs[0]).toMatchObject({ memberId: '', stars: 0, auto: true })
  })

  it('i timer già scaduti si chiudono all\'ora giusta prima del comando: «avvia» dopo un timer finito avvia, non finisce', () => {
    const base = setup()
    const long = { ...base, tasks: base.tasks.map((x) => (x.id === 'lav' ? { ...x, runningUntil: now - 3_000_000, runningBy: 'm1' } : x)) }
    const out = cmd(long, { task: 'Lavatrice' }, now - 1000)
    expect(get(out, 'lav').runningUntil).toBe(now - 1000 + 60 * 60_000) // il vecchio è finito da sé, questo è un nuovo avvio
    expect(out.logs.filter((l) => l.taskId === 'lav')).toHaveLength(1)
  })

  it('automazione disattivata: nessun effetto', () => {
    const off = { ...setup(), automations: [{ ...setup().automations[0], enabled: false }] }
    expect(cmd(off, { task: 'Piatti' }).tasks).toEqual(off.tasks)
  })

  it('l\'automazione shortcut conserva taskId, action e assignTo anche dopo il merge', () => {
    const sc: Automation = { id: 'a-sc', kind: 'shortcut', name: 'Scorciatoia', deviceId: '', code: '', op: 'eq', value: '', taskId: 'lav', action: 'complete', assignTo: 'm1', enabled: true, updatedAt: 1 }
    const db1 = { ...setup(), automations: [sc] }
    const db2 = { ...setup(), automations: [{ ...sc, name: 'Scorciatoia aggiornata', taskId: 'dup', action: 'start', assignTo: 'm2', updatedAt: 2 }] }
    const merged = mergeDb(db1, db2)
    const auto = merged.automations!.find((a) => a.id === 'a-sc')!
    expect(auto.name).toBe('Scorciatoia aggiornata')
    expect(auto.taskId).toBe('dup')
    expect(auto.action).toBe('start')
    expect(auto.assignTo).toBe('m2')
  })
})

describe('assegnazione delle azioni avviate da un\'automazione', () => {
  const now = Date.now()
  const setup = () => {
    const db = createDemoDb()
    const lav = { ...db.tasks[0], id: 'lav', name: 'Lavatrice', durationMin: 60, recurrence: { type: 'weekly' as const, every: 1 }, lastCompletedAt: null, completions: 0, runningUntil: null, autoRunSince: null }
    const auto = { id: 'a-sc', kind: 'shortcut' as const, name: 'Shortcuts', deviceId: '', code: '', op: 'eq' as const, value: '', taskId: '', enabled: true, updatedAt: 1 }
    return { ...db, tasks: [lav, ...db.tasks.slice(1)], automations: [auto], logs: [] }
  }
  const ev = (over: object, at: number) => ({ id: `e${at}`, ruleId: 'a-sc', at, kind: 'act' as const, task: 'lav', ...over })
  const lavOf = (d: AppDatabase) => d.tasks.find((x) => x.id === 'lav')!

  it('senza «who» l\'azione a tempo parte «in corso» senza assegnatario; a fine tempo si completa senza stelle (non al primo membro)', async () => {
    const { finalizeTimers } = await import('./timers')
    const started = applyAutomationEvents(setup(), [ev({}, now - 1000)], now)
    expect(lavOf(started).runningUntil).toBe(now - 1000 + 3_600_000); expect(lavOf(started).runningBy).toBeUndefined()
    const ended = finalizeTimers(started, now + 3_700_000)
    expect(ended.logs[0]).toMatchObject({ taskId: 'lav', memberId: '', stars: 0, auto: true, timer: true })
  })

  it('«finish» vale solo se l\'azione è davvero in corso; se l\'ha avviata a mano un membro, le stelle sono sue', () => {
    const idle = applyAutomationEvents(setup(), [ev({ do: 'finish', who: 'm2' }, now - 1000)], now)
    expect(lavOf(idle).completions).toBe(0); expect(idle.logs).toHaveLength(0)
    expect(idle.automations![0].lastError).toContain('non applicabile')
    // avviata a mano da m1 (timer con assegnatario), poi il comando «finish» dell'automazione
    const manual = { ...setup(), tasks: setup().tasks.map((x) => (x.id === 'lav' ? { ...x, runningUntil: now + 3_000_000, runningBy: 'm1' } : x)) }
    const done = applyAutomationEvents(manual, [ev({ do: 'finish' }, now - 500)], now)
    expect(lavOf(done).runningUntil).toBeNull(); expect(done.logs[0]).toMatchObject({ memberId: 'm1', stars: lavOf(done).stars })
    // timer già scaduto prima del comando: si chiude da sé e «finish» non fa nulla in più
    const expired = { ...manual, tasks: manual.tasks.map((x) => (x.id === 'lav' ? { ...x, runningUntil: now - 5000 } : x)) }
    const late = applyAutomationEvents(expired, [ev({ do: 'finish' }, now - 1000)], now)
    expect(late.logs.filter((l) => l.taskId === 'lav')).toHaveLength(1)
  })

  it('senza assegnatario, chi dà «finish» con un membro se lo prende; per un ciclo l\'automazione può assegnare di base', () => {
    const started = applyAutomationEvents(setup(), [ev({}, now - 120_000)], now)
    const done = applyAutomationEvents(started, [ev({ do: 'finish', who: 'm2' }, now - 1000)], now)
    expect(done.logs[0]).toMatchObject({ memberId: 'm2', stars: lavOf(done).stars })
    const cycle = { ...setup(), automations: [{ id: 'a-cy', kind: 'cycle' as const, name: 'Roomba', deviceId: '', code: '', op: 'eq' as const, value: '', taskId: 'lav', enabled: true, assignTo: 'm2', updatedAt: 1 }], tasks: setup().tasks.map((x) => (x.id === 'lav' ? { ...x, durationMin: undefined } : x)) }
    const s = applyAutomationEvents(cycle, [{ id: 'c1', ruleId: 'a-cy', at: now - 120_000, kind: 'start' }], now)
    expect(lavOf(s).runningBy).toBe('m2')
    const f = applyAutomationEvents(s, [{ id: 'c2', ruleId: 'a-cy', at: now - 1000, kind: 'finish' }], now)
    expect(f.logs[0]).toMatchObject({ memberId: 'm2', stars: lavOf(f).stars, timer: true })
    expect(f.logs[0].auto).toBeFalsy()
    // senza assegnazione nessuna stella
    const none = applyAutomationEvents(applyAutomationEvents({ ...cycle, automations: [{ ...cycle.automations[0], assignTo: undefined }] }, [{ id: 'c1', ruleId: 'a-cy', at: now - 120_000, kind: 'start' }], now), [{ id: 'c2', ruleId: 'a-cy', at: now - 1000, kind: 'finish' }], now)
    expect(none.logs[0]).toMatchObject({ memberId: '', stars: 0, auto: true })
  })
})

describe('«finisci» subito dopo l\'avvio', () => {
  const now = Date.now()
  const setup = () => {
    const db = createDemoDb()
    const lav = { ...db.tasks[0], id: 'lav', name: 'Lavatrice', durationMin: 90, recurrence: { type: 'weekly' as const, every: 1 }, lastCompletedAt: null, completions: 0, runningUntil: null, autoRunSince: null }
    const mk = (id: string) => ({ id, kind: 'shortcut' as const, name: id, deviceId: '', code: '', op: 'eq' as const, value: '', taskId: '', enabled: true, updatedAt: 1 })
    return { ...db, tasks: [lav, ...db.tasks.slice(1)], automations: [mk('a-start'), mk('a-end')], logs: [] }
  }
  const ev = (ruleId: string, kind: string, at: number) => ({ id: `${ruleId}-${at}`, ruleId, at, kind: 'act' as const, task: 'lav', do: kind as 'start' | 'finish' })

  it('se partono insieme «avvia» e «finisci» (stessa notifica), l\'azione resta in corso e l\'errore si vede', () => {
    const out = applyAutomationEvents(setup(), [ev('a-end', 'finish', now - 999), ev('a-start', 'start', now - 1000)], now) // anche con l'ordine di arrivo scambiato
    const lav = out.tasks.find((x) => x.id === 'lav')!
    expect(lav.runningUntil).toBeTruthy() // avviata
    expect(out.logs).toHaveLength(0) // e non completata subito
    expect(out.automations!.find((a) => a.id === 'a-end')!.lastError).toContain('subito dopo l’avvio')
    // un «finisci» vero, a distanza, funziona
    const later = applyAutomationEvents(out, [ev('a-end', 'finish', now + 60_000)], now + 61_000)
    expect(later.tasks.find((x) => x.id === 'lav')!.runningUntil).toBeNull()
    expect(later.logs).toHaveLength(1)
  })
})

describe('task personali da API', () => {
  const rem = (over: Partial<Automation> = {}) => auto({ kind: 'reminders', taskId: '', assignTo: 'm1', ...over })
  const dbWith = (a: Automation): AppDatabase => ({ ...createDemoDb(), automations: [a], personalTasks: [] })
  const ev = { id: 'a1-pt-1', ruleId: 'a1', at: new Date(2026, 11, 22, 10).getTime(), kind: 'ptask' as const, title: 'Chiamare il medico', due: 'tomorrow', time: '09:30', priority: 2 as const }
  it('crea il task personale per il membro, una volta sola', () => {
    const db = dbWith(rem()); db.members = [{ ...db.members[0], id: 'm1' }, ...db.members.slice(1)]
    const once = applyAutomationEvents(db, [ev], ev.at + 1000)
    expect(once.personalTasks).toHaveLength(1)
    expect(once.personalTasks![0]).toMatchObject({ memberId: 'm1', title: 'Chiamare il medico', time: '09:30', priority: 2, dueAt: new Date(2026, 11, 23).getTime() })
    expect(applyAutomationEvents(once, [ev], ev.at + 2000).personalTasks).toHaveLength(1)
  })
  it('senza membro valido non crea nulla e lo segnala', () => {
    const out = applyAutomationEvents(dbWith(rem({ assignTo: undefined })), [ev], ev.at + 1000)
    expect(out.personalTasks).toHaveLength(0)
    expect(out.automations![0].lastError).toContain('Chiamare il medico')
  })
  it('una data AAAA-MM-GG vale quel giorno; un\'automazione disattivata non fa nulla', () => {
    const db = dbWith(rem()); db.members = [{ ...db.members[0], id: 'm1' }]
    expect(applyAutomationEvents(db, [{ ...ev, due: '2027-01-05', time: undefined }], ev.at).personalTasks![0].dueAt).toBe(new Date(2027, 0, 5).getTime())
    expect(applyAutomationEvents({ ...db, automations: [rem({ enabled: false })] }, [ev], ev.at).personalTasks).toHaveLength(0)
  })
})

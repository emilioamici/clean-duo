import { describe, expect, it } from 'vitest'
import type { ActivityLog, AppDatabase, PersonalTask } from '../types'
import { createDemoDb } from './demo'
import { reassignCompletion } from './history'
import { mergeDb, parseDb } from './merge'
import { buildPersonalAlarms, duePersonalAlarms, groupPersonal, personalLateCount, personalSummary, personalAlarmAt, personalDueLabel, quickDue } from './personal'
import { starsSince } from './stats'

const day = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime()
const NOW = day(2026, 11, 9) // mercoledì 9 dicembre 2026
const task = (id: string, memberId: string, over: Partial<PersonalTask> = {}): PersonalTask => ({ id, memberId, title: id, priority: 4, doneAt: null, createdAt: 1, updatedAt: 1, ...over })

describe('task personali', () => {
  it('scadenze rapide: oggi, domani, lunedì prossimo, nessuna', () => {
    expect(quickDue('today', NOW)).toBe(new Date(2026, 11, 9).getTime())
    expect(quickDue('tomorrow', NOW)).toBe(new Date(2026, 11, 10).getTime())
    expect(quickDue('week', NOW)).toBe(new Date(2026, 11, 14).getTime()) // lunedì 14
    expect(new Date(quickDue('week', NOW)!).getDay()).toBe(1)
    expect(quickDue('none', NOW)).toBeNull()
  })
  it('etichetta della scadenza', () => {
    expect(personalDueLabel(day(2026, 11, 9), NOW)).toBe('Oggi')
    expect(personalDueLabel(day(2026, 11, 10), NOW)).toBe('Domani')
    expect(personalDueLabel(day(2026, 11, 8), NOW)).toBe('Ieri')
    expect(personalDueLabel(day(2026, 11, 11), NOW)).toMatch(/ven/i) // venerdì
  })
  it('gruppi: solo i miei, in ritardo / oggi / in arrivo / senza data / completati, in ordine di priorità', () => {
    const all = [
      task('tardi', 'm1', { dueAt: day(2026, 11, 7) }), task('oggi-p3', 'm1', { dueAt: day(2026, 11, 9), priority: 3 }), task('oggi-p1', 'm1', { dueAt: day(2026, 11, 9, 8), priority: 1 }),
      task('dopo', 'm1', { dueAt: day(2026, 11, 20) }), task('senza', 'm1'), task('fatto', 'm1', { doneAt: day(2026, 11, 8) }), task('fatto2', 'm1', { doneAt: day(2026, 11, 9) }),
      task('altrui', 'm2', { dueAt: day(2026, 11, 9) }),
    ]
    const g = groupPersonal(all, 'm1', NOW)
    expect(g.overdue.map((x) => x.id)).toEqual(['tardi'])
    expect(g.today.map((x) => x.id)).toEqual(['oggi-p1', 'oggi-p3'])
    expect(g.upcoming.map((x) => x.id)).toEqual(['dopo'])
    expect(g.nodate.map((x) => x.id)).toEqual(['senza'])
    expect(g.done.map((x) => x.id)).toEqual(['fatto2', 'fatto']) // il più recente prima
    expect(groupPersonal(all, null, NOW).today).toEqual([])
    expect(groupPersonal(undefined, 'm1', NOW).nodate).toEqual([])
  })
  it('il merge unisce i task di due dispositivi e vince la modifica più recente; l\'eliminazione resta', () => {
    const base = createDemoDb()
    const a: AppDatabase = { ...base, personalTasks: [task('x', 'm1', { title: 'vecchio', updatedAt: 5 }), task('y', 'm1')] }
    const b: AppDatabase = { ...base, personalTasks: [task('x', 'm1', { title: 'nuovo', updatedAt: 9 }), task('z', 'm2')] }
    const m = mergeDb(a, b)
    expect(m.personalTasks!.map((x) => `${x.id}:${x.title}`).sort()).toEqual(['x:nuovo', 'y:y', 'z:z'])
    const del = mergeDb({ ...m, personalTasks: m.personalTasks!.filter((x) => x.id !== 'y'), tombstones: { ...m.tombstones, y: 10 } }, m)
    expect(del.personalTasks!.some((x) => x.id === 'y')).toBe(false)
  })
  it('un file senza task personali si legge con l\'elenco vuoto', () => {
    const { personalTasks: _p, ...old } = createDemoDb()
    expect(parseDb(old).personalTasks).toEqual([])
  })
})

describe('task personali con l\'ora', () => {
  const midnight = (d: number) => new Date(2026, 11, d).getTime()
  it('il momento della notifica è il giorno di scadenza all\'ora scelta; senza data o ora, nessuno', () => {
    expect(personalAlarmAt({ dueAt: midnight(10), time: '07:45' })).toBe(new Date(2026, 11, 10, 7, 45).getTime())
    expect(personalAlarmAt({ dueAt: midnight(10), time: null })).toBeNull()
    expect(personalAlarmAt({ dueAt: null, time: '07:45' })).toBeNull()
    expect(personalAlarmAt({ dueAt: midnight(10), time: '25:00' })).toBeNull()
  })
  it('al server vanno solo i miei task da fare con l\'ora nel futuro (entro 7 giorni), in ordine', () => {
    const all = [
      task('dopo', 'm1', { dueAt: midnight(10), time: '09:00' }), task('presto', 'm1', { dueAt: midnight(9), time: '18:00' }),
      task('passato', 'm1', { dueAt: midnight(9), time: '08:00' }), task('fatto', 'm1', { dueAt: midnight(10), time: '10:00', doneAt: 5 }),
      task('senza-ora', 'm1', { dueAt: midnight(10) }), task('lontano', 'm1', { dueAt: midnight(30), time: '10:00' }),
      task('altrui', 'm2', { dueAt: midnight(10), time: '10:00' }),
    ]
    const out = buildPersonalAlarms(all, 'm1', NOW)
    expect(out.map((x) => x.title)).toEqual(['⏰ presto', '⏰ dopo'])
    expect(out[0].at).toBe(new Date(2026, 11, 9, 18).getTime())
    expect(out[0].body).toBe('Task personale delle 18:00')
    expect(buildPersonalAlarms(all, null, NOW)).toEqual([])
  })
  it('con l\'app aperta: avvisa i task appena scaduti una volta sola, e di nuovo se l\'ora cambia', () => {
    const x = task('x', 'm1', { dueAt: midnight(9), time: '11:30', notes: 'porta i documenti' })
    const due = duePersonalAlarms([x], 'm1', new Set(), NOW)
    expect(due).toHaveLength(1)
    expect(duePersonalAlarms([x], 'm1', new Set([due[0].key]), NOW)).toEqual([])
    expect(duePersonalAlarms([{ ...x, time: '11:45' }], 'm1', new Set([due[0].key]), NOW)).toHaveLength(1)
    expect(duePersonalAlarms([{ ...x, time: '09:00' }], 'm1', new Set(), NOW)).toEqual([]) // troppo vecchio (oltre un'ora)
    expect(duePersonalAlarms([{ ...x, time: '13:00' }], 'm1', new Set(), NOW)).toEqual([]) // non ancora
  })
  it('nello stesso giorno, a parità di priorità, prima quelli con l\'ora in ordine di ora', () => {
    const g = groupPersonal([task('tutto-il-giorno', 'm1', { dueAt: midnight(9) }), task('tardi', 'm1', { dueAt: midnight(9), time: '20:00' }), task('presto', 'm1', { dueAt: midnight(9), time: '13:00' })], 'm1', NOW)
    expect(g.today.map((x) => x.id)).toEqual(['presto', 'tardi', 'tutto-il-giorno'])
  })
})

describe('riepilogo e badge dei task personali', () => {
  const all = [
    task('ieri', 'm1', { dueAt: day(2026, 11, 8, 0) }), task('oggi-passato', 'm1', { dueAt: day(2026, 11, 9, 0), time: '10:00' }),
    task('oggi-dopo', 'm1', { dueAt: day(2026, 11, 9, 0), time: '18:00' }), task('oggi', 'm1', { dueAt: day(2026, 11, 9, 0) }),
    task('fatto-oggi', 'm1', { dueAt: day(2026, 11, 9, 0), doneAt: day(2026, 11, 9, 9) }), task('fatto-ieri', 'm1', { doneAt: day(2026, 11, 8) }),
    task('settimana', 'm1', { dueAt: day(2026, 11, 12, 0) }), task('lontano', 'm1', { dueAt: day(2026, 11, 30, 0) }), task('altrui', 'm2', { dueAt: day(2026, 11, 1, 0) }),
  ]
  it('in ritardo: giorni passati e, oggi, quelli con l\'ora già passata; solo i miei e non completati', () => {
    expect(personalLateCount(all, 'm1', NOW)).toBe(2)
    expect(personalLateCount(all, 'm2', NOW)).toBe(1)
    expect(personalLateCount(all, null, NOW)).toBe(0)
  })
  it('riepilogo: da fare oggi, in ritardo, completati oggi, in arrivo in settimana e percentuale', () => {
    expect(personalSummary(all, 'm1', NOW)).toEqual({ todo: 4, late: 2, doneToday: 1, week: 1, pct: 20 })
    expect(personalSummary([], 'm1', NOW).pct).toBe(100)
  })
})

describe('riassegnare un completamento', () => {
  const log = (over: Partial<ActivityLog> = {}): ActivityLog => ({ id: 'l1', taskId: 't12', taskName: 'X', roomId: 'r3', memberId: 'm1', stars: 4, at: day(2026, 11, 5), updatedAt: 1, ...over })
  const db = (l: ActivityLog): AppDatabase => ({ ...createDemoDb(), logs: [l] })
  it('le stelle passano per intero al nuovo titolare', () => {
    const out = reassignCompletion(db(log()), 'l1', 'm2', 99)
    expect(out.logs[0]).toMatchObject({ memberId: 'm2', stars: 4, updatedAt: 99 })
    const stars = starsSince(out.logs, 0)
    expect(stars.m2).toBe(4)
    expect(stars.m1).toBeUndefined()
  })
  it('chi aveva aiutato resta, tranne il nuovo titolare', () => {
    expect(reassignCompletion(db(log({ with: ['m2'] })), 'l1', 'm2').logs[0].with).toEqual([])
    const three = { ...db(log({ with: ['m2'] })), members: [...createDemoDb().members, { id: 'm3', name: 'Terzo', color: '#000', avatar: '🐱', updatedAt: 1 }] }
    expect(reassignCompletion(three, 'l1', 'm3').logs[0].with).toEqual(['m2'])
  })
  it('un completamento automatico diventa normale, con le stelle dell\'azione', () => {
    const d = db(log({ memberId: '', stars: 0, auto: true }))
    const stars = d.tasks.find((x) => x.id === 't12')!.stars
    const out = reassignCompletion(d, 'l1', 'm1').logs[0]
    expect(out.auto).toBeUndefined()
    expect(out).toMatchObject({ memberId: 'm1', stars })
  })
  it('membro sconosciuto, log mancante o stesso titolare: non cambia nulla', () => {
    const d = db(log())
    expect(reassignCompletion(d, 'l1', 'sconosciuto')).toBe(d)
    expect(reassignCompletion(d, 'nessuno', 'm2')).toBe(d)
    expect(reassignCompletion(d, 'l1', 'm1')).toBe(d)
  })
})

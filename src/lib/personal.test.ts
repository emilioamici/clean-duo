import { describe, expect, it } from 'vitest'
import type { ActivityLog, AppDatabase, PersonalTask } from '../types'
import { createDemoDb } from './demo'
import { reassignCompletion } from './history'
import { mergeDb, parseDb } from './merge'
import { groupPersonal, personalDueLabel, quickDue } from './personal'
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

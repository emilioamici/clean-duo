import { describe, expect, it } from 'vitest'
import type { ActivityLog, AppDatabase, Settings } from '../types'
import { createDemoDb } from './demo'
import { monthKey, monthlySeries, monthWinner, prizeFor, restarLogs, taskMonthShares, withPrize } from './stats'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime()
const log = (id: string, taskId: string, memberId: string, when: number, stars = 3, over: Partial<ActivityLog> = {}): ActivityLog =>
  ({ id, taskId, taskName: 'X', roomId: 'r', memberId, stars, at: when, ...over })
const base = (): AppDatabase => { const db = createDemoDb(); return { ...db, logs: [], members: [...db.members.slice(0, 2), { ...db.members[0], id: 'm-terzo', name: 'Terzo' }] } }

describe('classifiche per mese', () => {
  it('monthKey e serie dell\'anno: dodici mesi, le stelle nel mese giusto', () => {
    const db = base(); const [a, b] = db.members
    db.logs = [log('1', 't', a.id, at(2026, 0, 31, 23)), log('2', 't', b.id, at(2026, 1, 1, 0), 2), log('3', 't', a.id, at(2025, 11, 31))]
    const s = monthlySeries(db, 2026)
    expect(s).toHaveLength(12)
    expect(s[0].per[a.id]).toBe(3) // gennaio
    expect(s[0].per[b.id]).toBeUndefined()
    expect(s[1].per[b.id]).toBe(2) // febbraio
    expect(Object.values(s[11].per)).toEqual([]) // il dicembre 2025 non conta
    expect(monthKey(at(2026, 0, 5))).toBe('2026-01')
  })

  it('chi vince il mese: il più alto, pari merito, nessuno se non si è fatto nulla; conta anche chi ha aiutato', () => {
    const db = base(); const [a, b, c] = db.members
    const nov = new Date(2026, 10, 1).getTime()
    expect(monthWinner(db, nov)).toBeNull()
    db.logs = [log('1', 't', a.id, at(2026, 10, 5), 4), log('2', 't', b.id, at(2026, 10, 9), 3), log('3', 't', b.id, at(2026, 11, 1, 0), 9)]
    expect(monthWinner(db, nov)).toEqual({ key: '2026-11', ids: [a.id], stars: 4 }) // dicembre non conta
    db.logs[1] = log('2', 't', b.id, at(2026, 10, 9), 4)
    expect(monthWinner(db, nov)?.ids.sort()).toEqual([a.id, b.id].sort())
    db.logs = [log('1', 't', a.id, at(2026, 10, 5), 4, { with: [c.id] })] // 2 + 2: pari merito
    expect(monthWinner(db, nov)?.ids.sort()).toEqual([a.id, c.id].sort())
    db.logs = [log('9', 't', 'ex-membro', at(2026, 10, 5), 5)]
    expect(monthWinner(db, nov)).toBeNull() // il vincitore non è più nella casa
  })
})

describe('premio per mese', () => {
  const s0: Settings = { weeklyGoal: 10, prize: 'Cena', prizeEmoji: '🍝' }
  it('senza storico vale quello attuale', () => { expect(prizeFor(s0, '2026-11')).toEqual({ prize: 'Cena', prizeEmoji: '🍝' }) })
  it('una modifica vale dal mese in corso, i mesi passati tengono il premio di prima', () => {
    const s1 = withPrize(s0, { prize: 'Cinema' }, at(2026, 11, 2))
    expect(prizeFor(s1, '2026-11')).toEqual({ prize: 'Cena', prizeEmoji: '🍝' })
    expect(prizeFor(s1, '2026-12')).toEqual({ prize: 'Cinema', prizeEmoji: '🍝' })
    expect(prizeFor(s1, '2027-03')).toEqual({ prize: 'Cinema', prizeEmoji: '🍝' }) // vale finché non cambia
    const s2 = withPrize(s1, { prize: 'Gelato' }, at(2027, 0, 3))
    expect(prizeFor(s2, '2026-12')).toEqual({ prize: 'Cinema', prizeEmoji: '🍝' })
    expect(prizeFor(s2, '2027-01').prize).toBe('Gelato')
    expect(prizeFor(s2, '2026-05').prize).toBe('Cena')
  })
  it('un valore uguale non cambia lo storico', () => { expect(withPrize(s0, { prize: 'Cena' }).prizes).toBeUndefined() })
})

describe('stelle cambiate a un\'azione', () => {
  it('rivaluta i completamenti del mese in corso di quell\'azione, non quelli dei mesi passati né di altre azioni', () => {
    const from = new Date(2026, 11, 1).getTime(); const now = at(2026, 11, 15)
    const logs = [log('a', 't1', 'm', at(2026, 11, 3), 2), log('b', 't1', 'm', at(2026, 10, 28), 2), log('c', 't2', 'm', at(2026, 11, 4), 2), log('d', 't1', 'm', at(2026, 11, 5), 2, { auto: true })]
    const out = restarLogs(logs, 't1', 5, from, now)
    expect(out.map((l) => l.stars)).toEqual([5, 2, 2, 2])
    expect(out[0].updatedAt).toBe(now) // vince nel merge
    expect(out[1]).toBe(logs[1])
  })
})

describe('taskMonthShares', () => {
  it('conta le volte per membro nel mese, con chi ha dato una mano, senza i salti', () => {
    const at = new Date(2026, 11, 10).getTime()
    const mk = (id: string, memberId: string, extra: object = {}) => ({ id, taskId: 't', taskName: 'T', roomId: 'r', memberId, stars: 1, at, ...extra }) as never
    const logs = [mk('1', 'a'), mk('2', 'a'), mk('3', 'a'), mk('4', 'b'), mk('5', 'b', { skipped: true }), mk('6', 'a', { at: at - 40 * 86400000 })]
    const r = taskMonthShares(logs, 't', [{ id: 'a' }, { id: 'b' }], new Date(2026, 11, 1).getTime())
    expect(r.map((x) => [x.id, x.pct])).toEqual([['a', 75], ['b', 25]])
  })
})

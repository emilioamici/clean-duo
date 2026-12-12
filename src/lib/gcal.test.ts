import { describe, expect, it } from 'vitest'
import type { PersonalTask } from '../types'
import { ABSENT, gcalEventFor, gcalEventId, gcalHash, planGcalSync } from './gcal'

const NOW = new Date(2026, 11, 12, 20).getTime()
const due = new Date(2026, 11, 14).getTime()
const task = (id: string, over: Partial<PersonalTask> = {}): PersonalTask => ({ id, memberId: 'me', title: `T ${id}`, priority: 4, doneAt: null, createdAt: 1, updatedAt: NOW, ...over })
const TZ = 'Europe/Rome'

describe('Google Calendar', () => {
  it('ID evento fisso e valido per Google (base32hex, almeno 5 caratteri)', () => {
    const id = gcalEventId('p_abc-123')
    expect(id).toMatch(/^[0-9a-v]{5,1024}$/)
    expect(gcalEventId('p_abc-123')).toBe(id)
    expect(gcalEventId('p_abc-124')).not.toBe(id)
  })

  it('con l\'ora: 15 minuti con l\'avviso all\'ora esatta; senza ora tutto il giorno con gli avvisi predefiniti', () => {
    const timed = gcalEventFor(task('a', { dueAt: due, time: '09:30', notes: ' nota ' }), TZ)!
    expect(timed.start).toEqual({ dateTime: '2026-12-14T09:30:00', timeZone: TZ })
    expect(timed.end).toEqual({ dateTime: '2026-12-14T09:45:00', timeZone: TZ })
    expect(timed.reminders).toEqual({ useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] })
    expect(timed.description).toBe('nota')
    const allDay = gcalEventFor(task('b', { dueAt: due }), TZ)!
    expect(allDay.start).toEqual({ date: '2026-12-14' })
    expect(allDay.end).toEqual({ date: '2026-12-15' })
    expect(allDay.reminders.useDefault).toBe(true)
    expect(gcalEventFor(task('c'), TZ)).toBeNull()
    expect(gcalEventFor(task('d', { dueAt: due, doneAt: NOW }), TZ)).toBeNull()
  })

  it('pianifica solo ciò che è cambiato, e solo i task di chi usa il dispositivo', () => {
    const a = task('a', { dueAt: due, time: '09:30' })
    const other = task('x', { memberId: 'altro', dueAt: due })
    const first = planGcalSync([a, other], 'me', {}, TZ, NOW)
    expect(first).toHaveLength(1)
    expect(first[0]).toMatchObject({ kind: 'put', taskId: 'a' })
    const hash = gcalHash(gcalEventFor(a, TZ))
    expect(planGcalSync([a], 'me', { a: hash }, TZ, NOW)).toEqual([])
    expect(planGcalSync([{ ...a, time: '10:00' }], 'me', { a: hash }, TZ, NOW)[0].kind).toBe('put')
  })

  it('toglie gli eventi dei task completati, senza data o eliminati', () => {
    const a = task('a', { dueAt: due })
    const hash = gcalHash(gcalEventFor(a, TZ))
    expect(planGcalSync([{ ...a, doneAt: NOW }], 'me', { a: hash }, TZ, NOW)).toEqual([{ kind: 'del', taskId: 'a', eventId: gcalEventId('a') }])
    expect(planGcalSync([], 'me', { a: hash }, TZ, NOW)).toEqual([{ kind: 'del', taskId: 'a', eventId: gcalEventId('a') }])
    expect(planGcalSync([], 'me', { a: ABSENT }, TZ, NOW)).toEqual([])
    // mai visto e senza data: si segna assente senza chiamare Google
    expect(planGcalSync([task('n')], 'me', {}, TZ, NOW)).toEqual([{ kind: 'del', taskId: 'n', eventId: '' }])
    // completato di recente su un altro dispositivo: si prova a toglierlo una volta; se vecchio, no
    expect(planGcalSync([{ ...a, doneAt: NOW }], 'me', {}, TZ, NOW)[0].eventId).toBe(gcalEventId('a'))
    expect(planGcalSync([{ ...a, doneAt: NOW, updatedAt: NOW - 90 * 86_400_000 }], 'me', {}, TZ, NOW)[0].eventId).toBe('')
  })
})

import { describe, expect, it } from 'vitest'
import { createDemoDb } from './demo'
import { preselectedRooms } from './clean'
import type { Task } from '../types'

const DAY = 86_400_000
const mk = (roomDone?: Record<string, number>): Task => {
  const t = createDemoDb().tasks[0]
  return { ...t, id: 'mr', roomId: 'r1', roomIds: ['r1', 'r2', 'r3'], recurrence: { type: 'weekly', every: 1 }, lastCompletedAt: roomDone ? Math.max(...Object.values(roomDone)) : null, roomDone, createdAt: Date.now() - 30 * DAY, afterTaskId: undefined, onEvent: undefined, archived: false }
}

describe('stanze già scelte al completamento', () => {
  it('dalla singola stanza: solo quella', () => {
    expect(preselectedRooms(mk(), 'r2')).toEqual(['r2'])
  })
  it('dalla pagina Oggi: le stanze da fare adesso', () => {
    const now = Date.now()
    const task = mk({ r1: now - 10 * DAY, r2: now - DAY, r3: now - 9 * DAY })
    expect(preselectedRooms(task, undefined, now)).toEqual(['r1', 'r3'])
  })
  it('dalla pagina Oggi senza stanze da fare: tutte', () => {
    const now = Date.now()
    const task = mk({ r1: now - DAY, r2: now - DAY, r3: now - DAY })
    expect(preselectedRooms(task, undefined, now)).toEqual(['r1', 'r2', 'r3'])
  })
})

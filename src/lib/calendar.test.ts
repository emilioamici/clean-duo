import { describe, expect, it } from 'vitest'
import { icsEscape, icsFileName, personalTaskIcs } from './calendar'
import { base64Url, icsUrl } from '../services/calendar'
import { icsEcho } from '../../worker/src/index'

const NOW = new Date(2026, 11, 12, 20, 0).getTime()
const due = new Date(2026, 11, 14).getTime()
const base = { id: 'abc', title: 'Chiamare il dentista', notes: undefined as string | undefined }

describe('esporta nel calendario', () => {
  it('con l\'ora: evento di 15 minuti con l\'avviso all\'ora del task', () => {
    const ics = personalTaskIcs({ ...base, dueAt: due, time: '09:30' }, NOW)!
    expect(ics).toContain('DTSTART:20261214T093000\r\n')
    expect(ics).toContain('DTEND:20261214T094500\r\n')
    expect(ics).toContain('TRIGGER:PT0M\r\n')
    expect(ics).toContain('UID:personal-abc@cleanduo\r\n')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })

  it('senza ora: tutto il giorno con l\'avviso alle 9; senza scadenza niente evento', () => {
    const ics = personalTaskIcs({ ...base, dueAt: due, time: null }, NOW)!
    expect(ics).toContain('DTSTART;VALUE=DATE:20261214\r\n')
    expect(ics).toContain('DTEND;VALUE=DATE:20261215\r\n')
    expect(ics).toContain('TRIGGER:PT9H\r\n')
    expect(personalTaskIcs({ ...base, dueAt: null, time: '09:00' }, NOW)).toBeNull()
  })

  it('protegge virgole, punti e virgola e a capo; spezza le righe lunghe', () => {
    expect(icsEscape('a,b;c\nd\\e')).toBe('a\\,b\\;c\\nd\\\\e')
    const ics = personalTaskIcs({ ...base, notes: 'è'.repeat(100), dueAt: due, time: null }, NOW)!
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })

  it('nome del file pulito', () => {
    expect(icsFileName('Più caffè, subito!')).toBe('Piu-caffe-subito.ics')
    expect(icsFileName('???')).toBe('task.ics')
  })

  it('il Worker rimanda solo un calendario valido, come text/calendar', async () => {
    const ics = personalTaskIcs({ ...base, notes: 'Note con è', dueAt: due, time: '09:30' }, NOW)!
    const url = new URL(icsUrl('https://w.example', ics, 'Chiamare.ics')!)
    const ok = icsEcho(url.searchParams)
    expect(ok.status).toBe(200)
    expect(ok.headers.get('Content-Type')).toContain('text/calendar')
    expect(await ok.text()).toBe(ics)
    expect(icsEcho(new URLSearchParams({ d: base64Url('<html>ciao</html>') })).status).toBe(400)
    expect(icsEcho(new URLSearchParams({ d: 'non valido!' })).status).toBe(400)
  })
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_VERSION, BASELINE_VERSION, CHANGELOG, compareVersions, entriesSince, pendingNews } from './changelog'

const read = (f: string) => JSON.parse(readFileSync(join(__dirname, '..', f), 'utf8')) as { version: string; packages?: Record<string, { version?: string }> }

describe('novità e versioni', () => {
  it('package.json, package-lock.json e voce in cima al changelog coincidono', () => {
    const pkg = read('package.json'); const lock = read('package-lock.json')
    expect(lock.version).toBe(pkg.version)
    expect(lock.packages?.[''].version).toBe(pkg.version)
    expect(CHANGELOG[0].version).toBe(pkg.version)
  })

  it('le voci sono ben formate, in ordine decrescente e con versioni 1.0.N o 2.0.N diverse', () => {
    expect(CHANGELOG.length).toBeGreaterThan(0)
    for (const e of CHANGELOG) {
      expect(e.version).toMatch(/^[12]\.0\.\d+$/)
      expect(e.title.it.trim() && e.title.en.trim()).toBeTruthy()
      expect(e.items.length).toBeGreaterThan(0)
      for (const it of e.items) expect(it.it.trim() && it.en.trim()).toBeTruthy()
      if (e.date) expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    for (let i = 1; i < CHANGELOG.length; i++) expect(compareVersions(CHANGELOG[i - 1].version, CHANGELOG[i].version)).toBeGreaterThan(0)
    expect(APP_VERSION).toBe(CHANGELOG[0].version)
  })

  it('confronta le versioni numericamente (1.0.9 < 1.0.10)', () => {
    expect(compareVersions('1.0.9', '1.0.10')).toBeLessThan(0)
    expect(compareVersions('2.0.0', '1.9.99')).toBeGreaterThan(0)
    expect(compareVersions('1.0.5', '1.0.5')).toBe(0)
  })

  it('mostra le novità dall\'ultima versione vista; niente per chi è aggiornato o installa ora', () => {
    expect(pendingNews(APP_VERSION, true)).toEqual([])
    expect(pendingNews(null, false)).toEqual([]) // prima installazione
    const old = pendingNews('1.0.26', true)
    expect(old.map((e) => e.version)[0]).toBe(APP_VERSION)
    expect(old.every((e) => compareVersions(e.version, '1.0.26') > 0)).toBe(true)
    // chi aggiorna dalla 1.0.28 (senza «Novità») vede solo le voci successive
    expect(pendingNews(null, true).every((e) => compareVersions(e.version, BASELINE_VERSION) > 0)).toBe(true)
    expect(entriesSince('1.0.0', 3)).toHaveLength(3) // al massimo 3 voci
  })
})

describe('note delle release', () => {
  it('ogni voce produce il testo della GitHub Release in italiano e in inglese; versione sconosciuta = null', async () => {
    const { releaseNotes } = await import('./changelog')
    for (const e of CHANGELOG) {
      const n = releaseNotes(e.version)!
      expect(n).toContain(`## ${e.title.it}`)
      expect(n).toContain(`### English — ${e.title.en}`)
      for (const i of e.items) { expect(n).toContain(`- ${i.it}`); expect(n).toContain(`- ${i.en}`) }
    }
    expect(releaseNotes('9.9.9')).toBeNull()
  })
})

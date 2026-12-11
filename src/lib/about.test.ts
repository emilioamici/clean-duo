import { describe, expect, it } from 'vitest'
import { ABOUT, aboutLinks } from './about'

describe('info sull’app: riferimenti dell’autore', () => {
  it('ogni indirizzo impostato è un https valido e punta al sito giusto', () => {
    const host: Record<string, RegExp> = { linkedin: /(^|\.)linkedin\.com$/, instagram: /(^|\.)instagram\.com$/ }
    for (const l of aboutLinks()) {
      const u = new URL(l.url)
      expect(u.protocol, l.id).toBe('https:')
      expect(u.hostname, l.id).toMatch(host[l.id])
    }
  })
  it('ci sono solo LinkedIn e Instagram, in questo ordine (niente GitHub)', () => {
    expect(aboutLinks().map((l) => l.id)).toEqual(['linkedin', 'instagram'])
    expect(aboutLinks().find((l) => l.id === 'linkedin')?.url).toBe('https://www.linkedin.com/in/emilioamici')
    expect(aboutLinks().find((l) => l.id === 'instagram')?.url).toBe('https://www.instagram.com/emilioamici')
    expect(ABOUT.author).toBe('Emilio Amici')
  })
  it('un pulsante senza indirizzo non compare', () => {
    expect(aboutLinks({ author: 'x', linkedin: '  ', instagram: '' })).toEqual([])
    expect(aboutLinks({ author: 'x', linkedin: 'https://www.linkedin.com/in/x', instagram: '' }).map((l) => l.id)).toEqual(['linkedin'])
  })
})

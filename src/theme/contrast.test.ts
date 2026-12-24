import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { THEME_COLOR } from '../lib/theme'

const css = readFileSync(join(__dirname, 'colors.css'), 'utf8')
const roles = (block: string) => Object.fromEntries([...block.matchAll(/--md-sys-color-([a-z-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
const [light, darkAuto, dark] = css.split(/:root(?=[^{]*\{)/).slice(1).map(roles)

const luminance = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }

const SURFACES = ['surface', 'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest']
const TEXT: Array<[string, string]> = [
  ...['primary', 'secondary', 'tertiary', 'error', 'success'].flatMap((r): Array<[string, string]> => [[`on-${r}`, r], [`on-${r}-container`, `${r}-container`]]),
  ['inverse-on-surface', 'inverse-surface'], ['inverse-primary', 'inverse-surface'],
  ...SURFACES.flatMap((s): Array<[string, string]> => ['on-surface', 'on-surface-variant', 'primary', 'secondary', 'tertiary', 'error', 'success', 'warning'].map((t) => [t, s])),
]

describe('tema Material 3', () => {
  for (const [name, theme] of [['chiaro', light], ['scuro', dark]] as const) {
    it(`${name}: i testi hanno contrasto AA (4,5:1) e i bordi dei controlli 3:1`, () => {
      expect(TEXT.filter(([a, b]) => contrast(theme[a], theme[b]) < 4.5).map(([a, b]) => `${a} su ${b}: ${contrast(theme[a], theme[b]).toFixed(2)}`)).toEqual([])
      expect(contrast(theme.outline, theme.surface)).toBeGreaterThanOrEqual(3)
    })
  }
  it('lo scuro automatico e quello scelto a mano coincidono', () => { expect(darkAuto).toEqual(dark) })
  it('la barra di stato del telefono ha il colore dello sfondo', () => {
    expect(THEME_COLOR).toEqual({ light: light.surface, dark: dark.surface })
    const html = readFileSync(join(__dirname, '../../index.html'), 'utf8')
    expect(html).toContain(light.surface); expect(html).toContain(dark.surface)
  })
})

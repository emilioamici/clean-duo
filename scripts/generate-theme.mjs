// Genera src/theme/colors.css: i ruoli colore di Material 3 (chiaro e scuro) dal colore seed, con la libreria ufficiale di Google.
// Uso: npm run theme            (seed predefinito)
//      npm run theme -- #6750A4 (un altro seed)
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const SEED = process.argv[2] ?? '#B0520F'
const SUCCESS = '#23764B' // colore esteso (non fa parte dei ruoli M3): «fatto», «sincronizzato»

// la libreria ha import senza estensione che Node da solo non risolve: la carica Vite
const server = await createServer({ configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, ssr: { noExternal: true } })
const { Hct, SchemeTonalSpot, SchemeFidelity, TonalPalette, Blend, argbFromHex, hexFromArgb } = await server.ssrLoadModule('@material/material-color-utilities')

const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'inversePrimary',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'surface', 'surfaceDim', 'surfaceBright',
  'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest',
  'onSurface', 'onSurfaceVariant', 'inverseSurface', 'inverseOnSurface',
  'outline', 'outlineVariant', 'shadow', 'scrim',
]
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

function roles(dark) {
  const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(SEED)), dark, 0)
  // l'arancio (primary) viene dallo schema «Fidelity», che nel container tiene il colore del brand; come in Money Duo
  const brand = new SchemeFidelity(Hct.fromInt(argbFromHex(SEED)), dark, 0)
  const out = ROLES.map((r) => [kebab(r), hexFromArgb((/primary/i.test(r) ? brand : scheme)[r])])
  if (dark) {
    // nello scuro sfondi, superfici e bordi sono neri e grigi neutri (non bruni): stessi toni M3, senza tinta
    const grey = TonalPalette.fromHueAndChroma(0, 0)
    for (const role of out) if (/surface|outline/.test(role[0])) role[1] = hexFromArgb(grey.tone(Hct.fromInt(argbFromHex(role[1])).tone))
  }
  const success = TonalPalette.fromInt(Blend.harmonize(argbFromHex(SUCCESS), argbFromHex(SEED)))
  const tones = dark ? [80, 20, 30, 90] : [40, 100, 90, 30]
  ;['success', 'on-success', 'success-container', 'on-success-container'].forEach((n, i) => out.push([n, hexFromArgb(success.tone(tones[i]))]))
  out.push(['warning', dark ? '#ffb877' : '#8a5112']) // sincronizzazione in corso o modifiche da inviare: lo stesso di Money Duo
  return out
}
const block = (sel, dark, pad = '') => `${pad}${sel} {\n${roles(dark).map(([n, v]) => `${pad}  --md-sys-color-${n}: ${v};`).join('\n')}\n${pad}  color-scheme: ${dark ? 'dark' : 'light'};\n${pad}}`

writeFileSync(new URL('../src/theme/colors.css', import.meta.url), `/* GENERATO da scripts/generate-theme.mjs (npm run theme): non modificare a mano. Seed: ${SEED} */
${block(':root', false)}
@media (prefers-color-scheme: dark) {
${block(":root:not([data-theme='light'])", true, '  ')}
}
${block(":root[data-theme='dark']", true)}
`)
await server.close()
console.log(`src/theme/colors.css generato da ${SEED}`)

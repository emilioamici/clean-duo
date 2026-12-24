// Strumenti comuni agli e2e: avviano l'app servita da `vite preview` in un Chromium vero.
// Uso: npm run build && npx vite preview --port 4173 &  poi  node e2e/<file>.cjs [cartella-screenshot]
const { chromium } = require('playwright')

const URL = process.env.E2E_URL || 'http://localhost:4173/'

/** Stampa OK/FAIL e, se fallisce, fa uscire lo script con codice 1 (senza fermarlo: si vedono tutti i controlli). */
const ok = (c, msg) => { console.log(c ? 'OK  ' : 'FAIL', msg); if (!c) process.exitCode = 1 }

/**
 * Apre una pagina dell'app. Con `demo: true` (predefinito) entra subito nella demo locale, senza account Google,
 * e segna come già vista la versione corrente (niente finestra «Novità»). `storage` aggiunge altre chiavi a localStorage.
 */
async function open(browser, { width = 390, height = 844, locale = 'it-IT', colorScheme = 'light', demo = true, storage = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale, colorScheme })
  await ctx.addInitScript(({ demo, storage }) => {
    if (sessionStorage.getItem('e2e:init')) return // solo al primo caricamento: dopo un reload contano i dati salvati dall'app
    sessionStorage.setItem('e2e:init', '1')
    if (demo) localStorage.setItem('cleanduo:demo', 'true')
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v)
  }, { demo, storage })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(URL)
  return { ctx, page, errors }
}

/** Esegue il corpo del test con un browser e chiude tutto; un'eccezione fa fallire lo script. */
function run(body) {
  ;(async () => {
    const browser = await chromium.launch()
    try { await body(browser) } finally { await browser.close() }
  })().catch((e) => { console.error('ERRORE', e); process.exit(1) })
}

/** Aspetta che l'app sia aperta (dentro la casa, non nella prima pagina). Sul telefono la barra laterale c'è ma è nascosta. */
const ready = (page) => page.getByRole('button', { name: /^(Sincronizza|Sync):/ }).filter({ visible: true }).first().waitFor()

/** Il pulsante di una scheda nella barra di navigazione visibile (in basso sul telefono, laterale su tablet e desktop). */
const tab = (page, name) => page.getByRole('navigation').filter({ visible: true }).getByRole('button', { name, exact: true })

const shot = async (page, name) => { if (process.argv[2]) await page.screenshot({ path: `${process.argv[2]}/${name}.png` }) }

module.exports = { URL, ok, open, run, ready, tab, shot }

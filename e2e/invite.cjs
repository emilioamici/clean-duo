// E2E: la casa si condivide solo per email, nessun ID famiglia. Google Drive è simulato: nessun account.
const { chromium } = require('playwright')
const { URL, ok, ready, shot } = require('./helpers.cjs')

const FILE = 'FILEID1234567890'
const json = (body) => ({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) })
const now = Date.now()
const db = {
  houseName: 'Casa prova', rooms: [], tasks: [], logs: [], settings: { weeklyGoal: 20 }, lastUpdated: now,
  members: [{ id: 'm1', name: 'Anna', email: 'anna@example.com', avatar: '🐙', color: '#c0506a', updatedAt: now }],
}

/** Apre l'app con un token già valido e Drive simulato; `houses` = i file trovati nella ricerca. */
async function open(b, houses) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT', serviceWorkers: 'block' })
  await ctx.addInitScript(() => sessionStorage.setItem('cleanduo:token', JSON.stringify({ value: 'e2e', exp: Date.now() + 3600_000 })))
  const meta = { id: FILE, name: 'cleanduo-db.json', version: '1', modifiedTime: new Date(now).toISOString() }
  const shares = []
  await ctx.route('https://www.googleapis.com/**', async (r) => {
    const req = r.request(), u = req.url()
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } })
    if (u.includes('/about')) return r.fulfill(json({ user: { emailAddress: 'anna@example.com', displayName: 'Anna' } }))
    if (u.includes('/permissions')) {
      if (req.method() === 'POST') { shares.push({ url: decodeURIComponent(u), body: req.postDataJSON() }); return r.fulfill(json({ id: 'p2' })) }
      return r.fulfill(json({ permissions: [{ id: 'p1', role: 'owner', emailAddress: 'anna@example.com' }] }))
    }
    if (u.includes('alt=media')) return r.fulfill(json(db))
    if (u.includes('/files?q=')) return r.fulfill(json({ files: houses ? [meta] : [] }))
    return r.fulfill(json(meta))
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(URL)
  return { page, errors, shares }
}

;(async () => {
  const b = await chromium.launch()
  try {
    // ---- accesso senza case: si aspetta l'invito, niente ID da incollare ----
    const a = await open(b, false)
    await a.page.getByText('Hai ricevuto un invito?').waitFor()
    ok(await a.page.getByText(/ID famiglia/).count() === 0, 'accesso senza casa: nessun «ID famiglia»')
    ok(await a.page.getByText('anna@example.com').count() > 0, 'accesso senza casa: dice quale email far invitare')
    ok(await a.page.getByRole('button', { name: 'Cerca di nuovo' }).isEnabled(), 'accesso senza casa: si può cercare di nuovo l’invito')
    await shot(a.page, 'invite-gate')
    ok(a.errors.length === 0, 'accesso: nessun errore in pagina ' + a.errors.join(' | '))

    // ---- chi è già nella casa entra come prima, e invita solo per email ----
    const h = await open(b, true)
    const p = h.page
    await ready(p)
    const news = p.getByRole('button', { name: /^(Ho capito|Chiudi|OK)/ }).filter({ visible: true })
    if (await news.count()) await news.first().click()
    ok(true, 'membro esistente: la casa si apre da sola')
    await p.getByRole('button', { name: /^Impostazioni/ }).filter({ visible: true }).first().click()
    const email = p.getByLabel('Email Google della persona')
    if (!(await email.isVisible().catch(() => false))) await p.getByRole('button', { name: /^Casa e membri/ }).click()
    await email.waitFor()
    ok(await p.getByText(/ID famiglia/).count() === 0, 'Casa e membri: nessun «ID famiglia»')
    await email.fill('bruno@example.com')
    await p.getByRole('button', { name: 'Invia invito' }).click()
    await p.getByText(/^Invito inviato a bruno@example.com/).first().waitFor()
    ok(h.shares.length === 1 && h.shares[0].body.emailAddress === 'bruno@example.com', 'invito: il file è condiviso con quell’email')
    ok(h.shares[0].url.includes('sendNotificationEmail=true') && h.shares[0].url.includes(`#join=${FILE}`) && !/ID famiglia/.test(h.shares[0].url), 'invito: l’email contiene il link e nessun codice')
    await shot(p, 'invite-family')
    ok(h.errors.length === 0, 'casa: nessun errore in pagina ' + h.errors.join(' | '))
  } finally { await b.close() }
})().catch((e) => { console.error('ERRORE', e); process.exit(1) })

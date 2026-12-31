// E2E: finestra «Novità» — compare dopo un aggiornamento, non a chi installa per la prima volta, e si riapre da «Info sull’app».
const { ok, open, run, ready, shot } = require('./helpers.cjs')

const novita = (p) => p.getByRole('heading', { name: /^Novità/ })

run(async (b) => {
  // prima installazione: nessuna finestra
  const first = await open(b); await ready(first.page); await first.page.waitForTimeout(800)
  ok(await novita(first.page).count() === 0, 'prima installazione: la finestra «Novità» non compare')
  await first.ctx.close()

  // aggiornamento da una versione vecchia
  const { page: p, errors } = await open(b, { storage: { 'cleanduo:seenVersion': '1.0.1' } }); await ready(p)
  await novita(p).waitFor({ timeout: 5000 }).catch(() => {})
  const title = await novita(p).count() ? await novita(p).innerText() : ''
  ok(/^Novità · v2\.0\.\d+$/.test(title), `dopo un aggiornamento compare «${title}»`)
  await shot(p, 'whats-new')
  await p.getByRole('button', { name: 'Ho capito' }).click()
  await novita(p).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
  ok(await novita(p).count() === 0, '«Ho capito» chiude la finestra')
  await p.reload(); await ready(p); await p.waitForTimeout(800)
  ok(await novita(p).count() === 0, 'dopo un ricaricamento non ricompare')

  // da Impostazioni → Info sull’app → Novità: tutta la cronologia
  await p.getByRole('button', { name: /^Impostazioni/ }).filter({ visible: true }).first().click()
  await p.getByRole('button', { name: /^Info sull’app/ }).click()
  ok(await p.getByRole('link', { name: /^Le app Duo/ }).getAttribute('href') === 'https://duoapps.it', '«Info sull’app» porta a duoapps.it')
  await p.getByRole('button', { name: /^Novità/ }).click()
  await novita(p).waitFor({ timeout: 5000 }).catch(() => {})
  ok(await novita(p).count() === 1 && (await novita(p).innerText()) === 'Novità', 'da «Info sull’app» si riapre la cronologia completa')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

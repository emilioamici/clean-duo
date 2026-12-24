// E2E: barra di navigazione (barra in basso sul telefono, rail su tablet, drawer su desktop) e Impostazioni — demo locale, nessun account.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

const PAGES = [['Oggi', /^Ciao .+!/], ['Stanze', 'Stanze'], ['Reminders', 'Reminders'], ['Sfida', 'Sfida']]

run(async (b) => {
  // telefono: la barra in basso esce dallo schermo scorrendo in giù e torna risalendo
  const s = await open(b, { width: 390, height: 600 }); await ready(s.page)
  const top = () => s.page.locator('nav.nav-bar').evaluate((n) => n.getBoundingClientRect().top)
  const scroll = async (y) => { await s.page.locator('main > div').first().evaluate((n, y) => n.scrollTo(0, y), y); await s.page.waitForTimeout(700) }
  await scroll(300); ok(await top() >= 600, 'telefono: scorrendo in giù la barra in basso si nasconde')
  await scroll(200); ok(await top() < 600, 'telefono: risalendo la barra in basso torna')
  await scroll(0)
  await s.page.getByRole('button', { name: /^Sincronizza:/ }).click()
  await s.page.getByRole('button', { name: /^Sincronizzazione e account/, expanded: true }).waitFor({ timeout: 5000 }).catch(() => {})
  ok(await s.page.getByRole('button', { name: /^Sincronizzazione e account/, expanded: true }).count() === 1, 'telefono: nella demo il simbolo di sincronizzazione apre la sua sezione in Impostazioni')
  await s.page.getByRole('button', { name: 'Indietro' }).filter({ visible: true }).click()
  await s.page.getByRole('heading', { level: 1, name: /^Ciao/ }).waitFor({ timeout: 5000 }).catch(() => {})
  ok(await s.page.getByRole('heading', { level: 1, name: /^Ciao/ }).count() === 1, 'telefono: da Impostazioni la freccia riporta a «Oggi»')
  await s.ctx.close()

  for (const [label, w, h] of [['telefono', 390, 844], ['tablet', 744, 1000], ['desktop', 1280, 800]]) {
    const { page: p, errors } = await open(b, { width: w, height: h }); await ready(p)
    ok(await p.getByRole('navigation').filter({ visible: true }).count() === 1, `${label}: una sola barra di navigazione visibile`)
    for (const [name, heading] of PAGES) {
      await tab(p, name).click()
      await p.getByRole('heading', { level: 1, name: heading }).waitFor({ timeout: 5000 }).catch(() => {})
      ok(await p.getByRole('heading', { level: 1, name: heading }).count() === 1, `${label}: «${name}» apre la sua pagina`)
      ok(await tab(p, name).getAttribute('aria-current') === 'page', `${label}: «${name}» è segnata come scheda attiva`)
    }
    await tab(p, 'Stanze').click()
    await p.locator('main button.card').first().click()
    await p.getByRole('button', { name: 'Indietro' }).waitFor()
    await tab(p, 'Stanze').click()
    await p.getByRole('heading', { level: 1, name: 'Stanze' }).waitFor({ timeout: 5000 }).catch(() => {})
    ok(await p.getByRole('heading', { level: 1, name: 'Stanze' }).count() === 1, `${label}: «Stanze» dentro una stanza riporta all’elenco`)
    if (label === 'telefono') await tab(p, 'Oggi').click() // sul telefono l'ingranaggio sta in alto a destra in «Oggi»
    await p.getByRole('button', { name: /^Impostazioni/ }).filter({ visible: true }).first().click()
    await p.getByRole('heading', { level: 1, name: 'Impostazioni' }).waitFor()
    for (const s of ['Aspetto', 'Casa e membri', 'Notifiche', 'Dati', 'Info sull’app']) {
      ok(await p.getByRole('button', { name: new RegExp('^' + s), expanded: false }).count() === 1, `${label}: in Impostazioni c’è la sezione «${s}»`)
    }
    await shot(p, `tabs-${label}`)
    ok(errors.length === 0, `${label}: nessun errore in pagina ` + errors.join(' | '))
  }
})

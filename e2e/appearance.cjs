// E2E: Impostazioni → Aspetto — tema (Mochi/Zenitsu) e lingua, applicati subito e ricordati dopo un ricaricamento.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

const theme = (p) => p.evaluate(() => document.documentElement.dataset.theme ?? 'auto')

run(async (b) => {
  const { page: p, errors } = await open(b); await ready(p)
  ok(await theme(p) === 'auto', 'all’inizio il tema è automatico')
  await p.getByRole('button', { name: /^Impostazioni/ }).filter({ visible: true }).first().click()
  await p.getByRole('heading', { level: 1, name: 'Impostazioni' }).waitFor()
  await p.getByRole('button', { name: /^Aspetto/ }).click()

  await p.getByRole('radio', { name: /Modalità Zenitsu/ }).click()
  ok(await theme(p) === 'dark', 'Zenitsu: la pagina passa al tema scuro')
  ok(await p.getByRole('radio', { name: /Modalità Zenitsu/ }).getAttribute('aria-checked') === 'true', 'Zenitsu: l’opzione risulta scelta')

  await p.getByRole('radiogroup', { name: 'Lingua' }).getByRole('radio', { name: 'English' }).click()
  await p.getByRole('heading', { level: 1, name: 'Settings' }).waitFor({ timeout: 5000 }).catch(() => {})
  ok(await p.getByRole('heading', { level: 1, name: 'Settings' }).count() === 1, 'English: il titolo diventa «Settings»')
  ok(await tab(p, 'Today').count() === 1 && await tab(p, 'Rooms').count() === 1, 'English: anche la barra di navigazione è tradotta')
  ok(await p.evaluate(() => document.documentElement.lang) === 'en', 'English: lang="en" sulla pagina')
  await shot(p, 'appearance-en-dark')

  await p.reload(); await ready(p)
  ok(await theme(p) === 'dark' && await tab(p, 'Today').count() === 1, 'dopo un ricaricamento tema scuro e inglese restano')

  // si torna indietro
  await p.getByRole('button', { name: /^Settings/ }).filter({ visible: true }).first().click()
  await p.getByRole('heading', { level: 1, name: 'Settings' }).waitFor()
  if (await p.getByRole('radiogroup', { name: 'Language' }).count() === 0) await p.getByRole('button', { name: /^Appearance/ }).click()
  await p.getByRole('radiogroup', { name: 'Language' }).getByRole('radio', { name: 'Italiano' }).click()
  await p.getByRole('radio', { name: /Modalità Mochi/ }).click()
  ok(await theme(p) === 'light' && await p.getByRole('heading', { level: 1, name: 'Impostazioni' }).count() === 1, 'si torna a Mochi e all’italiano')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

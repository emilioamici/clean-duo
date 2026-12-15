// E2E: prima pagina (accesso con Google o demo), ingresso nella demo e lingua del dispositivo.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

run(async (b) => {
  // ---- prima volta, in italiano ----
  const { page: p, errors } = await open(b, { demo: false })
  await p.waitForSelector('text=Accedi con Google')
  ok(await p.getByRole('button', { name: 'Accedi con Google' }).isVisible(), 'prima pagina: c’è «Accedi con Google»')
  ok(await p.getByRole('navigation').count() === 0, 'prima pagina: niente barra di navigazione prima di entrare')
  const priv = p.getByRole('link', { name: 'Privacy e cookie' })
  ok(await priv.isVisible(), 'prima pagina: c’è il link «Privacy e cookie» prima di accedere')
  ok(/privacy\.html$/.test(await priv.getAttribute('href')), 'prima pagina: il link apre l’informativa in italiano')
  const pp = await p.context().newPage()
  await pp.goto(new URL(await priv.getAttribute('href'), p.url()).href)
  ok(await pp.getByRole('heading', { level: 1, name: /Informativa sulla privacy e sui cookie/ }).isVisible(), 'informativa: la pagina si apre')
  ok(await pp.locator('#en').count() === 1, 'informativa: c’è la versione inglese')
  await pp.close()
  await shot(p, 'gate')
  await p.getByRole('button', { name: 'Prova senza accedere (demo)' }).click()
  await ready(p)
  ok(await tab(p, 'Oggi').isVisible(), 'demo: si entra nella pagina Oggi')
  ok(await p.getByRole('heading', { level: 1, name: /^Ciao .+!/ }).count() === 1, 'demo: saluta il membro di esempio')
  await p.reload(); await ready(p)
  ok(await p.getByRole('button', { name: 'Accedi con Google' }).count() === 0, 'demo: dopo un ricaricamento si resta dentro, senza ripassare dalla prima pagina')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))

  // ---- dispositivo in inglese ----
  const en = await open(b, { demo: false, locale: 'en-GB' })
  await en.page.waitForSelector('text=Sign in with Google')
  ok(await en.page.evaluate(() => document.documentElement.lang) === 'en', 'dispositivo in inglese: la pagina è in inglese (lang="en")')
  ok(await en.page.getByRole('button', { name: /Try without signing in/ }).isVisible(), 'dispositivo in inglese: il pulsante della demo è tradotto')
  ok(/privacy\.html#en$/.test(await en.page.getByRole('link', { name: 'Privacy and cookies' }).getAttribute('href')), 'dispositivo in inglese: il link apre l’informativa in inglese')
  ok(en.errors.length === 0, 'inglese: nessun errore in pagina ' + en.errors.join(' | '))
})

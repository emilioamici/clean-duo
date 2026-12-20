// E2E: toccando un task si apre (barra del mese) e scorrendo compaiono Modifica ed Elimina.
const { ok, open, run, ready } = require('./helpers.cjs')

const TASK = 'Lavare i piatti'

run(async (b) => {
  const { page: p, errors } = await open(b); await ready(p)
  const row = p.locator('button[aria-expanded]', { hasText: TASK }).first()
  ok(await p.getByTestId('task-month-bar').count() === 0, 'all’inizio nessun task è aperto')
  await row.click()
  ok(await p.getByTestId('task-month-bar').count() === 1, 'toccando il task si apre la barra del mese')
  await row.click()
  ok(await p.getByTestId('task-month-bar').count() === 0, 'toccandolo di nuovo si chiude')
  ok(await p.locator('button', { hasText: 'Elimina' }).count() > 0, 'Modifica/Elimina sono dietro al task (swipe)')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

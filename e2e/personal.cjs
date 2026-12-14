// E2E: task personali — aggiungerne uno dalla pagina e dal «+», ritrovarli dopo un ricaricamento.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

run(async (b) => {
  const { page: p, errors } = await open(b); await ready(p)
  await tab(p, 'Task personali').click(); await p.getByRole('heading', { level: 1, name: 'Personali' }).waitFor()
  const field = p.getByRole('textbox', { name: 'Aggiungi un task personale' })
  await field.fill('Comprare il pane (e2e)')
  await field.press('Enter')
  await p.getByText('Comprare il pane (e2e)').first().waitFor({ timeout: 5000 }).catch(() => {})
  ok(await p.getByText('Comprare il pane (e2e)').count() >= 1, 'dalla pagina: il task compare nella lista')
  ok(await field.inputValue() === '', 'dalla pagina: il campo si svuota dopo l’aggiunta')

  // dal «+»: Task personale
  await tab(p, 'Oggi').click(); await ready(p)
  await p.getByRole('button', { name: 'Aggiungi', exact: true }).filter({ visible: true }).first().click()
  await p.getByRole('button', { name: 'Task personale', exact: true }).click()
  await p.getByRole('heading', { name: 'Nuovo task personale' }).waitFor()
  await p.getByRole('textbox', { name: 'Aggiungi un task personale' }).filter({ visible: true }).fill('Chiamare il medico (e2e)')
  await p.keyboard.press('Enter')
  await p.getByRole('heading', { name: 'Nuovo task personale' }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
  ok(await p.getByRole('heading', { name: 'Nuovo task personale' }).count() === 0, 'dal «+»: il foglio si chiude dopo l’aggiunta')

  await p.reload(); await ready(p)
  await tab(p, 'Task personali').click(); await p.getByRole('heading', { level: 1, name: 'Personali' }).waitFor()
  ok(await p.getByText('Comprare il pane (e2e)').count() >= 1 && await p.getByText('Chiamare il medico (e2e)').count() >= 1, 'dopo un ricaricamento ci sono tutti e due i task')
  await shot(p, 'personal')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

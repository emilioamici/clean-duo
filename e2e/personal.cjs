// E2E: reminders — aggiungerne uno dalla pagina e dal «+», ritrovarli dopo un ricaricamento.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

run(async (b) => {
  const { page: p, errors } = await open(b); await ready(p)
  await tab(p, 'Reminders').click(); await p.getByRole('heading', { level: 1, name: 'Reminders' }).waitFor()
  await p.getByRole('button', { name: 'Aggiungi', exact: true }).filter({ visible: true }).first().click()
  await p.getByRole('button', { name: 'Reminder', exact: true }).click()
  await p.getByRole('heading', { name: 'Nuovo reminder' }).waitFor()
  await p.getByRole('textbox', { name: 'Aggiungi un reminder' }).filter({ visible: true }).fill('Comprare il pane (e2e)')
  await p.keyboard.press('Enter')
  await p.getByText('Comprare il pane (e2e)').first().waitFor({ timeout: 5000 }).catch(() => {})
  ok(await p.getByText('Comprare il pane (e2e)').count() >= 1, 'da Reminders: il task compare nella lista')

  // dal «+»: Reminder
  await tab(p, 'Oggi').click(); await ready(p)
  await p.getByRole('button', { name: 'Aggiungi', exact: true }).filter({ visible: true }).first().click()
  await p.getByRole('button', { name: 'Reminder', exact: true }).click()
  await p.getByRole('heading', { name: 'Nuovo reminder' }).waitFor()
  await p.getByRole('textbox', { name: 'Aggiungi un reminder' }).filter({ visible: true }).fill('Chiamare il medico (e2e)')
  await p.keyboard.press('Enter')
  await p.getByRole('heading', { name: 'Nuovo reminder' }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
  ok(await p.getByRole('heading', { name: 'Nuovo reminder' }).count() === 0, 'dal «+»: il foglio si chiude dopo l’aggiunta')

  await p.reload(); await ready(p)
  await tab(p, 'Reminders').click(); await p.getByRole('heading', { level: 1, name: 'Reminders' }).waitFor()
  ok(await p.getByText('Comprare il pane (e2e)').count() >= 1 && await p.getByText('Chiamare il medico (e2e)').count() >= 1, 'dopo un ricaricamento ci sono tutti e due i task')
  await shot(p, 'personal')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

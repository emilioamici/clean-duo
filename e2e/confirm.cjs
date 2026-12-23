// E2E: dialog di conferma, chiusura con Esc e snackbar — demo locale, nessun account.
const { ok, open, run, ready, shot } = require('./helpers.cjs')

run(async (b) => {
  const { page: p, errors } = await open(b); await ready(p)
  await p.getByRole('button', { name: /^Impostazioni/ }).filter({ visible: true }).first().click()
  await p.getByRole('button', { name: /^Dati/ }).click()
  const reset = p.getByRole('button', { name: 'Ripristina dati demo' })
  const dialog = p.getByRole('alertdialog', { name: 'Ripristinare i dati demo?' })

  await reset.click(); await dialog.waitFor()
  await shot(p, 'confirm')
  await dialog.getByRole('button', { name: 'Annulla' }).click()
  await dialog.waitFor({ state: 'detached' })
  ok(await p.getByText('Dati demo ripristinati').count() === 0, 'Annulla: il dialog si chiude e non succede nulla')

  await reset.click(); await dialog.waitFor(); await p.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  ok(await p.getByText('Dati demo ripristinati').count() === 0, 'Esc: vale come Annulla')

  await reset.click(); await dialog.getByRole('button', { name: 'Ripristina' }).click()
  await p.getByText('Dati demo ripristinati').waitFor({ timeout: 5000 }).catch(() => {})
  ok(await p.getByText('Dati demo ripristinati').count() === 1, 'Ripristina: conferma e compare la snackbar')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

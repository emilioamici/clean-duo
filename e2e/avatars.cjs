// E2E: le persone sono rappresentate dall'iniziale del nome (niente animaletti) in Oggi, Sfida, membri e modulo del membro.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

const initials = (p) => p.locator('[data-avatar]').filter({ visible: true }).allTextContents()
const onlyInitials = (list) => list.length > 0 && list.every((x) => x === 'G' || x === 'M')

run(async (b) => {
  const { page: p, errors } = await open(b, { colorScheme: process.env.E2E_DARK ? 'dark' : 'light' }); p.setDefaultTimeout(8000); await ready(p)
  ok(onlyInitials(await initials(p)), 'Oggi: accanto ai task ci sono le iniziali')
  await shot(p, 'avatars-today')

  await tab(p, 'Sfida').click()
  await p.getByRole('heading', { level: 1, name: 'Sfida' }).waitFor()
  ok(onlyInitials(await initials(p)), 'Sfida: ci sono le iniziali')
  await shot(p, 'avatars-ranking')

  await tab(p, 'Oggi').click()
  await p.getByRole('button', { name: /^Impostazioni/ }).filter({ visible: true }).first().click()
  await p.getByRole('heading', { level: 1, name: 'Impostazioni' }).waitFor()
  await p.getByRole('button', { name: /^Casa e membri/ }).first().click()
  const edit = p.getByRole('button', { name: 'Modifica Giulia' })
  await edit.waitFor()
  ok((await initials(p)).join('') === 'GM', 'Membri: G e M')
  await shot(p, 'avatars-members')

  await edit.click()
  const dialog = p.getByRole('dialog', { name: 'Modifica membro' })
  await dialog.getByLabel('Nome', { exact: true }).fill('Ada')
  ok(!/\p{Extended_Pictographic}/u.test(await dialog.innerText()), 'Modulo del membro: nessun animaletto da scegliere')
  await shot(p, 'avatars-form')
  await dialog.getByRole('button', { name: /^Salva/ }).filter({ visible: true }).first().click()
  await p.getByRole('button', { name: 'Modifica Ada' }).waitFor()
  ok((await initials(p)).join('') === 'AM', 'cambiando nome cambia l’iniziale')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

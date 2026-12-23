// E2E: completare un'azione da «Oggi» (contatore, obiettivo settimanale, prossima scadenza) e ritrovarla dopo un ricaricamento.
const { ok, open, run, ready, tab, shot } = require('./helpers.cjs')

const TASK = 'Lavare i piatti' // nella demo è quotidiana: è sempre da fare oggi
const badge = async (p) => Number((await tab(p, 'Oggi').innerText()).match(/\d+/)?.[0] ?? 0) // il testo è «4 Oggi»: badge ed etichetta

run(async (b) => {
  const { page: p, errors } = await open(b); await ready(p)
  const before = await badge(p)
  ok(before > 0, `all’inizio ci sono azioni da fare (${before})`)
  ok(await p.getByRole('button', { name: `Completa ${TASK}` }).count() === 1, `«${TASK}» è tra le azioni da fare`)
  await p.getByRole('button', { name: `Completa ${TASK}` }).click()
  await p.getByRole('button', { name: `Completa ${TASK}` }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
  ok(await p.getByRole('button', { name: `Completa ${TASK}` }).count() === 0, `completata, «${TASK}» esce dalle azioni da fare`)
  ok(await badge(p) === before - 1, `il numero sulla scheda Oggi scende di uno (${before} → ${await badge(p)})`)
  await p.getByRole('button', { name: 'Tutte', exact: true }).first().click()
  const row = p.locator('button', { hasText: TASK }).first()
  ok((await row.innerText()).includes('Domani'), `in «Tutte» la prossima volta di «${TASK}» è domani`)
  await shot(p, 'complete-task')

  await p.reload(); await ready(p)
  ok(await badge(p) === before - 1 && await p.getByRole('button', { name: `Completa ${TASK}` }).count() === 0, 'dopo un ricaricamento il completamento resta salvato')
  ok(errors.length === 0, 'nessun errore in pagina ' + errors.join(' | '))
})

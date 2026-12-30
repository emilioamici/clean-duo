import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { useUpdateBusy } from '../lib/updateGuard'
import * as drive from '../services/googleDriveService'
import { claimWidget, parseWidgetCode, revokeWidgets, widgetAvailable, widgetStatus, type WidgetStatus } from '../services/widget'
import { useApp } from '../store/AppContext'
import { askConfirm } from './Confirm'
import { TextField } from './ui'

/** Collega il widget dell'iPhone che mostra e spunta reminder e azioni da fare. Compare solo se il server lo supporta. */
export function WidgetCard() {
  const { mode, fileId, me } = useApp()
  const [avail, setAvail] = useState(false)
  const [state, setState] = useState<WidgetStatus | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  useUpdateBusy(busy || code !== '')
  const on = avail && mode === 'drive' && !!fileId && !!me?.email

  const token = (): string => {
    const tk = drive.currentToken()
    if (!tk) throw new Error(t('Sessione Google scaduta: riconnettiti e riprova.'))
    return tk
  }
  const run = async (fn: () => Promise<void>) => {
    setMsg(null); setBusy(true)
    try { await fn() } catch (e) { setMsg({ text: e instanceof Error ? e.message : String(e), bad: true }) } finally { setBusy(false) }
  }

  useEffect(() => { void widgetAvailable().then(setAvail) }, [])
  useEffect(() => { if (on) void run(async () => setState(await widgetStatus(fileId!, token()))) }, [on, fileId])

  if (!on) return null
  const parsed = parseWidgetCode(code)
  const connect = () => run(async () => {
    await claimWidget(fileId!, token(), parsed!)
    setCode('')
    setMsg({ text: t('Fatto. Torna al widget e tocca «Fatto»: può servire un minuto.') })
  })
  const disconnect = async () => {
    if (!(await askConfirm({ title: t('Scollegare i widget?'), text: t('Smettono di mostrare le tue cose da fare finché non li colleghi di nuovo.'), confirm: t('Scollega'), danger: true }))) return
    await run(async () => {
      await revokeWidgets(fileId!, token())
      setState((s) => (s ? { ...s, widgets: 0 } : s))
      setMsg({ text: t('Widget scollegati.') })
    })
  }

  return (
    <section className="card-outlined p-3" data-testid="widget-card">
      <h3 className="text-title-small">{t('Widget per iPhone')}</h3>
      <p className="mt-1 text-body-small text-on-surface-variant">{t('Reminder e azioni da fare sulla schermata Home, da spuntare senza aprire l’app. Aggiungi il widget e scrivi qui il codice che mostra.')}</p>
      {state && !state.house && <p className="notice mt-2">{t('La casa non è collegata al server: chi l’ha creata deve aprire l’app con l’accesso persistente attivo.')}</p>}
      <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); if (parsed && !busy) void connect() }}>
        <TextField label={t('Codice del widget')} value={code} placeholder="ABCD-EFGH" maxLength={12} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => setCode(e.target.value)} />
        <button type="submit" className="btn btn-filled w-full" disabled={busy || !parsed}>{t('Collega il widget')}</button>
      </form>
      {state && state.widgets > 0 && (
        <>
          <p className="mt-3 text-body-small text-on-surface-variant">{state.widgets === 1 ? t('1 widget collegato') : t('{n} widget collegati', { n: state.widgets })}</p>
          <button type="button" className="btn btn-tonal mt-2 w-full" disabled={busy} onClick={() => void disconnect()}>{t('Scollega i widget')}</button>
        </>
      )}
      {msg && <p role="status" className={`mt-2 text-body-small ${msg.bad ? 'font-medium text-error' : 'text-on-surface-variant'}`}>{msg.text}</p>}
    </section>
  )
}

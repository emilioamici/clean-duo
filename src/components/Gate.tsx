import { Folder, RefreshCw, UserRound, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import * as drive from '../services/googleDriveService'
import { timeAgo } from '../lib/stats'
import { hasSession } from '../services/broker'
import { clearInvite, pendingInvite } from '../services/invite'
import { bridgeAvailable, myHouses } from '../services/bridge'
import { t, useLang } from '../i18n'
import { infoUrl, privacyUrl, termsUrl } from '../lib/about'
import { tb } from '../i18n/rich'
import { useApp } from '../store/AppContext'
import { Spinner, TextField } from './ui'

type Phase = 'login' | 'choose' | 'none' | 'invite'
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Pagina iniziale: «Accedi con Google». Dopo l'accesso la casa viene ritrovata su Drive e collegata
 * in automatico; se non c'è se ne crea una o ci si unisce a quella di un altro con il Picker.
 */
export function Gate({ reconnect = false }: { reconnect?: boolean }) {
  useLang()
  const app = useApp()
  const { config, user, db } = app
  const [phase, setPhase] = useState<Phase>('login')
  const [files, setFiles] = useState<drive.DriveMeta[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [houseName, setHouseName] = useState('La nostra casa')
  const [myName, setMyName] = useState('')
  const [joinId, setJoinId] = useState('')
  /** case trovate dal ponte del Worker: si aprono senza accesso diretto al file */
  const [bridged, setBridged] = useState<Set<string>>(new Set())
  const pickerOk = drive.pickerAvailable(config)

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(msg(e)) } finally { setBusy(false) }
  }

  const started = useRef(false)
  const invite = pendingInvite()
  /** Dopo l'accesso: con un invito si prova ad aprire quel file; se l'app non ha ancora il permesso si chiede un tocco sul Picker. */
  const afterConnect = async (found: drive.DriveMeta[]) => {
    const inv = pendingInvite()
    if (inv) {
      try { await app.joinHouse(inv, false); return } catch (e) {
        if (!(e instanceof drive.NotFoundError)) throw e
      }
      // niente accesso diretto: si prova il ponte del Worker, poi il Picker (un tocco)
      if (await tryBridge(inv)) return
      setPhase('invite'); return
    }
    // le case a cui sono stato invitato, aperte dal ponte del Worker (nessun selettore, nessun ID)
    let list = found
    const ids = new Set<string>()
    const token = drive.currentToken()
    if (token) {
      const extra = (await myHouses(token)).filter((h) => !found.some((f) => f.id === h.id))
      extra.forEach((h) => ids.add(h.id))
      list = [...found, ...extra.map((h): drive.DriveMeta => ({ id: h.id, name: h.name, version: '', modifiedTime: h.modifiedTime }))]
    }
    setBridged(ids)
    if (list.length === 1) await app.joinHouse(list[0].id, false, ids.has(list[0].id)) // una sola casa: collegamento automatico
    else { setFiles(list); setPhase(list.length > 1 ? 'choose' : 'none') }
  }
  /** Apre la casa dal ponte del Worker; false se non è disponibile o non si ha accesso. */
  const tryBridge = async (id: string): Promise<boolean> => {
    if (!(await bridgeAvailable())) return false
    try { await app.joinHouse(id, false, true); return true } catch (e) {
      if (e instanceof drive.NotFoundError) return false
      throw e
    }
  }
  const afterLogin = async () => { await afterConnect(await app.connect()) }
  // ritorno dal login di Google (pagina intera): la sessione c'è già, si prosegue da soli
  useEffect(() => {
    if (!reconnect && !started.current && (drive.hasValidToken() || hasSession())) { started.current = true; void guard(afterLogin) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = () => guard(async () => {
    if (reconnect) { await app.reconnect(); return }
    await afterConnect(await app.connect())
  })

  /** ID famiglia: si prova ad aprire il file; se l'app non ha ancora il permesso (accesso ristretto ai file) un tocco sul Picker lo concede. */
  const joinWithId = async () => {
    try { await app.joinHouse(joinId, false) } catch (e) {
      if (e instanceof drive.NotFoundError && (await tryBridge(drive.parseFileId(joinId)))) return
      if (e instanceof drive.NotFoundError && pickerOk) await app.joinHouse(joinId, true)
      else if (e instanceof drive.NotFoundError) throw new Error(t('Non riesco ad aprire la casa: controlla l’ID e che ti abbia invitato con questo account Google.'))
      else throw e
    }
  }

  const search = () => guard(async () => { await afterConnect(await drive.findDbFiles()) })

  return (
    <div className="flex min-h-full flex-col justify-center px-1 py-10">
      <div className="mb-8 text-center">
        <img src={import.meta.env.BASE_URL + 'app-icon.png'} alt="" draggable={false} className="mx-auto mb-4 h-32 w-32 rounded-xl" />
        <h1 className="text-headline-medium">Clean<span className="text-primary">Duo</span></h1>
        <p className="mt-2 text-body-medium text-on-surface-variant">{t('Le faccende di casa, a punti. Sincronizzate nel tuo Google Drive.')}</p>
      </div>

      <div className="card space-y-4 p-6">
        {err && <p className="notice-error">{err}</p>}

        {phase === 'login' && reconnect && (
          <>
            <h2 className="text-title-large">{t('Sessione Google scaduta')}</h2>
            <p className="text-body-medium text-on-surface-variant">{user?.email ? tb('Per continuare a sincronizzare accedi di nuovo come <b>{email}</b>. I dati della casa sono al sicuro su Drive.', { email: user.email }) : t('Per continuare a sincronizzare accedi di nuovo. I dati della casa sono al sicuro su Drive.')}</p>
          </>
        )}
        {phase === 'login' && !reconnect && invite && (
          <p className="notice text-title-small">{t('Hai un invito per una casa: accedi con Google per entrare.')}</p>
        )}
        {phase === 'login' && !reconnect && (
          <p className="text-body-medium text-on-surface-variant">{tb('Accedi con il <b>tuo account Google</b>. Se la tua casa è già su Drive la ritrovo io; altrimenti puoi crearne una nuova.')}</p>
        )}

        {phase === 'login' && (
          <>
            {!config.clientId && (
              <div className="notice">
                <p className="mb-2">{t('Manca il Client ID OAuth di Google Cloud (vedi README).')}</p>
                <TextField label="Client ID" placeholder="xxxx.apps.googleusercontent.com" autoCapitalize="none" autoCorrect="off"
                  onBlur={(e) => app.setConfig({ ...config, clientId: e.target.value })} />
              </div>
            )}
            <button className="btn btn-filled w-full" disabled={busy || !config.clientId} onClick={() => void login()}>
              {busy ? <Spinner size={18} /> : <UserRound size={18} />}{t('Accedi con Google')}
            </button>
            {reconnect ? (
              <>
                <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => app.setOfflineSkipped(true)}>{t('Continua senza sincronizzare')}</button>
                <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => app.disconnect()}>{t('Scollega questa casa')}</button>
              </>
            ) : (
              <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => app.setDemoSkipped(true)}>{t('Prova senza accedere (demo)')}</button>
            )}
          </>
        )}

        {phase === 'invite' && invite && (
          <>
            <h2 className="text-title-large">{t('Ti hanno invitato in una casa')}</h2>
            <p className="text-body-medium text-on-surface-variant">{t('Per entrare tocca il pulsante e scegli il file della casa: serve a dare a Clean Duo il permesso di aprirlo. Si fa una volta sola.')}</p>
            <button className="btn btn-filled w-full" disabled={busy} onClick={() => void guard(() => app.joinHouse(invite, true))}>
              {busy ? <Spinner size={18} /> : <Folder size={18} />}{t('Scegli il file e unisciti')}
            </button>
            <p className="text-body-small text-on-surface-variant">{t('Se compare «Can’t access your Google Account», in Safari consenti i cookie per questo sito oppure accedi con l’accesso persistente e riprova.')}</p>
            <button className="btn btn-text w-full !whitespace-normal" disabled={busy} onClick={() => { clearInvite(); setPhase('none') }}>{t('Non è il mio invito: crea o cerca un’altra casa')}</button>
          </>
        )}

        {phase === 'choose' && (
          <>
            <p className="text-body-medium text-on-surface-variant">{t('Hai accesso a più case. Quale vuoi aprire?')}</p>
            <div className="space-y-2">
              {files.map((f) => (
                <button key={f.id} disabled={busy} onClick={() => void guard(() => app.joinHouse(f.id, false, bridged.has(f.id)))} className="option !block text-body-medium">
                  <p className="font-medium">{f.name}</p>
                  <p className="text-body-small text-on-surface-variant">{t('aggiornato {when}', { when: timeAgo(new Date(f.modifiedTime).getTime()) })}</p>
                </button>
              ))}
            </div>
          </>
        )}

        {phase === 'none' && (
          <>
            <p className="text-body-medium">{tb('Nessuna casa trovata per <b>{email}</b>.', { email: user?.email ?? t('questo account') })}</p>

            <div className="space-y-3 card-outlined p-3">
              <p className="flex items-center gap-2 text-title-small"><Users size={16} className="text-primary" />{t('Crea la tua casa')}</p>
              <p className="text-body-small text-on-surface-variant">{t('Il database sarà un file nel tuo Drive. Poi inviti gli altri dalle Impostazioni.')}</p>
              <TextField label={t('Nome della casa')} value={houseName} onChange={(e) => setHouseName(e.target.value)} />
              <TextField label={t('Il tuo nome ({name})', { name: user?.name.split(' ')[0] || t('Io') })} value={myName} onChange={(e) => setMyName(e.target.value)} />
              <button className="btn btn-filled w-full" disabled={busy || !houseName.trim()} onClick={() => void guard(() => app.createHouse(houseName.trim(), false, myName))}>
                {busy ? <Spinner size={18} /> : <Users size={18} />}{t('Crea casa')}
              </button>
              {db.tasks.length > 0 && (
                <button className="btn btn-tonal w-full" disabled={busy || !houseName.trim()} onClick={() => void guard(() => app.createHouse(houseName.trim(), true, myName))}>{t('Crea partendo dai dati demo')}</button>
              )}
            </div>

            <div className="space-y-2 card-outlined p-3">
              <p className="flex items-center gap-2 text-title-small"><Folder size={16} className="text-primary" />{t('Entra in una casa con l’ID famiglia')}</p>
              <p className="text-body-small text-on-surface-variant">{t('Chi ha creato la casa ti manda il suo ID famiglia (lo trova in Impostazioni → Casa e membri): incollalo qui.')}</p>
              <TextField code value={joinId} onChange={(e) => setJoinId(e.target.value)} autoCapitalize="none" autoCorrect="off" label={t('ID famiglia')} />
              <button className="btn btn-filled w-full" disabled={busy || !joinId.trim()} onClick={() => void guard(joinWithId)}>
                {busy ? <Spinner size={18} /> : <Folder size={18} />}{t('Entra')}
              </button>
              {pickerOk && <p className="text-body-small text-on-surface-variant">{t('Al primo accesso Google può chiederti di confermare il file della casa con un tocco: serve a dare a Clean Duo il permesso di aprirlo.')}</p>}
            </div>

            <p className="notice">
              {tb('Aspetti un invito? Chiedi di aggiungere <b>{email}</b>, poi', { email: user?.email ?? t('la tua email') })}
              <button className="ml-1 inline-flex items-center gap-1 font-medium text-primary" disabled={busy} onClick={() => void search()}><RefreshCw size={14} />{t('cerca di nuovo')}</button>.
            </p>
          </>
        )}
      </div>
      <p className="mt-6 text-center text-body-small text-on-surface-variant">{t('I dati restano nel tuo Google Drive e su questo dispositivo. Il server della casa (il tuo Cloudflare Worker) li fa solo transitare per gli invitati e non li conserva.')}{' '}
        <a className="font-medium text-primary underline" href={privacyUrl()} target="_blank" rel="noreferrer">{t('Privacy e cookie')}</a>
        {' · '}<a className="font-medium text-primary underline" href={termsUrl()} target="_blank" rel="noreferrer">{t('Termini')}</a>
        {' · '}<a className="font-medium text-primary underline" href={infoUrl()} target="_blank" rel="noreferrer">{t('Cos’è Clean Duo')}</a></p>
    </div>
  )
}

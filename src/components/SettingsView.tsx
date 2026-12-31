import { BellRing, ChevronRight, Zap, Cloud, CloudOff, Database, ExternalLink, Info, LogOut, Megaphone, Palette, PawPrint, RefreshCw, RotateCcw, ShieldCheck, UserRound, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { brokerAvailable } from '../services/broker'
import { pushConfigured } from '../services/push'
import { THEME_NAME } from '../lib/theme'
import { timeAgo } from '../lib/stats'
import { LANG_NAME, getLangPref, t, useLang } from '../i18n'
import { useApp } from '../store/AppContext'
import { HeaderActions } from './Chrome'
import { useUi } from '../store/UiContext'
import { loadOpen, saveOpen, takeTarget, type SectionId } from '../lib/settingsSections'
import { AppearanceCard } from './AppearanceCard'
import { FamilyCard } from './FamilyCard'
import { NotificationsCard } from './NotificationsCard'
import { openWhatsNew } from './WhatsNew'
import { APP_VERSION } from '../changelog'
import { AutomationsCard } from './AutomationsCard'
import { ABOUT, DUO_APPS_URL, aboutLinks, privacyUrl, type AboutLinkId } from '../lib/about'
import { InstagramOutline, LinkedinFilled } from './BrandIcons'
import { Accordion, PageHeader, TextField } from './ui'
import { askConfirm } from './Confirm'

const ABOUT_ICONS: Record<AboutLinkId, typeof LinkedinFilled> = { linkedin: LinkedinFilled, instagram: InstagramOutline }

async function run(fn: () => Promise<unknown>, setBusy: (b: boolean) => void, notify: (m: string) => void) {
  setBusy(true)
  try { await fn() } catch (e) { notify(e instanceof Error ? e.message : t('Operazione non riuscita')) } finally { setBusy(false) }
}

export function SettingsView() {
  useLang()
  const app = useApp()
  const { db, mode, user, status, prefs } = app
  const [open, setOpen] = useState(loadOpen)
  const { setTab } = useUi()
  const drive = useRef<HTMLDivElement>(null)
  // dal simbolo di sincronizzazione in alto si arriva qui con la sezione già aperta: la si porta in vista a transizione finita
  useEffect(() => { if (takeTarget() === 'drive') window.setTimeout(() => drive.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400) }, [])
  const flip = (k: SectionId) => setOpen((o) => { const n = { ...o, [k]: !o[k] }; saveOpen(n); return n })
  const notifOn = prefs.systemNotif || prefs.pushEnabled
  const syncLabel = { demo: t('Demo locale'), idle: t('Sincronizzato'), syncing: t('Sync…'), offline: t('Offline'), auth: t('Riconnetti'), error: t('Errore') }[status]

  return (
    <div>
      <PageHeader
        title={t('Impostazioni')}
        onBack={() => setTab('today')}
        right={<HeaderActions />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
        <div className="space-y-4">
          <Accordion title={t('Aspetto')} icon={<Palette size={20} />} open={!!open.look} onToggle={() => flip('look')} summary={`${t(THEME_NAME[app.theme])} · ${getLangPref() === 'auto' ? t('Automatico') : LANG_NAME[getLangPref()]}`}>
            <AppearanceCard />
          </Accordion>

          <Accordion title={t('Casa e membri')} icon={<Users size={20} />} open={!!open.house} onToggle={() => flip('house')} summary={`${db.houseName} · ${db.members.length === 1 ? t('1 membro') : t('{n} membri', { n: db.members.length })}`}>
            <FamilyCard />
          </Accordion>

          <Accordion title={t('Notifiche')} icon={<BellRing size={20} />} open={!!open.notif} onToggle={() => flip('notif')} summary={notifOn ? t('Attive su questo dispositivo') : t('Disattivate (solo la campanella)')}>
            <NotificationsCard />
          </Accordion>
        </div>

        <div className="space-y-4">
          <div ref={drive}>
            <Accordion title={t('Sincronizzazione e account')} icon={<Cloud size={20} />} open={!!open.drive} onToggle={() => flip('drive')} summary={`${syncLabel}${user?.email ? ` · ${user.email}` : ''}`}>
              <DriveSection />
            </Accordion>
          </div>

          <Accordion title={t('Automazioni')} icon={<Zap size={20} />} open={!!open.auto} onToggle={() => flip('auto')}
            summary={(db.automations?.length ?? 0) > 0 ? t('{n} dispositivi collegati', { n: db.automations!.length }) : t('Collega i dispositivi di casa')}>
            <AutomationsCard />
          </Accordion>

          <Accordion title={t('Dati')} icon={<Database size={20} />} open={!!open.data} onToggle={() => flip('data')} summary={t('{a} azioni · {b} stanze', { a: db.tasks.length, b: db.rooms.length })}>
            <button className="btn btn-tonal w-full" onClick={() => void askConfirm({ title: t('Ripristinare i dati demo?'), text: mode === 'drive' ? t('Ripristinare i dati demo scollega la casa da Drive (il file su Drive resta intatto). Continuare?') : t('Le modifiche locali andranno perse.'), confirm: t('Ripristina'), danger: true }).then((yes) => { if (yes) app.resetDemo() })}>
              <RotateCcw size={16} /> {t('Ripristina dati demo')}
            </button>
          </Accordion>

          <Accordion title={t('Info sull’app')} icon={<Info size={20} />} open={!!open.about} onToggle={() => flip('about')} summary={t('Versione {v}', { v: APP_VERSION })}>
            <div className="flex items-center gap-3">
              <img src={`${import.meta.env.BASE_URL}app-icon.png`} alt="" draggable={false} className="h-14 w-14 shrink-0 rounded-lg" />
              <div className="min-w-0">
                <p className="text-title-large">Clean Duo</p>
                <p className="text-label-medium text-primary">{t('Versione {v}', { v: APP_VERSION })}</p>
                <p className="text-body-small text-on-surface-variant">{t('Le faccende di casa, a punti')}</p>
              </div>
            </div>
            <button type="button" className="mt-3 flex w-full items-center justify-between gap-3 card-outlined p-3 text-left" onClick={openWhatsNew}>
              <span className="flex items-center gap-2.5">
                <span className="icon-tile"><Megaphone size={17} /></span>
                <span>
                  <span className="block text-title-small">{t('Novità')}</span>
                  <span className="block text-body-small text-on-surface-variant">{t('Cosa è cambiato negli ultimi aggiornamenti')}</span>
                </span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-on-surface-variant" aria-hidden />
            </button>
            <a href={DUO_APPS_URL} target="_blank" rel="noopener noreferrer" className="mt-3 flex w-full items-center justify-between gap-3 card-outlined p-3 text-left">
              <span className="flex items-center gap-2.5">
                <span className="icon-tile"><PawPrint size={17} /></span>
                <span>
                  <span className="block text-title-small">{t('Le app Duo')}</span>
                  <span className="block text-body-small text-on-surface-variant">{t('Zenitsu, Mochi e le loro app su duoapps.it')}</span>
                </span>
              </span>
              <ExternalLink size={18} className="shrink-0 text-on-surface-variant" aria-hidden />
            </a>
            <div className="mt-3 space-y-2.5 card-outlined p-3">
              <div>
                <p className="text-label-medium text-on-surface-variant">{t('Creata da')}</p>
                <p className="font-medium">{ABOUT.author}</p>
              </div>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                {aboutLinks().map((l) => {
                  const Icon = ABOUT_ICONS[l.id]
                  return (
                    <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`${l.label} · ${ABOUT.author}`} className="btn btn-outlined">
                      <Icon size={16} className="shrink-0" />{l.label}
                    </a>
                  )
                })}
              </div>
            </div>
          </Accordion>
        </div>
      </div>

      <p className="mt-6 flex gap-2 px-1 pb-4 text-body-small text-on-surface-variant"><ShieldCheck size={16} className="shrink-0" /><span>{t('I dati restano nel tuo Google Drive e su questo dispositivo. Il server della casa (il tuo Cloudflare Worker) li fa solo transitare per gli invitati e non li conserva.')}{' '}<a className="font-medium text-primary underline" href={privacyUrl()} target="_blank" rel="noreferrer">{t('Privacy e cookie')}</a></span></p>
    </div>
  )
}

function DriveSection() {
  const app = useApp()
  const { mode, fileId, user, config, status, statusMessage, lastSyncAt, persistent } = app
  const [cfg, setCfg] = useState(config)
  const [busy, setBusy] = useState(false)
  const [showCfg, setShowCfg] = useState(!config.clientId)
  const [broker, setBroker] = useState(false)
  useEffect(() => { void brokerAvailable().then(setBroker) }, [])
  const dirtyCfg = cfg.clientId !== config.clientId || cfg.apiKey !== config.apiKey || cfg.appId !== config.appId
  const label = { demo: t('Demo locale'), idle: t('Sincronizzato'), syncing: t('Sincronizzazione…'), offline: t('Offline'), auth: t('Riconnessione necessaria'), error: t('Errore') }[status]

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className={`flex h-11 w-11 items-center justify-center rounded-lg ${status === 'idle' ? 'bg-success-container text-on-success-container' : 'bg-surface-container-highest text-on-surface-variant'}`}>{status === 'offline' ? <CloudOff size={22} /> : <Cloud size={22} />}</span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t('Sincronizzazione Google Drive')}</p>
          <p className="truncate text-body-small text-on-surface-variant">{label}{lastSyncAt && status === 'idle' ? ` · ${timeAgo(lastSyncAt)}` : ''}</p>
        </div>
      </div>
      {mode === 'drive' && user?.email && <p className="flex items-center gap-2 text-body-medium text-on-surface-variant"><UserRound size={15} />{user.email}</p>}
      {mode === 'demo' && <p className="text-body-medium text-on-surface-variant">{t('I dati sono solo su questo dispositivo')}</p>}
      {statusMessage && <p className="notice">{statusMessage}</p>}

      {persistent ? (
        <p className="flex items-start gap-2 rounded-md bg-success/10 p-3 text-body-medium text-success"><ShieldCheck size={16} className="mt-0.5 shrink-0" />{t('Accesso persistente attivo: la sessione Google si rinnova da sola, anche in background.')}</p>
      ) : broker && mode === 'drive' ? (
        <button className="btn btn-tonal w-full" disabled={busy} onClick={() => void run(() => app.reconnect(), setBusy, app.notify)}><ShieldCheck size={18} />{t('Attiva l\'accesso persistente')}</button>
      ) : null}

      {mode === 'demo' ? (
        <button className="btn btn-filled w-full" onClick={() => app.setDemoSkipped(false)}>
          <UserRound size={18} /> {t('Accedi con Google')}
        </button>
      ) : status === 'auth' ? (
        <button className="btn btn-filled w-full" disabled={busy} onClick={() => void run(() => app.reconnect(), setBusy, app.notify)}>{t('Riconnetti Google Drive')}</button>
      ) : (
        <button className="btn btn-tonal w-full" disabled={status === 'syncing' || !fileId} onClick={() => void app.syncNow()}><RefreshCw size={16} className={status === 'syncing' ? 'animate-spin' : ''} /> {t('Sincronizza ora')}</button>
      )}

      {mode === 'drive' && (
        <div className="flex gap-2 border-t border-outline-variant pt-3">
          <button className="btn btn-tonal flex-1" disabled={busy} onClick={() => void run(() => app.reconnect(), setBusy, app.notify)}><UserRound size={16} />{t('Cambia account')}</button>
          <button className="btn btn-outlined btn-danger flex-1" onClick={() => app.disconnect()}><LogOut size={16} />{persistent ? t('Esci') : t('Scollega')}</button>
        </div>
      )}

      <button className="btn btn-text" onClick={() => setShowCfg((v) => !v)}>{showCfg ? t('Nascondi configurazione') : t('Configura credenziali Google')}</button>
      {showCfg && (
        <div>
          <TextField label={t('Google Client ID (OAuth)')} placeholder="123456-abc.apps.googleusercontent.com" value={cfg.clientId} onChange={(e) => setCfg({ ...cfg, clientId: e.target.value })} autoCapitalize="none" autoCorrect="off" />
          <TextField label={t('API Key (solo per Picker)')} className="mt-4" placeholder="AIza…" value={cfg.apiKey} onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })} autoCapitalize="none" autoCorrect="off" />
          <TextField label={t('Numero progetto / App ID (solo per Picker)')} className="mt-4" inputMode="numeric" placeholder="123456789012" value={cfg.appId} onChange={(e) => setCfg({ ...cfg, appId: e.target.value })} />
          <button className="btn btn-filled mt-3 w-full" disabled={!dirtyCfg} onClick={() => { app.setConfig(cfg); app.notify(t('Credenziali salvate')) }}>{t('Salva credenziali')}</button>
          {pushConfigured() ? null : <p className="mt-2 text-body-small text-on-surface-variant">{t('Server delle notifiche e dell\'accesso persistente non configurato (vedi README).')}</p>}
        </div>
      )}
    </div>
  )
}

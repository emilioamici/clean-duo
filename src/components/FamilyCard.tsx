import { Check, Copy, Crown, ExternalLink, FolderOpen, Mail, Minus, Pencil, Plus, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import * as drive from '../services/googleDriveService'
import { t } from '../i18n'
import { tb } from '../i18n/rich'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { bridgeAvailable } from '../services/bridge'
import { Avatar, Chip, TextField } from './ui'

const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())

export function CommitInput({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void; label: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return <TextField {...rest} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} />
}

const Box = ({ children }: { children: React.ReactNode }) => <div className="card-outlined p-3">{children}</div>

/** Casa e membri in un'unica scheda (come in Money Duo): nome, membri, invito via email, posizione del database. */
export function FamilyCard() {
  const app = useApp()
  const { db, mode, fileId, user, me, status } = app
  const { openMemberSheet } = useUi()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [copied, setCopied] = useState(false)
  const [bridge, setBridge] = useState(false)
  useEffect(() => { void bridgeAvailable().then(setBridge) }, [])
  const [perms, setPerms] = useState<drive.DrivePermission[]>([])
  const inDrive = mode === 'drive' && !!fileId
  /** aperta dal ponte del Worker: non c'è accesso diretto al file, quindi niente invito né ID da qui */
  const viaBridge = inDrive && !!fileId && drive.isBridged(fileId)

  useEffect(() => {
    if (!inDrive || !fileId || viaBridge || status !== 'idle') return
    drive.listPermissions(fileId).then(setPerms).catch(() => setPerms([]))
  }, [inDrive, fileId, status, app.lastSyncAt])

  const owner = perms.find((p) => p.role === 'owner')?.emailAddress?.toLowerCase() ?? ''
  const isOwner = (e?: string) => !!e && !!owner && e.toLowerCase() === owner
  // se il proprietario non è noto (permessi non leggibili) non si blocca nulla
  const canInvite = !inDrive || (!viaBridge && (!owner || user?.email.toLowerCase() === owner))

  const invite = async () => {
    const mail = email.trim()
    setBusy(true); setErr(''); setInfo('')
    try {
      if (db.members.some((m) => m.email?.toLowerCase() === mail.toLowerCase())) {
        await app.shareWith(mail) // già nella casa: si rimanda l'invito (concede di nuovo l'accesso)
      } else await app.shareWith(mail, name)
      setInfo(t('Invito inviato a {email}. Deve accedere all’app con quell’account Google.', { email: mail }))
      setEmail(''); setName('')
      if (fileId) setPerms(await drive.listPermissions(fileId))
    } catch (e) { setErr(e instanceof Error ? e.message : t('Operazione non riuscita')) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-3">
      <div>
        <CommitInput label={t('Nome della casa')} value={db.houseName} onCommit={(v) => app.updateSettings({ houseName: v.trim() || db.houseName })} />
      </div>

      <div>
        <p className="section-label !mt-0">{t('Membri')}</p>
        <ul className="divide-y divide-outline-variant">
          {db.members.map((m) => {
            const mine = me?.id === m.id
            return (
              <li key={m.id} className="flex items-center gap-3 py-2.5">
                <Avatar member={m} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{m.name}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-body-small text-on-surface-variant">
                    <span className="truncate">{m.email || t('nessuna email')}</span>
                    {isOwner(m.email) && <span className="flex items-center gap-0.5 font-medium text-error"><Crown size={12} />{t('Capofamiglia')}</span>}
                    {mine && <span className="font-medium text-primary">{t('Tu')}</span>}
                  </p>
                </div>
                {!mine && !m.email && <Chip onClick={() => app.setMeId(m.id)}>{t('Sono io')}</Chip>}
                <button className="icon-btn" onClick={() => openMemberSheet({ id: m.id })} aria-label={t('Modifica {name}', { name: m.name })}><Pencil size={15} /></button>
              </li>
            )
          })}
        </ul>
        {!me && <p className="mt-1 text-body-small text-on-surface-variant">{t('Scegli «Sono io» per attribuirti le stelle.')}</p>}
        {inDrive && user && !db.members.some((m) => m.email?.toLowerCase() === user.email.toLowerCase()) && (
          <button className="btn btn-filled mt-2 w-full" onClick={() => { const id = app.upsertMember({ name: user.name.split(' ')[0] || t('Io'), email: user.email, avatar: '🐙', color: '#c0506a' }); app.setMeId(id) }}>
            <UserPlus size={16} /> {t('Aggiungi me')}
          </button>
        )}
      </div>

      <div className="flex items-center justify-between card-outlined px-4 py-2">
        <span className="font-medium">{t('Obiettivo a testa: {n} ⭐/sett.', { n: db.settings.weeklyGoal })}</span>
        <span className="flex gap-2">
          <button className="icon-btn icon-btn-tonal" aria-label="-" onClick={() => app.updateSettings({ weeklyGoal: Math.max(1, db.settings.weeklyGoal - 1) })}><Minus size={20} /></button>
          <button className="icon-btn icon-btn-tonal" aria-label="+" onClick={() => app.updateSettings({ weeklyGoal: db.settings.weeklyGoal + 1 })}><Plus size={20} /></button>
        </span>
      </div>

      {!inDrive ? (
        <Box>
          <p className="mb-2 flex items-center gap-2 text-title-small"><Mail size={16} className="text-primary" />{t('Aggiungi membro')}</p>
          <button className="btn btn-tonal w-full" onClick={() => openMemberSheet({})}><Plus size={16} /> {t('Aggiungi membro')}</button>
          <p className="mt-2 text-body-small text-on-surface-variant">{t('Per invitare qualcuno via email collega prima la casa a Google Drive (Sincronizzazione e account).')}</p>
        </Box>
      ) : viaBridge ? (
        <p className="notice text-body-small">{t('Sei entrato dall’invito: gli inviti ai nuovi membri li fa chi ha creato la casa.')}</p>
      ) : canInvite ? (
        <Box>
          <p className="mb-2 flex items-center gap-2 text-title-small"><Mail size={16} className="text-primary" />{t('Aggiungi membro')}</p>
          <div className="space-y-2">
            <TextField type="email" inputMode="email" autoCapitalize="none" label={t('Email Google della persona')} value={email} onChange={(e) => setEmail(e.target.value)} />
            <TextField label={t('Nome (facoltativo)')} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn btn-filled w-full" disabled={busy || !validEmail(email)} onClick={() => void invite()}>{t('Invia invito')}</button>
          </div>
          {bridge && !app.persistent && <p className="mt-2 notice text-body-small">{t('Per far entrare gli invitati senza il selettore di Google attiva l’accesso persistente (Sincronizzazione e account).')}</p>}
          <p className="mt-2 text-body-small text-on-surface-variant">{tb('L’invito dà accesso in modifica al database su Drive e arriva per email con il link per entrare: la persona deve solo aprirlo e accedere con quell’account Google. Se l’app Google è in modalità <b>Testing</b>, aggiungi la stessa email anche tra gli <b>utenti di prova</b> in Google Cloud Console, altrimenti non potrà accedere.')}</p>
        </Box>
      ) : (
        <p className="notice text-body-small">{t('Solo il capofamiglia ({owner}) può invitare nuovi membri.', { owner })}</p>
      )}
      {inDrive && fileId && !viaBridge && (
        <Box>
          <div className="flex gap-2">
            <TextField label={t('ID famiglia')} readOnly code value={fileId} onFocus={(e) => e.currentTarget.select()} />
            <button className="icon-btn" aria-label={t('Copia ID')} onClick={() => { void navigator.clipboard?.writeText(fileId); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? <Check size={16} /> : <Copy size={16} />}</button>
          </div>
          <p className="mt-1.5 px-1 text-body-small text-on-surface-variant">{t('Il codice da dare a chi entra: dopo l’invito lo incolla all’accesso come «ID famiglia».')}</p>
        </Box>
      )}
      {err && <p className="notice-error">{err}</p>}
      {info && <p className="notice-success flex items-center gap-2"><Check size={16} className="shrink-0" />{info}</p>}

      {inDrive && fileId && !viaBridge && (
        <div className="flex items-center gap-3 border-t border-outline-variant pt-3 text-body-medium">
          <FolderOpen size={18} className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('Posizione del database')}</p>
            <p className="truncate text-body-small text-on-surface-variant">{drive.DB_FILE_NAME}</p>
          </div>
          <a className="inline-flex items-center gap-1 text-label-medium text-primary" href={`https://drive.google.com/file/d/${fileId}/view`} target="_blank" rel="noreferrer"><ExternalLink size={12} /> {t('Apri su Drive')}</a>
        </div>
      )}
    </div>
  )
}

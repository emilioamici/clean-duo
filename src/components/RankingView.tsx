import { BarChart3, Check, ChevronDown, Crown, Gift, History, Star, Undo2, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DAY } from '../lib/clean'
import { monthStart, monthlySeries, round1, starShares, starsSince, timeAgo, yearStart } from '../lib/stats'
import type { ActivityLog } from '../types'
import { locale, t } from '../i18n'
import { useApp } from '../store/AppContext'
import { MeChip, NotificationBell, SyncPill } from './Chrome'
import { CommitInput } from './FamilyCard'
import { MascotPeek } from './Mascots'
import { RoomIcon } from './icons'
import { Accordion, Avatar, PageHeader, Segmented, Sheet } from './ui'

type Period = 'month' | 'year'
type Section = 'prize' | 'history'
const OPEN_KEY = 'cleanduo:rankingOpen'
const loadOpen = (): Partial<Record<Section, boolean>> => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') } catch { return {} } }

/**
 * Chi ha fatto un completamento e chi ha dato una mano. Si può riassegnare del tutto a un altro membro (le stelle vanno a lui);
 * le stelle si dividono in parti uguali tra chi l'ha fatto e gli altri selezionati.
 */
function ContributorsForm({ log, onClose }: { log: ActivityLog; onClose: () => void }) {
  const { db, setLogContributors, reassignLog } = useApp()
  const [owner, setOwner] = useState(log.memberId)
  const who = db.members.find((m) => m.id === owner)
  const others = db.members.filter((m) => m.id !== owner)
  const [picked, setPicked] = useState<string[]>((log.with ?? []).filter((id) => id !== log.memberId))
  const shown = picked.filter((id) => others.some((m) => m.id === id))
  const stars = log.auto || !log.memberId ? (db.tasks.find((x) => x.id === log.taskId)?.stars ?? log.stars) : log.stars
  const each = round1(stars / (1 + shown.length))
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const save = () => {
    if (owner && (owner !== log.memberId || log.auto)) reassignLog(log.id, owner)
    setLogContributors(log.id, shown)
    onClose()
  }
  return (
    <div>
      <p className="text-sm text-muted">{t('«{task}»: chi l’ha fatta e chi ha dato una mano. Le stelle ({n} ⭐) si dividono in parti uguali.', { task: log.taskName, n: stars })}</p>
      <p className="label">{t('Fatta da')}</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Fatta da')}>
        {db.members.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={owner === m.id} onClick={() => setOwner(m.id)}
            className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold transition active:scale-95 ${owner === m.id ? 'border-brand bg-brand/10' : 'border-line bg-bg/60'}`}>
            <Avatar member={m} size={28} />{m.name}
          </button>
        ))}
      </div>
      <p className="label">{t('Hanno dato una mano')}</p>
      <ul className="space-y-2">
        {others.map((m) => {
          const on = shown.includes(m.id)
          return (
            <li key={m.id}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(m.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${on ? 'border-brand bg-brand/10' : 'border-line bg-bg/60'}`}>
                <Avatar member={m} size={32} /><span className="flex-1 font-semibold">{m.name}</span>
                {on && <Check size={18} className="text-brand" strokeWidth={3} />}
              </button>
            </li>
          )
        })}
        {others.length === 0 && <li className="text-sm text-muted">{t('Non ci sono altri membri.')}</li>}
      </ul>
      <p className="mt-3 rounded-xl bg-brand/10 p-3 text-sm font-semibold text-brand">
        {shown.length === 0 ? t('Le stelle vanno tutte a {who}.', { who: who?.name ?? t('Ex membro') }) : t('Ognuno prende {n} ⭐ ({count} persone).', { n: each, count: 1 + shown.length })}
      </p>
      <button type="button" className="glass-btn btn-primary mt-4 w-full !py-3.5" disabled={!owner} onClick={save}>{t('Salva')}</button>
    </div>
  )
}

export function RankingView() {
  const { db, deleteLog, updateSettings } = useApp()
  const [editLog, setEditLog] = useState<string | null>(null)
  const [period, setPeriod] = useState<Period>('month')
  const [open, setOpen] = useState(loadOpen)
  const prizeOpen = open.prize ?? !db.settings.prize // aperta se il premio non è ancora stato scelto
  const flip = (k: Section) => setOpen((o) => { const n = { ...o, [k]: !(k === 'prize' ? prizeOpen : o[k]) }; try { localStorage.setItem(OPEN_KEY, JSON.stringify(n)) } catch { /* noop */ } return n })

  const since = period === 'month' ? monthStart() : yearStart()
  const stars = useMemo(() => starsSince(db.logs, since), [db.logs, since])
  const monthStars = useMemo(() => starsSince(db.logs, monthStart()), [db.logs])
  const ranked = [...db.members].sort((a, b) => (stars[b.id] ?? 0) - (stars[a.id] ?? 0))
  const max = Math.max(1, ...ranked.map((m) => stars[m.id] ?? 0))

  const monthLeader = [...db.members].sort((a, b) => (monthStars[b.id] ?? 0) - (monthStars[a.id] ?? 0))[0]
  const monthLeaderStars = monthLeader ? monthStars[monthLeader.id] ?? 0 : 0
  const daysLeft = Math.ceil((new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).getTime() - Date.now()) / DAY)

  const series = useMemo(() => monthlySeries(db), [db])
  const thisMonth = monthStart()
  const seriesMax = Math.max(1, ...series.flatMap((w) => Object.values(w.per)))

  return (
    <div>
      <PageHeader
        title={t('Sfida')}
        subtitle={t('Chi tiene più in ordine la casa?')}
        right={
          <div className="flex md:hidden items-center gap-2">
            <SyncPill /><NotificationBell /><MeChip />
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 lg:gap-8 items-start">
        {/* Colonna Sinistra: Classifica e Premio */}
        <div className="lg:col-span-7 xl:col-span-7 space-y-4">
          <Segmented<Period> value={period} onChange={setPeriod} options={[{ id: 'month', label: t('Questo mese') }, { id: 'year', label: t('Quest’anno') }]} />

          {/* solo nella vista «Quest'anno»: l'andamento mese per mese, in cima */}
          {period === 'year' && (
            <div className="card p-4">
              <p className="mb-3 flex items-center gap-2 font-bold"><BarChart3 size={20} className="text-brand" /> {t('Quest’anno, mese per mese')}</p>
              <div className="flex h-32 items-end justify-between gap-2">
                {series.map((w) => (
                  <div key={w.start} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <div className="flex h-full w-full items-end justify-center gap-0.5">
                      {db.members.map((m) => (
                        <div key={m.id} className="w-full max-w-3 rounded-t-md transition-all duration-700" style={{ height: `${Math.max(((w.per[m.id] ?? 0) / seriesMax) * 100, w.per[m.id] ? 4 : 0)}%`, background: m.color }} title={`${m.name}: ${w.per[m.id] ?? 0}`} />
                      ))}
                    </div>
                    <span className={`text-[10px] ${w.start === thisMonth ? 'font-bold text-brand' : 'text-muted'}`}>{new Date(w.start).toLocaleDateString(locale(), { month: 'narrow' })}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-xs">
                {db.members.map((m) => <span key={m.id} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />{m.name}</span>)}
              </div>
            </div>
          )}

          <MascotPeek kind="zenitsu" side="left">
            <div className="card space-y-4 p-4">
              {ranked.map((m, i) => {
                const v = stars[m.id] ?? 0
                return (
                  <div key={m.id}>
                    <div className="mb-1.5 flex items-center gap-3">
                      <span className="relative">
                        <Avatar member={m} size={40} />
                        {i === 0 && v > 0 && <Crown size={16} className="absolute -right-1 -top-2.5 rotate-12 fill-brand text-brand" />}
                      </span>
                      <span className="flex-1 font-bold">{m.name}</span>
                      <span className="flex items-center gap-1 text-lg font-extrabold">{v}<Star size={16} className="fill-brand text-brand" /></span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(v / max) * 100}%`, background: `linear-gradient(90deg, ${m.color}, ${m.color}bb)` }} />
                    </div>
                  </div>
                )
              })}
              {ranked.length === 0 && <p className="text-center text-sm text-muted">{t('Aggiungi i membri della casa dalle impostazioni.')}</p>}
            </div>
          </MascotPeek>

          {/* il premio del mese: la scheda mostra il premio e chi è in testa; si apre per scegliere emoji e nome */}
          <div className="card p-4">
            <button type="button" className="flex w-full items-center gap-4 text-left" aria-expanded={prizeOpen} onClick={() => flip('prize')}>
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-3xl">{db.settings.prizeEmoji || '🏆'}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted"><Gift size={13} /> {t('Premio del mese')}</span>
                <span className="block font-bold leading-tight">{db.settings.prize || t('Scegli il premio per il vincitore')}</span>
                {db.settings.prize && (
                  <span className="mt-0.5 block text-xs text-muted">
                    {monthLeader && monthLeaderStars > 0 ? <>{t('In testa:')} <b>{monthLeader.name}</b> ({monthLeaderStars} ⭐) · </> : null}
                    {daysLeft === 1 ? t('1 giorno alla fine') : t('{n} giorni alla fine', { n: daysLeft })}
                  </span>
                )}
              </span>
              <ChevronDown size={20} className={`shrink-0 text-muted transition-transform ${prizeOpen ? 'rotate-180' : ''}`} />
            </button>
            {prizeOpen && (
              <div className="mt-3 flex gap-2">
                <div className="w-16"><CommitInput value={db.settings.prizeEmoji} onCommit={(v) => updateSettings({ prizeEmoji: v })} aria-label={t('Emoji premio')} style={{ textAlign: 'center' }} /></div>
                <div className="flex-1"><CommitInput value={db.settings.prize} placeholder={t('Premio del mese per il vincitore')} onCommit={(v) => updateSettings({ prize: v })} /></div>
              </div>
            )}
          </div>
        </div>

        {/* Colonna Destra: storico */}
        <div className="lg:col-span-5 xl:col-span-5 space-y-3 mt-4 lg:mt-0">
          <Accordion title={t('Attività recenti')} icon={<History size={20} />} open={!!open.history} onToggle={() => flip('history')} summary={db.logs[0] ? `${db.logs[0].auto ? t('Automatico') : db.members.find((x) => x.id === db.logs[0].memberId)?.name ?? ''} · ${db.logs[0].taskName}` : t('Nessuna attività ancora')}>
            <div className="-mx-4 -my-4 divide-y divide-line/70">
              {db.logs.slice(0, 25).map((l) => {
                const m = db.members.find((x) => x.id === l.memberId)
                const logRooms = (l.roomIds ?? [l.roomId]).map((id) => db.rooms.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
                const r = logRooms[0]
                return (
                  <div key={l.id} className="flex items-center gap-3 px-4 py-3">
                    {l.skipped ? <span className="shrink-0 opacity-70"><Avatar member={m} size={34} /></span> : l.auto ? <button type="button" className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand" onClick={() => setEditLog(l.id)} aria-label={t('Assegna «{task}» a un membro', { task: l.taskName })}><Zap size={16} /></button> : <button type="button" className="shrink-0" onClick={() => setEditLog(l.id)} aria-label={t('Chi ha contribuito a «{task}»?', { task: l.taskName })}><Avatar member={m} size={34} /></button>}
                    <div className="min-w-0 flex-1">
                      {l.skipped ? <p className="truncate text-sm text-muted">{t('{who} ha saltato {task}', { who: m?.name ?? t('Un membro'), task: l.taskName })}</p>
                        : l.auto || !l.memberId ? <p className="truncate text-sm">{l.auto ? t('{task} completata in automatico', { task: l.taskName }) : t('{who} ha completato {task}', { who: m?.name ?? t('Ex membro'), task: l.taskName })}</p>
                        : <button type="button" className="block w-full truncate text-left text-sm" onClick={() => setEditLog(l.id)} aria-label={t('Chi ha contribuito a «{task}»?', { task: l.taskName })}>{t('{who} ha completato {task}', { who: m?.name ?? t('Ex membro'), task: l.taskName })}</button>}
                      <p className="flex items-center gap-1 text-xs text-muted">{r && <RoomIcon name={r.icon} size={11} />}{logRooms.length ? logRooms.map((x) => x.name).join(', ') : t('Stanza rimossa')} · {timeAgo(l.at)}
                        {l.with && l.with.length > 0 && <span className="truncate">· {t('con {names}', { names: l.with.map((id) => db.members.find((x) => x.id === id)?.name).filter(Boolean).join(', ') })}</span>}</p>
                    </div>
                    {!l.auto && !l.skipped && <span className="flex shrink-0 items-center gap-0.5 text-sm font-bold">+{round1(starShares(l)[0]?.[1] ?? l.stars)}<Star size={13} className="fill-brand text-brand" /></span>}
                    <button className="glass-btn !p-2 text-muted" aria-label={l.skipped ? t('Annulla il salto di {task}', { task: l.taskName }) : t('Annulla il completamento di {task}', { task: l.taskName })}
                      onClick={() => { if (window.confirm(l.skipped ? t('Annullare il salto di «{task}»? L’azione torna com’era, con la sua scadenza di prima.', { task: l.taskName }) : t('Annullare il completamento di «{task}»? Le stelle si tolgono e l’azione torna da fare.', { task: l.taskName }))) deleteLog(l.id) }}>
                      <Undo2 size={15} />
                    </button>
                  </div>
                )
              })}
              {db.logs.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">{t('Nessuna attività ancora: completa la prima azione!')}</p>}
            </div>
          </Accordion>
        </div>
      </div>
      <Sheet open={!!editLog} onClose={() => setEditLog(null)} title={t('Chi ha contribuito?')}>
        {(() => { const log = db.logs.find((x) => x.id === editLog); return log ? <ContributorsForm key={log.id} log={log} onClose={() => setEditLog(null)} /> : null })()}
      </Sheet>
    </div>
  )
}

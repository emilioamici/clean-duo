import { Trophy, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { monthWinner, prizeFor } from '../lib/stats'
import { locale, t } from '../i18n'
import { useApp } from '../store/AppContext'
import { Avatar } from './ui'

const seenKey = (memberId: string) => `cleanduo:winnerSeen:${memberId}`
const readSeen = (memberId: string): string => { try { return localStorage.getItem(seenKey(memberId)) ?? '' } catch { return '' } }

/**
 * Sotto «Ciao …»: chi ha vinto il mese appena finito e con quale premio. Compare dal primo del mese e resta finché ognuno non lo chiude
 * (la chiusura si ricorda su questo dispositivo, per ogni membro).
 */
export function MonthWinnerBanner() {
  const { db, me } = useApp()
  const memberId = me?.id ?? ''
  const [seen, setSeen] = useState(() => readSeen(memberId))
  const now = new Date()
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const win = useMemo(() => monthWinner(db, prevStart.getTime()), [db.logs, db.members, prevStart.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!win || seen === win.key) return null

  const members = win.ids.map((id) => db.members.find((m) => m.id === id)).filter((m): m is NonNullable<typeof m> => !!m)
  if (members.length === 0) return null
  const month = new Intl.DateTimeFormat(locale(), { month: 'long', ...(prevStart.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).format(prevStart)
  const names = members.map((m) => m.name).join(` ${t('e')} `)
  const { prize, prizeEmoji } = prizeFor(db.settings, win.key)
  const close = () => { try { localStorage.setItem(seenKey(memberId), win.key) } catch { /* noop */ } setSeen(win.key) }

  return (
    <div className="card mb-4 flex items-center gap-3 p-3.5" role="status">
      <span className="flex shrink-0 -space-x-2">
        {members.slice(0, 3).map((m) => <Avatar key={m.id} member={m} size={40} />)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-bold leading-tight"><Trophy size={16} className="shrink-0 text-brand" />
          <span className="truncate">{members.length === 1 ? t('{names} ha vinto {month}!', { names, month }) : t('{names} hanno vinto {month} a pari merito!', { names, month })}</span>
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {win.stars} ⭐{prize ? <> · {t('Premio:')} {prizeEmoji} <b>{prize}</b></> : null}
        </p>
      </div>
      <button type="button" className="glass-btn !h-9 !w-9 shrink-0 !p-0 text-muted" aria-label={t('Chiudi')} onClick={close}><X size={16} /></button>
    </div>
  )
}

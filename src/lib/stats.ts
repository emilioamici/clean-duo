import type { ActivityLog, AppDatabase, Settings } from '../types'
import { DAY, startOfMonth, startOfWeek } from './clean'
import { locale, t } from '../i18n'

export const round1 = (n: number): number => Math.round(n * 10) / 10

/** Chi ha contribuito a un completamento: chi l'ha fatto e gli altri indicati (senza doppioni), con le stelle in parti uguali. */
export function starShares(l: Pick<ActivityLog, 'memberId' | 'stars' | 'with'>): Array<[string, number]> {
  if (!l.memberId) return []
  const others = [...new Set((l.with ?? []).filter((id) => id && id !== l.memberId))]
  const each = l.stars / (1 + others.length)
  return [[l.memberId, each], ...others.map((id): [string, number] => [id, each])]
}

export function starsSince(logs: ActivityLog[], since: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const l of logs) if (l.at >= since) for (const [id, s] of starShares(l)) out[id] = (out[id] ?? 0) + s
  for (const id of Object.keys(out)) out[id] = round1(out[id])
  return out
}

export const weekStart = () => startOfWeek(Date.now())
export const monthStart = () => startOfMonth(Date.now())
export const yearStart = (ts = Date.now()) => new Date(new Date(ts).getFullYear(), 0, 1).getTime()

/** «AAAA-MM» (ora locale). */
export const monthKey = (ts: number): string => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

/** Stelle per membro tra `from` (incluso) e `to` (escluso). */
export function starsBetween(logs: ActivityLog[], from: number, to: number): Record<string, number> {
  return starsSince(logs.filter((l) => l.at < to), from)
}

/** Stelle per membro, mese per mese, in un anno (da gennaio a dicembre). */
export function monthlySeries(db: AppDatabase, year = new Date().getFullYear()) {
  return Array.from({ length: 12 }, (_, i) => {
    const start = new Date(year, i, 1).getTime()
    return { start, per: starsBetween(db.logs, start, new Date(year, i + 1, 1).getTime()) }
  })
}

/** Chi ha vinto il mese che inizia a `monthStartTs` (più membri se pari merito). Nessuno se non si è fatto nulla o se il vincitore non è più nella casa. */
export function monthWinner(db: AppDatabase, monthStartTs: number): { key: string; ids: string[]; stars: number } | null {
  const end = startOfMonth(monthStartTs + 32 * DAY)
  const per = starsBetween(db.logs, monthStartTs, end)
  const entries = db.members.map((m) => [m.id, per[m.id] ?? 0] as const)
  const top = Math.max(0, ...entries.map(([, v]) => v))
  if (top <= 0) return null
  return { key: monthKey(monthStartTs), ids: entries.filter(([, v]) => v === top).map(([id]) => id), stars: top }
}

/** Il premio in vigore in un mese (quello impostato dal mese stesso o dal più recente prima). */
export function prizeFor(settings: Settings, key: string): { prize: string; prizeEmoji: string } {
  const keys = Object.keys(settings.prizes ?? {}).filter((k) => k <= key).sort()
  const hit = keys.length ? settings.prizes![keys[keys.length - 1]] : null
  return hit ?? { prize: settings.prize, prizeEmoji: settings.prizeEmoji }
}

/** Nuove impostazioni del premio, con lo storico aggiornato: la modifica vale dal mese in corso, i mesi passati restano come erano. */
export function withPrize(settings: Settings, change: Partial<Pick<Settings, 'prize' | 'prizeEmoji'>>, now = Date.now()): Settings {
  const next = { ...settings, ...change }
  if (next.prize === settings.prize && next.prizeEmoji === settings.prizeEmoji) return next
  const prizes = { ...(settings.prizes ?? {}) }
  if (!prizes['0000-00']) prizes['0000-00'] = { prize: settings.prize, prizeEmoji: settings.prizeEmoji }
  prizes[monthKey(now)] = { prize: next.prize, prizeEmoji: next.prizeEmoji }
  return { ...next, prizes }
}

/**
 * Cambiano le stelle di un'azione: i completamenti del mese in corso (da `from`) si rivalutano, così anche chi l'ha fatta (e chi ha aiutato)
 * ha le stelle nuove. I mesi passati restano com'erano. Il segno `updatedAt` fa vincere la modifica nel merge.
 */
export function restarLogs(logs: ActivityLog[], taskId: string, stars: number, from: number, now: number): ActivityLog[] {
  return logs.map((l) => (l.taskId === taskId && l.at >= from && !l.auto && !l.skipped && l.stars !== stars ? { ...l, stars, updatedAt: now } : l))
}

/** Stelle per membro nelle ultime n settimane (la più vecchia per prima). */
export function weeklySeries(db: AppDatabase, weeks = 6) {
  const cur = startOfWeek(Date.now())
  return Array.from({ length: weeks }, (_, i) => {
    const start = cur - (weeks - 1 - i) * 7 * DAY
    const end = start + 7 * DAY
    const per: Record<string, number> = {}
    for (const l of db.logs) if (l.at >= start && l.at < end) for (const [id, s] of starShares(l)) per[id] = (per[id] ?? 0) + s
    for (const id of Object.keys(per)) per[id] = round1(per[id])
    return { start, per }
  })
}

export function timeAgo(ts: number, now = Date.now()): string {
  const m = Math.round((now - ts) / 60_000)
  if (m < 1) return t('adesso')
  if (m < 60) return t('{n} min fa', { n: m })
  const h = Math.round(m / 60)
  if (h < 24) return t('{n} h fa', { n: h })
  const d = Math.round(h / 24)
  if (d === 1) return t('ieri')
  if (d < 7) return t('{n} giorni fa', { n: d })
  return new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

/** Quante volte ogni membro ha svolto un task nel mese che inizia a `monthStartTs` (chi l'ha completato e chi ha dato una mano; i salti non contano). */
export function taskMonthShares(logs: ActivityLog[], taskId: string, members: Array<{ id: string }>, monthStartTs = monthStart()): Array<{ id: string; count: number; pct: number }> {
  const end = startOfMonth(monthStartTs + 32 * DAY)
  const count: Record<string, number> = {}
  for (const l of logs) {
    if (l.taskId !== taskId || l.skipped || l.at < monthStartTs || l.at >= end) continue
    for (const [id] of starShares({ ...l, stars: 1 })) count[id] = (count[id] ?? 0) + 1
  }
  const rows = members.map((m) => ({ id: m.id, count: count[m.id] ?? 0 })).filter((r) => r.count > 0)
  const total = rows.reduce((a, r) => a + r.count, 0)
  return rows.sort((a, b) => b.count - a.count).map((r) => ({ ...r, pct: Math.round((r.count / total) * 100) }))
}

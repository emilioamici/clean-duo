import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { APP_VERSION, CHANGELOG, pendingNews, type ChangeEntry } from '../changelog'
import { lang, locale, t, useLang } from '../i18n'
import { Sheet } from './ui'

const pick = (x: { it: string; en: string }): string => (lang() === 'en' ? x.en : x.it)
const SEEN_KEY = 'cleanduo:seenVersion'
const OPEN_EVENT = 'cleanduo:whatsnew'
const read = (k: string): string | null => { try { return localStorage.getItem(k) } catch { return null } }

/** Apre «Novità» con tutta la cronologia (dalle Impostazioni). */
export const openWhatsNew = (): void => { window.dispatchEvent(new Event(OPEN_EVENT)) }

/**
 * «Novità»: compare da sola dopo un aggiornamento, con le voci dall'ultima versione vista;
 * dalle Impostazioni si riapre con tutta la cronologia. Chi installa l'app ora non la vede.
 */
export function WhatsNew() {
  useLang()
  const [entries, setEntries] = useState<ChangeEntry[] | null>(null)
  const [all, setAll] = useState(false)

  useEffect(() => {
    const hadData = !!read('cleanduo:db') || !!read('cleanduo:meta')
    const news = pendingNews(read(SEEN_KEY), hadData)
    if (news.length) setEntries(news)
    else try { localStorage.setItem(SEEN_KEY, APP_VERSION) } catch { /* noop */ }
    const onOpen = () => { setAll(true); setEntries(CHANGELOG) }
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])

  const close = () => { try { localStorage.setItem(SEEN_KEY, APP_VERSION) } catch { /* noop */ } setEntries(null); setAll(false) }
  const dateLabel = (d?: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '')

  return (
    <Sheet open={!!entries} onClose={close} title={all ? t('Novità') : t('Novità · v{version}', { version: APP_VERSION })}>
      {entries && (
        <div>
          <ul className="space-y-5">
            {entries.map((e) => (
              <li key={e.version}>
                <p className="flex items-baseline gap-2">
                  <span className="rounded-full bg-secondary-container px-2 py-0.5 text-label-medium text-on-secondary-container">v{e.version}</span>
                  <span className="font-medium">{pick(e.title)}</span>
                </p>
                {e.date && <p className="mt-0.5 text-body-small text-on-surface-variant">{dateLabel(e.date)}</p>}
                <ul className="mt-2 space-y-1.5 text-body-medium">
                  {e.items.map((it, i) => <li key={i} className="flex gap-2"><Sparkles size={14} className="mt-0.5 shrink-0 text-primary" /><span>{pick(it)}</span></li>)}
                </ul>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-filled mt-6 w-full" onClick={close}>{all ? t('Chiudi') : t('Ho capito')}</button>
        </div>
      )}
    </Sheet>
  )
}

import { Check } from 'lucide-react'
import { THEME_COLOR, THEME_NAME, type Theme } from '../lib/theme'
import { useApp } from '../store/AppContext'
import { MascotImg } from './Mascots'
import { Chip } from './ui'
import { LANG_NAME, getLangPref, setLangPref, t, useLang, type LangPref } from '../i18n'
import { useState } from 'react'

const OPTIONS: Array<{ id: Theme; hint: string }> = [
  { id: 'light', hint: 'Chiara, crema e arancio come il gatto bianco e arancione' },
  { id: 'dark', hint: 'Scura, nera con l’arancio di Clean Duo' },
  { id: 'auto', hint: 'Segue la modalità del telefono' },
]

/** Scelta del tema: Mochi (chiaro), Zenitsu (scuro) o automatico. */
export function AppearanceCard() {
  const { theme, setTheme } = useApp()
  useLang()
  const [langPref, setLang] = useState<LangPref>(getLangPref)
  return (
    <>
    <div role="radiogroup" aria-label={t('Tema dell\'app')} className="space-y-2">
      {OPTIONS.map((o) => {
        const on = theme === o.id
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setTheme(o.id)}
            className={`option ${on ? 'option-selected' : ''}`}>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg" style={{ background: o.id === 'auto' ? `linear-gradient(135deg, ${THEME_COLOR.light} 50%, ${THEME_COLOR.dark} 50%)` : THEME_COLOR[o.id] }}>
              {o.id === 'auto' ? <MascotImg kind="pair" className="h-10 w-auto" /> : <MascotImg kind={o.id === 'dark' ? 'zenitsu' : 'mochi'} className="h-12 w-auto" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{t(THEME_NAME[o.id])}</span>
              <span className="block text-body-small text-on-surface-variant">{t(o.hint)}</span>
            </span>
            {on && <Check size={20} className="shrink-0 text-primary" />}
          </button>
        )
      })}
    </div>
    <p className="section-label">{t('Lingua')}</p>
    <div role="radiogroup" aria-label={t('Lingua')} className="flex gap-2">
      {(['auto', 'it', 'en'] as LangPref[]).map((id) => (
        <Chip key={id} role="radio" aria-checked={langPref === id} selected={langPref === id} onClick={() => { setLangPref(id); setLang(id) }}>{id === 'auto' ? t('Automatico') : LANG_NAME[id]}</Chip>
      ))}
    </div>
    </>
  )
}

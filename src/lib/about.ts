import { lang, type Lang } from '../i18n'

/**
 * Riferimenti dell'autore mostrati in Impostazioni → Info sull'app.
 * Un pulsante compare solo se il suo indirizzo è impostato (https://…): lasciare vuoto per nasconderlo.
 */
export const ABOUT = {
  author: 'Emilio Amici',
  linkedin: 'https://www.linkedin.com/in/emilioamici',
  instagram: 'https://www.instagram.com/emilioamici',
}

/** Pagina iniziale delle app Duo: presenta Zenitsu, Mochi e tutte le loro app. */
export const DUO_APPS_URL = 'https://duoapps.it'

/** Informativa sulla privacy e sui cookie (public/privacy.html), nella lingua dell'app: la versione inglese è nella stessa pagina. */
export const privacyUrl = (l: Lang = lang()): string => `${import.meta.env.BASE_URL}privacy.html${l === 'en' ? '#en' : ''}`

export type AboutLinkId = 'linkedin' | 'instagram'
export const aboutLinks = (a: typeof ABOUT = ABOUT): { id: AboutLinkId; label: string; url: string }[] =>
  ([
    { id: 'linkedin', label: 'LinkedIn', url: a.linkedin },
    { id: 'instagram', label: 'Instagram', url: a.instagram },
  ] as const).filter((l) => l.url.trim() !== '') as { id: AboutLinkId; label: string; url: string }[]

/** Presentazione pubblica dell'app (public/info.html) e termini di utilizzo (public/termini.html), nella lingua dell'app. */
export const infoUrl = (l: Lang = lang()): string => `${import.meta.env.BASE_URL}info.html${l === 'en' ? '#en' : ''}`
export const termsUrl = (l: Lang = lang()): string => `${import.meta.env.BASE_URL}termini.html${l === 'en' ? '#en' : ''}`

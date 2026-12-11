/**
 * Riferimenti dell'autore mostrati in Impostazioni → Info sull'app.
 * Un pulsante compare solo se il suo indirizzo è impostato (https://…): lasciare vuoto per nasconderlo.
 */
export const ABOUT = {
  author: 'Emilio Amici',
  linkedin: 'https://www.linkedin.com/in/emilioamici',
  instagram: 'https://www.instagram.com/emilioamici',
}

export type AboutLinkId = 'linkedin' | 'instagram'
export const aboutLinks = (a: typeof ABOUT = ABOUT): { id: AboutLinkId; label: string; url: string }[] =>
  ([
    { id: 'linkedin', label: 'LinkedIn', url: a.linkedin },
    { id: 'instagram', label: 'Instagram', url: a.instagram },
  ] as const).filter((l) => l.url.trim() !== '') as { id: AboutLinkId; label: string; url: string }[]

import { pushUrl } from './push'

/**
 * Apertura di un evento .ics nel calendario del telefono.
 * Sull'iPhone, da app installata, un file creato al volo (blob o data:) non apre il calendario: serve un indirizzo vero
 * che risponda `text/calendar`. Se il Worker ha l'endpoint `/ics` lo si usa (l'app prepara il file, il Worker lo rimanda);
 * altrimenti si scarica il file (Safari, Android, computer: aprendolo si aggiunge al calendario).
 */

let availability: Promise<boolean> | null = null
/** Il Worker ha l'endpoint `/ics`? (Chiamata una volta: la si avvia all'apertura della scheda, così il tocco non aspetta.) */
export function icsEndpointAvailable(): Promise<boolean> {
  const base = pushUrl()
  if (!base) return Promise.resolve(false)
  availability ??= fetch(base + '/health').then((r) => (r.ok ? r.json() : null)).then((j) => !!j?.ics).catch(() => false)
  return availability
}

/** base64url di un testo UTF-8. */
export function base64Url(text: string): string {
  let bin = ''
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Indirizzo del Worker che restituisce l'evento, o null se troppo lungo (note molto lunghe). */
export function icsUrl(base: string, ics: string, fileName: string): string | null {
  const d = base64Url(ics)
  if (d.length > 8192) return null
  return `${base}/ics?n=${encodeURIComponent(fileName.replace(/\.ics$/, ''))}&d=${d}`
}

/** Apre l'evento: via Worker se disponibile (risposta già nota), altrimenti scaricando il file. */
export function openIcs(ics: string, fileName: string, viaWorker: boolean): void {
  const url = viaWorker ? icsUrl(pushUrl(), ics, fileName) : null
  if (url) { window.location.href = url; return }
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60_000)
}

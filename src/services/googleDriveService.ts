/**
 * Servizio Google Drive (API v3) + Google Identity Services (OAuth 2.0 client-side).
 * Scope: drive.file -> l'app vede solo i file che ha creato o che l'utente ha aperto con il Picker.
 */
import type { AppDatabase } from '../types'
import { parseDb } from '../lib/merge'
import { t } from '../i18n'
import { bridgePost } from './bridge'
import { SessionExpired, brokerAvailable, hasSession, logoutBroker, refreshAccessToken, startBrokerLogin, wantsCalendar } from './broker'

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window { google?: any; gapi?: any }
}

export const SCOPE = 'https://www.googleapis.com/auth/drive.file'
/** Eventi del calendario: solo se su questo dispositivo è attiva la sincronizzazione dei task personali. */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events'
const scopes = () => (wantsCalendar() ? `${SCOPE} ${CALENDAR_SCOPE}` : SCOPE)
export const DB_FILE_NAME = 'cleanduo-db.json'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'

export interface GoogleConfig {
  clientId: string
  /** Facoltativi: servono solo per il Google Picker (selezione file condiviso) */
  apiKey: string
  appId: string
}

export interface DriveMeta { id: string; name: string; version: string; modifiedTime: string }
export interface DrivePermission { id: string; emailAddress?: string; displayName?: string; role: string }
export interface GoogleUser { email: string; name: string }

export class AuthError extends Error { constructor(m = t('Sessione Google scaduta. Riconnettiti.')) { super(m); this.name = 'AuthError' } }
export class NotFoundError extends Error { constructor(m = t('File non trovato o non accessibile.')) { super(m); this.name = 'NotFoundError' } }
export class ConflictError extends Error { constructor() { super('Version conflict'); this.name = 'ConflictError' } }
export class NetworkError extends Error { constructor() { super(t('Nessuna connessione')); this.name = 'NetworkError' } }

/* ---------- caricamento script ---------- */
const scripts = new Map<string, Promise<void>>()
function loadScript(src: string): Promise<void> {
  let p = scripts.get(src)
  if (!p) {
    p = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = src; s.async = true
      s.onload = () => resolve()
      s.onerror = () => { scripts.delete(src); reject(new NetworkError()) }
      document.head.appendChild(s)
    })
    scripts.set(src, p)
  }
  return p
}

/* ---------- autenticazione ---------- */
// Con il server di accesso (Worker) la sessione è persistente: i token si rinnovano da soli.
// Senza server si usa Google Identity Services (token di 1 ora, con popup).
const TOKEN_KEY = 'cleanduo:token'
interface Tok { value: string; exp: number }
let tok: Tok | null = null
try { const raw = sessionStorage.getItem(TOKEN_KEY); if (raw) tok = JSON.parse(raw) as Tok } catch { /* storage non disponibile */ }
let tokenClient: any = null
let tokenClientId = ''
let tokenClientScope = ''
let pending: { resolve: (t: string) => void; reject: (e: Error) => void } | null = null

export function setToken(value: string, expiresInSec: number): void {
  tok = { value, exp: Date.now() + expiresInSec * 1000 }
  try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify(tok)) } catch { /* noop */ }
}
function clearToken(): void { tok = null; try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* noop */ } }

export function hasValidToken(): boolean { return !!tok && Date.now() < tok.exp - 30_000 }
export const currentToken = (): string | null => (hasValidToken() ? tok!.value : null)
/** Millisecondi di validità residua del token (0 se assente o scaduto). */
export const tokenRemainingMs = (): number => (tok ? Math.max(0, tok.exp - Date.now()) : 0)

async function getTokenClient(clientId: string) {
  await loadScript('https://accounts.google.com/gsi/client')
  if (!tokenClient || tokenClientId !== clientId || tokenClientScope !== scopes()) {
    tokenClientId = clientId
    tokenClientScope = scopes()
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: tokenClientScope,
      callback: (resp: any) => {
        if (resp.error) { pending?.reject(new AuthError(resp.error_description || resp.error)); pending = null; return }
        setToken(resp.access_token, Number(resp.expires_in) || 3600)
        pending?.resolve(resp.access_token); pending = null
      },
      error_callback: (err: any) => {
        pending?.reject(new AuthError(err?.type === 'popup_closed' ? t('Accesso annullato.') : err?.message || t('Accesso non riuscito.')))
        pending = null
      },
    })
  }
  return tokenClient
}

let renewing: Promise<boolean> | null = null
/** Rinnova il token con la sessione persistente (nessun popup). true se ora c'è un token valido. */
export function renewWithSession(): Promise<boolean> {
  if (!hasSession()) return Promise.resolve(false)
  renewing ??= (async () => {
    try {
      const r = await refreshAccessToken()
      if (!r) return false
      setToken(r.token, r.expiresIn)
      return true
    } catch (e) {
      if (e instanceof SessionExpired) throw new AuthError()
      return hasValidToken() // server irraggiungibile: se il token vale ancora si prosegue
    } finally { renewing = null }
  })()
  return renewing
}

/**
 * interactive=true: apre l'accesso di Google (con il server: pagina intera che torna qui; senza: popup).
 * interactive=false: solo rinnovo silenzioso (sessione persistente, o GIS senza consenso).
 */
export async function signIn(clientId: string, interactive: boolean): Promise<string> {
  if (hasValidToken()) return tok!.value
  if (await renewWithSession() && hasValidToken()) return tok!.value
  if (interactive && (await brokerAvailable())) {
    startBrokerLogin(typeof localStorage !== 'undefined' ? localStorage.getItem('cleanduo:email') : null)
    return new Promise<string>(() => { /* la pagina sta per cambiare */ })
  }
  if (!clientId) throw new AuthError(t('Inserisci prima il Google Client ID nelle impostazioni.'))
  const client = await getTokenClient(clientId)
  return new Promise<string>((resolve, reject) => {
    pending = { resolve, reject }
    client.requestAccessToken({ prompt: interactive ? 'select_account' : '' })
  })
}

/**
 * Chiede a Google anche il permesso del calendario (dopo aver attivato la sincronizzazione su questo dispositivo).
 * Con l'accesso persistente si rifà l'accesso (la pagina cambia e torna qui); senza, si apre il popup di Google.
 */
export async function requestCalendarAccess(clientId: string): Promise<void> {
  if (hasSession() && (await brokerAvailable())) {
    startBrokerLogin(typeof localStorage !== 'undefined' ? localStorage.getItem('cleanduo:email') : null)
    return new Promise<void>(() => { /* la pagina sta per cambiare */ })
  }
  if (!clientId) throw new AuthError(t('Inserisci prima il Google Client ID nelle impostazioni.'))
  const client = await getTokenClient(clientId)
  await new Promise<string>((resolve, reject) => {
    pending = { resolve, reject }
    client.requestAccessToken({ prompt: 'consent' })
  })
}

/** Chiamata a un'API Google qualsiasi con il token dell'app (rinnovato se serve). Restituisce la risposta così com'è. */
export async function googleFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await ensureToken()
  try {
    return await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } })
  } catch { throw new NetworkError() }
}

export function signOut() {
  void logoutBroker()
  if (tok && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(tok.value, () => {})
  clearToken()
}

/* ---------- case aperte dal ponte del Worker (senza accesso diretto al file) ---------- */
const BRIDGED_KEY = 'cleanduo:bridged'
const bridgedIds = (): string[] => { try { return JSON.parse(localStorage.getItem(BRIDGED_KEY) ?? '[]') as string[] } catch { return [] } }
export const isBridged = (fileId: string): boolean => bridgedIds().includes(fileId)
export function setBridged(fileId: string, on: boolean): void {
  try {
    const rest = bridgedIds().filter((x) => x !== fileId)
    localStorage.setItem(BRIDGED_KEY, JSON.stringify(on ? [...rest, fileId] : rest))
  } catch { /* noop */ }
}

/** Token valido (rinnovato con la sessione persistente se serve). */
async function ensureToken(): Promise<string> {
  if (!hasValidToken()) {
    const ok = await renewWithSession() // AuthError se la sessione persistente non vale più
    if (!ok || !hasValidToken()) throw hasSession() ? new NetworkError() : new AuthError()
  }
  return tok!.value
}

/** Chiamata al ponte con gli stessi errori di Drive: 409 = conflitto, 401 = sessione scaduta, 403/404/410 = niente accesso. */
async function bridgeCall(path: string, body: unknown): Promise<any> {
  const token = await ensureToken()
  let r
  try { r = await bridgePost(path, token, body) } catch { throw new NetworkError() }
  if (r.status === 401) { clearToken(); throw new AuthError() }
  if (r.status === 409) throw new ConflictError()
  if (r.status === 403 || r.status === 404 || r.status === 410) throw new NotFoundError(r.json?.error || undefined)
  if (r.status !== 200) throw new Error(r.json?.error || t('Errore del server ({status})', { status: r.status }))
  return r.json
}

/* ---------- fetch con gestione errori ---------- */
async function api(path: string, init: RequestInit = {}, base = API): Promise<Response> {
  if (!hasValidToken()) {
    const ok = await renewWithSession() // AuthError se la sessione persistente non vale più
    if (!ok || !hasValidToken()) throw hasSession() ? new NetworkError() : new AuthError() // sessione valida ma server irraggiungibile: offline
  }
  let res: Response
  try {
    res = await fetch(base + path, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${tok!.value}` } })
  } catch {
    throw new NetworkError()
  }
  if (res.status === 401) { clearToken(); throw new AuthError() }
  if (res.status === 404) throw new NotFoundError()
  if (res.status === 403) {
    const body = await res.json().catch(() => null)
    const reason = body?.error?.errors?.[0]?.reason
    if (reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded') throw new NetworkError()
    throw new NotFoundError(t('Accesso negato: apri il file con «Unisciti a una casa» (Picker) per autorizzare l’app.'))
  }
  if (!res.ok) throw new Error(t('Errore Google Drive ({status})', { status: res.status }))
  return res
}

const META_FIELDS = 'id,name,version,modifiedTime'

export async function getUser(): Promise<GoogleUser> {
  const res = await api('/about?fields=user(emailAddress,displayName)')
  const j = await res.json()
  return { email: j.user?.emailAddress ?? '', name: j.user?.displayName ?? '' }
}

/* ---------- file DB ---------- */
export async function findDbFiles(): Promise<DriveMeta[]> {
  const q = encodeURIComponent(`name='${DB_FILE_NAME}' and trashed=false`)
  const res = await api(`/files?q=${q}&orderBy=modifiedTime desc&pageSize=10&fields=files(${META_FIELDS})`)
  return (await res.json()).files ?? []
}

export async function getMeta(fileId: string): Promise<DriveMeta> {
  const res = await api(`/files/${encodeURIComponent(fileId)}?fields=${META_FIELDS}`)
  return res.json()
}

export async function readDb(fileId: string): Promise<{ meta: DriveMeta; db: AppDatabase }> {
  if (isBridged(fileId)) {
    const j = await bridgeCall('/db/read', { fileId })
    return { meta: j.meta as DriveMeta, db: parseDb(j.db) }
  }
  // Prima i metadati: se qualcuno scrive nel frattempo, la versione "vecchia" farà scattare il conflitto in scrittura.
  const meta = await getMeta(fileId)
  const res = await api(`/files/${encodeURIComponent(fileId)}?alt=media`)
  const db = parseDb(await res.json())
  return { meta, db }
}

function multipartBody(metadata: object, content: string, boundary: string): string {
  return [
    `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata),
    `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', content, `--${boundary}--`,
  ].join('\r\n')
}

/** Cartella dove vanno i DB: «_duoDB/moneyduo» (stessa struttura di Money Duo). */
export const DB_FOLDER_PATH = ['_duoDB', 'moneyduo']
const FOLDER_MIME = 'application/vnd.google-apps.folder'

/** Trova (o crea) una cartella con quel nome dentro `parentId` (la radice se omesso). */
async function ensureFolder(name: string, parentId?: string): Promise<string> {
  const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and mimeType='${FOLDER_MIME}' and trashed=false and '${parentId ?? 'root'}' in parents`)
  const found = await api(`/files?q=${q}&orderBy=createdTime&pageSize=1&fields=files(id)`)
  const id = ((await found.json()).files ?? [])[0]?.id as string | undefined
  if (id) return id
  const res = await api('/files?fields=id', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }),
  })
  return (await res.json()).id as string
}

async function ensureDbFolder(): Promise<string> {
  let parent: string | undefined
  for (const name of DB_FOLDER_PATH) parent = await ensureFolder(name, parent)
  return parent!
}

export async function createDb(db: AppDatabase): Promise<DriveMeta> {
  const boundary = 'cleanduo' + Math.random().toString(36).slice(2)
  const folder = await ensureDbFolder()
  const body = multipartBody({ name: DB_FILE_NAME, mimeType: 'application/json', parents: [folder] }, JSON.stringify(db), boundary)
  const res = await api(`/files?uploadType=multipart&fields=${META_FIELDS}`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
  }, UPLOAD)
  return res.json()
}

/**
 * Scrive il DB solo se la versione remota coincide con quella letta (controllo ottimistico).
 * Altrimenti lancia ConflictError e il chiamante rilegge, fa il merge e riprova.
 */
export async function writeDb(fileId: string, db: AppDatabase, expectedVersion: string): Promise<DriveMeta> {
  if (isBridged(fileId)) return (await bridgeCall('/db/write', { fileId, db, expectedVersion })).meta as DriveMeta
  const current = await getMeta(fileId)
  if (current.version !== expectedVersion) throw new ConflictError()
  const res = await api(`/files/${encodeURIComponent(fileId)}?uploadType=media&fields=${META_FIELDS}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(db),
  }, UPLOAD)
  return res.json()
}

/* ---------- condivisione ---------- */
export async function shareFile(fileId: string, email: string, message?: string): Promise<void> {
  const msg = message ? `&emailMessage=${encodeURIComponent(message)}` : ''
  await api(`/files/${encodeURIComponent(fileId)}/permissions?sendNotificationEmail=true${msg}&fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email }),
  })
}

/** Toglie l'accesso al file a un account (non fa nulla se non ne aveva; il proprietario non si può togliere). */
export async function removeShare(fileId: string, email: string): Promise<boolean> {
  const perms = await listPermissions(fileId)
  const hit = perms.filter((p) => p.emailAddress?.toLowerCase() === email.toLowerCase() && p.role !== 'owner')
  for (const p of hit) await api(`/files/${encodeURIComponent(fileId)}/permissions/${encodeURIComponent(p.id)}`, { method: 'DELETE' })
  return hit.length > 0
}

export async function listPermissions(fileId: string): Promise<DrivePermission[]> {
  const res = await api(`/files/${encodeURIComponent(fileId)}/permissions?fields=permissions(id,emailAddress,displayName,role)`)
  return (await res.json()).permissions ?? []
}

/* ---------- Google Picker ---------- */
export function pickerAvailable(cfg: GoogleConfig): boolean {
  return !!cfg.apiKey && !!cfg.appId
}

/** Apre il Picker e restituisce l'ID del file scelto (concede all'app l'accesso drive.file a quel file). */
export async function pickDbFile(cfg: GoogleConfig, onlyFileId?: string): Promise<string | null> {
  if (!hasValidToken()) throw new AuthError()
  const accessToken = tok!.value
  await loadScript('https://apis.google.com/js/api.js')
  await new Promise<void>((resolve) => window.gapi.load('picker', () => resolve()))
  const g = window.google.picker
  // con un invito il selettore mostra solo il file dell'invito: un tocco e l'app ottiene l'accesso
  const views = onlyFileId
    ? [new g.DocsView(g.ViewId.DOCS).setFileIds(onlyFileId).setIncludeFolders(false)]
    : [
        new g.DocsView(g.ViewId.DOCS).setMimeTypes('application/json').setOwnedByMe(false).setIncludeFolders(false),
        new g.DocsView(g.ViewId.DOCS).setMimeTypes('application/json').setIncludeFolders(false),
      ]
  return new Promise<string | null>((resolve) => {
    let builder = new g.PickerBuilder()
    for (const v of views) builder = builder.addView(v)
    const picker = builder
      .setLocale(document.documentElement.lang === 'en' ? 'en' : 'it')
      .setOAuthToken(accessToken)
      .setDeveloperKey(cfg.apiKey)
      .setAppId(cfg.appId)
      .setTitle(t('Scegli {name}', { name: DB_FILE_NAME }))
      .setCallback((data: any) => {
        if (data.action === g.Action.PICKED) resolve(data.docs?.[0]?.id ?? null)
        else if (data.action === g.Action.CANCEL) resolve(null)
      })
      .build()
    picker.setVisible(true)
  })
}

/** Estrae un ID file da un link Drive oppure dall'ID stesso. */
export function parseFileId(input: string): string {
  const s = input.trim()
  const m = s.match(/\/d\/([a-zA-Z0-9_-]{10,})/) || s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/)
  return m ? m[1] : s
}

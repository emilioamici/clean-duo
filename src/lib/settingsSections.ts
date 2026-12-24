/** Sezioni aperte in Impostazioni, ricordate su questo dispositivo. */
export type SectionId = 'look' | 'house' | 'drive' | 'notif' | 'auto' | 'data' | 'about'
type Open = Partial<Record<SectionId, boolean>>
const OPEN_KEY = 'cleanduo:settingsOpen'
let target: SectionId | null = null

export const loadOpen = (): Open => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') } catch { return {} } }
export const saveOpen = (o: Open): void => { try { localStorage.setItem(OPEN_KEY, JSON.stringify(o)) } catch { /* noop */ } }

/** La prossima volta che si aprono le Impostazioni, `id` è già aperta e in vista. */
export const openSettingsAt = (id: SectionId): void => { target = id; saveOpen({ ...loadOpen(), [id]: true }) }
export const takeTarget = (): SectionId | null => { const id = target; target = null; return id }

import { createContext, useCallback, useEffect, useContext, useRef, useState, type ReactNode } from 'react'
import type { TabId } from '../types'
import { t } from '../i18n'
import { timeOfDay } from '../lib/timers'
import { taskRooms } from '../lib/rooms'
import { preselectedRooms } from '../lib/clean'
import { useApp } from './AppContext'

export type TaskSheetState = { id?: string; roomId?: string } | null
export type CelebrationState = { key: number; stars: number; x: number; y: number } | null
/** Richiesta «Quali stanze hai fatto?» per un'azione con più stanze. */
export type RoomPickerState = { taskId: string; origin?: { x: number; y: number }; selected: string[] } | null

interface UiCtx {
  tab: TabId
  setTab: (t: TabId) => void
  roomId: string | null
  openRoom: (id: string | null) => void
  taskSheet: TaskSheetState
  openTaskSheet: (s: TaskSheetState) => void
  roomSheet: { id?: string } | null
  openRoomSheet: (s: { id?: string } | null) => void
  memberSheet: { id?: string } | null
  openMemberSheet: (s: { id?: string } | null) => void
  automationSheet: { id?: string; kind?: 'cycle' | 'shortcut' | 'alexa' | 'reminders' } | null
  openAutomationSheet: (s: { id?: string; kind?: 'cycle' | 'shortcut' | 'alexa' | 'reminders' } | null) => void
  switcherOpen: boolean
  /** foglio «Nuovo task personale» (dal «+») */
  personalSheet: boolean
  openPersonalSheet: (o: boolean) => void
  openSwitcher: (o: boolean) => void
  celebration: CelebrationState
  /**
   * Completa una task come membro corrente, con feedback aptico + animazione. Se l'azione ha più stanze prima chiede
   * quali stanze riguarda (già scelta quella da cui si è premuto); con `ask = false` vale subito per `roomId`.
   */
  complete: (taskId: string, origin?: { x: number; y: number }, roomId?: string, ask?: boolean) => void
  roomPicker: RoomPickerState
  /** Conferma (con le stanze scelte) o annulla (`null`) la richiesta delle stanze. */
  confirmRooms: (rooms: string[] | null) => void
  /** «Completa ora» su un'azione in corso. */
  finish: (taskId: string, origin?: { x: number; y: number }) => void
  resumePending: (memberId: string) => void
}

const Ctx = createContext<UiCtx | null>(null)
export function useUi(): UiCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useUi fuori da UiProvider')
  return c
}

export function UiProvider({ children }: { children: ReactNode }) {
  const app = useApp()
  const [tab, setTabState] = useState<TabId>('today')
  const [roomId, setRoomId] = useState<string | null>(null)
  const [taskSheet, openTaskSheet] = useState<TaskSheetState>(null)
  const [roomSheet, openRoomSheet] = useState<{ id?: string; kind?: 'cycle' | 'shortcut' | 'alexa' | 'reminders' } | null>(null)
  const [memberSheet, openMemberSheet] = useState<{ id?: string } | null>(null)
  const [automationSheet, openAutomationSheet] = useState<{ id?: string } | null>(null)
  const [switcherOpen, openSwitcher] = useState(false)
  const [personalSheet, openPersonalSheet] = useState(false)
  const [celebration, setCelebration] = useState<CelebrationState>(null)
  const [roomPicker, setRoomPicker] = useState<RoomPickerState>(null)
  const pending = useRef<{ taskId: string; origin?: { x: number; y: number }; roomIds?: string[] } | null>(null)

  // Toccare «Stanze» (anche se già aperta) riporta all'elenco; il tasto indietro del telefono/browser chiude la stanza.
  const setTab = (t: TabId) => { setTabState(t); setRoomId(null) }
  const openRoom = (id: string | null) => {
    if (id) { setTabState('rooms'); if (!roomId) window.history.pushState({ room: true }, '') }
    else if (roomId && window.history.state?.room) { window.history.back(); return }
    setRoomId(id)
  }
  useEffect(() => {
    const onPop = () => setRoomId(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const doComplete = useCallback((taskId: string, memberId: string, origin?: { x: number; y: number }, roomIds?: string[]) => {
    const task = app.db.tasks.find((x) => x.id === taskId)
    if (task?.durationMin) {
      // azione con durata: il tap la avvia; si completa da sola alla fine
      if (task.runningUntil || task.autoRunSince) return
      const until = app.startTimer(taskId, memberId, roomIds)
      if (until) {
        try { navigator.vibrate?.(30) } catch { /* non supportato (iOS) */ }
        app.notify(t('«{task}» in corso: finisce alle {time}', { task: task.name, time: timeOfDay(until) }))
      }
      return
    }
    const stars = app.completeTask(taskId, memberId, roomIds)
    if (!stars) return
    try { navigator.vibrate?.([18, 40, 24]) } catch { /* non supportato (iOS) */ }
    setCelebration({ key: Date.now(), stars, x: origin?.x ?? window.innerWidth / 2, y: origin?.y ?? window.innerHeight / 2 })
  }, [app])

  /** Completa per quelle stanze (tutte se `undefined`): chiede prima chi sei, se non si sa. */
  const completeFor = useCallback((taskId: string, origin?: { x: number; y: number }, roomIds?: string[]) => {
    const members = app.db.members
    const who = app.me ?? (members.length === 1 ? members[0] : null)
    if (!who) {
      pending.current = { taskId, origin, roomIds }
      openSwitcher(true)
      return
    }
    doComplete(taskId, who.id, origin, roomIds)
  }, [app.db.members, app.me, doComplete])

  const complete = useCallback((taskId: string, origin?: { x: number; y: number }, roomId?: string, ask = true) => {
    const task = app.db.tasks.find((x) => x.id === taskId)
    // azione con più stanze: prima si sceglie quali stanze riguarda (le stelle restano quelle dell'azione)
    if (ask && task && taskRooms(task).length > 1 && !task.runningUntil && !task.autoRunSince) {
      setRoomPicker({ taskId, origin, selected: preselectedRooms(task, roomId) })
      return
    }
    completeFor(taskId, origin, roomId ? [roomId] : undefined)
  }, [app.db.tasks, completeFor])

  const confirmRooms = useCallback((rooms: string[] | null) => {
    const p = roomPicker
    setRoomPicker(null)
    if (!p || !rooms || rooms.length === 0) return
    completeFor(p.taskId, p.origin, rooms)
  }, [roomPicker, completeFor])

  const finish = useCallback((taskId: string, origin?: { x: number; y: number }) => {
    const stars = app.finishTimer(taskId)
    if (!stars) return
    try { navigator.vibrate?.([18, 40, 24]) } catch { /* non supportato (iOS) */ }
    setCelebration({ key: Date.now(), stars, x: origin?.x ?? window.innerWidth / 2, y: origin?.y ?? window.innerHeight / 2 })
  }, [app])

  const resumePending = useCallback((memberId: string) => {
    const p = pending.current
    pending.current = null
    if (p) doComplete(p.taskId, memberId, p.origin, p.roomIds)
  }, [doComplete])

  return (
    <Ctx.Provider value={{ tab, setTab, roomId, openRoom, taskSheet, openTaskSheet, roomSheet, openRoomSheet, memberSheet, openMemberSheet, automationSheet, openAutomationSheet, switcherOpen, openSwitcher, personalSheet, openPersonalSheet, celebration, complete, roomPicker, confirmRooms, finish, resumePending }}>
      {children}
    </Ctx.Provider>
  )
}

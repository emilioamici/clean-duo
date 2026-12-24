import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { BottomNav, Celebration, NavDrawer, NavRail, NotificationCenter, Snackbars } from './components/Chrome'
import { ConfirmHost } from './components/Confirm'
import { ACCELERATE, DECELERATE } from './lib/motion'
import { useLang } from './i18n'
import { RankingView } from './components/RankingView'
import { RoomsView } from './components/RoomsView'
import { SettingsView } from './components/SettingsView'
import { MemberSheet, MemberSwitcher, RoomPicker, RoomSheet, TaskSheet } from './components/Sheets'
import { AutomationSheet } from './components/AutomationSheet'
import { PersonalAddSheet, PersonalView } from './components/PersonalView'
import { UpdatePrompt } from './components/UpdatePrompt'
import { WhatsNew } from './components/WhatsNew'
import { TodayView } from './components/TodayView'
import { Gate } from './components/Gate'
import { useApp } from './store/AppContext'
import { useUi } from './store/UiContext'

export default function App() {
  useLang()
  const { tab, roomId } = useUi()
  const { mode, status, demoSkipped, offlineSkipped } = useApp()
  // prima pagina: accesso con Google (o demo se scelta); sessione scaduta -> riaccesso
  const gate: 'login' | 'reconnect' | null = mode === 'demo' ? (demoSkipped ? null : 'login') : status === 'auth' && !offlineSkipped ? 'reconnect' : null
  const scroller = useRef<HTMLDivElement>(null)
  // telefono: scorrendo in giù la barra in basso e il «+» si nascondono, risalendo (o cambiando scheda) tornano
  const [navHidden, setNavHidden] = useState(false)
  const lastY = useRef(0)
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const y = Math.max(0, Math.min(el.scrollTop, el.scrollHeight - el.clientHeight)) // senza il rimbalzo di iOS
    if (Math.abs(y - lastY.current) <= 6 && y >= 80) return
    setNavHidden(y >= 80 && y > lastY.current)
    lastY.current = y
  }
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); lastY.current = 0; setNavHidden(false) }, [tab, roomId])

  return (
    <MotionConfig reducedMotion="user">
      {gate ? (
        <div ref={scroller} className="h-full overflow-y-auto overscroll-contain bg-surface pt-safe pb-safe">
          <div className="mx-auto min-h-full max-w-md px-4">
            <Gate key={gate} reconnect={gate === 'reconnect'} />
          </div>
          <Snackbars aboveNav={false} />
        </div>
      ) : (
        <div className="flex h-full w-full items-stretch">
          {/* una sola forma di navigazione per volta: barra in basso (telefono), rail (tablet), drawer (desktop) */}
          <NavRail />
          <NavDrawer />

          <main data-nav-hidden={navHidden || undefined} className="relative h-full min-w-0 flex-1 overflow-hidden bg-surface">
            <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain px-4 pb-40 md:px-6 md:pb-8">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: DECELERATE } }}
                  exit={{ opacity: 0, transition: { duration: 0.1, ease: ACCELERATE } }}
                  className="mx-auto max-w-5xl"
                >
                  {tab === 'today' && <TodayView />}
                  {tab === 'rooms' && <RoomsView />}
                  {tab === 'personal' && <PersonalView />}
                  {tab === 'ranking' && <RankingView />}
                  {tab === 'settings' && <SettingsView />}
                </motion.div>
              </AnimatePresence>
            </div>

            <div id="shell-overlay" className="pointer-events-none absolute inset-0 z-30" />
            <BottomNav />
            <TaskSheet />
            <RoomSheet />
            <MemberSheet />
            <AutomationSheet />
            <PersonalAddSheet />
            <WhatsNew />
            <RoomPicker />
            <MemberSwitcher />
            <NotificationCenter />
            <Snackbars />
          </main>
        </div>
      )}
      <ConfirmHost />
      <Celebration />
      <UpdatePrompt />
    </MotionConfig>
  )
}

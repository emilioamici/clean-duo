import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { Check, ChevronDown, Loader2, Star, X } from 'lucide-react'
import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Member } from '../types'
import { cleanColor } from '../lib/clean'
import { t } from '../i18n'

/** Logo di Alexa (public/alexa.png, sfondo trasparente). */
export function AlexaIcon({ size = 18 }: { size?: number }) {
  return <img src={import.meta.env.BASE_URL + 'alexa.png'} width={size} height={size} alt="" aria-hidden draggable={false} decoding="async" className="pointer-events-none select-none" />
}

export function Avatar({ member, size = 32 }: { member?: Member | null; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-surface shadow-sm"
      style={{ width: size, height: size, background: member?.color ?? '#cbd5e1', fontSize: size * 0.55 }}
    >
      {member?.avatar ?? '👤'}
    </span>
  )
}

export function Stars({ value, size = 14, onChange }: { value: number; size?: number; onChange?: (n: 1 | 2 | 3 | 4 | 5) => void }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= value
        const star = <Star size={size} className={on ? 'fill-brand text-brand' : 'text-line'} strokeWidth={2} />
        return onChange
          ? <button key={n} type="button" onClick={() => onChange(n as 1 | 2 | 3 | 4 | 5)} className="p-1 transition active:scale-75" aria-label={t('{n} stelle', { n })}>{star}</button>
          : <span key={n}>{star}</span>
      })}
    </span>
  )
}

export function CleanBar({ pct, height = 8 }: { pct: number; height?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-line" style={{ height }}>
      <motion.div
        className="h-full rounded-full"
        initial={false}
        animate={{ width: `${pct}%`, backgroundColor: cleanColor(pct) }}
        transition={{ type: 'spring', stiffness: 120, damping: 20 }}
      />
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="relative flex rounded-full border border-line bg-line/40 p-1">
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} className="relative flex-1 rounded-full whitespace-nowrap px-3 py-1.5 text-sm font-semibold transition active:scale-95">
          {value === o.id && (
            <motion.span layoutId={`seg-${options.map((x) => x.id).join('-')}`} className="absolute inset-0 rounded-full border border-line bg-surface" transition={{ type: 'spring', stiffness: 420, damping: 24 }} />
          )}
          <span className={`relative ${value === o.id ? 'text-brand' : 'text-muted'}`}>{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function PageHeader({ title, subtitle, right, left }: { title: string; subtitle?: string; right?: ReactNode; left?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 pb-4 pt-2">
      <div className="flex min-w-0 items-center gap-2">
        {left}
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-extrabold tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{right}</div>
    </header>
  )
}

/**
 * Area davvero visibile quando la tastiera è aperta. Su iPhone la tastiera non ridimensiona la pagina: un pannello fissato in basso
 * ci finisce dietro (e con lui il campo che si sta scrivendo). Qui si ricava lo spazio sopra la tastiera dal `visualViewport`;
 * `null` = tastiera chiusa o non rilevabile (si resta a tutto schermo).
 */
function useKeyboardArea(active: boolean): CSSProperties | null {
  const [area, setArea] = useState<CSSProperties | null>(null)
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (!active || !vv) return
    const update = () => setArea(window.innerHeight - vv.height > 80 ? { top: vv.offsetTop, height: vv.height, bottom: 'auto' } : null)
    update()
    vv.addEventListener('resize', update); vv.addEventListener('scroll', update)
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); setArea(null) }
  }, [active])
  return area
}

/** Dove `SheetSave` mette il pulsante di conferma: lo slot in alto a destra del foglio. */
const SheetSlot = createContext<HTMLElement | null>(null)

/** Conferma del foglio (✓ in alto a destra, come nei moduli iOS): la X a sinistra annulla, il ✓ a destra salva. */
export function SheetSave({ label, onClick, disabled, busy }: { label: string; onClick: () => void; disabled?: boolean; busy?: boolean }) {
  const slot = useContext(SheetSlot)
  if (!slot) return null
  return createPortal(
    <button type="button" className="glass-btn btn-primary !h-10 !w-10 !p-0" aria-label={label} title={label} disabled={disabled || busy} onClick={onClick}>
      {busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={20} strokeWidth={3} />}
    </button>,
    slot,
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const controls = useDragControls()
  const keyboard = useKeyboardArea(open)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-4" style={keyboard ?? undefined}>
          <motion.div className="absolute inset-0 bg-ink/30 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="glass-strong relative z-10 flex max-h-[92%] w-full max-w-md md:max-w-xl flex-col rounded-t-3xl rounded-b-none md:rounded-3xl shadow-2xl"
            style={{ transformOrigin: '50% 100%' }} initial={{ y: 60, scale: 0.94, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: '100%', scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            drag="y" dragControls={controls} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }}
          >
            <div className="flex cursor-grab touch-none justify-center pb-1 pt-3 md:hidden" onPointerDown={(e) => controls.start(e)}><div className="h-1.5 w-10 rounded-full bg-muted/50" /></div>
            {/* intestazione come nei fogli iOS: X (annulla) a sinistra, titolo al centro, ✓ (salva) a destra */}
            <div className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 px-4 pb-2 pt-1 md:pt-4">
              <button onClick={onClose} className="glass-btn !h-10 !w-10 !p-0" aria-label={t('Chiudi')}><X size={20} /></button>
              <h2 className="truncate text-center text-base font-bold">{title}</h2>
              <div ref={setSlot} className="flex h-10 w-10 items-center justify-center" />
            </div>
            <SheetSlot.Provider value={slot}><div className="overflow-y-auto px-5 pb-8 pt-1 pb-safe"
              // il campo che si sta scrivendo resta in vista quando la tastiera si apre (si aspetta la fine della sua animazione)
              onFocusCapture={(e) => { const el = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) window.setTimeout(() => el.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 320) }}>{children}</div></SheetSlot.Provider>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 py-1 text-left">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-brand' : 'bg-line'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

/** Scheda a scomparsa: da chiusa mostra titolo e riepilogo, aperta anche il dettaglio. */
export function Accordion({ title, summary, icon, open, onToggle, children }: {
  title: string; summary?: ReactNode; icon: ReactNode; open: boolean; onToggle: () => void; children: ReactNode
}) {
  return (
    <section className="card overflow-hidden" data-open={open || undefined}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left active:bg-line/30">
        <span className="text-brand">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{title}</span>
          {summary && !open && <span className="block truncate text-xs text-muted">{summary}</span>}
        </span>
        <ChevronDown size={20} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-line/60 p-4">{children}</div>}
    </section>
  )
}

import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { Check, ChevronDown, ChevronLeft, Star, X } from 'lucide-react'
import { createContext, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import type { Member } from '../types'
import { cleanColor } from '../lib/clean'
import { initialOf, isLightColor } from '../lib/avatar'
import { ACCELERATE, DECELERATE, SPATIAL, SPATIAL_FAST } from '../lib/motion'
import { MascotImg, type Mascot } from './Mascots'
import { t } from '../i18n'

/** Logo di Alexa (public/alexa.png, sfondo trasparente). */
export function AlexaIcon({ size = 18 }: { size?: number }) {
  return <img src={import.meta.env.BASE_URL + 'alexa.png'} width={size} height={size} alt="" aria-hidden draggable={false} decoding="async" className="pointer-events-none select-none" />
}

/** Cerchio con l'iniziale del nome, come in Money Duo. È decorativo: il nome va scritto accanto (o in un testo `sr-only`). */
export function Avatar({ member, size = 32 }: { member?: Member | null; size?: number }) {
  return (
    <span
      aria-hidden data-avatar
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none ${!member ? 'text-on-surface-variant' : isLightColor(member.color) ? 'text-on-custom-light' : 'text-on-custom'}`}
      style={{ width: size, height: size, background: member?.color ?? 'var(--md-sys-color-surface-container-highest)', fontSize: size * 0.42 }}
    >
      {initialOf(member?.name)}
    </span>
  )
}

export function Stars({ value, size = 14, onChange }: { value: number; size?: number; onChange?: (n: 1 | 2 | 3 | 4 | 5) => void }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= value
        const star = <Star size={size} className={on ? 'fill-primary text-primary' : 'text-outline-variant'} strokeWidth={2} />
        return onChange
          ? <button key={n} type="button" onClick={() => onChange(n as 1 | 2 | 3 | 4 | 5)} className="flex h-12 w-12 items-center justify-center rounded-full" aria-label={t('{n} stelle', { n })}>{star}</button>
          : <span key={n}>{star}</span>
      })}
    </span>
  )
}

/** Indicatore di avanzamento lineare: parte attiva, piccolo stacco, traccia con il punto d'arrivo. */
export function CleanBar({ pct, height = 8 }: { pct: number; height?: number }) {
  return (
    <div className="flex w-full items-center gap-1" style={{ height }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      {pct > 0 && <motion.span className="h-full shrink-0 rounded-full transition-colors" style={{ background: cleanColor(pct), maxWidth: '100%' }} initial={false} animate={{ width: `${pct}%` }} transition={SPATIAL} />}
      {pct < 100 && (
        <span className="flex h-full min-w-0 flex-1 items-center justify-end rounded-full bg-surface-container-highest pr-0.5">
          <span className="h-1 w-1 shrink-0 rounded-full" style={{ background: cleanColor(pct) }} />
        </span>
      )}
    </div>
  )
}

/** Indicatore di caricamento circolare. */
export function Spinner({ size = 20 }: { size?: number }) {
  return (
    <svg className="md-spinner shrink-0" width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="16" pathLength={100} fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  )
}

/** Una sola scelta tra 2–5 voci: segmented button, con la spunta sulla scelta. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} data-inset-focus className="seg-btn">
          {value === o.id && <Check size={18} aria-hidden className="shrink-0" />}
          <span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Chip di filtro (si accende e si spegne): la spunta prende il posto dell'icona. */
export function Chip({ selected, icon, className = '', children, ...rest }: { selected?: boolean; icon?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={rest.role ? undefined : !!selected} {...rest} className={`chip ${icon || selected ? '!pl-2' : ''} ${selected ? 'chip-selected' : ''} ${className}`}>
      {selected ? <Check size={18} aria-hidden /> : icon}{children}
    </button>
  )
}

type FieldProps = { label?: string; helper?: ReactNode; error?: string; code?: boolean }
function FieldShell({ id, label, helper, error, float, className = '', children }: FieldProps & { id: string; float?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`w-full min-w-0 ${label ? 'pt-1.5' : ''} ${label ? '' : 'tf-nolabel'} ${error ? 'tf-error' : ''} ${className}`}>
      <div className="tf" data-float={float ? '' : undefined}>
        {children}
        {label && <label className="tf-label" htmlFor={id}>{label}</label>}
        <fieldset aria-hidden className="tf-outline">{label && <legend data-label={label} />}</fieldset>
      </div>
      {(error || helper) && <p className="tf-help" id={`${id}-help`}>{error || helper}</p>}
    </div>
  )
}

/** Campo di testo «outlined» con etichetta che sale e testo d'aiuto o d'errore sotto. `placeholder` si vede solo a campo attivo. */
export function TextField({ label, helper, error, code, className, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId(); const id = rest.id ?? auto
  const float = ['date', 'time', 'datetime-local'].includes(rest.type ?? '')
  return (
    <FieldShell id={id} label={label} helper={helper} error={error} float={float} className={className}>
      <input {...rest} id={id} placeholder={rest.placeholder || ' '} aria-invalid={error ? true : undefined} aria-describedby={error || helper ? `${id}-help` : undefined} className={`tf-input ${code ? 'tf-code' : ''}`} />
    </FieldShell>
  )
}

export function TextArea({ label, helper, error, code, className, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId(); const id = rest.id ?? auto
  return (
    <FieldShell id={id} label={label} helper={helper} error={error} className={className}>
      <textarea {...rest} id={id} placeholder={rest.placeholder || ' '} aria-describedby={error || helper ? `${id}-help` : undefined} className={`tf-input ${code ? 'tf-code' : ''}`} />
    </FieldShell>
  )
}

export function SelectField({ label, helper, error, code, className, children, ...rest }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId(); const id = rest.id ?? auto
  return (
    <FieldShell id={id} label={label} helper={helper} error={error} float className={className}>
      <select {...rest} id={id} aria-describedby={error || helper ? `${id}-help` : undefined} className={`tf-input truncate !pr-11 ${code ? 'tf-code' : ''}`}>{children}</select>
      <ChevronDown size={20} aria-hidden className="pointer-events-none absolute right-3 top-[1.125rem] text-on-surface-variant" />
    </FieldShell>
  )
}

/**
 * Top app bar come in Money Duo e Meal Duo: i due gattini a sinistra, le azioni a destra;
 * sotto, nel contenuto, il titolo grande della schermata e l'eventuale sottotitolo.
 */
export function PageHeader({ title, subtitle, right, left, onBack }: { title: string; subtitle?: string; right?: ReactNode; left?: ReactNode; onBack?: () => void }) {
  const mark = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    if (!mark.current || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting))
    io.observe(mark.current)
    return () => io.disconnect()
  }, [])
  return (
    <>
      <div ref={mark} aria-hidden className="h-px" />
      <header data-scrolled={scrolled || undefined} className={`sticky top-0 z-20 -mx-4 -mt-px px-4 pt-safe transition-colors md:-mx-6 md:px-6 ${scrolled ? 'bg-surface-container' : 'bg-surface'}`}>
        <div className="flex min-h-16 items-center justify-between gap-2 py-2">
          <div className="flex min-w-0 items-center gap-1">
            {onBack && <button type="button" className="icon-btn -ml-2 md:!hidden" onClick={onBack} aria-label={t('Indietro')}><ChevronLeft size={24} /></button>}
            {left}
            <MascotImg kind="pair" className="h-11 w-auto shrink-0" />
          </div>
          <div className="-mr-2 flex shrink-0 items-center gap-0.5">{right}</div>
        </div>
      </header>
      <div className="pb-3">
        <h1 className="truncate text-headline-medium font-semibold">{title}</h1>
        {subtitle && <p className="truncate text-body-medium text-on-surface-variant">{subtitle}</p>}
      </div>
    </>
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

/** Dove `SheetSave` mette «Salva»: in alto a destra nel foglio del modulo. */
const SheetSlot = createContext<HTMLElement | null>(null)

/** Conferma di un modulo (`<Sheet form>`): bottone pieno con la spunta nella barra in alto; `label` dice per esteso che cosa fa. */
export function SheetSave({ label, onClick, disabled, busy }: { label: string; onClick: () => void; disabled?: boolean; busy?: boolean }) {
  const slot = useContext(SheetSlot)
  return slot && createPortal(
    <button type="button" className="btn btn-filled mr-2" title={label} disabled={disabled || busy} onClick={onClick}>
      {busy ? <Spinner size={18} /> : <Check size={18} aria-hidden />}{t('Salva')}
    </button>, slot)
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'

/** Tiene il fuoco dentro il pannello finché è aperto, lo restituisce alla chiusura e chiude con Esc (solo il pannello più in alto). */
const layers: symbol[] = []
export function useModal(open: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const me = Symbol('modal')
    layers.push(me)
    const before = document.activeElement as HTMLElement | null
    const raf = requestAnimationFrame(() => { if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus({ preventScroll: true }) })
    const onKey = (e: KeyboardEvent) => {
      if (layers[layers.length - 1] !== me) return
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab' || !panel.current) return
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null)
      if (!items.length) { e.preventDefault(); return }
      const first = items[0], last = items[items.length - 1], at = document.activeElement
      if (e.shiftKey ? at === first || at === panel.current : at === last) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      layers.splice(layers.indexOf(me), 1)
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [open])
  return panel
}

/**
 * Pannello modale: bottom sheet da trascinare sul telefono, dialog centrato da 600px in su.
 * Nei moduli (`form`) la barra in alto ha «Annulla» (✕) a sinistra e «Salva» a destra.
 */
export function Sheet({ open, onClose, title, children, form = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; form?: boolean }) {
  const controls = useDragControls()
  const keyboard = useKeyboardArea(open)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const panel = useModal(open, onClose)
  const titleId = useId()

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" style={keyboard ?? undefined}>
          <motion.div className="absolute inset-0 bg-scrim/[.32]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div
            ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
            className="relative z-10 flex max-h-[92%] w-full flex-col overflow-hidden rounded-t-xl bg-surface-container-low outline-none [--tf-bg:var(--md-sys-color-surface-container-low)] md:max-h-full md:max-w-[560px] md:rounded-xl md:shadow-3"
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '100%', opacity: 0, transition: { duration: 0.2, ease: ACCELERATE } }}
            transition={SPATIAL}
            drag="y" dragControls={controls} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose() }}
          >
            <div className="shrink-0">
              <div className="flex cursor-grab touch-none justify-center pb-2 pt-4 md:hidden" onPointerDown={(e) => controls.start(e)}><div className="h-1 w-8 rounded-full bg-on-surface-variant/40" /></div>
              {form ? (
                <div className="flex min-h-14 items-center gap-1 px-2 pb-1 md:pt-3">
                  <button type="button" onClick={onClose} className="icon-btn" aria-label={t('Annulla')}><X size={24} /></button>
                  <h2 id={titleId} className="min-w-0 flex-1 truncate px-2 text-title-large">{title}</h2>
                  <div ref={setSlot} />
                </div>
              ) : (
                <div className="flex min-h-14 items-center gap-1 pb-1 pl-6 pr-2 md:pt-3">
                  <h2 id={titleId} className="min-w-0 flex-1 truncate text-title-large">{title}</h2>
                  <button type="button" onClick={onClose} className="icon-btn" aria-label={t('Chiudi')}><X size={24} /></button>
                </div>
              )}
            </div>
            <SheetSlot.Provider value={slot}><div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-safe md:px-6"
              // il campo che si sta scrivendo resta in vista quando la tastiera si apre (si aspetta la fine della sua animazione)
              onFocusCapture={(e) => { const el = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) window.setTimeout(() => el.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 320) }}><div className="pb-6">{children}</div></div></SheetSlot.Provider>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/** Switch con etichetta: si tocca tutta la riga, lo stato si vede sull'interruttore. */
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="no-state group flex min-h-12 w-full select-none items-center justify-between gap-4 rounded-sm py-2 text-left">
      <span>
        <span className="block text-body-large">{label}</span>
        {hint && <span className="block text-body-small text-on-surface-variant">{hint}</span>}
      </span>
      <span className={`relative h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors ${checked ? 'border-primary bg-primary' : 'border-outline bg-surface-container-highest'}`}>
        <motion.span className="absolute inset-y-0 my-auto flex h-6 w-6 items-center justify-center" initial={false} animate={{ x: checked ? 22 : 2 }} transition={SPATIAL_FAST}>
          <span className={`absolute -inset-2 rounded-full opacity-0 transition-opacity group-hover:opacity-[.08] group-focus-visible:opacity-10 group-active:opacity-10 ${checked ? 'bg-primary' : 'bg-on-surface'}`} />
          <span className={`relative flex items-center justify-center rounded-full transition-all group-active:h-7 group-active:w-7 ${checked ? 'h-6 w-6 bg-on-primary text-primary' : 'h-4 w-4 bg-outline'}`}>{checked && <Check size={16} strokeWidth={2.5} aria-hidden />}</span>
        </motion.span>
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
      <button type="button" onClick={onToggle} aria-expanded={open} data-inset-focus className="flex min-h-[4.5rem] w-full items-center gap-4 rounded-md px-4 py-3 text-left">
        <span className="text-primary">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-title-medium">{title}</span>
          {summary && !open && <span className="block truncate text-body-medium text-on-surface-variant">{summary}</span>}
        </span>
        <ChevronDown size={20} className={`shrink-0 text-on-surface-variant transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: DECELERATE }}>
            <div className="border-t border-outline-variant p-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/** Stato vuoto centrato con mascotte (come in Money Duo e Meal Duo). */
export function EmptyState({ mascot = 'pair', title, text, action, className = 'card' }: { mascot?: Mascot; title: string; text?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col items-center px-6 py-10 text-center ${className}`}>
      <MascotImg kind={mascot} className="mb-3 h-24 w-auto" />
      <p className="text-title-medium">{title}</p>
      {text && <p className="mt-1 max-w-xs text-body-medium text-on-surface-variant">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

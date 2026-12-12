import { animate, motion, useMotionValue } from 'framer-motion'
import { AlarmClock, CalendarPlus, Check, ChevronDown, Copy, Flag, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { DAY, startOfDay } from '../lib/due'
import { validTime } from '../lib/reminders'
import { groupPersonal, isPersonalLate, personalSummary, type PersonalSummary, personalAlarmAt, personalDueLabel, quickDue, type PersonalPriority, type QuickDue } from '../lib/personal'
import { t } from '../i18n'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import type { PersonalTask } from '../types'
import { Fab, MeChip, NotificationBell, SyncPill } from './Chrome'
import { CleanBar, PageHeader, Sheet } from './ui'
import { MascotPeek } from './Mascots'
import { useNow } from '../lib/useNow'
import { icsFileName, personalTaskIcs } from '../lib/calendar'
import { icsEndpointAvailable, openIcs } from '../services/calendar'

const PRIORITIES: PersonalPriority[] = [1, 2, 3, 4]
/** Colori come in Todoist: p1 rosso, p2 arancio, p3 azzurro, p4 nessuno. */
const PRIO_STYLE: Record<PersonalPriority, { ring: string; fill: string; text: string }> = {
  1: { ring: 'border-exp', fill: 'bg-exp/15', text: 'text-exp' },
  2: { ring: 'border-brand', fill: 'bg-brand/15', text: 'text-brand' },
  3: { ring: 'border-trf', fill: 'bg-trf/15', text: 'text-trf' },
  4: { ring: 'border-muted/60', fill: 'bg-transparent', text: 'text-muted' },
}
const prioLabel = (p: PersonalPriority) => t('Priorità {n}', { n: p })

const DUE_CHIPS: Array<{ id: QuickDue; label: () => string }> = [
  { id: 'today', label: () => t('Oggi') },
  { id: 'tomorrow', label: () => t('Domani') },
  { id: 'week', label: () => t('Prossima settimana') },
  { id: 'none', label: () => t('Senza data') },
]
const toInput = (ms: number | null | undefined): string => { if (ms == null) return ''; const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const fromInput = (v: string): number | null => { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d).getTime() }

/** Scelta di scadenza, ora (facoltativa: a quell'ora arriva una notifica) e priorità, comune a «aggiungi» e «modifica». */
function DuePriority({ due, onDue, time, onTime, prio, onPrio }: { due: number | null; onDue: (v: number | null) => void; time: string | null; onTime: (v: string | null) => void; prio: PersonalPriority; onPrio: (p: PersonalPriority) => void }) {
  const { prefs } = useApp()
  const now = Date.now()
  const quick = DUE_CHIPS.map((c) => ({ ...c, value: quickDue(c.id, now) }))
  const isQuick = quick.some((c) => c.value === due)
  const setDue = (v: number | null) => { onDue(v); if (v === null) onTime(null) }
  // un'ora senza data vale per oggi (o per domani, se oggi quell'ora è già passata)
  const setTime = (v: string) => {
    if (!validTime(v)) { onTime(null); return }
    onTime(v)
    if (due === null) { const today = startOfDay(Date.now()); onDue((personalAlarmAt({ dueAt: today, time: v }) ?? 0) > Date.now() ? today : today + DAY) }
  }
  const notifOff = !!time && !prefs.systemNotif && !prefs.pushEnabled
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {quick.map((c) => <button key={c.id} type="button" className={`chip ${c.value === due ? 'chip-active' : ''}`} onClick={() => setDue(c.value)}>{c.label()}</button>)}
        <input type="date" aria-label={t('Scadenza')} className={`chip !py-1 ${due !== null && !isQuick ? 'chip-active' : ''}`} value={toInput(due)} onChange={(e) => setDue(fromInput(e.target.value))} />
      </div>
      <div className="flex items-center gap-2">
        <label className={`chip flex items-center gap-1.5 !py-1 ${time ? 'chip-active' : ''}`}>
          <AlarmClock size={15} aria-hidden />
          <input type="time" aria-label={t('Ora (con notifica)')} className="bg-transparent outline-none" value={time ?? ''} onChange={(e) => setTime(e.target.value)} />
        </label>
        {time ? <button type="button" className="chip" onClick={() => onTime(null)}>{t('Senza ora')}</button> : <span className="text-xs text-muted">{t('Aggiungi un\'ora per ricevere una notifica')}</span>}
      </div>
      {notifOff && <p className="px-1 text-xs text-exp">{t('Per ricevere l\'avviso attiva le notifiche in Impostazioni → Notifiche.')}</p>}
      <div className="flex gap-2" role="radiogroup" aria-label={t('Priorità')}>
        {PRIORITIES.map((p) => (
          <button key={p} type="button" role="radio" aria-checked={prio === p} aria-label={prioLabel(p)} onClick={() => onPrio(p)}
            className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-full border text-xs font-bold transition active:scale-95 ${prio === p ? `${PRIO_STYLE[p].ring} ${PRIO_STYLE[p].fill} ${PRIO_STYLE[p].text}` : 'border-line text-muted'}`}>
            <Flag size={14} className={prio === p ? 'fill-current' : ''} />{p}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Larghezza dei pulsanti che compaiono scorrendo il task verso sinistra (Duplica, Elimina). */
const SWIPE_W = 160

/** Copia di un task personale: stesso titolo, note, scadenza, ora e priorità, da fare. */
const copyOf = (x: PersonalTask) => ({ title: x.title, notes: x.notes, dueAt: x.dueAt ?? null, time: x.time ?? null, priority: x.priority })

/**
 * Un task personale: cerchio da spuntare (colore = priorità), titolo, scadenza; le note sotto, su due righe.
 * Toccando il titolo si modifica; scorrendo verso sinistra compaiono «Duplica» ed «Elimina».
 */
function Row({ task, onEdit }: { task: PersonalTask; onEdit: () => void }) {
  const { togglePersonalTask, savePersonalTask, deletePersonalTask, notify } = useApp()
  const done = !!task.doneAt
  const alarm = personalAlarmAt(task)
  // in ritardo: giorno passato, o oggi con l'ora già passata
  const overdue = isPersonalLate(task)
  const st = PRIO_STYLE[task.priority]
  const [noteOpen, setNoteOpen] = useState(false)
  const [open, setOpen] = useState(false)
  const x = useMotionValue(0)
  // dopo un trascinamento il tocco che lo chiude non deve aprire il task o spuntarlo
  const dragged = useRef(false)
  const snap = (o: boolean) => { setOpen(o); void animate(x, o ? -SWIPE_W : 0, { type: 'spring', stiffness: 520, damping: 42 }) }
  const guard = (fn: () => void) => () => { if (dragged.current) return; if (open) { snap(false); return } fn() }
  const duplicate = () => { snap(false); if (savePersonalTask(copyOf(task))) notify(t('Task duplicato')) }
  const remove = () => { deletePersonalTask(task.id); notify(t('Task eliminato')) }
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -60 }} className="card relative overflow-hidden">
      <div className="absolute inset-y-0 right-0 flex" style={{ width: SWIPE_W }} aria-hidden={!open}>
        <button type="button" tabIndex={open ? 0 : -1} onClick={duplicate} className="flex flex-1 flex-col items-center justify-center gap-1 bg-trf/20 text-xs font-bold text-trf active:opacity-80">
          <Copy size={18} />{t('Duplica')}
        </button>
        <button type="button" tabIndex={open ? 0 : -1} onClick={remove} className="flex flex-1 flex-col items-center justify-center gap-1 bg-exp/20 text-xs font-bold text-exp active:opacity-80">
          <Trash2 size={18} />{t('Elimina')}
        </button>
      </div>
      <motion.div
        style={{ x }} className="relative bg-surface" data-swipe
        drag="x" dragDirectionLock dragMomentum={false} dragConstraints={{ left: -SWIPE_W, right: 0 }} dragElastic={{ left: 0.15, right: 0 }}
        onDragStart={() => { dragged.current = true }}
        onDragEnd={(_, info) => { snap(x.get() < -SWIPE_W / 2 || info.velocity.x < -500); window.setTimeout(() => { dragged.current = false }, 50) }}
      >
        <div className="flex items-center gap-3 p-3">
          <button type="button" aria-label={done ? t('Rimetti «{name}» da fare', { name: task.title }) : t('Completa «{name}»', { name: task.title })} onClick={guard(() => { togglePersonalTask(task.id); try { navigator.vibrate?.(15) } catch { /* non supportato (iOS) */ } })}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${done ? 'border-transparent bg-inc text-onbrand' : `${st.ring} ${st.fill}`}`}>
            {done && <Check size={16} strokeWidth={3.2} />}
          </button>
          <button type="button" className="min-w-0 flex-1 text-left" onClick={guard(onEdit)} aria-label={t('Modifica «{name}»', { name: task.title })}>
            <span className={`block truncate font-semibold ${done ? 'text-muted line-through' : ''}`}>{task.title}</span>
            {task.dueAt != null && (
              <span className={`inline-flex items-center gap-1 text-xs ${overdue ? 'font-semibold text-exp' : done ? 'text-muted' : startOfDay(task.dueAt) === startOfDay(Date.now()) ? 'font-semibold text-inc' : 'text-muted'}`}>
                {personalDueLabel(task.dueAt)}{alarm !== null && <><AlarmClock size={12} aria-hidden className="ml-0.5" />{task.time}</>}
              </span>
            )}
          </button>
          {!done && task.priority < 4 && <Flag size={15} className={`shrink-0 fill-current ${st.text}`} aria-label={prioLabel(task.priority)} />}
        </div>
        {task.notes && (
          <button type="button" onClick={guard(() => setNoteOpen((o) => !o))} aria-expanded={noteOpen} className="flex w-full items-start gap-2 border-t border-line/60 px-3 py-2 text-left text-xs text-muted">
            <StickyNote size={13} className="mt-0.5 shrink-0 text-brand" />
            <span className={noteOpen ? 'whitespace-pre-wrap' : 'line-clamp-2'}>{task.notes}</span>
          </button>
        )}
      </motion.div>
    </motion.li>
  )
}

function EditForm({ task, onClose }: { task: PersonalTask; onClose: () => void }) {
  const { savePersonalTask, deletePersonalTask, notify, gcal } = useApp()
  const [title, setTitle] = useState(task.title)
  const [notes, setNotes] = useState(task.notes ?? '')
  const [due, setDue] = useState<number | null>(task.dueAt ?? null)
  const [time, setTime] = useState<string | null>(task.time ?? null)
  const [prio, setPrio] = useState<PersonalPriority>(task.priority)
  const save = () => { if (!title.trim()) return; savePersonalTask({ id: task.id, title, notes: notes.trim() || undefined, dueAt: due, time: due === null ? null : time, priority: prio }); onClose() }
  // si chiede subito al server se sa aprire il calendario, così al tocco la risposta è già pronta
  const [viaWorker, setViaWorker] = useState(false)
  useEffect(() => { let on = true; void icsEndpointAvailable().then((ok) => { if (on) setViaWorker(ok) }); return () => { on = false } }, [])
  const toCalendar = () => {
    const ics = personalTaskIcs({ id: task.id, title: title.trim() || task.title, notes, dueAt: due, time: due === null ? null : time })
    if (ics) openIcs(ics, icsFileName(title.trim() || task.title), viaWorker)
  }
  return (
    <div>
      <label className="label">{t('Task')}</label>
      <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <label className="label">{t('Note')}</label>
      <textarea className="field min-h-[96px]" placeholder={t('Descrizione, dettagli, link…')} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <label className="label">{t('Scadenza, ora e priorità')}</label>
      <DuePriority due={due} onDue={setDue} time={time} onTime={setTime} prio={prio} onPrio={setPrio} />
      <button type="button" className="glass-btn btn-primary mt-4 w-full !py-3.5" disabled={!title.trim()} onClick={save}>{t('Salva')}</button>
      {gcal.on ? (
        <p className="mt-3 flex items-center gap-1.5 px-1 text-xs text-muted"><CalendarPlus size={14} className="shrink-0 text-brand" />{due === null ? t('Con una scadenza finisce da solo nel tuo Google Calendar.') : t('È nel tuo Google Calendar e si aggiorna da solo.')}</p>
      ) : (
        <>
          <button type="button" className="glass-btn mt-3 w-full" disabled={due === null} onClick={toCalendar}><CalendarPlus size={16} /> {t('Aggiungi al calendario')}</button>
          <p className="mt-1.5 px-1 text-xs text-muted">
            {due === null ? t('Scegli una scadenza per aggiungerlo al calendario.') : time ? t('Il calendario del telefono ti avvisa con il suo suono all’ora del task, anche con l’app chiusa.') : t('Senza ora diventa un evento di tutto il giorno, con l’avviso del calendario alle 9.')}
            {' '}{t('Per farlo in automatico: Impostazioni › Notifiche › Task personali su Google Calendar.')}
          </p>
        </>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" className="glass-btn flex-1" onClick={() => { if (savePersonalTask(copyOf(task))) notify(t('Task duplicato')); onClose() }}><Copy size={16} /> {t('Duplica')}</button>
        <button type="button" className="glass-btn btn-danger flex-1" onClick={() => { deletePersonalTask(task.id); onClose() }}><Trash2 size={16} /> {t('Elimina')}</button>
      </div>
    </div>
  )
}

/** Riepilogo in cima, come la scheda della pagina Oggi: da fare oggi (e in ritardo), completati oggi e avanzamento della giornata. */
function SummaryCard({ s }: { s: PersonalSummary }) {
  return (
    <div className="card p-4" data-testid="personal-summary">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-4xl font-extrabold leading-none">{s.todo}</p>
          <p className="mt-1 text-sm text-muted">
            {s.todo === 0 ? t('nulla da fare oggi') : t('da fare oggi')}
            {s.late > 0 && <span className="font-semibold text-exp"> · {t('{n} in ritardo', { n: s.late })}</span>}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="flex items-center justify-end gap-1 text-2xl font-extrabold">{s.doneToday}<Check size={20} strokeWidth={3} className="text-inc" /></p>
          <p className="text-xs text-muted">{t('completati oggi')}</p>
        </div>
      </div>
      <div className="mt-3"><CleanBar pct={s.pct} height={10} /></div>
      {s.week > 0 && <p className="mt-2 text-xs text-muted">{s.week === 1 ? t('1 in arrivo nei prossimi 7 giorni') : t('{n} in arrivo nei prossimi 7 giorni', { n: s.week })}</p>}
    </div>
  )
}

function Section({ title, count, tone, children }: { title: string; count: number; tone?: string; children: React.ReactNode }) {
  if (count === 0) return null
  return (
    <section>
      <h3 className={`mb-2 flex items-center gap-2 px-1 text-sm font-bold ${tone ?? ''}`}>{title}<span className="text-xs font-semibold text-muted">{count}</span></h3>
      <ul className="space-y-2">{children}</ul>
    </section>
  )
}

/** Aggiungi un task personale: titolo, scadenza e priorità. Usato nella pagina e nel foglio del «+». */
export function PersonalAddForm({ onAdded, autoFocus }: { onAdded?: () => void; autoFocus?: boolean }) {
  const { savePersonalTask, notify } = useApp()
  const [title, setTitle] = useState('')
  const [due, setDue] = useState<number | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [prio, setPrio] = useState<PersonalPriority>(4)
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !savePersonalTask({ title, notes: notes.trim() || undefined, dueAt: due, time: due === null ? null : time, priority: prio })) return
    setTitle(''); setNotes(''); setDue(null); setTime(null); setPrio(4)
    onAdded?.()
    if (onAdded) notify(t('Aggiunto ai task personali'))
  }
  return (
    <form onSubmit={add} className={onAdded ? 'space-y-3' : 'card space-y-3 p-3'}>
      <div className="flex gap-2">
        <input className="field" placeholder={t('Aggiungi un task personale')} value={title} onChange={(e) => setTitle(e.target.value)} aria-label={t('Aggiungi un task personale')} autoFocus={autoFocus} />
        <button type="submit" className="glass-btn btn-primary !px-3.5" disabled={!title.trim()} aria-label={t('Aggiungi')}><Plus size={20} strokeWidth={2.8} /></button>
      </div>
      {/* nella pagina le note compaiono quando si inizia a scrivere il titolo; nel foglio del «+» ci sono sempre */}
      {(onAdded || title.trim() || notes) && (
        <textarea className="field min-h-[64px] text-sm" placeholder={t('Note (facoltative): descrizione, dettagli, link…')} aria-label={t('Note')} value={notes} onChange={(e) => setNotes(e.target.value)} />
      )}
      <DuePriority due={due} onDue={setDue} time={time} onTime={setTime} prio={prio} onPrio={setPrio} />
    </form>
  )
}

/** Foglio «Nuovo task personale», aperto dal «+». */
export function PersonalAddSheet() {
  const { me } = useApp()
  const { personalSheet, openPersonalSheet, openSwitcher } = useUi()
  const close = () => openPersonalSheet(false)
  return (
    <Sheet open={personalSheet} onClose={close} title={t('Nuovo task personale')}>
      {me ? <PersonalAddForm autoFocus onAdded={close} /> : (
        <div className="text-center">
          <p className="text-sm text-muted">{t('Scegli prima chi sei per vedere i tuoi task personali.')}</p>
          <button type="button" className="glass-btn btn-primary mt-3" onClick={() => { close(); openSwitcher(true) }}>{t('Chi sei?')}</button>
        </div>
      )}
    </Sheet>
  )
}

/**
 * «Task personali», come Todoist: ognuno ha i suoi (non danno stelle), con scadenza e priorità.
 * Stanno nel file della casa (si sincronizzano tra i dispositivi) ma ogni membro vede solo i propri.
 */
export function PersonalView() {
  const { db, me } = useApp()
  const { openSwitcher, openTaskSheet } = useUi()
  const [editId, setEditId] = useState<string | null>(null)
  const [showDone, setShowDone] = useState(false)
  const groups = useMemo(() => groupPersonal(db.personalTasks, me?.id), [db.personalTasks, me?.id])
  const editing = db.personalTasks?.find((x) => x.id === editId && x.memberId === me?.id)
  const total = groups.overdue.length + groups.today.length + groups.upcoming.length + groups.nodate.length
  const now = useNow()
  const summary = useMemo(() => personalSummary(db.personalTasks, me?.id, now), [db.personalTasks, me?.id, now])

  return (
    <div>
      <PageHeader
        title={t('Personali')}
        subtitle={t('Task personali: solo tuoi, senza stelle')}
        right={<div className="flex md:hidden items-center gap-2"><SyncPill /><NotificationBell /><MeChip /></div>}
      />

      {!me ? (
        <div className="card p-4 text-center">
          <p className="text-sm text-muted">{t('Scegli prima chi sei per vedere i tuoi task personali.')}</p>
          <button type="button" className="glass-btn btn-primary mt-3" onClick={() => openSwitcher(true)}>{t('Chi sei?')}</button>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          <MascotPeek kind="zenitsu"><SummaryCard s={summary} /></MascotPeek>
          <PersonalAddForm />

          {total === 0 && groups.done.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted">{t('Nessun task personale: aggiungi il primo qui sopra.')}</p>}
          {total === 0 && groups.done.length > 0 && <p className="px-2 py-4 text-center text-sm text-muted">{t('Tutto fatto! 🎉')}</p>}

          <Section title={t('In ritardo')} count={groups.overdue.length} tone="text-exp">{groups.overdue.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>
          <Section title={t('Oggi')} count={groups.today.length}>{groups.today.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>
          <Section title={t('In arrivo')} count={groups.upcoming.length}>{groups.upcoming.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>
          <Section title={t('Senza data')} count={groups.nodate.length}>{groups.nodate.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>

          {groups.done.length > 0 && (
            <section>
              <button type="button" className="mb-2 flex w-full items-center gap-2 px-1 text-left text-sm font-bold text-muted" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}>
                {t('Completati')}<span className="text-xs font-semibold">{groups.done.length}</span>
                <ChevronDown size={16} className={`ml-auto transition-transform ${showDone ? 'rotate-180' : ''}`} />
              </button>
              {showDone && <ul className="space-y-2">{groups.done.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</ul>}
            </section>
          )}
        </div>
      )}

      <Fab label={t('Nuova azione')} onClick={() => openTaskSheet({})} />
      <Sheet open={!!editing} onClose={() => setEditId(null)} title={t('Modifica task personale')}>
        {editing && <EditForm key={editing.id} task={editing} onClose={() => setEditId(null)} />}
      </Sheet>
    </div>
  )
}

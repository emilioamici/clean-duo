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
import { Fab, HeaderActions } from './Chrome'
import { Chip, CleanBar, EmptyState, PageHeader, Sheet, SheetSave, TextArea, TextField } from './ui'
import { SPATIAL } from '../lib/motion'
import { MascotPeek } from './Mascots'
import { useNow } from '../lib/useNow'
import { icsFileName, personalTaskIcs } from '../lib/calendar'
import { icsEndpointAvailable, openIcs } from '../services/calendar'

const PRIORITIES: PersonalPriority[] = [1, 2, 3, 4]
/** Colori come in Todoist: p1 errore (rosso), p2 primario (arancio), p3 terziario (oliva), p4 nessuno. */
const PRIO_STYLE: Record<PersonalPriority, { ring: string; fill: string; text: string }> = {
  1: { ring: 'border-error', fill: 'bg-error/[.12]', text: 'text-error' },
  2: { ring: 'border-primary', fill: 'bg-primary/[.12]', text: 'text-primary' },
  3: { ring: 'border-tertiary', fill: 'bg-tertiary/[.12]', text: 'text-tertiary' },
  4: { ring: 'border-outline', fill: 'bg-transparent', text: 'text-on-surface-variant' },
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
  const setDue = (v: number | null) => { onDue(v); if (v === null) onTime(null) }
  // un'ora senza data vale per oggi (o per domani, se oggi quell'ora è già passata)
  const setTime = (v: string) => {
    if (!validTime(v)) { onTime(null); return }
    onTime(v)
    if (due === null) { const today = startOfDay(Date.now()); onDue((personalAlarmAt({ dueAt: today, time: v }) ?? 0) > Date.now() ? today : today + DAY) }
  }
  const notifOff = !!time && !prefs.systemNotif && !prefs.pushEnabled
  return (
    <div className="form-group space-y-3 p-3">
      <div className="flex flex-wrap gap-2">
        {quick.map((c) => <Chip key={c.id} selected={c.value === due} onClick={() => setDue(c.value)}>{c.label()}</Chip>)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <TextField type="date" label={t('Scadenza')} value={toInput(due)} onChange={(e) => setDue(fromInput(e.target.value))} />
        <TextField type="time" label={t('Ora (con notifica)')} value={time ?? ''} onChange={(e) => setTime(e.target.value)} />
      </div>
      {time ? (
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="flex items-center gap-1.5 text-body-small text-on-surface-variant"><AlarmClock size={14} aria-hidden />{t('Ora (con notifica)')}</span>
          <button type="button" className="btn btn-text !h-8 !px-2 text-body-small" onClick={() => onTime(null)}>{t('Senza ora')}</button>
        </div>
      ) : (
        <p className="px-1 text-body-small text-on-surface-variant">{t('Aggiungi un\'ora per ricevere una notifica')}</p>
      )}
      {notifOff && <p className="px-1 text-body-small text-error">{t('Per ricevere l\'avviso attiva le notifiche in Impostazioni → Notifiche.')}</p>}
      <div className="flex gap-2 border-t border-outline-variant pt-3" role="radiogroup" aria-label={t('Priorità')}>
        {PRIORITIES.map((p) => (
          <button key={p} type="button" role="radio" aria-checked={prio === p} aria-label={prioLabel(p)} onClick={() => onPrio(p)}
            className={`chip flex-1 !gap-1 !px-0 ${prio === p ? `${PRIO_STYLE[p].ring} ${PRIO_STYLE[p].fill} !text-on-surface` : ''}`}>
            <Flag size={16} className={prio === p ? `fill-current ${PRIO_STYLE[p].text}` : ''} />{p}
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
export function Row({ task, onEdit, badge }: { task: PersonalTask; onEdit: () => void; badge?: boolean }) {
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
  const snap = (o: boolean) => { setOpen(o); void animate(x, o ? -SWIPE_W : 0, SPATIAL) }
  const guard = (fn: () => void) => () => { if (dragged.current) return; if (open) { snap(false); return } fn() }
  const duplicate = () => { snap(false); if (savePersonalTask(copyOf(task))) notify(t('Reminder duplicato')) }
  const remove = () => { deletePersonalTask(task.id); notify(t('Reminder eliminato')) }
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -60 }} className="card relative overflow-hidden">
      <div className="absolute inset-y-0 right-0 flex" style={{ width: SWIPE_W }} aria-hidden={!open}>
        <button type="button" tabIndex={open ? 0 : -1} onClick={duplicate} className="flex flex-1 flex-col items-center justify-center gap-1 bg-tertiary-container text-label-medium text-on-tertiary-container">
          <Copy size={18} />{t('Duplica')}
        </button>
        <button type="button" tabIndex={open ? 0 : -1} onClick={remove} className="flex flex-1 flex-col items-center justify-center gap-1 bg-error-container text-label-medium text-on-error-container">
          <Trash2 size={18} />{t('Elimina')}
        </button>
      </div>
      <motion.div
        style={{ x }} className="relative bg-surface-container" data-swipe
        drag="x" dragDirectionLock dragMomentum={false} dragConstraints={{ left: -SWIPE_W, right: 0 }} dragElastic={{ left: 0.15, right: 0 }}
        onDragStart={() => { dragged.current = true }}
        onDragEnd={(_, info) => { snap(x.get() < -SWIPE_W / 2 || info.velocity.x < -500); window.setTimeout(() => { dragged.current = false }, 50) }}
      >
        <div className="flex items-center gap-3 p-3">
          <button type="button" aria-label={done ? t('Rimetti «{name}» da fare', { name: task.title }) : t('Completa «{name}»', { name: task.title })} onClick={guard(() => { togglePersonalTask(task.id); try { navigator.vibrate?.(15) } catch { /* non supportato (iOS) */ } })}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${done ? 'border-transparent bg-success text-on-success' : `${st.ring} ${st.fill}`}`}>
            {done && <Check size={16} strokeWidth={3.2} />}
          </button>
          <button type="button" className="min-w-0 flex-1 text-left" onClick={guard(onEdit)} aria-label={t('Modifica «{name}»', { name: task.title })}>
            <span className="flex items-center gap-1.5">
              <span className={`truncate font-medium ${done ? 'text-on-surface-variant line-through' : ''}`}>{task.title}</span>
              {badge && <span className="shrink-0 rounded-full bg-secondary-container px-2 py-0.5 text-label-small text-on-secondary-container">{t('Personale')}</span>}
            </span>
            {task.dueAt != null && (
              <span className={`inline-flex items-center gap-1 text-body-small ${overdue ? 'font-medium text-error' : done ? 'text-on-surface-variant' : startOfDay(task.dueAt) === startOfDay(Date.now()) ? 'font-medium text-success' : 'text-on-surface-variant'}`}>
                {personalDueLabel(task.dueAt)}{alarm !== null && <><AlarmClock size={12} aria-hidden className="ml-0.5" />{task.time}</>}
              </span>
            )}
          </button>
          {!done && task.priority < 4 && <Flag size={15} className={`shrink-0 fill-current ${st.text}`} aria-label={prioLabel(task.priority)} />}
        </div>
        {task.notes && (
          <button type="button" onClick={guard(() => setNoteOpen((o) => !o))} aria-expanded={noteOpen} className="flex w-full items-start gap-2 border-t border-outline-variant px-3 py-2 text-left text-body-small text-on-surface-variant">
            <StickyNote size={13} className="mt-0.5 shrink-0 text-primary" />
            <span className={noteOpen ? 'whitespace-pre-wrap' : 'line-clamp-2'}>{task.notes}</span>
          </button>
        )}
      </motion.div>
    </motion.li>
  )
}

export function EditForm({ task, onClose }: { task: PersonalTask; onClose: () => void }) {
  const { savePersonalTask, deletePersonalTask, notify } = useApp()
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
      <TextField label={t('Task')} className="mt-4" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <TextArea label={t('Note')} className="mt-4" placeholder={t('Descrizione, dettagli, link…')} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <p className="section-label">{t('Scadenza, ora e priorità')}</p>
      <DuePriority due={due} onDue={setDue} time={time} onTime={setTime} prio={prio} onPrio={setPrio} />
      <SheetSave label={t('Salva')} disabled={!title.trim()} onClick={save} />
      <button type="button" className="btn btn-tonal mt-3 w-full" disabled={due === null} onClick={toCalendar}><CalendarPlus size={16} /> {t('Aggiungi al calendario')}</button>
      <p className="mt-1.5 px-1 text-body-small text-on-surface-variant">
        {due === null ? t('Scegli una scadenza per aggiungerlo al calendario.') : time ? t('Il calendario del telefono ti avvisa con il suo suono all’ora del task, anche con l’app chiusa.') : t('Senza ora diventa un evento di tutto il giorno, con l’avviso del calendario alle 9.')}
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-tonal flex-1" onClick={() => { if (savePersonalTask(copyOf(task))) notify(t('Reminder duplicato')); onClose() }}><Copy size={16} /> {t('Duplica')}</button>
        <button type="button" className="btn btn-outlined btn-danger flex-1" onClick={() => { deletePersonalTask(task.id); onClose() }}><Trash2 size={16} /> {t('Elimina')}</button>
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
          <p className="text-display-small">{s.todo}</p>
          <p className="mt-1 text-body-medium text-on-surface-variant">
            {s.todo === 0 ? t('nulla da fare oggi') : t('da fare oggi')}
            {s.late > 0 && <span className="font-medium text-error"> · {t('{n} in ritardo', { n: s.late })}</span>}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="flex items-center justify-end gap-1 text-headline-small">{s.doneToday}<Check size={20} strokeWidth={3} className="text-success" /></p>
          <p className="text-body-small text-on-surface-variant">{t('completati oggi')}</p>
        </div>
      </div>
      <div className="mt-3"><CleanBar pct={s.pct} height={10} /></div>
      {s.week > 0 && <p className="mt-2 text-body-small text-on-surface-variant">{s.week === 1 ? t('1 in arrivo nei prossimi 7 giorni') : t('{n} in arrivo nei prossimi 7 giorni', { n: s.week })}</p>}
    </div>
  )
}

function Section({ title, count, tone, children }: { title: string; count: number; tone?: string; children: React.ReactNode }) {
  if (count === 0) return null
  return (
    <section>
      <h3 className={`mb-2 flex items-center gap-2 px-1 text-title-small ${tone ?? ''}`}>{title}<span className="text-label-medium text-on-surface-variant">{count}</span></h3>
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
  const submit = () => {
    if (!title.trim() || !savePersonalTask({ title, notes: notes.trim() || undefined, dueAt: due, time: due === null ? null : time, priority: prio })) return
    setTitle(''); setNotes(''); setDue(null); setTime(null); setPrio(4)
    onAdded?.()
    if (onAdded) notify(t('Aggiunto ai reminder'))
  }
  const add = (e: FormEvent) => {
    e.preventDefault()
    submit()
  }
  if (onAdded) {
    return (
      <form onSubmit={add}>
        <TextField value={title} onChange={(e) => setTitle(e.target.value)} label={t('Aggiungi un reminder')} autoFocus={autoFocus} />
        <TextArea className="mt-4" placeholder={t('Note (facoltative): descrizione, dettagli, link…')} label={t('Note')} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <p className="section-label">{t('Scadenza, ora e priorità')}</p>
        <DuePriority due={due} onDue={setDue} time={time} onTime={setTime} prio={prio} onPrio={setPrio} />
        <SheetSave label={t('Aggiungi')} disabled={!title.trim()} onClick={submit} />
      </form>
    )
  }
  return (
    <form onSubmit={add} className="card space-y-3 p-4">
      <div className="flex items-start gap-2">
        <TextField value={title} onChange={(e) => setTitle(e.target.value)} label={t('Aggiungi un reminder')} autoFocus={autoFocus} />
        <button type="submit" className="icon-btn icon-btn-filled mt-1.5 !h-14 !w-14 !rounded-lg" disabled={!title.trim()} aria-label={t('Aggiungi')}><Plus size={20} strokeWidth={2.8} /></button>
      </div>
      {(title.trim() || notes) && (
        <TextArea placeholder={t('Note (facoltative): descrizione, dettagli, link…')} label={t('Note')} value={notes} onChange={(e) => setNotes(e.target.value)} />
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
    <Sheet form={!!me} open={personalSheet} onClose={close} title={t('Nuovo reminder')}>
      {me ? <PersonalAddForm autoFocus onAdded={close} /> : (
        <div className="text-center">
          <p className="text-body-medium text-on-surface-variant">{t('Scegli prima chi sei per vedere i tuoi reminder.')}</p>
          <button type="button" className="btn btn-filled mt-3" onClick={() => { close(); openSwitcher(true) }}>{t('Chi sei?')}</button>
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
        title={t('Reminders')}
        subtitle={t('Solo tuoi, senza stelle')}
        right={<HeaderActions />}
      />

      {!me ? (
        <div className="card p-4 text-center">
          <p className="text-body-medium text-on-surface-variant">{t('Scegli prima chi sei per vedere i tuoi reminder.')}</p>
          <button type="button" className="btn btn-filled mt-3" onClick={() => openSwitcher(true)}>{t('Chi sei?')}</button>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          <MascotPeek kind="zenitsu"><SummaryCard s={summary} /></MascotPeek>
          <PersonalAddForm />

          {total === 0 && groups.done.length === 0 && (
            <EmptyState mascot="mochi" title={t('Nessun reminder')} text={t('Nessun reminder: aggiungi il primo qui sopra.')} />
          )}
          {total === 0 && groups.done.length > 0 && (
            <EmptyState mascot="pair" title={t('Tutto fatto! 🎉')} />
          )}

          <Section title={t('In ritardo')} count={groups.overdue.length} tone="text-error">{groups.overdue.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>
          <Section title={t('Oggi')} count={groups.today.length}>{groups.today.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>
          <Section title={t('In arrivo')} count={groups.upcoming.length}>{groups.upcoming.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>
          <Section title={t('Senza data')} count={groups.nodate.length}>{groups.nodate.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</Section>

          {groups.done.length > 0 && (
            <section>
              <button type="button" className="mb-2 flex h-10 w-full items-center gap-2 rounded-sm px-2 text-left text-title-small text-on-surface-variant" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}>
                {t('Completati')}<span className="text-label-medium">{groups.done.length}</span>
                <ChevronDown size={16} className={`ml-auto transition-transform ${showDone ? 'rotate-180' : ''}`} />
              </button>
              {showDone && <ul className="space-y-2">{groups.done.map((x) => <Row key={x.id} task={x} onEdit={() => setEditId(x.id)} />)}</ul>}
            </section>
          )}
        </div>
      )}

      <Fab label={t('Nuova azione')} onClick={() => openTaskSheet({})} />
      <Sheet form open={!!editing} onClose={() => setEditId(null)} title={t('Modifica reminder')}>
        {editing && <EditForm key={editing.id} task={editing} onClose={() => setEditId(null)} />}
      </Sheet>
    </div>
  )
}

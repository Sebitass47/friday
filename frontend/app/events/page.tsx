'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import AppLayout from '@/components/layout/AppLayout'
import { getTasks, createTask, updateTask, deleteTask, getMe, shareResource } from '@/lib/api'
import type { Task, User, SharedUser } from '@/lib/types'
import ShareSection from '@/components/ShareSection'
import MonthCalendar from '@/components/calendar/MonthCalendar'
import DayThread from '@/components/calendar/DayThread'
import calendarStyles from '@/components/calendar/calendar.module.css'
import { lastDay, isMultiDay, occursOn, parseISO, daysBetween } from '@/components/calendar/utils'
import { Search, Plus, X, Trash2, MapPin, Clock, Calendar, AlarmClock, CalendarDays, History, ChevronDown, ChevronUp, Users } from 'lucide-react'
import { DateInput } from '@/components/ui/date-input'
import { cn } from '@/lib/utils'
import { EVENT_LABELS } from '@/lib/labels'
import { useHiddenOptions, visibleOptions } from '@/lib/useHiddenOptions'

const LABELS = EVENT_LABELS
const HIDE_KEY = 'event_labels' as const
const LABEL_COLORS: Record<string, string> = {
  Trabajo:  'bg-blue-500/20 text-blue-500 dark:text-blue-400 border-blue-500/30',
  Personal: 'bg-purple-500/20 text-purple-500 dark:text-purple-400 border-purple-500/30',
  Pareja:   'bg-rose-500/20 text-rose-500 dark:text-rose-400 border-rose-500/30',
  Familia:  'bg-orange-500/20 text-orange-500 dark:text-orange-400 border-orange-500/30',
  Social:   'bg-teal-500/20 text-teal-500 dark:text-teal-400 border-teal-500/30',
  Hogar:    'bg-green-500/20 text-green-500 dark:text-green-400 border-green-500/30',
  Salud:    'bg-pink-500/20 text-pink-500 dark:text-pink-400 border-pink-500/30',
  Finanzas: 'bg-amber-500/20 text-amber-500 dark:text-amber-400 border-amber-500/30',
  Ocio:     'bg-violet-500/20 text-violet-500 dark:text-violet-400 border-violet-500/30',
}
const LABEL_HEX: Record<string, string> = {
  Trabajo:  '#3b82f6',
  Personal: '#a855f7',
  Pareja:   '#f43f5e',
  Familia:  '#f97316',
  Social:   '#14b8a6',
  Hogar:    '#22c55e',
  Salud:    '#ec4899',
  Finanzas: '#f59e0b',
  Ocio:     '#8b5cf6',
}
const MONTHS_ES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function today() { return localDate() }
function tomorrow() { const d = new Date(); d.setDate(d.getDate() + 1); return localDate(d) }

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

function groupEvents(events: Task[]): { label: string; events: Task[] }[] {
  const tod = today()
  const tom = tomorrow()

  // End of this calendar week (Sunday)
  const todDate = new Date(tod + 'T12:00:00')
  const daysUntilSunday = todDate.getDay() === 0 ? 0 : 7 - todDate.getDay()
  const endOfWeek = addDays(tod, daysUntilSunday)

  // End of this calendar month and year
  const endOfMonth = localDate(new Date(todDate.getFullYear(), todDate.getMonth() + 1, 0))
  const endOfYear = `${todDate.getFullYear()}-12-31`

  const past: Task[] = []
  const todayEvs: Task[] = []
  const tomEvs: Task[] = []
  const thisWeek: Task[] = []
  const thisMonth: Task[] = []
  const thisYear: Task[] = []
  const upcoming: Task[] = []
  const noDate: Task[] = []

  for (const e of events) {
    if (!e.due_date) { noDate.push(e); continue }
    if (lastDay(e) < tod) { past.push(e); continue }
    if (e.due_date <= tod) { todayEvs.push(e); continue }
    if (e.due_date === tom) { tomEvs.push(e); continue }
    if (e.due_date <= endOfWeek) { thisWeek.push(e); continue }
    if (e.due_date <= endOfMonth) { thisMonth.push(e); continue }
    if (e.due_date <= endOfYear) { thisYear.push(e); continue }
    upcoming.push(e)
  }

  const byDateTime = (a: Task, b: Task) => {
    const aKey = (a.due_date ?? '') + (a.due_time ?? '99:99')
    const bKey = (b.due_date ?? '') + (b.due_time ?? '99:99')
    return aKey.localeCompare(bKey)
  }

  const groups: { label: string; events: Task[] }[] = []
  if (past.length) groups.push({ label: 'Pasados', events: past.sort(byDateTime).reverse() })
  if (todayEvs.length) groups.push({ label: 'Hoy', events: todayEvs.sort(byDateTime) })
  if (tomEvs.length) groups.push({ label: 'Mañana', events: tomEvs.sort(byDateTime) })
  if (thisWeek.length) groups.push({ label: 'Esta semana', events: thisWeek.sort(byDateTime) })
  if (thisMonth.length) groups.push({ label: 'Este mes', events: thisMonth.sort(byDateTime) })
  if (thisYear.length) groups.push({ label: 'Este año', events: thisYear.sort(byDateTime) })
  if (upcoming.length) groups.push({ label: 'Próximamente', events: upcoming.sort(byDateTime) })
  if (noDate.length) groups.push({ label: 'Sin fecha', events: noDate })
  return groups
}

// ── Event Panel — always dark ─────────────────────────────────────────────────

interface PanelProps {
  event: Task | null
  creating: boolean
  initialDate: string
  onClose: () => void
  onSave: (data: Parameters<typeof createTask>[0], shareEmails: string[]) => Promise<void>
  meId?: string
  onSharedChange: (id: string, sharedWith: SharedUser[]) => void
  onLeft: (id: string) => void
  onUpdate: (id: string, data: Parameters<typeof updateTask>[1]) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

function EventPanel({ event, creating, initialDate, onClose, onSave, meId, onSharedChange, onLeft, onUpdate, onDelete }: PanelProps) {
  const [title, setTitle] = useState(event?.title ?? '')
  const [label, setLabel] = useState<string | null>(event?.label ?? null)
  const hiddenLabels = useHiddenOptions(HIDE_KEY)
  const [dueDate, setDueDate] = useState(event?.due_date ?? (creating ? initialDate : ''))
  const [endDate, setEndDate] = useState(event ? lastDay(event) : initialDate)
  const [endTime, setEndTime] = useState(event?.end_time?.slice(0, 5) ?? '')
  const [error, setError] = useState('')
  const [dueTime, setDueTime] = useState(event?.due_time?.slice(0, 5) ?? '')
  const [allDay, setAllDay] = useState(!event?.due_time)
  const [location, setLocation] = useState(event?.location ?? '')
  const [notes, setNotes] = useState(event?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [pendingShare, setPendingShare] = useState<SharedUser[]>([])

  const severalDays = !!dueDate && endDate > dueDate

  // Moving the start keeps how many days the event lasts
  function changeStart(v: string) {
    const length = dueDate && endDate > dueDate ? daysBetween(dueDate, endDate) : 0
    setDueDate(v)
    setEndDate(v ? addDays(v, length) : '')
    setError('')
  }

  const panelLabel = 'text-[11px] font-extrabold text-black/30 dark:text-white/30 uppercase tracking-widest mb-2'
  const panelInput = 'w-full text-[13px] bg-black/[0.04] dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-3 py-2 text-black/80 dark:text-white/80 placeholder-black/30 dark:placeholder-white/20 outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors'

  function buildPayload() {
    return {
      title: title.trim(),
      notes: notes.trim() || null,
      label,
      is_event: true,
      due_date: dueDate || null,
      due_time: allDay || severalDays ? null : (dueTime || null),
      end_date: severalDays ? endDate : null,
      end_time: allDay || severalDays || !dueTime ? null : (endTime || null),
      location: location.trim() || null,
      reminder_at: null,
      remind_day_before: false,
    }
  }

  async function handleSave() {
    if (!title.trim() || saving) return
    if (dueDate && endDate && endDate < dueDate) { setError('La fecha final no puede ser antes de la inicial'); return }
    if (!allDay && !severalDays && dueTime && endTime && endTime <= dueTime) { setError('La hora final debe ser después de la inicial'); return }
    setError('')
    setSaving(true)
    try {
      if (creating) await onSave(buildPayload(), pendingShare.map(p => p.email))
      else if (event) await onUpdate(event.id, buildPayload())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally { setSaving(false) }
  }

  return (
    <div className="flex flex-col bg-white dark:bg-(--surface-1) rounded-t-2xl sm:rounded-2xl border border-black/[0.06] dark:border-white/[0.08] w-full sm:w-[420px] max-h-[88dvh] overflow-hidden shadow-2xl" style={{ fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif" }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
        <span className="text-[14px] font-bold text-black/80 dark:text-white/80">{creating ? 'Nuevo evento' : 'Editar evento'}</span>
        <div className="flex gap-1">
          {!creating && event && event.is_owner && (
            <button onClick={() => onDelete(event.id)} className="p-1.5 rounded-lg text-red-500 dark:text-red-400 hover:bg-red-500/10 transition-colors">
              <Trash2 size={15} />
            </button>
          )}
          <button onClick={onClose} className="p-1.5 rounded-lg text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Nombre del evento"
          autoFocus={creating}
          className="w-full bg-transparent text-black dark:text-white placeholder-black/30 dark:placeholder-white/30 text-[19px] font-bold outline-none border-b border-black/10 dark:border-white/10 pb-2 focus:border-black/40 dark:focus:border-white/40 transition-colors"
          onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
        />

        {/* Label */}
        <div>
          <p className={panelLabel}>Etiqueta</p>
          <div className="flex flex-wrap gap-1.5">
            {visibleOptions(LABELS, hiddenLabels, label).map(l => (
              <button
                key={l}
                onClick={() => setLabel(label === l ? null : l)}
                className={cn(
                  'text-xs px-2.5 py-1 rounded-full border transition-all',
                  label === l ? LABEL_COLORS[l] : 'border-black/10 dark:border-white/10 text-black/40 dark:text-white/40 hover:border-black/20 dark:hover:border-white/20 hover:text-black/60 dark:hover:text-white/60'
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Dates */}
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <p className={panelLabel}>Desde</p>
            <DateInput value={dueDate} onChange={changeStart} />
          </div>
          <div className="min-w-0">
            <p className={panelLabel}>Hasta</p>
            <DateInput value={endDate} onChange={v => { setEndDate(v); setError('') }} />
          </div>
        </div>

        {/* Time (multi-day events are all-day) */}
        {severalDays ? (
          <p className="text-xs font-semibold text-black/50 dark:text-white/50">{daysBetween(dueDate, endDate) + 1} días, todo el día</p>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className={panelLabel + ' mb-0'}>Hora</p>
              <label className="flex items-center gap-2 cursor-pointer">
                <div
                  onClick={() => setAllDay(v => !v)}
                  className={cn('w-8 h-4 rounded-full transition-colors relative cursor-pointer', allDay ? 'bg-neutral-800 dark:bg-neutral-500' : 'bg-black/10 dark:bg-white/10')}
                >
                  <div className={cn('absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all', allDay ? 'left-4' : 'left-0.5')} />
                </div>
                <span className="text-xs text-black/50 dark:text-white/50">Todo el día</span>
              </label>
            </div>
            {!allDay && (
              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0 text-[11px] font-semibold text-black/40 dark:text-white/40">
                  Empieza
                  <input type="time" value={dueTime} onChange={e => { setDueTime(e.target.value); setError('') }} className={cn(panelInput, 'mt-1')} />
                </label>
                <label className="min-w-0 text-[11px] font-semibold text-black/40 dark:text-white/40">
                  Termina (opcional)
                  <input type="time" value={endTime} onChange={e => { setEndTime(e.target.value); setError('') }} className={cn(panelInput, 'mt-1')} />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Location */}
        <div>
          <p className={panelLabel}>Ubicación</p>
          <div className="relative">
            <MapPin size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/30 dark:text-white/30" />
            <input
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="Agregar ubicación..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-black/[0.04] dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg text-black/80 dark:text-white/80 placeholder-black/30 dark:placeholder-white/20 outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors"
            />
          </div>
        </div>

        {/* Notes */}
        <div>
          <p className={panelLabel}>Notas</p>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Agregar nota..."
            rows={3}
            className={cn(panelInput, 'resize-none')}
          />
        </div>

        {/* Sharing */}
        <ShareSection
          resourceType="task"
          resourceId={creating ? undefined : event?.id}
          isOwner={event?.is_owner ?? true}
          ownerName={event?.owner_name}
          sharedWith={event?.shared_with ?? []}
          pending={pendingShare}
          onPendingChange={setPendingShare}
          meId={meId}
          onSharedChange={sw => event && onSharedChange(event.id, sw)}
          onLeft={() => event && onLeft(event.id)}
        />

        {/* Auto-reminder info */}
        <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 p-3">
          <div className="flex items-start gap-2">
            <AlarmClock size={14} className="text-black/50 dark:text-white/50 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-black/55 dark:text-white/55 leading-relaxed">
              FRIDAY te avisará automáticamente 3 días, 1 día y 1 hora antes del evento.
            </p>
          </div>
        </div>
      </div>

      <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08]">
        {error && <p role="alert" className="mb-2 text-xs font-semibold text-red-500">{error}</p>}
        <button
          onClick={handleSave}
          disabled={!title.trim() || saving}
          className="w-full py-2.5 rounded-xl bg-black dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-black text-sm font-medium transition-colors"
        >
          {saving ? 'Guardando...' : creating ? 'Crear evento' : 'Guardar cambios'}
        </button>
      </div>
    </div>
  )
}

// ── Event Card ────────────────────────────────────────────────────────────────

function EventCard({ event, onClick }: { event: Task; onClick: () => void }) {
  const d = event.due_date ? new Date(event.due_date + 'T12:00:00') : null
  const day = d?.getDate()
  const month = d ? MONTHS_ES[d.getMonth()] : null
  const isPast = event.due_date ? lastDay(event) < today() : false
  const accentColor = event.label ? LABEL_HEX[event.label] : undefined

  return (
    <div
      onClick={onClick}
      className={cn(
        'glass flex items-center gap-4 px-4 py-3.5 rounded-xl border-y border-r border-l-4 cursor-pointer group transition-all duration-200',
        isPast
          ? 'bg-black/[0.02] dark:bg-white/[0.02] border-black/[0.04] dark:border-white/[0.04] opacity-50 shadow-none'
          : 'hover:-translate-y-px'
      )}
      style={{ borderLeftColor: accentColor ?? 'transparent' }}
    >
      {/* Date badge */}
      {d ? (
        <div className={cn(
          'flex flex-col items-center justify-center w-11 h-11 rounded-xl flex-shrink-0',
          isPast ? 'bg-black/[0.04] dark:bg-white/[0.04]' : 'bg-black/[0.06] dark:bg-white/10 border border-black/10 dark:border-white/15'
        )}>
          <span className={cn('text-[22px] font-extrabold leading-none', isPast ? 'text-black/30 dark:text-white/30' : 'text-black dark:text-white')}>{day}</span>
          <span className={cn('text-[10px] font-extrabold uppercase leading-none mt-0.5', isPast ? 'text-black/20 dark:text-white/20' : 'text-black/60 dark:text-white/60')}>{month}</span>
        </div>
      ) : (
        <div className="w-11 h-11 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] flex items-center justify-center flex-shrink-0">
          <Calendar size={16} className="text-black/20 dark:text-white/20" />
        </div>
      )}

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className={cn('text-[16px] font-extrabold truncate', isPast ? 'text-black/40 dark:text-white/40' : 'text-black/90 dark:text-white/90')}>
          {event.title}
        </p>
        <div className="flex items-center gap-3 mt-0.5 flex-wrap">
          {isMultiDay(event) && (
            <span className="flex items-center gap-1 text-[12px] font-bold text-black/40 dark:text-white/35">
              <CalendarDays size={11} /> hasta el {lastDay(event).split('-').reverse().join('/')}
            </span>
          )}
          {event.due_time && (
            <span className="flex items-center gap-1 text-[12px] font-bold text-black/40 dark:text-white/35">
              <Clock size={11} /> {event.due_time.slice(0, 5)}
            </span>
          )}
          {event.location && (
            <span className="flex items-center gap-1 text-[12px] font-bold text-black/40 dark:text-white/35 truncate max-w-[140px]">
              <MapPin size={11} /> {event.location}
            </span>
          )}
          {(!event.is_owner || event.shared_with.length > 0) && (
            <span className="flex items-center gap-1 text-[12px] font-bold text-black/40 dark:text-white/35 truncate max-w-[160px]">
              <Users size={11} /> {event.is_owner ? event.shared_with.length : `de ${event.owner_name ?? 'alguien'}`}
            </span>
          )}
        </div>
      </div>

      {/* Label chip — right side */}
      {event.label && (
        <span className={cn('text-[11.5px] px-2 py-1 rounded-lg border font-extrabold flex-shrink-0', LABEL_COLORS[event.label] ?? 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 text-black/40 dark:text-white/40')}>
          {event.label}
        </span>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function EventsPage() {
  const [me, setMe] = useState<User | null>(null)
  const [allEvents, setAllEvents] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterLabel, setFilterLabel] = useState<string | null>(null)
  const hiddenLabels = useHiddenOptions(HIDE_KEY)
  const [filterDate, setFilterDate] = useState('')
  const [showPast, setShowPast] = useState(false)
  const [panelEvent, setPanelEvent] = useState<Task | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [view, setView] = useState<'month' | 'list'>('month')
  const [selectedDay, setSelectedDay] = useState<string>(() => today())
  const [month, setMonth] = useState<{ y: number; m: number }>(() => ({ y: new Date().getFullYear(), m: new Date().getMonth() }))
  const [now, setNow] = useState<Date>(() => new Date())

  // keeps the "now" marker moving
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])

  function showDay(day: string) {
    const d = parseISO(day)
    setSelectedDay(day)
    setMonth({ y: d.getFullYear(), m: d.getMonth() })
  }

  function changeMonth(y: number, m: number) {
    const current = today()
    const first = localDate(new Date(y, m, 1))
    setMonth({ y, m })
    setSelectedDay(current.slice(0, 7) === first.slice(0, 7) ? current : first)
  }

  useEffect(() => { getMe().then(setMe).catch(() => {}) }, [])

  const load = useCallback(async () => {
    try {
      const data = await getTasks({ is_event: true })
      setAllEvents(data)
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  // ?open=<id> (from the assistant): open that item's panel once the list has loaded
  const openedRef = useRef(false)
  useEffect(() => {
    if (openedRef.current || allEvents.length === 0) return
    const id = new URLSearchParams(window.location.search).get('open')
    const item = id ? allEvents.find(t => t.id === id) : undefined
    if (item) {
      openedRef.current = true
      if (item.due_date) showDay(item.due_date)
      openEdit(item)
    }
  }, [allEvents])

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new') === '1') {
      setPanelEvent(null); setCreating(true); setPanelOpen(true)
    }
  }, [])

  // ── Client-side filtering ──────────────────────────────────────────────────
  const filtered = allEvents.filter(e => {
    if (filterLabel && e.label !== filterLabel) return false
    if (search && !e.title.toLowerCase().includes(search.toLowerCase())) return false
    if (filterDate && !occursOn(e, filterDate)) return false
    return true
  })

  function openCreate() { setPanelEvent(null); setCreating(true); setPanelOpen(true) }
  function openEdit(e: Task) { setPanelEvent(e); setCreating(false); setPanelOpen(true) }
  function closePanel() { setPanelOpen(false); setPanelEvent(null) }

  async function handleSave(data: Parameters<typeof createTask>[0], shareEmails: string[]) {
    const created = await createTask(data)
    for (const email of shareEmails) {
      try { await shareResource('task', created.id, email) } catch { /* the item exists; sharing can be retried from its panel */ }
    }
    await load(); closePanel()
    if (data.due_date) showDay(data.due_date)
  }

  function handleSharedChange(id: string, sharedWith: SharedUser[]) {
    setAllEvents(es => es.map(e => e.id === id ? { ...e, shared_with: sharedWith } : e))
    setPanelEvent(p => p && p.id === id ? { ...p, shared_with: sharedWith } : p)
  }

  function handleLeft(id: string) {
    setAllEvents(es => es.filter(e => e.id !== id))
    closePanel()
  }

  async function handleUpdate(id: string, data: Parameters<typeof updateTask>[1]) {
    const updated = await updateTask(id, data)
    setAllEvents(es => es.map(e => e.id === id ? updated : e))
    setPanelEvent(updated)
    closePanel()
    // follow the event only if it moved away from the day on screen
    if (updated.due_date && !occursOn(updated, selectedDay)) showDay(updated.due_date)
  }

  async function handleDelete(id: string) {
    await deleteTask(id); await load(); closePanel()
  }

  const upcoming = allEvents.filter(e => !e.due_date || lastDay(e) >= today())
  const dateLabel = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()

  // Groups: when date filter active show flat list; otherwise normal groups hiding/showing past
  const hasDateFilter = !!filterDate
  const eventsForGroups = hasDateFilter ? filtered : filtered.filter(e => showPast || !e.due_date || lastDay(e) >= today())
  const pastCount = filtered.filter(e => e.due_date && lastDay(e) < today()).length
  const groups = groupEvents(eventsForGroups)

  const anyFilter = !!search || !!filterLabel || !!filterDate

  function clearFilters() { setSearch(''); setFilterLabel(null); setFilterDate('') }

  const undated = allEvents.filter(e => !e.due_date)

  const viewSwitch = (
    <div className="flex justify-end mb-3">
      <div role="group" aria-label="Vista de eventos" className="flex gap-0.5 p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/10 dark:border-white/10">
        {(['month', 'list'] as const).map(v => (
          <button
            key={v}
            onClick={() => setView(v)}
            aria-pressed={view === v}
            className={cn('text-xs font-semibold px-4 py-1.5 rounded-full', view === v ? 'bg-black dark:bg-white text-white dark:text-black' : 'text-black/50 dark:text-white/50')}
          >
            {v === 'month' ? 'Mes' : 'Lista'}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <AppLayout>
      <div className="h-full">
        {view === 'month' ? (
          <div className="pb-16">
            {viewSwitch}
            <div className={calendarStyles.root}>
              <div className={calendarStyles.grid}>
                <MonthCalendar
                  events={allEvents}
                  month={month}
                  selected={selectedDay}
                  today={localDate(now)}
                  onMonthChange={changeMonth}
                  onSelect={showDay}
                  onToday={() => showDay(today())}
                  onAdd={openCreate}
                />
                <DayThread
                  events={allEvents}
                  day={selectedDay}
                  today={localDate(now)}
                  nowMinutes={now.getHours() * 60 + now.getMinutes()}
                  onOpen={openEdit}
                />
              </div>
            </div>
            {loading && <p className="mt-3 text-sm text-black/40 dark:text-white/40">Cargando...</p>}
            {undated.length > 0 && (
              <div className="mt-6">
                <p className="text-[13px] font-extrabold text-black/30 dark:text-white/30 uppercase tracking-widest mb-2">Sin fecha</p>
                <div className="space-y-1.5">
                  {undated.map(e => <EventCard key={e.id} event={e} onClick={() => openEdit(e)} />)}
                </div>
              </div>
            )}
          </div>
        ) : (
        <div className="min-w-0 px-0 py-0 lg:px-4">
          {viewSwitch}
          {/* Hero */}
          <div className="flex gap-4 mb-6">
            <div className="flex-1 rounded-2xl bg-gradient-to-br from-neutral-800 to-neutral-950 dark:from-white/[0.14] dark:to-white/[0.04] border border-black/10 dark:border-white/10 p-5 flex items-center justify-between shadow-[0_8px_32px_rgba(0,0,0,0.25)]">
              <div>
                <p className="text-[12px] font-bold text-white/60 uppercase tracking-widest mb-1">{dateLabel}</p>
                <h1 className="text-[25px] font-extrabold text-white leading-tight">¡Vamos, {me?.full_name?.split(' ')[0] ?? ''}! 👍</h1>
                <p className="text-[15px] font-semibold text-white/60 mt-1">
                  {upcoming.length === 0
                    ? 'Sin eventos próximos'
                    : `${upcoming.length} evento${upcoming.length !== 1 ? 's' : ''} próximo${upcoming.length !== 1 ? 's' : ''}`}
                </p>
              </div>
              <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-white/10">
                <CalendarDays size={28} className="text-white" />
              </div>
            </div>
            <button
              onClick={openCreate}
              className="w-20 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-all flex flex-col items-center justify-center gap-1.5 text-black/50 dark:text-white/60 hover:text-black dark:hover:text-white"
            >
              <Plus size={20} />
              <span className="text-xs">Nuevo</span>
            </button>
          </div>

          {/* Search + date filter */}
          <div className="flex gap-2 mb-3">
            <div className="flex-1 relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/30 dark:text-white/30" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por nombre..."
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 text-sm text-black dark:text-white placeholder-black/30 dark:placeholder-white/30 outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors"
              />
            </div>
            {/* Date picker */}
            <DateInput
              value={filterDate}
              onChange={setFilterDate}
              clearable
              inputClassName={cn(
                'py-2.5 rounded-xl text-sm',
                filterDate
                  ? 'bg-black/[0.07] dark:bg-white/10 border-black/30 dark:border-white/30 text-black dark:text-white font-semibold'
                  : 'bg-black/[0.04] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black/60 dark:text-white/60'
              )}
            />
          </div>

          {/* Label filters + past toggle */}
          <div className="flex items-center gap-2 mb-6 flex-wrap">
            {['Todas', ...visibleOptions(LABELS, hiddenLabels, filterLabel)].map(l => (
              <button
                key={l}
                onClick={() => setFilterLabel(l === 'Todas' ? null : l)}
                className={cn(
                  'text-xs px-3 py-1.5 rounded-full font-medium transition-all',
                  (l === 'Todas' && !filterLabel) || filterLabel === l
                    ? 'bg-black dark:bg-white text-white dark:text-black'
                    : 'bg-black/[0.04] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white hover:bg-black/[0.07] dark:hover:bg-white/[0.07]'
                )}
              >
                {l}
              </button>
            ))}

            {/* Spacer */}
            <div className="flex-1" />

            {/* Past events toggle */}
            {!hasDateFilter && pastCount > 0 && (
              <button
                onClick={() => setShowPast(v => !v)}
                className={cn(
                  'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full font-semibold border transition-all',
                  showPast
                    ? 'bg-black/10 dark:bg-white/10 border-black/20 dark:border-white/20 text-black/70 dark:text-white/70'
                    : 'border-black/10 dark:border-white/10 text-black/40 dark:text-white/40 hover:border-black/20 dark:hover:border-white/20 hover:text-black/60 dark:hover:text-white/60'
                )}
              >
                <History size={12} />
                {showPast ? 'Ocultar pasados' : `Ver pasados (${pastCount})`}
                {showPast ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
            )}

            {/* Clear all filters */}
            {anyFilter && (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-full border border-black/10 dark:border-white/10 text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white transition-all"
              >
                <X size={11} /> Limpiar
              </button>
            )}
          </div>

          {/* Date filter banner */}
          {filterDate && (
            <div className="flex items-center gap-2 mb-4 px-3 py-2 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/10 dark:border-white/10">
              <Calendar size={14} className="text-black/70 dark:text-white/70" />
              <span className="text-sm font-semibold text-black/80 dark:text-white/80">
                Eventos del {new Date(filterDate + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
              <span className="text-xs text-black/40 dark:text-white/40 ml-auto">
                {filtered.length} resultado{filtered.length !== 1 ? 's' : ''}
              </span>
            </div>
          )}

          {/* Events list */}
          {loading ? (
            <div className="flex items-center justify-center h-40 text-black/30 dark:text-white/30 text-sm">Cargando...</div>
          ) : groups.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-3 text-black/30 dark:text-white/30">
              <CalendarDays size={32} strokeWidth={1.5} />
              <p className="text-sm">
                {anyFilter ? 'Sin resultados para tu búsqueda' : 'Sin eventos. ¡Crea uno!'}
              </p>
              {anyFilter && (
                <button onClick={clearFilters} className="text-xs text-black/60 dark:text-white/60 underline">
                  Limpiar filtros
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {groups.map(({ label, events: ge }) => (
                <div key={label}>
                  <p className="text-[13px] font-extrabold text-black/30 dark:text-white/30 uppercase tracking-widest mb-2">{label}</p>
                  <div className="space-y-1.5">
                    {ge.map(e => (
                      <EventCard key={e.id} event={e} onClick={() => openEdit(e)} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Form: bottom sheet on mobile, centered modal on bigger screens */}
        {panelOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45" onClick={e => { if (e.target === e.currentTarget) closePanel() }}>
            <EventPanel
              key={panelEvent?.id ?? 'new'}
              event={panelEvent}
              creating={creating}
              initialDate={view === 'month' ? selectedDay : today()}
              onClose={closePanel}
              onSave={handleSave}
              meId={me?.id}
              onSharedChange={handleSharedChange}
              onLeft={handleLeft}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
            />
          </div>
        )}
      </div>
    </AppLayout>
  )
}

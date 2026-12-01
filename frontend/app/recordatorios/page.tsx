'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import AppLayout from '@/components/layout/AppLayout'
import { CustomSelect } from '@/components/ui/custom-select'
import { DateInput } from '@/components/ui/date-input'
import {
  getTasks, createTask, updateTask, deleteTask, toggleTaskComplete,
  createSubtask, updateSubtask, deleteSubtask, getMe, shareResource,
} from '@/lib/api'
import type { Task, User, SharedUser } from '@/lib/types'
import ShareSection from '@/components/ShareSection'
import { Search, Star, Plus, X, Trash2, Check, RotateCcw, AlarmClock, Calendar, CheckSquare, FileText, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { REMINDER_LABELS } from '@/lib/labels'
import { useHiddenOptions, visibleOptions } from '@/lib/useHiddenOptions'

const LABELS = REMINDER_LABELS
const HIDE_KEY = 'reminder_labels' as const
const LABEL_COLORS: Record<string, string> = {
  Trabajo: 'bg-blue-500/20 text-blue-500 dark:text-blue-400 border-blue-500/30',
  Personal: 'bg-purple-500/20 text-purple-500 dark:text-purple-400 border-purple-500/30',
  Hogar: 'bg-green-500/20 text-green-500 dark:text-green-400 border-green-500/30',
  Finanzas: 'bg-amber-500/20 text-amber-500 dark:text-amber-400 border-amber-500/30',
  Salud: 'bg-pink-500/20 text-pink-500 dark:text-pink-400 border-pink-500/30',
}
const LABEL_HEX: Record<string, string> = {
  Trabajo: '#3b82f6',
  Personal: '#a855f7',
  Hogar: '#22c55e',
  Finanzas: '#f59e0b',
  Salud: '#ec4899',
}
const RECURRENCE_MAP: Record<string, string | null> = {
  'No se repite': null, 'Diario': 'daily', 'Semanal': 'weekly', 'Mensual': 'monthly',
}
const RECURRENCE_LABEL: Record<string, string> = {
  daily: 'Diario', weekly: 'Semanal', monthly: 'Mensual',
}
const RECURRENCE_OPTIONS = [
  { value: 'No se repite', label: 'No se repite' },
  { value: 'Diario', label: 'Diario' },
  { value: 'Semanal', label: 'Semanal' },
  { value: 'Mensual', label: 'Mensual' },
]
const SORT_OPTIONS = [
  { value: 'fecha', label: 'Por fecha' },
  { value: 'nombre', label: 'Por nombre' },
  { value: 'estrella', label: 'Destacadas' },
]

// shared classes for light/dark inputs
const inputCls = 'w-full text-xs bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 rounded-lg px-3 py-2 text-black/80 dark:text-white/80 placeholder-black/30 dark:placeholder-white/20 outline-none focus:border-black/40 dark:focus:border-white/40 dark:focus:border-black/40 dark:focus:border-white/40 transition-colors'

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function today() { return localDate() }
function tomorrow() { const d = new Date(); d.setDate(d.getDate() + 1); return localDate(d) }

/** Extract HH:MM in the user's local timezone from a UTC ISO string */
function localTimeFromISO(iso: string): string {
  const d = new Date(iso)
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

/** Extract YYYY-MM-DD in the user's local timezone from a UTC ISO string */
function localDateFromISO(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

function sortByDateTime(a: Task, b: Task, desc = false): number {
  const fallback = desc ? '' : '9999-99-99'
  const dateA = a.due_date ?? fallback
  const dateB = b.due_date ?? fallback
  const dateCmp = desc ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB)
  if (dateCmp !== 0) return dateCmp
  const timeA = a.reminder_at ? localTimeFromISO(a.reminder_at) : '99:99'
  const timeB = b.reminder_at ? localTimeFromISO(b.reminder_at) : '99:99'
  return timeA.localeCompare(timeB)
}

function groupTasks(tasks: Task[]): { label: string; tasks: Task[] }[] {
  const tod = today()
  const tom = tomorrow()
  const todDate = new Date(tod + 'T12:00:00')
  const daysUntilSunday = todDate.getDay() === 0 ? 0 : 7 - todDate.getDay()
  const endOfWeek = addDays(tod, daysUntilSunday)
  const endOfMonth = localDate(new Date(todDate.getFullYear(), todDate.getMonth() + 1, 0))

  const endOfYear = `${todDate.getFullYear()}-12-31`

  const buckets: Record<string, Task[]> = { Pasados: [], Hoy: [], Mañana: [], 'Esta semana': [], 'Este mes': [], 'Este año': [], 'Próximamente': [], 'Sin fecha': [] }

  for (const t of tasks) {
    if (!t.due_date) { buckets['Sin fecha'].push(t); continue }
    if (t.due_date < tod) { buckets['Pasados'].push(t); continue }
    if (t.due_date === tod) { buckets['Hoy'].push(t); continue }
    if (t.due_date === tom) { buckets['Mañana'].push(t); continue }
    if (t.due_date <= endOfWeek) { buckets['Esta semana'].push(t); continue }
    if (t.due_date <= endOfMonth) { buckets['Este mes'].push(t); continue }
    if (t.due_date <= endOfYear) { buckets['Este año'].push(t); continue }
    buckets['Próximamente'].push(t)
  }

  // Sort each bucket: Pasados newest-first, rest oldest-first; always by time within same date
  for (const [key, bucket] of Object.entries(buckets)) {
    bucket.sort((a, b) => sortByDateTime(a, b, key === 'Pasados'))
  }

  return Object.entries(buckets)
    .filter(([, ts]) => ts.length > 0)
    .map(([label, tasks]) => ({ label, tasks }))
}

function progressRing(tasks: Task[]) {
  const total = tasks.length
  const done = tasks.filter(t => t.is_completed).length
  const pct = total === 0 ? 0 : Math.round((done / total) * 100)
  const r = 28; const circ = 2 * Math.PI * r
  const offset = circ - (pct / 100) * circ
  return { pct, offset, circ, r }
}

// ── Task Panel ────────────────────────────────────────────────────────────────

interface PanelProps {
  task: Task | null
  creating: boolean
  onClose: () => void
  onSave: (data: Parameters<typeof createTask>[0], shareEmails: string[]) => Promise<void>
  meId?: string
  onSharedChange: (id: string, sharedWith: SharedUser[]) => void
  onLeft: (id: string) => void
  onUpdate: (id: string, data: Parameters<typeof updateTask>[1]) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onAddSubtask: (taskId: string, title: string) => Promise<void>
  onToggleSubtask: (taskId: string, subId: string, done: boolean) => Promise<void>
  onDeleteSubtask: (taskId: string, subId: string) => Promise<void>
}

function TaskPanel({ task, creating, onClose, onSave, meId, onSharedChange, onLeft, onUpdate, onDelete, onAddSubtask, onToggleSubtask, onDeleteSubtask }: PanelProps) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [pendingShare, setPendingShare] = useState<SharedUser[]>([])
  const [label, setLabel] = useState<string | null>(task?.label ?? (creating ? 'Personal' : null))
  const hiddenLabels = useHiddenOptions(HIDE_KEY)
  const [dueDateType, setDueDateType] = useState<'hoy' | 'manana' | 'custom' | 'none'>(
    !task?.due_date ? 'none' : task.due_date === today() ? 'hoy' : task.due_date === tomorrow() ? 'manana' : 'custom'
  )
  const [customDate, setCustomDate] = useState(task?.due_date ?? '')
  const [reminderTime, setReminderTime] = useState(task?.reminder_at ? localTimeFromISO(task.reminder_at) : '')
  const [reminderDate, setReminderDate] = useState(task?.reminder_at ? localDateFromISO(task.reminder_at) : '')
  const [dayBefore, setDayBefore] = useState(task?.remind_day_before ?? false)
  const [sameDay, setSameDay] = useState(() => {
    if (!task?.due_date || !task?.reminder_at) return false
    return localDateFromISO(task.reminder_at) === task.due_date
  })
  const [recurrence, setRecurrence] = useState(
    task?.recurrence ? (RECURRENCE_LABEL[task.recurrence] ?? 'No se repite') : 'No se repite'
  )
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [newSubtask, setNewSubtask] = useState('')
  const [saving, setSaving] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(false)

  useEffect(() => { if (creating) titleRef.current?.focus() }, [creating])

  // Sync reminder date/time when sameDay is active and due date changes
  useEffect(() => {
    if (!sameDay) return
    const dueDate = dueDateType === 'hoy' ? today()
      : dueDateType === 'manana' ? tomorrow()
      : dueDateType === 'custom' ? (customDate || null)
      : null
    if (dueDate) {
      setReminderDate(dueDate)
      setReminderTime(t => t || '09:00')
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sameDay, dueDateType, customDate])

  // Auto-save when any field changes (debounced, edit mode only)
  useEffect(() => {
    if (!mountedRef.current) { mountedRef.current = true; return }
    if (creating || !task || !title.trim()) return
    const payload = buildPayload()
    const id = setTimeout(() => { onUpdate(task.id, payload) }, 600)
    return () => clearTimeout(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, label, dueDateType, customDate, reminderDate, reminderTime, dayBefore, recurrence, notes])

  function buildPayload() {
    let due_date: string | null = null
    if (dueDateType === 'hoy') due_date = today()
    else if (dueDateType === 'manana') due_date = tomorrow()
    else if (dueDateType === 'custom') due_date = customDate || null

    let reminder_at: string | null = null
    if (reminderTime) {
      const base = reminderDate || due_date || today()
      reminder_at = `${base}T${reminderTime}:00`
    }

    return {
      title: title.trim(),
      notes: notes.trim() || null,
      label,
      is_event: false,
      due_date,
      reminder_at,
      remind_day_before: dayBefore,
      recurrence: RECURRENCE_MAP[recurrence] ?? null,
    }
  }

  async function handleSave() {
    if (!title.trim()) return
    setSaving(true)
    try {
      if (creating) await onSave(buildPayload(), pendingShare.map(p => p.email))
      else if (task) { await onUpdate(task.id, buildPayload()); onClose() }
    } finally { setSaving(false) }
  }

  async function handleAddSubtask(e: React.KeyboardEvent) {
    if (e.key !== 'Enter' || !newSubtask.trim() || !task) return
    await onAddSubtask(task.id, newSubtask.trim())
    setNewSubtask('')
  }

  const panelLabel = 'text-[11px] font-extrabold text-black/30 dark:text-white/30 uppercase tracking-widest mb-2'
  const panelInput = 'w-full text-[13px] bg-black/[0.04] dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-3 py-2 text-black/80 dark:text-white/80 placeholder-black/30 dark:placeholder-white/20 outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors'

  return (
    <div className="flex flex-col bg-white dark:bg-(--surface-1) rounded-t-2xl lg:rounded-none border-t border-black/[0.06] dark:border-white/[0.08] lg:border-t-0 lg:border-l lg:h-full lg:w-80 lg:min-w-[300px] max-h-[88dvh] lg:max-h-none" style={{ fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
        <span className="text-[14px] font-bold text-black/80 dark:text-white/80">{creating ? 'Nueva tarea' : 'Editar tarea'}</span>
        <div className="flex gap-1">
          {!creating && task && task.is_owner && (
            <button onClick={() => onDelete(task.id)} className="p-1.5 rounded-lg text-red-500 dark:text-red-400 hover:bg-red-500/10 transition-colors">
              <Trash2 size={15} />
            </button>
          )}
          <button onClick={onClose} className="p-1.5 rounded-lg text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Title */}
        <input
          ref={titleRef}
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Nombre de la tarea"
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

        {/* Due date */}
        <div>
          <p className={panelLabel}>Fecha</p>
          <div className="flex gap-1.5 mb-2">
            {(['hoy', 'manana', 'none'] as const).map(t => (
              <button
                key={t}
                onClick={() => setDueDateType(t)}
                className={cn(
                  'text-xs px-3 py-1.5 rounded-lg border transition-all',
                  dueDateType === t
                    ? 'bg-black/[0.07] dark:bg-white/10 border-black/30 dark:border-white/30 text-black dark:text-white'
                    : 'border-black/10 dark:border-white/10 text-black/40 dark:text-white/40 hover:border-black/20 dark:hover:border-white/20 hover:text-black/60 dark:hover:text-white/60'
                )}
              >
                {t === 'hoy' ? 'Hoy' : t === 'manana' ? 'Mañana' : 'Sin fecha'}
              </button>
            ))}
            <button
              onClick={() => setDueDateType('custom')}
              className={cn(
                'text-xs px-3 py-1.5 rounded-lg border transition-all flex items-center',
                dueDateType === 'custom'
                  ? 'bg-black/[0.07] dark:bg-white/10 border-black/30 dark:border-white/30 text-black dark:text-white'
                  : 'border-black/10 dark:border-white/10 text-black/40 dark:text-white/40 hover:border-black/20 dark:hover:border-white/20 hover:text-black/60 dark:hover:text-white/60'
              )}
            >
              <Calendar size={12} />
            </button>
          </div>
          {dueDateType === 'custom' && (
            <DateInput value={customDate} onChange={setCustomDate} />
          )}
        </div>

        {/* Reminder */}
        <div>
          <p className={panelLabel}>Recordatorio</p>

          {/* Same-day toggle */}
          <label className="flex items-center gap-2 mb-2.5 cursor-pointer">
            <div
              onClick={() => {
                if (!sameDay) {
                  const dueDate = dueDateType === 'hoy' ? today()
                    : dueDateType === 'manana' ? tomorrow()
                    : dueDateType === 'custom' ? (customDate || null)
                    : null
                  if (dueDate) {
                    setReminderDate(dueDate)
                    setReminderTime(t => t || '09:00')
                  }
                }
                setSameDay(b => !b)
              }}
              className={cn('w-8 h-4 rounded-full transition-colors relative cursor-pointer flex-shrink-0', sameDay ? 'bg-neutral-800 dark:bg-neutral-500' : 'bg-black/10 dark:bg-white/10')}
            >
              <div className={cn('absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all', sameDay ? 'left-4' : 'left-0.5')} />
            </div>
            <span className="text-xs text-black/50 dark:text-white/50">Recordatorio el mismo día</span>
          </label>

          <div className="flex gap-2">
            {sameDay ? (
              <div className="flex-1 flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-black/[0.04] dark:bg-white/5 border border-black/10 dark:border-white/10 text-black/40 dark:text-white/40">
                <AlarmClock size={12} />
                <span>{reminderDate ? reminderDate.split('-').reverse().join('/') : 'Elige una fecha a la tarea'}</span>
              </div>
            ) : (
              <DateInput
                value={reminderDate}
                onChange={setReminderDate}
                className="flex-1"
                inputClassName="text-xs py-2"
              />
            )}
            <input
              type="time"
              value={reminderTime}
              onChange={e => setReminderTime(e.target.value)}
              className="w-24 text-xs bg-black/[0.04] dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-lg px-3 py-2 text-black/80 dark:text-white/80 outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors"
            />
          </div>

          {reminderTime && (
            <label className="flex items-center gap-2 mt-2 cursor-pointer">
              <div
                onClick={() => setDayBefore(b => !b)}
                className={cn('w-8 h-4 rounded-full transition-colors relative cursor-pointer', dayBefore ? 'bg-neutral-800 dark:bg-neutral-500' : 'bg-black/10 dark:bg-white/10')}
              >
                <div className={cn('absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all', dayBefore ? 'left-4' : 'left-0.5')} />
              </div>
              <span className="text-xs text-black/50 dark:text-white/50">Avisar un día antes</span>
            </label>
          )}
        </div>

        {/* Recurrence */}
        <div>
          <p className={panelLabel}>Repetir</p>
          <CustomSelect
            value={recurrence}
            onChange={setRecurrence}
            options={RECURRENCE_OPTIONS}
          />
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
          resourceId={creating ? undefined : task?.id}
          isOwner={task?.is_owner ?? true}
          ownerName={task?.owner_name}
          sharedWith={task?.shared_with ?? []}
          pending={pendingShare}
          onPendingChange={setPendingShare}
          meId={meId}
          onSharedChange={sw => task && onSharedChange(task.id, sw)}
          onLeft={() => task && onLeft(task.id)}
        />

        {/* Subtasks */}
        {!creating && task && (
          <div>
            <p className={panelLabel}>
              Subtareas{task.subtasks.length > 0 && ` ${task.subtasks.filter(s => s.is_completed).length}/${task.subtasks.length}`}
            </p>
            <div className="space-y-1 mb-2">
              {task.subtasks.map(sub => (
                <div key={sub.id} className="flex items-center gap-2 group">
                  <button
                    onClick={() => onToggleSubtask(task.id, sub.id, !sub.is_completed)}
                    className={cn(
                      'w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-all',
                      sub.is_completed ? 'bg-neutral-800 border-neutral-800 dark:bg-white dark:border-white' : 'border-black/20 dark:border-white/20 hover:border-black/50 dark:hover:border-white/50'
                    )}
                  >
                    {sub.is_completed && <Check size={10} className="text-white dark:text-black" />}
                  </button>
                  <span className={cn('text-xs flex-1', sub.is_completed ? 'line-through text-black/30 dark:text-white/30' : 'text-black/70 dark:text-white/70')}>
                    {sub.title}
                  </span>
                  <button
                    onClick={() => onDeleteSubtask(task.id, sub.id)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 text-black/30 dark:text-white/30 hover:text-red-500 dark:hover:text-red-400 transition-all"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
            </div>
            <input
              value={newSubtask}
              onChange={e => setNewSubtask(e.target.value)}
              onKeyDown={handleAddSubtask}
              placeholder="Agregar una tarea..."
              className="w-full text-xs bg-transparent text-black/60 dark:text-white/60 placeholder-black/20 dark:placeholder-white/20 outline-none border-b border-black/10 dark:border-white/10 pb-1 focus:border-black/40 dark:focus:border-white/40"
            />
          </div>
        )}
      </div>

      {/* Save */}
      <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08]">
        <button
          onClick={handleSave}
          disabled={!title.trim() || saving}
          className="w-full py-2.5 rounded-xl bg-black dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-black text-sm font-medium transition-colors"
        >
          {saving ? 'Guardando...' : creating ? 'Crear tarea' : 'Guardar cambios'}
        </button>
      </div>
    </div>
  )
}

// ── Task Row ──────────────────────────────────────────────────────────────────

function TaskRow({ task, onToggle, onStar, onClick, isOverdue, isPast }: {
  task: Task; onToggle: () => void; onStar: () => void; onClick: () => void;
  isOverdue?: boolean; isPast?: boolean;
}) {
  const subtasksDone = task.subtasks.filter(s => s.is_completed).length
  const subtasksTotal = task.subtasks.length
  const accentColor = task.label ? LABEL_HEX[task.label] : undefined
  const highlighted = (isOverdue || isPast) && !task.is_completed

  return (
    <div
      className={cn(
        'glass flex items-center gap-3 px-4 py-3 rounded-xl border-y border-r border-l-4 cursor-pointer group transition-all duration-200',
        task.is_completed
          ? 'bg-black/[0.02] dark:bg-white/[0.02] border-black/[0.04] dark:border-white/[0.04] opacity-55 shadow-none'
          : highlighted
            ? 'bg-red-500/[0.04] dark:bg-red-500/[0.06] border-red-400/25 shadow-[0_2px_8px_rgba(239,68,68,0.08)] hover:shadow-[0_4px_16px_rgba(239,68,68,0.14)] hover:-translate-y-px'
            : 'hover:-translate-y-px'
      )}
      style={{ borderLeftColor: highlighted ? '#ef4444' : (accentColor ?? 'transparent') }}
      onClick={onClick}
    >
      <button
        onClick={e => { e.stopPropagation(); onToggle() }}
        className={cn(
          'w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all',
          task.is_completed ? 'bg-neutral-800 border-neutral-800 dark:bg-white dark:border-white' : 'border-black/25 dark:border-white/25 hover:border-black/60 dark:hover:border-white/60'
        )}
      >
        {task.is_completed && <Check size={11} className="text-white dark:text-black" />}
      </button>

      <div className="flex-1 min-w-0">
        <p className={cn('text-[15px] font-bold truncate', task.is_completed ? 'line-through text-black/30 dark:text-white/40' : 'text-black/90 dark:text-white/90')}>
          {task.title}
        </p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {task.label && (
            <span className={cn('text-[11.5px] px-1.5 py-0.5 rounded border font-extrabold', LABEL_COLORS[task.label] ?? 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 text-black/40 dark:text-white/40')}>
              {task.label}
            </span>
          )}
          {task.reminder_at && (
            <span className={cn('flex items-center gap-1 text-[12px] font-bold', isOverdue ? 'text-red-500' : 'text-black/40 dark:text-white/35')}>
              <AlarmClock size={11} />
              {localTimeFromISO(task.reminder_at)}
            </span>
          )}
          {subtasksTotal > 0 && (
            <span className="flex items-center gap-1 text-[12px] font-bold text-black/40 dark:text-white/35">
              <Check size={11} />
              {subtasksDone}/{subtasksTotal}
            </span>
          )}
          {task.notes && (
            <FileText size={11} className="text-black/30 dark:text-white/25" />
          )}
          {task.recurrence && (
            <RotateCcw size={11} className="text-black/30 dark:text-white/25" />
          )}
          {(!task.is_owner || task.shared_with.length > 0) && (
            <span className="flex items-center gap-1 text-[12px] font-bold text-black/40 dark:text-white/35">
              <Users size={11} />
              {task.is_owner ? task.shared_with.length : `de ${task.owner_name ?? 'alguien'}`}
            </span>
          )}
        </div>
      </div>

      <button
        onClick={e => { e.stopPropagation(); onStar() }}
        className={cn('flex-shrink-0 transition-colors', task.is_starred ? 'text-amber-400' : 'text-black/20 dark:text-white/25 hover:text-amber-400')}
      >
        <Star size={14} fill={task.is_starred ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ToDoPage() {
  const [me, setMe] = useState<User | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterLabel, setFilterLabel] = useState<string | null>(null)
  const hiddenLabels = useHiddenOptions(HIDE_KEY)
  const [sortBy, setSortBy] = useState('fecha')
  const [panelTask, setPanelTask] = useState<Task | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [creating, setCreating] = useState(false)

  useEffect(() => { getMe().then(setMe).catch(() => {}) }, [])

  const load = useCallback(async () => {
    try {
      const data = await getTasks({ is_event: false, label: filterLabel ?? undefined, search: search || undefined })
      setTasks(data)
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [filterLabel, search])

  useEffect(() => { load() }, [load])

  // ?open=<id> (from the assistant): open that item's panel once the list has loaded
  const openedRef = useRef(false)
  useEffect(() => {
    if (openedRef.current || tasks.length === 0) return
    const id = new URLSearchParams(window.location.search).get('open')
    const item = id ? tasks.find(t => t.id === id) : undefined
    if (item) { openedRef.current = true; openEdit(item) }
  }, [tasks])

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new') === '1') {
      setPanelTask(null); setCreating(true); setPanelOpen(true)
    }
  }, [])

  const todayTasks = tasks.filter(t => t.due_date === today())
  const { pct, offset, circ, r } = progressRing(todayTasks)

  function openCreate() { setPanelTask(null); setCreating(true); setPanelOpen(true) }
  function openEdit(t: Task) { setPanelTask(t); setCreating(false); setPanelOpen(true) }
  function closePanel() { setPanelOpen(false); setPanelTask(null) }

  async function handleSave(data: Parameters<typeof createTask>[0], shareEmails: string[]) {
    const created = await createTask(data)
    for (const email of shareEmails) {
      try { await shareResource('task', created.id, email) } catch { /* the item exists; sharing can be retried from its panel */ }
    }
    await load(); closePanel()
  }

  function handleSharedChange(id: string, sharedWith: SharedUser[]) {
    setTasks(ts => ts.map(t => t.id === id ? { ...t, shared_with: sharedWith } : t))
    setPanelTask(p => p && p.id === id ? { ...p, shared_with: sharedWith } : p)
  }

  function handleLeft(id: string) {
    setTasks(ts => ts.filter(t => t.id !== id))
    closePanel()
  }

  async function handleUpdate(id: string, data: Parameters<typeof updateTask>[1]) {
    const updated = await updateTask(id, data)
    setTasks(ts => ts.map(t => t.id === id ? updated : t))
    setPanelTask(updated)
  }

  async function handleDelete(id: string) {
    await deleteTask(id); await load(); closePanel()
  }

  async function handleToggle(id: string) {
    const original = tasks.find(t => t.id === id)
    const updated = await toggleTaskComplete(id)
    if (updated.is_completed) {
      // Non-recurring: show check animation then remove
      setTasks(ts => ts.map(t => t.id === id ? updated : t))
      if (panelTask?.id === id) { setPanelTask(updated); setTimeout(closePanel, 400) }
      setTimeout(() => setTasks(ts => ts.filter(t => t.id !== id)), 400)
    } else if (original && !original.is_completed && updated.due_date !== original.due_date) {
      // Recurring task advanced: briefly show check then settle at new date
      setTasks(ts => ts.map(t => t.id === id ? { ...updated, is_completed: true } : t))
      if (panelTask?.id === id) setPanelTask({ ...updated, is_completed: true })
      setTimeout(() => {
        setTasks(ts => ts.map(t => t.id === id ? updated : t))
        if (panelTask?.id === id) setPanelTask(updated)
      }, 600)
    } else {
      setTasks(ts => ts.map(t => t.id === id ? updated : t))
      if (panelTask?.id === id) setPanelTask(updated)
    }
  }

  async function handleStar(id: string, current: boolean) {
    const updated = await updateTask(id, { is_starred: !current })
    setTasks(ts => ts.map(t => t.id === id ? updated : t))
  }

  async function refreshAndSync(taskId: string) {
    const all = await getTasks({ is_event: false, label: filterLabel ?? undefined, search: search || undefined })
    setTasks(all)
    const found = all.find(t => t.id === taskId)
    if (found) setPanelTask({ ...found })
  }

  async function handleAddSubtask(taskId: string, title: string) {
    await createSubtask(taskId, title)
    await refreshAndSync(taskId)
  }

  async function handleToggleSubtask(taskId: string, subId: string, done: boolean) {
    await updateSubtask(taskId, subId, { is_completed: done })
    await refreshAndSync(taskId)
  }

  async function handleDeleteSubtask(taskId: string, subId: string) {
    await deleteSubtask(taskId, subId)
    await refreshAndSync(taskId)
  }

  const sorted = [...tasks].sort((a, b) => {
    if (sortBy === 'nombre') return a.title.localeCompare(b.title)
    if (sortBy === 'estrella') return Number(b.is_starred) - Number(a.is_starred)
    if (!a.due_date && !b.due_date) return 0
    if (!a.due_date) return 1
    if (!b.due_date) return -1
    return a.due_date.localeCompare(b.due_date)
  })

  const pending = todayTasks.filter(t => !t.is_completed).length
  const dateLabel = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()
  const groups = groupTasks(sorted)

  return (
    <AppLayout>
      <div className="flex h-full">
        {/* Main */}
        <div className="flex-1 min-w-0 overflow-y-auto px-4 py-6 lg:px-8 bg-[radial-gradient(ellipse_80%_50%_at_60%_-10%,rgba(0,0,0,0.03),transparent)] dark:bg-[radial-gradient(ellipse_80%_50%_at_60%_-10%,rgba(255,255,255,0.05),transparent)]">
          {/* Hero */}
          <div className="flex gap-4 mb-6">
            <div className="flex-1 rounded-2xl bg-gradient-to-br from-neutral-800 to-neutral-950 dark:from-white/[0.14] dark:to-white/[0.04] border border-black/10 dark:border-white/10 p-5 flex items-center justify-between shadow-[0_8px_32px_rgba(0,0,0,0.25)]">
              <div>
                <p className="text-[12px] font-bold text-white/60 uppercase tracking-widest mb-1">{dateLabel}</p>
                <h1 className="text-[25px] font-extrabold text-white leading-tight">¡Vamos, {me?.full_name?.split(' ')[0] ?? ''}! 👍</h1>
                <p className="text-[15px] font-semibold text-white/60 mt-1">
                  {pending === 0 ? 'Todas las tareas de hoy completadas 🎉' : `Te quedan ${pending} tareas para hoy`}
                </p>
              </div>
              <div className="relative flex-shrink-0">
                <svg width={72} height={72} className="-rotate-90">
                  <circle cx={36} cy={36} r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={5} />
                  <circle cx={36} cy={36} r={r} fill="none" stroke="white" strokeWidth={5}
                    strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" className="transition-all duration-700" />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-white text-[21px] font-extrabold">{pct}%</span>
              </div>
            </div>
            <button
              onClick={openCreate}
              className="w-20 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-all flex flex-col items-center justify-center gap-1.5 text-black/50 dark:text-white/60 hover:text-black dark:hover:text-white"
            >
              <Plus size={20} />
              <span className="text-xs">Nueva</span>
            </button>
          </div>

          {/* Search + sort */}
          <div className="flex gap-3 mb-4">
            <div className="flex-1 relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-black/30 dark:text-white/30" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar tareas..."
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 text-sm text-black dark:text-white placeholder-black/30 dark:placeholder-white/30 outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors"
              />
            </div>
            <div className="w-40">
              <CustomSelect value={sortBy} onChange={setSortBy} options={SORT_OPTIONS} />
            </div>
          </div>

          {/* Label filters */}
          <div className="flex gap-2 mb-6 flex-wrap">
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
          </div>

          {/* Task list */}
          {loading ? (
            <div className="flex items-center justify-center h-40 text-black/30 dark:text-white/30 text-sm">Cargando...</div>
          ) : groups.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-3 text-black/30 dark:text-white/30">
              <CheckSquare size={32} strokeWidth={1.5} />
              <p className="text-sm">Sin tareas. ¡Crea una!</p>
            </div>
          ) : (
            <div className="space-y-6">
              {groups.map(({ label, tasks: gt }) => (
                <div key={label}>
                  <p className={cn(
                    'text-[13px] font-extrabold uppercase tracking-widest mb-2',
                    label === 'Pasados' ? 'text-red-500/70' : 'text-black/30 dark:text-white/30'
                  )}>{label}</p>
                  <div className="space-y-1.5">
                    {gt.map(t => {
                      const now = new Date()
                      const isOverdue = label === 'Hoy' && !!t.reminder_at && new Date(t.reminder_at) < now && !t.is_completed
                      const isPast = label === 'Pasados'
                      return (
                        <TaskRow
                          key={t.id}
                          task={t}
                          onToggle={() => handleToggle(t.id)}
                          onStar={() => handleStar(t.id, t.is_starred)}
                          onClick={() => openEdit(t)}
                          isOverdue={isOverdue}
                          isPast={isPast}
                        />
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right panel: bottom sheet on mobile, side panel on desktop */}
        {panelOpen && (
          <>
            <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={closePanel} />
            <div className="fixed inset-x-0 bottom-0 z-50 lg:static lg:z-auto lg:inset-auto">
              <TaskPanel
                key={panelTask?.id ?? 'new'}
                task={panelTask}
                creating={creating}
                onClose={closePanel}
                onSave={handleSave}
                meId={me?.id}
                onSharedChange={handleSharedChange}
                onLeft={handleLeft}
                onUpdate={handleUpdate}
                onDelete={handleDelete}
                onAddSubtask={handleAddSubtask}
                onToggleSubtask={handleToggleSubtask}
                onDeleteSubtask={handleDeleteSubtask}
              />
            </div>
          </>
        )}
      </div>
    </AppLayout>
  )
}

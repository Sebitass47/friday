'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import AppLayout from '@/components/layout/AppLayout'
import {
  getProjection, getAccounts, getTasks, getNotes, getHabits, toggleHabitLog, getMe, toggleTaskComplete,
  getExpenses, getIncomes, getMonthlyIncome, getLists, getStats,
} from '@/lib/api'
import type {
  MonthProjection, Account, Task, Note, Habit, User, Expense, Income, UserList, Stats,
} from '@/lib/types'
import {
  DollarSign, CheckSquare, Check, CalendarDays, StickyNote,
  CreditCard, Clock, ChevronRight, Target, ChevronLeft, ListChecks, BarChart3,
} from 'lucide-react'
import HabitsWeekTable from '@/components/HabitsWeekTable'
import CycleSummaryCard from '@/components/CycleSummaryCard'
import DigestControls from '@/components/DigestControls'
import Landing from '@/components/landing/Landing'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function useIsDark() {
  const [isDark, setIsDark] = useState(true)
  useEffect(() => {
    const check = () => setIsDark(document.documentElement.classList.contains('dark'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return isDark
}

function safe(n: unknown): number {
  const v = Number(n ?? 0)
  return isNaN(v) || !isFinite(v) ? 0 : v
}

function fmt(n: unknown) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', maximumFractionDigits: 0,
  }).format(safe(n))
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

function longDate() {
  return new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
}

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function relDay(dateStr: string) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr + 'T00:00:00')
  const d = Math.round((target.getTime() - today.getTime()) / 86400000)
  if (d === 0) return 'Hoy'
  if (d === 1) return 'Mañana'
  return ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][target.getDay()]
}

// ─── GCard ────────────────────────────────────────────────────────────────────

function GCard({ children, className = '' }: { children: React.ReactNode; className?: string; isDark?: boolean }) {
  return (
    <div className={`glass rounded-2xl p-4 sm:p-5 ${className}`}>
      {children}
    </div>
  )
}

function SectionTitle({ icon, label, count, isDark }: { icon: React.ReactNode; label: string; count?: number; isDark: boolean }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <span style={{ color: isDark ? 'rgba(255,255,255,0.35)' : '#9ca3af' }}>{icon}</span>
      <span className="text-xs font-bold uppercase tracking-widest" style={{ color: isDark ? 'rgba(255,255,255,0.35)' : '#9ca3af' }}>{label}</span>
      {count !== undefined && count > 0 && (
        <span
          className="ml-auto text-xs font-semibold px-2 py-0.5 rounded-full"
          style={{ background: isDark ? 'rgba(255,255,255,0.07)' : '#f3f4f6', color: isDark ? 'rgba(255,255,255,0.5)' : '#6b7280' }}
        >{count}</span>
      )}
    </div>
  )
}

// ─── Spending bar chart ───────────────────────────────────────────────────────

// ─── Note card colors ──────────────────────────────────────────────────────────

const NOTE_BG_DARK: Record<string, string> = {
  default: 'rgba(255,255,255,0.04)', rojo: 'rgba(120,15,15,0.5)',
  verde: 'rgba(10,65,58,0.5)', amarillo: 'rgba(85,72,0,0.5)',
  morado: 'rgba(62,22,110,0.5)', azul: 'rgba(14,36,92,0.5)', rosa: 'rgba(102,16,66,0.5)',
}
const NOTE_BG_LIGHT: Record<string, string> = {
  default: '#f9fafb', rojo: '#fee2e2', verde: '#ccfbf1',
  amarillo: '#fef9c3', morado: '#f3e8ff', azul: '#dbeafe', rosa: '#fce7f3',
}
const LABEL_COLORS: Record<string, { dark: string; light: string }> = {
  Trabajo:  { dark: '#2DD4BF', light: '#0d9488' },
  Personal: { dark: '#C084FC', light: '#7c3aed' },
  Hogar:    { dark: '#4ADE80', light: '#16a34a' },
  Finanzas: { dark: '#FBBF24', light: '#b45309' },
  Ideas:    { dark: '#FB7185', light: '#e11d48' },
}

// ─── Page ─────────────────────────────────────────────────────────────────────

// ─── Progress strip (links to /estadisticas) ──────────────────────────────────

function ProgressStrip({ stats, isDark, onOpen }: { stats: Stats; isDark: boolean; onOpen: () => void }) {
  const { habits, reminders, lists, finance } = stats
  const delta = finance?.spent_vs_prev_pct ?? null
  const money = (n: number) => `$${Math.round(n).toLocaleString('es-MX')}`
  const items: { label: string; value: string; sub: string; color?: string }[] = []
  if (habits) {
    items.push({ label: 'Racha de hábitos', value: `🔥 ${habits.streak_days}`, sub: `${habits.streak_days === 1 ? 'día' : 'días'} seguidos con al menos un hábito` })
    items.push({ label: 'Hábitos cumplidos · 30 días', value: `${habits.month_pct}%`, sub: `de lo programado · ${habits.week_pct}% esta semana` })
  }
  const rTotal = reminders.week.done + reminders.week.missed
  items.push({
    label: 'Recordatorios cumplidos · semana',
    value: rTotal === 0 ? '—' : `${reminders.week.done} de ${rTotal}`,
    sub: rTotal === 0 ? 'ninguno vencido esta semana' : reminders.week.missed === 0 ? '¡todos cumplidos!' : `${reminders.week.missed} sin cumplir`,
    color: reminders.week.done > 0 ? 'var(--pos)' : undefined,
  })
  items.push({ label: 'Tachado en listas · semana', value: `${lists.checked_week}`, sub: `${lists.pending_items} elementos pendientes` })
  if (finance) {
    items.push({
      label: 'Gastado este ciclo',
      value: money(finance.spent_current),
      sub: finance.spent_prev_same_point > 0
        ? `${money(finance.spent_prev_same_point)} el ciclo pasado a esta fecha${delta !== null ? ` (${delta > 0 ? '+' : ''}${delta}%)` : ''}`
        : 'sin ciclo anterior para comparar',
      color: delta === null ? undefined : delta > 0 ? 'var(--neg)' : 'var(--pos)',
    })
  }

  return (
    <GCard isDark={isDark} className="sm:col-span-2 xl:col-span-12 xl:order-[99]">
      <div className="flex items-center justify-between mb-3">
        <SectionTitle isDark={isDark} icon={<BarChart3 size={14} />} label="Tu progreso" />
        <button onClick={onOpen} className="text-xs flex items-center gap-1 hover:opacity-70 transition-colors" style={{ color: isDark ? 'rgba(255,255,255,0.4)' : '#6b7280' }}>
          Ver estadísticas <ChevronRight size={10} />
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-flow-col lg:auto-cols-fr gap-4 sm:gap-6">
        {items.map(it => (
          <button key={it.label} onClick={onOpen} className="text-left">
            <p className="text-[11px]" style={{ color: isDark ? 'rgba(255,255,255,0.45)' : '#6b7280' }}>{it.label}</p>
            <p className="text-2xl font-semibold tabular-nums mt-0.5" style={{ color: it.color ?? (isDark ? '#fff' : '#111') }}>{it.value}</p>
            <p className="text-[11px]" style={{ color: isDark ? 'rgba(255,255,255,0.35)' : '#9ca3af' }}>{it.sub}</p>
          </button>
        ))}
      </div>
    </GCard>
  )
}

function HomePage() {
  const isDark = useIsDark()
  const router = useRouter()

  const [me, setMe] = useState<User | null>(null)
  const [currentCycle, setCurrentCycle] = useState<MonthProjection | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [lists, setLists] = useState<UserList[]>([])
  const [incomes, setIncomes] = useState<Income[]>([])
  const [cycleStartDay, setCycleStartDay] = useState<number | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [events, setEvents] = useState<Task[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [habits, setHabits] = useState<Habit[]>([])
  const [habitWeekStart, setHabitWeekStart] = useState<Date>(() => {
    const d = new Date(); const day = d.getDay(); const diff = day === 0 ? -6 : 1 - day
    const mon = new Date(d); mon.setDate(d.getDate() + diff); mon.setHours(0,0,0,0); return mon
  })
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasIncome, setHasIncome] = useState(true)

  const habitWeekISO = `${habitWeekStart.getFullYear()}-${String(habitWeekStart.getMonth()+1).padStart(2,'0')}-${String(habitWeekStart.getDate()).padStart(2,'0')}`

  useEffect(() => {
    getMe().then(setMe).catch(() => {})
    Promise.allSettled([
      getProjection(1),
      getAccounts(),
      getTasks({ is_event: false }),
      getTasks({ is_event: true }),
      getNotes(),
      getHabits(habitWeekISO),
      getExpenses(),
      getIncomes(),
      getMonthlyIncome(),
      getLists(),
      getStats(),
    ]).then(([proj, acc, tsk, evt, nts, hab, exp, inc, mi, lst, sts]) => {
      if (proj.status === 'fulfilled') {
        setCurrentCycle(proj.value.months[0] ?? null)
      } else {
        setHasIncome(false)
      }
      if (acc.status === 'fulfilled') setAccounts(acc.value)
      if (tsk.status === 'fulfilled') setTasks(tsk.value)
      if (evt.status === 'fulfilled') setEvents(evt.value)
      if (nts.status === 'fulfilled') setNotes(nts.value)
      if (hab.status === 'fulfilled') setHabits(hab.value)
      if (exp.status === 'fulfilled') setExpenses(exp.value)
      if (inc.status === 'fulfilled') setIncomes(inc.value)
      if (mi.status === 'fulfilled') setCycleStartDay(mi.value.cycle_start_day)
      if (lst.status === 'fulfilled') setLists(lst.value)
      if (sts.status === 'fulfilled') setStats(sts.value)
    }).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    getHabits(habitWeekISO).then(setHabits).catch(() => {})
  }, [habitWeekISO])

  function toggleHabit(habitId: string, dateISO: string) {
    setHabits(prev => prev.map(h => {
      if (h.id !== habitId) return h
      const done = h.completed_dates.includes(dateISO)
      const completed_dates = done ? h.completed_dates.filter(d => d !== dateISO) : [...h.completed_dates, dateISO]
      const weekDays = Array.from({length:7},(_,i)=>{ const d=new Date(habitWeekStart); d.setDate(d.getDate()+i); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })
      const sched = weekDays.filter((_,i)=>h.days.includes(i)); return { ...h, completed_dates, week_percentage: sched.length ? Math.round((sched.filter(d=>completed_dates.includes(d)).length/sched.length)*100) : 0 }
    }))
    toggleHabitLog(habitId, dateISO).catch(() => getHabits(habitWeekISO).then(setHabits))
  }

  function toggleTask(task: Task) {
    const set = (done: boolean) => setTasks(prev => prev.map(t => t.id === task.id ? { ...t, is_completed: done } : t))
    set(!task.is_completed)
    toggleTaskComplete(task.id).catch(() => set(task.is_completed))
  }

  // ── Derived values from projection ────────────────────────────────────────

  const cycleHasIncome = hasIncome && currentCycle !== null

  const now = new Date()
  const thisMonth = now.getMonth()
  const thisYear = now.getFullYear()

  // Point incomes that count toward "disponible": no account (e.g. deleted) or a checking account, never savings
  const countedIncomes = incomes.filter(i => {
    if (!i.account_id) return true
    return accounts.find(a => a.id === i.account_id)?.account_type === 'checking'
  })

  const upcomingPayments = useMemo(() => {
    return accounts
      .filter(a => a.account_type === 'credit_card' && a.payment_day != null)
      .map(a => {
        const payDay = a.payment_day!
        const today = new Date(); today.setHours(0, 0, 0, 0)
        const thisM = new Date(thisYear, thisMonth, payDay)
        const nextM = new Date(thisYear, thisMonth + 1, payDay)
        const target = thisM >= today ? thisM : nextM
        const days = Math.round((target.getTime() - today.getTime()) / 86400000)
        return { account: a, days }
      })
      .filter(p => p.days >= 0 && p.days <= 7)
      .sort((a, b) => a.days - b.days)
  }, [accounts, thisMonth, thisYear])

  // Ones ticked here stay in the list (struck through) until reload, so a mistap can be undone
  const todayTasks = useMemo(() =>
    tasks.filter(t => t.due_date === todayISO()),
    [tasks]
  )
  const pendingCount = todayTasks.filter(t => !t.is_completed).length

  const upcomingEvents = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const in7 = new Date(today); in7.setDate(in7.getDate() + 7)
    return events
      .filter(e => {
        if (!e.due_date) return false
        // multi-day events stay listed while they are still going on
        const start = new Date(e.due_date + 'T00:00:00')
        const end = new Date((e.end_date ?? e.due_date) + 'T00:00:00')
        return end >= today && start <= in7
      })
      .sort((a, b) => {
        const aKey = (a.due_date ?? '') + (a.due_time ?? '99:99')
        const bKey = (b.due_date ?? '') + (b.due_time ?? '99:99')
        return aKey.localeCompare(bKey)
      })
  }, [events])

  const recentNotes = useMemo(() => {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 7)
    return notes.filter(n => new Date(n.created_at) >= cutoff)
  }, [notes])

  // Desktop layout: the second row splits evenly between whichever of Hábitos / Listas / Notas exist
  const showHabits = loading || habits.length > 0
  const showLists = !loading && lists.length > 0
  const showNotes = !loading && recentNotes.length > 0
  const row2Count = Number(showHabits) + Number(showLists) + Number(showNotes)
  const row2Span = row2Count === 3 ? 'xl:col-span-4' : row2Count === 2 ? 'xl:col-span-6' : 'xl:col-span-12'
  // With notes the order is Listas · Hábitos · Notas; otherwise Hábitos · Listas
  const habitsOrder = showNotes ? 'xl:order-5' : 'xl:order-4'
  const listsOrder = showNotes ? 'xl:order-4' : 'xl:order-5'

  // ── Styles ─────────────────────────────────────────────────────────────────

  const txt = (opacity = 1) => isDark ? `rgba(255,255,255,${opacity})` : `rgba(0,0,0,${opacity * 0.87})`
  const txtMuted = isDark ? 'rgba(255,255,255,0.4)' : '#6b7280'
  const shimmer = `animate-pulse rounded-xl h-5 ${isDark ? 'bg-white/[0.07]' : 'bg-gray-200'}`

  return (
    <AppLayout>
      <div className="max-w-4xl xl:max-w-[1600px] mx-auto pb-28 space-y-4 sm:space-y-5">

        {/* Header */}
        <div className="pt-1 pb-0.5 flex items-start justify-between gap-3">
          <div>
            <p className="text-sm capitalize" style={{ color: txtMuted }}>{longDate()}</p>
            <h1 className="text-2xl sm:text-3xl font-bold mt-0.5" style={{ color: txt(1) }}>
              {greeting()},{' '}
              <span style={{ background: 'linear-gradient(135deg, var(--brand-from), var(--brand-to))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                {me?.full_name?.split(' ')[0] ?? ''}
              </span>{' '}👋
            </h1>
          </div>
          <DigestControls />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-4 sm:gap-5">

        {/* ── Finance card ──────────────────────────────────────────────────── */}
        <div className="sm:col-span-2 xl:col-span-6 xl:order-2 [&>*]:h-full">
        {loading ? (
          <GCard isDark={isDark}>
            <SectionTitle isDark={isDark} icon={<DollarSign size={14} />} label="Finanzas del mes" />
            <div className="space-y-3">
              <div className={`${shimmer} h-9 w-44`} />
              <div className="flex gap-3">
                <div className={`${shimmer} flex-1`} />
                <div className={`${shimmer} flex-1`} />
                <div className={`${shimmer} flex-1`} />
              </div>
              <div className={`${shimmer} h-2.5 w-full`} />
            </div>
          </GCard>
        ) : cycleHasIncome && currentCycle ? (
          <CycleSummaryCard
            cycle={currentCycle}
            cycleStartDay={cycleStartDay}
            expenses={expenses}
            countedIncomes={countedIncomes}
            variableIncomes={countedIncomes.filter(i => i.date >= currentCycle.cycle_start && i.date <= todayISO())}
            onEditIncome={() => router.push('/dashboard')}
            upcomingPayments={upcomingPayments.map(p => ({ id: p.account.id, name: p.account.name, days: p.days }))}
            splitOnWide
            glass
          />
        ) : (
          <GCard isDark={isDark}>
            <SectionTitle isDark={isDark} icon={<DollarSign size={14} />} label="Finanzas del mes" />
            <div className="text-center py-4">
              <p className="text-sm mb-3" style={{ color: txtMuted }}>No tienes ingreso mensual configurado</p>
              <button
                onClick={() => router.push('/dashboard')}
                className="text-xs px-4 py-2 rounded-xl font-medium text-white"
                style={{ background: 'var(--brand-solid)', color: 'var(--brand-on)' }}
              >
                Configurar en Finanzas
              </button>
            </div>
          </GCard>
        )}
        </div>

        {/* ── Tasks + Events ────────────────────────────────────────────────── */}
        {/* Tasks today */}
          <GCard isDark={isDark} className="xl:col-span-3 xl:order-1">
            <SectionTitle isDark={isDark} icon={<CheckSquare size={14} />} label="Recordatorios de hoy" count={pendingCount} />
            {loading ? (
              <div className="space-y-2">{[1,2,3].map(i => <div key={i} className={shimmer} />)}</div>
            ) : todayTasks.length === 0 ? (
              <p className="text-sm py-2" style={{ color: isDark ? 'rgba(255,255,255,0.25)' : '#d1d5db' }}>Sin tareas para hoy 🎉</p>
            ) : (
              <div className="space-y-2.5">
                {todayTasks.slice(0, 5).map(t => {
                  // a completed recurring task already moved to its next date: toggling again would complete that one
                  const locked = t.is_completed && !!t.recurrence && t.recurrence !== 'none'
                  return (
                  <div key={t.id} className="flex items-start gap-2.5 group">
                    {/* 36px touch target around the 18px circle */}
                    <button type="button" onClick={() => toggleTask(t)} disabled={locked}
                      aria-pressed={t.is_completed} aria-label={`${t.is_completed ? 'Desmarcar' : 'Completar'} ${t.title}`}
                      className="-m-2 p-2 flex-shrink-0">
                      <span className="w-[18px] h-[18px] rounded-full border flex items-center justify-center transition-colors"
                        style={{ borderColor: t.is_completed ? 'var(--pos)' : isDark ? 'rgba(255,255,255,0.3)' : '#d1d5db' }}>
                        {t.is_completed && <Check size={11} style={{ color: 'var(--pos)' }} />}
                      </span>
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm truncate ${t.is_completed ? 'line-through' : ''}`} style={{ color: txt(t.is_completed ? 0.35 : 0.8) }}>{t.title}</p>
                      {t.label && <span className="text-[10px]" style={{ color: txtMuted }}>{t.label}</span>}
                    </div>
                    {t.due_time && (
                      <span className="text-[10px] flex items-center gap-0.5 flex-shrink-0" style={{ color: txtMuted }}>
                        <Clock size={9} />{t.due_time.slice(0, 5)}
                      </span>
                    )}
                  </div>
                  )
                })}
                {todayTasks.length > 5 && (
                  <button onClick={() => router.push('/recordatorios')}
                    className="text-xs flex items-center gap-1 transition-colors"
                    style={{ color: txtMuted }}>
                    +{todayTasks.length - 5} más <ChevronRight size={10} />
                  </button>
                )}
              </div>
            )}
            <button onClick={() => router.push('/recordatorios')}
              className="mt-4 text-xs flex items-center gap-1 transition-colors hover:opacity-70"
              style={{ color: txtMuted }}>
              Ver todas las tareas <ChevronRight size={10} />
            </button>
          </GCard>

          {/* Upcoming events */}
          <GCard isDark={isDark} className="xl:col-span-3 xl:order-3">
            <SectionTitle isDark={isDark} icon={<CalendarDays size={14} />} label="Próximos 7 días" count={upcomingEvents.length} />
            {loading ? (
              <div className="space-y-2">{[1,2,3].map(i => <div key={i} className={shimmer} />)}</div>
            ) : upcomingEvents.length === 0 ? (
              <p className="text-sm py-2" style={{ color: isDark ? 'rgba(255,255,255,0.25)' : '#d1d5db' }}>Agenda libre ✨</p>
            ) : (
              <div className="space-y-2.5">
                {upcomingEvents.slice(0, 5).map(e => (
                  <div key={e.id} className="flex items-center gap-3">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0"
                      style={{ background: 'var(--brand-soft)', color: 'var(--brand-text)' }}>
                      {e.due_date ? relDay(e.due_date < todayISO() ? todayISO() : e.due_date) : '—'}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate" style={{ color: txt(0.8) }}>{e.title}</p>
                      <span className="text-[10px] flex items-center gap-0.5" style={{ color: txtMuted }}>
                        <Clock size={9} />{e.end_date ? `Hasta el ${e.end_date.split('-').reverse().join('/')}` : e.due_time ? e.due_time.slice(0, 5) : 'Todo el día'}
                      </span>
                    </div>
                  </div>
                ))}
                {upcomingEvents.length > 5 && (
                  <button onClick={() => router.push('/events')}
                    className="text-xs flex items-center gap-1" style={{ color: txtMuted }}>
                    +{upcomingEvents.length - 5} más <ChevronRight size={10} />
                  </button>
                )}
              </div>
            )}
            <button onClick={() => router.push('/events')}
              className="mt-4 text-xs flex items-center gap-1 hover:opacity-70 transition-colors"
              style={{ color: txtMuted }}>
              Ver todos los eventos <ChevronRight size={10} />
            </button>
          </GCard>

        {/* ── Habits ───────────────────────────────────────────────────────── */}
        {showHabits && (() => {
          const MONTHS_ES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
          const weekDates = Array.from({length:7},(_,i)=>{ const d=new Date(habitWeekStart); d.setDate(d.getDate()+i); return d })
          const today = todayISO()
          const weekLabel = `${weekDates[0].getDate()} ${MONTHS_ES[weekDates[0].getMonth()]} – ${weekDates[6].getDate()} ${MONTHS_ES[weekDates[6].getMonth()]} ${weekDates[6].getFullYear()}`

          return (
            <GCard isDark={isDark} className={`overflow-hidden !p-0 sm:col-span-2 ${row2Span} ${habitsOrder}`}>
              <div className="flex items-center justify-between px-4 pt-4 pb-0 sm:px-5 sm:pt-5">
                <div className="flex items-center gap-2">
                  <SectionTitle isDark={isDark} icon={<Target size={14} />} label="Hábitos" count={habits.length || undefined} />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex gap-1">
                    <button onClick={() => setHabitWeekStart(w => { const d=new Date(w); d.setDate(d.getDate()-7); return d })}
                      className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                      style={{ background: isDark ? 'rgba(255,255,255,0.06)' : '#f3f4f6', color: isDark ? 'rgba(255,255,255,0.5)' : '#6b7280' }}>
                      <ChevronLeft size={13} />
                    </button>
                    <button onClick={() => setHabitWeekStart(w => { const d=new Date(w); d.setDate(d.getDate()+7); return d })}
                      className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                      style={{ background: isDark ? 'rgba(255,255,255,0.06)' : '#f3f4f6', color: isDark ? 'rgba(255,255,255,0.5)' : '#6b7280' }}>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                  <button onClick={() => router.push('/habitos')}
                    className="text-xs flex items-center gap-1 hover:opacity-70 transition-colors"
                    style={{ color: txtMuted }}>
                    Ver todos <ChevronRight size={10} />
                  </button>
                </div>
              </div>
              <p className="text-[10px] px-4 sm:px-5 mt-3 mb-1" style={{ color: txtMuted }}>{weekLabel}</p>

              <HabitsWeekTable
                habits={habits}
                weekDates={weekDates}
                today={today}
                loading={loading}
                onToggle={toggleHabit}
              />
            </GCard>
          )
        })()}

        {/* ── Recent lists ──────────────────────────────────────────────────── */}
        {showLists && (
          <GCard isDark={isDark} className={`sm:col-span-2 ${row2Span} ${listsOrder}`}>
            <SectionTitle isDark={isDark} icon={<ListChecks size={14} />} label="Listas" count={lists.length} />
            <div className="space-y-1">
              {lists.slice(0, 7).map((l, idx) => {
                const total = l.items.length
                const done = l.items.filter(i => i.is_done).length
                const pending = total - done
                return (
                  <button
                    key={l.id}
                    onClick={() => router.push(`/listas?open=${l.id}`)}
                    className={`w-full ${idx >= 5 ? 'hidden xl:flex' : 'flex'} items-center gap-3 px-2 py-2 rounded-xl text-left transition-colors`}
                    style={{ background: 'transparent' }}
                    onMouseEnter={e => (e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.05)' : '#f3f4f6')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <span className="w-9 h-9 rounded-xl flex items-center justify-center text-lg flex-shrink-0"
                      style={{ background: isDark ? 'rgba(255,255,255,0.06)' : '#f3f4f6' }}>{l.emoji}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold truncate" style={{ color: txt(0.9) }}>{l.name}</span>
                      <span className="block text-[11px]" style={{ color: txtMuted }}>
                        {total === 0 ? 'Vacía' : pending === 0 ? 'Completa' : `${pending} pendiente${pending !== 1 ? 's' : ''} de ${total}`}
                      </span>
                    </span>
                    <ChevronRight size={14} style={{ color: txtMuted }} />
                  </button>
                )
              })}
            </div>
            <button onClick={() => router.push('/listas')}
              className="mt-3 text-xs flex items-center gap-1 hover:opacity-70 transition-colors"
              style={{ color: txtMuted }}>
              Ver todas las listas <ChevronRight size={10} />
            </button>
          </GCard>
        )}

        {/* ── Recent notes ──────────────────────────────────────────────────── */}
        {showNotes && (
          <GCard isDark={isDark} className={`sm:col-span-2 ${row2Span} xl:order-6`}>
            <SectionTitle isDark={isDark} icon={<StickyNote size={14} />} label="Notas recientes" count={recentNotes.length} />
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-3 gap-2.5 sm:gap-3">
              {recentNotes.slice(0, 6).map(n => {
                const bg = isDark ? (NOTE_BG_DARK[n.color] ?? NOTE_BG_DARK.default) : (NOTE_BG_LIGHT[n.color] ?? NOTE_BG_LIGHT.default)
                const lc = LABEL_COLORS[n.label ?? '']
                return (
                  <button
                    key={n.id}
                    onClick={() => router.push('/notas')}
                    className="text-left rounded-xl p-3 transition-all duration-200 hover:-translate-y-0.5"
                    style={{
                      background: bg,
                      border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'}`,
                      boxShadow: isDark ? 'none' : '0 1px 4px rgba(0,0,0,0.05)',
                    }}
                  >
                    <p className="text-sm font-semibold line-clamp-2 mb-2" style={{ color: txt(0.9) }}>{n.title}</p>
                    {n.label && lc && (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                        style={{ background: isDark ? `${lc.dark}22` : `${lc.light}22`, color: isDark ? lc.dark : lc.light }}>
                        {n.label}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {recentNotes.length > 6 && (
              <button onClick={() => router.push('/notas')}
                className="mt-3 text-xs flex items-center gap-1 hover:opacity-70 transition-colors"
                style={{ color: txtMuted }}>
                Ver todas <ChevronRight size={10} />
              </button>
            )}
          </GCard>
        )}

        {/* ── Progress strip ───────────────────────────────────────────────── */}
        {stats && <ProgressStrip stats={stats} isDark={isDark} onOpen={() => router.push('/estadisticas')} />}
        </div>
      </div>

    </AppLayout>
  )
}

// ─── Entry ────────────────────────────────────────────────────────────────────

// "/" is the public landing without a session and the Inicio dashboard with one.
// HomePage only mounts with a token, so visitors never hit the API.
export default function RootPage() {
  const router = useRouter()
  const [view, setView] = useState<'loading' | 'landing' | 'home'>('loading')

  useEffect(() => {
    if (localStorage.getItem('token')) { setView('home'); return }
    // The installed app and notification links go straight to the login, as before
    const installed = window.matchMedia('(display-mode: standalone)').matches
    if (installed || window.location.search) router.replace('/login')
    else setView('landing')
  }, [router])

  if (view === 'home') return <HomePage />
  if (view === 'landing') return <Landing />
  return (
    <div className="flex h-screen w-full items-center justify-center bg-(--page)">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-black/20 dark:border-white/20 border-t-black dark:border-t-white" />
    </div>
  )
}

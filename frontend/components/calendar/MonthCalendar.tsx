'use client'

import { useRef } from 'react'
import { Plus, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Task } from '@/lib/types'
import { cn } from '@/lib/utils'
import { NEON, colorOf, toISO, parseISO, lastDay, isMultiDay, occursOn } from './utils'
import s from './calendar.module.css'

const WEEKDAYS = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do']

interface Props {
  events: Task[]
  month: { y: number; m: number }
  selected: string
  today: string
  onMonthChange: (y: number, m: number) => void
  onSelect: (day: string) => void
  onToday: () => void
  onAdd: () => void
}

export default function MonthCalendar({ events, month, selected, today, onMonthChange, onSelect, onToday, onAdd }: Props) {
  const x0 = useRef<number | null>(null)
  const swiped = useRef(false)

  const first = new Date(month.y, month.m, 1, 12)
  const lead = (first.getDay() + 6) % 7 // weeks start on Monday
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate()
  const weekCount = Math.ceil((lead + daysInMonth) / 7)
  const weeks = Array.from({ length: weekCount }, (_, w) =>
    Array.from({ length: 7 }, (_, col) => {
      const d = new Date(month.y, month.m, 1 - lead + w * 7 + col, 12)
      return { iso: toISO(d), num: d.getDate(), col, out: d.getMonth() !== month.m }
    })
  )
  const usedLabels = new Set<string>()

  function shift(n: number) {
    const d = new Date(month.y, month.m + n, 1)
    onMonthChange(d.getFullYear(), d.getMonth())
  }

  /** One block per week for every multi-day event (at most two stacked). */
  function spans(days: { iso: string; col: number; out: boolean }[]) {
    const inMonth = days.filter(d => !d.out)
    if (!inMonth.length) return null
    const lo = inMonth[0].iso
    const hi = inMonth[inMonth.length - 1].iso
    const list = events
      .filter(e => isMultiDay(e) && e.due_date! <= hi && lastDay(e) >= lo)
      .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
    const lanes: string[] = []
    return list.map(e => {
      let lane = lanes.findIndex(end => end < e.due_date!)
      if (lane < 0) lane = lanes.length
      lanes[lane] = lastDay(e)
      if (lane > 1) return null
      const from = inMonth.find(d => d.iso >= e.due_date!)!
      const to = [...inMonth].reverse().find(d => d.iso <= lastDay(e))!
      return (
        <span
          key={e.id}
          className={cn(s.span, lane === 1 && s.lane1, e.due_date! < from.iso && s.fromPrev, lastDay(e) > to.iso && s.toNext, lastDay(e) < today && s.pastSpan)}
          style={{ '--c': colorOf(e), '--col': from.col, '--len': to.col - from.col + 1 } as React.CSSProperties}
        >
          <b>{e.title}</b>
        </span>
      )
    })
  }

  const grid = weeks.map((days, w) => (
    <div key={w} className={s.week}>
      {spans(days)}
      {days.map(day => {
        const list = day.out ? [] : events.filter(e => occursOn(e, day.iso))
        const singles = list
          .filter(e => !isMultiDay(e))
          .sort((a, b) => (a.due_time ?? '').localeCompare(b.due_time ?? ''))
        const inSpan = list.some(isMultiDay)
        list.forEach(e => { if (e.label && NEON[e.label]) usedLabels.add(e.label) })
        const colors = [...new Set(singles.map(colorOf))]
        const step = 100 / (colors.length || 1)
        const blobBg = colors.length > 1
          ? `linear-gradient(135deg, ${colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')})`
          : colors[0]
        // rows get shorter in six-week months, so fewer titles fit
        const max = inSpan || weekCount > 5 ? 2 : 3
        const shown = singles.slice(0, singles.length > max ? max - 1 : max)
        return (
          <button
            key={day.iso}
            type="button"
            onClick={() => { if (!swiped.current) onSelect(day.iso) }}
            aria-label={`${parseISO(day.iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}${list.length ? `, ${list.length} eventos` : ''}`}
            aria-pressed={day.iso === selected}
            className={cn(
              s.day,
              day.out && s.out,
              inSpan && s.inSpan,
              singles.length > 0 && s.filled,
              !day.out && day.iso < today && s.past,
              day.iso === today && s.today,
              day.iso === selected && s.sel,
            )}
          >
            {singles.length > 0 && <span className={s.blob} style={{ background: blobBg, '--c1': colors[0] } as React.CSSProperties} />}
            {list.length > 1 && <span className={s.count}>{list.length}</span>}
            <span className={s.num}>{day.num}</span>
            <span className={s.titles}>
              {shown.map(e => (
                <span key={e.id} className={s.tt} style={{ '--c': colorOf(e) } as React.CSSProperties}>
                  {e.due_time && <em>{e.due_time.slice(0, 5)}</em>}{e.title}
                </span>
              ))}
              {singles.length > shown.length && <span className={cn(s.tt, s.more)}>+{singles.length - shown.length} más</span>}
            </span>
          </button>
        )
      })}
    </div>
  ))

  return (
    <section className={cn('glass', s.month)}>
      <div className={s.head}>
        <h1>{first.toLocaleDateString('es-MX', { month: 'long' })} <span>{month.y}</span></h1>
        <button type="button" className={cn(s.ib, s.txt)} onClick={onToday}>Hoy</button>
        <button type="button" className={s.ib} onClick={() => shift(-1)} aria-label="Mes anterior"><ChevronLeft size={18} /></button>
        <button type="button" className={s.ib} onClick={() => shift(1)} aria-label="Mes siguiente"><ChevronRight size={18} /></button>
        <button type="button" className={cn(s.ib, s.main)} onClick={onAdd} aria-label="Nuevo evento"><Plus size={20} /></button>
      </div>
      <div className={s.dow}>{WEEKDAYS.map(d => <span key={d}>{d}</span>)}</div>
      {/* swipe left/right to change month */}
      <div
        className={s.days}
        onPointerDown={e => { x0.current = e.clientX; swiped.current = false }}
        onPointerUp={e => {
          if (x0.current !== null && Math.abs(e.clientX - x0.current) > 60) {
            swiped.current = true
            shift(e.clientX < x0.current ? 1 : -1)
          }
          x0.current = null
        }}
      >
        {grid}
      </div>
      <div className={s.legend}>
        {usedLabels.size === 0
          ? <span>Sin eventos con etiqueta este mes</span>
          : [...usedLabels].map(l => <span key={l}><i style={{ background: NEON[l] }} />{l}</span>)}
      </div>
    </section>
  )
}

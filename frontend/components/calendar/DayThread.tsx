'use client'

import type { Task } from '@/lib/types'
import { cn } from '@/lib/utils'
import { colorOf, parseISO, daysBetween, lastDay, isMultiDay, occursOn, toMinutes, fromMinutes, duration } from './utils'
import s from './calendar.module.css'

interface Props {
  events: Task[]
  day: string
  today: string
  nowMinutes: number
  onOpen: (e: Task) => void
}

const color = (e: Task) => ({ '--c': colorOf(e) } as React.CSSProperties)

/** The selected day as a thread: all-day events on top, then timed ones with free gaps and "now". */
export default function DayThread({ events, day, today, nowMinutes, onOpen }: Props) {
  const list = events.filter(e => occursOn(e, day))
  const allDay = list.filter(e => isMultiDay(e) || !e.due_time)
  const timed = list
    .filter(e => !isMultiDay(e) && e.due_time)
    .map(e => ({ e, start: toMinutes(e.due_time!), end: e.end_time ? toMinutes(e.end_time) : null }))
    .sort((a, b) => a.start - b.start)
  const date = parseISO(day)

  const rows: React.ReactNode[] = []
  let busyUntil: number | null = null // only known when events have an end time
  let prevStart: number | null = null
  let nowPlaced = day !== today
  const nowRow = () => (
    <div key="now" className={cn(s.node, s.nowRow)}>
      <time>{fromMinutes(nowMinutes)}</time><span className={s.rail}><i /></span><div className={s.info}>Ahora</div>
    </div>
  )
  for (const { e, start, end } of timed) {
    if (!nowPlaced && start > nowMinutes) { rows.push(nowRow()); nowPlaced = true }
    if (busyUntil !== null && start - busyUntil >= 45) {
      rows.push(
        <div key={`gap-${e.id}`} className={cn(s.node, s.gap)}>
          <span /><span className={s.rail} /><div className={s.info}>{duration(start - busyUntil)} libres</div>
        </div>
      )
    }
    const overlaps = (busyUntil !== null && start < busyUntil) || start === prevStart
    const done = day < today || (day === today && (end ?? start + 60) <= nowMinutes)
    const live = day === today && end !== null && start <= nowMinutes && end > nowMinutes
    const extra = [end !== null ? duration(end - start) : '', e.location ?? '', live ? 'en curso' : '', overlaps ? 'se empalma' : '']
    rows.push(
      <button key={e.id} type="button" className={cn(s.node, done && s.done)} style={color(e)} onClick={() => onOpen(e)}>
        <time>{fromMinutes(start)}{end !== null && <small>{fromMinutes(end)}</small>}</time>
        <span className={s.rail}><i /></span>
        <span className={s.info}><b>{e.title}</b><span>{extra.filter(Boolean).join(' · ')}</span></span>
      </button>
    )
    prevStart = start
    // without an end time we can't tell how long the gap after it is
    busyUntil = end === null ? null : Math.max(busyUntil ?? 0, end)
  }
  if (!nowPlaced && timed.length) rows.push(nowRow())

  return (
    <section className={cn('glass', s.tl)} aria-live="polite">
      <div className={s.thead}>
        <div className={s.badge}>
          <b>{date.getDate()}</b>
          <small>{date.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}</small>
        </div>
        <div>
          <h2>{date.toLocaleDateString('es-MX', { weekday: 'long' })}</h2>
          <p>{day === today ? 'Hoy · ' : ''}{list.length ? `${list.length} evento${list.length !== 1 ? 's' : ''}` : 'Día libre'}</p>
        </div>
      </div>
      {allDay.length > 0 && (
        <div className={s.allDay}>
          {allDay.map(e => (
            <button key={e.id} type="button" style={color(e)} onClick={() => onOpen(e)}>
              <span><i />{e.title}</span>
              <small>{isMultiDay(e) ? `Día ${daysBetween(e.due_date!, day) + 1} de ${daysBetween(e.due_date!, lastDay(e)) + 1}` : 'Todo el día'}</small>
            </button>
          ))}
        </div>
      )}
      <div className={s.thread}>
        {timed.length ? rows : <div className={s.none}><b>✦</b>Nada con hora este día</div>}
      </div>
    </section>
  )
}

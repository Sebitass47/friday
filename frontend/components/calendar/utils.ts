import type { Task } from '@/lib/types'

// Neon palette used by the calendar (one color per event label)
export const NEON: Record<string, string> = {
  Trabajo:  '#2f6bff',
  Personal: '#9b30ff',
  Pareja:   '#ff2d6f',
  Familia:  '#ff6a13',
  Social:   '#00a99d',
  Hogar:    '#17a84b',
  Salud:    '#ec1fb4',
  Finanzas: '#e59400',
  Ocio:     '#6a45ff',
}
export const colorOf = (e: Task) => (e.label && NEON[e.label]) || '#64748b'

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const parseISO = (s: string) => new Date(s + 'T12:00:00')
export const daysBetween = (a: string, b: string) => Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 864e5)

/** Last day of an event (same as the first one unless it spans several days). */
export const lastDay = (e: Task) => e.end_date ?? e.due_date ?? ''
export const isMultiDay = (e: Task) => !!e.end_date && !!e.due_date && e.end_date > e.due_date
export const occursOn = (e: Task, day: string) => !!e.due_date && e.due_date <= day && day <= lastDay(e)

export function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export function fromMinutes(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export function duration(m: number): string {
  return [Math.floor(m / 60) ? `${Math.floor(m / 60)} h` : '', m % 60 ? `${m % 60} min` : ''].filter(Boolean).join(' ')
}

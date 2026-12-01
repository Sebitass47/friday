'use client'

import { useEffect, useState } from 'react'
import { getSettings } from './api'
import type { UserSettings } from './types'

export type HiddenList = 'expense_categories' | 'event_labels' | 'reminder_labels' | 'note_labels'

// One fetch shared by every picker on the page; Ajustes refreshes it after saving.
let cached: Promise<UserSettings> | null = null
const listeners = new Set<(s: UserSettings) => void>()

function load(): Promise<UserSettings> {
  if (!cached) cached = getSettings().catch(() => { cached = null; return { carry_debt_forward: true, theme: null, tour_version: null, hidden_options: {} } })
  return cached
}

export function publishSettings(s: UserSettings) {
  cached = Promise.resolve(s)
  listeners.forEach(fn => fn(s))
}

/** Options the user hid for one list (empty until settings load). */
export function useHiddenOptions(list: HiddenList): string[] {
  const [hidden, setHidden] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    const apply = (s: UserSettings) => { if (alive) setHidden(s.hidden_options?.[list] ?? []) }
    load().then(apply)
    listeners.add(apply)
    return () => { alive = false; listeners.delete(apply) }
  }, [list])
  return hidden
}

/** Drop hidden options, but never the one currently selected. */
export function visibleOptions(all: string[], hidden: string[], keep?: string | null): string[] {
  return all.filter(o => !hidden.includes(o) || o === keep)
}

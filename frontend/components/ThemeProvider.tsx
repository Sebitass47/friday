'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { THEMES, DEFAULT_THEME, isThemeId, type ThemeId, type Mode } from '@/lib/themes'
import { getSettings, updateSettings } from '@/lib/api'

interface ThemeContextType {
  /** Light or dark base. Every theme but the light ones is a dark theme, so existing `dark:` classes keep working. */
  theme: Mode
  themeId: ThemeId
  /** Applies the theme now and saves it to the account, so it follows the user to every device */
  setThemeId: (id: ThemeId) => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

// localStorage is only a cache so the page paints in the right theme before the account's choice arrives
const KEY = 'friday-theme'
export const AUTHED_EVENT = 'friday:authed'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_THEME)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem(KEY)
    if (isThemeId(saved)) setThemeIdState(saved)
    setMounted(true)
  }, [])

  // The account's theme wins over this device's cache. AppLayout fires AUTHED_EVENT once a session exists
  // (also right after logging in, when this provider is already mounted).
  useEffect(() => {
    const sync = () => {
      if (!localStorage.getItem('token')) return
      getSettings().then(s => { if (isThemeId(s.theme)) setThemeIdState(s.theme) }).catch(() => {})
    }
    window.addEventListener(AUTHED_EVENT, sync)
    return () => window.removeEventListener(AUTHED_EVENT, sync)
  }, [])

  const mode = THEMES[themeId].mode

  useEffect(() => {
    if (!mounted) return
    const root = document.documentElement
    root.classList.remove('dark', 'light')
    root.classList.add(mode)
    root.dataset.theme = themeId
    localStorage.setItem(KEY, themeId)
  }, [themeId, mode, mounted])

  const setThemeId = (id: ThemeId) => {
    setThemeIdState(id)
    if (localStorage.getItem('token')) updateSettings({ theme: id }).catch(() => {})
  }

  // Evitar flash en SSR
  if (!mounted) {
    return <>{children}</>
  }

  return (
    <ThemeContext.Provider value={{ theme: mode, themeId, setThemeId }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider')
  }
  return context
}

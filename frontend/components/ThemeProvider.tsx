'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { THEMES, DEFAULT_THEME, isThemeId, type ThemeId, type Mode } from '@/lib/themes'

interface ThemeContextType {
  /** Light or dark base. Every theme but "light" is a dark theme, so existing `dark:` classes keep working. */
  theme: Mode
  themeId: ThemeId
  setThemeId: (id: ThemeId) => void
  /** Sidebar shortcut: light <-> the last dark theme used */
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

const KEY = 'friday-theme'
const LAST_DARK_KEY = 'friday-theme-dark'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_THEME)
  const [lastDark, setLastDark] = useState<ThemeId>('dark')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    // Old installs stored just "dark" | "light": both are valid theme ids
    const saved = localStorage.getItem(KEY)
    if (isThemeId(saved)) setThemeIdState(saved)
    const savedDark = localStorage.getItem(LAST_DARK_KEY)
    if (isThemeId(savedDark) && THEMES[savedDark].mode === 'dark') setLastDark(savedDark)
    setMounted(true)
  }, [])

  const mode = THEMES[themeId].mode

  useEffect(() => {
    if (!mounted) return
    const root = document.documentElement
    root.classList.remove('dark', 'light')
    root.classList.add(mode)
    root.dataset.theme = themeId
    localStorage.setItem(KEY, themeId)
    if (mode === 'dark') { localStorage.setItem(LAST_DARK_KEY, themeId); setLastDark(themeId) }
  }, [themeId, mode, mounted])

  const toggleTheme = () => setThemeIdState(mode === 'light' ? lastDark : 'light')

  // Evitar flash en SSR
  if (!mounted) {
    return <>{children}</>
  }

  return (
    <ThemeContext.Provider value={{ theme: mode, themeId, setThemeId: setThemeIdState, toggleTheme }}>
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

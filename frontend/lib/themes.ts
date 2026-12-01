// Themes are CSS: app/globals.css has one [data-theme="<id>"] block per entry here.
// To add a theme: add it here AND add its block in globals.css (colors, glows, glass).
export type Mode = 'dark' | 'light'
export type ThemeId = 'dark' | 'light' | 'cyberpunk' | 'midnight'

export interface ThemeInfo {
  id: ThemeId
  label: string
  description: string
  mode: Mode
  /** Swatches for the picker preview: page background, card, accent, glow */
  preview: { bg: string; card: string; accent: string; glow: string }
}

export const THEMES: Record<ThemeId, ThemeInfo> = {
  dark: { id: 'dark', label: 'Oscuro', description: 'El de siempre', mode: 'dark',
    preview: { bg: '#0A0A0A', card: '#1A1A1A', accent: '#FFFFFF', glow: '#6B46E5' } },
  light: { id: 'light', label: 'Claro', description: 'Limpio y luminoso', mode: 'light',
    preview: { bg: '#F3F3F5', card: '#FFFFFF', accent: '#111113', glow: '#C4B5FD' } },
  cyberpunk: { id: 'cyberpunk', label: 'Cyberpunk', description: 'Neón cian y magenta', mode: 'dark',
    preview: { bg: '#0B0720', card: '#1B1048', accent: '#00F0FF', glow: '#FF2BD6' } },
  midnight: { id: 'midnight', label: 'Medianoche', description: 'Azul profundo', mode: 'dark',
    preview: { bg: '#060B1A', card: '#12204A', accent: '#7AA2FF', glow: '#3B82F6' } },
}

export const THEME_LIST: ThemeInfo[] = [THEMES.dark, THEMES.light, THEMES.cyberpunk, THEMES.midnight]
export const DEFAULT_THEME: ThemeId = 'dark'

export function isThemeId(v: string | null | undefined): v is ThemeId {
  return !!v && Object.prototype.hasOwnProperty.call(THEMES, v)
}

// Themes are CSS: app/globals.css has one [data-theme="<id>"] block per entry here.
// To add a theme: add it here AND add its block in globals.css (colors, glows, glass).
export type Mode = 'dark' | 'light'
export type ThemeId =
  | 'light' | 'dark' | 'cyberpunk' | 'midnight' | 'forest' | 'sunset' | 'terminal' | 'revolut' | 'sakura' | 'magnate'

export interface ThemeInfo {
  id: ThemeId
  label: string
  description: string
  /** light = the base look with white surfaces; dark = carries the .dark class so every `dark:` variant applies */
  mode: Mode
  /** Picker button: page background, card, text/accent color, glow */
  preview: { bg: string; card: string; accent: string; glow: string }
}

export const THEMES: Record<ThemeId, ThemeInfo> = {
  light: { id: 'light', label: 'Claro', description: 'Limpio y luminoso', mode: 'light',
    preview: { bg: '#F3F3F5', card: '#FFFFFF', accent: '#111113', glow: '#C4B5FD' } },
  dark: { id: 'dark', label: 'Oscuro', description: 'El de siempre', mode: 'dark',
    preview: { bg: '#0A0A0A', card: '#1A1A1A', accent: '#FFFFFF', glow: '#6B46E5' } },
  cyberpunk: { id: 'cyberpunk', label: 'Cyberpunk', description: 'Neón cian y magenta', mode: 'dark',
    preview: { bg: '#0B0720', card: '#1B1048', accent: '#00F0FF', glow: '#FF2BD6' } },
  midnight: { id: 'midnight', label: 'Medianoche', description: 'Azul profundo', mode: 'dark',
    preview: { bg: '#060B1A', card: '#12204A', accent: '#7AA2FF', glow: '#3B82F6' } },
  forest: { id: 'forest', label: 'Bosque', description: 'Verde esmeralda', mode: 'dark',
    preview: { bg: '#07110D', card: '#142C23', accent: '#34D399', glow: '#10B981' } },
  sunset: { id: 'sunset', label: 'Atardecer', description: 'Naranja y rosa', mode: 'dark',
    preview: { bg: '#1A0B14', card: '#331828', accent: '#FF8A5B', glow: '#E0457B' } },
  terminal: { id: 'terminal', label: 'Terminal', description: 'Verde fósforo, letra monoespaciada', mode: 'dark',
    preview: { bg: '#000000', card: '#0B1D10', accent: '#00FF66', glow: '#00A050' } },
  revolut: { id: 'revolut', label: 'Revolut', description: 'Morado y azul', mode: 'dark',
    preview: { bg: '#0B0B14', card: '#1C1C2B', accent: '#8B6CFF', glow: '#6C47FF' } },
  sakura: { id: 'sakura', label: 'Sakura', description: 'Rosa pastel', mode: 'light',
    preview: { bg: '#FFF4F7', card: '#FFFFFF', accent: '#C2336B', glow: '#F472B6' } },
  magnate: { id: 'magnate', label: 'Magnate', description: 'Negro y oro', mode: 'dark',
    preview: { bg: '#0A0805', card: '#1F1810', accent: '#D4AF37', glow: '#B8860B' } },
}

export const THEME_LIST: ThemeInfo[] = Object.values(THEMES)
/** Someone who never picked a theme gets the white one */
export const DEFAULT_THEME: ThemeId = 'light'
export const LIGHT_THEME_IDS: string[] = THEME_LIST.filter(t => t.mode === 'light').map(t => t.id)

export function isThemeId(v: string | null | undefined): v is ThemeId {
  return !!v && Object.prototype.hasOwnProperty.call(THEMES, v)
}

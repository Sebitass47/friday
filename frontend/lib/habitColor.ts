// Habits store a hex picked from this palette (backend/app/services/habit_service.py HABIT_COLORS).
// To let a theme recolor them, we render the palette *slot* as a CSS variable (--habit-N in globals.css)
// instead of the stored hex. A color outside the palette (custom) is shown as stored.
const HABIT_PALETTE = ['#6b46e5', '#22c55e', '#3b82f6', '#ec4899', '#f59e0b', '#06b6d4', '#f43f5e', '#8b5cf6', '#10b981', '#f97316']

export function habitColor(hex: string): string {
  const i = HABIT_PALETTE.indexOf(hex.toLowerCase())
  return i >= 0 ? `var(--habit-${i})` : hex
}

'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Home, Sparkles, Users, Wallet, Palette, Bell, X } from 'lucide-react'
import { getSettings, updateSettings } from '@/lib/api'
import { TOUR_STEPS, TOUR_VERSION, type TourIcon } from '@/lib/tour'

export const TOUR_EVENT = 'friday:tour'

const ICONS: Record<TourIcon, typeof Home> = { home: Home, sparkles: Sparkles, users: Users, wallet: Wallet, palette: Palette, bell: Bell }

// Check the account once per page load (AppLayout remounts on every navigation)
let checked = false

/** First-run tour. Opens by itself when the account has not seen this version; Ajustes can reopen it. */
export default function Tour() {
  const router = useRouter()
  const [seen, setSeen] = useState<number | null>(null)   // null = closed
  const [index, setIndex] = useState<number>(0)

  useEffect(() => {
    if (!checked) {
      checked = true
      getSettings().then(s => {
        const v = s.tour_version ?? 0
        if (v < TOUR_VERSION) { setSeen(v); setIndex(0) }
      }).catch(() => {})
    }
    const reopen = () => { setSeen(0); setIndex(0) }
    window.addEventListener(TOUR_EVENT, reopen)
    return () => window.removeEventListener(TOUR_EVENT, reopen)
  }, [])

  const steps = useMemo(() => (seen === null ? [] : TOUR_STEPS.filter(s => s.since > seen)), [seen])

  const finish = useCallback((href?: string) => {
    setSeen(null)
    updateSettings({ tour_version: TOUR_VERSION }).catch(() => {})
    if (href) router.push(href)
  }, [router])

  useEffect(() => {
    if (seen === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [seen, finish])

  if (seen === null || steps.length === 0) return null

  const step = steps[Math.min(index, steps.length - 1)]
  const last = index >= steps.length - 1
  const Icon = ICONS[step.icon]

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={() => finish()}>
      <div
        role="dialog" aria-modal="true" aria-labelledby="tour-title"
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-(--surface-1) border border-black/10 dark:border-white/10 shadow-2xl p-6 pb-7"
      >
        <div className="flex items-start justify-between">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, var(--brand-from), var(--brand-to))', color: 'var(--brand-on)' }}
          >
            <Icon size={24} />
          </div>
          <button type="button" onClick={() => finish()} aria-label="Cerrar el recorrido" className="p-2 -m-2 rounded-lg text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>

        <h2 id="tour-title" className="mt-4 text-xl font-semibold text-black dark:text-white">{step.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-black/70 dark:text-white/70">{step.body}</p>
        {step.note && (
          <p className="mt-3 text-xs leading-relaxed rounded-xl px-3 py-2.5 bg-black/[0.04] dark:bg-white/[0.06] text-black/60 dark:text-white/60">{step.note}</p>
        )}

        <div className="mt-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-label={`Paso ${index + 1} de ${steps.length}`}>
            {steps.map((s, i) => (
              <span key={s.id} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-5 bg-black dark:bg-white' : 'w-1.5 bg-black/20 dark:bg-white/20'}`} />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button type="button" onClick={() => setIndex(i => i - 1)} className="px-3 py-2 rounded-xl text-sm font-medium text-black/60 dark:text-white/60 hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                Atrás
              </button>
            )}
            {step.cta && !last && (
              <button type="button" onClick={() => finish(step.cta!.href)} className="px-3 py-2 rounded-xl text-sm font-medium border border-black/15 dark:border-white/15 text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                {step.cta.label}
              </button>
            )}
            {last ? (
              <>
                <button type="button" onClick={() => finish()} className="px-3 py-2 rounded-xl text-sm font-medium text-black/60 dark:text-white/60 hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                  Terminar
                </button>
                <button type="button" onClick={() => finish('/ajustes')} className="px-4 py-2 rounded-xl text-sm font-semibold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity">
                  Ir a Ajustes
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setIndex(i => i + 1)} className="px-4 py-2 rounded-xl text-sm font-semibold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity">
                Siguiente
              </button>
            )}
          </div>
        </div>
        {!last && (
          <button type="button" onClick={() => finish()} className="mt-4 text-xs text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white transition-colors">
            Saltar el recorrido
          </button>
        )}
      </div>
    </div>
  )
}

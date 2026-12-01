'use client'

import { useEffect, useState } from 'react'
import AppLayout from '@/components/layout/AppLayout'
import { getSettings, updateSettings, getMonthlyIncome, setMonthlyIncome } from '@/lib/api'
import type { MonthlyIncome } from '@/lib/types'

const inputCls = 'w-full bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-black dark:text-white outline-none focus:border-black/40 dark:focus:border-white/40 transition-colors'

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="glass rounded-2xl p-4 sm:p-5 space-y-4">
      <h2 className="text-[10px] font-bold uppercase tracking-widest text-black/40 dark:text-white/40">{title}</h2>
      {children}
    </section>
  )
}

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative w-11 h-6 rounded-full shrink-0 transition-colors disabled:opacity-50 ${on ? 'bg-black dark:bg-white' : 'bg-black/20 dark:bg-white/20'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform bg-white dark:bg-black ${on ? 'translate-x-5' : ''}`} />
    </button>
  )
}

export default function AjustesPage() {
  const [carry, setCarry] = useState<boolean>(true)
  const [income, setIncome] = useState<MonthlyIncome | null>(null)
  const [amount, setAmount] = useState<string>('')
  const [day, setDay] = useState<string>('1')
  const [loading, setLoading] = useState<boolean>(true)
  const [saving, setSaving] = useState<boolean>(false)
  const [msg, setMsg] = useState<string>('')

  useEffect(() => {
    Promise.all([
      getSettings().then(s => setCarry(s.carry_debt_forward)).catch(() => {}),
      getMonthlyIncome().then(i => { setIncome(i); setAmount(String(i.amount)); setDay(String(i.cycle_start_day)) }).catch(() => {}),
    ]).finally(() => setLoading(false))
  }, [])

  async function toggleCarry(v: boolean) {
    setCarry(v)
    try { await updateSettings({ carry_debt_forward: v }) } catch { setCarry(!v); setMsg('No se pudo guardar') }
  }

  async function saveCycle() {
    const amt = parseFloat(amount)
    const d = parseInt(day, 10)
    if (!(amt >= 0) || !(d >= 1 && d <= 31)) { setMsg('Revisa el monto y que el día sea de 1 a 31'); return }
    setSaving(true); setMsg('')
    try {
      const saved = await setMonthlyIncome(amt, d, income?.account_id ?? null)
      setIncome(saved)
      setMsg('Guardado ✓')
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppLayout>
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <h1 className="text-2xl font-semibold text-black dark:text-white">Ajustes</h1>

        <Panel title="Finanzas">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-black dark:text-white">Arrastrar saldo negativo al siguiente ciclo</p>
              <p className="text-xs text-black/50 dark:text-white/50 mt-1">
                Si un ciclo termina debiendo, esa deuda se resta del siguiente: la proyección ya la descuenta y,
                al cerrar el ciclo, se registra como gasto «Deuda del ciclo anterior». Si registras un ingreso que
                lo cubra, no hay deuda que arrastrar.
              </p>
            </div>
            <Toggle on={carry} onChange={toggleCarry} disabled={loading} />
          </div>
        </Panel>

        <Panel title="Ciclo e ingreso mensual">
          {!income && !loading && (
            <p className="text-xs text-black/50 dark:text-white/50">Aún no tienes ingreso mensual. Se crea al guardar.</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-black/50 dark:text-white/50">Ingreso mensual</label>
              <input type="number" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} className={inputCls} />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-black/50 dark:text-white/50">El ciclo inicia el día</label>
              <input type="number" min={1} max={31} value={day} onChange={e => setDay(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={saveCycle} disabled={saving || loading} className="px-4 py-2 rounded-xl text-sm font-semibold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 disabled:opacity-50 transition-opacity">
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
            {msg && <span className="text-xs text-black/50 dark:text-white/50">{msg}</span>}
          </div>
        </Panel>
      </div>
    </AppLayout>
  )
}

'use client'

import { useEffect, useState } from 'react'
import AppLayout from '@/components/layout/AppLayout'
import { getSettings, updateSettings, getMonthlyIncome, setMonthlyIncome, getCategories, deleteCategory, getPeople, deletePerson, getConnections, revokeConnection } from '@/lib/api'
import type { MonthlyIncome, CustomCategory, Person, Connection } from '@/lib/types'
import { publishSettings, type HiddenList } from '@/lib/useHiddenOptions'
import { usePush } from '@/lib/usePush'
import { TOUR_EVENT } from '@/components/Tour'
import { useTheme } from '@/components/ThemeProvider'
import { THEME_LIST } from '@/lib/themes'
import { EVENT_LABELS, REMINDER_LABELS, NOTE_LABELS } from '@/lib/labels'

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

function OptionChips({ title, options, hidden, onToggle, custom, onDeleteCustom }: {
  title: string
  options: string[]
  hidden: string[]
  onToggle: (name: string) => void
  custom?: CustomCategory[]
  onDeleteCustom?: (c: CustomCategory) => void
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-black dark:text-white">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map(o => {
          const off = hidden.includes(o)
          return (
            <button
              key={o} type="button" onClick={() => onToggle(o)} aria-pressed={!off}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${off
                ? 'border-dashed border-black/15 dark:border-white/15 text-black/30 dark:text-white/30 line-through'
                : 'border-black/25 dark:border-white/25 bg-black/[0.06] dark:bg-white/10 text-black dark:text-white'}`}
            >{o}</button>
          )
        })}
        {custom?.map(c => (
          <span key={c.id} className="flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg text-xs font-medium border border-black/25 dark:border-white/25 bg-black/[0.06] dark:bg-white/10 text-black dark:text-white">
            {c.name}
            <button type="button" onClick={() => onDeleteCustom?.(c)} aria-label={`Eliminar ${c.name}`} className="w-4 h-4 rounded-full hover:bg-red-500 hover:text-white text-black/40 dark:text-white/40 leading-none">×</button>
          </span>
        ))}
      </div>
    </div>
  )
}

// Its own component: useTheme only works inside AppLayout (the provider has no context until mounted)
function AppearancePanel() {
  const { themeId, setThemeId } = useTheme()
  return (
    <Panel title="Tema">
      <p className="text-xs text-black/50 dark:text-white/50">
        Cambia por completo el aspecto de FRIDAY. Se guarda en tu cuenta: lo verás igual en todos tus dispositivos hasta que lo cambies.
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Tema">
        {THEME_LIST.map(t => {
          const on = t.id === themeId
          return (
            <button
              key={t.id} type="button" role="radio" aria-checked={on} onClick={() => setThemeId(t.id)}
              title={t.description}
              className="rounded-xl px-3 py-2.5 text-sm font-medium text-center truncate transition-transform hover:scale-[1.03]"
              style={{
                background: t.preview.bg,
                color: t.preview.accent,
                // the selected one gets a ring in its own accent so it reads in any theme
                boxShadow: on ? `0 0 0 2px ${t.preview.accent}` : `inset 0 0 0 1px ${t.preview.card}`,
              }}
            >
              {on ? '✓ ' : ''}{t.label}
            </button>
          )
        })}
      </div>
    </Panel>
  )
}

export default function AjustesPage() {
  const push = usePush()
  const [carry, setCarry] = useState<boolean>(true)
  const [income, setIncome] = useState<MonthlyIncome | null>(null)
  const [amount, setAmount] = useState<string>('')
  const [day, setDay] = useState<string>('1')
  const [hidden, setHidden] = useState<Record<string, string[]>>({})
  const [expenseDefaults, setExpenseDefaults] = useState<string[]>([])
  const [customCats, setCustomCats] = useState<CustomCategory[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [connections, setConnections] = useState<Connection[]>([])
  const [confirmId, setConfirmId] = useState<string>('')
  const [loading, setLoading] = useState<boolean>(true)
  const [saving, setSaving] = useState<boolean>(false)
  const [msg, setMsg] = useState<string>('')

  useEffect(() => {
    Promise.all([
      getSettings().then(s => { setCarry(s.carry_debt_forward); setHidden(s.hidden_options ?? {}) }).catch(() => {}),
      getPeople().then(setPeople).catch(() => {}),
      getConnections().then(setConnections).catch(() => {}),
      getCategories().then(c => { setExpenseDefaults(c.default); setCustomCats(c.custom) }).catch(() => {}),
      getMonthlyIncome().then(i => { setIncome(i); setAmount(String(i.amount)); setDay(String(i.cycle_start_day)) }).catch(() => {}),
    ]).finally(() => setLoading(false))
  }, [])

  async function toggleCarry(v: boolean) {
    setCarry(v)
    try { publishSettings(await updateSettings({ carry_debt_forward: v })) } catch { setCarry(!v); setMsg('No se pudo guardar') }
  }

  // Hide/show one built-in option. Saved right away; what was registered with it keeps its label.
  async function toggleHidden(list: HiddenList, name: string) {
    const prev = hidden
    const current = hidden[list] ?? []
    const next = { ...hidden, [list]: current.includes(name) ? current.filter(x => x !== name) : [...current, name] }
    setHidden(next)
    try { publishSettings(await updateSettings({ hidden_options: next })) } catch { setHidden(prev); setMsg('No se pudo guardar') }
  }

  // Two taps (the first arms it for 2.5 s), like the other delete buttons in the app
  async function removePerson(p: Person) {
    if (confirmId !== p.id) {
      setConfirmId(p.id)
      setTimeout(() => setConfirmId(cur => (cur === p.id ? '' : cur)), 2500)
      return
    }
    setConfirmId(''); setMsg('')
    try { await deletePerson(p.id); setPeople(prev => prev.filter(x => x.id !== p.id)) }
    catch (e: unknown) { setMsg(e instanceof Error ? e.message : 'No se pudo eliminar') }
  }

  async function disconnect(c: Connection) {
    try { await revokeConnection(c.id); setConnections(prev => prev.filter(x => x.id !== c.id)) } catch { setMsg('No se pudo desconectar') }
  }

  async function removeCustom(c: CustomCategory) {
    try { await deleteCategory(c.id); setCustomCats(prev => prev.filter(x => x.id !== c.id)) } catch { setMsg('No se pudo eliminar') }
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

        <AppearancePanel />

        <Panel title="Notificaciones">
          {push.isIosNonPwa ? (
            <p className="text-xs text-black/50 dark:text-white/50">
              En iPhone agrega FRIDAY a tu pantalla de inicio (<span className="font-medium">Compartir → Agregar a inicio</span>) y actívalas desde la app instalada.
            </p>
          ) : !push.supported ? (
            <p className="text-xs text-black/50 dark:text-white/50">Este navegador no soporta notificaciones push.</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-black dark:text-white">Notificaciones en este dispositivo</p>
                  <p className="text-xs text-black/50 dark:text-white/50 mt-1">Recordatorios, eventos, hábitos, lo que compartan contigo y el resumen semanal.</p>
                </div>
                <Toggle on={push.subscribed} onChange={() => push.toggle()} disabled={push.loading} />
              </div>
              {push.subscribed && (
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => push.sendTest()} disabled={push.loading} className="px-3 py-1.5 rounded-lg text-xs font-medium border border-black/10 dark:border-white/10 text-black/60 dark:text-white/60 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-50 transition-colors">
                    Enviarme una de prueba
                  </button>
                </div>
              )}
              {push.result && <p className="text-xs text-black/60 dark:text-white/60">{push.result}</p>}
            </>
          )}
        </Panel>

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

        <Panel title="Categorías y etiquetas">
          <p className="text-xs text-black/50 dark:text-white/50">
            Toca una opción para ocultarla de los formularios y filtros (o volver a mostrarla). Lo que ya registraste con ella no se pierde.
          </p>
          <OptionChips
            title="Gastos" options={expenseDefaults} hidden={hidden.expense_categories ?? []}
            onToggle={n => toggleHidden('expense_categories', n)} custom={customCats} onDeleteCustom={removeCustom}
          />
          <OptionChips title="Eventos" options={EVENT_LABELS} hidden={hidden.event_labels ?? []} onToggle={n => toggleHidden('event_labels', n)} />
          <OptionChips title="Recordatorios" options={REMINDER_LABELS} hidden={hidden.reminder_labels ?? []} onToggle={n => toggleHidden('reminder_labels', n)} />
          <OptionChips title="Notas" options={NOTE_LABELS} hidden={hidden.note_labels ?? []} onToggle={n => toggleHidden('note_labels', n)} />
        </Panel>

        <Panel title="Personas (gastos compartidos)">
          <p className="text-xs text-black/50 dark:text-white/50">
            Se crean al dividir un gasto. Para eliminar a alguien no debe deberte nada ni estar en un MSI o recurrente compartido. Al eliminarla se borra también su historial de cobros.
          </p>
          {people.length === 0 && !loading && <p className="text-xs text-black/40 dark:text-white/40">Aún no hay personas.</p>}
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {people.map(p => (
              <div key={p.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm text-black dark:text-white truncate">{p.name}</p>
                  <p className="text-[11px] text-black/40 dark:text-white/40">
                    {p.pending_total > 0 ? `Te debe $${Number(p.pending_total).toLocaleString('es-MX', { maximumFractionDigits: 2 })}` : 'Sin pendientes'}
                  </p>
                </div>
                <button
                  type="button" onClick={() => removePerson(p)} disabled={p.pending_total > 0}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${confirmId === p.id
                    ? 'bg-red-500 border-red-500 text-white'
                    : 'border-black/10 dark:border-white/10 text-black/60 dark:text-white/60 hover:border-red-500/50 hover:text-red-500'}`}
                >
                  {confirmId === p.id ? '¿Seguro?' : 'Eliminar'}
                </button>
              </div>
            ))}
          </div>
        </Panel>

        {connections.length > 0 && (
          <Panel title="Apps conectadas">
            <p className="text-xs text-black/50 dark:text-white/50">Tienen acceso a tus recordatorios, hábitos, notas, resumen de finanzas y al asistente.</p>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {connections.map(c => (
                <div key={c.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm text-black dark:text-white truncate">{c.name}</p>
                    <p className="text-[11px] text-black/40 dark:text-white/40">Desde el {new Date(c.created_at).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })}</p>
                  </div>
                  <button type="button" onClick={() => disconnect(c)} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border border-black/10 dark:border-white/10 text-black/60 dark:text-white/60 hover:border-red-500/50 hover:text-red-500 transition-colors">
                    Desconectar
                  </button>
                </div>
              ))}
            </div>
          </Panel>
        )}

        <Panel title="Ayuda">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-black/50 dark:text-white/50">Un repaso rápido de lo que puedes hacer en FRIDAY y dónde configurarlo.</p>
            <button type="button" onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border border-black/10 dark:border-white/10 text-black/70 dark:text-white/70 hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
              Ver el recorrido
            </button>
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

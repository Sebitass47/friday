'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronDown, Check, X, Pencil, Banknote, Zap } from 'lucide-react'
import AppLayout from '@/components/layout/AppLayout'
import CobroForm from '@/components/CobroForm'
import { getClosing, getAccounts, getPeople, setStatementCheck, payCardMonth, liquidateCard } from '@/lib/api'
import type { Account, Closing, ClosingCard, ClosingCharge, ClosingPerson } from '@/lib/types'

const money = (n: number) =>
  `$${Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtDate = (iso: string) => iso.split('-').reverse().join('/')
const GREEN = 'var(--pos)'
const CORAL = 'var(--neg)'

function Kpi({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="glass rounded-2xl px-4 py-3">
      <p className="text-xs text-black/50 dark:text-white/50">{label}</p>
      <p className="text-xl sm:text-2xl font-semibold tabular-nums mt-1 text-black dark:text-white" style={color ? { color } : undefined}>{value}</p>
      {sub && <p className="text-[11px] text-black/40 dark:text-white/40 mt-0.5">{sub}</p>}
    </div>
  )
}

function UsageBar({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? used / limit : 0
  const p = Math.min(100, Math.round(pct * 100))
  const color = pct >= 0.66 ? 'bg-red-400' : pct >= 0.33 ? 'bg-amber-400' : 'bg-black/60 dark:bg-white/65'
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px] text-black/45 dark:text-white/45">
        <span>{money(used)} usado · {money(limit - used)} disp.</span>
        <span>{p}%</span>
      </div>
      <div className="text-[11px] text-black/45 dark:text-white/45">
        Crédito total: <span className="font-medium text-black dark:text-white">{money(limit)}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/[0.08]">
        <div className={`h-2 rounded-full transition-all ${color}`} style={{ width: `${p}%` }} />
      </div>
    </div>
  )
}

/** Smooth open/close, same trick as the breakdown in CycleSummaryCard */
function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className={`grid transition-all duration-300 ease-out ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
      <div className="overflow-hidden">{children}</div>
    </div>
  )
}

function PersonRow({ p, onCollect, open, onToggle, children }: {
  p: ClosingPerson; onCollect: (personId: string) => void; open: boolean; onToggle: () => void; children: React.ReactNode
}) {
  const done = p.pending <= 0.004
  return (
    <div>
      <div className="flex items-center gap-3 py-2">
        <button onClick={onToggle} aria-expanded={open} className="group flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer" title={`Ver movimientos de ${p.person_name}`}>
          <span className="text-sm text-black dark:text-white truncate group-hover:underline underline-offset-2 decoration-black/30 dark:decoration-white/30">{p.person_name}</span>
          <ChevronDown size={13} className={`shrink-0 text-black/35 dark:text-white/35 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <span className="text-xs text-black/40 dark:text-white/40 tabular-nums hidden sm:inline">de {money(p.owed)}</span>
        {done ? (
          <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: GREEN }}><Check size={13} strokeWidth={3} /> Listo</span>
        ) : (
          <>
            <span className="text-sm font-semibold tabular-nums text-black dark:text-white">{money(p.pending)}</span>
            <button onClick={() => onCollect(p.person_id)} className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-black text-white dark:bg-white dark:text-black hover:opacity-90 transition-opacity cursor-pointer">
              Cobrar
            </button>
          </>
        )}
      </div>
      <Collapse open={open}>{children}</Collapse>
    </div>
  )
}

function CardPanel({ card, account, month, year, onCollect, onChanged, onPay, onLiquidate }: {
  card: ClosingCard; account?: Account; month: number; year: number; onCollect: (personId: string) => void; onChanged: () => void
  onPay: (a: Account) => void; onLiquidate: (a: Account) => void
}) {
  const [open, setOpen] = useState<boolean>(false)
  const [openPerson, setOpenPerson] = useState<string | null>(null)
  const [real, setReal] = useState<string>(card.real_total !== null ? String(card.real_total) : '')

  useEffect(() => { setReal(card.real_total !== null ? String(card.real_total) : '') }, [card.real_total, card.account_id, month, year])

  async function saveReal() {
    const v = real.trim() === '' ? null : parseFloat(real)
    if (v !== null && Number.isNaN(v)) return
    if (v === card.real_total) return
    await setStatementCheck({ account_id: card.account_id, month, year, real_total: v })
    onChanged()
  }

  const diff = card.difference
  const matches = diff !== null && Math.abs(diff) < 1
  const toPay = Math.max(card.total - card.paid, 0)

  return (
    <section className="glass rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h2 className="text-base font-semibold text-black dark:text-white truncate">{card.name}</h2>
            {account && (
              <Link href={`/dashboard?editAccount=${account.id}`} aria-label={`Editar ${card.name}`} className="shrink-0 p-2 -my-1 rounded-xl text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <Pencil size={18} />
              </Link>
            )}
          </div>
          <p className="text-[11px] text-black/40 dark:text-white/40 mt-0.5">
            Corte {fmtDate(card.period_start)} – {fmtDate(card.period_end)}{card.payment_day ? ` · paga el día ${card.payment_day}` : ''}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 dark:text-white/40">Pagar al banco</p>
          <p className="text-xl font-semibold tabular-nums text-black dark:text-white">{money(toPay)}</p>
          {card.paid > 0 && <p className="text-[11px]" style={{ color: GREEN }}>Ya pagaste {money(card.paid)}</p>}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-4">
        {[
          { l: 'Tuyo', v: card.mine },
          { l: 'De otros', v: card.others },
          { l: 'De MSI', v: card.msi_total },
        ].map(x => (
          <div key={x.l} className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2">
            <p className="text-[10px] text-black/45 dark:text-white/45">{x.l}</p>
            <p className="text-sm font-semibold tabular-nums text-black dark:text-white">{money(x.v)}</p>
          </div>
        ))}
      </div>

      {account && Number(account.credit_limit) > 0 && (
        <div className="mt-4 space-y-3">
          <UsageBar used={Number(account.current_balance_used) || 0} limit={Number(account.credit_limit)} />
          <div className="flex items-center gap-3 text-xs border-t border-black/[0.06] dark:border-white/[0.08] pt-3">
            <span className="text-black/45 dark:text-white/45">Corte: <span className="font-medium text-black dark:text-white">día {card.closing_day}</span></span>
            {card.payment_day && <><span className="text-black/20 dark:text-white/20">·</span><span className="text-black/45 dark:text-white/45">Pago: <span className="font-medium text-black dark:text-white">día {card.payment_day}</span></span></>}
          </div>
          <div className="flex gap-2">
            <button onClick={() => onPay(account)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-black/[0.07] dark:bg-white/10 text-black/80 dark:text-white/85 text-sm font-medium hover:opacity-80 transition-opacity">
              <Banknote size={16} /> Pagar este mes
            </button>
            <button onClick={() => onLiquidate(account)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-400/10 text-amber-500 dark:text-amber-400 text-sm font-medium hover:opacity-80 transition-opacity">
              <Zap size={16} /> Liquidar tarjeta
            </button>
          </div>
        </div>
      )}

      {/* Statement tie-out: type what the bank says and see what's missing */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="text-xs text-black/50 dark:text-white/50">Total del estado de cuenta</label>
        <div className="relative w-36">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-black/40 dark:text-white/40">$</span>
          <input
            type="number" step="0.01" placeholder="0.00" value={real}
            onChange={e => setReal(e.target.value)} onBlur={saveReal}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            className="w-full bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl pl-6 pr-2 py-1.5 text-sm tabular-nums text-black dark:text-white outline-none focus:border-black/40 dark:focus:border-white/40"
          />
        </div>
        {diff !== null && (
          matches ? (
            <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: GREEN }}><Check size={13} strokeWidth={3} /> Cuadra con el banco</span>
          ) : diff > 0 ? (
            <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: CORAL }}><X size={13} strokeWidth={3} /> Faltan {money(diff)} por registrar en FRIDAY</span>
          ) : (
            <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: CORAL }}><X size={13} strokeWidth={3} /> FRIDAY tiene {money(-diff)} de más</span>
          )
        )}
      </div>

      {card.people.length > 0 && (
        <div className="mt-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 dark:text-white/40 mb-1">Te depositan</p>
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {card.people.map(p => (
              <PersonRow key={p.person_id} p={p} onCollect={onCollect}
                open={openPerson === p.person_id} onToggle={() => setOpenPerson(o => o === p.person_id ? null : p.person_id)}>
                <PersonDetails groups={movementsOf(p.person_id, [card])} />
              </PersonRow>
            ))}
          </div>
        </div>
      )}

      {card.charges.length > 0 && (
        <div className="mt-3">
          <button onClick={() => setOpen(o => !o)} className="flex items-center gap-1.5 text-xs font-medium text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white transition-colors cursor-pointer">
            Movimientos ({card.charges.length})
            <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <div className="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {card.charges.map((c, i) => (
                <div key={`${c.kind}-${c.id}-${i}`} className="py-2.5">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-black dark:text-white truncate">{c.name}</p>
                      <p className="text-[11px] text-black/35 dark:text-white/35">{fmtDate(c.date)}{c.kind === 'installment' ? ' · MSI' : c.kind === 'recurring' ? (c.estimated ? ' · Recurrente (estimado)' : ' · Recurrente') : ''}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-black dark:text-white">{money(c.total)}</p>
                      {c.shares.length > 0 && <p className="text-[11px] text-black/45 dark:text-white/45 tabular-nums">tuyo {money(c.mine)}</p>}
                    </div>
                  </div>
                  {c.shares.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {c.shares.map(sh => {
                        const settled = Number(sh.settled) >= Number(sh.amount) - 0.004
                        return (
                          <span key={sh.person_id} className="text-[11px] px-2 py-0.5 rounded-full" style={{
                            background: settled ? 'rgba(52,211,153,0.14)' : 'rgba(127,127,127,0.14)',
                            color: settled ? GREEN : undefined,
                          }}>
                            {sh.person_name} {money(Number(sh.amount))}{settled ? ' ✓' : ''}
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

interface PersonMovement { key: string; name: string; date: string; kind: ClosingCharge['kind']; total: number; amount: number; settled: number }

/** What one person owes inside the given cards, grouped by card. */
function movementsOf(personId: string, cards: ClosingCard[]): { card: ClosingCard; rows: PersonMovement[] }[] {
  return cards
    .map(card => ({
      card,
      rows: card.charges.flatMap(c => c.shares.filter(sh => sh.person_id === personId).map(sh => ({
        key: `${c.kind}-${c.id}`, name: c.name, date: c.date, kind: c.kind, total: Number(c.total),
        amount: Number(sh.amount), settled: Number(sh.settled),
      }))),
    }))
    .filter(g => g.rows.length > 0)
}

/** The expanded part under a person: their movements, paid or pending. */
function PersonDetails({ groups, overallPending }: { groups: { card: ClosingCard; rows: PersonMovement[] }[]; overallPending?: number }) {
  if (groups.length === 0) {
    return <p className="text-xs text-black/45 dark:text-white/45 pb-3">Sin movimientos en este cierre.</p>
  }
  return (
    <div className="mb-3 ml-1 pl-3 border-l-2 border-black/10 dark:border-white/10 space-y-3">
      {groups.map(g => (
        <div key={g.card.account_id}>
          {groups.length > 1 && <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 dark:text-white/40 mb-0.5">{g.card.name}</p>}
          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
            {g.rows.map(r => {
              const done = r.settled >= r.amount - 0.004
              return (
                <div key={r.key} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-black dark:text-white truncate">{r.name}</p>
                    <p className="text-[11px] text-black/35 dark:text-white/35">
                      {fmtDate(r.date)}{r.kind === 'installment' ? ' · MSI' : r.kind === 'recurring' ? ' · Recurrente' : ''}
                      {r.total !== r.amount ? ` · total ${money(r.total)}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[13px] font-semibold tabular-nums text-black dark:text-white">{money(r.amount)}</p>
                    <p className="text-[11px]" style={{ color: done ? GREEN : undefined }}>
                      {done ? 'Pagado ✓' : r.settled > 0 ? `Falta ${money(r.amount - r.settled)}` : 'Pendiente'}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
      {overallPending !== undefined && overallPending > 0.004 && (
        <p className="text-[11px] text-black/45 dark:text-white/45">En todos tus cierres te debe {money(overallPending)} en total.</p>
      )}
    </div>
  )
}

export default function CierrePage() {
  const [data, setData] = useState<Closing | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [error, setError] = useState<boolean>(false)
  const [collect, setCollect] = useState<{ personId?: string } | null>(null)
  const [openPerson, setOpenPerson] = useState<string | null>(null)
  const [overall, setOverall] = useState<Record<string, number>>({})
  const [pay, setPay] = useState<{ card: Account; amount: number; newUsed: number } | null>(null)
  const [paySaving, setPaySaving] = useState<boolean>(false)
  const [payError, setPayError] = useState<string>('')

  function openPay(a: Account) {
    const row = data?.cards.find(c => c.account_id === a.id)
    const amount = row ? Math.max(row.total - row.paid, 0) : 0
    const used = Number(a.current_balance_used) || 0
    setPay({ card: a, amount, newUsed: Math.max(0, used - amount) })
    setPayError('')
  }
  async function confirmPay() {
    if (!pay) return
    setPaySaving(true); setPayError('')
    try {
      await payCardMonth(pay.card.id, { new_balance_used: pay.newUsed })
      setPay(null)
      getAccounts().then(setAccounts).catch(() => {})
      if (data) load(data.month, data.year)
    } catch (e: unknown) { setPayError(e instanceof Error ? e.message : 'Error') }
    finally { setPaySaving(false) }
  }
  async function liquidate(a: Account) {
    if (!confirm(`¿Liquidar la tarjeta "${a.name}"? Se saldarán todos los MSI vinculados y el saldo quedará en $0.`)) return
    try {
      await liquidateCard(a.id)
      getAccounts().then(setAccounts).catch(() => {})
      if (data) load(data.month, data.year)
    } catch (e: unknown) { alert(e instanceof Error ? e.message : 'Error') }
  }

  const load = useCallback((month?: number, year?: number) => {
    setError(false)
    getClosing(month, year).then(setData).catch(() => setError(true))
  }, [])

  useEffect(() => {
    load()
    getAccounts().then(setAccounts).catch(() => {})
    getPeople().then(ps => setOverall(Object.fromEntries(ps.map(p => [p.id, Number(p.pending_total)])))).catch(() => {})
  }, [load])

  function move(delta: number) {
    if (!data) return
    const idx = data.year * 12 + (data.month - 1) + delta
    load((idx % 12) + 1, Math.floor(idx / 12))
  }

  return (
    <AppLayout>
      <div className="max-w-5xl xl:max-w-[1400px] mx-auto pb-24 space-y-5">
        <div className="pt-1">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link href="/dashboard" aria-label="Volver a Finanzas" className="glass shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center text-black dark:text-white active:scale-95 transition-transform">
                <ArrowLeft size={24} />
              </Link>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-bold text-black dark:text-white">Cierre</h1>
                <p className="text-sm text-black/50 dark:text-white/50 mt-0.5">Qué pagar de cada tarjeta y qué te tienen que depositar</p>
              </div>
            </div>
            <div className="glass rounded-xl flex items-center self-stretch sm:self-auto justify-between">
              <button onClick={() => move(-1)} className="p-2.5 text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white" aria-label="Estado anterior"><ChevronLeft size={16} /></button>
              <span className="px-2 text-sm font-semibold text-black dark:text-white min-w-[96px] text-center">{data?.label ?? '…'}</span>
              <button onClick={() => move(1)} className="p-2.5 text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white" aria-label="Estado siguiente"><ChevronRight size={16} /></button>
            </div>
          </div>
        </div>

        {error ? (
          <p className="glass rounded-2xl p-5 text-sm text-black/50 dark:text-white/50">No se pudo cargar el cierre. Inténtalo de nuevo.</p>
        ) : !data ? (
          <div className="space-y-4">{[1, 2].map(i => <div key={i} className="h-40 rounded-2xl animate-pulse bg-black/5 dark:bg-white/5" />)}</div>
        ) : data.cards.length === 0 ? (
          <p className="glass rounded-2xl p-5 text-sm text-black/50 dark:text-white/50">
            Agrega una tarjeta de crédito con su día de corte en Finanzas para ver aquí tu cierre.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <Kpi label="Pagar a los bancos" value={money(data.total)} sub="suma de tus tarjetas" />
              <Kpi label="Es tuyo" value={money(data.mine)} />
              <Kpi label="Es de otros" value={money(data.others)} />
              <Kpi
                label="Por cobrar"
                value={data.to_collect > 0.004 ? money(data.to_collect) : 'Todo cobrado'}
                sub={data.to_collect > 0.004 ? 'de este cierre' : undefined}
                color={data.to_collect > 0.004 ? undefined : GREEN}
              />
            </div>

            {data.people.length > 0 && (
              <section className="glass rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[10px] font-bold uppercase tracking-widest text-black/40 dark:text-white/40">Personas en este cierre</h2>
                  <button onClick={() => setCollect({})} className="text-xs font-medium text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white">Registrar cobro</button>
                </div>
                <div className="mt-1 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {data.people.map(p => (
                    <PersonRow key={p.person_id} p={p} onCollect={id => setCollect({ personId: id })}
                      open={openPerson === p.person_id} onToggle={() => setOpenPerson(o => o === p.person_id ? null : p.person_id)}>
                      <PersonDetails groups={movementsOf(p.person_id, data.cards)} overallPending={overall[p.person_id]} />
                    </PersonRow>
                  ))}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 items-start">
              {data.cards.map(c => (
                <CardPanel key={c.account_id} card={c} account={accounts.find(a => a.id === c.account_id)} month={data.month} year={data.year}
                  onCollect={id => setCollect({ personId: id })} onChanged={() => load(data.month, data.year)}
                  onPay={openPay} onLiquidate={liquidate} />
              ))}
            </div>
          </>
        )}
      </div>

      {pay && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" onClick={() => setPay(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-5 bg-white dark:bg-(--surface-1) border border-black/10 dark:border-white/10 shadow-2xl space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-black dark:text-white">Pagar tarjeta · {pay.card.name}</h2>
              <button onClick={() => setPay(null)} className="p-1 rounded-lg text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white"><X size={16} /></button>
            </div>
            <p className="text-xs text-black/50 dark:text-white/40 bg-black/[0.03] dark:bg-white/[0.03] rounded-xl px-3 py-2">
              El monto sale de lo que debes pagar al banco en este estado de cuenta. Los MSI vinculados avanzarán 1 cuota automáticamente.
            </p>
            <label className="block text-xs text-black/50 dark:text-white/50">Pago a realizar
              <input type="number" min={0} step={0.01} value={pay.amount}
                onChange={e => { const v = Number(e.target.value); setPay({ ...pay, amount: v, newUsed: Math.max(0, (Number(pay.card.current_balance_used) || 0) - v) }) }}
                className="mt-1 w-full bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-black dark:text-white outline-none" />
            </label>
            <label className="block text-xs text-black/50 dark:text-white/50">Crédito usado después de pagar
              <input type="number" min={0} step={0.01} value={pay.newUsed}
                onChange={e => setPay({ ...pay, newUsed: Number(e.target.value) })}
                className="mt-1 w-full bg-black/[0.03] dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-black dark:text-white outline-none" />
              <span className="block text-[10px] text-black/35 dark:text-white/35 mt-1">Actual: {money(Number(pay.card.current_balance_used) || 0)} · Límite: {money(Number(pay.card.credit_limit) || 0)}</span>
            </label>
            {payError && <p className="text-xs text-(--neg) bg-(--neg)/10 rounded-xl px-3 py-2">{payError}</p>}
            <div className="flex gap-2">
              <button onClick={() => setPay(null)} className="flex-1 rounded-xl border border-black/10 dark:border-white/10 px-4 py-2.5 text-sm text-black/60 dark:text-white/60">Cancelar</button>
              <button onClick={confirmPay} disabled={paySaving} className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold bg-black text-white dark:bg-white dark:text-black disabled:opacity-50">{paySaving ? 'Guardando…' : 'Confirmar pago'}</button>
            </div>
          </div>
        </div>
      )}

      {collect && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" onClick={() => setCollect(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-5 bg-white dark:bg-(--surface-1) border border-black/10 dark:border-white/10 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-black dark:text-white">Registrar cobro</h2>
              <button onClick={() => setCollect(null)} className="p-1 rounded-lg text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white"><X size={16} /></button>
            </div>
            <CobroForm
              accounts={accounts}
              defaultPersonId={collect.personId}
              onCancel={() => setCollect(null)}
              onDone={() => { setCollect(null); if (data) load(data.month, data.year); getAccounts().then(setAccounts).catch(() => {}) }}
            />
          </div>
        </div>
      )}
    </AppLayout>
  )
}

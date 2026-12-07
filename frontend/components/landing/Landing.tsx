'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import PlanetIcon from '@/components/ui/PlanetIcon'
import {
  COPY, DECISIONS, EMAIL, LAYERS, LINKEDIN_URL, MODULES, PALETTES, PROMPTS, REPO_URL, SHOTS, type Lang,
} from './content'

const LANGS: Lang[] = ['es', 'en']
const PHONES = [
  { file: 'm-home', alt: 'altHome' },
  { file: 'm-eventos', alt: 'altCal' },
  { file: 'm-listas', alt: 'altLists' },
] as const

const external = { target: '_blank', rel: 'noopener noreferrer' }
const h2 = 'text-[32px] font-bold'

/** Public page at "/" for visitors without a session */
export default function Landing() {
  // Only mounted on the client, so the browser language can be read right away
  const [lang, setLang] = useState<Lang>(() => (navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en'))
  const [paletteIndex, setPaletteIndex] = useState<number>(0)
  const [shotIndex, setShotIndex] = useState<number>(0)
  const [sent, setSent] = useState<number[]>([])

  useEffect(() => {
    document.documentElement.lang = lang
    return () => { document.documentElement.lang = 'es' }
  }, [lang])

  useEffect(() => {
    document.documentElement.style.scrollBehavior = 'smooth'
    return () => { document.documentElement.style.scrollBehavior = '' }
  }, [])

  const c = COPY[lang]
  const t = PALETTES[paletteIndex]
  const shot = SHOTS[shotIndex]
  const balance = 11500 - sent.reduce((sum, i) => sum + PROMPTS[i].cost, 0)

  const muted = { color: t.muted }
  const outline = { border: `1px solid ${t.line}` }
  const card = { background: t.card, border: `1px solid ${t.line}` }
  const solid = { background: t.accent, color: t.onAccent }
  const toggle = (active: boolean) => ({ background: active ? t.accent : 'transparent', color: active ? t.onAccent : t.ink })

  return (
    <div className="min-h-screen w-full" style={{ background: t.bg, color: t.ink }}>
      <div className="mx-auto w-full max-w-[1168px] px-6">
        <header className="flex flex-wrap items-center justify-between gap-4 py-6">
          <div className="flex items-center gap-2.5 text-2xl font-semibold">
            <PlanetIcon size={40} /> friday
          </div>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
            <div role="group" aria-label={c.langLabel} className="flex gap-1 rounded-xl p-[3px]" style={outline}>
              {LANGS.map(l => (
                <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={l === lang}
                  className="min-h-[38px] min-w-11 rounded-[9px] text-[13px] font-semibold" style={toggle(l === lang)}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
            <a href="#capturas">{c.navShots}</a>
            <a href="#modulos">{c.navModules}</a>
            <a href="#tecnico">{c.navTech}</a>
            <a href={REPO_URL} {...external}>{c.navCode}</a>
            <a href={LINKEDIN_URL} {...external}>LinkedIn</a>
            <Link href="/login" className="rounded-xl px-[18px] py-3 font-semibold" style={outline}>{c.login}</Link>
          </nav>
        </header>

        <main>
          <section className="flex flex-wrap items-center gap-12 pt-14 pb-[72px]">
            <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6">
              <div className="text-sm" style={muted}>{c.tagline}</div>
              <h1 className="text-[clamp(40px,6vw,64px)] font-bold leading-[1.05] tracking-tight">
                {c.h1a} <span style={{ color: t.accent }}>{c.h1b}</span>.
              </h1>
              <p className="max-w-[520px] text-lg leading-relaxed" style={muted}>{c.intro}</p>
              <div className="flex flex-wrap gap-3">
                <a href={REPO_URL} {...external} className="rounded-[14px] px-6 py-4 font-semibold" style={solid}>{c.ctaCode}</a>
                <a href={LINKEDIN_URL} {...external} className="rounded-[14px] px-6 py-4 font-semibold" style={outline}>LinkedIn</a>
              </div>
              <div className="flex flex-col gap-2.5">
                <div className="text-[13px]" style={muted}>{c.themesHint}</div>
                <div className="flex flex-wrap gap-2">
                  {PALETTES.map((p, i) => (
                    <button key={p.name.en} type="button" onClick={() => setPaletteIndex(i)} aria-pressed={i === paletteIndex}
                      className="min-h-11 rounded-xl px-4 text-[13px] font-semibold"
                      style={{ background: p.bg, color: p.accent, border: `2px solid ${i === paletteIndex ? p.accent : p.line}` }}>
                      {p.name[lang]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-4 rounded-3xl p-6" style={{ ...card, boxShadow: `0 30px 90px ${t.glow}` }}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-lg font-semibold">{c.assistant}</div>
                <div className="text-xs" style={muted}>{c.fake}</div>
              </div>
              <div className="rounded-2xl p-4" style={outline}>
                <div className="text-[13px]" style={muted}>{c.available}</div>
                <div className="text-4xl font-bold">${balance.toLocaleString('en-US')}</div>
                <div className="text-[13px]" style={muted}>{c.income}</div>
              </div>
              <div className="flex min-h-[168px] flex-col gap-2.5 text-sm leading-normal" aria-live="polite">
                {sent.length === 0 && <div style={muted}>{c.hint}</div>}
                {sent.slice(-2).map(i => (
                  <div key={i} className="flex flex-col gap-2">
                    <div className="max-w-[85%] self-end rounded-[14px] px-3.5 py-2.5" style={solid}>{PROMPTS[i].q[lang]}</div>
                    <div className="max-w-[85%] self-start rounded-[14px] px-3.5 py-2.5" style={outline}>{PROMPTS[i].a[lang]}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2 pt-4" style={{ borderTop: `1px solid ${t.line}` }}>
                {sent.length < PROMPTS.length && (
                  <div className="text-right text-xs uppercase tracking-[0.08em]" style={muted}>{c.suggest}</div>
                )}
                {PROMPTS.map((p, i) => sent.includes(i) ? null : (
                  <button key={i} type="button" onClick={() => setSent([...sent, i])}
                    className="flex min-h-11 max-w-full items-center gap-2.5 self-end rounded-full py-2.5 pr-3.5 pl-[18px] text-left text-sm"
                    style={{ border: `1px dashed ${t.accent}`, color: t.accent }}>
                    <span>{p.q[lang]}</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                      <path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4Z" />
                    </svg>
                  </button>
                ))}
                <button type="button" onClick={() => setSent([])} className="min-h-11 text-[13px]" style={muted}>{c.reset}</button>
              </div>
            </div>
          </section>

          <section id="capturas" className="flex flex-col gap-5 py-10">
            <div>
              <h2 className={`${h2} mb-2`}>{c.looks}</h2>
              <p className="text-sm" style={muted}>{c.looksNote}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SHOTS.map((s, i) => (
                <button key={s.file} type="button" onClick={() => setShotIndex(i)} aria-pressed={i === shotIndex}
                  className="min-h-11 rounded-xl px-4 text-sm font-semibold" style={{ ...outline, ...toggle(i === shotIndex) }}>
                  {s.name[lang]}
                </button>
              ))}
            </div>
            <img src={`/landing/${shot.file}.jpg`} alt={shot.caption[lang]} width={1440} height={900}
              className="h-auto w-full rounded-[18px]" style={{ ...outline, aspectRatio: '16 / 10', boxShadow: `0 30px 90px ${t.glow}` }} />
            <p className="text-[15px] leading-relaxed" style={muted}>{shot.caption[lang]}</p>
            <h3 className="mt-7 text-xl font-bold">{c.phone}</h3>
            <div className="flex flex-wrap justify-center gap-6">
              {PHONES.map(p => (
                <img key={p.file} src={`/landing/${p.file}.jpg`} alt={c[p.alt]} width={780} height={1688} loading="lazy"
                  className="h-auto w-[260px] max-w-full rounded-[32px] border-8 border-[#1c1c20]" />
              ))}
            </div>
          </section>

          <section id="modulos" className="flex flex-col gap-7 py-14">
            <h2 className={h2}>{c.what}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
              {MODULES.map(m => (
                <div key={m.name.en} className="rounded-[18px] p-[22px]" style={card}>
                  <h3 className="mb-2 text-lg font-bold">{m.name[lang]}</h3>
                  <p className="text-sm leading-relaxed" style={muted}>{m.text[lang]}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="tecnico" className="flex flex-col gap-7 py-14">
            <h2 className={h2}>{c.how}</h2>
            <div className="flex flex-wrap items-stretch gap-3">
              {LAYERS.map(l => (
                <div key={l.name.en} className="flex-[1_1_220px] rounded-[18px] p-5" style={outline}>
                  <div className="text-[13px] font-semibold" style={{ color: t.accent }}>{l.name[lang]}</div>
                  <div className="mt-2 text-[15px] leading-relaxed">{l.tech[lang]}</div>
                </div>
              ))}
            </div>
            <h3 className="mt-4 text-xl font-bold">{c.decTitle}</h3>
            <div>
              {DECISIONS.map(d => (
                <div key={d.name.en} className="flex flex-wrap gap-x-8 gap-y-2 py-5" style={{ borderTop: `1px solid ${t.line}` }}>
                  <div className="flex-[1_1_260px] font-semibold">{d.name[lang]}</div>
                  <div className="min-w-0 flex-[2_1_420px] text-sm leading-[1.7]" style={muted}>{d.text[lang]}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="my-10 flex flex-wrap items-center justify-between gap-6 rounded-3xl p-10" style={card}>
            <div>
              <h2 className="mb-2 text-[26px] font-bold">{c.haveAccount}</h2>
              <p className="text-[15px]" style={muted}>{c.invite}</p>
            </div>
            <Link href="/login" className="rounded-[14px] px-7 py-4 font-semibold" style={solid}>{c.login}</Link>
          </section>
        </main>

        <footer className="pt-6 pb-10 text-[13px]" style={muted}>
          {c.footer} · <a href={LINKEDIN_URL} {...external} className="underline">LinkedIn</a> · <a href={`mailto:${EMAIL}`} className="underline">{EMAIL}</a>
        </footer>
      </div>
    </div>
  )
}

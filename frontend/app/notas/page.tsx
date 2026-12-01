'use client'

import { useEffect, useState, useMemo, useRef } from 'react'
import AppLayout from '@/components/layout/AppLayout'
import { getNotes, createNote, updateNote, deleteNote, toggleNotePin, getMe, shareResource } from '@/lib/api'
import { Note, SharedUser } from '@/lib/types'
import ShareSection from '@/components/ShareSection'
import { Pin, Trash2, Plus, Search, X, Users } from 'lucide-react'
import { NOTE_LABELS } from '@/lib/labels'
import { useHiddenOptions, visibleOptions } from '@/lib/useHiddenOptions'

// ─── Constants ────────────────────────────────────────────────────────────────

const LABELS = ['Todas', ...NOTE_LABELS]
const HIDE_KEY = 'note_labels' as const

const COLOR_OPTIONS = [
  { key: 'rojo',     dot: '#EF4444' },
  { key: 'verde',    dot: '#14B8A6' },
  { key: 'amarillo', dot: '#EAB308' },
  { key: 'morado',   dot: '#A855F7' },
  { key: 'azul',     dot: '#3B82F6' },
  { key: 'rosa',     dot: '#EC4899' },
]

const CARD_BG_DARK: Record<string, { bg: string; border: string }> = {
  default:   { bg: 'rgba(255,255,255,0.04)',  border: 'rgba(255,255,255,0.09)' },
  rojo:      { bg: 'rgba(120,15,15,0.55)',    border: 'rgba(220,60,60,0.25)' },
  verde:     { bg: 'rgba(10,65,58,0.55)',     border: 'rgba(20,155,135,0.25)' },
  amarillo:  { bg: 'rgba(85,72,0,0.55)',      border: 'rgba(185,158,0,0.25)' },
  morado:    { bg: 'rgba(62,22,110,0.55)',    border: 'rgba(135,65,215,0.25)' },
  azul:      { bg: 'rgba(14,36,92,0.55)',     border: 'rgba(45,95,215,0.25)' },
  rosa:      { bg: 'rgba(102,16,66,0.55)',    border: 'rgba(215,48,135,0.25)' },
}

const CARD_BG_LIGHT: Record<string, { bg: string; border: string }> = {
  default:   { bg: 'rgba(255,255,255,0.6)',  border: 'rgba(255,255,255,0.85)' },
  rojo:      { bg: 'rgba(254,226,226,0.65)', border: 'rgba(254,202,202,0.9)' },
  verde:     { bg: 'rgba(204,251,241,0.65)', border: 'rgba(153,246,228,0.9)' },
  amarillo:  { bg: 'rgba(254,249,195,0.65)', border: 'rgba(253,230,138,0.9)' },
  morado:    { bg: 'rgba(243,232,255,0.65)', border: 'rgba(233,213,255,0.9)' },
  azul:      { bg: 'rgba(219,234,254,0.65)', border: 'rgba(191,219,254,0.9)' },
  rosa:      { bg: 'rgba(252,231,243,0.65)', border: 'rgba(251,207,232,0.9)' },
}

const LABEL_STYLE_DARK: Record<string, { bg: string; color: string }> = {
  Trabajo:  { bg: 'rgba(13,148,136,0.25)',  color: '#2DD4BF' },
  Personal: { bg: 'rgba(124,58,237,0.25)',  color: '#C084FC' },
  Hogar:    { bg: 'rgba(5,150,105,0.25)',   color: '#4ADE80' },
  Finanzas: { bg: 'rgba(217,119,6,0.25)',   color: '#FBBF24' },
  Ideas:    { bg: 'rgba(225,29,72,0.25)',   color: '#FB7185' },
}

const LABEL_STYLE_LIGHT: Record<string, { bg: string; color: string }> = {
  Trabajo:  { bg: '#CCFBF1', color: '#0D9488' },
  Personal: { bg: '#F3E8FF', color: '#7C3AED' },
  Hogar:    { bg: '#DCFCE7', color: '#16A34A' },
  Finanzas: { bg: '#FEF9C3', color: '#B45309' },
  Ideas:    { bg: '#FFE4E6', color: '#E11D48' },
}

// ─── Hooks ────────────────────────────────────────────────────────────────────

function useIsDark() {
  const [isDark, setIsDark] = useState(true)
  useEffect(() => {
    const check = () => setIsDark(document.documentElement.classList.contains('dark'))
    check()
    const obs = new MutationObserver(check)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return isDark
}

// ─── NoteCard ─────────────────────────────────────────────────────────────────

interface NoteCardProps {
  note: Note
  isDark: boolean
  onPin: () => void
  onDelete: () => void
  onEdit: (note: Note) => void
}

function NoteCard({ note, isDark, onPin, onDelete, onEdit }: NoteCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const palette = isDark ? CARD_BG_DARK : CARD_BG_LIGHT
  const { bg, border } = palette[note.color] ?? palette.default
  const labelStyle = isDark
    ? (LABEL_STYLE_DARK[note.label ?? ''] ?? { bg: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' })
    : (LABEL_STYLE_LIGHT[note.label ?? ''] ?? { bg: '#F3F4F6', color: '#374151' })

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete()
    } else {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 2500)
    }
  }

  return (
    <div
      className="rounded-2xl p-4 flex flex-col gap-2 cursor-pointer transition-all duration-200 backdrop-blur-xl backdrop-saturate-150 shadow-[0_2px_10px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_14px_rgba(0,0,0,0.4)] hover:shadow-[0_6px_22px_rgba(0,0,0,0.14)] dark:hover:shadow-[0_6px_24px_rgba(0,0,0,0.58)] hover:-translate-y-0.5"
      style={{ background: bg, border: `1px solid ${border}` }}
      onClick={() => onEdit(note)}
    >
      {/* Title row */}
      <div className="flex items-start justify-between gap-2">
        <h3 className={`font-bold text-base leading-snug flex-1 ${isDark ? 'text-white' : 'text-gray-900'}`}>
          {note.title}
        </h3>
        <button
          onClick={e => { e.stopPropagation(); onPin() }}
          className="flex-shrink-0 mt-0.5 transition-all duration-200 hover:scale-110"
          title={note.is_pinned ? 'Desfijar' : 'Fijar'}
        >
          <Pin
            size={16}
            className={note.is_pinned
              ? 'fill-current'
              : 'opacity-30 hover:opacity-70'}
            style={{ color: note.is_pinned ? 'var(--brand-from)' : (isDark ? '#fff' : '#374151') }}
          />
        </button>
      </div>

      {/* Content preview */}
      {note.content && (
        <p className={`text-sm leading-relaxed line-clamp-2 ${isDark ? 'text-white/65' : 'text-gray-600'}`}>
          {note.content}
        </p>
      )}

      {/* Footer: label + trash */}
      <div className="flex items-center justify-between mt-1" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          {note.label && (
            <span
              className="text-xs font-medium px-2.5 py-0.5 rounded-full"
              style={{ background: labelStyle.bg, color: labelStyle.color }}
            >
              {note.label}
            </span>
          )}
          {(!note.is_owner || note.shared_with.length > 0) && (
            <span className={`flex items-center gap-1 text-xs ${isDark ? 'text-white/45' : 'text-gray-500'}`}>
              <Users size={12} /> {note.is_owner ? note.shared_with.length : `de ${note.owner_name ?? 'alguien'}`}
            </span>
          )}
        </div>
        {note.is_owner && <button
          onClick={handleDelete}
          className={`transition-all duration-200 hover:scale-110 ${
            confirmDelete
              ? 'text-red-500'
              : isDark ? 'text-white/30 hover:text-red-400' : 'text-gray-400 hover:text-red-500'
          }`}
          title={confirmDelete ? 'Clic para confirmar' : 'Eliminar'}
        >
          <Trash2 size={15} />
        </button>}
      </div>
    </div>
  )
}

// ─── NoteForm + Modal ─────────────────────────────────────────────────────────

interface FormState {
  title: string
  content: string
  label: string
  color: string
  is_pinned: boolean
}

const EMPTY_FORM: FormState = { title: '', content: '', label: '', color: 'default', is_pinned: false }

interface NoteFormProps {
  isDark: boolean
  initial?: FormState
  // Existing note being edited (undefined when creating)
  note?: Note
  meId?: string
  onSharedChange?: (id: string, sharedWith: SharedUser[]) => void
  onLeft?: (id: string) => void
  onSave: (data: FormState, shareEmails: string[]) => void
  onCancel: () => void
}

function NoteForm({ isDark, initial, note, meId, onSharedChange, onLeft, onSave, onCancel }: NoteFormProps) {
  const [form, setForm] = useState<FormState>(initial ?? EMPTY_FORM)
  const hiddenLabels = useHiddenOptions(HIDE_KEY)
  const [pendingShare, setPendingShare] = useState<SharedUser[]>([])
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [form.content])

  return (
    <div
      className="rounded-2xl p-5"
      style={{
        background: isDark ? 'rgba(20,20,20,0.98)' : '#FFFFFF',
        border: `1px solid ${isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB'}`,
      }}
    >
      <input
        autoFocus
        placeholder="Título"
        value={form.title}
        onChange={e => setForm({ ...form, title: e.target.value })}
        className={`w-full bg-transparent font-semibold text-lg outline-none placeholder-current mb-3 ${
          isDark ? 'text-white placeholder-white/30' : 'text-gray-900 placeholder-gray-400'
        }`}
      />
      <textarea
        ref={textareaRef}
        placeholder="Escribe algo..."
        value={form.content}
        onChange={e => setForm({ ...form, content: e.target.value })}
        rows={4}
        className={`w-full bg-transparent text-sm leading-relaxed outline-none resize-none placeholder-current mb-4 overflow-hidden ${
          isDark ? 'text-white/80 placeholder-white/30' : 'text-gray-700 placeholder-gray-400'
        }`}
      />

      {/* Label selector */}
      <div className="flex flex-wrap gap-2 mb-4">
        {visibleOptions(LABELS.slice(1), hiddenLabels, form.label).map(l => {
          const lsDark = LABEL_STYLE_DARK[l] ?? { bg: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' }
          const lsLight = LABEL_STYLE_LIGHT[l] ?? { bg: '#F3F4F6', color: '#374151' }
          const ls = isDark ? lsDark : lsLight
          const active = form.label === l
          return (
            <button
              key={l}
              onClick={() => setForm({ ...form, label: form.label === l ? '' : l })}
              className="text-xs font-medium px-3 py-1 rounded-full transition-all duration-150"
              style={active
                ? { background: ls.bg, color: ls.color, border: `1.5px solid ${ls.color}` }
                : {
                    background: isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6',
                    color: isDark ? 'rgba(255,255,255,0.5)' : '#6B7280',
                    border: '1.5px solid transparent',
                  }
              }
            >
              {l}
            </button>
          )
        })}
      </div>

      {/* Color swatches */}
      <div className="flex items-center gap-2 mb-4">
        <button
          onClick={() => setForm({ ...form, color: 'default' })}
          className="w-6 h-6 rounded-full border-2 transition-all duration-150"
          style={{
            background: isDark ? 'rgba(255,255,255,0.15)' : '#E5E7EB',
            borderColor: form.color === 'default' ? (isDark ? '#fff' : '#374151') : 'transparent',
          }}
          title="Sin color"
        />
        {COLOR_OPTIONS.map(c => (
          <button
            key={c.key}
            onClick={() => setForm({ ...form, color: c.key })}
            className="w-6 h-6 rounded-full border-2 transition-all duration-150 hover:scale-110"
            style={{
              background: c.dot,
              borderColor: form.color === c.key ? (isDark ? '#fff' : '#374151') : 'transparent',
            }}
            title={c.key}
          />
        ))}
      </div>

      {/* Sharing */}
      <div className="mb-4">
        <ShareSection
          resourceType="note"
          resourceId={note?.id}
          isOwner={note?.is_owner ?? true}
          ownerName={note?.owner_name}
          sharedWith={note?.shared_with ?? []}
          pending={pendingShare}
          onPendingChange={setPendingShare}
          meId={meId}
          onSharedChange={sw => note && onSharedChange?.(note.id, sw)}
          onLeft={() => note && onLeft?.(note.id)}
        />
      </div>

      {/* Footer row */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setForm({ ...form, is_pinned: !form.is_pinned })}
          className={`flex items-center gap-1.5 text-sm transition-all duration-150 ${
            form.is_pinned
              ? 'text-pink-400'
              : isDark ? 'text-white/40 hover:text-white/70' : 'text-gray-400 hover:text-gray-700'
          }`}
        >
          <Pin size={14} className={form.is_pinned ? 'fill-current' : ''} />
          Fijar
        </button>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className={`text-sm px-4 py-1.5 rounded-xl transition-all duration-150 ${
              isDark
                ? 'text-white/50 hover:text-white/80 hover:bg-white/[0.06]'
                : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100'
            }`}
          >
            Cancelar
          </button>
          <button
            onClick={() => { if (form.title.trim()) onSave(form, pendingShare.map(p => p.email)) }}
            disabled={!form.title.trim()}
            className="text-sm px-5 py-1.5 rounded-xl font-semibold text-white transition-all duration-150 disabled:opacity-40 hover:opacity-90 active:scale-[0.98]"
            style={{ background: 'linear-gradient(135deg, var(--brand-from), var(--brand-to))', color: 'var(--brand-on)' }}
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  )
}

function NoteModal({ isDark, children, onClose }: { isDark: boolean; children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <>
      <style>{`
        .note-modal-inner::-webkit-scrollbar { width: 4px; }
        .note-modal-inner::-webkit-scrollbar-track { background: transparent; }
        .note-modal-inner::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }
        .note-modal-inner::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.3); }
      `}</style>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
        onClick={onClose}
      >
        <div
          className="note-modal-inner w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-2xl shadow-2xl"
          style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.15) transparent' }}
          onClick={e => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NotasPage() {
  const isDark = useIsDark()
  const [notes, setNotes] = useState<Note[]>([])
  const [loading, setLoading] = useState(true)
  const [activeLabel, setActiveLabel] = useState('Todas')
  const hiddenLabels = useHiddenOptions(HIDE_KEY)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingNote, setEditingNote] = useState<Note | null>(null)
  const [meId, setMeId] = useState<string | undefined>(undefined)

  useEffect(() => {
    getMe().then(u => setMeId(u.id)).catch(() => {})
    load()
    if (new URLSearchParams(window.location.search).get('new') === '1') {
      setShowForm(true)
    }
  }, [])

  async function load() {
    try {
      const data = await getNotes()
      setNotes(data)
    } finally {
      setLoading(false)
    }
  }

  async function handleCreate(form: FormState, shareEmails: string[]) {
    let note = await createNote({
      title: form.title,
      content: form.content || null,
      label: form.label || null,
      color: form.color,
      is_pinned: form.is_pinned,
    })
    for (const email of shareEmails) {
      try {
        const res = await shareResource('note', note.id, email)
        note = { ...note, shared_with: res.shared_with }
      } catch { /* the note exists; sharing can be retried from its form */ }
    }
    setNotes(prev => [note, ...prev].sort((a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0)))
    setShowForm(false)
  }

  function handleSharedChange(id: string, sharedWith: SharedUser[]) {
    setNotes(prev => prev.map(n => n.id === id ? { ...n, shared_with: sharedWith } : n))
    setEditingNote(prev => prev && prev.id === id ? { ...prev, shared_with: sharedWith } : prev)
  }

  function handleLeft(id: string) {
    setNotes(prev => prev.filter(n => n.id !== id))
    setEditingNote(null)
  }

  async function handleEdit(form: FormState) {
    if (!editingNote) return
    const updated = await updateNote(editingNote.id, {
      title: form.title,
      content: form.content || null,
      label: form.label || null,
      color: form.color,
      is_pinned: form.is_pinned,
    })
    setNotes(prev => prev.map(n => n.id === updated.id ? updated : n))
    setEditingNote(null)
  }

  async function handleDelete(id: string) {
    await deleteNote(id)
    setNotes(prev => prev.filter(n => n.id !== id))
  }

  async function handlePin(id: string) {
    const updated = await toggleNotePin(id)
    setNotes(prev =>
      prev
        .map(n => n.id === updated.id ? updated : n)
        .sort((a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0) || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    )
  }

  const filtered = useMemo(() => {
    return notes.filter(n => {
      const matchesLabel = activeLabel === 'Todas' || n.label === activeLabel
      const q = search.toLowerCase()
      const matchesSearch = !q || n.title.toLowerCase().includes(q) || (n.content ?? '').toLowerCase().includes(q)
      return matchesLabel && matchesSearch
    })
  }, [notes, activeLabel, search])

  const pinned = filtered.filter(n => n.is_pinned)
  const others = filtered.filter(n => !n.is_pinned)

  const sectionLabelStyle = {
    fontSize: '11px',
    fontWeight: 700,
    letterSpacing: '0.1em',
    color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.4)',
  }

  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto pb-24">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-4xl font-bold" style={{ background: 'linear-gradient(135deg, var(--brand-from), var(--brand-to))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Notas
            </h1>
            <p className={`text-sm mt-0.5 ${isDark ? 'text-white/45' : 'text-gray-500'}`}>
              {notes.length} {notes.length === 1 ? 'nota activa' : 'notas activas'}
            </p>
            <button
              onClick={() => { setShowForm(true); setEditingNote(null) }}
              className={`mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium border transition-all ${isDark ? 'bg-white/[0.04] border-white/10 text-white/70 hover:bg-white/[0.08] hover:text-white' : 'bg-black/[0.03] border-black/10 text-gray-600 hover:bg-black/[0.06] hover:text-gray-900'}`}
            >
              <Plus size={18} /> Nueva nota
            </button>
          </div>

          {/* Search */}
          <div className="relative flex-shrink-0 w-48 sm:w-64">
            <Search size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-white/35' : 'text-gray-400'}`} />
            <input
              type="text"
              placeholder="Buscar..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className={`w-full pl-8 pr-8 py-2 rounded-full text-sm outline-none transition-all ${
                isDark
                  ? 'bg-white/[0.07] border border-white/[0.08] text-white placeholder-white/35 focus:border-white/20'
                  : 'bg-black/[0.04] border border-black/[0.08] text-gray-900 placeholder-gray-400 focus:border-black/20'
              }`}
            />
            {search && (
              <button onClick={() => setSearch('')} className={`absolute right-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-white/40 hover:text-white/70' : 'text-gray-400 hover:text-gray-600'}`}>
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Label filter tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {['Todas', ...visibleOptions(LABELS.slice(1), hiddenLabels, activeLabel)].map(l => (
            <button
              key={l}
              onClick={() => setActiveLabel(l)}
              className="text-sm px-4 py-1.5 rounded-full font-medium transition-all duration-150"
              style={activeLabel === l
                ? { background: 'var(--brand-solid)', color: 'var(--brand-on)' }
                : {
                    background: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)',
                    color: isDark ? 'rgba(255,255,255,0.6)' : '#374151',
                    border: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(0,0,0,0.07)',
                  }
              }
            >
              {l}
            </button>
          ))}
        </div>

        {/* Create modal */}
        {showForm && (
          <NoteModal isDark={isDark} onClose={() => setShowForm(false)}>
            <NoteForm
              isDark={isDark}
              onSave={handleCreate}
              onCancel={() => setShowForm(false)}
            />
          </NoteModal>
        )}

        {/* Edit modal */}
        {editingNote && (
          <NoteModal isDark={isDark} onClose={() => setEditingNote(null)}>
            <NoteForm
              isDark={isDark}
              initial={{
                title: editingNote.title,
                content: editingNote.content ?? '',
                label: editingNote.label ?? '',
                color: editingNote.color,
                is_pinned: editingNote.is_pinned,
              }}
              note={editingNote}
              meId={meId}
              onSharedChange={handleSharedChange}
              onLeft={handleLeft}
              onSave={handleEdit}
              onCancel={() => setEditingNote(null)}
            />
          </NoteModal>
        )}

        {loading ? (
          <div className="flex justify-center py-20">
            <div className={`h-6 w-6 animate-spin rounded-full border-2 ${isDark ? 'border-white/20 border-t-white' : 'border-black/20 border-t-black'}`} />
          </div>
        ) : (
          <>
            {/* Fijadas */}
            {pinned.length > 0 && (
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-3">
                  <Pin size={11} style={{ color: 'var(--brand-from)' }} className="fill-current" />
                  <span style={sectionLabelStyle}>FIJADAS</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pinned.map(note => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      isDark={isDark}
                      onPin={() => handlePin(note.id)}
                      onDelete={() => handleDelete(note.id)}
                      onEdit={n => { setEditingNote(n); setShowForm(false) }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Otras */}
            {others.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span style={sectionLabelStyle}>OTRAS</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {others.map(note => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      isDark={isDark}
                      onPin={() => handlePin(note.id)}
                      onDelete={() => handleDelete(note.id)}
                      onEdit={n => { setEditingNote(n); setShowForm(false) }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Empty state */}
            {filtered.length === 0 && !showForm && (
              <div className={`text-center py-20 ${isDark ? 'text-white/30' : 'text-gray-400'}`}>
                <p className="text-lg font-medium mb-1">Sin notas</p>
                <p className="text-sm">Toca «Nueva nota» para crear una</p>
              </div>
            )}
          </>
        )}
      </div>

    </AppLayout>
  )
}

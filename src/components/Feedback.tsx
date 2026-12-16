import { useEffect, useRef, useState } from 'react'
import { addNote, CATEGORIES, updateNote, useNotes, type Category, type Note, type Target } from '../state/feedback'
import { IComment, IThumb, IX } from './Icons'

/** Category chips + thumbs + text. Used for new comments and for editing existing ones. */
export function NoteForm({ target, label, placeholder, onDone, autoFocus, editing, defaultCategory = 'other' }: { target: Target; label: string; placeholder: string; onDone?: () => void; autoFocus?: boolean; editing?: Note; defaultCategory?: Category }) {
  const [text, setText] = useState(editing?.text ?? '')
  const [rating, setRating] = useState<'up' | 'down' | undefined>(editing?.rating)
  const [category, setCategory] = useState<Category>(editing?.category ?? defaultCategory)
  const [saved, setSaved] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (autoFocus) ta.current?.focus()
  }, [autoFocus])
  const can = text.trim().length > 0 || !!rating
  const submit = () => {
    if (!can) return
    if (editing) updateNote(editing.id, { text, rating, category })
    else addNote({ text, rating, category, target, label })
    if (!editing) {
      setText('')
      setRating(undefined)
      setCategory(defaultCategory)
    }
    setSaved(true)
    onDone?.()
  }
  const thumb = (r: 'up' | 'down', aria: string) => (
    <button type="button" onClick={() => { setRating(rating === r ? undefined : r); setSaved(false) }} aria-pressed={rating === r} aria-label={aria} className={`flex h-11 w-11 items-center justify-center rounded-xl border ${rating === r ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-ink'}`}>
      <IThumb down={r === 'down'} />
    </button>
  )
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit() }} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of feedback">
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={category === c.id} title={c.hint} onClick={() => { setCategory(c.id); setSaved(false) }} className={`min-h-9 rounded-full border px-3 text-[13.5px] ${category === c.id ? 'border-accent bg-accent/15 text-ink' : 'border-line text-muted hover:text-ink'}`}>
            {c.label}
          </button>
        ))}
      </div>
      <textarea
        ref={ta}
        value={text}
        onChange={(e) => { setText(e.target.value); setSaved(false) }}
        rows={4}
        placeholder={placeholder}
        aria-label="Comment"
        className="w-full resize-y rounded-xl border border-line bg-bg px-3 py-2.5 text-[16px] leading-snug text-ink placeholder:text-faint focus:border-accent focus:outline-none"
      />
      <div className="flex items-center gap-2">
        {thumb('up', 'I liked this')}
        {thumb('down', 'I did not like this')}
        {saved && <span className="ml-1 text-[14px] text-accent" role="status">Saved on this device</span>}
        <button type="submit" disabled={!can} className="ml-auto min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-ink disabled:opacity-40">
          {editing ? 'Save changes' : 'Save comment'}
        </button>
      </div>
    </form>
  )
}

export function FeedbackSheet({ target, label, context, onClose, editing, defaultCategory }: { target: Target; label: string; context: string; onClose: () => void; editing?: Note; defaultCategory?: Category }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={editing ? 'Edit comment' : 'Leave a comment'}>
      <div className="rise max-h-[92%] w-full max-w-[580px] overflow-y-auto rounded-2xl border border-line bg-surface p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-3">
          <div className="flex-1">
            <div className="text-[13px] text-faint">{editing ? 'Edit comment on' : 'Comment on'} {context}</div>
            <div className="font-display text-[18px] leading-tight font-bold text-ink">{label}</div>
          </div>
          <button onClick={onClose} className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink" aria-label="Close">
            <IX />
          </button>
        </div>
        <NoteForm target={target} label={label} editing={editing} defaultCategory={defaultCategory} placeholder="What was wrong, unclear, too easy or great? Be as specific as you like." onDone={() => setTimeout(onClose, 500)} autoFocus />
      </div>
    </div>
  )
}

const sameTarget = (a: Target, b: Target) => JSON.stringify({ ...a, params: undefined, seed: undefined }) === JSON.stringify({ ...b, params: undefined, seed: undefined })

/** Speech-bubble button that opens a comment sheet for one place in the app. */
export function FeedbackButton({ target, label, context, size = 'md', text, defaultCategory }: { target: Target | (() => Target); label: string; context: string; size?: 'sm' | 'md'; text?: string; defaultCategory?: Category }) {
  const [open, setOpen] = useState<Target | null>(null)
  const resolved = typeof target === 'function' ? null : target
  const has = useNotes().some((n) => resolved && sameTarget(n.target, resolved))
  const cls = size === 'sm' ? 'h-9 min-w-9 rounded-lg' : 'h-11 min-w-11 rounded-xl'
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(typeof target === 'function' ? target() : target) }}
        aria-label={`Comment on ${context}`}
        title={`Leave feedback on ${context}`}
        className={`flex flex-none items-center justify-center gap-1.5 border px-2 ${cls} ${has ? 'border-accent text-accent' : 'border-line text-muted hover:text-ink'}`}
      >
        <IComment size={size === 'sm' ? 17 : 20} />
        {text && <span className="text-[13px]">{text}</span>}
      </button>
      {open && <FeedbackSheet target={open} label={label} context={context} defaultCategory={defaultCategory} onClose={() => setOpen(null)} />}
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import { addNote } from '../state/feedback'
import { IThumb, IX } from './Icons'

/** Thumbs + text box; used in the per-card sheet and in the feed's check-in card. */
export function NoteForm({ card, placeholder, onDone, autoFocus }: { card?: { id: string; hook: string }; placeholder: string; onDone?: () => void; autoFocus?: boolean }) {
  const [text, setText] = useState('')
  const [rating, setRating] = useState<'up' | 'down' | undefined>()
  const [saved, setSaved] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (autoFocus) ta.current?.focus()
  }, [autoFocus])
  const can = text.trim().length > 0 || !!rating
  const submit = () => {
    if (!can) return
    addNote({ text, rating, card })
    setText('')
    setRating(undefined)
    setSaved(true)
    onDone?.()
  }
  const thumb = (r: 'up' | 'down', label: string) => (
    <button type="button" onClick={() => { setRating(rating === r ? undefined : r); setSaved(false) }} aria-pressed={rating === r} aria-label={label} className={`flex h-11 w-11 items-center justify-center rounded-xl border ${rating === r ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-ink'}`}>
      <IThumb down={r === 'down'} />
    </button>
  )
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit() }} className="flex flex-col gap-3">
      <textarea
        ref={ta}
        value={text}
        onChange={(e) => { setText(e.target.value); setSaved(false) }}
        rows={4}
        placeholder={placeholder}
        className="w-full resize-y rounded-xl border border-line bg-bg px-3 py-2.5 text-[16px] leading-snug text-ink placeholder:text-faint focus:border-accent focus:outline-none"
      />
      <div className="flex items-center gap-2">
        {thumb('up', 'I liked this')}
        {thumb('down', 'I did not like this')}
        {saved && <span className="ml-1 text-[14px] text-accent" role="status">Saved on this iPad</span>}
        <button type="submit" disabled={!can} className="ml-auto min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-ink disabled:opacity-40">
          Save comment
        </button>
      </div>
    </form>
  )
}

export function FeedbackSheet({ card, onClose }: { card: { id: string; hook: string }; onClose: () => void }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={onClose} role="dialog" aria-label="Comment on this card">
      <div className="rise w-full max-w-[560px] rounded-2xl border border-line bg-surface p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-3">
          <div className="flex-1">
            <div className="text-[13px] text-faint">Comment on this card</div>
            <div className="font-display text-[18px] leading-tight font-bold text-ink">{card.hook}</div>
          </div>
          <button onClick={onClose} className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink" aria-label="Close">
            <IX />
          </button>
        </div>
        <NoteForm card={card} placeholder="Confusing? Too easy? Wrong? Loved it? Anything goes." onDone={() => setTimeout(onClose, 600)} autoFocus />
      </div>
    </div>
  )
}

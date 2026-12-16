import { useRef, useState } from 'react'
import { clearNotes, exportText, removeNote, useNotes } from '../state/feedback'
import { go } from '../state/router'
import { NoteForm } from '../components/Feedback'
import { Screen } from './Practice'

function when(ms: number) {
  return new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function FeedbackScreen() {
  const notes = useNotes()
  const text = exportText(notes)
  const box = useRef<HTMLTextAreaElement>(null)
  const det = useRef<HTMLDetailsElement>(null)
  const [msg, setMsg] = useState('')
  const [confirm, setConfirm] = useState(false)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const flash = (m: string) => {
    setMsg(m)
    setTimeout(() => setMsg(''), 4000)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      flash('Copied. Paste it into your chat with Claude.')
    } catch {
      const el = box.current
      if (det.current) det.current.open = true
      if (el) {
        el.focus()
        el.select()
        let ok = false
        try {
          ok = document.execCommand('copy')
        } catch {
          /* ignore */
        }
        flash(ok ? 'Copied. Paste it into your chat with Claude.' : 'Text selected below. Tap and choose Copy.')
      }
    }
  }
  const share = async () => {
    try {
      await navigator.share({ title: 'QuantScroll feedback', text })
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') flash('Sharing is not available here. Use Copy instead.')
    }
  }

  return (
    <Screen title="Feedback" sub="Comments you leave while scrolling are saved on this iPad only. When you are ready, copy or share them and paste them into a chat with Claude.">
      <div className="mb-6 rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 text-[14px] text-muted">Add a general comment</div>
        <NoteForm placeholder="What should change in QuantScroll?" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={copy} disabled={!notes.length} className="min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-ink disabled:opacity-40">
          Copy all {notes.length ? `(${notes.length})` : ''}
        </button>
        {canShare && (
          <button onClick={share} disabled={!notes.length} className="min-h-11 rounded-full border border-line px-5 text-ink hover:border-accent disabled:opacity-40">
            Share…
          </button>
        )}
        {notes.length > 0 &&
          (confirm ? (
            <span className="flex items-center gap-2 text-[14px]">
              <span className="text-muted">Delete all {notes.length}?</span>
              <button onClick={() => { clearNotes(); setConfirm(false) }} className="min-h-10 rounded-full bg-bad px-4 font-semibold text-bg">Delete</button>
              <button onClick={() => setConfirm(false)} className="min-h-10 rounded-full px-3 text-muted hover:text-ink">Cancel</button>
            </span>
          ) : (
            <button onClick={() => setConfirm(true)} className="min-h-11 rounded-full px-4 text-[14px] text-muted hover:text-bad">
              Clear after sending
            </button>
          ))}
        {msg && <span className="text-[14px] text-accent" role="status">{msg}</span>}
      </div>

      {notes.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line p-6 text-muted">
          No comments yet. Tap the speech-bubble button on any card, or use the check-ins that appear every 12 cards.
          <div className="mt-3">
            <button onClick={() => go({ name: 'feed' })} className="min-h-10 rounded-full border border-line px-4 text-ink hover:border-accent">Back to the feed</button>
          </div>
        </div>
      ) : (
        <>
          <ul className="mt-6 flex flex-col gap-2">
            {[...notes].reverse().map((n) => (
              <li key={n.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-faint">
                  <span>{when(n.at)}</span>
                  {n.rating && <span className={n.rating === 'up' ? 'text-good' : 'text-bad'}>{n.rating === 'up' ? 'Liked' : 'Disliked'}</span>}
                  <button onClick={() => removeNote(n.id)} className="ml-auto min-h-9 rounded-full px-3 text-muted hover:text-bad">Delete</button>
                </div>
                {n.card ? (
                  <button onClick={() => go({ name: 'concept', id: n.card!.id, level: 1 })} className="text-left font-display text-[16px] leading-tight font-bold text-ink hover:text-accent">
                    {n.card.hook}
                  </button>
                ) : (
                  <div className="font-display text-[16px] font-bold text-ink">General</div>
                )}
                {n.text && <p className="mt-1 text-[15px] whitespace-pre-wrap text-[#cfd6de]">{n.text}</p>}
              </li>
            ))}
          </ul>
          <details ref={det} className="mt-6">
            <summary className="cursor-pointer text-[14px] text-muted">See the exported text</summary>
            <textarea ref={box} readOnly value={text} rows={10} className="mt-2 w-full rounded-xl border border-line bg-bg p-3 font-mono text-[13px] text-ink" />
          </details>
        </>
      )}
    </Screen>
  )
}

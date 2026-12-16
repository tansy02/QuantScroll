import { useMemo, useRef, useState } from 'react'
import { CATEGORIES, describeTarget, exportJSON, feedbackReadOnly, feedbackSaveOk, removeNote, setStatus, useNotes, type Note, type Status } from '../state/feedback'
import { go } from '../state/router'
import { FeedbackSheet, NoteForm } from '../components/Feedback'
import { Screen } from './Practice'

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const catLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id
const FILTERS: { id: 'all' | Status; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'exported', label: 'Exported' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'all', label: 'All' },
]

function openTarget(n: Note) {
  const t = n.target
  if (t.type === 'card') go({ name: 'concept', id: t.conceptId, level: 1 })
  else if (t.type === 'level') go({ name: 'concept', id: t.conceptId, level: t.level })
  else if (t.type === 'question') go({ name: 'concept', id: t.conceptId, level: 1 })
  else if (t.type === 'simulation' && t.conceptId) go({ name: 'concept', id: t.conceptId, level: 3 })
  else if (t.type === 'lab') go({ name: 'experiment', id: t.experimentId })
}

export function FeedbackScreen() {
  const notes = useNotes()
  const [filter, setFilter] = useState<'all' | Status>('new')
  const [msg, setMsg] = useState('')
  const [editing, setEditing] = useState<Note | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const det = useRef<HTMLDetailsElement>(null)

  const counts = useMemo(() => ({ all: notes.length, new: notes.filter((n) => n.status === 'new').length, exported: notes.filter((n) => n.status === 'exported').length, reviewed: notes.filter((n) => n.status === 'reviewed').length }), [notes])
  const shown = notes.filter((n) => filter === 'all' || n.status === filter).slice().reverse()
  // Export everything that is not yet reviewed: re-exporting is harmless, losing a comment is not.
  const toExport = notes.filter((n) => n.status !== 'reviewed')
  const json = JSON.stringify(exportJSON(toExport), null, 2)
  const fileName = `quantscroll-feedback-${new Date().toISOString().slice(0, 10)}.json`

  const flash = (m: string) => {
    setMsg(m)
    setTimeout(() => setMsg(''), 6000)
  }
  const markExported = () => setStatus(toExport.filter((n) => n.status === 'new').map((n) => n.id), 'exported')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json)
      markExported()
      flash(`Copied ${toExport.length} comment${toExport.length === 1 ? '' : 's'} as JSON. Paste into a chat with Claude.`)
    } catch {
      if (det.current) det.current.open = true
      box.current?.focus()
      box.current?.select()
      flash('Copy was blocked. The JSON is selected below: tap and choose Copy.')
    }
  }
  const file = () => new File([json], fileName, { type: 'application/json' })
  const canShareFile = (() => {
    try {
      return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file()] })
    } catch {
      return false
    }
  })()
  const share = async () => {
    try {
      await navigator.share({ files: [file()], title: 'QuantScroll feedback' })
      markExported()
      flash('Shared. Save it to Files or send it, then upload it to Claude.')
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') flash('Sharing failed. Use Copy JSON instead.')
    }
  }
  const download = () => {
    try {
      const url = URL.createObjectURL(file())
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      markExported()
      flash('Saved (check Downloads / Files).')
    } catch {
      flash('Saving a file is blocked here. Use Copy JSON instead.')
    }
  }

  return (
    <Screen title="Feedback" sub="Comments are stored on this device only. Export them as JSON and give the file or text to Claude. Exporting never deletes anything; mark comments reviewed once they have been dealt with.">
      {(feedbackReadOnly() || !feedbackSaveOk()) && (
        <p className="mb-4 rounded-xl border border-warn/50 bg-warn/10 p-3 text-[14px] text-ink">
          {feedbackReadOnly() ? 'These comments were saved by a newer version of QuantScroll. Update the app to edit them; nothing will be overwritten.' : 'This browser is refusing to save right now (storage may be full). New comments may be lost: export them now.'}
        </p>
      )}
      <div className="mb-6 rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 text-[14px] text-muted">Add a general comment</div>
        <NoteForm target={{ type: 'general' }} label="General" placeholder="What should change in QuantScroll?" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={copy} disabled={!toExport.length} className="min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-ink disabled:opacity-40">
          Copy JSON ({toExport.length})
        </button>
        {canShareFile && (
          <button onClick={share} disabled={!toExport.length} className="min-h-11 rounded-full border border-line px-5 text-ink hover:border-accent disabled:opacity-40">
            Share file…
          </button>
        )}
        <button onClick={download} disabled={!toExport.length} className="min-h-11 rounded-full border border-line px-5 text-ink hover:border-accent disabled:opacity-40">
          Save file
        </button>
        {counts.exported > 0 && (
          <button onClick={() => setStatus(notes.filter((n) => n.status === 'exported').map((n) => n.id), 'reviewed')} className="min-h-11 rounded-full px-4 text-[14px] text-muted hover:text-ink">
            Mark all exported as reviewed
          </button>
        )}
      </div>
      {msg && <p className="mt-2 text-[14px] text-accent" role="status">{msg}</p>}
      <p className="mt-2 text-[13px] text-faint">Exports include every comment that is not marked reviewed, so nothing is lost if a paste goes astray.</p>

      <div className="mt-6 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter comments">
        {FILTERS.map((f) => (
          <button key={f.id} role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-10 rounded-full px-4 text-[14px] ${filter === f.id ? 'bg-ink text-bg' : 'border border-line text-muted hover:text-ink'}`}>
            {f.label} {counts[f.id]}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-line p-6 text-muted">
          {notes.length === 0 ? 'No comments yet. Tap the speech-bubble button on a card, a depth level, a simulation or a question, or use the check-ins that appear every 12 cards.' : 'Nothing in this list.'}
          {notes.length === 0 && (
            <div className="mt-3">
              <button onClick={() => go({ name: 'feed' })} className="min-h-10 rounded-full border border-line px-4 text-ink hover:border-accent">Back to the feed</button>
            </div>
          )}
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {shown.map((n) => (
            <li key={n.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-faint">
                <span className="rounded-full bg-raised px-2 py-0.5 text-muted">{catLabel(n.category)}</span>
                <span>{when(n.createdAt)}</span>
                {n.updatedAt > n.createdAt + 1000 && <span>(edited)</span>}
                {n.rating && <span className={n.rating === 'up' ? 'text-good' : 'text-bad'}>{n.rating === 'up' ? 'Liked' : 'Disliked'}</span>}
                <span className={n.status === 'new' ? 'text-accent' : ''}>{n.status === 'new' ? 'New' : n.status === 'exported' ? 'Exported' : 'Reviewed'}</span>
              </div>
              <button onClick={() => openTarget(n)} className="mt-1 text-left font-display text-[16px] leading-tight font-bold text-ink hover:text-accent">
                {n.label || describeTarget(n.target)}
              </button>
              <div className="font-mono text-[12px] text-faint">{describeTarget(n.target)}</div>
              {n.text && <p className="mt-1 text-[15px] whitespace-pre-wrap text-[#cfd6de]">{n.text}</p>}
              <div className="mt-2 flex flex-wrap gap-1">
                <button onClick={() => setEditing(n)} className="min-h-9 rounded-full px-3 text-[14px] text-muted hover:text-ink">Edit</button>
                {n.status !== 'reviewed' ? (
                  <button onClick={() => setStatus([n.id], 'reviewed')} className="min-h-9 rounded-full px-3 text-[14px] text-muted hover:text-ink">Mark reviewed</button>
                ) : (
                  <button onClick={() => setStatus([n.id], 'new')} className="min-h-9 rounded-full px-3 text-[14px] text-muted hover:text-ink">Mark as new</button>
                )}
                {confirmDel === n.id ? (
                  <span className="flex items-center gap-1">
                    <button onClick={() => { removeNote(n.id); setConfirmDel(null) }} className="min-h-9 rounded-full bg-bad px-3 text-[14px] font-semibold text-bg">Delete</button>
                    <button onClick={() => setConfirmDel(null)} className="min-h-9 rounded-full px-3 text-[14px] text-muted">Cancel</button>
                  </span>
                ) : (
                  <button onClick={() => setConfirmDel(n.id)} className="min-h-9 rounded-full px-3 text-[14px] text-muted hover:text-bad">Delete…</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <details ref={det} className="mt-6">
        <summary className="cursor-pointer text-[14px] text-muted">See the export JSON</summary>
        <textarea ref={box} readOnly value={json} rows={12} aria-label="Feedback export JSON" className="mt-2 w-full rounded-xl border border-line bg-bg p-3 font-mono text-[12px] text-ink" />
      </details>
      {editing && <FeedbackSheet target={editing.target} label={editing.label} context="" editing={editing} onClose={() => setEditing(null)} />}
    </Screen>
  )
}

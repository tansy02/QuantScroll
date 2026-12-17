import { useEffect, useRef } from 'react'
import { conceptById } from '../content'
import { cardsUsing, termById } from '../content/glossary-index'
import { DOMAINS } from '../content/schema'
import { go } from '../state/router'
import { TermScopeCtx, useGlossary } from '../state/glossary'
import { Md, Tex } from './Rich'
import { IBookmark, IX } from './Icons'

/** The body of a glossary entry: definition, formula, example, cards that use it, related terms. */
export function TermBody({ id, onNavigate, onSee, maxCards = 6 }: { id: string; onNavigate?: () => void; onSee?: (id: string) => void; maxCards?: number }) {
  const t = termById[id]
  const cards = cardsUsing(id)
    .map((c) => conceptById[c])
    .filter(Boolean)
  const shown = cards.slice(0, maxCards)
  if (!t) return null
  return (
    <TermScopeCtx.Provider value={{ links: !!onSee, exclude: id }}>
    <div className="space-y-3">
      <p className="prose-q text-[16.5px] leading-snug text-ink">
        <Md md={t.short} />
      </p>
      {t.formula && (
        <div className="math-block rounded-xl bg-raised px-3 py-2">
          <Tex tex={t.formula} display />
          {t.where && (
            <div className="prose-q pb-1 text-[13.5px] text-muted">
              <Md md={t.where} />
            </div>
          )}
        </div>
      )}
      {!t.formula && t.where && (
        <p className="prose-q text-[14px] text-muted">
          <Md md={t.where} />
        </p>
      )}
      <div className="rounded-xl border border-line p-3">
        <div className="mb-0.5 text-[12.5px] font-semibold tracking-wide text-accent uppercase">Example</div>
        <div className="prose-q text-[15px] text-[#d6dbe1]">
          <Md md={t.example} />
        </div>
      </div>
      {shown.length > 0 && (
        <div>
          <div className="mb-1.5 text-[13px] text-faint">
            Used in {cards.length} card{cards.length === 1 ? '' : 's'}
            {cards.length > shown.length ? ` (showing ${shown.length})` : ''}
          </div>
          <div className="flex flex-wrap gap-2">
            {shown.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  onNavigate?.()
                  go({ name: 'concept', id: c.id, level: 1 })
                }}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-3 text-left text-[13.5px] text-ink hover:border-accent"
              >
                <span className="h-2 w-2 flex-none rounded-full" style={{ background: DOMAINS[c.domain].color }} />
                {c.title}
                {c.id === t.home && <span className="text-[11.5px] text-accent">main card</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      {t.see && t.see.length > 0 && onSee && (
        <div>
          <div className="mb-1.5 text-[13px] text-faint">See also</div>
          <div className="flex flex-wrap gap-1.5">
            {t.see
              .filter((s) => termById[s])
              .map((s) => (
                <button key={s} onClick={() => onSee(s)} className="min-h-9 rounded-full bg-raised px-3 text-[13.5px] text-muted hover:text-ink">
                  {termById[s].term}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
    </TermScopeCtx.Provider>
  )
}

export function SaveTermButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const g = useGlossary()
  const on = g.isSaved(id)
  return (
    <button
      onClick={() => g.toggleSaved(id)}
      aria-pressed={on}
      aria-label={on ? 'Remove from saved terms' : 'Save term'}
      className={`flex min-h-10 items-center gap-1.5 rounded-full ${compact ? 'h-10 w-10 justify-center' : 'border px-3.5 text-[14px]'} ${on ? 'border-accent text-accent' : 'border-line text-muted hover:text-ink'}`}
    >
      <IBookmark size={18} filled={on} />
      {!compact && (on ? 'Saved' : 'Save term')}
    </button>
  )
}

/** Pop-up for a tapped term. A bottom sheet on narrow screens, a centred card on wide ones. */
export function TermSheet() {
  const g = useGlossary()
  const id = g.openId
  const t = id ? termById[id] : null
  const closeBtn = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!id) return
    if (!returnTo.current) returnTo.current = document.activeElement as HTMLElement | null
    closeBtn.current?.focus({ preventScroll: true })
    body.current?.scrollTo({ top: 0 })
  }, [id])

  useEffect(() => {
    if (!id) {
      returnTo.current?.focus?.({ preventScroll: true })
      returnTo.current = null
      return
    }
    // modal: keep feed and concept shortcuts (j, k, Esc, 1–4…) from acting underneath
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        g.close()
      }
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [id, g])

  if (!id || !t) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 sm:items-center sm:p-4" onClick={g.close} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${t.term}: definition`}
        onClick={(e) => e.stopPropagation()}
        className="sheet flex max-h-[82vh] w-full max-w-[560px] flex-col rounded-t-2xl border border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:rounded-2xl"
      >
        <div className="flex items-start gap-2 border-b border-line px-4 pt-3 pb-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[12.5px] text-faint">
              <span className="h-2 w-2 rounded-full" style={{ background: DOMAINS[t.domain].color }} />
              {DOMAINS[t.domain].name} · Glossary
            </div>
            <h2 className="font-display text-[22px] leading-tight font-extrabold text-ink">{t.term}</h2>
          </div>
          <SaveTermButton id={t.id} compact />
          <button ref={closeBtn} onClick={g.close} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink" aria-label="Close (Esc)">
            <IX />
          </button>
        </div>
        <div ref={body} className="thin-scroll overflow-y-auto overscroll-contain px-4 pt-3 pb-4">
          <TermBody id={t.id} onNavigate={g.close} onSee={g.show} />
          <button
            onClick={() => {
              g.close()
              go({ name: 'glossary', term: t.id })
            }}
            className="mt-4 min-h-10 rounded-full border border-line px-4 text-[14px] text-ink hover:border-accent"
          >
            Open in glossary
          </button>
        </div>
      </div>
    </div>
  )
}

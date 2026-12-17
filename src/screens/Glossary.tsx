import { useEffect, useMemo, useRef, useState } from 'react'
import { glossary, termById } from '../content/glossary-index'
import { DOMAINS, type DomainId } from '../content/schema'
import { phrasesOf } from '../lib/terms'
import { replaceHash } from '../state/router'
import { NoTerms, useGlossary } from '../state/glossary'
import { Md } from '../components/Rich'
import { SaveTermButton, TermBody } from '../components/TermSheet'
import { IBookmark, ISearch, IX } from '../components/Icons'
import { Screen } from './Practice'

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—-]/g, ' ')

/** Plain-text haystack for search: name, other phrasings and the one-line definition. */
const hay = Object.fromEntries(glossary.map((t) => [t.id, { name: fold([t.term, ...phrasesOf(t)].join(' | ')), body: fold(t.short) }]))

export function searchTerms(q: string): string[] {
  const words = fold(q).trim().split(/\s+/).filter(Boolean)
  const sorted = [...glossary].sort((a, b) => a.term.localeCompare(b.term))
  if (!words.length) return sorted.map((t) => t.id)
  const scored = sorted
    .map((t) => {
      const h = hay[t.id]
      if (!words.every((w) => h.name.includes(w) || h.body.includes(w))) return null
      const score = (fold(t.term).startsWith(words.join(' ')) ? 4 : 0) + words.filter((w) => h.name.includes(w)).length * 2
      return { id: t.id, score }
    })
    .filter((x): x is { id: string; score: number } => !!x)
  return scored.sort((a, b) => b.score - a.score).map((x) => x.id)
}

type Filter = 'all' | 'saved' | DomainId

export function GlossaryScreen({ term }: { term?: string }) {
  const g = useGlossary()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string | null>(term && termById[term] ? term : null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (term && termById[term]) {
      setOpen(term)
      setQ('')
      setFilter('all')
    }
  }, [term])

  useEffect(() => {
    if (!open) return
    replaceHash({ name: 'glossary', term: open })
    const el = list.current?.querySelector(`[data-term="${open}"]`)
    // wait a frame so the expanded entry has its height
    requestAnimationFrame(() => el?.scrollIntoView({ block: 'nearest' }))
  }, [open])

  const ids = useMemo(() => {
    let r = searchTerms(q)
    if (filter === 'saved') r = r.filter((id) => g.saved.includes(id))
    else if (filter !== 'all') r = r.filter((id) => termById[id].domain === filter)
    return r
  }, [q, filter, g.saved])

  const domains = [...new Set(glossary.map((t) => t.domain))].sort() as DomainId[]
  const chip = (f: Filter, label: React.ReactNode, n?: number) => (
    <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className={`flex min-h-9 flex-none items-center gap-1.5 rounded-full px-3 text-[13.5px] ${filter === f ? 'bg-ink text-bg' : 'bg-raised text-muted hover:text-ink'}`}>
      {label}
      {n !== undefined && <span className={filter === f ? 'text-bg/70' : 'text-faint'}>{n}</span>}
    </button>
  )

  return (
    <Screen title="Glossary" sub={<>Plain definitions of the terms used across the cards. Tap any <span className="term">underlined term</span> in a card to see its entry without losing your place.</>}>
      <div className="sticky top-0 z-10 -mx-4 bg-bg/95 px-4 pt-1 pb-3 backdrop-blur sm:-mx-6 sm:px-6">
        <label className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-accent">
          <ISearch size={18} className="flex-none text-faint" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${glossary.length} terms`}
            aria-label="Search the glossary"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-faint"
          />
          {q && (
            <button onClick={() => setQ('')} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:text-ink" aria-label="Clear search">
              <IX size={18} />
            </button>
          )}
        </label>
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
          {chip('all', 'All', glossary.length)}
          {chip('saved', <><IBookmark size={15} filled={filter === 'saved'} /> Saved</>, g.saved.filter((s) => termById[s]).length)}
          {domains.map((d) =>
            chip(
              d,
              <>
                <span className="h-2 w-2 rounded-full" style={{ background: DOMAINS[d].color }} />
                {DOMAINS[d].short}
              </>,
            ),
          )}
        </div>
      </div>

      <div ref={list} className="space-y-2">
        {ids.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line p-6 text-muted">
            {filter === 'saved' && !q ? (
              <>No saved terms yet. Use the <IBookmark size={16} className="inline align-[-3px]" /> button on any entry or pop-up to keep a term here for review.</>
            ) : (
              <>No terms match “{q}”. Try a shorter word, such as “coint” or “vol”.</>
            )}
          </div>
        )}
        {ids.map((id) => {
          const t = termById[id]
          const isOpen = open === id
          return (
            <article key={id} data-term={id} className={`rounded-2xl border bg-surface ${isOpen ? 'border-faint' : 'border-line'}`}>
              <div className="flex items-start gap-2 p-3.5">
                <button onClick={() => setOpen(isOpen ? null : id)} aria-expanded={isOpen} className="min-w-0 flex-1 text-left">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 flex-none rounded-full" style={{ background: DOMAINS[t.domain].color }} aria-hidden />
                    <span className="font-display text-[18px] leading-tight font-bold text-ink">{t.term}</span>
                  </div>
                  {!isOpen && (
                    <span className="prose-q mt-1 block text-[14.5px] leading-snug text-muted">
                      <NoTerms>
                        <Md md={t.short} />
                      </NoTerms>
                    </span>
                  )}
                </button>
                <SaveTermButton id={id} compact />
              </div>
              {isOpen && (
                <div className="px-3.5 pb-4">
                  <TermBody id={id} maxCards={12} onSee={(s) => { setQ(''); setFilter('all'); setOpen(s) }} />
                </div>
              )}
            </article>
          )
        })}
      </div>
    </Screen>
  )
}

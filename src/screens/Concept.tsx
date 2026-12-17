import { useEffect, useRef, useState } from 'react'
import { concepts, conceptById } from '../content'
import { challengesFor } from '../content/challenges'
import { DOMAINS, EPISTEMIC } from '../content/schema'
import { closeConcept, go, replaceHash } from '../state/router'
import { status, useStore } from '../state/store'
import { Blocks, EpistemicTag, Md } from '../components/Rich'
import { SimShell } from '../components/SimShell'
import { FeedbackButton } from '../components/Feedback'
import { Question } from '../components/Question'
import { IBack, IBookmark, INext } from '../components/Icons'
import { LEVELS, SHORT } from './Feed'
import { TermScopeCtx } from '../state/glossary'

const STATUS_LABEL = { new: 'not seen', seen: 'seen', learning: 'learning', weak: 'needs review', solid: 'solid' } as const

function ConceptLink({ id }: { id: string }) {
  const { p } = useStore()
  const c = conceptById[id]
  const s = status(p, id)
  return (
    <button onClick={() => go({ name: 'concept', id, level: 1 })} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-line px-3 text-[13.5px] text-ink hover:border-accent">
      <span className="h-2 w-2 rounded-full" style={{ background: DOMAINS[c.domain].color }} />
      {c.title}
      <span className="text-[12px] text-faint">{STATUS_LABEL[s]}</span>
    </button>
  )
}

function Checks({ conceptId }: { conceptId: string }) {
  const qs = challengesFor(conceptId)
  const [i, setI] = useState(0)
  const [answered, setAnswered] = useState(false)
  const { answer } = useStore()
  if (!qs.length) return null
  const q = qs[i % qs.length]
  return (
    <section className="mt-8 rounded-2xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-[18px] font-bold text-ink">Check your understanding</h3>
        <span className="text-[13px] text-faint">
          {(i % qs.length) + 1} / {qs.length}
        </span>
      </div>
      <Question
        q={q}
        onAnswer={(ok, conf) => {
          answer(q.id, q.concept, ok, conf)
          setAnswered(true)
        }}
        after={
          qs.length > 1 && (
            <button
              className="mt-3 min-h-10 rounded-full border border-line px-4 text-[14px] text-ink hover:border-accent"
              onClick={() => {
                setI((x) => x + 1)
                setAnswered(false)
              }}
            >
              Next question
            </button>
          )
        }
      />
      {!answered && <p className="mt-3 text-[12.5px] text-faint">Answers feed the spaced-repetition schedule for this concept.</p>}
    </section>
  )
}

export function ConceptView({ id, level }: { id: string; level: number }) {
  const c = conceptById[id]
  const { p, markSeen, toggleBookmark } = useStore()
  const [lv, setLv] = useState(level)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => setLv(level), [id, level])
  useEffect(() => {
    if (!c) return
    markSeen(c.id, lv - 1)
    replaceHash({ name: 'concept', id: c.id, level: lv })
    scroller.current?.scrollTo({ top: 0 })
    scroller.current?.querySelector(`[data-lv="${lv}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [c, lv, markSeen])

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[1-4]$/.test(e.key) && !(t && t.closest('[role=radiogroup]'))) setLv(Number(e.key))
      else if (e.key === 'ArrowRight') setLv((v) => Math.min(4, v + 1))
      else if (e.key === 'ArrowLeft') setLv((v) => Math.max(1, v - 1))
      else if (e.key === 'Escape') closeConcept()
      else if (e.key === 'b' && c) toggleBookmark(c.id)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [c, toggleBookmark])

  if (!c) {
    return (
      <div className="p-6">
        <p className="text-muted">That concept doesn't exist.</p>
        <button className="mt-3 text-accent" onClick={() => go({ name: 'feed' })}>
          Back to the feed
        </button>
      </div>
    )
  }

  const saved = p.bookmarks.includes(c.id)
  const leadsTo = concepts.filter((x) => x.prereqs.includes(c.id))
  const explored = p.seen[c.id]?.levels ?? 0

  return (
    <div ref={scroller} className="absolute inset-0 z-30 overflow-y-auto bg-bg thin-scroll" role="dialog" aria-label={c.title}>
      <header className="sticky top-0 z-10 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-[860px] items-center gap-2 px-3 pt-2 sm:px-6">
          <button onClick={closeConcept} className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink" aria-label="Close (Esc)">
            <IBack />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] text-faint">{DOMAINS[c.domain].name}</div>
            <div className="truncate font-display text-[17px] font-bold text-ink">{c.title}</div>
          </div>
          <FeedbackButton target={{ type: 'level', conceptId: c.id, level: lv as 1 | 2 | 3 | 4 }} label={`${c.title} · ${LEVELS[lv - 1]}`} context={`the ${LEVELS[lv - 1].toLowerCase()} level`} />
          <button onClick={() => toggleBookmark(c.id)} aria-pressed={saved} aria-label={saved ? 'Remove bookmark (b)' : 'Save concept (b)'} className={`flex h-11 w-11 items-center justify-center rounded-xl ${saved ? 'text-accent' : 'text-muted hover:text-ink'}`}>
            <IBookmark filled={saved} />
          </button>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-[860px] gap-1 overflow-x-auto px-3 pb-2 sm:px-6" aria-label="Depth levels">
          {LEVELS.map((l, i) => (
            <button
              key={l}
              onClick={() => setLv(i + 1)}
              aria-current={lv === i + 1 ? 'page' : undefined}
              data-lv={i + 1}
              className={`flex min-h-10 flex-none items-center gap-1.5 rounded-full px-3 text-[14px] ${lv === i + 1 ? 'bg-ink text-bg' : 'text-muted hover:bg-raised hover:text-ink'}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${explored & (1 << i) ? 'bg-accent' : 'bg-line'}`} />
              {i + 1} · <span className="sm:hidden">{SHORT[i]}</span>
              <span className="hidden sm:inline">{l}</span>
            </button>
          ))}
        </nav>
      </header>

      <TermScopeCtx.Provider value={{ links: true, concept: c.id }}>
      <article className="mx-auto max-w-[860px] px-4 pt-5 pb-28 sm:px-6">
        {lv === 1 && (
          <div className="rise">
            <h1 className="font-display text-[clamp(28px,5vw,44px)] leading-[1.06] font-extrabold text-ink">{c.hook}</h1>
            <p className="prose-q mt-3 text-[17px] text-muted">
              <Md md={c.takeaway} />
            </p>
            {c.prereqs.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-[13px] text-faint">Builds on</span>
                {c.prereqs.map((pr) => (
                  <ConceptLink key={pr} id={pr} />
                ))}
              </div>
            )}
            <div className="my-5 rounded-2xl border border-line bg-surface p-3">
              <SimShell simId={c.sim} initial={c.simParams} compact />
              <div className="mt-1 flex items-center justify-between gap-2">
                <EpistemicTag kind="simulation" />
                <button onClick={() => setLv(3)} className="min-h-9 rounded-full border border-line px-3 text-[13px] text-ink hover:border-accent">
                  Experiment with it
                </button>
              </div>
            </div>
            <Blocks blocks={c.intuition} />
          </div>
        )}
        {lv === 2 && (
          <div className="rise">
            <h2 className="mb-4 font-display text-[28px] font-extrabold text-ink">The mathematics</h2>
            <Blocks blocks={c.math} />
          </div>
        )}
        {lv === 3 && (
          <div className="rise">
            <h2 className="mb-2 font-display text-[28px] font-extrabold text-ink">Experiment</h2>
            <p className="prose-q mb-4 text-[16px] text-muted">
              <Md md={c.experiment.intro} />
            </p>
            <SimShell simId={c.sim} initial={c.simParams} conceptId={c.id} />
            <h3 className="mt-6 mb-2 font-display text-[18px] font-bold text-ink">Try this</h3>
            <ol className="space-y-2">
              {c.experiment.prompts.map((m, i) => (
                <li key={i} className="flex gap-3 rounded-xl bg-surface p-3 text-[15px] text-[#d6dbe1]">
                  <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-raised text-[13px] font-semibold text-accent">{i + 1}</span>
                  <span className="prose-q">
                    <Md md={m} />
                  </span>
                </li>
              ))}
            </ol>
            <Checks conceptId={c.id} />
          </div>
        )}
        {lv === 4 && (
          <div className="rise">
            <h2 className="mb-4 font-display text-[28px] font-extrabold text-ink">The researcher's perspective</h2>
            <Blocks blocks={c.research} />
            <h3 className="mt-8 mb-2 font-display text-[18px] font-bold text-ink">References</h3>
            <ul className="space-y-2 text-[14px] text-muted">
              {c.citations.map((ct) => (
                <li key={ct.text} className="leading-snug">
                  {ct.text}{' '}
                  {ct.url && (
                    <a href={ct.url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
                      link
                    </a>
                  )}
                </li>
              ))}
            </ul>
            <details className="mt-6 rounded-xl border border-line bg-surface p-3 text-[14px] text-muted">
              <summary className="cursor-pointer text-ink">How claims are labelled on QuantScroll</summary>
              <ul className="mt-2 space-y-1.5">
                {Object.entries(EPISTEMIC).map(([k, v]) => (
                  <li key={k} className="flex flex-wrap gap-2">
                    <EpistemicTag kind={k as keyof typeof EPISTEMIC} /> <span>{v.blurb}</span>
                  </li>
                ))}
              </ul>
            </details>
            {leadsTo.length > 0 && (
              <div className="mt-6">
                <div className="mb-2 text-[13px] text-faint">Where this leads</div>
                <div className="flex flex-wrap gap-2">
                  {leadsTo.map((x) => (
                    <ConceptLink key={x.id} id={x.id} />
                  ))}
                </div>
              </div>
            )}
            <Checks conceptId={c.id} />
          </div>
        )}

        <div className="mt-10 flex items-center justify-between gap-2 border-t border-line pt-4">
          <button disabled={lv === 1} onClick={() => setLv(lv - 1)} className="flex min-h-11 items-center gap-1 rounded-full px-3 text-muted hover:text-ink disabled:opacity-30">
            <IBack size={18} /> {lv > 1 ? LEVELS[lv - 2] : ''}
          </button>
          {lv < 4 ? (
            <button onClick={() => setLv(lv + 1)} className="flex min-h-11 items-center gap-1 rounded-full bg-accent px-5 font-semibold text-accent-ink">
              {LEVELS[lv]} <INext size={18} />
            </button>
          ) : (
            <button onClick={closeConcept} className="min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-ink">
              Done
            </button>
          )}
        </div>
      </article>
      </TermScopeCtx.Provider>
    </div>
  )
}

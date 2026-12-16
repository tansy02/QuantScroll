import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FillHeight } from '../components/charts/Chart'
import { conceptById } from '../content'
import { challengeById } from '../content/challenges'
import { DOMAINS } from '../content/schema'
import { buildFeed, type FeedItem } from '../lib/recommend'
import { popcount, useStore } from '../state/store'
import { go } from '../state/router'
import { SimShell } from '../components/SimShell'
import { Md } from '../components/Rich'
import { Question } from '../components/Question'
import { IBookmark, IComment, IDown, IUp } from '../components/Icons'
import { FeedbackSheet, NoteForm } from '../components/Feedback'
import { useNotes } from '../state/feedback'

export const LEVELS = ['Intuition', 'Mathematics', 'Experiment', 'Researcher'] as const
export const SHORT = ['Intuition', 'Maths', 'Simulate', 'Research'] as const

/** Lighter parameters for the always-visible teaser charts. */
const TEASER: Record<string, Record<string, number>> = { arcsine: { M: 900, n: 400 }, gbm: { paths: 200 }, clt: { M: 1500 }, overfit: { N: 120 }, leakage: { n: 400 }, 'sharpe-sig': { M: 1500 } }

function useNear<T extends HTMLElement>(root: React.RefObject<HTMLElement>) {
  const ref = useRef<T>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { root: root.current, rootMargin: '150% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near, root])
  return [ref, near] as const
}

function DomainChip({ id }: { id: keyof typeof DOMAINS }) {
  const d = DOMAINS[id]
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-[12.5px] text-muted">
      <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
      {d.name}
    </span>
  )
}

function ConceptCard({ item, root }: { item: Extract<FeedItem, { kind: 'concept' }>; root: React.RefObject<HTMLElement> }) {
  const c = conceptById[item.id]
  const { p, toggleBookmark } = useStore()
  const [ref, near] = useNear<HTMLDivElement>(root)
  const levels = p.seen[c.id]?.levels ?? 0
  const saved = p.bookmarks.includes(c.id)
  const [commenting, setCommenting] = useState(false)
  const commented = useNotes().some((n) => n.card?.id === c.id)
  const first = c.intuition.find((b) => b.t === 'p')
  const panel = useRef<HTMLButtonElement>(null)
  const [ph, setPh] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const upd = () => setPh(Math.max(140, el.clientHeight - 18))
    upd()
    const ro = new ResizeObserver(upd)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className="mx-auto flex h-full w-full max-w-[680px] flex-col gap-3 px-4 pt-4 pb-4 sm:px-6 sm:pt-6">
      <div className="flex flex-wrap items-center gap-2">
        <DomainChip id={c.domain} />
        <span className="text-[12.5px] text-faint">{c.minutes} min</span>
        <span className="ml-auto max-w-[60%] truncate text-right text-[12.5px] text-faint" title="Why this card is here (rule-based recommendation)">
          {item.reason}
        </span>
      </div>
      <h2 className="font-display text-[clamp(26px,6.6vw,38px)] leading-[1.06] font-extrabold tracking-[-0.01em] text-ink">{c.hook}</h2>
      <p className="prose-q text-[15.5px] leading-snug text-muted">
        <Md md={c.takeaway} />
      </p>
      <button
        ref={panel}
        onClick={() => go({ name: 'concept', id: c.id, level: 3 })}
        className="group relative min-h-[150px] flex-1 overflow-hidden rounded-2xl border border-line bg-surface p-2 text-left hover:border-faint"
        aria-label={`Open the interactive simulation for ${c.title}`}
      >
        <div className="pointer-events-none max-h-full">
          <FillHeight.Provider value={ph}>{near ? <SimShell simId={c.sim} initial={{ ...(c.simParams ?? {}), ...(TEASER[c.sim] ?? {}) }} compact /> : <div className="h-[160px]" />}</FillHeight.Provider>
        </div>
        <span className="absolute right-2 bottom-2 rounded-full bg-bg/85 px-2.5 py-1 text-[12.5px] text-ink group-hover:bg-accent group-hover:text-accent-ink">Simulated · tap to experiment</span>
      </button>
      {first && first.t === 'p' && (
        <p className="prose-q line-clamp-4 text-[15px] leading-relaxed text-[#cfd6de] [@media(max-height:760px)]:line-clamp-2 [@media(max-height:660px)]:hidden">
          <Md md={first.md} />
        </p>
      )}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1.5" role="group" aria-label="Open at depth level">
          {LEVELS.map((l, i) => (
            <button
              key={l}
              onClick={() => go({ name: 'concept', id: c.id, level: i + 1 })}
              className={`min-h-11 flex-1 rounded-xl border px-1 py-1 text-[12.5px] leading-tight sm:text-[13.5px] ${levels & (1 << i) ? 'border-accent/60 bg-accent/10 text-ink' : 'border-line text-muted hover:text-ink'}`}
              title={`Level ${i + 1}: ${l} (key ${i + 1})`}
            >
              <span className="block font-mono text-[11px] text-faint">{i + 1}</span>
              {SHORT[i]}
            </button>
          ))}
        </div>
        <button onClick={() => toggleBookmark(c.id)} aria-pressed={saved} aria-label={saved ? 'Remove bookmark' : 'Save concept'} className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl border ${saved ? 'border-accent text-accent' : 'border-line text-muted hover:text-ink'}`}>
          <IBookmark filled={saved} />
        </button>
        <button onClick={() => setCommenting(true)} aria-label="Comment on this card" title="Leave feedback on this card" className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl border ${commented ? 'border-accent text-accent' : 'border-line text-muted hover:text-ink'}`}>
          <IComment />
        </button>
      </div>
      {commenting && <FeedbackSheet card={{ id: c.id, hook: c.hook }} onClose={() => setCommenting(false)} />}
      <div className="h-1" aria-hidden>
        <div className="h-1 rounded-full bg-line">
          <div className="h-1 rounded-full bg-accent transition-all" style={{ width: (popcount(levels) / 4) * 100 + '%' }} />
        </div>
      </div>
    </div>
  )
}

function CheckCard({ item, active }: { item: Extract<FeedItem, { kind: 'check' }>; active: boolean }) {
  const q = challengeById[item.challenge]
  const c = conceptById[item.id]
  const { answer } = useStore()
  return (
    <div className="mx-auto flex h-full w-full max-w-[680px] flex-col justify-center gap-4 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[12.5px] font-semibold text-accent">Quick check</span>
        <button onClick={() => go({ name: 'concept', id: c.id, level: 1 })} className="text-[13px] text-muted underline decoration-dotted underline-offset-2 hover:text-ink">
          {c.title}
        </button>
        <span className="ml-auto text-[12.5px] text-faint">{item.reason}</span>
      </div>
      <Question
        q={q}
        dense
        keyboard={active}
        onAnswer={(ok, conf) => answer(q.id, q.concept, ok, conf)}
        after={
          <div className="mt-3 flex flex-wrap gap-2">
            {q.sim && (
              <button onClick={() => go({ name: 'concept', id: c.id, level: 3 })} className="min-h-10 rounded-full border border-line px-3.5 text-[14px] text-ink hover:border-accent">
                See it in the simulation
              </button>
            )}
            <button onClick={() => go({ name: 'concept', id: c.id, level: 2 })} className="min-h-10 rounded-full border border-line px-3.5 text-[14px] text-ink hover:border-accent">
              Review the maths
            </button>
          </div>
        }
      />
    </div>
  )
}

type Card = Exclude<FeedItem, { kind: 'end' }>
type Item = Card | { kind: 'checkin'; id: string; n: number }
/** A feedback check-in appears after every CHECKIN_EVERY cards. */
const CHECKIN_EVERY = 12

function CheckinCard({ n }: { n: number }) {
  const notes = useNotes()
  return (
    <div className="mx-auto flex h-full w-full max-w-[680px] flex-col justify-center gap-4 overflow-y-auto px-4 py-6 sm:px-6">
      <span className="self-start rounded-full bg-raised px-2.5 py-1 text-[12.5px] text-muted">Check-in · {n} cards in</span>
      <h2 className="font-display text-[clamp(26px,5vw,36px)] leading-[1.08] font-extrabold text-ink">How is the scroll going?</h2>
      <p className="text-[15.5px] text-muted">Anything that was confusing, too easy, wrong, or that you want more of. Comments stay on this iPad until you export them from You → Feedback.</p>
      <NoteForm placeholder="e.g. The cointegration card lost me at the ADF test. More microstructure please." />
      <div className="flex flex-wrap items-center gap-3 text-[14px] text-faint">
        <span>{notes.length} comment{notes.length === 1 ? '' : 's'} saved</span>
        <button onClick={() => go({ name: 'feedback' })} className="text-muted underline decoration-dotted underline-offset-2 hover:text-ink">Review and export</button>
        <span className="ml-auto">Swipe up to keep going</span>
      </div>
    </div>
  )
}

export function Feed({ visible, overlayOpen }: { visible: boolean; overlayOpen: boolean }) {
  const { p, markSeen, toggleBookmark } = useStore()
  // Endless feed: start with one batch and append a freshly recommended batch whenever the
  // reader gets near the bottom, so there is always another card to swipe to.
  const batch = useCallback(() => buildFeed(p, Date.now()).filter((it): it is Card => it.kind !== 'end'), [p])
  const [cards, setItems] = useState<Card[]>(() => batch())
  const items = useMemo(() => {
    const out: Item[] = []
    cards.forEach((c, i) => {
      out.push(c)
      if ((i + 1) % CHECKIN_EVERY === 0) out.push({ kind: 'checkin', id: 'checkin-' + (i + 1), n: i + 1 })
    })
    return out
  }, [cards])
  const root = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const activeRef = useRef(0)

  useEffect(() => {
    if (active < items.length - 4) return
    setItems((cur) => {
      const last = cur[cur.length - 1]
      const lastId = last?.id
      let next = batch()
      while (next.length && next[0].id === lastId) next = next.slice(1)
      return next.length ? [...cur, ...next] : cur
    })
  }, [active, items.length, batch])

  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting && e.intersectionRatio > 0.55) {
          const i = Number((e.target as HTMLElement).dataset.i)
          activeRef.current = i
          setActive(i)
        }
      },
      { root: el, threshold: [0.55, 0.9] },
    )
    el.querySelectorAll('[data-i]').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [items])

  // dwell ≥ 1.2 s on a concept card counts as "seen" at the intuition level
  useEffect(() => {
    const it = items[active]
    if (!it || it.kind !== 'concept' || !visible || overlayOpen) return
    const t = setTimeout(() => markSeen(it.id, 0), 1200)
    return () => clearTimeout(t)
  }, [active, items, visible, overlayOpen, markSeen])

  const scrollTo = useCallback((i: number) => {
    const el = root.current?.querySelector(`[data-i="${Math.max(0, Math.min(items.length - 1, i))}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [items.length])

  useEffect(() => {
    if (!visible || overlayOpen) return
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const it = items[activeRef.current]
      if (['ArrowDown', 'j', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.shiftKey)) {
        e.preventDefault()
        scrollTo(activeRef.current + 1)
      } else if (['ArrowUp', 'k', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey)) {
        e.preventDefault()
        scrollTo(activeRef.current - 1)
      } else if (it?.kind === 'concept') {
        if (/^[1-4]$/.test(e.key)) go({ name: 'concept', id: it.id, level: Number(e.key) })
        else if (e.key === 'Enter' || e.key === 'o') go({ name: 'concept', id: it.id, level: 1 })
        else if (e.key === 'b') toggleBookmark(it.id)
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [visible, overlayOpen, items, scrollTo, toggleBookmark])

  return (
    <div className={`relative h-full ${visible ? '' : 'hidden'}`}>
      <div ref={root} className="feed h-full overflow-y-auto" aria-label="Discovery feed" role="feed">
        {items.map((it, i) => (
          <section key={i + it.id} data-i={i} className="snap h-full" aria-label={it.kind === 'concept' ? conceptById[it.id].hook : it.kind === 'checkin' ? 'Feedback check-in' : 'Quick check'}>
            {it.kind === 'concept' && <ConceptCard item={it} root={root} />}
            {it.kind === 'checkin' && <CheckinCard n={it.n} />}
            {it.kind === 'check' && <CheckCard item={it} active={i === active && visible && !overlayOpen} />}
          </section>
        ))}
      </div>
      <div className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 flex-col items-center gap-2 lg:flex">
        <button className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink" onClick={() => scrollTo(active - 1)} aria-label="Previous card (k)">
          <IUp />
        </button>
        <span className="font-mono text-[12px] text-faint">
          {active + 1}
        </span>
        <button className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink" onClick={() => scrollTo(active + 1)} aria-label="Next card (j)">
          <IDown />
        </button>
      </div>
    </div>
  )
}

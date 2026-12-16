import { useMemo, useState } from 'react'
import { concepts, conceptById } from '../content'
import { challengeById, challenges, challengesFor } from '../content/challenges'
import { DOMAINS } from '../content/schema'
import { pickChallenge } from '../lib/recommend'
import { RNG } from '../lib/rng'
import { dueConcepts, recentAccuracy, status, useStore } from '../state/store'
import { go } from '../state/router'
import { Question } from '../components/Question'
import { SimShell } from '../components/SimShell'
import type { Confidence } from '../lib/srs'

interface Result {
  q: string
  ok: boolean
  conf: Confidence
}

export function Screen({ title, sub, children }: { title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[980px] px-4 pt-6 pb-28 sm:px-6 lg:pt-10">
      <h1 className="font-display text-[clamp(28px,4.5vw,40px)] leading-[1.05] font-extrabold text-ink">{title}</h1>
      {sub && <div className="mt-2 max-w-[68ch] text-[16px] text-muted">{sub}</div>}
      <div className="mt-6">{children}</div>
    </div>
  )
}

function Session({ ids, title, onExit }: { ids: string[]; title: string; onExit: () => void }) {
  const [i, setI] = useState(0)
  const [results, setResults] = useState<Result[]>([])
  const { answer } = useStore()
  const q = challengeById[ids[i]]
  const answered = results.length > i

  if (i >= ids.length) {
    const ok = results.filter((r) => r.ok).length
    const byConf = ([1, 2, 3] as Confidence[]).map((c) => {
      const rs = results.filter((r) => r.conf === c)
      return { c, n: rs.length, acc: rs.length ? rs.filter((r) => r.ok).length / rs.length : NaN }
    })
    const missed = results.filter((r) => !r.ok).map((r) => challengeById[r.q].concept)
    return (
      <div className="rise rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-display text-[26px] font-extrabold text-ink">
          {ok} of {ids.length} correct
        </h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {byConf.map((b) => (
            <div key={b.c} className="rounded-xl bg-raised p-3">
              <div className="text-[13px] text-muted">{['Guessing', 'Fairly sure', 'Certain'][b.c - 1]}</div>
              <div className="font-mono text-[20px] text-ink">{b.n ? Math.round(100 * b.acc) + '%' : '—'}</div>
              <div className="text-[12px] text-faint">{b.n} answers</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[14px] text-muted">Well-calibrated answers get more accurate as confidence rises. Confidently wrong answers are scheduled for review within minutes.</p>
        {missed.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="text-[13px] text-faint">Revisit:</span>
            {[...new Set(missed)].map((c) => (
              <button key={c} onClick={() => go({ name: 'concept', id: c, level: 2 })} className="min-h-9 rounded-full border border-line px-3 text-[13.5px] text-ink hover:border-accent">
                {conceptById[c].title}
              </button>
            ))}
          </div>
        )}
        <button onClick={onExit} className="mt-5 min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-ink">
          Back to practice
        </button>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button onClick={onExit} className="min-h-10 rounded-full border border-line px-3 text-[14px] text-muted hover:text-ink">
          End session
        </button>
        <div className="text-[14px] text-muted">{title}</div>
        <div className="ml-auto font-mono text-[13px] text-faint">
          {i + 1} / {ids.length}
        </div>
      </div>
      <div className="mb-3 h-1 rounded-full bg-line">
        <div className="h-1 rounded-full bg-accent transition-all" style={{ width: (i / ids.length) * 100 + '%' }} />
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <button onClick={() => go({ name: 'concept', id: q.concept, level: 1 })} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
          <span className="h-2 w-2 rounded-full" style={{ background: DOMAINS[conceptById[q.concept].domain].color }} />
          {conceptById[q.concept].title}
        </button>
        <Question
          key={q.id}
          q={q}
          keyboard
          onAnswer={(ok, conf) => {
            answer(q.id, q.concept, ok, conf)
            setResults((r) => [...r, { q: q.id, ok, conf }])
          }}
          after={
            <>
              {q.sim && (
                <div className="mt-4">
                  <div className="mb-2 text-[13px] text-muted">See it happen</div>
                  <SimShell simId={q.sim.id} initial={q.sim.params} />
                </div>
              )}
            </>
          }
        />
        {answered && (
          <div className="mt-4 flex justify-end">
            <button autoFocus onClick={() => setI(i + 1)} className="min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-ink">
              {i + 1 < ids.length ? 'Next question' : 'See results'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function Practice({ concept }: { concept?: string }) {
  const { p } = useStore()
  const [session, setSession] = useState<{ ids: string[]; title: string } | null>(() => (concept && conceptById[concept] ? { ids: challengesFor(concept).map((q) => q.id), title: conceptById[concept].title } : null))
  const now = Date.now()
  const due = dueConcepts(p, now).filter((id) => p.seen[id])
  const reviewIds = useMemo(() => due.map((id) => pickChallenge(p, id)).filter(Boolean) as string[], [due, p])

  const mixed = () => {
    const rng = new RNG(Math.floor(now / 60000))
    const weight = (id: string) => {
      const q = challengeById[id]
      const acc = recentAccuracy(p, q.concept)
      const tried = p.attempts.some((a) => a.q === id)
      return (acc === null ? 1 : 1.5 - acc) * (tried ? 0.6 : 1) * (p.seen[q.concept] ? 1.3 : 0.7) * (0.5 + rng.uniform())
    }
    return [...challenges.map((q) => q.id)].sort((a, b) => weight(b) - weight(a)).slice(0, 8)
  }
  const predictIds = challenges.filter((q) => q.kind === 'predict').map((q) => q.id)

  if (session) return <Screen title="Challenge mode"><Session ids={session.ids} title={session.title} onExit={() => { setSession(null); if (concept) go({ name: 'practice' }) }} /></Screen>

  return (
    <Screen title="Challenge mode" sub="Short questions that ask you to commit to an answer and a confidence level before seeing the solution. Results feed a spaced-repetition schedule per concept.">
      <div className="grid gap-3 sm:grid-cols-3">
        <button disabled={!reviewIds.length} onClick={() => setSession({ ids: reviewIds, title: 'Spaced review' })} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent disabled:opacity-50">
          <div className="font-display text-[20px] font-bold text-ink">Review queue</div>
          <div className="mt-1 text-[14px] text-muted">{reviewIds.length ? `${reviewIds.length} concept${reviewIds.length > 1 ? 's' : ''} due now` : 'Nothing due. Explore some cards first.'}</div>
        </button>
        <button onClick={() => setSession({ ids: mixed(), title: 'Mixed practice' })} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
          <div className="font-display text-[20px] font-bold text-ink">Mixed practice</div>
          <div className="mt-1 text-[14px] text-muted">8 questions, weighted toward weak and untried concepts</div>
        </button>
        <button onClick={() => setSession({ ids: predictIds, title: 'Predict, then check' })} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
          <div className="font-display text-[20px] font-bold text-ink">Predict, then check</div>
          <div className="mt-1 text-[14px] text-muted">{predictIds.length} prediction questions, each followed by its live simulation</div>
        </button>
      </div>
      <h2 className="mt-8 mb-3 font-display text-[20px] font-bold text-ink">By concept</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {concepts.map((c) => {
          const n = challengesFor(c.id).length
          const acc = recentAccuracy(p, c.id)
          const s = status(p, c.id)
          return (
            <button key={c.id} onClick={() => setSession({ ids: challengesFor(c.id).map((q) => q.id), title: c.title })} className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left hover:border-accent">
              <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: DOMAINS[c.domain].color }} />
              <span className="flex-1">
                <span className="block text-[15px] text-ink">{c.title}</span>
                <span className="block text-[12.5px] text-faint">
                  {n} question{n > 1 ? 's' : ''} · {s === 'new' ? 'not yet seen' : acc === null ? 'not attempted' : `recent accuracy ${Math.round(100 * acc)}%`}
                </span>
              </span>
              {s === 'weak' && <span className="rounded-full bg-bad/15 px-2 py-0.5 text-[12px] text-bad">needs review</span>}
              {s === 'solid' && <span className="rounded-full bg-good/15 px-2 py-0.5 text-[12px] text-good">solid</span>}
            </button>
          )
        })}
      </div>
    </Screen>
  )
}

// Feed ordering. Deliberately simple, deterministic and explainable: every item
// carries the rule that put it there, and the UI shows that reason.
import { concepts, conceptById } from '../content'
import { challengesFor } from '../content/challenges'
import { dueConcepts, recentAccuracy, status, type Progress } from '../state/store'

export type FeedItem =
  | { kind: 'concept'; id: string; reason: string; tag: 'new' | 'review' | 'prereq' | 'apply' }
  | { kind: 'check'; id: string; challenge: string; reason: string }
  | { kind: 'end' }

/** Opening order for a new learner: surprising hooks first, foundations interleaved. */
export const DISCOVERY_ORDER = ['win-rate', 'sqrt-time', 'coint', 'arcsine', 'vol-drag', 'bayes', 'garch', 'ou', 'orderbook', 'market-making', 'clt', 'sharpe-noise', 'ppv', 'overfit', 'pairs', 'tx-costs', 'leakage', 'mom-mr', 'hmm', 'kalman', 'crowding', 'lf-vs-hf']

export function pickChallenge(p: Progress, conceptId: string): string | null {
  const qs = challengesFor(conceptId)
  if (!qs.length) return null
  // prefer a question answered wrong most recently, else the least-recently attempted, else the easiest
  const last = new Map<string, { at: number; ok: boolean }>()
  for (const a of p.attempts) if (a.c === conceptId) last.set(a.q, { at: a.at, ok: a.ok })
  const wrong = qs.filter((q) => last.get(q.id)?.ok === false)
  if (wrong.length) return wrong[0].id
  const fresh = qs.filter((q) => !last.has(q.id)).sort((a, b) => a.difficulty - b.difficulty)
  if (fresh.length) return fresh[0].id
  return [...qs].sort((a, b) => (last.get(a.id)!.at - last.get(b.id)!.at))[0].id
}

export function buildFeed(p: Progress, now: number): FeedItem[] {
  const order = [...DISCOVERY_ORDER, ...concepts.map((c) => c.id).filter((id) => !DISCOVERY_ORDER.includes(id))]
  const placed = new Set<string>()
  const out: FeedItem[] = []
  const pendingChecks: { at: number; item: FeedItem }[] = []

  // Queues
  const qNew = order.filter((id) => !p.seen[id])
  const qReview: FeedItem[] = []
  for (const id of dueConcepts(p, now)) {
    if (!p.seen[id]) continue
    const ch = pickChallenge(p, id)
    if (ch) qReview.push({ kind: 'check', id, challenge: ch, reason: recentAccuracy(p, id) === null ? 'First retrieval: scheduled after you saw this card' : 'Due for spaced review' })
  }
  for (const id of order) {
    if (status(p, id) === 'weak' && !qReview.some((x) => x.kind === 'check' && x.id === id)) qReview.push({ kind: 'concept', id, reason: 'Needs reinforcement: recent answers were mostly wrong', tag: 'review' })
  }
  // apply: unseen concepts whose prerequisites are all demonstrated (correct answers), surfaced with that reason
  const demonstrated = (id: string) => (recentAccuracy(p, id) ?? 0) >= 0.6
  const qApply = order.filter((id) => !p.seen[id] && conceptById[id].prereqs.length > 0 && conceptById[id].prereqs.every(demonstrated))

  const placeConcept = (id: string, reason: string, tag: 'new' | 'review' | 'prereq' | 'apply') => {
    if (placed.has(id)) return
    placed.add(id)
    out.push({ kind: 'concept', id, reason, tag })
    // retrieval practice a few cards after first exposure
    if (!p.seen[id]) {
      const ch = pickChallenge(p, id)
      if (ch) pendingChecks.push({ at: out.length + 3, item: { kind: 'check', id, challenge: ch, reason: 'Retrieval practice, a few cards after you first saw it' } })
    }
  }

  const takeNew = (): boolean => {
    while (qNew.length) {
      const id = qNew.shift()!
      if (placed.has(id)) continue
      const missing = conceptById[id].prereqs.filter((pr) => !p.seen[pr] && !placed.has(pr))
      placeConcept(id, missing.length ? 'New discovery (prerequisites follow next)' : 'New discovery', 'new')
      for (const pr of missing) placeConcept(pr, `Prerequisite for “${conceptById[id].title}”`, 'prereq')
      return true
    }
    return false
  }
  const takeReview = (): boolean => {
    const it = qReview.shift()
    if (!it) return false
    if (it.kind === 'concept') {
      if (placed.has(it.id)) return takeReview()
      placed.add(it.id)
    }
    out.push(it)
    return true
  }
  const takeApply = (): boolean => {
    while (qApply.length) {
      const id = qApply.shift()!
      if (placed.has(id)) continue
      placeConcept(id, 'Apply what you know: you have shown the prerequisites', 'apply')
      return true
    }
    return false
  }

  const pattern = ['new', 'new', 'review', 'new', 'apply', 'review'] as const
  let guard = 0
  while (guard++ < 400) {
    // flush retrieval checks whose slot has come
    const ready = pendingChecks.filter((c) => c.at <= out.length)
    for (const c of ready) {
      out.push(c.item)
      pendingChecks.splice(pendingChecks.indexOf(c), 1)
    }
    const slot = pattern[guard % pattern.length]
    const ok =
      (slot === 'new' && (takeNew() || takeReview() || takeApply())) ||
      (slot === 'review' && (takeReview() || takeNew() || takeApply())) ||
      (slot === 'apply' && (takeApply() || takeNew() || takeReview()))
    if (!ok) break
  }
  for (const c of pendingChecks) out.push(c.item)
  // a learner who has seen everything still gets a feed: resurface seen concepts, least recently viewed first
  if (!out.some((x) => x.kind === 'concept')) {
    const seen = Object.entries(p.seen).sort((a, b) => a[1].last - b[1].last).slice(0, 8)
    for (const [id] of seen) out.push({ kind: 'concept', id, reason: 'Revisit: least recently viewed', tag: 'review' })
  }
  out.push({ kind: 'end' })
  return out
}

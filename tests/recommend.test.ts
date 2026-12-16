import { describe, expect, it } from 'vitest'
import { buildFeed } from '../src/lib/recommend'
import { concepts } from '../src/content'
import { newCard, review, DAY } from '../src/lib/srs'
import type { Progress } from '../src/state/store'
import { mastery, status } from '../src/state/store'

const empty = (): Progress => ({ v: 1, seen: {}, bookmarks: [], attempts: [], srs: {}, lab: {} })

describe('feed recommendation', () => {
  it('new learner: every concept exactly once, retrieval checks interleaved, prerequisites never far behind', () => {
    const f = buildFeed(empty(), 0)
    const ids = f.filter((x) => x.kind === 'concept').map((x) => (x as { id: string }).id)
    expect(new Set(ids).size).toBe(concepts.length)
    expect(ids.length).toBe(concepts.length)
    expect(f.filter((x) => x.kind === 'check').length).toBeGreaterThan(10)
    expect(f[f.length - 1].kind).toBe('end')
    // each check comes after its concept
    f.forEach((x, i) => {
      if (x.kind === 'check') expect(f.slice(0, i).some((y) => y.kind === 'concept' && y.id === x.id)).toBe(true)
    })
    // a concept's prerequisites appear before it or within the next 3 cards
    concepts.forEach((c) => {
      const at = f.findIndex((x) => x.kind === 'concept' && x.id === c.id)
      for (const pr of c.prereqs) expect(f.findIndex((x) => x.kind === 'concept' && x.id === pr)).toBeLessThan(at + 4)
    })
  })
  it('returning learner: due reviews and weak concepts are surfaced with reasons', () => {
    const p = empty()
    const now = 10 * DAY
    for (const id of ['sqrt-time', 'coint', 'win-rate']) p.seen[id] = { first: 0, last: 0, views: 1, levels: 1 }
    p.srs['sqrt-time'] = review(newCard(0), 5, 0) // due at 1 day: overdue
    p.srs['win-rate'] = review(review(newCard(0), 5, 0), 5, DAY) // due at 4 days
    p.srs['coint'] = { ...newCard(0), due: now + 5 * DAY }
    p.attempts.push({ q: 'co1', c: 'coint', ok: false, conf: 3, at: 0 }, { q: 'co2', c: 'coint', ok: false, conf: 2, at: 1 })
    const f = buildFeed(p, now)
    const checks = f.filter((x) => x.kind === 'check') as { id: string; reason: string }[]
    expect(checks.some((c) => c.id === 'sqrt-time' && /review|retrieval/i.test(c.reason))).toBe(true)
    const weak = f.find((x) => x.kind === 'concept' && x.id === 'coint') as { reason: string } | undefined
    expect(weak?.reason).toMatch(/reinforcement/i)
    expect(status(p, 'coint')).toBe('weak')
    expect(mastery(p, 'coint')).toBeCloseTo(0.25 * 0.25, 10)
    // seen concepts are not re-shown as "new"
    expect(f.some((x) => x.kind === 'concept' && x.id === 'sqrt-time')).toBe(false)
  })
})

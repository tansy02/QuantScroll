// Content integrity: every card points at a real simulation, prerequisites form a DAG,
// challenges are well-formed, and every LaTeX fragment compiles in KaTeX (strict).
import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { concepts, conceptById, paths, lab } from '../src/content'
import { challenges } from '../src/content/challenges'
import { SIMS } from '../src/sims/registry'
import { defaults } from '../src/sims/types'
import type { Block } from '../src/content/schema'

const TOKEN = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g
function texIn(md: string): string[] {
  const s = md.replace(/\\\$/g, '')
  return (s.match(TOKEN) ?? []).map((t) => (t.startsWith('$$') ? t.slice(2, -2) : t.slice(1, -1)))
}
function blockTex(b: Block): string[] {
  switch (b.t) {
    case 'p': case 'note': return texIn(b.md)
    case 'math': return [b.tex, ...(b.caption ? texIn(b.caption) : [])]
    case 'list': return b.items.flatMap(texIn)
    case 'table': return [...b.head, ...b.rows.flat()].flatMap(texIn)
    case 'steps': return b.items.flatMap((s) => texIn(s.md))
    case 'code': return b.caption ? texIn(b.caption) : []
  }
}

describe('content', () => {
  it('has at least 15 cards, each with four levels and a real simulation', () => {
    expect(concepts.length).toBeGreaterThanOrEqual(15)
    for (const c of concepts) {
      expect(SIMS[c.sim], c.id).toBeDefined()
      expect(c.intuition.length && c.math.length && c.research.length, c.id).toBeTruthy()
      expect(c.experiment.prompts.length, c.id).toBeGreaterThanOrEqual(2)
      expect(c.citations.length, c.id).toBeGreaterThan(0)
      for (const p of c.prereqs) expect(conceptById[p], `${c.id} -> ${p}`).toBeDefined()
    }
    expect(new Set(concepts.map((c) => c.id)).size).toBe(concepts.length)
  })
  it('prerequisite graph is acyclic', () => {
    const state: Record<string, number> = {}
    const visit = (id: string) => {
      if (state[id] === 1) throw new Error('cycle at ' + id)
      if (state[id] === 2) return
      state[id] = 1
      conceptById[id].prereqs.forEach(visit)
      state[id] = 2
    }
    concepts.forEach((c) => visit(c.id))
  })
  it('challenges, paths and lab are consistent', () => {
    for (const q of challenges) {
      expect(conceptById[q.concept], q.id).toBeDefined()
      if (q.kind !== 'numeric') expect(q.answer).toBeLessThan(q.options!.length)
      if (q.sim) {
        expect(SIMS[q.sim.id], q.id).toBeDefined()
        for (const k of Object.keys(q.sim.params ?? {})) expect(k in defaults(SIMS[q.sim.id]), `${q.id}.${k}`).toBe(true)
      }
    }
    for (const c of concepts) expect(challenges.some((q) => q.concept === c.id), `challenge for ${c.id}`).toBe(true)
    for (const p of paths) for (const s of p.steps) expect(conceptById[s], `${p.id}:${s}`).toBeDefined()
    for (const e of lab) {
      expect(SIMS[e.sim]).toBeDefined()
      for (const pr of e.presets) for (const k of Object.keys(pr.params)) expect(k in defaults(SIMS[e.sim]), `${e.id}.${k}`).toBe(true)
    }
  })
  it('every LaTeX fragment renders without KaTeX errors', () => {
    const all: [string, string][] = []
    for (const c of concepts) {
      for (const b of [...c.intuition, ...c.math, ...c.research]) for (const t of blockTex(b)) all.push([c.id, t])
      for (const m of [c.takeaway, c.experiment.intro, ...c.experiment.prompts]) for (const t of texIn(m)) all.push([c.id, t])
    }
    for (const q of challenges) for (const m of [q.prompt, q.explain, ...(q.options ?? [])]) for (const t of texIn(m)) all.push([q.id, t])
    for (const e of lab) for (const m of [e.question, e.predictionPrompt, ...e.reflection, ...e.assumptions, ...e.protocol.map((p) => p.md)]) for (const t of texIn(m)) all.push([e.id, t])
    for (const s of Object.values(SIMS)) for (const t of texIn(s.model)) all.push([s.id, t])
    const bad: string[] = []
    for (const [id, t] of all) {
      try { katex.renderToString(t, { throwOnError: true, strict: 'ignore' }) } catch (e) { bad.push(`${id}: ${t} -> ${(e as Error).message.slice(0, 80)}`) }
    }
    expect(bad).toEqual([])
    expect(all.length).toBeGreaterThan(300)
  })
})

describe('simulations run at defaults and at every preset used by content', () => {
  it('compute + readouts without throwing, within a time budget', () => {
    const runs: [string, Record<string, unknown>][] = Object.values(SIMS).map((s) => [s.id, {}])
    for (const q of challenges) if (q.sim) runs.push([q.sim.id, q.sim.params ?? {}])
    for (const e of lab) for (const p of e.presets) runs.push([e.sim, p.params])
    for (const c of concepts) runs.push([c.sim, c.simParams ?? {}])
    const slow: string[] = []
    for (const [id, over] of runs) {
      const s = SIMS[id]
      const p = { ...defaults(s), ...over } as Record<string, number | string | boolean>
      const t0 = performance.now()
      const r = s.compute(p, 42)
      const ro = s.readouts ? s.readouts(r, p) : []
      const dt = performance.now() - t0
      for (const o of ro) expect(typeof o.value, `${id} ${o.label}`).toBe('string')
      if (dt > 400) slow.push(`${id} ${JSON.stringify(over)} ${dt.toFixed(0)}ms`)
    }
    expect(slow).toEqual([])
  })
})

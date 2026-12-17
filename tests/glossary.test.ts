// Glossary integrity and term matching. See src/content/glossary.ts and src/lib/terms.ts.
import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { glossary, termById } from '../src/content/glossary'
import { concepts, conceptById } from '../src/content'
import { DOMAINS } from '../src/content/schema'
import { buildMatcher, findTerms, phrasesOf, proseOnly, termUsage } from '../src/lib/terms'
import { GLOSSARY_KEY, loadGlossaryFrom } from '../src/state/glossary'
import { listRecovery, STATE_KEYS } from '../src/state/persist'
import { MemStore } from './memstore'

const m = buildMatcher(glossary)
const ids = (s: string) => findTerms(s, m).map((h) => h.id)
const strictTex = (tex: string) => katex.renderToString(tex, { throwOnError: true, strict: 'error', displayMode: true })
const TOKEN = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g
const texIn = (md: string) => (md.replace(/\\\$/g, '').match(TOKEN) ?? []).map((t) => (t.startsWith('$$') ? t.slice(2, -2) : t.slice(1, -1)))

describe('glossary content', () => {
  it('ids are unique and references resolve', () => {
    expect(new Set(glossary.map((t) => t.id)).size).toBe(glossary.length)
    for (const t of glossary) {
      expect(DOMAINS[t.domain], t.id).toBeTruthy()
      for (const s of t.see ?? []) expect(termById[s], `${t.id} → see ${s}`).toBeTruthy()
      if (t.home) expect(conceptById[t.home], `${t.id} → home ${t.home}`).toBeTruthy()
      expect(t.short.length, t.id).toBeLessThan(220)
      expect(t.example.length, t.id).toBeGreaterThan(10)
    }
  })
  it('no phrase is claimed by two entries', () => {
    const owner = new Map<string, string>()
    for (const t of glossary)
      for (const p of phrasesOf(t)) {
        const k = p.toLowerCase()
        expect(owner.get(k) ?? t.id, `"${p}" in ${t.id} and ${owner.get(k)}`).toBe(t.id)
        owner.set(k, t.id)
      }
  })
  it('every formula and inline maths compiles in KaTeX', () => {
    for (const t of glossary) {
      if (t.formula) expect(() => strictTex(t.formula!), t.id).not.toThrow()
      for (const md of [t.short, t.example, t.where ?? '']) for (const tex of texIn(md)) expect(() => strictTex(tex), `${t.id}: ${tex}`).not.toThrow()
    }
  })
  it('every entry is used by at least one card', () => {
    const u = termUsage(glossary, concepts, m)
    const unused = glossary.filter((t) => !u[t.id].length).map((t) => t.id)
    expect(unused).toEqual([])
    for (const t of glossary) if (t.home) expect(u[t.id][0]).toBe(t.home)
  })
})

describe('term matching', () => {
  it('matches whole words, case-insensitively', () => {
    expect(ids('Cointegration differs from correlation.')).toEqual(['cointegration', 'correlation'])
    expect(ids('two cointegrated series')).toEqual(['cointegration'])
    expect(ids('autocorrelations')).toEqual(['autocorrelation'])
    expect(ids('a halfway point')).toEqual([])
  })
  it('prefers the longest phrase', () => {
    expect(ids('a hidden Markov model')).toEqual(['hmm'])
    expect(ids('a non-stationary series')).toEqual(['stationarity'])
    expect(ids('the deflated Sharpe ratio')).toEqual(['deflated-sharpe'])
  })
  it('acronyms only match in capitals', () => {
    expect(ids('the OU process and an IC of 0.05')).toEqual(['ou', 'information-coefficient'])
    expect(ids('you ou ic')).toEqual([])
  })
  it('ignores maths and code', () => {
    expect(ids(proseOnly('$\\text{variance}$ and `turnover` but turnover'))).toEqual(['turnover'])
    expect(ids('prices drift apart')).toEqual([])
  })
})

describe('saved terms storage', () => {
  it('is part of snapshots', () => expect(STATE_KEYS).toContain(GLOSSARY_KEY))
  it('missing → empty and writable', () => {
    expect(loadGlossaryFrom(new MemStore())).toEqual({ data: { v: 1, saved: [] }, readOnly: false })
  })
  it('keeps unknown ids and drops junk', () => {
    const s = new MemStore()
    s.setItem(GLOSSARY_KEY, JSON.stringify({ v: 1, saved: ['ou', 'renamed-later', 3, 'ou'] }))
    expect(loadGlossaryFrom(s).data.saved).toEqual(['ou', 'renamed-later'])
  })
  it('corrupt data is quarantined, not lost', () => {
    const s = new MemStore()
    s.setItem(GLOSSARY_KEY, '{oops')
    expect(loadGlossaryFrom(s).data.saved).toEqual([])
    expect(listRecovery(s).some((r) => r.key === GLOSSARY_KEY && r.raw === '{oops')).toBe(true)
    expect(s.getItem(GLOSSARY_KEY)).toBe('{oops')
  })
  it('data from a newer version is read-only', () => {
    const s = new MemStore()
    s.setItem(GLOSSARY_KEY, JSON.stringify({ v: 2, saved: ['ou'] }))
    expect(loadGlossaryFrom(s)).toEqual({ data: { v: 1, saved: ['ou'] }, readOnly: true })
  })
})

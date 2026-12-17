// Finding glossary terms in card text. Pure functions, so they can be unit-tested.
import type { Block, Concept } from '../content/schema'
import type { GlossaryTerm } from '../content/glossary'

export interface TermHit {
  start: number
  end: number
  id: string
}

export interface Matcher {
  re: RegExp
  /** lower-cased phrase -> entry; `cs` phrases (acronyms) only match with the exact case */
  phrases: Map<string, { id: string; phrase: string; cs: boolean }>
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Acronyms such as OU, IC, HMM must match in capitals so ordinary words never link. */
const caseSensitive = (p: string) => /[A-Z]{2}/.test(p)

export function phrasesOf(t: GlossaryTerm): string[] {
  // "Spread (pairs)": the bare word is too ambiguous, so only the listed phrasings link
  const base = /\(.*\)$/.test(t.term) ? [] : [t.term]
  return [...new Set([...base, ...(t.match ?? [])])]
}

export function buildMatcher(terms: GlossaryTerm[]): Matcher {
  const phrases = new Map<string, { id: string; phrase: string; cs: boolean }>()
  for (const t of terms) {
    for (const p of phrasesOf(t)) {
      const k = p.toLowerCase()
      const prev = phrases.get(k)
      // "IID" and "iid" for the same entry: the lower-case spelling makes it case-insensitive
      if (!prev) phrases.set(k, { id: t.id, phrase: p, cs: caseSensitive(p) })
      else if (prev.id === t.id && !caseSensitive(p)) prev.cs = false
    }
  }
  // longest first, so "hidden Markov model" wins over "Markov"
  const alts = [...phrases.keys()].sort((a, b) => b.length - a.length).map(esc)
  // whole words only: no letter or digit directly before or after (works for "half-life", "AR(1)")
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  return { re, phrases }
}

/** All term occurrences in plain text (no maths or code), left to right. */
export function findTerms(text: string, m: Matcher): TermHit[] {
  const out: TermHit[] = []
  m.re.lastIndex = 0
  let x: RegExpExecArray | null
  while ((x = m.re.exec(text))) {
    const hit = m.phrases.get(x[0].toLowerCase())
    if (hit && (!hit.cs || x[0] === hit.phrase)) out.push({ start: x.index, end: x.index + x[0].length, id: hit.id })
  }
  return out
}

/** Remove $maths$ and `code` so formulas never count as uses of a term. */
export function proseOnly(md: string): string {
  return md
    .replace(/\\\$/g, ' ')
    .replace(/\$\$[\s\S]+?\$\$/g, ' ')
    .replace(/\$[^$\n]+?\$/g, ' ')
    .replace(/`[^`]+?`/g, ' ')
}

function blockText(b: Block): string[] {
  switch (b.t) {
    case 'p':
    case 'note':
      return [b.md]
    case 'math':
      return b.caption ? [b.caption] : []
    case 'list':
      return b.items
    case 'code':
      return b.caption ? [b.caption] : []
    case 'table':
      return [...b.head, ...b.rows.flat()]
    case 'steps':
      return b.items.flatMap((s) => [s.title, s.md])
  }
}

export function conceptText(c: Concept): string[] {
  return [c.title, c.hook, c.takeaway, ...c.tags, ...[...c.intuition, ...c.math, ...c.research].flatMap(blockText), c.experiment.intro, ...c.experiment.prompts]
}

/**
 * Which cards use each term. The term's home card comes first, then cards by number of mentions.
 */
export function termUsage(terms: GlossaryTerm[], concepts: Concept[], m: Matcher = buildMatcher(terms)): Record<string, string[]> {
  const count: Record<string, Map<string, number>> = Object.fromEntries(terms.map((t) => [t.id, new Map()]))
  for (const c of concepts) {
    for (const s of conceptText(c)) {
      for (const h of findTerms(proseOnly(s), m)) count[h.id].set(c.id, (count[h.id].get(c.id) ?? 0) + 1)
    }
  }
  const out: Record<string, string[]> = {}
  for (const t of terms) {
    const ids = [...count[t.id].entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
    out[t.id] = [...new Set(t.home ? [t.home, ...ids] : ids)]
  }
  return out
}

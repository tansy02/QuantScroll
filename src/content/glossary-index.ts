import { concepts } from './index'
import { glossary, termById } from './glossary'
import { buildMatcher, termUsage } from '../lib/terms'

export { glossary, termById }
export const termMatcher = buildMatcher(glossary)

let usage: Record<string, string[]> | null = null
/** Card ids that use each term (computed once, on first use). */
export function cardsUsing(id: string): string[] {
  usage ??= termUsage(glossary, concepts, termMatcher)
  return usage[id] ?? []
}

/** Terms whose home card is this concept: not linked inside that card's own text. */
export const homeTerms: Record<string, Set<string>> = {}
for (const t of glossary) if (t.home) (homeTerms[t.home] ??= new Set()).add(t.id)

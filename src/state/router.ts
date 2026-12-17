import { useEffect, useState } from 'react'

// Hash routes are plain "#name" values (letters, digits, hyphens) so they survive
// being embedded and copied as links.
export type Route =
  | { name: 'feed' }
  | { name: 'concept'; id: string; level: number }
  | { name: 'paths' }
  | { name: 'path'; id: string }
  | { name: 'map' }
  | { name: 'practice'; concept?: string }
  | { name: 'lab' }
  | { name: 'experiment'; id: string }
  | { name: 'saved' }
  | { name: 'progress' }
  | { name: 'feedback' }
  | { name: 'glossary'; term?: string }

export function parse(hash: string): Route {
  const h = hash.replace(/^#/, '')
  let m: RegExpMatchArray | null
  if (!h || h === 'feed') return { name: 'feed' }
  if ((m = h.match(/^c-(.+)-([1-4])$/))) return { name: 'concept', id: m[1], level: Number(m[2]) }
  if ((m = h.match(/^c-(.+)$/))) return { name: 'concept', id: m[1], level: 1 }
  if ((m = h.match(/^path-(.+)$/))) return { name: 'path', id: m[1] }
  if ((m = h.match(/^exp-(.+)$/))) return { name: 'experiment', id: m[1] }
  if ((m = h.match(/^practice-(.+)$/))) return { name: 'practice', concept: m[1] }
  if ((m = h.match(/^glossary-(.+)$/))) return { name: 'glossary', term: m[1] }
  if (h === 'paths' || h === 'map' || h === 'practice' || h === 'lab' || h === 'saved' || h === 'progress' || h === 'feedback' || h === 'glossary') return { name: h } as Route
  return { name: 'feed' }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'feed': return '#feed'
    case 'concept': return `#c-${r.id}-${r.level}`
    case 'path': return `#path-${r.id}`
    case 'experiment': return `#exp-${r.id}`
    case 'practice': return r.concept ? `#practice-${r.concept}` : '#practice'
    case 'glossary': return r.term ? `#glossary-${r.term}` : '#glossary'
    default: return '#' + r.name
  }
}

let lastNonConcept = '#feed'

export function go(r: Route) {
  if (r.name === 'concept' && !location.hash.startsWith('#c-')) lastNonConcept = location.hash || '#feed'
  location.hash = href(r)
}

/** Update the address for the current view without adding a history entry. */
export function replaceHash(r: Route) {
  try {
    history.replaceState(null, '', href(r))
  } catch {
    /* sandboxed frames may refuse */
  }
}

/** Close a concept view: return to wherever it was opened from. */
export function closeConcept() {
  location.hash = lastNonConcept || '#feed'
}

export function useRoute(): Route {
  const [r, setR] = useState<Route>(() => parse(location.hash))
  useEffect(() => {
    const on = () => setR(parse(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return r
}

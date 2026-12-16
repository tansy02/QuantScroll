// Learner model + persistence. Everything lives in one JSON object in localStorage
// (wrapped in try/catch: storage can be missing or throw in sandboxed frames).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { newCard, quality, review, type Confidence, type SrsCard } from '../lib/srs'
import { concepts } from '../content'

export interface Seen {
  first: number
  last: number
  views: number
  /** bitmask of explored depth levels: bit 0 = intuition … bit 3 = researcher */
  levels: number
}

export interface Attempt {
  q: string
  c: string
  ok: boolean
  conf: Confidence
  at: number
}

export interface LabState {
  prediction: string
  notes: Record<number, string>
  done: number[]
  revealed: boolean
}

export interface Progress {
  v: 1
  seen: Record<string, Seen>
  bookmarks: string[]
  attempts: Attempt[]
  srs: Record<string, SrsCard>
  lab: Record<string, LabState>
}

const KEY = 'quantscroll.progress.v1'
const empty = (): Progress => ({ v: 1, seen: {}, bookmarks: [], attempts: [], srs: {}, lab: {} })

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty()
    const p = JSON.parse(raw) as Progress
    if (p.v !== 1) return empty()
    return { ...empty(), ...p }
  } catch {
    return empty()
  }
}

function save(p: Progress): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- derived learner model

export type Status = 'new' | 'seen' | 'learning' | 'weak' | 'solid'

export function popcount(m: number) {
  let c = 0
  for (let i = 0; i < 4; i++) if (m & (1 << i)) c++
  return c
}

/** Exponentially weighted accuracy (weight 0.5 on the latest answer) for one concept, or null if never attempted. */
export function recentAccuracy(p: Progress, conceptId: string): number | null {
  const a = p.attempts.filter((x) => x.c === conceptId)
  if (!a.length) return null
  let e = a[0].ok ? 1 : 0
  for (let i = 1; i < a.length; i++) e = 0.5 * e + 0.5 * (a[i].ok ? 1 : 0)
  return e
}

/** Mastery in [0,1]: 25% depth explored, 75% demonstrated understanding (recent accuracy). */
export function mastery(p: Progress, conceptId: string): number {
  const s = p.seen[conceptId]
  const depth = s ? popcount(s.levels) / 4 : 0
  const acc = recentAccuracy(p, conceptId)
  return acc === null ? 0.25 * depth : 0.25 * depth + 0.75 * acc
}

export function status(p: Progress, conceptId: string): Status {
  if (!p.seen[conceptId]) return 'new'
  const acc = recentAccuracy(p, conceptId)
  if (acc === null) return 'seen'
  if (acc < 0.6) return 'weak'
  const card = p.srs[conceptId]
  if (acc >= 0.8 && card && card.reps >= 2) return 'solid'
  return 'learning'
}

export function dueConcepts(p: Progress, now: number): string[] {
  return Object.entries(p.srs)
    .filter(([, c]) => c.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id)
}

// ---------------------------------------------------------------- context

interface Store {
  p: Progress
  persisted: boolean
  markSeen: (id: string, level?: number) => void
  toggleBookmark: (id: string) => void
  answer: (q: string, c: string, ok: boolean, conf: Confidence) => void
  setLab: (id: string, patch: Partial<LabState>) => void
  reset: () => void
  importJSON: (json: string) => boolean
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [p, setP] = useState<Progress>(loadProgress)
  const [persisted, setPersisted] = useState(true)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const t = setTimeout(() => setPersisted(save(p)), 150)
    return () => clearTimeout(t)
  }, [p])

  const markSeen = useCallback((id: string, level = 0) => {
    setP((s) => {
      const now = Date.now()
      const prev = s.seen[id]
      const bit = 1 << level
      if (prev && prev.levels & bit && now - prev.last < 30_000) return s
      const seen = { ...s.seen, [id]: prev ? { ...prev, last: now, views: prev.views + (now - prev.last > 30_000 ? 1 : 0), levels: prev.levels | bit } : { first: now, last: now, views: 1, levels: bit } }
      // first exposure schedules the first retrieval opportunity
      const srs = s.srs[id] ? s.srs : { ...s.srs, [id]: newCard(now) }
      return { ...s, seen, srs }
    })
  }, [])

  const toggleBookmark = useCallback((id: string) => {
    setP((s) => ({ ...s, bookmarks: s.bookmarks.includes(id) ? s.bookmarks.filter((b) => b !== id) : [...s.bookmarks, id] }))
  }, [])

  const answer = useCallback((q: string, c: string, ok: boolean, conf: Confidence) => {
    setP((s) => {
      const now = Date.now()
      const card = s.srs[c] ?? newCard(now)
      // answering a question counts as engaging with the concept, even without opening its card
      const seen = s.seen[c] ? s.seen : { ...s.seen, [c]: { first: now, last: now, views: 1, levels: 0 } }
      return { ...s, seen, attempts: [...s.attempts, { q, c, ok, conf, at: now }], srs: { ...s.srs, [c]: review(card, quality(ok, conf), now) } }
    })
  }, [])

  const setLab = useCallback((id: string, patch: Partial<LabState>) => {
    setP((s) => {
      const cur = s.lab[id] ?? { prediction: '', notes: {}, done: [], revealed: false }
      return { ...s, lab: { ...s.lab, [id]: { ...cur, ...patch } } }
    })
  }, [])

  const reset = useCallback(() => setP(empty()), [])

  const importJSON = useCallback((json: string) => {
    try {
      const x = JSON.parse(json) as Progress
      if (x.v !== 1 || typeof x.seen !== 'object') return false
      const known = new Set(concepts.map((c) => c.id))
      x.bookmarks = (x.bookmarks ?? []).filter((b) => known.has(b))
      setP({ ...empty(), ...x })
      return true
    } catch {
      return false
    }
  }, [])

  const value = useMemo(() => ({ p, persisted, markSeen, toggleBookmark, answer, setLab, reset, importJSON }), [p, persisted, markSeen, toggleBookmark, answer, setLab, reset, importJSON])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}

// Learner model + persistence. Everything lives in one JSON object in localStorage
// (wrapped in try/catch: storage can be missing or throw in sandboxed frames).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { newCard, quality, review, type Confidence, type SrsCard } from '../lib/srs'
import { dailySnapshot, quarantine, readKey, safeStorage, takeSnapshot, writeKey } from './persist'

const APP_VERSION = __APP_VERSION__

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

export const PROGRESS_KEY = 'quantscroll.progress.v1'
/** Schema version this build writes. Bump it and add a step to `migrateProgress` when the shape changes. */
export const PROGRESS_VERSION = 1
const empty = (): Progress => ({ v: 1, seen: {}, bookmarks: [], attempts: [], srs: {}, lab: {} })

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const fin = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)

/**
 * Coerce anything that looks roughly like progress into a valid Progress object.
 * Invalid entries are dropped one by one (never the whole object), and unknown concept
 * ids are KEPT so renaming or removing a card in a later version never deletes history.
 */
export function sanitizeProgress(x: unknown): { progress: Progress; dropped: number } {
  const out = empty()
  let dropped = 0
  if (!isObj(x)) return { progress: out, dropped: 1 }
  // a container of the wrong type (e.g. attempts: {}) counts as damage, so the user is told
  for (const [k, arr] of [['seen', false], ['bookmarks', true], ['attempts', true], ['srs', false], ['lab', false]] as const) {
    if (k in x && x[k] != null && (arr ? !Array.isArray(x[k]) : !isObj(x[k]))) dropped++
  }
  if (isObj(x.seen)) for (const [id, v] of Object.entries(x.seen)) {
    if (!isObj(v)) { dropped++; continue }
    const first = fin(v.first, NaN)
    if (!Number.isFinite(first)) { dropped++; continue }
    out.seen[id] = { first, last: fin(v.last, first), views: Math.max(1, Math.round(fin(v.views, 1))), levels: Math.round(fin(v.levels, 0)) & 15 }
  }
  if (Array.isArray(x.bookmarks)) out.bookmarks = [...new Set(x.bookmarks.filter((b): b is string => typeof b === 'string'))]
  if (Array.isArray(x.attempts)) for (const a of x.attempts) {
    if (isObj(a) && typeof a.q === 'string' && typeof a.c === 'string' && typeof a.ok === 'boolean' && (a.conf === 1 || a.conf === 2 || a.conf === 3) && Number.isFinite(a.at)) out.attempts.push({ q: a.q, c: a.c, ok: a.ok, conf: a.conf, at: a.at as number })
    else dropped++
  }
  if (isObj(x.srs)) for (const [id, v] of Object.entries(x.srs)) {
    if (!isObj(v) || !Number.isFinite(v.due)) { dropped++; continue }
    out.srs[id] = { ease: Math.max(1.3, fin(v.ease, 2.5)), interval: Math.max(0, fin(v.interval, 0)), reps: Math.max(0, Math.round(fin(v.reps, 0))), lapses: Math.max(0, Math.round(fin(v.lapses, 0))), due: v.due as number, last: fin(v.last, v.due as number) }
  }
  if (isObj(x.lab)) for (const [id, v] of Object.entries(x.lab)) {
    if (!isObj(v)) { dropped++; continue }
    const notes: Record<number, string> = {}
    if (isObj(v.notes)) for (const [k, t] of Object.entries(v.notes)) if (typeof t === 'string') notes[Number(k)] = t
    out.lab[id] = { prediction: typeof v.prediction === 'string' ? v.prediction : '', notes, done: Array.isArray(v.done) ? v.done.filter((d): d is number => Number.isFinite(d)) : [], revealed: v.revealed === true }
  }
  return { progress: out, dropped }
}

export type LoadStatus = 'ok' | 'new' | 'recovered' | 'newer-version' | 'unavailable'

/**
 * Read progress. `readOnly` is true when the stored data comes from a newer app version
 * (e.g. an old cached copy opened after an update): we show it but never write over it.
 */
export function loadProgressFrom(store: Storage | null): { progress: Progress; status: LoadStatus; readOnly: boolean; dropped: number } {
  const r = readKey(PROGRESS_KEY, store)
  if (r.status === 'missing') return { progress: empty(), status: 'new', readOnly: false, dropped: 0 }
  if (r.status === 'unavailable') return { progress: empty(), status: 'unavailable', readOnly: false, dropped: 0 }
  if (r.status === 'corrupt') {
    quarantine(PROGRESS_KEY, r.raw, 'unreadable JSON: ' + r.error, store)
    return { progress: empty(), status: 'recovered', readOnly: false, dropped: 1 }
  }
  const v = isObj(r.value) ? r.value.v : undefined
  if (typeof v === 'number' && v > PROGRESS_VERSION) {
    const { progress, dropped } = sanitizeProgress(r.value)
    return { progress, status: 'newer-version', readOnly: true, dropped }
  }
  // v1 is the only version so far; future migrations go here (v1 → v2 → …).
  const { progress, dropped } = sanitizeProgress(r.value)
  if (dropped) quarantine(PROGRESS_KEY, r.raw, `${dropped} invalid entr${dropped === 1 ? 'y' : 'ies'} dropped while loading`, store)
  return { progress, status: dropped ? 'recovered' : 'ok', readOnly: false, dropped }
}

export function loadProgress(): Progress {
  return loadProgressFrom(safeStorage()).progress
}

function save(p: Progress): boolean {
  return writeKey(PROGRESS_KEY, p)
}

/** Parse pasted text: a progress export, or a full raw backup from the recovery screen. */
export function parseImport(json: string): { ok: true; progress: Progress; dropped: number; feedbackRaw?: string; glossaryRaw?: string } | { ok: false; error: string } {
  let x: unknown
  try {
    x = JSON.parse(json)
  } catch {
    return { ok: false, error: 'That is not valid JSON. Paste the whole exported text.' }
  }
  let feedbackRaw: string | undefined
  let glossaryRaw: string | undefined
  if (isObj(x) && x.quantscrollRawBackup === 1 && isObj(x.keys)) {
    const keys = x.keys as Record<string, unknown>
    feedbackRaw = typeof keys['quantscroll.feedback.v2'] === 'string' ? (keys['quantscroll.feedback.v2'] as string) : undefined
    glossaryRaw = typeof keys['quantscroll.glossary.v1'] === 'string' ? (keys['quantscroll.glossary.v1'] as string) : undefined
    const raw = keys[PROGRESS_KEY]
    if (typeof raw !== 'string') return { ok: false, error: 'This backup has no progress in it.' }
    try {
      x = JSON.parse(raw)
    } catch {
      return { ok: false, error: 'The progress inside this backup is damaged.' }
    }
  }
  if (!isObj(x) || !('seen' in x || 'attempts' in x || 'srs' in x)) return { ok: false, error: 'That does not look like QuantScroll progress data.' }
  if (typeof x.v === 'number' && x.v > PROGRESS_VERSION) return { ok: false, error: 'This export comes from a newer version of QuantScroll. Update the app first.' }
  const { progress, dropped } = sanitizeProgress(x)
  return { ok: true, progress, dropped, feedbackRaw, glossaryRaw }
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
  /** where the stored data came from on load; drives the recovery banner */
  loadStatus: LoadStatus
  readOnly: boolean
  reset: () => void
  importJSON: (json: string) => { ok: boolean; message: string }
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [init] = useState(() => {
    const store = safeStorage()
    const r = loadProgressFrom(store)
    if (!r.readOnly) dailySnapshot(APP_VERSION, Date.now(), store)
    return r
  })
  const [p, setP] = useState<Progress>(init.progress)
  const [persisted, setPersisted] = useState(init.status !== 'unavailable')
  const first = useRef(true)
  const latest = useRef(p)
  latest.current = p

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (init.readOnly) return
    const t = setTimeout(() => setPersisted(save(p)), 150)
    return () => clearTimeout(t)
  }, [p, init.readOnly])

  // iPadOS can kill a backgrounded app without warning: flush the debounced save immediately
  useEffect(() => {
    if (init.readOnly) return
    const flush = () => {
      if (document.visibilityState === 'hidden') save(latest.current)
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', flush)
    }
  }, [init.readOnly])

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

  const reset = useCallback(() => {
    save(latest.current)
    takeSnapshot('before reset', APP_VERSION)
    setP(empty())
  }, [])

  const importJSON = useCallback((json: string) => {
    const r = parseImport(json)
    if (!r.ok) return { ok: false, message: r.error }
    save(latest.current)
    takeSnapshot('before import', APP_VERSION)
    for (const [k, raw] of [['quantscroll.feedback.v2', r.feedbackRaw], ['quantscroll.glossary.v1', r.glossaryRaw]] as const) {
      if (!raw) continue
      try {
        localStorage.setItem(k, raw)
      } catch {
        /* ignore */
      }
    }
    setP(r.progress)
    const extra = r.dropped ? ` ${r.dropped} damaged entr${r.dropped === 1 ? 'y was' : 'ies were'} skipped.` : ''
    return { ok: true, message: `Imported. Your previous progress was saved as a backup.${extra}${r.feedbackRaw || r.glossaryRaw ? ' Comments and saved terms restored too; reload to see them.' : ''}` }
  }, [])

  const value = useMemo(() => ({ p, persisted, loadStatus: init.status, readOnly: init.readOnly, markSeen, toggleBookmark, answer, setLab, reset, importJSON }), [p, persisted, init, markSeen, toggleBookmark, answer, setLab, reset, importJSON])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}

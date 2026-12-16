// Offline feedback. Comments are stored on this device only and exported as JSON
// (schema "quantscroll.feedback/2", documented in FEEDBACK_FORMAT.md) for Claude Code
// to process. Storage follows the same safety rules as progress (see persist.ts).
import { useSyncExternalStore } from 'react'
import { quarantine, readKey, safeStorage, writeKey } from './persist'

export const FEEDBACK_KEY = 'quantscroll.feedback.v2'
const LEGACY_KEY = 'quantscroll.feedback.v1'
export const FEEDBACK_SCHEMA = 'quantscroll.feedback/2'

export const CATEGORIES = [
  { id: 'error', label: 'Something is wrong', hint: 'A mathematical, factual or code error' },
  { id: 'confusing', label: 'Confusing', hint: 'Unclear explanation or notation' },
  { id: 'too-hard', label: 'Too hard', hint: 'Assumes knowledge I do not have yet' },
  { id: 'too-easy', label: 'Too easy', hint: 'I wanted more depth' },
  { id: 'bug', label: 'App bug', hint: 'Something broke or looks wrong on screen' },
  { id: 'idea', label: 'Idea', hint: 'A suggestion or request' },
  { id: 'praise', label: 'Loved it', hint: 'Keep more like this' },
  { id: 'other', label: 'Other', hint: '' },
] as const
export type Category = (typeof CATEGORIES)[number]['id']
const CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id))

export const LEVEL_NAMES = ['intuition', 'mathematics', 'experiment', 'researcher'] as const

/** What the comment is about. Everything needed to find the exact place in the source. */
export type Target =
  | { type: 'general' }
  | { type: 'card'; conceptId: string }
  | { type: 'level'; conceptId: string; level: 1 | 2 | 3 | 4 }
  | { type: 'simulation'; simId: string; conceptId?: string; seed?: number; params?: Record<string, number | string | boolean> }
  | { type: 'question'; questionId: string; conceptId: string }
  | { type: 'lab'; experimentId: string }

export type Status = 'new' | 'exported' | 'reviewed'

export interface Note {
  id: string
  createdAt: number
  updatedAt: number
  appVersion: string
  contentVersion: string
  category: Category
  rating?: 'up' | 'down'
  text: string
  target: Target
  /** title shown in the UI at the time, so the export is readable without the source */
  label: string
  status: Status
  exportedAt?: number
  reviewedAt?: number
}

const APP_VERSION = __APP_VERSION__
const CONTENT_VERSION = __CONTENT_VERSION__

// ---------------------------------------------------------------- validation / migration

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

function cleanTarget(t: unknown): Target | null {
  if (!isObj(t)) return null
  const s = (k: string) => (typeof t[k] === 'string' ? (t[k] as string) : undefined)
  switch (t.type) {
    case 'general': return { type: 'general' }
    case 'card': return s('conceptId') ? { type: 'card', conceptId: s('conceptId')! } : null
    case 'level': {
      const lv = t.level
      return s('conceptId') && (lv === 1 || lv === 2 || lv === 3 || lv === 4) ? { type: 'level', conceptId: s('conceptId')!, level: lv } : null
    }
    case 'simulation': {
      if (!s('simId')) return null
      const params: Record<string, number | string | boolean> = {}
      if (isObj(t.params)) for (const [k, v] of Object.entries(t.params)) if (['number', 'string', 'boolean'].includes(typeof v)) params[k] = v as number | string | boolean
      return { type: 'simulation', simId: s('simId')!, conceptId: s('conceptId'), seed: Number.isFinite(t.seed) ? (t.seed as number) : undefined, params }
    }
    case 'question': return s('questionId') && s('conceptId') ? { type: 'question', questionId: s('questionId')!, conceptId: s('conceptId')! } : null
    case 'lab': return s('experimentId') ? { type: 'lab', experimentId: s('experimentId')! } : null
    default: return null
  }
}

export function cleanNote(x: unknown): Note | null {
  if (!isObj(x) || typeof x.id !== 'string' || !Number.isFinite(x.createdAt)) return null
  const target = cleanTarget(x.target)
  if (!target) return null
  const status = x.status === 'exported' || x.status === 'reviewed' ? x.status : 'new'
  return {
    id: x.id,
    createdAt: x.createdAt as number,
    updatedAt: Number.isFinite(x.updatedAt) ? (x.updatedAt as number) : (x.createdAt as number),
    appVersion: typeof x.appVersion === 'string' ? x.appVersion : 'unknown',
    contentVersion: typeof x.contentVersion === 'string' ? x.contentVersion : 'unknown',
    category: typeof x.category === 'string' && CATEGORY_IDS.has(x.category) ? (x.category as Category) : 'other',
    rating: x.rating === 'up' || x.rating === 'down' ? x.rating : undefined,
    text: typeof x.text === 'string' ? x.text : '',
    target,
    label: typeof x.label === 'string' ? x.label : '',
    status,
    exportedAt: Number.isFinite(x.exportedAt) ? (x.exportedAt as number) : undefined,
    reviewedAt: Number.isFinite(x.reviewedAt) ? (x.reviewedAt as number) : undefined,
  }
}

/** v1 notes (the first iPad build): {id, at, text, rating?, card?: {id, hook}} */
export function migrateV1(x: unknown): Note | null {
  if (!isObj(x) || typeof x.text !== 'string' || !Number.isFinite(x.at)) return null
  const card = isObj(x.card) && typeof x.card.id === 'string' ? x.card : null
  return {
    id: typeof x.id === 'string' ? x.id : 'v1-' + x.at,
    createdAt: x.at as number,
    updatedAt: x.at as number,
    appVersion: '0.1.0',
    contentVersion: 'unknown',
    category: x.rating === 'up' ? 'praise' : 'other',
    rating: x.rating === 'up' || x.rating === 'down' ? x.rating : undefined,
    text: x.text,
    target: card ? { type: 'card', conceptId: card.id as string } : { type: 'general' },
    label: card && typeof card.hook === 'string' ? card.hook : 'General',
    status: 'new',
  }
}

/** Load v2 notes, merging in any v1 notes not yet migrated. Never deletes the v1 key. */
export function loadNotesFrom(store: Storage | null): { notes: Note[]; readOnly: boolean } {
  const r = readKey(FEEDBACK_KEY, store)
  let notes: Note[] = []
  let readOnly = false
  if (r.status === 'corrupt') quarantine(FEEDBACK_KEY, r.raw, 'unreadable JSON: ' + r.error, store)
  if (r.status === 'ok') {
    const v = r.value
    if (isObj(v) && typeof v.schema === 'string' && v.schema !== FEEDBACK_SCHEMA) readOnly = true // newer format
    const list = isObj(v) && Array.isArray(v.notes) ? v.notes : []
    for (const n of list) {
      const c = cleanNote(n)
      if (c) notes.push(c)
    }
    if (notes.length < list.length) quarantine(FEEDBACK_KEY, r.raw, `${list.length - notes.length} invalid comments dropped`, store)
  }
  const legacy = readKey(LEGACY_KEY, store)
  if (legacy.status === 'ok' && Array.isArray(legacy.value)) {
    const have = new Set(notes.map((n) => n.id))
    for (const n of legacy.value) {
      const m = migrateV1(n)
      if (m && !have.has(m.id)) notes.push(m)
    }
  }
  notes = notes.sort((a, b) => a.createdAt - b.createdAt)
  return { notes, readOnly }
}

// ---------------------------------------------------------------- store

let loaded = loadNotesFrom(safeStorage())
let notes: Note[] = loaded.notes
let saveOk = true
const subs = new Set<() => void>()

function commit(next: Note[]) {
  notes = next
  if (!loaded.readOnly) saveOk = writeKey(FEEDBACK_KEY, { schema: FEEDBACK_SCHEMA, notes: next })
  subs.forEach((f) => f())
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export function addNote(n: { text: string; category: Category; rating?: 'up' | 'down'; target: Target; label: string }): Note | null {
  const text = n.text.trim()
  if (!text && !n.rating) return null
  const now = Date.now()
  const note: Note = { id: uid(), createdAt: now, updatedAt: now, appVersion: APP_VERSION, contentVersion: CONTENT_VERSION, status: 'new', ...n, text }
  commit([...notes, note])
  return note
}

export function updateNote(id: string, patch: Partial<Pick<Note, 'text' | 'category' | 'rating'>>) {
  commit(notes.map((n) => (n.id === id ? { ...n, ...patch, text: (patch.text ?? n.text).trim(), updatedAt: Date.now(), status: n.status === 'reviewed' ? 'reviewed' : n.status } : n)))
}
export const removeNote = (id: string) => commit(notes.filter((n) => n.id !== id))
export function setStatus(ids: string[], status: Status) {
  const now = Date.now()
  const set = new Set(ids)
  commit(notes.map((n) => (set.has(n.id) ? { ...n, status, ...(status === 'exported' ? { exportedAt: now } : {}), ...(status === 'reviewed' ? { reviewedAt: now } : {}) } : n)))
}
export const feedbackSaveOk = () => saveOk
export const feedbackReadOnly = () => loaded.readOnly

export function useNotes(): Note[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => notes,
  )
}

/** For tests: reload from a given storage. */
export function _reloadFrom(store: Storage | null) {
  loaded = loadNotesFrom(store)
  notes = loaded.notes
}

// ---------------------------------------------------------------- export

export interface FeedbackExport {
  schema: typeof FEEDBACK_SCHEMA
  exportedAt: string
  appVersion: string
  contentVersion: string
  count: number
  notes: (Note & { createdAtISO: string })[]
}

export function exportJSON(list: Note[], now = Date.now()): FeedbackExport {
  return {
    schema: FEEDBACK_SCHEMA,
    exportedAt: new Date(now).toISOString(),
    appVersion: APP_VERSION,
    contentVersion: CONTENT_VERSION,
    count: list.length,
    notes: list.map((n) => ({ ...n, createdAtISO: new Date(n.createdAt).toISOString() })),
  }
}

export function describeTarget(t: Target): string {
  switch (t.type) {
    case 'general': return 'General'
    case 'card': return `Card ${t.conceptId}`
    case 'level': return `${t.conceptId} · ${LEVEL_NAMES[t.level - 1]}`
    case 'simulation': return `Simulation ${t.simId}${t.conceptId ? ` (${t.conceptId})` : ''}`
    case 'question': return `Question ${t.questionId} (${t.conceptId})`
    case 'lab': return `Lab ${t.experimentId}`
  }
}

// Safe localStorage helpers shared by progress and feedback.
//
// Rules this module enforces (see AUDIT.md, "Data persistence"):
//  1. Never silently overwrite data we could not read. Unparseable values are copied to
//     a recovery slot before the app starts fresh.
//  2. Data written by a NEWER app version is never overwritten by an older one (the
//     caller is told to go read-only).
//  3. Before destructive actions (import, reset, restore) a snapshot is taken, and a
//     rolling daily snapshot is kept, so one mistake can always be undone.
//  4. Every access is wrapped in try/catch: storage can be missing, full or throw.

export const PREFIX = 'quantscroll.'
const RECOVERY_KEY = PREFIX + 'recovery.v1'
const SNAP_KEY = PREFIX + 'snapshots.v1'
const MAX_RECOVERY = 3
const MAX_SNAPSHOTS = 5

export type ReadResult = { status: 'missing' } | { status: 'ok'; value: unknown; raw: string } | { status: 'corrupt'; raw: string; error: string } | { status: 'unavailable'; error: string }

export function readKey(key: string, store: Storage | null = safeStorage()): ReadResult {
  if (!store) return { status: 'unavailable', error: 'localStorage is not available' }
  let raw: string | null
  try {
    raw = store.getItem(key)
  } catch (e) {
    return { status: 'unavailable', error: String(e) }
  }
  if (raw === null) return { status: 'missing' }
  try {
    return { status: 'ok', value: JSON.parse(raw), raw }
  } catch (e) {
    return { status: 'corrupt', raw, error: String(e) }
  }
}

export function writeKey(key: string, value: unknown, store: Storage | null = safeStorage()): boolean {
  if (!store) return false
  try {
    store.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

// ---------------------------------------------------------------- recovery slot

export interface RecoveryItem {
  key: string
  at: number
  reason: string
  raw: string
}

/** Keep a verbatim copy of data we are about to stop using (corrupt, or from an unknown version). */
export function quarantine(key: string, raw: string, reason: string, store: Storage | null = safeStorage()): boolean {
  const cur = listRecovery(store)
  if (cur.some((r) => r.key === key && r.raw === raw)) return true
  const next = [...cur, { key, at: Date.now(), reason, raw }].slice(-MAX_RECOVERY)
  return writeKey(RECOVERY_KEY, next, store)
}

export function listRecovery(store: Storage | null = safeStorage()): RecoveryItem[] {
  const r = readKey(RECOVERY_KEY, store)
  return r.status === 'ok' && Array.isArray(r.value) ? (r.value as RecoveryItem[]).filter((x) => x && typeof x.raw === 'string') : []
}

// ---------------------------------------------------------------- snapshots

export interface Snapshot {
  at: number
  reason: string
  appVersion: string
  /** raw stored strings by key, exactly as they were */
  data: Record<string, string>
}

/** Keys that make up the user's state (progress, feedback, saved glossary terms). */
export const STATE_KEYS = [PREFIX + 'progress.v1', PREFIX + 'feedback.v2', PREFIX + 'feedback.v1', PREFIX + 'glossary.v1']

export function listSnapshots(store: Storage | null = safeStorage()): Snapshot[] {
  const r = readKey(SNAP_KEY, store)
  return r.status === 'ok' && Array.isArray(r.value) ? (r.value as Snapshot[]).filter((s) => s && typeof s.at === 'number' && s.data && typeof s.data === 'object') : []
}

export function takeSnapshot(reason: string, appVersion: string, store: Storage | null = safeStorage()): boolean {
  if (!store) return false
  const data: Record<string, string> = {}
  for (const k of STATE_KEYS) {
    try {
      const v = store.getItem(k)
      if (v !== null) data[k] = v
    } catch {
      /* ignore */
    }
  }
  if (!Object.keys(data).length) return true
  const cur = listSnapshots(store)
  const last = cur[cur.length - 1]
  if (last && JSON.stringify(last.data) === JSON.stringify(data)) return true
  let next = [...cur, { at: Date.now(), reason, appVersion, data }].slice(-MAX_SNAPSHOTS)
  // if storage is full, drop the oldest snapshots until it fits (never touch live data)
  while (next.length) {
    if (writeKey(SNAP_KEY, next, store)) return true
    next = next.slice(1)
  }
  return false
}

/** Daily safety net: snapshot if the newest one is older than 20 hours. */
export function dailySnapshot(appVersion: string, now = Date.now(), store: Storage | null = safeStorage()) {
  const last = listSnapshots(store).at(-1)
  if (!last || now - last.at > 20 * 3600_000) takeSnapshot('daily', appVersion, store)
}

/** Put a snapshot's raw strings back. Takes a snapshot of the current state first. */
export function restoreSnapshot(s: Snapshot, appVersion: string, store: Storage | null = safeStorage()): boolean {
  if (!store) return false
  takeSnapshot('before restore', appVersion, store)
  try {
    for (const k of STATE_KEYS) {
      if (k in s.data) store.setItem(k, s.data[k])
    }
    return true
  } catch {
    return false
  }
}

/** Everything QuantScroll keeps in this browser, as one JSON string (for manual backup). */
export function rawStorageDump(store: Storage | null = safeStorage()): string {
  const out: Record<string, string> = {}
  try {
    if (store) for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k && k.startsWith(PREFIX)) out[k] = store.getItem(k) ?? ''
    }
  } catch {
    /* ignore */
  }
  return JSON.stringify({ quantscrollRawBackup: 1, at: new Date().toISOString(), keys: out })
}

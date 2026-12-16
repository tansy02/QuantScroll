// Data-persistence safety: corrupted data, newer versions, partial damage, imports,
// snapshots and full storage. See AUDIT.md "Data persistence".
import { describe, expect, it } from 'vitest'
import { MemStore } from './memstore'
import { loadProgressFrom, parseImport, PROGRESS_KEY, sanitizeProgress } from '../src/state/store'
import { dailySnapshot, listRecovery, listSnapshots, rawStorageDump, restoreSnapshot, takeSnapshot, writeKey } from '../src/state/persist'

const good = { v: 1, seen: { 'win-rate': { first: 1, last: 2, views: 1, levels: 3 } }, bookmarks: ['ou'], attempts: [{ q: 'wr1', c: 'win-rate', ok: true, conf: 2, at: 5 }], srs: { 'win-rate': { ease: 2.5, interval: 1, reps: 1, lapses: 0, due: 10, last: 5 } }, lab: {} }

describe('loading progress', () => {
  it('missing key → fresh, writable', () => {
    const r = loadProgressFrom(new MemStore())
    expect(r.status).toBe('new')
    expect(r.readOnly).toBe(false)
  })
  it('valid v1 data round-trips unchanged', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, JSON.stringify(good))
    const r = loadProgressFrom(s)
    expect(r.status).toBe('ok')
    expect(r.progress).toEqual(good)
  })
  it('corrupted JSON is quarantined verbatim before starting fresh (the old code silently overwrote it)', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, '{"v":1,"seen":{')
    const r = loadProgressFrom(s)
    expect(r.status).toBe('recovered')
    expect(r.progress.attempts).toEqual([])
    const rec = listRecovery(s)
    expect(rec).toHaveLength(1)
    expect(rec[0].raw).toBe('{"v":1,"seen":{')
  })
  it('data from a newer app version is shown read-only, never overwritten (the old code reset it to empty)', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, JSON.stringify({ ...good, v: 2, newField: 1 }))
    const r = loadProgressFrom(s)
    expect(r.status).toBe('newer-version')
    expect(r.readOnly).toBe(true)
    expect(r.progress.attempts).toHaveLength(1)
  })
  it('one damaged entry is dropped, the rest kept (the old code crashed on non-array attempts)', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, JSON.stringify({ ...good, attempts: [...good.attempts, { q: 1 }, null], seen: { ...good.seen, bad: 'x' } }))
    const r = loadProgressFrom(s)
    expect(r.status).toBe('recovered')
    expect(r.progress.attempts).toHaveLength(1)
    expect(Object.keys(r.progress.seen)).toEqual(['win-rate'])
    expect(listRecovery(s)).toHaveLength(1)
  })
  it('a wrongly typed container is reported as damage, not silently emptied', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, JSON.stringify({ ...good, attempts: {} }))
    const r = loadProgressFrom(s)
    expect(r.status).toBe('recovered')
    expect(listRecovery(s)[0].raw).toContain('"attempts":{}')
  })
  it('wrong types everywhere do not throw', () => {
    for (const junk of [null, 42, 'str', [], { seen: [], attempts: {}, srs: 'x', lab: 3, bookmarks: 'ou' }]) {
      expect(() => sanitizeProgress(junk)).not.toThrow()
    }
  })
  it('unknown concept ids are kept so renamed/removed cards never delete history', () => {
    const { progress } = sanitizeProgress({ ...good, seen: { 'future-card': { first: 1 } }, bookmarks: ['future-card'] })
    expect(progress.seen['future-card']).toBeDefined()
    expect(progress.bookmarks).toEqual(['future-card'])
  })
  it('clamps out-of-range numbers', () => {
    const { progress } = sanitizeProgress({ srs: { a: { ease: 0.1, interval: -3, reps: -1, due: 9 } }, seen: { a: { first: 1, levels: 255 } } })
    expect(progress.srs.a.ease).toBe(1.3)
    expect(progress.srs.a.interval).toBe(0)
    expect(progress.seen.a.levels).toBe(15)
  })
})

describe('import', () => {
  it('accepts a progress export', () => {
    const r = parseImport(JSON.stringify(good))
    expect(r.ok && r.progress.attempts.length).toBe(1)
  })
  it('accepts a full raw backup and carries feedback along', () => {
    const backup = JSON.stringify({ quantscrollRawBackup: 1, keys: { [PROGRESS_KEY]: JSON.stringify(good), 'quantscroll.feedback.v2': '{"schema":"quantscroll.feedback/2","notes":[]}' } })
    const r = parseImport(backup)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.feedbackRaw).toContain('feedback/2')
  })
  it('rejects junk, non-progress JSON and newer versions with a reason', () => {
    for (const t of ['not json', '{"hello":1}', JSON.stringify({ ...good, v: 9 })]) {
      const r = parseImport(t)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5)
    }
  })
})

describe('snapshots and recovery', () => {
  it('takes, dedupes, caps at 5 and restores (snapshotting the current state first)', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, JSON.stringify(good))
    takeSnapshot('a', 't', s)
    takeSnapshot('dup', 't', s) // identical data → not stored again
    expect(listSnapshots(s)).toHaveLength(1)
    for (let i = 0; i < 7; i++) {
      s.setItem(PROGRESS_KEY, JSON.stringify({ ...good, bookmarks: [String(i)] }))
      takeSnapshot('n' + i, 't', s)
    }
    const snaps = listSnapshots(s)
    expect(snaps).toHaveLength(5)
    const first = snaps[0]
    s.setItem(PROGRESS_KEY, JSON.stringify({ ...good, bookmarks: ['unsaved change'] }))
    expect(restoreSnapshot(first, 't', s)).toBe(true)
    expect(s.getItem(PROGRESS_KEY)).toBe(first.data[PROGRESS_KEY])
    expect(listSnapshots(s).at(-1)!.reason).toBe('before restore')
  })
  it('daily snapshot only when the last one is old', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, JSON.stringify(good))
    dailySnapshot('t', Date.now(), s)
    s.setItem(PROGRESS_KEY, JSON.stringify({ ...good, bookmarks: [] }))
    dailySnapshot('t', Date.now() + 3600_000, s)
    expect(listSnapshots(s)).toHaveLength(1)
    dailySnapshot('t', Date.now() + 25 * 3600_000, s)
    expect(listSnapshots(s)).toHaveLength(2)
  })
  it('a full device makes writes fail loudly (false), snapshots shrink instead of failing, live data untouched', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, JSON.stringify(good))
    const live = s.getItem(PROGRESS_KEY)
    s.quota = (live as string).length + 10
    expect(writeKey('quantscroll.x', 'y'.repeat(100), s)).toBe(false)
    expect(takeSnapshot('full', 't', s)).toBe(false)
    expect(s.getItem(PROGRESS_KEY)).toBe(live)
  })
  it('raw dump contains every quantscroll key', () => {
    const s = new MemStore()
    s.setItem(PROGRESS_KEY, '1')
    s.setItem('other.app', '2')
    const d = JSON.parse(rawStorageDump(s))
    expect(Object.keys(d.keys)).toEqual([PROGRESS_KEY])
  })
})

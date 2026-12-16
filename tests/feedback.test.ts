import { describe, expect, it } from 'vitest'
import { MemStore } from './memstore'
import { cleanNote, exportJSON, FEEDBACK_KEY, FEEDBACK_SCHEMA, loadNotesFrom, migrateV1, type Note } from '../src/state/feedback'
import { listRecovery } from '../src/state/persist'

const note: Note = { id: 'a', createdAt: 1, updatedAt: 1, appVersion: '0.2.0', contentVersion: 'abc', category: 'error', text: 'sign error in eq 3', target: { type: 'level', conceptId: 'ou', level: 2 }, label: 'OU · Mathematics', status: 'new' }

describe('feedback storage', () => {
  it('validates notes and rejects malformed targets', () => {
    expect(cleanNote(note)).toEqual({ ...note, rating: undefined, exportedAt: undefined, reviewedAt: undefined })
    expect(cleanNote({ ...note, target: { type: 'level', conceptId: 'ou', level: 7 } })).toBeNull()
    expect(cleanNote({ ...note, target: { type: 'nope' } })).toBeNull()
    expect(cleanNote({ ...note, category: 'weird' })!.category).toBe('other')
  })
  it('migrates v1 comments from the first iPad build without losing any', () => {
    const s = new MemStore()
    s.setItem('quantscroll.feedback.v1', JSON.stringify([{ id: 'x', at: 5, text: 'loved it', rating: 'up', card: { id: 'win-rate', hook: 'How can…' } }, { id: 'y', at: 6, text: 'general' }]))
    const { notes } = loadNotesFrom(s)
    expect(notes).toHaveLength(2)
    expect(notes[0].target).toEqual({ type: 'card', conceptId: 'win-rate' })
    expect(notes[1].target).toEqual({ type: 'general' })
    expect(migrateV1({ text: 1 })).toBeNull()
  })
  it('merges v1 and v2 without duplicates', () => {
    const s = new MemStore()
    s.setItem('quantscroll.feedback.v1', JSON.stringify([{ id: 'a', at: 1, text: 'old' }, { id: 'z', at: 9, text: 'only in v1' }]))
    s.setItem(FEEDBACK_KEY, JSON.stringify({ schema: FEEDBACK_SCHEMA, notes: [note] }))
    const { notes } = loadNotesFrom(s)
    expect(notes.map((n) => n.id)).toEqual(['a', 'z'])
    expect(notes[0].text).toBe('sign error in eq 3')
  })
  it('corrupted v2 storage is quarantined; v1 comments still load', () => {
    const s = new MemStore()
    s.setItem(FEEDBACK_KEY, '{oops')
    s.setItem('quantscroll.feedback.v1', JSON.stringify([{ id: 'q', at: 1, text: 'kept' }]))
    const { notes } = loadNotesFrom(s)
    expect(notes.map((n) => n.text)).toEqual(['kept'])
    expect(listRecovery(s)[0].raw).toBe('{oops')
  })
  it('a newer feedback schema is read-only', () => {
    const s = new MemStore()
    s.setItem(FEEDBACK_KEY, JSON.stringify({ schema: 'quantscroll.feedback/3', notes: [note] }))
    expect(loadNotesFrom(s).readOnly).toBe(true)
  })
})

describe('feedback export', () => {
  it('is self-describing JSON that round-trips through cleanNote', () => {
    const e = exportJSON([note], Date.UTC(2026, 11, 16))
    expect(e.schema).toBe(FEEDBACK_SCHEMA)
    expect(e.count).toBe(1)
    expect(e.exportedAt).toBe('2026-12-16T00:00:00.000Z')
    const back = JSON.parse(JSON.stringify(e))
    expect(cleanNote(back.notes[0])!.target).toEqual(note.target)
    expect(back.notes[0].createdAtISO).toBe('1970-01-01T00:00:00.001Z')
    for (const k of ['id', 'createdAt', 'appVersion', 'contentVersion', 'category', 'target', 'status']) expect(back.notes[0]).toHaveProperty(k)
  })
})

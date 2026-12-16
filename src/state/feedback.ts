import { useSyncExternalStore } from 'react'

/** One comment left while scrolling. Kept on this device only (localStorage). */
export type Note = {
  id: string
  at: number
  text: string
  rating?: 'up' | 'down'
  /** The card the comment is about; absent for general check-in comments. */
  card?: { id: string; hook: string }
}

const KEY = 'quantscroll.feedback.v1'
let notes: Note[] = load()
const subs = new Set<() => void>()

function load(): Note[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(v) ? v.filter((n) => n && typeof n.text === 'string' && typeof n.at === 'number') : []
  } catch {
    return []
  }
}

function save(next: Note[]) {
  notes = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage full or unavailable: keep in memory for this session */
  }
  subs.forEach((f) => f())
}

export function addNote(n: Omit<Note, 'id' | 'at'>) {
  const text = n.text.trim()
  if (!text && !n.rating) return
  save([...notes, { ...n, text, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now() }])
}
export const removeNote = (id: string) => save(notes.filter((n) => n.id !== id))
export const clearNotes = () => save([])

export function useNotes(): Note[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => notes,
  )
}

function stamp(ms: number) {
  const d = new Date(ms)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Plain text that pastes cleanly into a chat with Claude. */
export function exportText(list: Note[]): string {
  const head = `QuantScroll feedback: ${list.length} comment${list.length === 1 ? '' : 's'} (exported ${stamp(Date.now())})`
  const body = list.map((n, i) => {
    const about = n.card ? `Card "${n.card.hook}" [${n.card.id}]` : 'General'
    const r = n.rating === 'up' ? ', liked' : n.rating === 'down' ? ', disliked' : ''
    return `${i + 1}. ${stamp(n.at)} | ${about}${r}\n${n.text ? n.text.split('\n').map((l) => '   ' + l).join('\n') : '   (no comment)'}`
  })
  return [head, ...body].join('\n\n')
}

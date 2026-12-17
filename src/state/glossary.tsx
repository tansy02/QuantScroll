// Saved glossary terms and the term pop-up. Saved terms live in their own key so the
// progress schema is untouched. Same safety rules as progress (see persist.ts): unreadable
// data is quarantined before starting fresh, and data from a newer version is never overwritten.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { quarantine, readKey, safeStorage, writeKey } from './persist'

export const GLOSSARY_KEY = 'quantscroll.glossary.v1'
export const GLOSSARY_VERSION = 1

export interface GlossaryData {
  v: 1
  saved: string[]
}

export function loadGlossaryFrom(store: Storage | null): { data: GlossaryData; readOnly: boolean } {
  const empty: GlossaryData = { v: 1, saved: [] }
  const r = readKey(GLOSSARY_KEY, store)
  if (r.status === 'missing' || r.status === 'unavailable') return { data: empty, readOnly: false }
  if (r.status === 'corrupt') {
    quarantine(GLOSSARY_KEY, r.raw, 'unreadable JSON: ' + r.error, store)
    return { data: empty, readOnly: false }
  }
  const x = r.value as { v?: unknown; saved?: unknown } | null
  const saved = x && Array.isArray(x.saved) ? [...new Set(x.saved.filter((s): s is string => typeof s === 'string'))] : []
  if (x && typeof x.v === 'number' && x.v > GLOSSARY_VERSION) return { data: { v: 1, saved }, readOnly: true }
  if (!x || typeof x !== 'object' || !Array.isArray(x.saved)) quarantine(GLOSSARY_KEY, r.raw, 'unexpected shape', store)
  // unknown term ids are kept, so renaming an entry later never loses a saved term
  return { data: { v: 1, saved }, readOnly: false }
}

interface GlossaryCtx {
  saved: string[]
  isSaved: (id: string) => boolean
  toggleSaved: (id: string) => void
  /** open the pop-up for a term */
  show: (id: string) => void
  openId: string | null
  close: () => void
}

const Ctx = createContext<GlossaryCtx | null>(null)

export function GlossaryProvider({ children }: { children: ReactNode }) {
  const [init] = useState(() => loadGlossaryFrom(safeStorage()))
  const [saved, setSaved] = useState<string[]>(init.data.saved)
  const [openId, setOpenId] = useState<string | null>(null)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (!init.readOnly) writeKey(GLOSSARY_KEY, { v: 1, saved } satisfies GlossaryData)
  }, [saved, init.readOnly])

  const toggleSaved = useCallback((id: string) => setSaved((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])), [])
  const isSaved = useCallback((id: string) => saved.includes(id), [saved])
  const show = useCallback((id: string) => setOpenId(id), [])
  const close = useCallback(() => setOpenId(null), [])

  const value = useMemo(() => ({ saved, isSaved, toggleSaved, show, openId, close }), [saved, isSaved, toggleSaved, show, openId, close])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useGlossary(): GlossaryCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('GlossaryProvider missing')
  return c
}

/** Optional: lets Md render without a provider (tests, embeds). */
export function useGlossaryOptional(): GlossaryCtx | null {
  return useContext(Ctx)
}

// ---------------------------------------------------------------- where links appear

export interface TermScope {
  /** false inside buttons and quiz options, where a tap must not be stolen or give the answer away */
  links: boolean
  /** concept being read; its own home terms are not linked */
  concept?: string
  /** a glossary entry being shown; it does not link to itself */
  exclude?: string
}

export const TermScopeCtx = createContext<TermScope>({ links: true })

export function NoTerms({ children }: { children: ReactNode }) {
  return <TermScopeCtx.Provider value={{ links: false }}>{children}</TermScopeCtx.Provider>
}

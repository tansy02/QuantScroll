import { useEffect, useState } from 'react'
import { useRoute, go, type Route } from './state/router'
import { dueConcepts, useStore } from './state/store'
import { Feed } from './screens/Feed'
import { ConceptView } from './screens/Concept'
import { Practice } from './screens/Practice'
import { Paths, PathView, KnowledgeMap } from './screens/Explore'
import { LabList, ExperimentRoute } from './screens/Lab'
import { ProgressScreen, Saved } from './screens/Progress'
import { FeedbackScreen } from './screens/Feedback'
import { GlossaryScreen } from './screens/Glossary'
import { TermSheet } from './components/TermSheet'
import { StatusBanner } from './components/StatusBanner'
import { IBookmark, IFeed, IKeyboard, ILab, IMap, IPaths, IPractice, IProgress, IUser, IX, IComment, IBook } from './components/Icons'

type NavId = 'feed' | 'paths' | 'map' | 'practice' | 'lab' | 'glossary' | 'saved' | 'progress' | 'feedback'
const NAV: { id: NavId; label: string; key: string; Icon: typeof IFeed }[] = [
  { id: 'feed', label: 'Discover', key: 'f', Icon: IFeed },
  { id: 'paths', label: 'Learning paths', key: 'p', Icon: IPaths },
  { id: 'map', label: 'Knowledge map', key: 'm', Icon: IMap },
  { id: 'practice', label: 'Challenges', key: 'c', Icon: IPractice },
  { id: 'lab', label: 'Research lab', key: 'l', Icon: ILab },
  { id: 'glossary', label: 'Glossary', key: 'w', Icon: IBook },
  { id: 'saved', label: 'Saved', key: 's', Icon: IBookmark },
  { id: 'progress', label: 'Progress', key: 'd', Icon: IProgress },
  { id: 'feedback', label: 'Feedback', key: 'g', Icon: IComment },
]

function section(r: Route): NavId {
  switch (r.name) {
    case 'path': return 'paths'
    case 'experiment': return 'lab'
    case 'concept': return 'feed'
    default: return r.name as NavId
  }
}

function Wordmark() {
  return (
    <div className="flex items-center gap-2">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
        <rect width="26" height="26" rx="7" fill="var(--color-accent)" />
        <path d="M5 17c2.5-6 4-9 6.5-4s4 3 6.5-6" fill="none" stroke="var(--color-accent-ink)" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[19px] font-extrabold tracking-[-0.01em] text-ink">QuantScroll</span>
    </div>
  )
}

function SubTabs({ items }: { items: { id: NavId; label: string }[] }) {
  const r = useRoute()
  const cur = section(r)
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-[980px] gap-1 px-4 py-2">
        {items.map((it) => (
          <button key={it.id} onClick={() => go({ name: it.id } as Route)} aria-current={cur === it.id ? 'page' : undefined} className={`min-h-10 rounded-full px-4 text-[14px] ${cur === it.id ? 'bg-ink text-bg' : 'text-muted hover:text-ink'}`}>
            {it.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function Help({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ['j / ↓ / Space', 'Next card'],
    ['k / ↑ / Shift+Space', 'Previous card'],
    ['Enter or o', 'Open the current card'],
    ['1 – 4', 'Open at depth level (feed) / switch level (concept)'],
    ['← / →', 'Previous / next depth level'],
    ['b', 'Bookmark the current concept'],
    ['Esc', 'Close the concept view'],
    ['1 – 4, Enter', 'Pick an answer, submit (questions)'],
    ['f p m c l w s d g', 'Discover, Paths, Map, Challenge, Lab, Glossary (words), Saved, Dashboard, Feedback'],
    ['Tap an underlined term', 'Show its glossary definition'],
    ['?', 'Show or hide this help'],
  ]
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose} role="dialog" aria-label="Keyboard shortcuts">
      <div className="w-full max-w-[520px] rounded-2xl border border-line bg-surface p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-[20px] font-bold text-ink">Keyboard shortcuts</h2>
          <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-ink" aria-label="Close">
            <IX />
          </button>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-mono text-[13px] text-accent">{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

export default function App() {
  const route = useRoute()
  const { p } = useStore()
  const [help, setHelp] = useState(false)
  const cur = section(route)
  const overlay = route.name === 'concept'
  const due = dueConcepts(p, Date.now()).filter((id) => p.seen[id]).length

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === '?') {
        setHelp((h) => !h)
        return
      }
      if (e.key === 'Escape' && help) setHelp(false)
      if (overlay || help) return
      const n = NAV.find((x) => x.key === e.key)
      if (n && !(route.name === 'feed' && e.key === 'b')) go({ name: n.id } as Route)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [overlay, help, route.name])

  // move focus into the main region on route change, for keyboard and screen-reader users
  useEffect(() => {
    if (route.name !== 'feed' && route.name !== 'concept') document.getElementById('main')?.scrollTo({ top: 0 })
  }, [route])

  const mobileNav: { id: NavId; label: string; Icon: typeof IFeed; match: NavId[] }[] = [
    { id: 'feed', label: 'Discover', Icon: IFeed, match: ['feed'] },
    { id: 'paths', label: 'Explore', Icon: IPaths, match: ['paths', 'map'] },
    { id: 'practice', label: 'Practice', Icon: IPractice, match: ['practice'] },
    { id: 'lab', label: 'Lab', Icon: ILab, match: ['lab'] },
    { id: 'glossary', label: 'Glossary', Icon: IBook, match: ['glossary'] },
    { id: 'progress', label: 'You', Icon: IUser, match: ['progress', 'saved', 'feedback'] },
  ]

  return (
    <div className="flex h-full">
      <aside className="hidden w-[244px] flex-none flex-col border-r border-line px-3 py-5 lg:flex" aria-label="Main navigation">
        <div className="px-2">
          <Wordmark />
        </div>
        <nav className="mt-6 flex flex-col gap-0.5">
          {NAV.map(({ id, label, key, Icon }) => (
            <button key={id} onClick={() => go({ name: id } as Route)} aria-current={cur === id ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] ${cur === id ? 'bg-raised text-ink' : 'text-muted hover:bg-surface hover:text-ink'}`}>
              <Icon />
              <span className="flex-1 text-left">{label}</span>
              {id === 'practice' && due > 0 && <span className="rounded-full bg-accent px-1.5 text-[12px] font-semibold text-accent-ink">{due}</span>}
              <kbd className="font-mono text-[11px] text-faint">{key}</kbd>
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-2">
          <button onClick={() => setHelp(true)} className="flex items-center gap-2 text-[13px] text-muted hover:text-ink [@media(hover:none)]:hidden">
            <IKeyboard size={18} /> Keyboard shortcuts <kbd className="font-mono text-faint">?</kbd>
          </button>
          <p className="text-[12px] leading-snug text-faint">Every chart is an illustrative simulation from a stated model, not market data. Empirical claims cite their sources.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <StatusBanner />
        <main id="main" className={`relative min-h-0 flex-1 ${route.name === 'feed' || overlay ? 'overflow-hidden' : 'thin-scroll overflow-y-auto'}`}>
          <Feed visible={route.name === 'feed' || overlay} overlayOpen={overlay} />
          {(route.name === 'paths' || route.name === 'map') && <SubTabs items={[{ id: 'paths', label: 'Paths' }, { id: 'map', label: 'Knowledge map' }]} />}
          {(route.name === 'progress' || route.name === 'saved' || route.name === 'feedback') && <SubTabs items={[{ id: 'progress', label: 'Progress' }, { id: 'saved', label: 'Saved' }, { id: 'feedback', label: 'Feedback' }]} />}
          {route.name === 'paths' && <Paths />}
          {route.name === 'path' && <PathView id={route.id} />}
          {route.name === 'map' && <KnowledgeMap />}
          {route.name === 'practice' && <Practice key={route.concept ?? 'all'} concept={route.concept} />}
          {route.name === 'lab' && <LabList />}
          {route.name === 'experiment' && <ExperimentRoute id={route.id} />}
          {route.name === 'saved' && <Saved />}
          {route.name === 'progress' && <ProgressScreen />}
          {route.name === 'feedback' && <FeedbackScreen />}
          {route.name === 'glossary' && <GlossaryScreen term={route.term} />}
          {overlay && <ConceptView id={route.id} level={route.level} />}
        </main>
        <nav className="flex flex-none border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main navigation">
          {mobileNav.map(({ id, label, Icon, match }) => {
            const on = match.includes(cur) && !(overlay && id !== 'feed')
            return (
              <button key={id} onClick={() => go({ name: id } as Route)} aria-current={on ? 'page' : undefined} className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11.5px] ${on ? 'text-ink' : 'text-faint'}`}>
                <Icon size={22} />
                {label}
                {id === 'practice' && due > 0 && <span className="absolute top-1.5 left-1/2 ml-2 rounded-full bg-accent px-1.5 text-[10.5px] font-semibold text-accent-ink">{due}</span>}
              </button>
            )
          })}
        </nav>
      </div>
      {help && <Help onClose={() => setHelp(false)} />}
      <TermSheet />
    </div>
  )
}

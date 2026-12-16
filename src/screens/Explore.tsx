import { useMemo } from 'react'
import { concepts, conceptById, curriculum, paths } from '../content'
import { DOMAINS, type DomainId } from '../content/schema'
import { mastery, recentAccuracy, status, useStore, type Progress } from '../state/store'
import { go } from '../state/router'
import { Legend } from '../components/charts/Chart'
import { Md } from '../components/Rich'
import { Screen } from './Practice'

export function stepDone(p: Progress, id: string) {
  const s = p.seen[id]
  return !!s && (recentAccuracy(p, id) ?? 0) >= 0.6
}

const STATUS = {
  new: { label: 'Not started', cls: 'text-faint' },
  seen: { label: 'Seen, not yet tested', cls: 'text-muted' },
  learning: { label: 'Learning', cls: 'text-s1' },
  weak: { label: 'Needs review', cls: 'text-bad' },
  solid: { label: 'Solid', cls: 'text-good' },
} as const

export function Paths() {
  const { p } = useStore()
  return (
    <Screen title="Learning paths" sub="Ordered sequences through the cards. A step counts as done when you have seen the card and answered its questions mostly correctly, not when you have merely scrolled past it.">
      <div className="grid gap-3 md:grid-cols-2">
        {paths.map((path) => {
          const done = path.steps.filter((s) => stepDone(p, s)).length
          const next = path.steps.find((s) => !stepDone(p, s))
          return (
            <div key={path.id} className="flex flex-col rounded-2xl border border-line bg-surface p-4">
              <button onClick={() => go({ name: 'path', id: path.id })} className="text-left">
                <h2 className="font-display text-[20px] leading-tight font-bold text-ink hover:text-accent">{path.title}</h2>
              </button>
              <p className="mt-1 flex-1 text-[14.5px] text-muted">{path.blurb}</p>
              <div className="mt-3 flex items-center gap-3">
                <div className="h-1.5 flex-1 rounded-full bg-line">
                  <div className="h-1.5 rounded-full bg-accent" style={{ width: (done / path.steps.length) * 100 + '%' }} />
                </div>
                <span className="font-mono text-[12.5px] text-faint">
                  {done}/{path.steps.length}
                </span>
              </div>
              <div className="mt-3 flex gap-2">
                <button onClick={() => go({ name: 'path', id: path.id })} className="min-h-10 rounded-full border border-line px-4 text-[14px] text-ink hover:border-accent">
                  View steps
                </button>
                {next && (
                  <button onClick={() => go({ name: 'concept', id: next, level: 1 })} className="min-h-10 rounded-full bg-accent px-4 text-[14px] font-semibold text-accent-ink">
                    {done ? 'Continue' : 'Start'}: {conceptById[next].title}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </Screen>
  )
}

export function PathView({ id }: { id: string }) {
  const { p } = useStore()
  const path = paths.find((x) => x.id === id)
  if (!path) return <Screen title="Path not found">{null}</Screen>
  return (
    <Screen title={path.title} sub={path.blurb}>
      <button onClick={() => go({ name: 'paths' })} className="mb-4 text-[14px] text-muted hover:text-ink">
        ← All paths
      </button>
      <ol className="space-y-2">
        {path.steps.map((sid, i) => {
          const c = conceptById[sid]
          const st = status(p, sid)
          const done = stepDone(p, sid)
          return (
            <li key={sid} className="flex gap-3 rounded-2xl border border-line bg-surface p-3.5">
              <span className={`mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full text-[13px] font-semibold ${done ? 'bg-accent text-accent-ink' : 'bg-raised text-muted'}`}>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <button onClick={() => go({ name: 'concept', id: sid, level: 1 })} className="text-left font-display text-[17px] font-bold text-ink hover:text-accent">
                  {c.hook}
                </button>
                <div className="prose-q mt-0.5 text-[14px] text-muted">
                  <Md md={c.takeaway} />
                </div>
                <div className={`mt-1 text-[12.5px] ${STATUS[st].cls}`}>{STATUS[st].label}</div>
              </div>
              <div className="flex flex-none flex-col gap-1.5">
                <button onClick={() => go({ name: 'concept', id: sid, level: done ? 4 : 1 })} className="min-h-9 rounded-full border border-line px-3 text-[13px] text-ink hover:border-accent">
                  {done ? 'Go deeper' : 'Open'}
                </button>
                <button onClick={() => go({ name: 'practice', concept: sid })} className="min-h-9 rounded-full border border-line px-3 text-[13px] text-muted hover:text-ink">
                  Test
                </button>
              </div>
            </li>
          )
        })}
      </ol>
    </Screen>
  )
}

// ---------------------------------------------------------------- knowledge graph

function useLayout() {
  return useMemo(() => {
    const depth: Record<string, number> = {}
    const d = (id: string): number => {
      if (depth[id] !== undefined) return depth[id]
      const c = conceptById[id]
      depth[id] = c.prereqs.length ? 1 + Math.max(...c.prereqs.map(d)) : 0
      return depth[id]
    }
    concepts.forEach((c) => d(c.id))
    const cols: string[][] = []
    for (const c of concepts) (cols[depth[c.id]] ??= []).push(c.id)
    cols.forEach((col) => col.sort((a, b) => conceptById[a].domain.localeCompare(conceptById[b].domain) || a.localeCompare(b)))
    const colW = 220
    const rowH = 58
    const maxRows = Math.max(...cols.map((c) => c.length))
    const pos: Record<string, { x: number; y: number }> = {}
    cols.forEach((col, ci) => {
      const off = ((maxRows - col.length) * rowH) / 2
      col.forEach((id, ri) => (pos[id] = { x: 24 + ci * colW, y: 34 + off + ri * rowH }))
    })
    return { pos, W: 24 + cols.length * colW, H: 34 + maxRows * rowH, cols }
  }, [])
}

export function KnowledgeMap() {
  const { p } = useStore()
  const { pos, W, H } = useLayout()
  const domainsUsed = [...new Set(concepts.map((c) => c.domain))].sort() as DomainId[]
  return (
    <Screen title="Knowledge map" sub="Each node is a card; arrows run from a prerequisite to the cards that build on it. Fill shows mastery (25% depth explored, 75% recent accuracy). Select a node to open it.">
      <Legend items={domainsUsed.map((d) => ({ label: DOMAINS[d].name, color: DOMAINS[d].color, kind: 'dot' as const }))} />
      <div className="thin-scroll mt-2 overflow-x-auto rounded-2xl border border-line bg-surface">
        <svg width={W} height={H} role="img" aria-label="Prerequisite graph of all concepts" className="block">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="var(--color-faint)" />
            </marker>
          </defs>
          {concepts.flatMap((c) =>
            c.prereqs.map((pr) => {
              const a = pos[pr]
              const b = pos[c.id]
              const x1 = a.x + 12, x2 = b.x - 14
              const mx = (x1 + x2) / 2
              return <path key={pr + c.id} d={`M${x1} ${a.y}C${mx} ${a.y} ${mx} ${b.y} ${x2} ${b.y}`} fill="none" stroke="var(--color-line)" strokeWidth={1.5} markerEnd="url(#arr)" />
            }),
          )}
          {concepts.map((c) => {
            const { x, y } = pos[c.id]
            const m = mastery(p, c.id)
            const st = status(p, c.id)
            const col = DOMAINS[c.domain].color
            return (
              <g key={c.id} role="link" tabIndex={0} aria-label={`${c.title}: ${STATUS[st].label}`} className="cursor-pointer" onClick={() => go({ name: 'concept', id: c.id, level: 1 })} onKeyDown={(e) => e.key === 'Enter' && go({ name: 'concept', id: c.id, level: 1 })}>
                <circle cx={x} cy={y} r={11} fill="var(--color-bg)" stroke={st === 'weak' ? 'var(--color-bad)' : st === 'solid' ? 'var(--color-good)' : col} strokeWidth={2.5} />
                <circle cx={x} cy={y} r={11 * Math.sqrt(m)} fill={col} />
                <text x={x + 18} y={y + 4} fontSize={13} fill="var(--color-ink)">
                  {c.title.length > 26 ? c.title.slice(0, 25) + '…' : c.title}
                </text>
                <text x={x + 18} y={y + 19} fontSize={11.5} fill="var(--color-faint)">
                  {STATUS[st].label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <h2 className="mt-10 mb-1 font-display text-[24px] font-extrabold text-ink">Curriculum</h2>
      <p className="mb-4 max-w-[68ch] text-[15px] text-muted">The full syllabus the feed is built on. Highlighted chips are cards you can open now; the remaining syllabus topics are planned and not yet written.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {(Object.keys(curriculum) as DomainId[]).map((d) => (
          <div key={d} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: DOMAINS[d].color }} />
              <h3 className="font-display text-[17px] font-bold text-ink">
                {d}. {DOMAINS[d].name}
              </h3>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {curriculum[d].cards.map((id) => (
                <button key={id} onClick={() => go({ name: 'concept', id, level: 1 })} className="min-h-8 rounded-full border border-accent/50 bg-accent/10 px-2.5 text-[13px] text-ink hover:border-accent">
                  {conceptById[id].title}
                </button>
              ))}
            </div>
            <div className="mt-2 text-[13px] leading-relaxed text-faint">Syllabus: {curriculum[d].topics.join(' · ')}</div>
          </div>
        ))}
      </div>
    </Screen>
  )
}

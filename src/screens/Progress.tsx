import { useState } from 'react'
import { concepts, conceptById } from '../content'
import { DOMAINS, type DomainId } from '../content/schema'
import { DAY } from '../lib/srs'
import { dueConcepts, mastery, popcount, PROGRESS_VERSION, recentAccuracy, status, useStore } from '../state/store'
import { listRecovery, listSnapshots, rawStorageDump, restoreSnapshot, type Snapshot } from '../state/persist'
import { challenges } from '../content/challenges'
import { SKILLS } from '../content/schema'
import { go } from '../state/router'
import { Md } from '../components/Rich'
import { IBookmark } from '../components/Icons'
import { Screen } from './Practice'
import { termById } from '../content/glossary-index'
import { useGlossary } from '../state/glossary'

function rel(ms: number) {
  const d = ms - Date.now()
  if (d <= 0) return 'due now'
  if (d < 3600_000) return `in ${Math.ceil(d / 60_000)} min`
  if (d < DAY) return `in ${Math.round(d / 3600_000)} h`
  return `in ${Math.round(d / DAY)} d`
}

function Bar({ label, value, note, color = 'var(--color-accent)' }: { label: string; value: number; note: string; color?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-[14px]">
      <span className="truncate text-muted">{label}</span>
      <div className="h-2.5 rounded-full bg-line">
        <div className="h-2.5 rounded-full" style={{ width: Math.max(0, Math.min(1, value)) * 100 + '%', background: color }} />
      </div>
      <span className="text-right font-mono text-[13px] text-ink">{note}</span>
    </div>
  )
}

export function Saved() {
  const { p, toggleBookmark } = useStore()
  const list = p.bookmarks.map((id) => conceptById[id]).filter(Boolean)
  const g = useGlossary()
  const terms = g.saved.map((id) => termById[id]).filter(Boolean)
  return (
    <Screen title="Saved concepts" sub="Cards you bookmarked from the feed or a concept page (press b on desktop).">
      {terms.length > 0 && (
        <section className="mb-6">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-display text-[18px] font-bold text-ink">Saved terms</h2>
            <button onClick={() => go({ name: 'glossary' })} className="text-[13.5px] text-muted underline decoration-dotted underline-offset-2 hover:text-ink">
              Open glossary
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {terms.map((t) => (
              <button key={t.id} onClick={() => g.show(t.id)} className="min-h-10 rounded-full border border-line bg-surface px-3.5 text-[14px] text-ink hover:border-accent">
                {t.term}
              </button>
            ))}
          </div>
        </section>
      )}
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-6 text-muted">
          Nothing saved yet. Use the <IBookmark size={16} className="inline align-[-3px]" /> button on any card.
          <div className="mt-3">
            <button onClick={() => go({ name: 'feed' })} className="min-h-10 rounded-full bg-accent px-4 font-semibold text-accent-ink">
              Go to the feed
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((c) => (
            <div key={c.id} className="flex flex-col rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-[12.5px] text-faint">
                <span className="h-2 w-2 rounded-full" style={{ background: DOMAINS[c.domain].color }} />
                {DOMAINS[c.domain].name}
              </div>
              <button onClick={() => go({ name: 'concept', id: c.id, level: 1 })} className="mt-1 text-left font-display text-[19px] leading-tight font-bold text-ink hover:text-accent">
                {c.hook}
              </button>
              <div className="prose-q mt-1 flex-1 text-[14px] text-muted">
                <Md md={c.takeaway} />
              </div>
              <div className="mt-3 flex gap-2">
                <button onClick={() => go({ name: 'concept', id: c.id, level: 1 })} className="min-h-10 rounded-full border border-line px-4 text-[14px] text-ink hover:border-accent">
                  Open
                </button>
                <button onClick={() => toggleBookmark(c.id)} className="min-h-10 rounded-full px-3 text-[14px] text-muted hover:text-bad">
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Screen>
  )
}

export function ProgressScreen() {
  const { p } = useStore()
  const now = Date.now()

  const seen = Object.keys(p.seen).length
  const depth = Object.values(p.seen).reduce((s, x) => s + popcount(x.levels), 0)
  const n = p.attempts.length
  const acc = n ? p.attempts.filter((a) => a.ok).length / n : NaN
  const due = dueConcepts(p, now).filter((id) => p.seen[id])
  const week = Array.from({ length: 7 }, (_, d) => Object.values(p.srs).filter((c) => c.due > now + d * DAY && c.due <= now + (d + 1) * DAY).length)
  const doms = [...new Set(concepts.map((c) => c.domain))].sort() as DomainId[]
  const skillOf = new Map(challenges.map((q) => [q.id, q.skill]))
  const bySkill = SKILLS.map((k) => {
    const a = p.attempts.filter((x) => skillOf.get(x.q) === k.id)
    return { ...k, n: a.length, acc: a.length ? a.filter((x) => x.ok).length / a.length : 0, bank: challenges.filter((q) => q.skill === k.id).length }
  })
  const calib = ([1, 2, 3] as const).map((c) => {
    const a = p.attempts.filter((x) => x.conf === c)
    return { c, n: a.length, acc: a.length ? a.filter((x) => x.ok).length / a.length : 0 }
  })

  return (
    <Screen title="Your progress" sub="Measured by demonstrated understanding (answers), not by time spent scrolling.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ['Concepts explored', `${seen} / ${concepts.length}`],
          ['Depth levels opened', `${depth} / ${concepts.length * 4}`],
          ['Questions answered', String(n)],
          ['Accuracy', n ? Math.round(100 * acc) + '%' : '—'],
          ['Due for review', String(due.length)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-surface p-3.5">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="mt-0.5 font-display text-[28px] font-extrabold text-ink tabular-nums">{v}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="mb-3 font-display text-[18px] font-bold text-ink">Mastery by domain</h2>
          <div className="space-y-2.5">
            {doms.map((d) => {
              const cs = concepts.filter((c) => c.domain === d)
              const m = cs.reduce((s, c) => s + mastery(p, c.id), 0) / cs.length
              return <Bar key={d} label={DOMAINS[d].name} value={m} note={Math.round(100 * m) + '%'} color={DOMAINS[d].color} />
            })}
          </div>
          <p className="mt-3 text-[12.5px] text-faint">Mastery = 25% × share of the four depth levels opened + 75% × recency-weighted accuracy on that concept's questions.</p>
        </section>
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="mb-3 font-display text-[18px] font-bold text-ink">Calibration</h2>
          <div className="space-y-2.5">
            {calib.map((b) => (
              <Bar key={b.c} label={['Guessing', 'Fairly sure', 'Certain'][b.c - 1]} value={b.acc} note={b.n ? `${Math.round(100 * b.acc)}%` : '—'} />
            ))}
          </div>
          <p className="mt-3 text-[12.5px] text-faint">Accuracy at each stated confidence ({calib.map((b) => b.n).join(' / ')} answers). If you are well calibrated, the bars rise from top to bottom.</p>
          <h3 className="mt-5 mb-2 font-display text-[16px] font-bold text-ink">By kind of thinking</h3>
          <div className="space-y-2.5">
            {bySkill.map((b) => (
              <Bar key={b.id} label={b.label} value={b.acc} note={b.n ? `${Math.round(100 * b.acc)}%` : '—'} color="var(--color-s7)" />
            ))}
          </div>
          <p className="mt-3 text-[12.5px] text-faint">Recognition = recalling a result; reasoning = deriving or calculating; prediction = committing before the simulation; transfer = applying it to an unfamiliar research situation. Answers: {bySkill.map((b) => b.n).join(' / ')}; questions in the bank: {bySkill.map((b) => b.bank).join(' / ')}.</p>
          <h3 className="mt-5 mb-2 font-display text-[16px] font-bold text-ink">Reviews coming up <span className="font-sans text-[12.5px] font-normal text-faint">(by days from now)</span></h3>
          <div className="flex items-end gap-1.5" style={{ height: 70 }} aria-label="Reviews due in each of the next 7 days">
            {week.map((v, i) => {
              const max = Math.max(1, ...week)
              return (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="font-mono text-[11px] text-muted">{v || ''}</span>
                  <div className="w-full rounded-t bg-s1" style={{ height: (v / max) * 40 + 2 }} />
                  <span className="text-[11px] text-faint">{i + 1}d</span>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-display text-[18px] font-bold text-ink">Concepts</h2>
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[560px] text-[14px]">
            <thead>
              <tr className="text-left text-[12.5px] text-faint">
                <th className="py-1.5 font-medium">Concept</th>
                <th className="py-1.5 font-medium">Status</th>
                <th className="py-1.5 font-medium">Levels</th>
                <th className="py-1.5 font-medium">Accuracy</th>
                <th className="py-1.5 font-medium">Next review</th>
              </tr>
            </thead>
            <tbody>
              {concepts.map((c) => {
                const st = status(p, c.id)
                const a = recentAccuracy(p, c.id)
                const card = p.srs[c.id]
                return (
                  <tr key={c.id} className="border-t border-line">
                    <td className="py-2 pr-2">
                      <button onClick={() => go({ name: 'concept', id: c.id, level: 1 })} className="text-left text-ink hover:text-accent">
                        {c.title}
                      </button>
                    </td>
                    <td className={`py-2 pr-2 ${st === 'weak' ? 'text-bad' : st === 'solid' ? 'text-good' : 'text-muted'}`}>{st === 'new' ? 'not seen' : st === 'seen' ? 'not tested' : st === 'weak' ? 'needs review' : st}</td>
                    <td className="py-2 pr-2 font-mono text-muted">{popcount(p.seen[c.id]?.levels ?? 0)}/4</td>
                    <td className="py-2 pr-2 font-mono text-muted">{a === null ? '—' : Math.round(100 * a) + '%'}</td>
                    <td className="py-2 text-muted">{card && p.seen[c.id] ? rel(card.due) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-surface p-4 text-[14.5px] text-muted">
        <h2 className="mb-2 font-display text-[18px] font-bold text-ink">How the feed adapts</h2>
        <p className="mb-2">The personalisation is a small set of transparent rules, not a machine-learning model. Each card shows the rule that placed it.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong className="text-ink">New discoveries</strong> come first, in a curated order; unseen prerequisites are inserted right after the card that needs them.</li>
          <li><strong className="text-ink">Quick checks</strong> appear a few cards after you first see a concept (retrieval practice).</li>
          <li><strong className="text-ink">Spaced review:</strong> each concept has a simplified SM-2 schedule. Correct answers stretch the interval (1 day, 3 days, then × ease); wrong answers bring it back within 10 minutes. A confidently wrong answer lowers the ease the most.</li>
          <li><strong className="text-ink">Weak concepts</strong> (recent accuracy below 60%) are re-shown; concepts whose prerequisites you have <em>demonstrated</em> are suggested as chances to apply them.</li>
        </ul>
      </section>

      <DataSection />
    </Screen>
  )
}

function DataSection() {
  const { p, persisted, readOnly, loadStatus, reset, importJSON } = useStore()
  const [confirm, setConfirm] = useState(false)
  const [io, setIo] = useState<'none' | 'export' | 'import'>('none')
  const [txt, setTxt] = useState('')
  const [msg, setMsg] = useState('')
  const [snaps, setSnaps] = useState<Snapshot[]>(() => listSnapshots())
  const [restoreAt, setRestoreAt] = useState<number | null>(null)
  const recovery = listRecovery()
  const copy = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t)
      setMsg('Copied to clipboard.')
    } catch {
      setMsg('Copy blocked: select the text and copy it manually.')
    }
  }
  const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  return (
    <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
      <h2 className="mb-1 font-display text-[18px] font-bold text-ink">Your data</h2>
      <p className="text-[14px] text-muted">
        Progress and comments are stored only on this device{persisted ? '.' : ', but this browser is refusing storage right now, so changes will be lost when you close the app. Export a backup now.'} Nothing is sent anywhere. A backup snapshot is kept automatically each day and before any import, reset or restore.
      </p>
      {readOnly && <p className="mt-2 rounded-xl border border-warn/50 bg-warn/10 p-3 text-[14px] text-ink">Your saved progress was written by a newer version of QuantScroll. This copy is showing it read-only and will not overwrite it. Close and reopen the app to load the update.</p>}
      {loadStatus === 'recovered' && <p className="mt-2 rounded-xl border border-warn/50 bg-warn/10 p-3 text-[14px] text-ink">Some saved data could not be read when the app started. A verbatim copy was kept under "Recovery copies" below.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button onClick={() => { setIo('export'); setTxt(rawStorageDump()); setMsg('') }} className="min-h-10 rounded-full border border-line px-4 text-[14px] text-ink hover:border-accent">Export full backup</button>
        <button onClick={() => { setIo('import'); setTxt(''); setMsg('') }} className="min-h-10 rounded-full border border-line px-4 text-[14px] text-ink hover:border-accent">Import</button>
        {!confirm ? (
          <button onClick={() => setConfirm(true)} disabled={readOnly} className="min-h-10 rounded-full border border-line px-4 text-[14px] text-muted hover:text-bad disabled:opacity-40">Reset all progress</button>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] text-bad">Erase progress? A backup snapshot is kept first.</span>
            <button onClick={() => { reset(); setConfirm(false); setSnaps(listSnapshots()) }} className="min-h-10 rounded-full bg-bad px-4 text-[14px] font-semibold text-bg">Erase</button>
            <button onClick={() => setConfirm(false)} className="min-h-10 rounded-full border border-line px-4 text-[14px] text-muted">Cancel</button>
          </span>
        )}
      </div>
      {io !== 'none' && (
        <div className="mt-3">
          <textarea value={txt} readOnly={io === 'export'} onChange={(e) => setTxt(e.target.value)} rows={4} aria-label={io === 'export' ? 'Exported backup JSON' : 'Paste progress or backup JSON'} className="w-full rounded-xl border border-line bg-raised p-3 font-mono text-[12.5px] text-ink outline-none focus:border-accent" placeholder="Paste an exported backup or progress JSON here" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {io === 'export' ? (
              <button onClick={() => copy(txt)} className="min-h-10 rounded-full bg-accent px-4 text-[14px] font-semibold text-accent-ink">Copy</button>
            ) : (
              <button onClick={() => { const r = importJSON(txt); setMsg(r.message); setSnaps(listSnapshots()) }} disabled={readOnly} className="min-h-10 rounded-full bg-accent px-4 text-[14px] font-semibold text-accent-ink disabled:opacity-40">Import</button>
            )}
            <span className="text-[13px] text-muted">{msg}</span>
          </div>
        </div>
      )}
      <details className="mt-4">
        <summary className="cursor-pointer text-[14px] text-muted">Automatic backups ({snaps.length})</summary>
        {snaps.length === 0 ? (
          <p className="mt-2 text-[13.5px] text-faint">None yet. One is made each day you open the app.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {[...snaps].reverse().map((sn) => (
              <li key={sn.at} className="flex flex-wrap items-center gap-2 text-[14px]">
                <span className="text-ink">{when(sn.at)}</span>
                <span className="text-faint">{sn.reason} · v{sn.appVersion}</span>
                {restoreAt === sn.at ? (
                  <span className="ml-auto flex items-center gap-1">
                    <button onClick={() => { if (restoreSnapshot(sn, __APP_VERSION__)) location.reload(); else setMsg('Restore failed: storage refused the write.') }} className="min-h-9 rounded-full bg-accent px-3 text-[13.5px] font-semibold text-accent-ink">Restore and reload</button>
                    <button onClick={() => setRestoreAt(null)} className="min-h-9 rounded-full px-3 text-[13.5px] text-muted">Cancel</button>
                  </span>
                ) : (
                  <button onClick={() => setRestoreAt(sn.at)} disabled={readOnly} className="ml-auto min-h-9 rounded-full border border-line px-3 text-[13.5px] text-muted hover:text-ink disabled:opacity-40">Restore…</button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[12.5px] text-faint">Restoring replaces current progress and comments with the snapshot; the current state is snapshotted first, so a restore can itself be undone.</p>
      </details>
      {recovery.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[14px] text-warn">Recovery copies ({recovery.length})</summary>
          <ul className="mt-2 space-y-1.5 text-[14px]">
            {recovery.map((r) => (
              <li key={r.at} className="flex flex-wrap items-center gap-2">
                <span className="text-ink">{when(r.at)}</span>
                <span className="text-faint">{r.key.replace('quantscroll.', '')}: {r.reason}</span>
                <button onClick={() => copy(r.raw)} className="ml-auto min-h-9 rounded-full border border-line px-3 text-[13.5px] text-muted hover:text-ink">Copy raw data</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="mt-3 font-mono text-[12px] text-faint">{`Progress schema v${PROGRESS_VERSION} · ${p.attempts.length} answers stored`}</p>
    </section>
  )
}

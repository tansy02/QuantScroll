import { FeedbackButton } from '../components/Feedback'
import { useState } from 'react'
import { conceptById, lab, labById } from '../content'
import { SIMS } from '../sims/registry'
import { defaults, type Params } from '../sims/types'
import { useStore } from '../state/store'
import { NoTerms } from '../state/glossary'
import { go } from '../state/router'
import { Blocks, EpistemicTag, Md } from '../components/Rich'
import { SimShell } from '../components/SimShell'
import { ICheck } from '../components/Icons'
import { Screen } from './Practice'

export function LabList() {
  const { p } = useStore()
  return (
    <Screen title="Research lab" sub="Guided mini-experiments. Each one asks you to write down a prediction, run a protocol on a simulated data-generating process, and explain what you saw. Every result here is simulated, and each experiment lists its assumptions.">
      <div className="grid gap-3 md:grid-cols-2">
        {lab.map((e, i) => {
          const st = p.lab[e.id]
          const n = st?.done.length ?? 0
          return (
            <button key={e.id} onClick={() => go({ name: 'experiment', id: e.id })} className="flex flex-col rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
              <span className="text-[13px] text-faint">Experiment {i + 1}</span>
              <span className="mt-1 font-display text-[20px] leading-tight font-bold text-ink">{e.title}</span>
              <span className="prose-q mt-1 flex-1 text-[14.5px] text-muted">
                <NoTerms>
                  <Md md={e.question} />
                </NoTerms>
              </span>
              <span className="mt-3 text-[13px] text-faint">
                {n}/{e.protocol.length} protocol steps done{st?.prediction ? ' · prediction recorded' : ''}
              </span>
            </button>
          )
        })}
      </div>
    </Screen>
  )
}

export function ExperimentRoute({ id }: { id: string }) {
  if (!labById[id]) return <Screen title="Experiment not found">{null}</Screen>
  return <Experiment key={id} id={id} />
}

function Experiment({ id }: { id: string }) {
  const e = labById[id]
  const { p, setLab } = useStore()
  const st = p.lab[id] ?? { prediction: '', notes: {}, done: [], revealed: false }
  const [params, setParams] = useState<Params>(() => ({ ...defaults(SIMS[e.sim]), ...e.presets[0].params }))
  const [preset, setPreset] = useState(0)
  const [copied, setCopied] = useState(false)
  const allDone = st.done.length === e.protocol.length
  const toggle = (i: number) => setLab(id, { done: st.done.includes(i) ? st.done.filter((x) => x !== i) : [...st.done, i] })
  const notesMd = () =>
    [`# ${e.title}`, '', `**Prediction:** ${st.prediction || '(none)'}`, '', ...e.reflection.map((q, i) => `**${q}**\n\n${st.notes[i] ?? ''}\n`)].join('\n')

  return (
    <Screen title={e.title}>
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => go({ name: 'lab' })} className="text-[14px] text-muted hover:text-ink">
          ← All experiments
        </button>
        <span className="ml-auto">
          <FeedbackButton size="sm" text="Comment" target={{ type: 'lab', experimentId: id }} label={e.title} context="this experiment" />
        </span>
      </div>
      <p className="prose-q max-w-[70ch] text-[17px] text-ink">
        <Md md={e.question} />
      </p>

      <section className="mt-5 rounded-2xl border border-line bg-surface p-4">
        <label htmlFor="pred" className="font-display text-[17px] font-bold text-ink">
          1 · Your prediction
        </label>
        <p className="prose-q mt-1 text-[14.5px] text-muted">
          <Md md={e.predictionPrompt} />
        </p>
        <textarea id="pred" value={st.prediction} onChange={(ev) => setLab(id, { prediction: ev.target.value })} rows={2} className="mt-2 w-full rounded-xl border border-line bg-raised p-3 text-[16px] text-ink outline-none focus:border-accent" placeholder="Write it down before running anything" />
      </section>

      <section className="mt-4">
        <div className="mb-2 font-display text-[17px] font-bold text-ink">2 · Run the protocol</div>
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto" role="group" aria-label="Presets">
          {e.presets.map((pr, i) => (
            <button
              key={pr.label}
              onClick={() => {
                setPreset(i)
                setParams({ ...defaults(SIMS[e.sim]), ...pr.params })
              }}
              aria-pressed={preset === i}
              className={`min-h-10 flex-none rounded-full border px-3.5 text-[14px] ${preset === i ? 'border-accent bg-accent/15 text-ink' : 'border-line text-muted hover:text-ink'}`}
            >
              {pr.label}
            </button>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <SimShell simId={e.sim} params={params} onParamsChange={setParams} />
          <ol className="space-y-2">
            {e.protocol.map((s, i) => {
              const done = st.done.includes(i)
              return (
                <li key={i}>
                  <button onClick={() => toggle(i)} aria-pressed={done} className={`flex w-full gap-3 rounded-xl border p-3 text-left ${done ? 'border-accent/50 bg-accent/5' : 'border-line bg-surface'}`}>
                    <span className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-md border ${done ? 'border-accent bg-accent text-accent-ink' : 'border-line text-faint'}`}>{done ? <ICheck size={16} /> : i + 1}</span>
                    <span>
                      <span className="block font-semibold text-ink">{s.title}</span>
                      <span className="prose-q block text-[14px] text-muted">
                        <NoTerms>
                          <Md md={s.md} />
                        </NoTerms>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 font-display text-[17px] font-bold text-ink">3 · Interpret</div>
        {e.reflection.map((q, i) => (
          <div key={i} className="mb-3">
            <label htmlFor={`refl-${i}`} className="prose-q block text-[15px] text-ink">
              <Md md={q} />
            </label>
            <textarea id={`refl-${i}`} value={st.notes[i] ?? ''} onChange={(ev) => setLab(id, { notes: { ...st.notes, [i]: ev.target.value } })} rows={2} className="mt-1.5 w-full rounded-xl border border-line bg-raised p-3 text-[16px] text-ink outline-none focus:border-accent" />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(notesMd())
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              } catch {
                /* blocked */
              }
            }}
            className="min-h-10 rounded-full border border-line px-4 text-[14px] text-ink hover:border-accent"
          >
            {copied ? 'Copied' : 'Copy my notes (Markdown)'}
          </button>
          {!st.revealed && (
            <button onClick={() => setLab(id, { revealed: true })} className={`min-h-10 rounded-full px-4 text-[14px] font-semibold ${allDone ? 'bg-accent text-accent-ink' : 'border border-line text-muted'}`}>
              {allDone ? 'Reveal the conclusion' : 'Reveal conclusion early'}
            </button>
          )}
        </div>
        {st.revealed && (
          <div className="rise mt-4 rounded-xl bg-raised p-3.5">
            <div className="mb-1">
              <EpistemicTag kind="insight" />
            </div>
            <Blocks blocks={e.conclusion} />
          </div>
        )}
      </section>

      <section className="mt-4 rounded-2xl border border-line p-4">
        <EpistemicTag kind="assumption" />
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-muted">
          {e.assumptions.map((a, i) => (
            <li key={i}>
              <Md md={a} />
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="text-[13px] text-faint">Background:</span>
          {e.concepts.map((c) => (
            <button key={c} onClick={() => go({ name: 'concept', id: c, level: 2 })} className="min-h-8 rounded-full border border-line px-2.5 text-[13px] text-ink hover:border-accent">
              {conceptById[c].title}
            </button>
          ))}
        </div>
      </section>
    </Screen>
  )
}

import { FeedbackButton } from './Feedback'
import { useEffect, useMemo, useState } from 'react'
import { SIMS } from '../sims/registry'
import { defaults, type ParamSpec, type Params } from '../sims/types'
import { EpistemicTag, Md } from './Rich'
import { fmt } from './charts/Chart'

function Control({ spec, value, onChange }: { spec: ParamSpec; value: Params[string]; onChange: (v: Params[string]) => void }) {
  const id = 'p-' + spec.key
  if (spec.kind === 'toggle')
    return (
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-1">
        <span className="text-[14px] text-muted">{spec.label}</span>
        <button
          id={id}
          role="switch"
          aria-checked={!!value}
          onClick={() => onChange(!value)}
          className={`relative h-6 w-11 flex-none rounded-full transition-colors ${value ? 'bg-accent' : 'bg-line'}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-ink transition-transform ${value ? 'translate-x-5' : 'translate-x-0.5'}`} />
        </button>
      </label>
    )
  if (spec.kind === 'select')
    return (
      <div className="px-1 py-1">
        <div className="mb-1 text-[14px] text-muted">{spec.label}</div>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={spec.label}>
          {spec.options.map((o) => (
            <button
              key={o.value}
              role="radio"
              aria-checked={value === o.value}
              onClick={() => onChange(o.value)}
              className={`min-h-9 rounded-lg border px-2.5 py-1 text-[14px] ${value === o.value ? 'border-accent bg-accent/15 text-ink' : 'border-line text-muted hover:text-ink'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    )
  const v = Number(value)
  const toSlider = (x: number) => (spec.log ? Math.log10(x) : x)
  const fromSlider = (x: number) => (spec.log ? Math.pow(10, x) : x)
  const lo = toSlider(spec.min)
  const hi = toSlider(spec.max)
  const sv = toSlider(v)
  const fill = ((sv - lo) / (hi - lo)) * 100
  return (
    <div className="px-1">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[14px] text-muted" title={spec.help}>
          {spec.label}
        </label>
        <output htmlFor={id} className="font-mono text-[13px] tabular-nums text-ink">
          {spec.format ? spec.format(v) : fmt(v, 3)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={lo}
        max={hi}
        step={spec.log ? (hi - lo) / 200 : spec.step}
        value={sv}
        style={{ ['--fill' as string]: fill + '%' }}
        onChange={(e) => {
          let x = fromSlider(Number(e.target.value))
          if (spec.log) x = Number(x.toPrecision(3))
          onChange(x)
        }}
      />
    </div>
  )
}

export interface SimShellProps {
  simId: string
  initial?: Params
  compact?: boolean
  height?: number
  /** controlled params (Research Lab presets) */
  params?: Params
  onParamsChange?: (p: Params) => void
  /** concept this simulation is shown in, recorded with feedback */
  conceptId?: string
}

export function SimShell({ simId, initial, compact = false, params: controlled, onParamsChange, conceptId }: SimShellProps) {
  const def = SIMS[simId]
  const base = useMemo(() => ({ ...defaults(def), ...(initial ?? {}) }), [def, initial])
  const [own, setOwn] = useState<Params>(base)
  const draft = controlled ?? own
  const [committed, setCommitted] = useState<Params>(draft)
  const [seed, setSeed] = useState(def.defaultSeed ?? 42)
  const [showModel, setShowModel] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setCommitted(draft), def.heavy ? 220 : 90)
    return () => clearTimeout(t)
  }, [draft, def.heavy])

  const r = useMemo(() => def.compute(committed, seed), [def, committed, seed])
  const readouts = !compact && def.readouts ? def.readouts(r, committed) : []
  const stale = draft !== committed

  const set = (k: string, v: Params[string]) => {
    const next = { ...draft, [k]: v }
    if (onParamsChange) onParamsChange(next)
    if (!controlled) setOwn(next)
  }

  if (compact) return <def.View r={r} p={committed} compact />

  return (
    <section className="rounded-2xl border border-line bg-surface p-3 sm:p-4" aria-label={def.title}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-[17px] font-bold text-ink">{def.title}</h3>
          <button className="mt-0.5 flex items-center gap-2 text-left" onClick={() => setShowModel((s) => !s)} aria-expanded={showModel}>
            <EpistemicTag kind="simulation" />
            <span className="text-[13px] text-faint underline decoration-dotted underline-offset-2">{showModel ? 'hide model' : 'model & assumptions'}</span>
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {def.seeded && (
            <>
              <span className="font-mono text-[12px] text-faint" title="Random seed: the same seed reproduces the same sample paths">
                seed {seed}
              </span>
              <button className="min-h-9 rounded-lg border border-line px-2.5 text-[13px] text-muted hover:text-ink" onClick={() => setSeed(1 + Math.floor(Math.random() * 99999))}>
                New sample
              </button>
            </>
          )}
          <button
            className="min-h-9 rounded-lg border border-line px-2.5 text-[13px] text-muted hover:text-ink"
            onClick={() => {
              setSeed(def.defaultSeed ?? 42)
              if (onParamsChange) onParamsChange(base)
              if (!controlled) setOwn(base)
            }}
          >
            Reset
          </button>
          <FeedbackButton size="sm" target={() => ({ type: 'simulation', simId, conceptId, seed, params: { ...committed } })} label={def.title} context="this simulation (current settings are attached)" />
        </div>
      </div>
      {showModel && (
        <div className="prose-q mb-3 rounded-xl bg-raised p-3 text-[14px] text-muted">
          <Md md={def.model} />
        </div>
      )}
      <div className={`transition-opacity ${stale ? 'opacity-70' : ''}`}>
        <def.View r={r} p={committed} compact={false} />
      </div>
      {readouts.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {readouts.map((o) => (
            <div key={o.label} className="rounded-xl bg-raised px-3 py-2" title={o.hint}>
              <dt className="text-[12.5px] leading-tight text-muted">{o.label}</dt>
              <dd className={`font-mono text-[15px] tabular-nums ${o.tone === 'good' ? 'text-good' : o.tone === 'bad' ? 'text-bad' : 'text-ink'}`}>{o.value}</dd>
              {o.theory && <dd className="font-mono text-[12px] text-faint">theory {o.theory}</dd>}
            </div>
          ))}
        </dl>
      )}
      <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {def.params.map((s) => (
          <Control key={s.key} spec={s} value={draft[s.key]} onChange={(v) => set(s.key, v)} />
        ))}
      </div>
    </section>
  )
}

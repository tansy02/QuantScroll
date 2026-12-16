// Small, dependency-free SVG charts tuned for simulations: thousands of points,
// many sample paths, theory curves and bands, with a crosshair readout.
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/** When set, compact charts fill this height (used by feed teasers). */
export const FillHeight = createContext<number | null>(null)

export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!isFinite(lo) || !isFinite(hi)) return []
  if (lo === hi) return [lo]
  const span = hi - lo
  const step0 = span / Math.max(1, count)
  const mag = Math.pow(10, Math.floor(Math.log10(step0)))
  const err = step0 / mag
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  return out
}

export function fmt(v: number, digits = 2): string {
  if (!isFinite(v)) return v > 0 ? '∞' : v < 0 ? '−∞' : '—'
  const a = Math.abs(v)
  let s: string
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) s = v.toExponential(1)
  else if (a >= 100) s = v.toFixed(0)
  else if (a >= 10) s = v.toFixed(Math.min(digits, 1))
  else s = v.toFixed(digits)
  return s.replace('-', '−')
}

export interface LineSeries {
  y: ArrayLike<number>
  x?: ArrayLike<number>
  color: string
  label?: string
  width?: number
  dash?: string
  opacity?: number
  /** include in crosshair readout (default: if labelled) */
  readout?: boolean
}

export interface Band {
  lower: ArrayLike<number>
  upper: ArrayLike<number>
  x?: ArrayLike<number>
  color: string
  opacity?: number
}

export interface RefLine {
  y?: number
  x?: number
  label?: string
  color?: string
  dash?: string
}

export interface Shade {
  x0: number
  x1: number
  color: string
  opacity?: number
}

interface Frame {
  W: number
  H: number
  m: { l: number; r: number; t: number; b: number }
  sx: (v: number) => number
  sy: (v: number) => number
  xd: [number, number]
  yd: [number, number]
}

function makeFrame(W: number, H: number, xd: [number, number], yd: [number, number], compact: boolean, logY: boolean): Frame {
  const m = compact ? { l: 2, r: 2, t: 4, b: 4 } : { l: 46, r: 12, t: 8, b: 28 }
  const pw = Math.max(10, W - m.l - m.r)
  const ph = Math.max(10, H - m.t - m.b)
  const ty = (v: number) => (logY ? Math.log10(Math.max(v, 1e-12)) : v)
  const y0 = ty(yd[0])
  const y1 = ty(yd[1])
  return {
    W,
    H,
    m,
    xd,
    yd,
    sx: (v) => m.l + ((v - xd[0]) / (xd[1] - xd[0] || 1)) * pw,
    sy: (v) => m.t + ph - ((ty(v) - y0) / (y1 - y0 || 1)) * ph,
  }
}

/** Min/max decimation per pixel column keeps the visual envelope of long noisy paths. */
function pathD(xs: ArrayLike<number> | undefined, ys: ArrayLike<number>, f: Frame): string {
  const n = ys.length
  const X = (i: number) => (xs ? xs[i] : i)
  const cols = Math.max(50, Math.floor(f.W - f.m.l - f.m.r))
  const parts: string[] = []
  let pen = false
  const push = (i: number, y: number) => {
    const v = y
    if (!isFinite(v)) {
      pen = false
      return
    }
    const px = f.sx(X(i)).toFixed(1)
    const py = f.sy(v).toFixed(1)
    parts.push((pen ? 'L' : 'M') + px + ' ' + py)
    pen = true
  }
  if (n <= cols * 2) {
    for (let i = 0; i < n; i++) push(i, ys[i])
  } else {
    const per = n / cols
    for (let c = 0; c < cols; c++) {
      const a = Math.floor(c * per)
      const b = Math.min(n, Math.floor((c + 1) * per))
      let lo = a
      let hi = a
      for (let i = a; i < b; i++) {
        if (ys[i] < ys[lo]) lo = i
        if (ys[i] > ys[hi]) hi = i
      }
      if (lo < hi) {
        push(lo, ys[lo])
        push(hi, ys[hi])
      } else {
        push(hi, ys[hi])
        push(lo, ys[lo])
      }
    }
  }
  return parts.join('')
}

function extent(arrs: ArrayLike<number>[]): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const a of arrs)
    for (let i = 0; i < a.length; i++) {
      const v = a[i]
      if (isFinite(v)) {
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
    }
  if (lo === Infinity) return [0, 1]
  if (lo === hi) return [lo - 1, hi + 1]
  return [lo, hi]
}

function tickFormatter(ticks: number[]): (v: number) => string {
  if (ticks.length < 2) return (v) => fmt(v)
  const step = Math.abs(ticks[1] - ticks[0])
  const big = Math.max(...ticks.map(Math.abs))
  if (big >= 1e5 || (big > 0 && big < 1e-3)) return (v) => fmt(v)
  const d = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step) - 1e-9))
  return (v) => v.toFixed(d).replace('-', '−')
}

function Axes({ f, xLabel, yLabel, logY, xFormat, yFormat }: { f: Frame; xLabel?: string; yLabel?: string; logY?: boolean; xFormat?: (v: number) => string; yFormat?: (v: number) => string }) {
  const yt = logY
    ? niceTicks(Math.log10(f.yd[0]), Math.log10(f.yd[1]), 4).filter((v) => Number.isInteger(v)).map((v) => Math.pow(10, v))
    : niceTicks(f.yd[0], f.yd[1], Math.max(2, Math.floor((f.H - 40) / 44)))
  const xt = niceTicks(f.xd[0], f.xd[1], Math.max(2, Math.floor((f.W - 60) / 80)))
  const fy = yFormat ?? (logY ? (v: number) => fmt(v) : tickFormatter(yt))
  const fx = xFormat ?? tickFormatter(xt)
  const bottom = f.H - f.m.b
  return (
    <g fontSize={12} fill="var(--color-faint)">
      {yt.map((v) => (
        <g key={'y' + v}>
          <line x1={f.m.l} x2={f.W - f.m.r} y1={f.sy(v)} y2={f.sy(v)} stroke="var(--color-line)" strokeWidth={1} opacity={0.6} />
          <text x={f.m.l - 6} y={f.sy(v) + 4} textAnchor="end">
            {fy(v)}
          </text>
        </g>
      ))}
      {xt.map((v) => {
        const x = f.sx(v)
        const anchor = x > f.W - f.m.r - 16 ? 'end' : x < f.m.l + 10 ? 'start' : 'middle'
        return (
          <text key={'x' + v} x={x} y={bottom + 16} textAnchor={anchor}>
            {fx(v)}
          </text>
        )
      })}
      <line x1={f.m.l} x2={f.W - f.m.r} y1={bottom} y2={bottom} stroke="var(--color-line)" />
      {xLabel && (
        <text x={f.W - f.m.r} y={bottom - 6} textAnchor="end" fill="var(--color-faint)">
          {xLabel}
        </text>
      )}
      {yLabel && (
        <text x={f.m.l + 6} y={f.m.t + 12} fill="var(--color-faint)">
          {yLabel}
        </text>
      )}
    </g>
  )
}

export function Legend({ items }: { items: { label: string; color: string; dash?: string; kind?: 'line' | 'box' | 'dot' }[] }) {
  return (
    <div className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <svg width={18} height={10} aria-hidden>
            {it.kind === 'box' ? (
              <rect x={1} y={1} width={16} height={8} rx={2} fill={it.color} opacity={0.85} />
            ) : it.kind === 'dot' ? (
              <circle cx={9} cy={5} r={4} fill={it.color} />
            ) : (
              <line x1={1} x2={17} y1={5} y2={5} stroke={it.color} strokeWidth={2} strokeDasharray={it.dash} />
            )}
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  )
}

export interface LineChartProps {
  series: LineSeries[]
  bands?: Band[]
  refs?: RefLine[]
  shades?: Shade[]
  height?: number
  xLabel?: string
  yLabel?: string
  logY?: boolean
  yDomain?: [number, number]
  xDomain?: [number, number]
  compact?: boolean
  legend?: boolean
  xFormat?: (v: number) => string
  yFormat?: (v: number) => string
  ariaLabel: string
}

export function LineChart(p: LineChartProps) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const fill = useContext(FillHeight)
  const H = p.compact && fill ? fill : (p.height ?? (p.compact ? 150 : 240))
  const [hover, setHover] = useState<number | null>(null)

  const { xd, yd } = useMemo(() => {
    const xs = p.series.map((s) => s.x ?? [0, s.y.length - 1])
    const xd = p.xDomain ?? extent(xs)
    let yd = p.yDomain ?? extent([...p.series.map((s) => s.y), ...(p.bands ?? []).flatMap((b) => [b.lower, b.upper]), ...(p.refs ?? []).filter((r) => r.y !== undefined).map((r) => [r.y!])])
    if (!p.yDomain) {
      if (p.logY) yd = [Math.max(yd[0] * 0.9, 1e-6), yd[1] * 1.1]
      else {
        const pad = (yd[1] - yd[0]) * 0.06
        yd = [yd[0] - pad, yd[1] + pad]
      }
    }
    return { xd, yd }
  }, [p.series, p.bands, p.refs, p.xDomain, p.yDomain, p.logY])

  const f = W > 0 ? makeFrame(W, H, xd as [number, number], yd as [number, number], !!p.compact, !!p.logY) : null
  const readoutSeries = p.series.filter((s) => (s.readout ?? !!s.label) && s.label)
  const legendItems = p.series.filter((s) => s.label).map((s) => ({ label: s.label!, color: s.color, dash: s.dash }))

  let tip: ReactNode = null
  if (f && hover !== null && !p.compact && readoutSeries.length) {
    const xv = xd[0] + ((hover - f.m.l) / (W - f.m.l - f.m.r)) * (xd[1] - xd[0])
    const rows = readoutSeries.map((s) => {
      const xs = s.x
      let i: number
      if (xs) {
        let lo = 0
        let hi = xs.length - 1
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1
          if (xs[mid] < xv) lo = mid
          else hi = mid
        }
        i = Math.abs(xs[lo] - xv) < Math.abs(xs[hi] - xv) ? lo : hi
      } else i = Math.max(0, Math.min(s.y.length - 1, Math.round(xv)))
      return { s, v: s.y[i], x: xs ? xs[i] : i }
    })
    const left = hover > W / 2
    tip = (
      <div className="pointer-events-none absolute top-2 z-10 rounded-lg border border-line bg-raised/95 px-2.5 py-1.5 text-[12px] shadow-lg" style={left ? { right: W - hover + 10 } : { left: hover + 10 }}>
        <div className="text-faint">{p.xLabel ?? 'x'} = {p.xFormat ? p.xFormat(rows[0].x) : fmt(rows[0].x)}</div>
        {rows.map(({ s, v }) => (
          <div key={s.label} className="flex items-center gap-1.5 text-ink">
            <span className="inline-block h-0.5 w-3" style={{ background: s.color }} />
            <span className="text-muted">{s.label}</span>
            <span className="ml-auto pl-2 tabular-nums">{p.yFormat ? p.yFormat(v) : fmt(v, 3)}</span>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div>
      {p.legend !== false && !p.compact && legendItems.length > 1 && <Legend items={legendItems} />}
      <div ref={ref} className="relative w-full touch-pan-y" style={{ height: H }}>
        {f && (
          <svg
            width={W}
            height={H}
            role="img"
            aria-label={p.ariaLabel}
            onPointerMove={(e) => {
              const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
              const x = e.clientX - r.left
              setHover(x >= f.m.l && x <= W - f.m.r ? x : null)
            }}
            onPointerLeave={() => setHover(null)}
          >
            {(p.shades ?? []).map((s, i) => (
              <rect key={i} x={f.sx(s.x0)} width={Math.max(0.5, f.sx(s.x1) - f.sx(s.x0))} y={f.m.t} height={H - f.m.t - f.m.b} fill={s.color} opacity={s.opacity ?? 0.12} />
            ))}
            {!p.compact && <Axes f={f} xLabel={p.xLabel} yLabel={p.yLabel} logY={p.logY} xFormat={p.xFormat} yFormat={p.yFormat} />}
            {(p.bands ?? []).map((b, i) => {
              const n = b.lower.length
              const X = (k: number) => (b.x ? b.x[k] : k)
              let d = ''
              for (let k = 0; k < n; k++) d += (k ? 'L' : 'M') + f.sx(X(k)).toFixed(1) + ' ' + f.sy(b.upper[k]).toFixed(1)
              for (let k = n - 1; k >= 0; k--) d += 'L' + f.sx(X(k)).toFixed(1) + ' ' + f.sy(b.lower[k]).toFixed(1)
              return <path key={i} d={d + 'Z'} fill={b.color} opacity={b.opacity ?? 0.14} />
            })}
            {(p.refs ?? []).map((r, i) =>
              r.y !== undefined ? (
                <g key={i}>
                  <line x1={f.m.l} x2={W - f.m.r} y1={f.sy(r.y)} y2={f.sy(r.y)} stroke={r.color ?? 'var(--color-faint)'} strokeDasharray={r.dash ?? '4 4'} strokeWidth={1.25} />
                  {r.label && !p.compact && (
                    <text x={W - f.m.r - 4} y={f.sy(r.y) - 5} textAnchor="end" fontSize={12} fill="var(--color-muted)">
                      {r.label}
                    </text>
                  )}
                </g>
              ) : (
                <g key={i}>
                  <line x1={f.sx(r.x!)} x2={f.sx(r.x!)} y1={f.m.t} y2={H - f.m.b} stroke={r.color ?? 'var(--color-faint)'} strokeDasharray={r.dash ?? '4 4'} strokeWidth={1.25} />
                  {r.label && !p.compact && (
                    <text x={f.sx(r.x!) + 5} y={f.m.t + 12} fontSize={12} fill="var(--color-muted)">
                      {r.label}
                    </text>
                  )}
                </g>
              ),
            )}
            {p.series.map((s, i) => (
              <path key={i} d={pathD(s.x, s.y, f)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash} opacity={s.opacity ?? 1} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {hover !== null && !p.compact && <line x1={hover} x2={hover} y1={f.m.t} y2={H - f.m.b} stroke="var(--color-muted)" strokeWidth={1} opacity={0.5} />}
          </svg>
        )}
        {tip}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Histogram

export interface HistProps {
  edges: number[]
  values: number[] // density or counts per bin
  color?: string
  curve?: { x: number[]; y: number[]; color: string; label: string; dash?: string }[]
  refs?: RefLine[]
  height?: number
  xLabel?: string
  barLabel?: string
  compact?: boolean
  xFormat?: (v: number) => string
  ariaLabel: string
  highlight?: (lo: number, hi: number) => boolean
  highlightColor?: string
}

export function Histogram(p: HistProps) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const fill = useContext(FillHeight)
  const H = p.compact && fill ? fill : (p.height ?? (p.compact ? 150 : 220))
  const [hover, setHover] = useState<number | null>(null)
  const ymax = Math.max(1e-12, ...p.values, ...(p.curve ?? []).flatMap((c) => c.y.filter(isFinite))) * 1.08
  const f = W > 0 ? makeFrame(W, H, [p.edges[0], p.edges[p.edges.length - 1]], [0, ymax], !!p.compact, false) : null
  const color = p.color ?? 'var(--color-s1)'
  const legend = [{ label: p.barLabel ?? 'Simulated', color, kind: 'box' as const }, ...(p.curve ?? []).map((c) => ({ label: c.label, color: c.color, dash: c.dash }))]
  return (
    <div>
      {!p.compact && <Legend items={legend} />}
      <div ref={ref} className="relative w-full" style={{ height: H }}>
        {f && (
          <svg width={W} height={H} role="img" aria-label={p.ariaLabel} onPointerLeave={() => setHover(null)}>
            {!p.compact && <Axes f={f} xLabel={p.xLabel} xFormat={p.xFormat} />}
            {p.values.map((v, i) => {
              const x0 = f.sx(p.edges[i])
              const x1 = f.sx(p.edges[i + 1])
              const y = f.sy(v)
              const bw = Math.max(1, x1 - x0 - 2)
              const hl = p.highlight?.(p.edges[i], p.edges[i + 1])
              return (
                <g key={i} onPointerEnter={() => setHover(i)}>
                  <rect x={x0} y={f.m.t} width={x1 - x0} height={H - f.m.t - f.m.b} fill="transparent" />
                  {v > 0 && <rect x={x0 + 1} y={y} width={bw} height={Math.max(0, H - f.m.b - y)} rx={Math.min(3, bw / 3)} fill={hl ? (p.highlightColor ?? 'var(--color-s2)') : color} opacity={hover === i ? 1 : 0.82} />}
                </g>
              )
            })}
            {(p.curve ?? []).map((c, i) => {
              const d = c.x.map((x, k) => (k ? 'L' : 'M') + f.sx(x).toFixed(1) + ' ' + f.sy(Math.min(c.y[k], ymax)).toFixed(1)).join('')
              return <path key={i} d={d} fill="none" stroke={c.color} strokeWidth={2} strokeDasharray={c.dash} />
            })}
            {(p.refs ?? []).map((r, i) =>
              r.x !== undefined ? (
                <g key={i}>
                  <line x1={f.sx(r.x)} x2={f.sx(r.x)} y1={f.m.t} y2={H - f.m.b} stroke={r.color ?? 'var(--color-ink)'} strokeDasharray={r.dash ?? '4 3'} strokeWidth={1.5} />
                  {r.label && !p.compact && (
                    <text x={f.sx(r.x) + 5} y={f.m.t + 12 + i * 14} fontSize={12} fill="var(--color-muted)">
                      {r.label}
                    </text>
                  )}
                </g>
              ) : null,
            )}
          </svg>
        )}
        {f && hover !== null && !p.compact && (
          <div className="pointer-events-none absolute top-1 right-1 rounded-lg border border-line bg-raised/95 px-2 py-1 text-[12px] text-ink">
            [{p.xFormat ? p.xFormat(p.edges[hover]) : fmt(p.edges[hover])}, {p.xFormat ? p.xFormat(p.edges[hover + 1]) : fmt(p.edges[hover + 1])}): {fmt(p.values[hover], 3)}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Bars

export interface BarProps {
  labels: string[]
  values: number[]
  colors?: string[]
  band?: number // ± band drawn as a shaded region (e.g. ACF significance)
  refs?: RefLine[]
  height?: number
  yDomain?: [number, number]
  yFormat?: (v: number) => string
  compact?: boolean
  ariaLabel: string
  showValues?: boolean
}

export function BarChart(p: BarProps) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const fill = useContext(FillHeight)
  const H = p.compact && fill ? fill : (p.height ?? 200)
  const [hover, setHover] = useState<number | null>(null)
  const lo = Math.min(0, ...p.values, ...(p.band ? [-p.band] : []), ...(p.refs ?? []).map((r) => r.y ?? 0))
  const hi = Math.max(0, ...p.values, ...(p.band ? [p.band] : []), ...(p.refs ?? []).map((r) => r.y ?? 0))
  const pad = (hi - lo) * 0.1 || 1
  const yd: [number, number] = p.yDomain ?? [lo < 0 ? lo - pad : 0, hi + pad]
  const n = p.values.length
  const f = W > 0 ? makeFrame(W, H, [-0.5, n - 0.5], yd, !!p.compact, false) : null
  return (
    <div ref={ref} className="relative w-full" style={{ height: H }}>
      {f && (
        <svg width={W} height={H} role="img" aria-label={p.ariaLabel} onPointerLeave={() => setHover(null)}>
          {(() => {
            const yt = niceTicks(yd[0], yd[1], 4)
            return yt.map((v) => (
              <g key={v} fontSize={12} fill="var(--color-faint)">
                <line x1={f.m.l} x2={W - f.m.r} y1={f.sy(v)} y2={f.sy(v)} stroke="var(--color-line)" opacity={v === 0 ? 1 : 0.5} />
                <text x={f.m.l - 6} y={f.sy(v) + 4} textAnchor="end">
                  {p.yFormat ? p.yFormat(v) : fmt(v)}
                </text>
              </g>
            ))
          })()}
          {p.band !== undefined && <rect x={f.m.l} width={W - f.m.l - f.m.r} y={f.sy(p.band)} height={f.sy(-p.band) - f.sy(p.band)} fill="var(--color-muted)" opacity={0.1} />}
          {p.values.map((v, i) => {
            const cx = f.sx(i)
            const slot = (W - f.m.l - f.m.r) / n
            const bw = Math.max(2, Math.min(48, slot * 0.7))
            const y0 = f.sy(0)
            const y1 = f.sy(v)
            return (
              <g key={i} onPointerEnter={() => setHover(i)}>
                <rect x={cx - slot / 2} y={f.m.t} width={slot} height={H - f.m.t - f.m.b} fill="transparent" />
                <rect x={cx - bw / 2} y={Math.min(y0, y1)} width={bw} height={Math.max(1, Math.abs(y1 - y0))} rx={Math.min(4, bw / 4)} fill={p.colors?.[i] ?? 'var(--color-s1)'} opacity={hover === null || hover === i ? 0.9 : 0.55} />
                {p.showValues && (
                  <text x={cx} y={v >= 0 ? y1 - 5 : y1 + 14} textAnchor="middle" fontSize={12} fill="var(--color-ink)">
                    {p.yFormat ? p.yFormat(v) : fmt(v)}
                  </text>
                )}
                {(n <= 12 || i % Math.ceil(n / 12) === 0) && (
                  <text x={cx} y={H - f.m.b + 16} textAnchor="middle" fontSize={12} fill="var(--color-faint)">
                    {p.labels[i]}
                  </text>
                )}
              </g>
            )
          })}
          {(p.refs ?? []).map((r, i) =>
            r.y !== undefined ? (
              <g key={i}>
                <line x1={f.m.l} x2={W - f.m.r} y1={f.sy(r.y)} y2={f.sy(r.y)} stroke={r.color ?? 'var(--color-ink)'} strokeDasharray={r.dash ?? '4 4'} />
                {r.label && (
                  <text x={W - f.m.r - 2} y={f.sy(r.y) - 5} textAnchor="end" fontSize={12} fill="var(--color-muted)">
                    {r.label}
                  </text>
                )}
              </g>
            ) : null,
          )}
        </svg>
      )}
      {f && hover !== null && (
        <div className="pointer-events-none absolute top-1 right-1 rounded-lg border border-line bg-raised/95 px-2 py-1 text-[12px] text-ink">
          {p.labels[hover]}: {p.yFormat ? p.yFormat(p.values[hover]) : fmt(p.values[hover], 3)}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Scatter

export interface ScatterProps {
  x: number[]
  y: number[]
  color?: string
  highlight?: number
  highlightColor?: string
  height?: number
  xLabel?: string
  yLabel?: string
  refs?: RefLine[]
  diagonal?: boolean
  ariaLabel: string
}

export function Scatter(p: ScatterProps) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const H = p.height ?? 240
  const [hover, setHover] = useState<number | null>(null)
  const ex = extent([p.x])
  const ey = extent([p.y])
  const pad = (a: [number, number]) => [a[0] - (a[1] - a[0]) * 0.06, a[1] + (a[1] - a[0]) * 0.06] as [number, number]
  const f = W > 0 ? makeFrame(W, H, pad(ex), pad(ey), false, false) : null
  return (
    <div ref={ref} className="relative w-full" style={{ height: H }}>
      {f && (
        <svg
          width={W}
          height={H}
          role="img"
          aria-label={p.ariaLabel}
          onPointerMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
            const mx = e.clientX - r.left
            const my = e.clientY - r.top
            let best = -1
            let bd = 400
            for (let i = 0; i < p.x.length; i++) {
              const d = (f.sx(p.x[i]) - mx) ** 2 + (f.sy(p.y[i]) - my) ** 2
              if (d < bd) {
                bd = d
                best = i
              }
            }
            setHover(best >= 0 ? best : null)
          }}
          onPointerLeave={() => setHover(null)}
        >
          <Axes f={f} xLabel={p.xLabel} yLabel={p.yLabel} />
          {(p.refs ?? []).map((r, i) =>
            r.x !== undefined ? (
              <line key={i} x1={f.sx(r.x)} x2={f.sx(r.x)} y1={f.m.t} y2={H - f.m.b} stroke={r.color ?? 'var(--color-faint)'} strokeDasharray="4 4" />
            ) : (
              <line key={i} x1={f.m.l} x2={W - f.m.r} y1={f.sy(r.y!)} y2={f.sy(r.y!)} stroke={r.color ?? 'var(--color-faint)'} strokeDasharray="4 4" />
            ),
          )}
          {p.x.map((xv, i) =>
            i === p.highlight ? null : <circle key={i} cx={f.sx(xv)} cy={f.sy(p.y[i])} r={hover === i ? 5 : 3} fill={p.color ?? 'var(--color-s1)'} opacity={0.6} />,
          )}
          {p.highlight !== undefined && (
            <circle cx={f.sx(p.x[p.highlight])} cy={f.sy(p.y[p.highlight])} r={7} fill={p.highlightColor ?? 'var(--color-s2)'} stroke="var(--color-surface)" strokeWidth={2} />
          )}
        </svg>
      )}
      {f && hover !== null && (
        <div className="pointer-events-none absolute top-1 right-1 rounded-lg border border-line bg-raised/95 px-2 py-1 text-[12px] text-ink">
          {p.xLabel}: {fmt(p.x[hover])} · {p.yLabel}: {fmt(p.y[hover])}
        </div>
      )}
    </div>
  )
}

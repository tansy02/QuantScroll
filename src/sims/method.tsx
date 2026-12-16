import { overfitExperiment, leakageCV, momentumVsMR, type Scheme } from '../lib/experiments'
import { expectedMaxStdNormal, histogram, normCdf, spearman } from '../lib/stats'
import { BarChart, Histogram, LineChart, Scatter, fmt, useWidth } from '../components/charts/Chart'
import { defineSim, num, str } from './types'
import { C } from './foundations'
import { RNG, hashSeed } from '../lib/rng'
import { ar1 } from '../lib/processes'
import { momMRonReturns } from '../lib/experiments'

const pct = (v: number, d = 1) => (100 * v).toFixed(d) + '%'

// ---------------------------------------------------------------- Overfitting

export const overfitSim = defineSim({
  id: 'overfit',
  title: 'The best backtest out of N',
  model:
    'One simulated market with iid $N(0,1\\%)$ daily returns. $N$ random long/short strategies (position flips with probability 1/holding period each day). **No strategy has any edge by construction.** We pick the best in-sample Sharpe ratio and look at what it does afterwards. Expected best Sharpe under the null $\\approx E[\\max_{i\\le N} Z_i]/\\sqrt{\\text{years}}$, treating the strategies as independent. The default seed gives a typical draw; use New sample to see how widely the out-of-sample result varies.',
  seeded: true,
  heavy: true,
  defaultSeed: 7,
  params: [
    { key: 'N', label: 'Strategies tried N', kind: 'range', min: 1, max: 1000, step: 1, default: 200, log: true, format: (v) => String(Math.round(v)) },
    { key: 'isY', label: 'In-sample years', kind: 'range', min: 1, max: 10, step: 0.5, default: 3 },
    { key: 'oosY', label: 'Out-of-sample years', kind: 'range', min: 1, max: 5, step: 0.5, default: 2 },
    { key: 'hold', label: 'Average holding period (days)', kind: 'range', min: 2, max: 50, step: 1, default: 10 },
  ],
  compute(p, seed) {
    const N = Math.max(1, Math.round(num(p, 'N'))), isY = num(p, 'isY'), oosY = num(p, 'oosY')
    const r = overfitExperiment(seed, N, isY, oosY, num(p, 'hold'))
    const lo = Math.min(...r.isSR) - 0.2, hi = Math.max(...r.isSR) + 0.2
    const h = histogram(r.isSR, lo, hi, Math.min(40, Math.max(8, Math.round(N / 5))))
    const emax = expectedMaxStdNormal(N) / Math.sqrt(isY)
    const best = r.isSR[r.best]
    const pOne = 1 - normCdf(best * Math.sqrt(isY))
    return { ...r, h, emax, N, isY, rho: N > 2 ? spearman(r.isSR, r.oosSR) : NaN, pOne, bonf: Math.min(1, pOne * N), passed: r.isSR.filter((v) => v > 1).length }
  },
  View({ r, compact }) {
    const t = Array.from({ length: r.bestCurve.length }, (_, i) => i / 252)
    return (
      <div className="space-y-4">
        <LineChart
          ariaLabel="Equity curve of the best in-sample strategy"
          series={[{ y: Array.from(r.bestCurve, (v) => v * 100), x: t, color: C.s2, label: 'Best in-sample strategy (cumulative %)' }]}
          refs={[{ x: r.splitIndex / 252, color: C.ink, label: 'out-of-sample →' }, { y: 0, color: C.faint }]}
          compact={compact}
          xLabel="years"
          height={compact ? 160 : 210}
        />
        {!compact && r.N > 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-[13px] text-muted">In-sample Sharpe of all {r.N} strategies</div>
              <Histogram ariaLabel="Distribution of in-sample Sharpe ratios" edges={r.h.edges} values={r.h.counts} barLabel="Strategies" refs={[{ x: r.emax, color: C.s4, label: 'E[max] under null' }]} xLabel="in-sample SR" height={180} />
            </div>
            <div>
              <div className="mb-1 text-[13px] text-muted">In-sample vs. out-of-sample Sharpe (best in orange)</div>
              <Scatter ariaLabel="In-sample versus out-of-sample Sharpe ratio" x={r.isSR} y={r.oosSR} highlight={r.best} xLabel="IS SR" yLabel="OOS SR" refs={[{ y: 0 }, { x: 0 }]} height={200} />
            </div>
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: 'Best in-sample Sharpe', value: fmt(r.isSR[r.best], 2), theory: fmt(r.emax, 2) + ' expected' },
    { label: 'Same strategy, out-of-sample', value: fmt(r.oosSR[r.best], 2), theory: '0 (no edge)' },
    { label: 'Strategies with IS Sharpe > 1', value: String(r.passed) },
    { label: 'Rank corr. IS vs OOS', value: fmt(r.rho, 2), theory: '0' },
    { label: 'Best: naive p / Bonferroni p', value: `${fmt(r.pOne, 3)} / ${fmt(r.bonf, 2)}` },
  ],
})

// ---------------------------------------------------------------- Leakage in cross-validation

const SCHEMES: { id: Scheme; label: string }[] = [
  { id: 'shuffled', label: 'Shuffled K-fold' },
  { id: 'blocked', label: 'Blocked K-fold' },
  { id: 'purged', label: 'Purged + embargo' },
  { id: 'walkforward', label: 'Walk-forward' },
]

function Layout({ roles }: { roles: Uint8Array }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const n = roles.length
  const runs: { a: number; b: number; r: number }[] = []
  let a = 0
  for (let i = 1; i <= n; i++) if (i === n || roles[i] !== roles[a]) { runs.push({ a, b: i, r: roles[a] }); a = i }
  const col = ['var(--color-s1)', 'var(--color-s2)', 'var(--color-s8)', 'var(--color-line)']
  return (
    <div ref={ref}>
      {W > 0 && (
        <svg width={W} height={22} role="img" aria-label="Train, test and purged samples along time">
          {runs.map((u, i) => (
            <rect key={i} x={(u.a / n) * W} width={Math.max(1, ((u.b - u.a) / n) * W)} y={2} height={18} fill={col[u.r]} opacity={u.r === 3 ? 0.5 : 0.9} />
          ))}
        </svg>
      )}
    </div>
  )
}

export const leakageSim = defineSim({
  id: 'leakage',
  title: 'Cross-validation leakage on a zero-signal dataset',
  model:
    'Returns $r_t$ iid $N(0,1)$: **nothing is predictable**. Label $y_t=\\mathrm{sign}(r_{t+1}+\\dots+r_{t+h})$ (overlapping windows when $h>1$). Two features are AR(1) with persistence $\\phi$ and independent of returns. A $k$-nearest-neighbour classifier is scored under four validation schemes, averaged over 4 independent datasets; honest accuracy is 50%. Purging removes training samples whose label window overlaps the test labels; the embargo removes a further gap after each test block.',
  seeded: true,
  heavy: true,
  params: [
    { key: 'h', label: 'Label horizon h (days)', kind: 'range', min: 1, max: 20, step: 1, default: 10 },
    { key: 'phi', label: 'Feature persistence φ', kind: 'range', min: 0, max: 0.995, step: 0.005, default: 0.99 },
    { key: 'k', label: 'Neighbours k', kind: 'range', min: 1, max: 15, step: 2, default: 5 },
    { key: 'embargo', label: 'Embargo (samples)', kind: 'range', min: 0, max: 30, step: 1, default: 10 },
    { key: 'n', label: 'Samples', kind: 'range', min: 300, max: 1000, step: 100, default: 600 },
    { key: 'show', label: 'Show fold layout for', kind: 'select', options: SCHEMES.map((s) => ({ value: s.id, label: s.label })), default: 'purged' },
  ],
  compute(p, seed) {
    // average over 4 independent datasets: overlapping labels make a single run's accuracy very noisy
    const R = 4
    const runs = Array.from({ length: R }, (_, i) => leakageCV(hashSeed(seed, i), num(p, 'n'), num(p, 'h'), num(p, 'phi'), num(p, 'k'), num(p, 'embargo')))
    const accuracy = {} as Record<Scheme, number>
    for (const s of SCHEMES) accuracy[s.id] = runs.reduce((a, r) => a + r.accuracy[s.id], 0) / R
    return { accuracy, layout: runs[0].layout, R }
  },
  View({ r, p, compact }) {
    const vals = SCHEMES.map((s) => r.accuracy[s.id])
    return (
      <div className="space-y-3">
        <BarChart
          ariaLabel="Estimated accuracy under each validation scheme"
          labels={compact ? ['Shuffled', 'Blocked', 'Purged', 'Walk-fwd'] : SCHEMES.map((s) => s.label)}
          values={vals}
          colors={[C.s2, C.s1, C.s3, C.s3]}
          refs={[{ y: 0.5, color: C.ink, label: 'no skill (50%)' }]}
          yDomain={[0, 1]}
          yFormat={(v) => (100 * v).toFixed(0) + '%'}
          showValues
          height={compact ? 160 : 210}
        />
        {!compact && (
          <div>
            <div className="mb-1 flex flex-wrap gap-x-4 text-[13px] text-muted">
              <span>Fold 2 of “{SCHEMES.find((s) => s.id === str(p, 'show'))?.label}”:</span>
              <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-s1" />train</span>
              <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-s2" />test</span>
              <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-s8" />purged / embargoed</span>
              <span className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-line" />unused</span>
            </div>
            <Layout roles={r.layout[str(p, 'show') as Scheme]} />
            <div className="mt-1 flex justify-between text-[12px] text-faint"><span>t = 0</span><span>time →</span></div>
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    ...SCHEMES.map((s) => ({ label: s.label, value: pct(r.accuracy[s.id]), tone: (r.accuracy[s.id] > 0.58 ? 'bad' : 'neutral') as 'bad' | 'neutral' })),
    { label: 'Leakage premium (shuffled − walk-forward)', value: fmt(100 * (r.accuracy.shuffled - r.accuracy.walkforward), 1) + ' pts' },
  ],
})

// ---------------------------------------------------------------- Momentum vs mean reversion

export const momMRSim = defineSim({
  id: 'mom-mr',
  title: 'Momentum vs. mean reversion depends on the data',
  model:
    'Daily returns follow AR(1), $r_t=\\phi r_{t-1}+\\sqrt{1-\\phi^2}\\,\\sigma\\varepsilon_t$ with $\\sigma=1\\%$: $\\phi>0$ is persistence (momentum), $\\phi<0$ is reversal, $\\phi=0$ is a random walk in prices. Momentum holds $\\mathrm{sign}$(last $k$-day return); mean reversion holds the opposite. Cost is charged per unit of position change. Ten simulated years.',
  seeded: true,
  params: [
    { key: 'phi', label: 'Return autocorrelation φ', kind: 'range', min: -0.3, max: 0.3, step: 0.01, default: 0.05 },
    { key: 'k', label: 'Lookback k (days)', kind: 'range', min: 1, max: 20, step: 1, default: 1 },
    { key: 'cost', label: 'Cost per unit traded (bps)', kind: 'range', min: 0, max: 10, step: 0.5, default: 1 },
  ],
  compute(p, seed) {
    const phi = num(p, 'phi'), k = num(p, 'k'), c = num(p, 'cost')
    const r = momentumVsMR(seed, phi, k, c)
    const rng = new RNG(seed)
    const ret = ar1(rng, 2520, phi, 0.01 * Math.sqrt(1 - phi * phi))
    const ks = Array.from({ length: 20 }, (_, i) => i + 1)
    const grid = ks.map((kk) => momMRonReturns(ret, kk, c))
    const th = ((phi * Math.sqrt(2 / Math.PI)) / Math.sqrt(1 - (2 * phi * phi) / Math.PI)) * Math.sqrt(252)
    return { ...r, ks, gm: grid.map((g) => g.srMom), gr: grid.map((g) => g.srMr), th, k, g1: momMRonReturns(ret, 1, 0).srMom }
  },
  View({ r, compact }) {
    const t = Array.from({ length: r.mom.length }, (_, i) => i / 252)
    return (
      <div className="space-y-4">
        <LineChart
          ariaLabel="Cumulative returns of momentum and mean reversion"
          series={[
            { y: Array.from(r.mom, (v) => v * 100), x: t, color: C.s1, label: 'Momentum (%)' },
            { y: Array.from(r.mr, (v) => v * 100), x: t, color: C.s2, label: 'Mean reversion (%)' },
          ]}
          refs={[{ y: 0, color: C.faint }]}
          compact={compact}
          xLabel="years"
          height={compact ? 160 : 220}
        />
        {!compact && (
          <div>
            <div className="mb-1 text-[13px] text-muted">Net Sharpe vs. lookback on the same returns</div>
            <LineChart ariaLabel="Net Sharpe ratio versus lookback" series={[{ y: r.gm, x: r.ks, color: C.s1, label: 'Momentum' }, { y: r.gr, x: r.ks, color: C.s2, label: 'Mean reversion' }]} refs={[{ y: 0, color: C.faint }, { x: r.k, color: C.ink }]} xLabel="lookback k" height={170} />
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: 'Momentum net Sharpe', value: fmt(r.srMom, 2), tone: r.srMom > 0 ? 'good' : 'bad' },
    { label: 'Mean-reversion net Sharpe', value: fmt(r.srMr, 2), tone: r.srMr > 0 ? 'good' : 'bad' },
    { label: 'Gross momentum Sharpe, k = 1', value: fmt(r.g1, 2), theory: fmt(r.th, 2), hint: 'φ√(2/π)/√(1−2φ²/π)·√252 under AR(1) with Gaussian shocks' },
  ],
})

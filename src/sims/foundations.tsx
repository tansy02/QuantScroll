import { RNG } from '../lib/rng'
import { randomWalk, gbm } from '../lib/processes'
import { arcsineCdf, histogram, ksDistance, mean, normCdf, normPdf, skewness, std, linspace } from '../lib/stats'
import { breakEvenWinRate, expectancy } from '../lib/finance'
import { Histogram, LineChart, fmt, type LineSeries } from '../components/charts/Chart'
import { bool, defineSim, num, str } from './types'

export const C = {
  s1: 'var(--color-s1)',
  s2: 'var(--color-s2)',
  s3: 'var(--color-s3)',
  s4: 'var(--color-s4)',
  s5: 'var(--color-s5)',
  s6: 'var(--color-s6)',
  s7: 'var(--color-s7)',
  s8: 'var(--color-s8)',
  ink: 'var(--color-ink)',
  muted: 'var(--color-muted)',
  faint: 'var(--color-faint)',
}

const pct = (v: number, d = 1) => (100 * v).toFixed(d) + '%'

// ---------------------------------------------------------------- Random walk & √t

export const randomWalkSim = defineSim({
  id: 'random-walk',
  title: 'Random walk: spread grows like √t',
  model:
    'Arithmetic random walk $S_k = \\mu k + \\sigma\\sum_{i=1}^{k}\\varepsilon_i$ with $\\varepsilon_i \\overset{iid}{\\sim} N(0,1)$, $S_0=0$. Thin lines are individual sample paths; dashed lines are the theoretical mean and $\\pm1, \\pm2$ standard-deviation envelopes $\\mu k \\pm c\\,\\sigma\\sqrt{k}$.',
  seeded: true,
  params: [
    { key: 'n', label: 'Steps', kind: 'range', min: 50, max: 1000, step: 10, default: 250 },
    { key: 'sigma', label: 'Step volatility σ', kind: 'range', min: 0.5, max: 2, step: 0.1, default: 1 },
    { key: 'paths', label: 'Sample paths', kind: 'range', min: 2, max: 1000, step: 1, default: 400 },
    { key: 'drift', label: 'Drift μ per step', kind: 'range', min: -0.2, max: 0.2, step: 0.01, default: 0 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const n = num(p, 'n'), sigma = num(p, 'sigma'), M = num(p, 'paths'), mu = num(p, 'drift')
    const paths = Array.from({ length: M }, () => randomWalk(rng, n, sigma, mu))
    const k = Array.from({ length: n + 1 }, (_, i) => i)
    const m = k.map((i) => mu * i)
    const sd = k.map((i) => sigma * Math.sqrt(i))
    const emp = k.map((i) => std(paths.map((pp) => pp[i] - mu * i), 1))
    const ends = paths.map((pp) => pp[n])
    const outside = ends.filter((e) => Math.abs(e - mu * n) > 2 * sigma * Math.sqrt(n)).length / M
    return { paths, m, sd, emp, outside, endSd: std(ends), n, sigma, half: Math.floor(n / 4) }
  },
  View({ r, compact }) {
    const shown = r.paths.slice(0, compact ? 24 : 80)
    const series: LineSeries[] = shown.map((y) => ({ y, color: C.s1, width: 1, opacity: compact ? 0.35 : 0.28 }))
    series.push({ y: r.m, color: C.s4, width: 2, label: 'Theoretical mean μk' })
    series.push({ y: r.m.map((v, i) => v + 2 * r.sd[i]), color: C.s2, width: 2, dash: '6 4', label: '±2σ√k envelope' })
    series.push({ y: r.m.map((v, i) => v - 2 * r.sd[i]), color: C.s2, width: 2, dash: '6 4' })
    series.push({ y: r.m.map((v, i) => v + r.sd[i]), color: C.s2, width: 1.25, dash: '2 3', opacity: 0.8 })
    series.push({ y: r.m.map((v, i) => v - r.sd[i]), color: C.s2, width: 1.25, dash: '2 3', opacity: 0.8 })
    return (
      <div className="space-y-4">
        <LineChart ariaLabel="Random walk sample paths with square-root-of-time envelopes" series={series} compact={compact} xLabel="step k" height={compact ? 160 : 250} />
        {!compact && (
          <div>
            <div className="mb-1 text-[13px] text-muted">Cross-sectional standard deviation across paths vs. theory</div>
            <LineChart
              ariaLabel="Empirical standard deviation versus sigma root k"
              series={[
                { y: r.emp, color: C.s1, label: 'Sample SD across paths' },
                { y: r.sd, color: C.s4, dash: '6 4', label: 'Theory σ√k' },
              ]}
              xLabel="step k"
              height={170}
            />
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: `SD of S at k = ${r.n}`, value: fmt(r.endSd, 2), theory: fmt(r.sigma * Math.sqrt(r.n), 2) },
    { label: 'SD(k = n) / SD(k = n/4)', value: fmt(r.emp[r.n] / r.emp[r.half], 2), theory: '2.00', hint: '4× the time ⇒ 2× the spread' },
    { label: 'Paths outside ±2σ√n', value: pct(r.outside), theory: '4.6%' },
  ],
})

// ---------------------------------------------------------------- Arcsine law

export const arcsineSim = defineSim({
  id: 'arcsine',
  title: 'The arcsine law: driftless walks look trending',
  model:
    'Driftless Gaussian random walk, $n$ steps, many independent paths. For each path we record the fraction of time it spends above zero. Theory (Lévy/Sparre Andersen arcsine law): as $n\\to\\infty$ that fraction has CDF $F(x)=\\tfrac{2}{\\pi}\\arcsin\\sqrt{x}$, a U-shaped density.',
  seeded: true,
  heavy: true,
  params: [
    { key: 'n', label: 'Steps per path', kind: 'range', min: 100, max: 2000, step: 50, default: 500 },
    { key: 'M', label: 'Number of paths', kind: 'range', min: 200, max: 5000, step: 100, default: 2000 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const n = num(p, 'n'), M = num(p, 'M')
    const frac = new Float64Array(M)
    const examples: Float64Array[] = []
    for (let j = 0; j < M; j++) {
      let s = 0
      let pos = 0
      const keep = j < 6 ? new Float64Array(n + 1) : null
      for (let i = 1; i <= n; i++) {
        s += rng.normal()
        if (s > 0) pos++
        if (keep) keep[i] = s
      }
      frac[j] = pos / n
      if (keep) examples.push(keep)
    }
    const h = histogram(frac, 0, 1, 20)
    const w = 0.05
    const theory = h.edges.slice(0, -1).map((a) => (arcsineCdf(a + w) - arcsineCdf(a)) / w)
    const extreme = Array.from(frac).filter((f) => f < 0.1 || f > 0.9).length / M
    const middle = Array.from(frac).filter((f) => f >= 0.4 && f <= 0.6).length / M
    return { h, theory, extreme, middle, examples, n }
  },
  View({ r, compact }) {
    const centers = r.h.edges.slice(0, -1).map((a) => a + 0.025)
    return (
      <div className="space-y-4">
        <Histogram
          ariaLabel="Histogram of fraction of time positive, with arcsine density"
          edges={r.h.edges}
          values={r.h.density}
          barLabel="Simulated paths"
          curve={[{ x: centers, y: r.theory, color: C.s4, label: 'Arcsine law (bin average)' }]}
          xLabel="fraction of time above zero"
          compact={compact}
          height={compact ? 160 : 220}
          highlight={(a, b) => b <= 0.1001 || a >= 0.8999}
          highlightColor={C.s2}
        />
        {!compact && (
          <div>
            <div className="mb-1 text-[13px] text-muted">Six of the paths. None has drift, yet most look like a trend.</div>
            <LineChart ariaLabel="Six example random walk paths" series={r.examples.map((y, i) => ({ y, color: [C.s1, C.s2, C.s3, C.s4, C.s5, C.s7][i], width: 1.5, opacity: 0.9 }))} refs={[{ y: 0, color: C.faint }]} xLabel="step" height={180} />
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: 'Paths positive < 10% or > 90% of the time', value: pct(r.extreme), theory: '41.0%' },
    { label: 'Paths positive 40–60% of the time', value: pct(r.middle), theory: pct(arcsineCdf(0.6) - arcsineCdf(0.4)) },
  ],
})

// ---------------------------------------------------------------- GBM volatility drag

export const gbmSim = defineSim({
  id: 'gbm',
  title: 'Geometric Brownian motion: mean vs median',
  model:
    'GBM $dS_t = \\mu S_t\\,dt + \\sigma S_t\\,dW_t$, $S_0=1$, simulated monthly with the exact log-normal transition (no discretisation error). Theory: $E[S_t]=e^{\\mu t}$ but $\\operatorname{median}(S_t)=e^{(\\mu-\\sigma^2/2)t}$.',
  seeded: true,
  heavy: true,
  params: [
    { key: 'mu', label: 'Drift μ (per year)', kind: 'range', min: -0.1, max: 0.3, step: 0.01, default: 0.08 },
    { key: 'sigma', label: 'Volatility σ (per year)', kind: 'range', min: 0.05, max: 1, step: 0.01, default: 0.45 },
    { key: 'T', label: 'Horizon (years)', kind: 'range', min: 1, max: 30, step: 1, default: 20 },
    { key: 'paths', label: 'Sample paths', kind: 'range', min: 20, max: 3000, step: 20, default: 1000 },
    { key: 'log', label: 'Log scale', kind: 'toggle', default: true },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const mu = num(p, 'mu'), sigma = num(p, 'sigma'), T = num(p, 'T'), M = num(p, 'paths')
    const n = 12 * T
    const dt = 1 / 12
    const paths = Array.from({ length: M }, () => gbm(rng, n, dt, mu, sigma, 1))
    const t = Array.from({ length: n + 1 }, (_, i) => i * dt)
    const thMean = t.map((x) => Math.exp(mu * x))
    const thMed = t.map((x) => Math.exp((mu - (sigma * sigma) / 2) * x))
    const empMean = t.map((_, i) => mean(paths.map((pp) => pp[i])))
    const empMed = t.map((_, i) => {
      const v = paths.map((pp) => pp[i]).sort((a, b) => a - b)
      return v[Math.floor(v.length / 2)]
    })
    const ends = paths.map((pp) => pp[n])
    return {
      paths, t, thMean, thMed, empMean, empMed, mu, sigma, T,
      belowStart: ends.filter((e) => e < 1).length / M,
      belowMean: ends.filter((e) => e < Math.exp(mu * T)).length / M,
    }
  },
  View({ r, p, compact }) {
    const logY = bool(p, 'log')
    const series: LineSeries[] = r.paths.slice(0, compact ? 30 : 60).map((y) => ({ y, x: r.t, color: C.s1, width: 1, opacity: 0.22 }))
    series.push({ y: r.thMean, x: r.t, color: C.s4, width: 2.25, label: 'Theory mean e^{μt}' })
    series.push({ y: r.empMean, x: r.t, color: C.s4, width: 1.75, dash: '5 4', label: 'Sample mean' })
    series.push({ y: r.thMed, x: r.t, color: C.s3, width: 2.25, label: 'Theory median e^{(μ−σ²/2)t}' })
    series.push({ y: r.empMed, x: r.t, color: C.s3, width: 1.75, dash: '5 4', label: 'Sample median' })
    return <LineChart ariaLabel="GBM sample paths with mean and median" series={series} logY={logY} compact={compact} xLabel="years" height={compact ? 160 : 280} refs={[{ y: 1, color: C.faint, label: 'S₀' }]} />
  },
  readouts: (r) => {
    const g = r.mu - (r.sigma * r.sigma) / 2
    return [
      { label: 'Median growth rate μ − σ²/2', value: pct(g, 2) + '/yr', tone: g < 0 ? 'bad' : 'good' },
      { label: `P(S_T < S₀) after ${r.T}y`, value: pct(r.belowStart), theory: pct(normCdf((-g * Math.sqrt(r.T)) / r.sigma)) },
      { label: 'P(S_T < E[S_T])', value: pct(r.belowMean), theory: pct(normCdf((r.sigma * Math.sqrt(r.T)) / 2)) },
      { label: 'Sample mean at T', value: fmt(r.empMean[r.empMean.length - 1], 2), theory: fmt(r.thMean[r.thMean.length - 1], 2), hint: 'The sample mean is dominated by a few extreme paths and converges slowly' },
    ]
  },
})

// ---------------------------------------------------------------- Win rate vs payoff

export const expectancySim = defineSim({
  id: 'expectancy',
  title: 'Win rate vs. payoff',
  model:
    'Each trade wins $W$ with probability $p$ and otherwise loses $L$ (or, with fat-tailed losses, an exponential loss with mean $L$), minus a cost $c$ per trade; trades are iid. Expectancy $E=pW-(1-p)L-c$; equity after $k$ trades has mean $kE$.',
  seeded: true,
  params: [
    { key: 'p', label: 'Win rate p', kind: 'range', min: 0.3, max: 0.95, step: 0.01, default: 0.7, format: (v) => pct(v, 0) },
    { key: 'W', label: 'Average win W', kind: 'range', min: 0.1, max: 5, step: 0.1, default: 1 },
    { key: 'L', label: 'Average loss L', kind: 'range', min: 0.1, max: 10, step: 0.1, default: 3 },
    { key: 'c', label: 'Cost per trade c', kind: 'range', min: 0, max: 0.5, step: 0.01, default: 0.05 },
    { key: 'N', label: 'Trades', kind: 'range', min: 50, max: 1000, step: 50, default: 300 },
    { key: 'tail', label: 'Loss distribution', kind: 'select', options: [{ value: 'fixed', label: 'Fixed L' }, { value: 'exp', label: 'Fat-tailed (exponential)' }], default: 'fixed' },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const pw = num(p, 'p'), W = num(p, 'W'), L = num(p, 'L'), c = num(p, 'c'), N = num(p, 'N')
    const fat = str(p, 'tail') === 'exp'
    const M = 30
    let wins = 0
    let total = 0
    const paths = Array.from({ length: M }, () => {
      const e = new Float64Array(N + 1)
      for (let i = 1; i <= N; i++) {
        const win = rng.uniform() < pw
        if (win) wins++
        const x = (win ? W : -(fat ? rng.exponential(1 / L) : L)) - c
        total += x
        e[i] = e[i - 1] + x
      }
      return e
    })
    const E = expectancy(pw, W, L, c)
    return { paths, E, pStar: breakEvenWinRate(W, L, c), winRate: wins / (M * N), perTrade: total / (M * N), profitable: paths.filter((e) => e[N] > 0).length / M, N, sd: Math.sqrt(pw * (1 - pw)) * (W + L) }
  },
  View({ r, compact }) {
    const series: LineSeries[] = r.paths.map((y) => ({ y, color: C.s1, width: 1, opacity: 0.35 }))
    series.push({ y: Array.from({ length: r.N + 1 }, (_, k) => k * r.E), color: C.s4, width: 2.25, label: 'Expected equity kE' })
    return <LineChart ariaLabel="Equity curves for a strategy with given win rate and payoff" series={series} compact={compact} xLabel="trade" refs={[{ y: 0, color: C.faint }]} height={compact ? 160 : 250} />
  },
  readouts: (r, p) => [
    { label: 'Expectancy per trade', value: fmt(r.perTrade, 3), theory: fmt(r.E, 3), tone: r.E < 0 ? 'bad' : 'good' },
    { label: 'Break-even win rate p*', value: pct(r.pStar), tone: num(p, 'p') < r.pStar ? 'bad' : 'good' },
    { label: 'Realised win rate', value: pct(r.winRate) },
    { label: `Paths profitable after ${r.N} trades`, value: pct(r.profitable, 0), theory: str(p, 'tail') === 'fixed' ? pct(normCdf((r.E * Math.sqrt(r.N)) / r.sd), 0) : undefined },
  ],
})

// ---------------------------------------------------------------- CLT / LLN

type Dist = 'normal' | 'uniform' | 'exp' | 't3' | 'cauchy'
const DIST: Record<Dist, { mu: number; sd: number; skew: number; draw: (g: RNG) => number }> = {
  normal: { mu: 0, sd: 1, skew: 0, draw: (g) => g.normal() },
  uniform: { mu: 0.5, sd: Math.sqrt(1 / 12), skew: 0, draw: (g) => g.uniform() },
  exp: { mu: 1, sd: 1, skew: 2, draw: (g) => g.exponential(1) },
  t3: { mu: 0, sd: Math.sqrt(3), skew: 0, draw: (g) => g.studentT(3) },
  cauchy: { mu: NaN, sd: NaN, skew: NaN, draw: (g) => g.cauchy() },
}

export const cltSim = defineSim({
  id: 'clt',
  title: 'Central limit theorem (and when it fails)',
  model:
    'Draw $M$ samples of size $n$ from the chosen distribution and standardise each sample mean, $Z=(\\bar X_n-\\mu)/(\\sigma/\\sqrt n)$. The CLT says $Z\\Rightarrow N(0,1)$ when $\\sigma^2<\\infty$. The Cauchy distribution has no mean: its sample mean is again standard Cauchy for every $n$, so we plot $\\bar X_n$ itself.',
  seeded: true,
  heavy: true,
  params: [
    { key: 'dist', label: 'Underlying distribution', kind: 'select', options: [{ value: 'normal', label: 'Normal' }, { value: 'uniform', label: 'Uniform' }, { value: 'exp', label: 'Exponential (skewed)' }, { value: 't3', label: 'Student-t, 3 df' }, { value: 'cauchy', label: 'Cauchy' }], default: 'exp' },
    { key: 'n', label: 'Sample size n', kind: 'range', min: 1, max: 1000, step: 1, default: 5, log: true, format: (v) => String(Math.round(v)) },
    { key: 'M', label: 'Number of samples', kind: 'range', min: 500, max: 5000, step: 500, default: 3000 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const d = DIST[str(p, 'dist') as Dist]
    const cauchy = str(p, 'dist') === 'cauchy'
    const n = Math.max(1, Math.round(num(p, 'n'))), M = num(p, 'M')
    const z = new Float64Array(M)
    for (let j = 0; j < M; j++) {
      let s = 0
      for (let i = 0; i < n; i++) s += d.draw(rng)
      const xb = s / n
      z[j] = cauchy ? xb : (xb - d.mu) / (d.sd / Math.sqrt(n))
    }
    const h = histogram(z, -4, 4, 40)
    const xs = linspace(-4, 4, 161)
    const run = new Float64Array(2000)
    let s = 0
    for (let k = 0; k < 2000; k++) {
      s += d.draw(rng)
      run[k] = s / (k + 1)
    }
    const tail = Array.from(z).filter((v) => Math.abs(v) > 3).length / M
    return { h, xs, z, n, cauchy, d, run, tail, ks: ksDistance(z, (v) => normCdf(v)), skew: skewness(z) }
  },
  View({ r, compact }) {
    const curves = [{ x: r.xs, y: r.xs.map((x) => normPdf(x)), color: C.s4, label: 'N(0,1)' }]
    if (r.cauchy) curves.push({ x: r.xs, y: r.xs.map((x) => 1 / (Math.PI * (1 + x * x))), color: C.s2, label: 'Cauchy(0,1)' })
    const k = Array.from({ length: r.run.length }, (_, i) => i + 1)
    return (
      <div className="space-y-4">
        <Histogram ariaLabel="Histogram of standardised sample means" edges={r.h.edges} values={r.h.density} barLabel={r.cauchy ? 'Sample means' : 'Standardised sample means'} curve={curves} compact={compact} xLabel={r.cauchy ? 'sample mean' : 'Z'} height={compact ? 160 : 220} />
        {!compact && (
          <div>
            <div className="mb-1 text-[13px] text-muted">Law of large numbers: running mean of one long sample{r.cauchy ? ' (never settles)' : ' with ±2σ/√k band'}</div>
            <LineChart
              ariaLabel="Running mean of one sample"
              series={[{ y: r.run, x: k, color: C.s1, label: 'Running mean' }]}
              bands={r.cauchy ? [] : [{ x: k, lower: k.map((i) => r.d.mu - (2 * r.d.sd) / Math.sqrt(i)), upper: k.map((i) => r.d.mu + (2 * r.d.sd) / Math.sqrt(i)), color: C.s4, opacity: 0.16 }]}
              refs={r.cauchy ? [] : [{ y: r.d.mu, color: C.s4, label: 'μ' }]}
              yDomain={r.cauchy ? undefined : [r.d.mu - 1.2 * r.d.sd, r.d.mu + 1.2 * r.d.sd]}
              xLabel="k"
              height={160}
            />
          </div>
        )}
      </div>
    )
  },
  readouts: (r) =>
    r.cauchy
      ? [
          { label: 'P(|X̄| > 3)', value: pct(r.tail), theory: pct(1 - (2 / Math.PI) * Math.atan(3)) + ' for every n' },
          { label: 'KS distance to N(0,1)', value: fmt(r.ks, 3), tone: 'bad' },
        ]
      : [
          { label: 'Skewness of Z', value: fmt(r.skew, 2), theory: fmt(r.d.skew / Math.sqrt(r.n), 2) },
          { label: 'P(|Z| > 3)', value: pct(r.tail, 2), theory: '0.27%' },
          { label: 'KS distance to N(0,1)', value: fmt(r.ks, 3), tone: r.ks < 0.03 ? 'good' : 'neutral' },
        ],
})

// ---------------------------------------------------------------- Sharpe significance

export const sharpeSim = defineSim({
  id: 'sharpe-sig',
  title: 'How noisy is a backtest Sharpe ratio?',
  model:
    'Daily returns iid $N(\\mu,\\sigma^2)$ with true annualised Sharpe $SR=\\mu/\\sigma\\cdot\\sqrt{252}$. Each "backtest" uses $T=252\\times$years days. We sample the sufficient statistics exactly ($\\bar r\\sim N(\\mu,\\sigma^2/T)$, $(T-1)s^2/\\sigma^2\\sim\\chi^2_{T-1}$), which is equivalent to simulating every day. Grey curve: the same experiment for a strategy with **zero** true Sharpe.',
  seeded: true,
  params: [
    { key: 'sr', label: 'True annual Sharpe', kind: 'range', min: -0.5, max: 2, step: 0.05, default: 0.5 },
    { key: 'years', label: 'Backtest length (years)', kind: 'range', min: 1, max: 30, step: 1, default: 5 },
    { key: 'M', label: 'Simulated backtests', kind: 'range', min: 500, max: 5000, step: 500, default: 3000 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const sr = num(p, 'sr'), years = num(p, 'years'), M = num(p, 'M')
    const T = Math.round(252 * years)
    const draw = (srTrue: number) => {
      const mu = srTrue / Math.sqrt(252)
      const out = new Float64Array(M)
      for (let j = 0; j < M; j++) {
        const m = mu + rng.normal() / Math.sqrt(T)
        const s = Math.sqrt(rng.chiSquare(T - 1) / (T - 1))
        out[j] = (m / s) * Math.sqrt(252)
      }
      return out
    }
    const est = draw(sr)
    const nul = draw(0)
    const se = Math.sqrt((1 + (sr * sr) / 504) / years)
    const se0 = Math.sqrt(1 / years)
    const lo = Math.min(sr - 4 * se, -4 * se0)
    const hi = Math.max(sr + 4 * se, 4 * se0)
    const h = histogram(est, lo, hi, 40)
    const xs = linspace(lo, hi, 200)
    return {
      h, xs, sr, years, se, se0,
      negFrac: Array.from(est).filter((v) => v < 0).length / M,
      nullAbove1: Array.from(nul).filter((v) => v > 1).length / M,
      sd: std(est),
    }
  },
  View({ r, compact }) {
    return (
      <Histogram
        ariaLabel="Distribution of realised Sharpe ratios"
        edges={r.h.edges}
        values={r.h.density}
        barLabel={`Realised SR, true SR = ${fmt(r.sr, 2)}`}
        curve={[
          { x: r.xs, y: r.xs.map((x) => normPdf(x, r.sr, r.se)), color: C.s4, label: 'Normal approx.' },
          { x: r.xs, y: r.xs.map((x) => normPdf(x, 0, r.se0)), color: C.muted, dash: '5 4', label: 'Zero-skill strategy' },
        ]}
        refs={[{ x: r.sr, color: C.s4, label: 'true SR' }, { x: 0, color: C.faint }]}
        xLabel="annualised Sharpe"
        compact={compact}
        height={compact ? 160 : 230}
      />
    )
  },
  readouts: (r) => {
    const t = r.sr * Math.sqrt(r.years)
    return [
      { label: 'Std. error of annual SR', value: fmt(r.sd, 3), theory: fmt(r.se, 3) },
      { label: 'P(realised SR < 0)', value: pct(r.negFrac), theory: pct(normCdf(-r.sr / r.se)) },
      { label: 't-stat ≈ SR·√years', value: fmt(t, 2), tone: t > 2 ? 'good' : 'bad' },
      { label: 'Years needed for t = 2', value: r.sr > 0 ? fmt((2 / r.sr) ** 2, 1) : '∞' },
      { label: 'Zero-skill backtests with SR > 1', value: pct(r.nullAbove1), theory: pct(1 - normCdf(1 / r.se0)) },
    ]
  },
})

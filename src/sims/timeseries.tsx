import { RNG, hashSeed } from '../lib/rng'
import { fitOU, garch, garchKurtosis, hmmFilterSmooth, kalmanHedge, ouMoments, ouPath, simulateHMM } from '../lib/processes'
import { acf, adf, adfCrit5, corr, diff, histogram, kurtosis, linreg, mean, std, variance } from '../lib/stats'
import { pairsBacktest } from '../lib/experiments'
import { BarChart, Histogram, LineChart, fmt, type LineSeries, type Shade } from '../components/charts/Chart'
import { bool, defineSim, num, str } from './types'
import { C } from './foundations'

const pct = (v: number, d = 1) => (100 * v).toFixed(d) + '%'

// ---------------------------------------------------------------- Correlation vs cointegration

export const cointSim = defineSim({
  id: 'coint',
  title: 'Correlation is not cointegration',
  model:
    '**Independent:** two unrelated random walks. **Correlated returns:** $\\Delta x_t=\\varepsilon_{1t}$, $\\Delta y_t=\\rho\\varepsilon_{1t}+\\sqrt{1-\\rho^2}\\,\\varepsilon_{2t}$, so returns are correlated but $y-\\beta x$ is still a random walk. **Cointegrated:** $x$ is a random walk and $y_t=x_t+s_t$ with $s_t=(1-\\kappa)s_{t-1}+\\eta_t$ stationary. The test is Engle–Granger: OLS of $y$ on $x$, then an ADF regression (1 lag, constant) on the residuals, compared with the asymptotic 5% critical value $\\approx-3.34$ (MacKinnon 2010).',
  seeded: true,
  params: [
    { key: 'mode', label: 'Data-generating process', kind: 'select', options: [{ value: 'independent', label: 'Independent walks' }, { value: 'correlated', label: 'Correlated returns' }, { value: 'coint', label: 'Cointegrated' }], default: 'correlated' },
    { key: 'rho', label: 'Return correlation ρ (correlated mode)', kind: 'range', min: 0, max: 0.99, step: 0.01, default: 0.9 },
    { key: 'kappa', label: 'Spread mean reversion κ (cointegrated mode)', kind: 'range', min: 0.01, max: 0.5, step: 0.01, default: 0.08 },
    { key: 'n', label: 'Observations', kind: 'range', min: 100, max: 2000, step: 50, default: 500 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const mode = str(p, 'mode'), rho = num(p, 'rho'), kappa = num(p, 'kappa'), n = num(p, 'n')
    const x = new Float64Array(n)
    const y = new Float64Array(n)
    x[0] = 100
    y[0] = 100
    let s = 0
    for (let t = 1; t < n; t++) {
      const e1 = rng.normal()
      const e2 = rng.normal()
      x[t] = x[t - 1] + e1
      if (mode === 'independent') y[t] = y[t - 1] + e2
      else if (mode === 'correlated') y[t] = y[t - 1] + rho * e1 + Math.sqrt(1 - rho * rho) * e2
      else {
        s = (1 - kappa) * s + e2
        y[t] = x[t] + s
      }
    }
    const reg = linreg(y, x)
    const a = adf(reg.resid, 1)
    // spurious-correlation distribution for independent walks of the same length
    const g = new RNG(hashSeed(seed, 1))
    const cors = new Float64Array(400)
    for (let j = 0; j < 400; j++) {
      let u = 0, v = 0
      const U = new Float64Array(n), V = new Float64Array(n)
      for (let t = 0; t < n; t++) {
        u += g.normal()
        v += g.normal()
        U[t] = u
        V[t] = v
      }
      cors[j] = corr(U, V)
    }
    return {
      x, y, mode, resid: reg.resid, beta: reg.b, adf: a.stat, crit: adfCrit5(a.nobs, 2),
      corrLevels: corr(x, y), corrRet: corr(diff(x), diff(y)), residSd: std(reg.resid),
      cors: histogram(cors, -1, 1, 20), bigCor: Array.from(cors).filter((c) => Math.abs(c) > 0.5).length / 400,
    }
  },
  View({ r, compact }) {
    return (
      <div className="space-y-4">
        <LineChart ariaLabel="Two price series" series={[{ y: r.x, color: C.s1, label: 'Asset X', width: 1.75 }, { y: r.y, color: C.s2, label: 'Asset Y', width: 1.75 }]} compact={compact} xLabel="day" height={compact ? 160 : 210} />
        {!compact && (
          <>
            <div>
              <div className="mb-1 text-[13px] text-muted">Engle–Granger residual (spread): y − a − b·x from the OLS fit</div>
              <LineChart ariaLabel="Regression residual spread" series={[{ y: r.resid, color: C.s3, label: 'Residual spread', width: 1.5 }]} refs={[{ y: 0, color: C.faint }, { y: 2 * r.residSd, color: C.faint, label: '+2 sd', dash: '2 3' }, { y: -2 * r.residSd, color: C.faint, dash: '2 3' }]} xLabel="day" height={160} />
            </div>
            {r.mode === 'independent' && (
              <div>
                <div className="mb-1 text-[13px] text-muted">Sample correlation of levels across 400 pairs of independent walks</div>
                <Histogram ariaLabel="Distribution of spurious correlations" edges={r.cors.edges} values={r.cors.counts} barLabel="Pairs of independent walks" xLabel="correlation of price levels" height={160} />
              </div>
            )}
          </>
        )}
      </div>
    )
  },
  readouts: (r) => {
    const coint = r.adf < r.crit
    const out = [
      { label: 'Correlation of price levels', value: fmt(r.corrLevels, 2) },
      { label: 'Correlation of daily changes', value: fmt(r.corrRet, 2) },
      { label: 'OLS hedge ratio β̂', value: fmt(r.beta, 3) },
      { label: 'ADF t-stat on residuals', value: fmt(r.adf, 2), theory: `5% crit. ${fmt(r.crit, 2).replace('-', '−')}`, hint: 'Engle–Granger critical value for this sample size (MacKinnon 2010)' },
      { label: 'Reject "no cointegration" at 5%?', value: coint ? 'Yes' : 'No', tone: coint ? ('good' as const) : ('bad' as const) },
    ]
    if (r.mode === 'independent') out.push({ label: 'Independent pairs with |corr| > 0.5', value: pct(r.bigCor, 0) })
    return out
  },
})

// ---------------------------------------------------------------- Ornstein–Uhlenbeck

export const ouSim = defineSim({
  id: 'ou',
  title: 'Ornstein–Uhlenbeck mean reversion',
  model:
    '$dX_t=\\theta(\\mu-X_t)\\,dt+\\sigma\\,dW_t$, simulated with the exact Gaussian transition on 500 steps. Shaded band: theoretical $E[X_t]\\pm 2\\,\\mathrm{sd}(X_t)$ given $X_0$. Each path is also fitted by OLS of $X_{t+\\Delta}$ on $X_t$ to show how noisy $\\hat\\theta$ is.',
  seeded: true,
  params: [
    { key: 'theta', label: 'Mean-reversion speed θ', kind: 'range', min: 0.05, max: 5, step: 0.05, default: 1 },
    { key: 'mu', label: 'Long-run mean μ', kind: 'range', min: -2, max: 2, step: 0.1, default: 0 },
    { key: 'sigma', label: 'Volatility σ', kind: 'range', min: 0.1, max: 3, step: 0.1, default: 1 },
    { key: 'x0', label: 'Initial value X₀', kind: 'range', min: -4, max: 4, step: 0.1, default: 3 },
    { key: 'T', label: 'Horizon T', kind: 'range', min: 1, max: 20, step: 0.5, default: 10 },
    { key: 'paths', label: 'Sample paths', kind: 'range', min: 1, max: 100, step: 1, default: 20 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const par = { theta: num(p, 'theta'), mu: num(p, 'mu'), sigma: num(p, 'sigma') }
    const x0 = num(p, 'x0'), T = num(p, 'T'), M = num(p, 'paths')
    const n = 500
    const dt = T / n
    const paths = Array.from({ length: M }, () => ouPath(rng, par, x0, n, dt))
    const t = Array.from({ length: n + 1 }, (_, i) => i * dt)
    const mom = t.map((s) => ouMoments(par, x0, s))
    const fits = paths.map((pp) => fitOU(pp, dt).theta)
    const finite = fits.filter((v) => isFinite(v)).sort((a, b) => a - b)
    return {
      paths, t, mom, par, T,
      empMean: t.map((_, i) => mean(paths.map((pp) => pp[i]))),
      endSd: M > 1 ? std(paths.map((pp) => pp[n])) : NaN,
      fit1: fits[0],
      fitMed: finite.length ? finite[Math.floor(finite.length / 2)] : NaN,
      noMR: fits.length - finite.length,
      M,
    }
  },
  View({ r, compact }) {
    const series: LineSeries[] = r.paths.slice(0, 60).map((y) => ({ y, x: r.t, color: C.s1, width: 1, opacity: r.M > 1 ? 0.4 : 0.9 }))
    series.push({ y: r.mom.map((m) => m.mean), x: r.t, color: C.s4, width: 2.25, label: 'Theory E[Xₜ]' })
    if (r.M >= 5) series.push({ y: r.empMean, x: r.t, color: C.s4, width: 1.5, dash: '5 4', label: 'Sample mean of paths' })
    return (
      <LineChart
        ariaLabel="Ornstein-Uhlenbeck sample paths with theoretical band"
        series={series}
        bands={[{ x: r.t, lower: r.mom.map((m) => m.mean - 2 * m.sd), upper: r.mom.map((m) => m.mean + 2 * m.sd), color: C.s4, opacity: 0.13 }]}
        refs={[{ y: r.par.mu, color: C.faint, label: 'μ' }]}
        compact={compact}
        xLabel="t"
        height={compact ? 160 : 260}
      />
    )
  },
  readouts: (r) => {
    const th = r.par.theta
    return [
      { label: 'Half-life ln2/θ', value: fmt(Math.LN2 / th, 2) },
      { label: 'Stationary sd σ/√(2θ)', value: fmt(r.par.sigma / Math.sqrt(2 * th), 3) },
      { label: 'Sample sd of X_T across paths', value: fmt(r.endSd, 3), theory: fmt(r.mom[r.mom.length - 1].sd, 3) },
      { label: 'θ̂ fitted on path 1', value: isFinite(r.fit1) ? fmt(r.fit1, 2) : 'no MR found', theory: fmt(th, 2) },
      { label: 'Median θ̂ across paths', value: fmt(r.fitMed, 2), theory: fmt(th, 2), hint: 'Short samples bias θ̂ upward (Kendall bias in the AR coefficient)' },
    ]
  },
})

// ---------------------------------------------------------------- Pairs trading

export const pairsSim = defineSim({
  id: 'pairs',
  title: 'Z-score pairs trading on a simulated spread',
  model:
    'Spread $s_t=\\phi s_{t-1}+\\sqrt{1-\\phi^2}\\,\\varepsilon_t$ (unit stationary sd), $\\phi=2^{-1/\\text{half-life}}$. If "break" is on, after day 600 the spread becomes a random walk drifting by 0.04 sd per day: cointegration is lost and the legs diverge permanently. The z-score uses only a trailing window. Position decided at $t$ earns $\\text{pos}_t(s_{t+1}-s_t)$; cost is charged per unit change in position, in spread-sd units.',
  seeded: true,
  params: [
    { key: 'hl', label: 'Spread half-life (days)', kind: 'range', min: 2, max: 60, step: 1, default: 10 },
    { key: 'entry', label: 'Entry |z|', kind: 'range', min: 0.5, max: 3, step: 0.1, default: 2 },
    { key: 'exit', label: 'Exit |z|', kind: 'range', min: 0, max: 1.5, step: 0.1, default: 0.5 },
    { key: 'stop', label: 'Stop-loss |z|', kind: 'range', min: 2.5, max: 8, step: 0.25, default: 4 },
    { key: 'lookback', label: 'Z-score lookback (days)', kind: 'range', min: 20, max: 250, step: 10, default: 60 },
    { key: 'cost', label: 'Cost per unit traded (spread sd)', kind: 'range', min: 0, max: 0.5, step: 0.01, default: 0.05 },
    { key: 'brk', label: 'Relationship breaks at day 600', kind: 'toggle', default: false },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const n = 1000
    const phi = Math.pow(0.5, 1 / num(p, 'hl'))
    const se = Math.sqrt(1 - phi * phi)
    const brk = bool(p, 'brk')
    const s = new Float64Array(n)
    s[0] = rng.normal()
    for (let t = 1; t < n; t++) s[t] = (brk && t >= 600 ? s[t - 1] + 0.04 : phi * s[t - 1]) + se * rng.normal()
    const r = pairsBacktest(s, num(p, 'entry'), num(p, 'exit'), num(p, 'stop'), num(p, 'lookback'), num(p, 'cost'))
    const entry = num(p, 'entry'), exit = num(p, 'exit'), stop = num(p, 'stop')
    // Some slider combinations make the rule degenerate; say so instead of showing odd numbers.
    const warn = entry >= stop ? 'Entry ≥ stop: the rule can never open a trade' : exit >= entry ? 'Exit ≥ entry: trades close on the next day (churn)' : ''
    return { s, ...r, brk, warn, afterBreak: brk ? r.net[n - 1] - r.net[599] : NaN }
  },
  View({ r, p, compact }) {
    const e = num(p, 'entry'), x = num(p, 'exit'), st = num(p, 'stop')
    const brkRef = r.brk ? [{ x: 600, color: C.s8, label: 'break' }] : []
    return (
      <div className="space-y-4">
        {!compact && <LineChart ariaLabel="Simulated spread" series={[{ y: r.s, color: C.s3, label: 'Spread', width: 1.4 }]} refs={brkRef} xLabel="day" height={150} />}
        {!compact && (
          <LineChart
            ariaLabel="Z-score with entry, exit and stop thresholds"
            series={[{ y: r.z, color: C.s1, label: 'Trailing z-score', width: 1.25 }]}
            refs={[
              { y: e, color: C.s4, label: 'entry' }, { y: -e, color: C.s4 },
              { y: x, color: C.faint, dash: '2 3' }, { y: -x, color: C.faint, dash: '2 3' },
              { y: st, color: C.s8, label: 'stop' }, { y: -st, color: C.s8 }, ...brkRef,
            ]}
            yDomain={[-Math.max(st + 1, 4), Math.max(st + 1, 4)]}
            xLabel="day"
            height={170}
          />
        )}
        <LineChart ariaLabel="Cumulative P&L, gross and net of costs" series={[{ y: r.gross, color: C.s4, label: 'Gross P&L', width: 1.75 }, { y: r.net, color: C.s2, label: 'Net of costs', width: 1.75 }]} refs={[{ y: 0, color: C.faint }, ...brkRef]} compact={compact} xLabel="day" height={compact ? 160 : 190} />
      </div>
    )
  },
  readouts: (r) => {
    const out = [
      { label: 'Round-trip trades', value: String(r.trades) },
      { label: 'Winning trades (net)', value: r.trades ? pct(r.wins / r.trades, 0) : '—' },
      { label: 'Net P&L (spread sd)', value: fmt(r.net[r.net.length - 1], 1), tone: r.net[r.net.length - 1] > 0 ? ('good' as const) : ('bad' as const) },
      { label: 'Net Sharpe (annualised)', value: fmt(r.sharpeNet, 2) },
      { label: 'Max drawdown', value: fmt(r.mddNet, 1) },
    ]
    if (r.brk) out.push({ label: 'Net P&L after the break', value: fmt(r.afterBreak, 1), tone: r.afterBreak > 0 ? 'good' : 'bad' })
    if (r.warn) out.push({ label: 'Rule check', value: r.warn, tone: 'bad' })
    return out
  },
})

// ---------------------------------------------------------------- Kalman hedge ratio

export const kalmanSim = defineSim({
  id: 'kalman',
  title: 'Dynamic hedge ratio: Kalman filter vs rolling OLS',
  model:
    'True hedge ratio drifts as a random walk $\\beta_t=\\beta_{t-1}+w_t$, $w_t\\sim N(0,\\sigma_\\beta^2)$; $x_t$ is a random walk around 50; $y_t=\\beta_t x_t+v_t$, $v_t\\sim N(0,0.5^2)$. The filter assumes process variance $q$ and the true observation variance $r=0.25$. We plot the one-step-ahead estimate $\\beta_{t\\mid t-1}$, the one you could actually trade on at $t$.',
  seeded: true,
  params: [
    { key: 'sb', label: 'True drift of β (σ_β per day)', kind: 'range', min: 0, max: 0.03, step: 0.001, default: 0.006 },
    { key: 'logq', label: 'Filter process noise log₁₀ q', kind: 'range', min: -9, max: -1, step: 0.1, default: -4.4 },
    { key: 'w', label: 'Rolling OLS window (days)', kind: 'range', min: 10, max: 250, step: 10, default: 60 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const n = 750
    const sb = num(p, 'sb'), q = Math.pow(10, num(p, 'logq')), w = num(p, 'w')
    const x = new Float64Array(n), y = new Float64Array(n), b = new Float64Array(n)
    let xv = 50, bv = 1
    for (let t = 0; t < n; t++) {
      xv += 0.5 * rng.normal()
      bv += sb * rng.normal()
      x[t] = xv
      b[t] = bv
      y[t] = bv * xv + 0.5 * rng.normal()
    }
    const k = kalmanHedge(y, x, q, 0.25, 1, 1)
    const roll = new Float64Array(n).fill(NaN)
    let sxy = 0, sxx = 0
    for (let t = 0; t < n; t++) {
      sxy += x[t] * y[t]
      sxx += x[t] * x[t]
      if (t >= w) {
        sxy -= x[t - w] * y[t - w]
        sxx -= x[t - w] * x[t - w]
      }
      if (t >= w - 1) roll[t] = sxy / sxx
    }
    // estimate usable at t is the one formed with data up to t-1
    const rollPrior = new Float64Array(n).fill(NaN)
    for (let t = 1; t < n; t++) rollPrior[t] = roll[t - 1]
    const err = (est: Float64Array) => {
      let s = 0, c = 0
      for (let t = w + 1; t < n; t++) if (isFinite(est[t])) { s += (est[t] - b[t]) ** 2; c++ }
      return Math.sqrt(s / c)
    }
    const spreadPrior: number[] = [], spreadPost: number[] = []
    for (let t = w + 1; t < n; t++) {
      spreadPrior.push(y[t] - k.prior[t] * x[t])
      spreadPost.push(y[t] - k.post[t] * x[t])
    }
    return { b, k, rollPrior, rmseK: err(k.prior), rmseR: err(rollPrior), sdPrior: std(spreadPrior), sdPost: std(spreadPost), sb, w }
  },
  View({ r, compact }) {
    return (
      <LineChart
        ariaLabel="True hedge ratio with Kalman and rolling OLS estimates"
        series={[
          { y: r.b, color: C.ink, width: 2, label: 'True βₜ' },
          { y: r.k.prior, color: C.s2, width: 1.5, label: 'Kalman β(t|t−1)' },
          { y: r.rollPrior, color: C.s1, width: 1.5, label: `Rolling OLS (${r.w}d)` },
        ]}
        yDomain={[Math.min(...r.b) - 0.06, Math.max(...r.b) + 0.06]}
        compact={compact}
        xLabel="day"
        height={compact ? 160 : 260}
      />
    )
  },
  readouts: (r) => [
    { label: 'RMSE of Kalman β', value: fmt(r.rmseK, 4), tone: r.rmseK < r.rmseR ? 'good' : 'neutral' },
    { label: 'RMSE of rolling OLS β', value: fmt(r.rmseR, 4) },
    { label: 'q matched to truth (log₁₀ σ_β²)', value: r.sb > 0 ? fmt(Math.log10(r.sb * r.sb), 1) : '−∞' },
    { label: 'Spread sd using β(t|t−1)', value: fmt(r.sdPrior, 3), theory: '≥ 0.5 (obs. noise)' },
    { label: 'Spread sd using β(t|t) — look-ahead!', value: fmt(r.sdPost, 3), tone: 'bad', hint: 'The posterior already used y_t, so the residual is mechanically shrunk' },
  ],
})

// ---------------------------------------------------------------- GARCH

export const garchSim = defineSim({
  id: 'garch',
  title: 'Volatility clustering with GARCH(1,1)',
  model:
    '$r_t=\\sigma_t z_t$, $\\sigma_t^2=\\omega+\\alpha r_{t-1}^2+\\beta\\sigma_{t-1}^2$, $z_t$ iid $N(0,1)$ or unit-variance Student-$t_5$. Returns are serially uncorrelated (a martingale difference sequence) but $r_t^2$ is autocorrelated. Bars show sample ACF with the $\\pm1.96/\\sqrt n$ band expected under iid data. If $\\alpha+\\beta\\ge 1$ we cap $\\beta$ so that $\\alpha+\\beta=0.999$.',
  seeded: true,
  params: [
    { key: 'omega', label: 'ω', kind: 'range', min: 0.01, max: 0.5, step: 0.01, default: 0.05 },
    { key: 'alpha', label: 'α (reaction to shocks)', kind: 'range', min: 0, max: 0.3, step: 0.01, default: 0.1 },
    { key: 'beta', label: 'β (persistence)', kind: 'range', min: 0, max: 0.98, step: 0.01, default: 0.85 },
    { key: 'n', label: 'Days', kind: 'range', min: 500, max: 4000, step: 250, default: 2000 },
    { key: 'innov', label: 'Shocks z', kind: 'select', options: [{ value: 'normal', label: 'Normal' }, { value: 't5', label: 'Student-t (5 df)' }], default: 'normal' },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const alpha = num(p, 'alpha')
    const beta = Math.min(num(p, 'beta'), 0.999 - alpha)
    const par = { omega: num(p, 'omega'), alpha, beta }
    const n = num(p, 'n')
    const { r, sigma } = garch(rng, n, par, str(p, 'innov') as 'normal' | 't5')
    const r2 = Array.from(r, (v) => v * v)
    return { r, sigma, par, capped: beta < num(p, 'beta'), acfR: acf(r, 30), acfR2: acf(r2, 30), n, kurt: kurtosis(r), v: variance(r), normal: str(p, 'innov') === 'normal' }
  },
  View({ r, compact }) {
    const band = 1.96 / Math.sqrt(r.n)
    const lags = Array.from({ length: 30 }, (_, i) => String(i + 1))
    return (
      <div className="space-y-4">
        <LineChart ariaLabel="Simulated GARCH returns" series={[{ y: r.r, color: C.s1, width: 1, label: 'Daily return rₜ' }]} compact={compact} xLabel="day" height={compact ? 160 : 170} />
        {!compact && (
          <>
            <LineChart ariaLabel="Conditional volatility" series={[{ y: r.sigma, color: C.s2, width: 1.5, label: 'Conditional volatility σₜ' }]} xLabel="day" height={130} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 text-[13px] text-muted">ACF of returns rₜ</div>
                <BarChart ariaLabel="Autocorrelation of returns" labels={lags} values={r.acfR} band={band} yDomain={[-0.3, 0.6]} height={150} />
              </div>
              <div>
                <div className="mb-1 text-[13px] text-muted">ACF of squared returns rₜ²</div>
                <BarChart ariaLabel="Autocorrelation of squared returns" labels={lags} values={r.acfR2} band={band} colors={r.acfR2.map(() => C.s2)} yDomain={[-0.3, 0.6]} height={150} />
              </div>
            </div>
          </>
        )}
      </div>
    )
  },
  readouts: (r) => {
    const pers = r.par.alpha + r.par.beta
    const kTh = garchKurtosis(r.par)
    return [
      { label: 'Persistence α + β', value: fmt(pers, 3) + (r.capped ? ' (capped)' : '') },
      { label: 'Half-life of a vol shock', value: pers > 0 ? fmt(Math.log(0.5) / Math.log(pers), 1) + ' days' : '0' },
      { label: 'Sample variance', value: fmt(r.v, 3), theory: fmt(r.par.omega / (1 - pers), 3) },
      { label: 'Kurtosis (normal = 3)', value: fmt(r.kurt, 2), theory: r.normal ? (isFinite(kTh) ? fmt(kTh, 2) : '∞ (4th moment fails)') : undefined },
      { label: 'ACF(1) of r / of r²', value: `${fmt(r.acfR[0], 2)} / ${fmt(r.acfR2[0], 2)}` },
    ]
  },
})

// ---------------------------------------------------------------- HMM regimes

export const hmmSim = defineSim({
  id: 'hmm',
  title: 'Hidden Markov regimes: filtering vs smoothing',
  model:
    'Two hidden states (calm, turbulent) follow a Markov chain with stay-probabilities $p_{00},p_{11}$; returns are $N(0,\\sigma_k^2)$ in state $k$. With the **true** parameters we compute the filtered probability $P(z_t=1\\mid y_{1:t})$ (forward algorithm) and the smoothed $P(z_t=1\\mid y_{1:T})$ (forward–backward). Shaded: true turbulent periods.',
  seeded: true,
  params: [
    { key: 'p00', label: 'P(stay calm)', kind: 'range', min: 0.8, max: 0.999, step: 0.001, default: 0.98 },
    { key: 'p11', label: 'P(stay turbulent)', kind: 'range', min: 0.8, max: 0.999, step: 0.001, default: 0.95 },
    { key: 'sd0', label: 'Calm volatility', kind: 'range', min: 0.5, max: 2, step: 0.1, default: 0.8 },
    { key: 'sd1', label: 'Turbulent volatility', kind: 'range', min: 1, max: 5, step: 0.1, default: 2.2 },
    { key: 'n', label: 'Days', kind: 'range', min: 200, max: 2000, step: 50, default: 750 },
    { key: 'smooth', label: 'Show smoothed probability (uses future data)', kind: 'toggle', default: false },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const m = { p00: num(p, 'p00'), p11: num(p, 'p11'), mu: [0, 0] as [number, number], sd: [num(p, 'sd0'), num(p, 'sd1')] as [number, number] }
    const n = num(p, 'n')
    const { y, z } = simulateHMM(rng, n, m)
    const f = hmmFilterSmooth(y, m)
    const acc = (pr: Float64Array) => pr.reduce((s, v, i) => s + ((v > 0.5 ? 1 : 0) === z[i] ? 1 : 0), 0) / n
    const shades: Shade[] = []
    let start = -1
    for (let t = 0; t <= n; t++) {
      const on = t < n && z[t] === 1
      if (on && start < 0) start = t
      if (!on && start >= 0) {
        shades.push({ x0: start - 0.5, x1: t - 0.5, color: 'var(--color-s5)', opacity: 0.16 })
        start = -1
      }
    }
    const lags: number[] = []
    for (let t = 1; t < n; t++) {
      if (z[t] === 1 && z[t - 1] === 0) {
        let u = t
        while (u < n && z[u] === 1 && f.filtered[u] <= 0.5) u++
        if (u < n && z[u] === 1) lags.push(u - t)
      }
    }
    return { y, z, f, m, shades, accF: acc(f.filtered), accS: acc(f.smoothed), lag: lags.length ? mean(lags) : NaN }
  },
  View({ r, p, compact }) {
    const series: LineSeries[] = [{ y: r.f.filtered, color: C.s2, width: 1.75, label: 'Filtered P(turbulent | data to t)' }]
    if (bool(p, 'smooth')) series.push({ y: r.f.smoothed, color: C.s3, width: 1.75, dash: '5 3', label: 'Smoothed P(turbulent | all data)' })
    return (
      <div className="space-y-4">
        {!compact && <LineChart ariaLabel="Returns with true regimes shaded" series={[{ y: r.y, color: C.s1, width: 1, label: 'Returns' }]} shades={r.shades} xLabel="day" height={160} />}
        <LineChart ariaLabel="Regime probabilities" series={series} shades={r.shades} yDomain={[0, 1]} compact={compact} xLabel="day" height={compact ? 160 : 170} refs={[{ y: 0.5, color: C.faint }]} />
      </div>
    )
  },
  readouts: (r, p) => {
    const pi1 = (1 - r.m.p00) / (2 - r.m.p00 - r.m.p11)
    const out = [
      { label: 'Expected calm spell', value: fmt(1 / (1 - r.m.p00), 0) + ' days' },
      { label: 'Expected turbulent spell', value: fmt(1 / (1 - r.m.p11), 0) + ' days' },
      { label: 'Long-run share turbulent', value: pct(pi1) },
      { label: 'Filtered classification accuracy', value: pct(r.accF) },
      { label: 'Mean detection lag', value: isFinite(r.lag) ? fmt(r.lag, 1) + ' days' : '—' },
    ]
    if (bool(p, 'smooth')) out.push({ label: 'Smoothed accuracy (look-ahead)', value: pct(r.accS) })
    return out
  },
})


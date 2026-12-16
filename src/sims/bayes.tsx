import { RNG } from '../lib/rng'
import { betaCdf, betaPdf, betaQuantile, linspace } from '../lib/stats'
import { ppv } from '../lib/finance'
import { Legend, LineChart, fmt, useWidth } from '../components/charts/Chart'
import { defineSim, num } from './types'
import { C } from './foundations'

const pct = (v: number, d = 1) => (100 * v).toFixed(d) + '%'

export const betaBinomialSim = defineSim({
  id: 'beta-binomial',
  title: 'Bayesian updating of a win rate',
  model:
    'Each trade is a win with unknown probability $p$; trades are assumed exchangeable (iid given $p$). Prior $p\\sim\\mathrm{Beta}(a,b)$ with mean $m=a/(a+b)$ and strength $k=a+b$ ("pseudo-trades"). After $w$ wins in $n$ trades the posterior is $\\mathrm{Beta}(a+w,\\,b+n-w)$.',
  seeded: true,
  params: [
    { key: 'p', label: 'True win probability (hidden)', kind: 'range', min: 0.3, max: 0.7, step: 0.01, default: 0.55 },
    { key: 'm', label: 'Prior mean', kind: 'range', min: 0.3, max: 0.7, step: 0.01, default: 0.5 },
    { key: 'k', label: 'Prior strength a + b', kind: 'range', min: 2, max: 500, step: 1, default: 20, log: true, format: (v) => String(Math.round(v)) },
    { key: 'n', label: 'Trades observed', kind: 'range', min: 0, max: 1000, step: 10, default: 100 },
  ],
  compute(p, seed) {
    const rng = new RNG(seed)
    const pt = num(p, 'p'), m = num(p, 'm'), k = Math.round(num(p, 'k')), n = num(p, 'n')
    const a0 = m * k, b0 = (1 - m) * k
    const out = Array.from({ length: n }, () => (rng.uniform() < pt ? 1 : 0))
    const step = Math.max(1, Math.floor(n / 120))
    const tt: number[] = [], pm: number[] = [], lo: number[] = [], hi: number[] = []
    let w = 0
    for (let i = 0; i <= n; i++) {
      if (i > 0) w += out[i - 1]
      if (i % step === 0 || i === n) {
        const a = a0 + w, b = b0 + i - w
        tt.push(i)
        pm.push(a / (a + b))
        lo.push(betaQuantile(0.025, a, b))
        hi.push(betaQuantile(0.975, a, b))
      }
    }
    const a = a0 + w, b = b0 + n - w
    const xs = linspace(0.001, 0.999, 300)
    return {
      xs, prior: xs.map((x) => betaPdf(x, a0, b0)), post: xs.map((x) => betaPdf(x, a, b)), lik: xs.map((x) => betaPdf(x, w + 1, n - w + 1)),
      tt, pm, lo, hi, pt, w, n, a, b, k,
      pAbove: 1 - betaCdf(0.5, a, b),
    }
  },
  View({ r, compact }) {
    return (
      <div className="space-y-4">
        <LineChart
          ariaLabel="Prior, likelihood and posterior densities"
          series={[
            { y: r.prior, x: r.xs, color: C.s1, dash: '6 4', label: 'Prior' },
            { y: r.lik, x: r.xs, color: C.muted, width: 1.5, label: 'Likelihood (normalised)' },
            { y: r.post, x: r.xs, color: C.s2, width: 2.25, label: 'Posterior' },
          ]}
          refs={[{ x: r.pt, color: C.s4, label: 'true p' }]}
          xDomain={[0.2, 0.8]}
          compact={compact}
          xLabel="win probability p"
          height={compact ? 160 : 220}
        />
        {!compact && r.n > 0 && (
          <div>
            <div className="mb-1 text-[13px] text-muted">Posterior mean and 95% credible interval as trades arrive</div>
            <LineChart
              ariaLabel="Posterior mean over time"
              series={[{ y: r.pm, x: r.tt, color: C.s2, label: 'Posterior mean' }]}
              bands={[{ x: r.tt, lower: r.lo, upper: r.hi, color: C.s2, opacity: 0.18 }]}
              refs={[{ y: r.pt, color: C.s4, label: 'true p' }, { y: 0.5, color: C.faint }]}
              yDomain={[0.2, 0.8]}
              xLabel="trades"
              height={170}
            />
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: 'Observed win rate', value: r.n ? pct(r.w / r.n) : '—' },
    { label: 'Posterior mean', value: pct(r.a / (r.a + r.b)) },
    { label: '95% credible interval', value: `${pct(betaQuantile(0.025, r.a, r.b), 0)} – ${pct(betaQuantile(0.975, r.a, r.b), 0)}` },
    { label: 'P(p > 50% | data)', value: pct(r.pAbove) },
    { label: 'Weight on prior k/(k+n)', value: pct(r.k / (r.k + r.n), 0) },
  ],
})

// ---------------------------------------------------------------- False discoveries

function IconGrid({ counts, compact }: { counts: { tp: number; fn: number; fp: number; tn: number }; compact: boolean }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const cols = 25
  const rows = 16
  const cell = W > 0 ? Math.min(compact ? 9 : 16, W / cols) : 10
  const cells: string[] = []
  const push = (n: number, c: string) => {
    for (let i = 0; i < n; i++) cells.push(c)
  }
  push(counts.tp, 'tp')
  push(counts.fn, 'fn')
  push(counts.fp, 'fp')
  push(counts.tn, 'tn')
  const style: Record<string, { fill: string; stroke?: string; op: number }> = {
    tp: { fill: C.s3, op: 1 },
    fn: { fill: 'transparent', stroke: C.s3, op: 1 },
    fp: { fill: C.s2, op: 1 },
    tn: { fill: 'var(--color-line)', op: 0.9 },
  }
  return (
    <div ref={ref} className="w-full">
      {!compact && (
        <Legend
          items={[
            { label: `Real & detected (${counts.tp})`, color: C.s3, kind: 'box' },
            { label: `Real, missed (${counts.fn})`, color: C.s3, kind: 'dot' },
            { label: `False discovery (${counts.fp})`, color: C.s2, kind: 'box' },
            { label: `No edge, correctly rejected (${counts.tn})`, color: 'var(--color-line)', kind: 'box' },
          ]}
        />
      )}
      {W > 0 && (
        <svg width={cols * cell} height={rows * cell} role="img" aria-label="400 strategy ideas classified by truth and test outcome">
          {cells.map((c, i) => {
            const s = style[c]
            const x = (i % cols) * cell
            const y = Math.floor(i / cols) * cell
            return <rect key={i} x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={2} fill={s.fill} stroke={s.stroke} strokeWidth={s.stroke ? 1.5 : 0} opacity={s.op} />
          })}
        </svg>
      )}
    </div>
  )
}

export const ppvSim = defineSim({
  id: 'ppv',
  title: 'How many "significant" strategies are real?',
  model:
    'Expected counts for 400 tested ideas (not a random draw). A fraction $\\pi$ have real edge; a test with power $1-\\beta$ detects them; ideas without edge pass with probability $\\alpha$. Bayes: $P(\\text{real}\\mid\\text{significant})=\\frac{(1-\\beta)\\pi}{(1-\\beta)\\pi+\\alpha(1-\\pi)}$. Assumes independent tests and a single test per idea (no data snooping beyond that).',
  seeded: false,
  params: [
    { key: 'prior', label: 'Share of ideas with real edge π', kind: 'range', min: 0.01, max: 0.5, step: 0.01, default: 0.1, format: (v) => pct(v, 0) },
    { key: 'power', label: 'Power of the test', kind: 'range', min: 0.05, max: 0.99, step: 0.01, default: 0.5, format: (v) => pct(v, 0) },
    { key: 'alpha', label: 'Significance level α', kind: 'range', min: 0.001, max: 0.2, step: 0.001, default: 0.05, log: true, format: (v) => v.toFixed(3) },
  ],
  compute(p) {
    const N = 400
    const pi = num(p, 'prior'), pw = num(p, 'power'), a = num(p, 'alpha')
    const real = Math.round(N * pi)
    const tp = Math.round(real * pw)
    const fp = Math.round((N - real) * a)
    return { counts: { tp, fn: real - tp, fp, tn: N - real - fp }, ppv: ppv(pi, pw, a), pi, pw, a }
  },
  View({ r, compact }) {
    return <IconGrid counts={r.counts} compact={compact} />
  },
  readouts: (r) => [
    { label: 'P(real | significant)', value: pct(r.ppv), tone: r.ppv < 0.5 ? 'bad' : 'good' },
    { label: 'False discovery rate', value: pct(1 - r.ppv) },
    { label: 'Significant results (of 400)', value: String(r.counts.tp + r.counts.fp) },
    { label: 'Prior odds → posterior odds', value: `${fmt(r.pi / (1 - r.pi), 2)} → ${fmt(r.ppv / (1 - r.ppv), 2)}`, hint: 'Bayes factor of a significant result = power / α' },
  ],
})

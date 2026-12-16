import { makeBook, walkBook, cournot, mmExpectedPnl } from '../lib/finance'
import { marketMaker, signalCostBacktest } from '../lib/experiments'
import { std, linspace } from '../lib/stats'
import { BarChart, LineChart, fmt } from '../components/charts/Chart'
import { defineSim, num } from './types'
import { C } from './foundations'

const pct = (v: number, d = 1) => (100 * v).toFixed(d) + '%'

// ---------------------------------------------------------------- Order book

export const orderBookSim = defineSim({
  id: 'orderbook',
  title: 'Walk the limit order book',
  model:
    'A static, stylised book: mid 100, the spread is a whole number of ticks, each level holds `depth × (1 + growth × level)` shares. A marketable buy order consumes the best asks in price priority. **Assumes** no hidden liquidity, no queue dynamics and no replenishment while the order executes.',
  seeded: false,
  params: [
    { key: 'Q', label: 'Buy order size (shares)', kind: 'range', min: 10, max: 4000, step: 10, default: 900 },
    { key: 'depth', label: 'Shares at best level', kind: 'range', min: 50, max: 1000, step: 25, default: 200 },
    { key: 'growth', label: 'Depth growth per level', kind: 'range', min: 0, max: 1, step: 0.05, default: 0.25 },
    { key: 'spread', label: 'Quoted spread (ticks)', kind: 'range', min: 1, max: 5, step: 1, default: 1 },
    { key: 'tick', label: 'Tick size', kind: 'range', min: 0.01, max: 0.25, step: 0.01, default: 0.05 },
  ],
  compute(p) {
    const Q = num(p, 'Q'), depth = num(p, 'depth'), growth = num(p, 'growth'), sp = num(p, 'spread'), tick = num(p, 'tick')
    const levels = 10
    const book = makeBook(100, tick, sp, depth, levels, growth)
    const w = walkBook(book.asks, Q)
    const total = book.asks.reduce((s, l) => s + l.size, 0)
    const qs = linspace(10, total, 60)
    const curve = qs.map((q) => ((walkBook(book.asks, q).vwap - 100) / 100) * 1e4)
    const filledAt = new Map(w.fills.map((f) => [f.price, f.qty]))
    return { book, w, Q, total, qs, curve, filledAt, halfBps: (((sp * tick) / 2) / 100) * 1e4 }
  },
  View({ r, compact }) {
    const max = Math.max(...r.book.asks.map((l) => l.size), ...r.book.bids.map((l) => l.size))
    const rows = [...r.book.asks.slice(0, compact ? 5 : 10)].reverse()
    const bids = r.book.bids.slice(0, compact ? 5 : 10)
    const Row = ({ price, size, side, used }: { price: number; size: number; side: 'ask' | 'bid'; used: number }) => (
      <div className="grid grid-cols-[64px_minmax(0,1fr)_56px] items-center gap-2 text-[13px] tabular-nums">
        <span className={side === 'ask' ? 'text-s8' : 'text-s3'}>{price.toFixed(2)}</span>
        <div className="relative h-4 rounded bg-raised">
          <div className="absolute inset-y-0 left-0 rounded" style={{ width: (size / max) * 100 + '%', background: side === 'ask' ? 'color-mix(in oklab, var(--color-s8) 45%, transparent)' : 'color-mix(in oklab, var(--color-s3) 45%, transparent)' }} />
          {used > 0 && <div className="absolute inset-y-0 left-0 rounded" style={{ width: (used / max) * 100 + '%', background: 'var(--color-s4)' }} />}
        </div>
        <span className="text-right text-muted">{size}</span>
      </div>
    )
    return (
      <div className={compact ? '' : 'grid gap-4 sm:grid-cols-2'}>
        <div className="space-y-1">
          {!compact && <div className="mb-1 text-[13px] text-muted">Asks (sell orders), consumed shares in yellow</div>}
          {rows.map((l) => (
            <Row key={'a' + l.price} price={l.price} size={l.size} side="ask" used={r.filledAt.get(l.price) ?? 0} />
          ))}
          <div className="my-1 border-t border-dashed border-line py-0.5 text-center text-[12px] text-faint">mid 100.00</div>
          {bids.map((l) => (
            <Row key={'b' + l.price} price={l.price} size={l.size} side="bid" used={0} />
          ))}
        </div>
        {!compact && (
          <div>
            <div className="mb-1 text-[13px] text-muted">Execution cost vs. mid (bps) as order size grows</div>
            <LineChart ariaLabel="Cost in basis points versus order size" series={[{ y: r.curve, x: r.qs, color: C.s4, label: 'VWAP − mid (bps)' }]} refs={[{ x: r.Q, color: C.ink, label: 'your order' }, { y: r.halfBps, color: C.faint, label: 'half-spread' }]} xLabel="shares" height={220} />
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: 'Average fill price (VWAP)', value: isFinite(r.w.vwap) ? r.w.vwap.toFixed(4) : '—' },
    { label: 'Cost vs. mid', value: fmt(((r.w.vwap - 100) / 100) * 1e4, 2) + ' bps' },
    { label: 'Of which half-spread', value: fmt(r.halfBps, 2) + ' bps' },
    { label: 'Price levels consumed', value: String(r.w.levelsUsed) },
    { label: 'Unfilled (book exhausted)', value: String(Math.max(0, r.Q - r.w.filled)), tone: r.Q > r.w.filled ? 'bad' : 'neutral' },
  ],
})

// ---------------------------------------------------------------- Market making

function breakEven(pi: number, L: number): number {
  let lo = 0, hi = 20
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2
    if (mmExpectedPnl(m, pi, L) < 0) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

export const marketMakerSim = defineSim({
  id: 'market-maker',
  title: 'Market making: spread, adverse selection, inventory, latency',
  model:
    'Mid price is a Gaussian random walk (1 tick sd per step). The maker quotes $\\text{bid/ask}=m_{t-L}\\mp h-\\gamma q_t$, i.e. around a mid that is $L$ steps stale, skewed by inventory $q_t$. Each step an order arrives with probability $\\lambda$. A fraction $\\pi$ of arrivals are informed: they know $m_{t+1}$ and trade only if it lies outside the quotes. The rest buy or sell at random. P&L is marked to the mid. *Stylised*: no queues, no fees, unit size.',
  seeded: true,
  params: [
    { key: 'h', label: 'Half-spread h (ticks)', kind: 'range', min: 0, max: 3, step: 0.05, default: 0.5 },
    { key: 'pi', label: 'Informed share π', kind: 'range', min: 0, max: 0.8, step: 0.01, default: 0.4, format: (v) => pct(v, 0) },
    { key: 'lambda', label: 'Arrival probability λ', kind: 'range', min: 0.1, max: 1, step: 0.05, default: 0.5 },
    { key: 'L', label: 'Quote latency (steps stale)', kind: 'range', min: 0, max: 10, step: 1, default: 0 },
    { key: 'gamma', label: 'Inventory skew γ', kind: 'range', min: 0, max: 0.5, step: 0.01, default: 0.05 },
    { key: 'n', label: 'Steps', kind: 'range', min: 500, max: 6000, step: 250, default: 3000 },
  ],
  compute(p, seed) {
    const par = { halfSpread: num(p, 'h'), informed: num(p, 'pi'), arrival: num(p, 'lambda'), latency: num(p, 'L'), skew: num(p, 'gamma'), n: num(p, 'n') }
    const r = marketMaker(seed, par)
    const tail = Math.min(150, par.n)
    return { ...r, par, tail, th: mmExpectedPnl(par.halfSpread, par.informed, par.latency) * par.arrival, be: breakEven(par.informed, par.latency), invSd: std(r.inv) }
  },
  View({ r, compact }) {
    const n = r.par.n
    const t0 = n - r.tail
    const sl = <T extends Float64Array>(a: T, k = 0) => a.slice(t0 + k, n + k)
    return (
      <div className="space-y-4">
        <LineChart
          ariaLabel="Market maker cumulative P&L decomposition"
          series={[
            { y: r.pnl, color: C.ink, width: 2, label: 'Total P&L (marked to mid)' },
            { y: r.capture, color: C.s3, width: 1.5, label: 'Spread captured' },
            { y: r.adverse, color: C.s8, width: 1.5, label: 'Adverse selection (1-step markout)' },
          ]}
          refs={[{ y: 0, color: C.faint }]}
          compact={compact}
          xLabel="step"
          height={compact ? 160 : 220}
        />
        {!compact && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-[13px] text-muted">Inventory</div>
              <LineChart ariaLabel="Inventory over time" series={[{ y: r.inv, color: C.s7, width: 1.25, label: 'Inventory q' }]} refs={[{ y: 0, color: C.faint }]} xLabel="step" height={150} />
            </div>
            <div>
              <div className="mb-1 text-[13px] text-muted">Last {r.tail} steps: mid vs. quotes</div>
              <LineChart
                ariaLabel="Mid price and quotes"
                series={[
                  { y: sl(r.mid), color: C.ink, width: 1.5, label: 'True mid' },
                  { y: sl(r.ask), color: C.s8, width: 1, label: 'Ask' },
                  { y: sl(r.bid), color: C.s3, width: 1, label: 'Bid' },
                ]}
                xLabel="step"
                height={150}
              />
            </div>
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: 'Fills', value: String(r.fills) },
    { label: 'Informed share of fills', value: r.fills ? pct(r.informedFills / r.fills, 0) : '—' },
    { label: 'Spread + markout per step', value: fmt((r.capture[r.par.n] + r.adverse[r.par.n]) / r.par.n, 3), theory: fmt(r.th, 3) + (r.par.skew > 0 ? ' (γ=0)' : ''), tone: r.th < 0 ? 'bad' : 'good' },
    { label: 'Break-even half-spread', value: fmt(r.be, 2) + ' ticks', hint: 'h where expected P&L per arrival = 0 for this π and latency' },
    { label: 'Inventory sd', value: fmt(r.invSd, 1) },
  ],
})

// ---------------------------------------------------------------- Transaction costs & turnover

export const txCostSim = defineSim({
  id: 'tx-costs',
  title: 'Gross alpha, turnover and net returns',
  model:
    'Signal $s_t$ is AR(1) with the chosen half-life and unit variance. Next-day return $r_{t+1}=\\sigma(\\mathrm{IC}\\,s_t+\\sqrt{1-\\mathrm{IC}^2}\\,\\varepsilon_{t+1})$, $\\sigma=1\\%$. Position partially adjusts toward the signal, $w_t=w_{t-1}+\\eta(s_t-w_{t-1})$; cost $=c\\,|w_t-w_{t-1}|$. Ten simulated years. Linear costs only (no market impact).',
  seeded: true,
  params: [
    { key: 'hl', label: 'Signal half-life (days)', kind: 'range', min: 1, max: 60, step: 1, default: 3 },
    { key: 'ic', label: 'Information coefficient (IC)', kind: 'range', min: 0.01, max: 0.2, step: 0.005, default: 0.05 },
    { key: 'cost', label: 'Cost per unit traded (bps)', kind: 'range', min: 0, max: 20, step: 0.5, default: 5 },
    { key: 'eta', label: 'Trading speed η', kind: 'range', min: 0.05, max: 1, step: 0.05, default: 1 },
  ],
  compute(p, seed) {
    const hl = num(p, 'hl'), ic = num(p, 'ic'), c = num(p, 'cost'), eta = num(p, 'eta')
    const r = signalCostBacktest(seed, hl, ic, c, eta)
    const etas = Array.from({ length: 20 }, (_, i) => (i + 1) * 0.05)
    const grid = etas.map((e) => signalCostBacktest(seed, hl, ic, c, e).srNet)
    let best = 0
    grid.forEach((v, i) => { if (v > grid[best]) best = i })
    return { ...r, etas, grid, best, eta, ic }
  },
  View({ r, compact }) {
    const t = Array.from({ length: r.gross.length }, (_, i) => i / 252)
    return (
      <div className="space-y-4">
        <LineChart
          ariaLabel="Cumulative gross and net returns"
          series={[
            { y: Array.from(r.gross, (v) => v * 100), x: t, color: C.s4, label: 'Gross (%)' },
            { y: Array.from(r.net, (v) => v * 100), x: t, color: C.s2, label: 'Net of costs (%)' },
          ]}
          refs={[{ y: 0, color: C.faint }]}
          compact={compact}
          xLabel="years"
          height={compact ? 160 : 220}
        />
        {!compact && (
          <div>
            <div className="mb-1 text-[13px] text-muted">Net Sharpe vs. trading speed η (same data); trading slower can earn more</div>
            <BarChart ariaLabel="Net Sharpe ratio versus trading speed" labels={r.etas.map((e) => e.toFixed(2))} values={r.grid} colors={r.etas.map((e, i) => (Math.abs(e - r.eta) < 1e-9 ? C.s2 : i === r.best ? C.s3 : C.s1))} height={170} />
          </div>
        )}
      </div>
    )
  },
  readouts: (r) => [
    { label: 'Gross Sharpe', value: fmt(r.srGross, 2), theory: Math.abs(r.eta - 1) < 1e-9 ? fmt((r.ic * Math.sqrt(252)) / Math.sqrt(1 + r.ic * r.ic), 2) : undefined },
    { label: 'Net Sharpe', value: fmt(r.srNet, 2), tone: r.srNet > 0 ? 'good' : 'bad' },
    { label: 'Turnover (× position per year)', value: fmt(r.turnoverPerYear, 0) },
    { label: 'Break-even cost', value: fmt(r.breakEvenBps, 1) + ' bps' },
    { label: 'Best η on this sample', value: r.etas[r.best].toFixed(2), hint: 'In-sample optimum — itself subject to overfitting' },
  ],
})

// ---------------------------------------------------------------- Horizon vs cost (LF vs HF)

const fmtMinutes = (lv: number) => {
  const m = Math.pow(10, lv)
  if (m < 60) return Math.round(m) + 'm'
  if (m < 390) return fmt(m / 60, 1) + 'h'
  return fmt(m / 390, 1) + 'd'
}

export const horizonSim = defineSim({
  id: 'horizon',
  title: 'Holding horizon vs. cost per trade',
  model:
    'A forecast with correlation IC to the next-$h$ return. If $(r_h,f)$ is jointly normal, $E[r_h\\,\\mathrm{sign}(f)]=\\mathrm{IC}\\,\\sigma_h\\sqrt{2/\\pi}$. We **assume** $\\sigma_h=\\sigma_{day}\\sqrt{h/390\\text{ min}}$ (square-root-of-time; ignores intraday seasonality, microstructure noise and the fact that IC itself depends on horizon). Cost per round trip is fixed.',
  seeded: false,
  params: [
    { key: 'ic', label: 'IC at every horizon', kind: 'range', min: 0.01, max: 0.3, step: 0.005, default: 0.05 },
    { key: 'vol', label: 'Daily volatility (%)', kind: 'range', min: 0.5, max: 4, step: 0.1, default: 1.5 },
    { key: 'cost', label: 'Round-trip cost (bps)', kind: 'range', min: 0.1, max: 20, step: 0.1, default: 2, log: true, format: (v) => v.toFixed(1) },
  ],
  compute(p) {
    const ic = num(p, 'ic'), vol = num(p, 'vol') / 100, cost = num(p, 'cost')
    const lv = linspace(0, Math.log10(60 * 390), 200)
    const edge = lv.map((l) => ic * vol * Math.sqrt(Math.pow(10, l) / 390) * Math.sqrt(2 / Math.PI) * 1e4)
    const k = ic * vol * Math.sqrt(2 / Math.PI) * 1e4
    const beMin = 390 * (cost / k) ** 2
    const icNeeded1m = cost / (vol * Math.sqrt(1 / 390) * Math.sqrt(2 / Math.PI) * 1e4)
    return { lv, edge, cost, beMin, icNeeded1m, edgeDay: k }
  },
  View({ r, compact }) {
    return (
      <LineChart
        ariaLabel="Expected gross edge per trade versus holding horizon"
        series={[
          { y: r.edge, x: r.lv, color: C.s3, label: 'Gross edge per trade (bps)' },
          { y: r.edge.map((e) => e - r.cost), x: r.lv, color: C.s2, label: 'Edge − cost (bps)', dash: '5 4' },
        ]}
        refs={[{ y: r.cost, color: C.s8, label: 'cost' }, { y: 0, color: C.faint }]}
        xFormat={fmtMinutes}
        compact={compact}
        xLabel="holding horizon"
        height={compact ? 160 : 240}
      />
    )
  },
  readouts: (r) => [
    { label: 'Break-even horizon', value: r.beMin < 23400 ? fmtMinutes(Math.log10(r.beMin)) : '> 60d' },
    { label: 'Edge per trade at 1 day', value: fmt(r.edgeDay, 1) + ' bps' },
    { label: 'IC needed to break even at 1 minute', value: r.icNeeded1m < 1 ? fmt(r.icNeeded1m, 2) : '> 1 (impossible)', tone: r.icNeeded1m > 0.3 ? 'bad' : 'neutral' },
  ],
})

// ---------------------------------------------------------------- Crowding

export const crowdingSim = defineSim({
  id: 'crowding',
  title: 'Crowding: N traders, one signal',
  model:
    'Stylised Cournot model (an assumption, not an empirical law): $N$ identical traders see the same mispricing $\\alpha=1$ and face linear impact $\\lambda=1$ on the **combined** order flow. Trader $i$ earns $x_i(\\alpha-\\lambda\\sum_j x_j)$. Equilibrium profit per trader is $\\alpha^2/(\\lambda(N+1)^2)$. Optional fixed cost $F$ per trader (data, infrastructure).',
  seeded: false,
  params: [
    { key: 'N', label: 'Number of traders N', kind: 'range', min: 1, max: 40, step: 1, default: 5 },
    { key: 'F', label: 'Fixed cost per trader F', kind: 'range', min: 0, max: 0.1, step: 0.002, default: 0.01 },
  ],
  compute(p) {
    const N = num(p, 'N'), F = num(p, 'F')
    const Ns = Array.from({ length: 40 }, (_, i) => i + 1)
    const per = Ns.map((n) => cournot(1, 1, n).perTrader)
    const tot = Ns.map((n) => cournot(1, 1, n).total)
    const left = Ns.map((n) => 1 - cournot(1, 1, n).alphaCaptured)
    const c = cournot(1, 1, N)
    const maxN = F > 0 ? Math.max(0, Math.floor(1 / Math.sqrt(F) - 1)) : Infinity
    return { Ns, per, tot, left, c, N, F, maxN }
  },
  View({ r, compact }) {
    return (
      <LineChart
        ariaLabel="Profit per trader and total profit versus number of traders"
        series={[
          { y: r.per, x: r.Ns, color: C.s2, label: 'Profit per trader' },
          { y: r.tot, x: r.Ns, color: C.s1, label: 'Total profit, all traders' },
          { y: r.left, x: r.Ns, color: C.s3, dash: '5 4', label: 'Mispricing left after trading' },
        ]}
        refs={[{ x: r.N, color: C.ink, label: `N = ${r.N}` }, ...(r.F > 0 ? [{ y: r.F, color: C.s8, label: 'fixed cost F' }] : [])]}
        compact={compact}
        xLabel="number of traders N"
        height={compact ? 160 : 240}
      />
    )
  },
  readouts: (r) => [
    { label: 'Profit per trader', value: fmt(r.c.perTrader, 4), tone: r.c.perTrader < r.F ? 'bad' : 'good' },
    { label: 'Total profit (all traders)', value: fmt(r.c.total, 4) },
    { label: 'Mispricing removed', value: pct(r.c.alphaCaptured, 0) },
    { label: 'Max traders covering F', value: isFinite(r.maxN) ? String(r.maxN) : '∞' },
  ],
})

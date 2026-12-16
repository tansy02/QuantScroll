// Strategy-level simulations used by cards and the Research Lab. All results are
// SIMULATED from stated data-generating processes; none use market data.
import { RNG, hashSeed } from './rng'
import { ar1 } from './processes'
import { mean, std } from './stats'
import { sharpe, maxDrawdown } from './finance'

// ---------------------------------------------------------------- Pairs trading

export interface PairsResult {
  z: Float64Array
  pos: Int8Array
  gross: Float64Array // cumulative
  net: Float64Array // cumulative
  trades: number
  wins: number
  sharpeNet: number
  mddNet: number
}

/**
 * Z-score rule on a spread s_t. z_t uses the trailing `lookback` window ending at t
 * (information available at t). Position chosen at t earns pos_t·(s_{t+1} − s_t).
 * Enter at |z| > entry, exit when z crosses back inside ±exit, stop out beyond ±stop
 * (no re-entry until |z| < entry again). Cost is charged per unit change in position.
 */
export function pairsBacktest(s: ArrayLike<number>, entry: number, exit: number, stop: number, lookback: number, cost: number): PairsResult {
  const n = s.length
  const z = new Float64Array(n).fill(NaN)
  const pos = new Int8Array(n)
  const gross = new Float64Array(n)
  const net = new Float64Array(n)
  let cur = 0
  let blocked = 0 // direction blocked after a stop
  let trades = 0
  let wins = 0
  let tradePnl = 0
  let sum = 0
  let sum2 = 0
  for (let t = 0; t < n; t++) {
    sum += s[t]
    sum2 += s[t] * s[t]
    if (t >= lookback) {
      sum -= s[t - lookback]
      sum2 -= s[t - lookback] * s[t - lookback]
    }
    // pnl from the position held over (t-1, t]
    if (t > 0) {
      const g = pos[t - 1] * (s[t] - s[t - 1])
      gross[t] = gross[t - 1] + g
      net[t] = net[t - 1] + g
      tradePnl += g
    }
    if (t >= lookback - 1) {
      const m = sum / lookback
      const v = Math.max(1e-12, (sum2 - lookback * m * m) / (lookback - 1))
      z[t] = (s[t] - m) / Math.sqrt(v)
    }
    const zt = z[t]
    let next = cur
    if (!Number.isNaN(zt)) {
      if (Math.abs(zt) < entry) blocked = 0
      if (cur === 0) {
        if (zt > entry && zt < stop && blocked !== -1) next = -1
        else if (zt < -entry && zt > -stop && blocked !== 1) next = 1
      } else if (cur === 1) {
        if (zt >= -exit) next = 0
        else if (zt <= -stop) {
          next = 0
          blocked = 1
        }
      } else if (cur === -1) {
        if (zt <= exit) next = 0
        else if (zt >= stop) {
          next = 0
          blocked = -1
        }
      }
    }
    if (next !== cur) {
      const c = cost * Math.abs(next - cur)
      net[t] -= c
      if (cur !== 0) {
        trades++
        if (tradePnl - cost * 2 > 0) wins++
      }
      tradePnl = 0
    }
    pos[t] = next
    cur = next
  }
  const daily = new Float64Array(n - 1)
  for (let t = 1; t < n; t++) daily[t - 1] = net[t] - net[t - 1]
  return { z, pos, gross, net, trades, wins, sharpeNet: sharpe(daily), mddNet: maxDrawdown(net) }
}

// ---------------------------------------------------------------- Signal, turnover, costs

export interface CostResult {
  gross: Float64Array
  net: Float64Array
  srGross: number
  srNet: number
  turnoverPerYear: number
  breakEvenBps: number
}

/**
 * Signal s_t ~ AR(1) with half-life HL (unit variance). Next-day return
 * r_{t+1} = σ (IC·s_t + √(1 − IC²) ε). Position partially adjusts toward the
 * signal: w_t = w_{t−1} + η (s_t − w_{t−1}). Cost = c × |w_t − w_{t−1}|.
 */
export function signalCostBacktest(seed: number, halfLife: number, ic: number, costBps: number, eta: number, n = 2520, vol = 0.01): CostResult {
  const rng = new RNG(seed)
  const phi = Math.pow(0.5, 1 / halfLife)
  const s = ar1(rng, n + 1, phi, Math.sqrt(1 - phi * phi))
  const eps = rng.normals(n + 1)
  const c = costBps / 1e4
  const gross = new Float64Array(n + 1)
  const net = new Float64Array(n + 1)
  const dg = new Float64Array(n)
  const dn = new Float64Array(n)
  let w = 0
  let turnover = 0
  for (let t = 0; t < n; t++) {
    const wNew = w + eta * (s[t] - w)
    const tc = c * Math.abs(wNew - w)
    turnover += Math.abs(wNew - w)
    w = wNew
    const r = vol * (ic * s[t] + Math.sqrt(1 - ic * ic) * eps[t + 1])
    dg[t] = w * r
    dn[t] = w * r - tc
    gross[t + 1] = gross[t] + dg[t]
    net[t + 1] = net[t] + dn[t]
  }
  return {
    gross,
    net,
    srGross: sharpe(dg),
    srNet: sharpe(dn),
    turnoverPerYear: (turnover / n) * 252,
    breakEvenBps: turnover > 0 ? (mean(dg) / (turnover / n)) * 1e4 : Infinity,
  }
}

// ---------------------------------------------------------------- Momentum vs mean reversion

export interface MomMRResult {
  mom: Float64Array
  mr: Float64Array
  srMom: number
  srMr: number
  price: Float64Array
}

/** Returns follow AR(1) with autocorrelation φ and daily sd σ. Momentum: sign of the trailing k-day return; mean reversion: its negative. */
export function momentumVsMR(seed: number, phi: number, k: number, costBps: number, n = 2520, vol = 0.01): MomMRResult {
  const rng = new RNG(seed)
  const r = ar1(rng, n, phi, vol * Math.sqrt(1 - phi * phi))
  return momMRonReturns(r, k, costBps)
}

export function momMRonReturns(r: ArrayLike<number>, k: number, costBps: number): MomMRResult {
  const n = r.length
  const c = costBps / 1e4
  const mom = new Float64Array(n)
  const mr = new Float64Array(n)
  const price = new Float64Array(n)
  const dm: number[] = []
  const dr: number[] = []
  let roll = 0
  let prevPos = 0
  price[0] = 100
  for (let t = 0; t < n; t++) {
    if (t > 0) price[t] = price[t - 1] * (1 + r[t])
    roll += r[t]
    if (t >= k) roll -= r[t - k]
    if (t < k || t === n - 1) {
      mom[t] = t ? mom[t - 1] : 0
      mr[t] = t ? mr[t - 1] : 0
      continue
    }
    const pos = roll > 0 ? 1 : roll < 0 ? -1 : 0
    const tc = c * Math.abs(pos - prevPos)
    prevPos = pos
    const gm = pos * r[t + 1] - tc
    const gr = -pos * r[t + 1] - tc
    dm.push(gm)
    dr.push(gr)
    mom[t] = mom[t - 1] + gm
    mr[t] = mr[t - 1] + gr
  }
  mom[n - 1] = mom[n - 2]
  mr[n - 1] = mr[n - 2]
  return { mom, mr, srMom: sharpe(dm), srMr: sharpe(dr), price }
}

// ---------------------------------------------------------------- Overfitting

export interface OverfitResult {
  isSR: number[]
  oosSR: number[]
  best: number
  bestCurve: Float64Array
  splitIndex: number
}

/**
 * One simulated market (iid N(0, 1%) daily returns, no drift) and N random
 * long/short strategies whose position flips with probability 1/holding each day.
 * No strategy has any edge by construction.
 */
export function overfitExperiment(seed: number, N: number, isYears: number, oosYears: number, holding = 10): OverfitResult {
  const rng = new RNG(seed)
  const Tis = Math.round(isYears * 252)
  const T = Tis + Math.round(oosYears * 252)
  const r = rng.normals(T, 0.01)
  const isSR: number[] = []
  const oosSR: number[] = []
  const flip = 1 / holding
  const keepSeeds: number[] = []
  for (let i = 0; i < N; i++) {
    const sseed = hashSeed(seed, i, 7)
    keepSeeds.push(sseed)
    const g = new RNG(sseed)
    let pos = g.uniform() < 0.5 ? 1 : -1
    let s1 = 0, q1 = 0, s2 = 0, q2 = 0
    for (let t = 0; t < T; t++) {
      if (g.uniform() < flip) pos = -pos
      const p = pos * r[t]
      if (t < Tis) {
        s1 += p
        q1 += p * p
      } else {
        s2 += p
        q2 += p * p
      }
    }
    const n2 = T - Tis
    const m1 = s1 / Tis, v1 = (q1 - Tis * m1 * m1) / (Tis - 1)
    const m2 = s2 / n2, v2 = (q2 - n2 * m2 * m2) / (n2 - 1)
    isSR.push((m1 / Math.sqrt(v1)) * Math.sqrt(252))
    oosSR.push((m2 / Math.sqrt(v2)) * Math.sqrt(252))
  }
  let best = 0
  for (let i = 1; i < N; i++) if (isSR[i] > isSR[best]) best = i
  // rebuild the best strategy's equity curve
  const g = new RNG(keepSeeds[best])
  let pos = g.uniform() < 0.5 ? 1 : -1
  const bestCurve = new Float64Array(T + 1)
  for (let t = 0; t < T; t++) {
    if (g.uniform() < flip) pos = -pos
    bestCurve[t + 1] = bestCurve[t] + pos * r[t]
  }
  return { isSR, oosSR, best, bestCurve, splitIndex: Tis }
}

// ---------------------------------------------------------------- Cross-validation leakage

export type Scheme = 'shuffled' | 'blocked' | 'purged' | 'walkforward'

export interface CVResult {
  accuracy: Record<Scheme, number>
  /** role of each sample in fold 2 of each scheme: 0 train, 1 test, 2 purged/embargoed, 3 unused */
  layout: Record<Scheme, Uint8Array>
}

/**
 * Zero-signal dataset: returns r_t iid N(0,1); label y_t = sign(r_{t+1} + … + r_{t+h})
 * (overlapping when h > 1); two features that are AR(1) with persistence φ and
 * independent of everything. A k-nearest-neighbour classifier is evaluated under
 * four validation schemes. Any accuracy above ~50% is leakage, not skill.
 */
export function leakageCV(seed: number, n: number, h: number, phi: number, k: number, embargo: number): CVResult {
  const rng = new RNG(seed)
  const r = rng.normals(n + h + 1)
  const f1 = ar1(rng, n, phi, Math.sqrt(1 - phi * phi))
  const f2 = ar1(rng, n, phi, Math.sqrt(1 - phi * phi))
  const y = new Int8Array(n)
  for (let t = 0; t < n; t++) {
    let s = 0
    for (let i = 1; i <= h; i++) s += r[t + i]
    y[t] = s >= 0 ? 1 : -1
  }
  const K = 5
  const predict = (train: number[], i: number): number => {
    // k smallest distances (partial selection; k is small)
    const best: [number, number][] = []
    for (const j of train) {
      const d = (f1[i] - f1[j]) ** 2 + (f2[i] - f2[j]) ** 2
      if (best.length < k) {
        best.push([d, j])
        best.sort((a, b) => a[0] - b[0])
      } else if (d < best[k - 1][0]) {
        best[k - 1] = [d, j]
        best.sort((a, b) => a[0] - b[0])
      }
    }
    let vote = 0
    for (const [, j] of best) vote += y[j]
    return vote >= 0 ? 1 : -1
  }
  const accuracy = {} as Record<Scheme, number>
  const layout = {} as Record<Scheme, Uint8Array>
  const evalFolds = (scheme: Scheme, folds: { test: number[]; train: number[]; drop: number[] }[]) => {
    let correct = 0
    let total = 0
    for (const f of folds) {
      for (const i of f.test) {
        if (predict(f.train, i) === y[i]) correct++
        total++
      }
    }
    accuracy[scheme] = correct / total
    const L = new Uint8Array(n).fill(3)
    const f = folds[Math.min(1, folds.length - 1)]
    for (const i of f.train) L[i] = 0
    for (const i of f.test) L[i] = 1
    for (const i of f.drop) L[i] = 2
    layout[scheme] = L
  }
  const idx = Array.from({ length: n }, (_, i) => i)
  // shuffled K-fold
  const perm = new RNG(hashSeed(seed, 99)).shuffle([...idx])
  const fs = Math.floor(n / K)
  evalFolds(
    'shuffled',
    Array.from({ length: K }, (_, f) => {
      const test = perm.slice(f * fs, f === K - 1 ? n : (f + 1) * fs)
      const ts = new Set(test)
      return { test, train: idx.filter((i) => !ts.has(i)), drop: [] }
    }),
  )
  const blocks = Array.from({ length: K }, (_, f) => [f * fs, f === K - 1 ? n - 1 : (f + 1) * fs - 1] as const)
  evalFolds(
    'blocked',
    blocks.map(([a, b]) => ({ test: idx.slice(a, b + 1), train: idx.filter((i) => i < a || i > b), drop: [] })),
  )
  // purged + embargoed: drop training samples whose label window [j+1, j+h] overlaps the
  // test label span [a+1, b+h], plus `embargo` samples after the test block.
  evalFolds(
    'purged',
    blocks.map(([a, b]) => {
      const lo = a + 1 - h
      const hi = b + h - 1 + embargo
      const drop = idx.filter((i) => (i < a || i > b) && i >= lo && i <= hi)
      return { test: idx.slice(a, b + 1), train: idx.filter((i) => (i < a || i > b) && (i < lo || i > hi)), drop }
    }),
  )
  // walk-forward: 6 blocks, train on everything before block k (purged), test on block k
  const W = 6
  const ws = Math.floor(n / W)
  evalFolds(
    'walkforward',
    Array.from({ length: W - 1 }, (_, m) => {
      const a = (m + 1) * ws
      const b = m === W - 2 ? n - 1 : (m + 2) * ws - 1
      const cut = a - h // labels of j < a-h+1 end before a
      return { test: idx.slice(a, b + 1), train: idx.filter((i) => i < cut), drop: idx.filter((i) => i >= cut && i < a) }
    }),
  )
  return { accuracy, layout }
}

// ---------------------------------------------------------------- Market making

export interface MMParams {
  halfSpread: number
  informed: number
  arrival: number
  latency: number
  skew: number
  n: number
}

export interface MMResult {
  mid: Float64Array
  bid: Float64Array
  ask: Float64Array
  inv: Float64Array
  pnl: Float64Array
  capture: Float64Array
  adverse: Float64Array
  fills: number
  informedFills: number
}

/** See finance.mmExpectedPnl for the model. Mid is a Gaussian random walk with unit step sd (ticks). */
export function marketMaker(seed: number, p: MMParams): MMResult {
  const rng = new RNG(seed)
  const n = p.n
  const mid = new Float64Array(n + 1)
  for (let t = 1; t <= n; t++) mid[t] = mid[t - 1] + rng.normal()
  const bid = new Float64Array(n)
  const ask = new Float64Array(n)
  const inv = new Float64Array(n + 1)
  const pnl = new Float64Array(n + 1)
  const capture = new Float64Array(n + 1)
  const adverse = new Float64Array(n + 1)
  let q = 0
  let cash = 0
  let fills = 0
  let inf = 0
  let cap = 0
  let adv = 0
  for (let t = 0; t < n; t++) {
    const ref = mid[Math.max(0, t - p.latency)]
    bid[t] = ref - p.halfSpread - p.skew * q
    ask[t] = ref + p.halfSpread - p.skew * q
    if (rng.uniform() < p.arrival) {
      const informed = rng.uniform() < p.informed
      let side = 0
      if (informed) {
        const v = mid[t + 1]
        if (v > ask[t]) side = 1
        else if (v < bid[t]) side = -1
      } else side = rng.uniform() < 0.5 ? 1 : -1
      if (side === 1) {
        cash += ask[t]
        q -= 1
        cap += ask[t] - mid[t]
        adv += -(mid[t + 1] - mid[t])
      } else if (side === -1) {
        cash -= bid[t]
        q += 1
        cap += mid[t] - bid[t]
        adv += mid[t + 1] - mid[t]
      }
      if (side !== 0) {
        fills++
        if (informed) inf++
      }
    }
    inv[t + 1] = q
    pnl[t + 1] = cash + q * mid[t + 1]
    capture[t + 1] = cap
    adverse[t + 1] = adv
  }
  return { mid, bid, ask, inv, pnl, capture, adverse, fills, informedFills: inf }
}

export function summary(x: ArrayLike<number>) {
  return { mean: mean(x), sd: std(x) }
}

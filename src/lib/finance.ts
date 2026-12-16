// Finance helpers: performance statistics, execution, simple equilibrium models.
import { mean, std, normCdf, normPdf } from './stats'

/** Annualised Sharpe ratio of per-period returns (risk-free assumed 0). */
export function sharpe(r: ArrayLike<number>, periodsPerYear = 252): number {
  const s = std(r)
  return s > 0 ? (mean(r) / s) * Math.sqrt(periodsPerYear) : 0
}

/**
 * Asymptotic standard error of the *per-period* Sharpe ratio estimator under iid
 * normal returns (Lo 2002): SE ≈ √((1 + SR²/2) / T).
 */
export function sharpeSE(srPerPeriod: number, T: number): number {
  return Math.sqrt((1 + 0.5 * srPerPeriod * srPerPeriod) / T)
}

export function maxDrawdown(equity: ArrayLike<number>): number {
  let peak = -Infinity
  let mdd = 0
  for (let i = 0; i < equity.length; i++) {
    peak = Math.max(peak, equity[i])
    mdd = Math.max(mdd, peak - equity[i])
  }
  return mdd
}

/** Expected P&L per trade: p·W − (1−p)·L − c. */
export function expectancy(p: number, win: number, loss: number, cost = 0): number {
  return p * win - (1 - p) * loss - cost
}

/** Win rate at which expectancy is zero: p* = (L + c) / (W + L). */
export function breakEvenWinRate(win: number, loss: number, cost = 0): number {
  return (loss + cost) / (win + loss)
}

// ---------------------------------------------------------------- Order book

export interface Level {
  price: number
  size: number
}

export interface Book {
  bids: Level[] // best (highest) first
  asks: Level[] // best (lowest) first
  mid: number
}

export function makeBook(mid: number, tick: number, spreadTicks: number, depth: number, levels: number, growth = 0): Book {
  const half = (spreadTicks * tick) / 2
  const bids: Level[] = []
  const asks: Level[] = []
  for (let i = 0; i < levels; i++) {
    const size = Math.round(depth * (1 + growth * i))
    asks.push({ price: +(mid + half + i * tick).toFixed(6), size })
    bids.push({ price: +(mid - half - i * tick).toFixed(6), size })
  }
  return { bids, asks, mid }
}

export interface Fill {
  price: number
  qty: number
}

/** Walk one side of the book with a marketable order of `qty`. */
export function walkBook(side: Level[], qty: number): { fills: Fill[]; filled: number; vwap: number; levelsUsed: number } {
  let rem = qty
  const fills: Fill[] = []
  for (const lv of side) {
    if (rem <= 0) break
    const q = Math.min(rem, lv.size)
    fills.push({ price: lv.price, qty: q })
    rem -= q
  }
  const filled = qty - Math.max(0, rem)
  const notional = fills.reduce((s, f) => s + f.price * f.qty, 0)
  return { fills, filled, vwap: filled > 0 ? notional / filled : NaN, levelsUsed: fills.length }
}

// ---------------------------------------------------------------- Crowding

/**
 * Stylised Cournot model of N identical traders sharing one signal of size α with
 * linear price impact λ: trader i earns x_i (α − λ Σ_j x_j). Symmetric equilibrium
 * x* = α / (λ (N+1)), profit per trader α² / (λ (N+1)²), total N α² / (λ (N+1)²).
 */
export function cournot(alpha: number, lambda: number, N: number) {
  const x = alpha / (lambda * (N + 1))
  const perTrader = (alpha * alpha) / (lambda * (N + 1) ** 2)
  return { x, perTrader, total: N * perTrader, priceMove: lambda * N * x, alphaCaptured: N / (N + 1) }
}

// ---------------------------------------------------------------- Multiple testing

/** Positive predictive value P(real | significant) = power·π / (power·π + α(1−π)). */
export function ppv(prior: number, power: number, alpha: number): number {
  return (power * prior) / (power * prior + alpha * (1 - prior))
}

/** Benjamini–Hochberg adjusted p-values (step-up). */
export function bhAdjust(p: number[]): number[] {
  const n = p.length
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0])
  const adj = new Array<number>(n)
  let prev = 1
  for (let k = n - 1; k >= 0; k--) {
    const [v, i] = order[k]
    prev = Math.min(prev, (v * n) / (k + 1))
    adj[i] = prev
  }
  return adj
}

/** Holm step-down adjusted p-values. */
export function holmAdjust(p: number[]): number[] {
  const n = p.length
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0])
  const adj = new Array<number>(n)
  let prev = 0
  order.forEach(([v, i], k) => {
    prev = Math.max(prev, Math.min(1, (n - k) * v))
    adj[i] = prev
  })
  return adj
}

// ---------------------------------------------------------------- Market making

/** E[(D − h)^+] for D ~ N(0, s²). */
export function normalCallExcess(h: number, s: number): number {
  const z = h / s
  return s * (normPdf(z) - z * (1 - normCdf(z)))
}

/**
 * Expected P&L per order arrival for a market maker quoting ±h around a reference
 * mid that is `latency` steps stale, when the mid is a Gaussian random walk with
 * step sd σ, a fraction π of arrivals are informed (they know the next mid and
 * trade only when it lies outside the quotes) and the rest trade at random.
 *   E = (1−π)·h − π · 2·E[(D − h)^+],   D ~ N(0, (latency+1)σ²)
 * (No inventory skew.)
 */
export function mmExpectedPnl(h: number, pi: number, latency: number, sigma = 1): number {
  const s = sigma * Math.sqrt(latency + 1)
  return (1 - pi) * h - pi * 2 * normalCallExcess(h, s)
}

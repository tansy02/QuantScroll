// Stochastic processes used by the simulations. Each generator states its model
// exactly so the chart and the equations on the card describe the same thing.
import { RNG } from './rng'
import { linreg } from './stats'

const LOG_SQRT2PI = 0.5 * Math.log(2 * Math.PI)
const logNormPdf = (x: number, mu: number, sd: number) => -0.5 * ((x - mu) / sd) ** 2 - Math.log(sd) - LOG_SQRT2PI

/** Arithmetic random walk S_k = S_0 + Σ (μ + σ ε_i), ε_i ~ N(0,1). Returns n+1 points. */
export function randomWalk(rng: RNG, n: number, sigma = 1, drift = 0, s0 = 0): Float64Array {
  const out = new Float64Array(n + 1)
  out[0] = s0
  for (let i = 1; i <= n; i++) out[i] = out[i - 1] + drift + sigma * rng.normal()
  return out
}

/**
 * Geometric Brownian motion dS = μ S dt + σ S dW, simulated with the exact
 * log-normal transition S_{t+Δ} = S_t exp((μ - σ²/2)Δ + σ √Δ Z). No discretisation error.
 */
export function gbm(rng: RNG, n: number, dt: number, mu: number, sigma: number, s0 = 1): Float64Array {
  const out = new Float64Array(n + 1)
  out[0] = s0
  const a = (mu - 0.5 * sigma * sigma) * dt
  const b = sigma * Math.sqrt(dt)
  for (let i = 1; i <= n; i++) out[i] = out[i - 1] * Math.exp(a + b * rng.normal())
  return out
}

export interface OUParams {
  theta: number // mean-reversion speed
  mu: number // long-run mean
  sigma: number // diffusion volatility
}

/**
 * Ornstein–Uhlenbeck dX = θ(μ − X)dt + σ dW, exact transition:
 * X_{t+Δ} = μ + (X_t − μ)e^{−θΔ} + σ √((1 − e^{−2θΔ}) / (2θ)) Z.
 */
export function ouPath(rng: RNG, p: OUParams, x0: number, n: number, dt: number): Float64Array {
  const out = new Float64Array(n + 1)
  out[0] = x0
  const e = Math.exp(-p.theta * dt)
  const sd = p.sigma * Math.sqrt((1 - Math.exp(-2 * p.theta * dt)) / (2 * p.theta))
  for (let i = 1; i <= n; i++) out[i] = p.mu + (out[i - 1] - p.mu) * e + sd * rng.normal()
  return out
}

/** Exact OU moments given X_0 = x0. */
export function ouMoments(p: OUParams, x0: number, t: number): { mean: number; sd: number } {
  return {
    mean: p.mu + (x0 - p.mu) * Math.exp(-p.theta * t),
    sd: p.sigma * Math.sqrt((1 - Math.exp(-2 * p.theta * t)) / (2 * p.theta)),
  }
}

/**
 * Fit OU by regressing X_{t+1} on X_t (AR(1) / exact-discretisation MLE up to the
 * variance denominator). b = e^{−θΔ} ⇒ θ̂ = −ln b / Δ, μ̂ = a/(1−b),
 * σ̂ = sd(e) √(2θ̂ / (1 − b²)). Returns NaN θ if b ∉ (0, 1) (no mean reversion detected).
 */
export function fitOU(x: ArrayLike<number>, dt: number): { theta: number; mu: number; sigma: number; b: number; halfLife: number } {
  const xs = Array.from(x)
  const prev = xs.slice(0, -1)
  const next = xs.slice(1)
  const { a, b, resid } = linreg(next, prev)
  let ss = 0
  for (const r of resid) ss += r * r
  const sdE = Math.sqrt(ss / (resid.length - 2))
  if (!(b > 0 && b < 1)) return { theta: NaN, mu: NaN, sigma: NaN, b, halfLife: Infinity }
  const theta = -Math.log(b) / dt
  return { theta, mu: a / (1 - b), sigma: sdE * Math.sqrt((2 * theta) / (1 - b * b)), b, halfLife: Math.LN2 / theta }
}

/** AR(1): x_t = φ x_{t-1} + σ ε_t, started from its stationary distribution when |φ|<1. */
export function ar1(rng: RNG, n: number, phi: number, sigma = 1): Float64Array {
  const out = new Float64Array(n)
  out[0] = Math.abs(phi) < 1 ? (sigma / Math.sqrt(1 - phi * phi)) * rng.normal() : 0
  for (let i = 1; i < n; i++) out[i] = phi * out[i - 1] + sigma * rng.normal()
  return out
}

export interface GarchParams {
  omega: number
  alpha: number
  beta: number
}

/**
 * GARCH(1,1): r_t = σ_t z_t, σ²_t = ω + α r²_{t−1} + β σ²_{t−1}. z_t ~ N(0,1) or a
 * unit-variance Student-t. σ²_0 is the unconditional variance when α + β < 1.
 * A burn-in of 500 steps is discarded so the start value doesn't matter.
 */
export function garch(rng: RNG, n: number, p: GarchParams, innov: 'normal' | 't5' = 'normal'): { r: Float64Array; sigma: Float64Array } {
  const burn = 500
  const r = new Float64Array(n)
  const s = new Float64Array(n)
  const pers = p.alpha + p.beta
  let v = pers < 1 ? p.omega / (1 - pers) : p.omega
  let prevR = 0
  const tScale = Math.sqrt(3 / 5)
  for (let i = -burn; i < n; i++) {
    v = p.omega + p.alpha * prevR * prevR + p.beta * v
    const z = innov === 'normal' ? rng.normal() : rng.studentT(5) * tScale
    const ret = Math.sqrt(v) * z
    if (i >= 0) {
      r[i] = ret
      s[i] = Math.sqrt(v)
    }
    prevR = ret
  }
  return { r, sigma: s }
}

/** Theoretical (non-excess) kurtosis of GARCH(1,1) with normal shocks; Infinity if the 4th moment doesn't exist. */
export function garchKurtosis(p: GarchParams): number {
  const s = p.alpha + p.beta
  const den = 1 - s * s - 2 * p.alpha * p.alpha
  if (den <= 0) return Infinity
  return (3 * (1 - s * s)) / den
}

// ---------------------------------------------------------------- Hidden Markov model

export interface HMM2 {
  /** P(stay in state 0), P(stay in state 1) */
  p00: number
  p11: number
  mu: [number, number]
  sd: [number, number]
}

export function simulateHMM(rng: RNG, n: number, m: HMM2): { y: Float64Array; z: Uint8Array } {
  const y = new Float64Array(n)
  const z = new Uint8Array(n)
  const pi1 = (1 - m.p00) / (2 - m.p00 - m.p11)
  let s = rng.uniform() < pi1 ? 1 : 0
  for (let t = 0; t < n; t++) {
    if (t > 0) {
      const stay = s === 0 ? m.p00 : m.p11
      if (rng.uniform() > stay) s = 1 - s
    }
    z[t] = s
    y[t] = m.mu[s] + m.sd[s] * rng.normal()
  }
  return { y, z }
}

/**
 * Forward filter P(z_t = 1 | y_1..y_t) and forward–backward smoother P(z_t = 1 | y_1..y_T)
 * for a 2-state Gaussian HMM with known parameters (scaled recursions, Rabiner 1989).
 */
export function hmmFilterSmooth(y: ArrayLike<number>, m: HMM2): { filtered: Float64Array; smoothed: Float64Array; logLik: number } {
  const n = y.length
  const A = [
    [m.p00, 1 - m.p00],
    [1 - m.p11, m.p11],
  ]
  const pi1 = (1 - m.p00) / (2 - m.p00 - m.p11)
  const init = [1 - pi1, pi1]
  const alpha: number[][] = []
  const c: number[] = []
  let logLik = 0
  // Emission densities are scaled by a per-step constant k_t (the larger of the two) so a
  // far outlier cannot underflow both to 0 and turn every later probability into NaN.
  // The scale cancels in the normalised filter/smoother; logLik adds log k_t back.
  const emis = (v: number): [number, number, number] => {
    const l0 = logNormPdf(v, m.mu[0], m.sd[0]), l1 = logNormPdf(v, m.mu[1], m.sd[1])
    const k = Math.max(l0, l1)
    return [Math.exp(l0 - k), Math.exp(l1 - k), k]
  }
  for (let t = 0; t < n; t++) {
    const [e0, e1, lk] = emis(y[t])
    const b = [e0, e1]
    let a0: number, a1: number
    if (t === 0) {
      a0 = init[0] * b[0]
      a1 = init[1] * b[1]
    } else {
      const p = alpha[t - 1]
      a0 = (p[0] * A[0][0] + p[1] * A[1][0]) * b[0]
      a1 = (p[0] * A[0][1] + p[1] * A[1][1]) * b[1]
    }
    const s = a0 + a1
    c.push(s)
    logLik += Math.log(s) + lk
    alpha.push([a0 / s, a1 / s])
  }
  const filtered = new Float64Array(n)
  for (let t = 0; t < n; t++) filtered[t] = alpha[t][1]
  // backward pass (scaled by the same constants)
  const beta: number[][] = new Array(n)
  beta[n - 1] = [1, 1]
  for (let t = n - 2; t >= 0; t--) {
    const [e0, e1] = emis(y[t + 1])
    const b = [e0, e1]
    const nb = beta[t + 1]
    const b0 = (A[0][0] * b[0] * nb[0] + A[0][1] * b[1] * nb[1]) / c[t + 1]
    const b1 = (A[1][0] * b[0] * nb[0] + A[1][1] * b[1] * nb[1]) / c[t + 1]
    beta[t] = [b0, b1]
  }
  const smoothed = new Float64Array(n)
  for (let t = 0; t < n; t++) {
    const g0 = alpha[t][0] * beta[t][0]
    const g1 = alpha[t][1] * beta[t][1]
    smoothed[t] = g1 / (g0 + g1)
  }
  return { filtered, smoothed, logLik }
}

// ---------------------------------------------------------------- Kalman filter

/**
 * Scalar-state Kalman filter for a time-varying hedge ratio:
 *   state:       β_t = β_{t−1} + w_t,  w ~ N(0, q)
 *   observation: y_t = β_t x_t + v_t,  v ~ N(0, r)
 * Returns the *prior* estimate β_{t|t−1} (usable for trading at t without look-ahead)
 * and the posterior β_{t|t}.
 */
export function kalmanHedge(y: ArrayLike<number>, x: ArrayLike<number>, q: number, r: number, beta0 = 0, P0 = 1e3): { prior: Float64Array; post: Float64Array; P: Float64Array } {
  const n = y.length
  const prior = new Float64Array(n)
  const post = new Float64Array(n)
  const Ps = new Float64Array(n)
  let b = beta0
  let P = P0
  for (let t = 0; t < n; t++) {
    const Pm = P + q
    prior[t] = b
    const S = x[t] * x[t] * Pm + r
    const K = (Pm * x[t]) / S
    b = b + K * (y[t] - b * x[t])
    P = (1 - K * x[t]) * Pm
    post[t] = b
    Ps[t] = P
  }
  return { prior, post, P: Ps }
}

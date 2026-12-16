// Monte Carlo checks: simulated paths must agree with the closed-form moments stated on the cards.
import { describe, expect, it } from 'vitest'
import { RNG } from '../src/lib/rng'
import * as P from '../src/lib/processes'
import { mean, std, variance, acf, kurtosis, corr } from '../src/lib/stats'

describe('RNG', () => {
  it('is reproducible for a fixed seed', () => {
    const a = new RNG(123).normals(5)
    const b = new RNG(123).normals(5)
    expect(Array.from(a)).toEqual(Array.from(b))
  })
  it('normal sampler has mean 0, variance 1', () => {
    const z = new RNG(1).normals(200_000)
    expect(Math.abs(mean(z))).toBeLessThan(0.01)
    expect(Math.abs(variance(z) - 1)).toBeLessThan(0.01)
    expect(Math.abs(kurtosis(z) - 3)).toBeLessThan(0.05)
  })
  it('chi-square and Student-t moments', () => {
    const g = new RNG(2)
    const c = Array.from({ length: 100_000 }, () => g.chiSquare(7))
    expect(mean(c)).toBeCloseTo(7, 1)
    expect(variance(c) / 14).toBeCloseTo(1, 1)
    const t = Array.from({ length: 200_000 }, () => g.studentT(5))
    expect(variance(t) / (5 / 3)).toBeCloseTo(1, 1)
  })
})

describe('random walk: sd grows like sigma * sqrt(n)', () => {
  it('cross-sectional sd at n=400', () => {
    const g = new RNG(3)
    const ends = Array.from({ length: 20_000 }, () => P.randomWalk(g, 400, 1.5)[400])
    expect(std(ends) / (1.5 * 20)).toBeCloseTo(1, 1)
  })
})

describe('GBM', () => {
  it('E[S_T] = S0 e^{mu T}, median = S0 e^{(mu - s^2/2) T}', () => {
    const g = new RNG(4)
    const mu = 0.08, s = 0.3, T = 5
    const ends = Array.from({ length: 100_000 }, () => P.gbm(g, 20, T / 20, mu, s, 1)[20])
    expect(mean(ends) / Math.exp(mu * T)).toBeCloseTo(1, 1)
    const sorted = [...ends].sort((a, b) => a - b)
    expect(sorted[50_000] / Math.exp((mu - s * s / 2) * T)).toBeCloseTo(1, 1)
  })
})

describe('Ornstein–Uhlenbeck', () => {
  const p = { theta: 2, mu: 1, sigma: 0.8 }
  it('exact transition reproduces the closed-form mean and sd', () => {
    const g = new RNG(5)
    const t = 0.6, n = 30
    const ends = Array.from({ length: 50_000 }, () => P.ouPath(g, p, 3, n, t / n)[n])
    const m = P.ouMoments(p, 3, t)
    expect(mean(ends)).toBeCloseTo(m.mean, 2)
    expect(std(ends) / m.sd).toBeCloseTo(1, 1)
  })
  it('stationary sd = sigma / sqrt(2 theta) and fitOU recovers theta on a long path', () => {
    const g = new RNG(6)
    const x = P.ouPath(g, p, 1, 200_000, 0.01)
    expect(std(x) / (0.8 / Math.sqrt(4))).toBeCloseTo(1, 1)
    const f = P.fitOU(x, 0.01)
    expect(f.theta / 2).toBeCloseTo(1, 1)
    expect(f.halfLife).toBeCloseTo(Math.LN2 / 2, 1)
    expect(f.sigma / 0.8).toBeCloseTo(1, 2)
  })
})

describe('GARCH(1,1)', () => {
  it('unconditional variance and kurtosis match theory; returns uncorrelated, squares autocorrelated', () => {
    const g = new RNG(7)
    const par = { omega: 0.05, alpha: 0.08, beta: 0.85 }
    const { r } = P.garch(g, 400_000, par)
    expect(variance(r) / (0.05 / (1 - 0.93))).toBeCloseTo(1, 1)
    expect(kurtosis(r) / P.garchKurtosis(par)).toBeCloseTo(1, 0)
    expect(Math.abs(acf(r, 1)[0])).toBeLessThan(0.01)
    expect(acf(Array.from(r, (v) => v * v), 1)[0]).toBeGreaterThan(0.1)
  })
})

describe('HMM forward filter', () => {
  const m: P.HMM2 = { p00: 0.97, p11: 0.9, mu: [0, 0], sd: [1, 3] }
  it('matches brute-force enumeration for a short sequence', () => {
    const y = [0.3, -2.5, 4.1, 0.2]
    const res = P.hmmFilterSmooth(y, m)
    // brute force over all 2^4 paths
    const A = [[0.97, 0.03], [0.1, 0.9]]
    const pi1 = 0.03 / 0.13
    const pdf = (v: number, s: number) => Math.exp(-0.5 * (v / s) ** 2) / (Math.sqrt(2 * Math.PI) * s)
    let total = 0
    const marg = [0, 0, 0, 0]
    for (let mask = 0; mask < 16; mask++) {
      const z = [0, 1, 2, 3].map((i) => (mask >> i) & 1)
      let pr = (z[0] ? pi1 : 1 - pi1) * pdf(y[0], m.sd[z[0]])
      for (let t = 1; t < 4; t++) pr *= A[z[t - 1]][z[t]] * pdf(y[t], m.sd[z[t]])
      total += pr
      z.forEach((s, t) => { if (s) marg[t] += pr })
    }
    marg.forEach((v, t) => expect(res.smoothed[t]).toBeCloseTo(v / total, 10))
    expect(res.logLik).toBeCloseTo(Math.log(total), 10)
    expect(res.filtered[3]).toBeCloseTo(res.smoothed[3], 12) // last filtered = last smoothed
  })
  it('smoothing classifies better than filtering on a long simulation', () => {
    const g = new RNG(8)
    const { y, z } = P.simulateHMM(g, 5000, m)
    const r = P.hmmFilterSmooth(y, m)
    const acc = (p: Float64Array) => p.reduce((s, v, i) => s + ((v > 0.5 ? 1 : 0) === z[i] ? 1 : 0), 0) / z.length
    expect(acc(r.smoothed)).toBeGreaterThanOrEqual(acc(r.filtered))
    expect(acc(r.filtered)).toBeGreaterThan(0.85)
  })
})

describe('Kalman hedge ratio', () => {
  it('with q = 0 and diffuse prior, converges to the OLS slope through the origin', () => {
    const g = new RNG(9)
    const x = Array.from({ length: 500 }, () => 50 + 5 * g.normal())
    const y = x.map((v) => 1.3 * v + g.normal())
    const k = P.kalmanHedge(y, x, 0, 1, 0, 1e8)
    const ols = x.reduce((s, v, i) => s + v * y[i], 0) / x.reduce((s, v) => s + v * v, 0)
    expect(k.post[499]).toBeCloseTo(ols, 6)
  })
  it('AR(1) helper has the requested lag-1 autocorrelation', () => {
    const x = P.ar1(new RNG(10), 100_000, 0.6)
    expect(corr(x.slice(1), x.slice(0, -1))).toBeCloseTo(0.6, 1)
  })
})

describe('HMM numerical robustness', () => {
  it('a far outlier does not underflow the filter to NaN', async () => {
    const { hmmFilterSmooth } = await import('../src/lib/processes')
    const y = [0.1, -0.3, 60, 0.2, -0.1]
    const r = hmmFilterSmooth(y, { p00: 0.98, p11: 0.95, mu: [0, 0], sd: [0.5, 1] })
    for (const v of [...r.filtered, ...r.smoothed]) expect(Number.isFinite(v)).toBe(true)
    expect(Number.isFinite(r.logLik)).toBe(true)
    expect(r.filtered[2]).toBeGreaterThan(0.99) // the outlier belongs to the wider regime
  })
})


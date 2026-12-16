import { describe, expect, it } from 'vitest'
import * as F from '../src/lib/finance'
import * as E from '../src/lib/experiments'
import { RNG } from '../src/lib/rng'
import { mean, normCdf, normPdf } from '../src/lib/stats'
import { quality, review, newCard, DAY } from '../src/lib/srs'

describe('expectancy', () => {
  it('70% win rate with 1:3 payoff loses money', () => {
    expect(F.expectancy(0.7, 1, 3)).toBeCloseTo(-0.2, 12)
    expect(F.breakEvenWinRate(1, 3)).toBeCloseTo(0.75, 12)
    expect(F.expectancy(F.breakEvenWinRate(1, 3, 0.1), 1, 3, 0.1)).toBeCloseTo(0, 12)
  })
})

describe('Sharpe ratio', () => {
  it('standard error formula (Lo 2002) matches simulation', () => {
    const g = new RNG(11)
    const T = 252, sr = 0.1
    const ests = Array.from({ length: 4000 }, () => {
      const r = g.normals(T, 1, sr)
      return F.sharpe(r, 1)
    })
    const sd = Math.sqrt(ests.reduce((s, v) => s + (v - mean(ests)) ** 2, 0) / (ests.length - 1))
    expect(sd / F.sharpeSE(sr, T)).toBeCloseTo(1, 1)
  })
})

describe('order book', () => {
  it('walking the book: VWAP and levels', () => {
    const b = F.makeBook(100, 0.01, 1, 100, 10)
    const w = F.walkBook(b.asks, 250)
    expect(w.levelsUsed).toBe(3)
    expect(w.vwap).toBeCloseTo((100.005 * 100 + 100.015 * 100 + 100.025 * 50) / 250, 10)
  })
})

describe('Cournot crowding', () => {
  it('equilibrium is a best response and profits fall like 1/(N+1)^2', () => {
    const a = 1, l = 2, N = 4
    const c = F.cournot(a, l, N)
    // best response of trader 1 to others at x*: argmax x (a - l(x + (N-1)x*)) = (a - l(N-1)x*)/(2l)
    expect((a - l * (N - 1) * c.x) / (2 * l)).toBeCloseTo(c.x, 12)
    expect(F.cournot(a, l, 1).perTrader / c.perTrader).toBeCloseTo(25 / 4, 12)
  })
})

describe('multiple testing', () => {
  it('PPV and BH/Holm adjustments', () => {
    expect(F.ppv(0.1, 0.5, 0.05)).toBeCloseTo(0.05 / (0.05 + 0.045), 12)
    // statsmodels.multipletests([0.01,0.04,0.03,0.005], method='fdr_bh') -> [0.02,0.04,0.04,0.02]
    const bh = F.bhAdjust([0.01, 0.04, 0.03, 0.005])
    ;[0.02, 0.04, 0.04, 0.02].forEach((v, i) => expect(bh[i]).toBeCloseTo(v, 12))
    // holm -> [0.03, 0.06, 0.06, 0.02]
    const hm = F.holmAdjust([0.01, 0.04, 0.03, 0.005])
    ;[0.03, 0.06, 0.06, 0.02].forEach((v, i) => expect(hm[i]).toBeCloseTo(v, 12))
  })
})

describe('market maker', () => {
  it('normalCallExcess closed form', () => {
    expect(F.normalCallExcess(0, 1)).toBeCloseTo(normPdf(0), 12)
    expect(F.normalCallExcess(1, 2)).toBeCloseTo(2 * (normPdf(0.5) - 0.5 * (1 - normCdf(0.5))), 12)
  })
  it('simulated P&L per arrival matches theory (no skew)', () => {
    for (const latency of [0, 3]) {
      const p = { halfSpread: 1, informed: 0.3, arrival: 1, latency, skew: 0, n: 200_000 }
      const r = E.marketMaker(17, p)
      // inventory P&L is zero-mean but very noisy without skew; compare spread capture + one-step markout
      const sim = (r.capture[p.n] + r.adverse[p.n]) / p.n
      const th = F.mmExpectedPnl(1, 0.3, latency)
      expect(Math.abs(sim - th)).toBeLessThan(0.02)
    }
  })
})

describe('experiments', () => {
  it('leakage: shuffled CV beats 50% on a zero-signal dataset, walk-forward does not', () => {
    const r = E.leakageCV(3, 600, 10, 0.99, 5, 10)
    expect(r.accuracy.shuffled).toBeGreaterThan(0.6)
    expect(Math.abs(r.accuracy.walkforward - 0.5)).toBeLessThan(0.1)
    expect(Math.abs(r.accuracy.purged - 0.5)).toBeLessThan(0.1)
  })
  it('overfitting: best in-sample Sharpe of noise strategies has ~zero out-of-sample Sharpe on average', () => {
    let oos = 0, is = 0
    for (let s = 0; s < 20; s++) {
      const r = E.overfitExperiment(100 + s, 200, 3, 2)
      oos += r.oosSR[r.best]
      is += r.isSR[r.best]
    }
    expect(is / 20).toBeGreaterThan(1.2)
    expect(Math.abs(oos / 20)).toBeLessThan(0.35)
  })
  it('momentum gross Sharpe matches theory for AR(1) returns, k = 1', () => {
    const phi = 0.1
    const r = E.momentumVsMR(5, phi, 1, 0, 252 * 400)
    const th = (phi * Math.sqrt(2 / Math.PI)) / Math.sqrt(1 - (2 * phi * phi) / Math.PI) * Math.sqrt(252)
    expect(r.srMom / th).toBeCloseTo(1, 1)
    expect(r.srMr).toBeCloseTo(-r.srMom, 6)
  })
  it('cost backtest: gross Sharpe ~ IC sqrt(252)/sqrt(1+IC^2) when eta = 1', () => {
    const r = E.signalCostBacktest(9, 5, 0.1, 0, 1, 252 * 200)
    expect(r.srGross / (0.1 * Math.sqrt(252) / Math.sqrt(1.01))).toBeCloseTo(1, 1)
    expect(r.srNet).toBeCloseTo(r.srGross, 12)
  })
  it('pairs backtest on a strongly mean-reverting spread makes gross money', () => {
    const g = new RNG(4)
    const s = [0]
    for (let t = 1; t < 3000; t++) s.push(0.8 * s[t - 1] + g.normal())
    const r = E.pairsBacktest(s, 1.5, 0.3, 4, 60, 0)
    expect(r.gross[2999]).toBeGreaterThan(0)
    expect(r.trades).toBeGreaterThan(50)
  })
})

describe('spaced repetition', () => {
  it('confident errors are scheduled soonest; successes expand the interval', () => {
    expect(quality(false, 3)).toBe(0)
    expect(quality(true, 3)).toBe(5)
    let c = newCard(0)
    c = review(c, 5, 0)
    expect(c.due).toBe(DAY)
    c = review(c, 5, DAY)
    expect(c.interval).toBe(3)
    c = review(c, 4, 4 * DAY)
    expect(c.interval).toBeGreaterThan(3)
    const lapse = review(c, 0, 10 * DAY)
    expect(lapse.reps).toBe(0)
    expect(lapse.due - 10 * DAY).toBe(10 * 60_000)
    expect(lapse.ease).toBeLessThan(c.ease)
  })
})

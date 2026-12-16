// Cross-checks against NumPy / SciPy / statsmodels values in fixtures/reference.json
// (regenerate with: python3 scripts/make_reference.py)
import { describe, expect, it } from 'vitest'
import ref from './fixtures/reference.json'
import * as S from '../src/lib/stats'

describe('stats vs SciPy/statsmodels reference', () => {
  it('ADF t-statistic matches statsmodels.adfuller (constant, fixed lags)', () => {
    expect(S.adf(ref.rw, 1).stat).toBeCloseTo(ref.adf_rw_lag1, 8)
    expect(S.adf(ref.ar, 1).stat).toBeCloseTo(ref.adf_ar_lag1, 8)
    expect(S.adf(ref.ar, 3).stat).toBeCloseTo(ref.adf_ar_lag3, 8)
  })
  it('ADF: random walk not rejected, AR(0.7) rejected at 5%', () => {
    expect(S.adf(ref.rw, 1).stat).toBeGreaterThan(S.ADF_CRIT_5)
    expect(S.adf(ref.ar, 1).stat).toBeLessThan(S.ADF_CRIT_5)
  })
  it('ACF matches statsmodels.acf', () => {
    const a = S.acf(ref.ar, 5)
    ref.acf_ar.forEach((v: number, i: number) => expect(a[i]).toBeCloseTo(v, 10))
  })
  it('OLS / correlation / Spearman', () => {
    const r = S.linreg(ref.y, ref.x)
    expect(r.b).toBeCloseTo(ref.ols_b, 10)
    expect(r.a).toBeCloseTo(ref.ols_a, 10)
    expect(S.corr(ref.x, ref.y)).toBeCloseTo(ref.corr_xy, 12)
    expect(S.spearman(ref.x, ref.y)).toBeCloseTo(ref.spearman_xy, 12)
  })
  it('moments', () => {
    expect(S.skewness(ref.expo)).toBeCloseTo(ref.skew_expo, 10)
    expect(S.kurtosis(ref.expo)).toBeCloseTo(ref.kurt_expo, 10)
  })
  it('normal CDF and inverse', () => {
    for (const [k, v] of Object.entries(ref.normcdf)) expect(Math.abs(S.normCdf(+k) - (v as number))).toBeLessThan(2e-7)
    for (const [k, v] of Object.entries(ref.norminv)) expect(S.normInv(+k)).toBeCloseTo(v as number, 6)
  })
  it('log-gamma, beta CDF and quantiles', () => {
    for (const [k, v] of Object.entries(ref.lgamma)) expect(S.lgamma(+k)).toBeCloseTo(v as number, 9)
    for (const [x, a, b, v] of ref.betacdf as number[][]) expect(S.betaCdf(x, a, b)).toBeCloseTo(v, 9)
    for (const [p, a, b, v] of ref.betaq as number[][]) expect(S.betaQuantile(p, a, b)).toBeCloseTo(v, 8)
  })
  it('expected maximum of N standard normals', () => {
    for (const [k, v] of Object.entries(ref.emax)) expect(S.expectedMaxStdNormal(+k)).toBeCloseTo(v as number, 5)
    // E[max of 2] = 1/sqrt(pi) exactly
    expect(S.expectedMaxStdNormal(2)).toBeCloseTo(1 / Math.sqrt(Math.PI), 6)
    // Bailey–López de Prado approximation within ~3% for N >= 10
    for (const N of [10, 100, 1000]) expect(Math.abs(S.expectedMaxApprox(N) / S.expectedMaxStdNormal(N) - 1)).toBeLessThan(0.03)
  })
  it('arcsine law: P(time positive < 10% or > 90%)', () => {
    const p = 1 - (S.arcsineCdf(0.9) - S.arcsineCdf(0.1))
    expect(p).toBeCloseTo(ref.arcsine_extreme, 12)
  })
  it('histogram density integrates to the in-range fraction', () => {
    const h = S.histogram([0.1, 0.2, 0.2, 0.9, 1.5], 0, 1, 10)
    expect(h.counts.reduce((a, b) => a + b, 0)).toBe(4)
    expect(h.density.reduce((a, b) => a + b * 0.1, 0)).toBeCloseTo(0.8, 12)
  })
})

describe('finite-sample critical values', () => {
  it('match statsmodels.tsa.adfvalues.mackinnoncrit (5%, constant)', () => {
    // values printed by statsmodels 0.14: mackinnoncrit(N, 'c', nobs)[1]
    const ref: [number, 1 | 2, number][] = [[100, 1, -2.89090644], [500, 1, -2.86733785632], [100, 2, -3.3979133], [2000, 2, -3.33918675575]]
    for (const [n, k, v] of ref) expect(S.adfCrit5(n, k)).toBeCloseTo(v, 7)
  })
})


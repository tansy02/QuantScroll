// Core statistics. Pure functions, no dependencies, unit-tested in tests/stats.test.ts
// and cross-checked against SciPy / NumPy reference values.

export type Vec = ArrayLike<number>

export function sum(x: Vec): number {
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i]
  return s
}

export function mean(x: Vec): number {
  return x.length ? sum(x) / x.length : NaN
}

/** Sample variance (ddof = 1 by default). */
export function variance(x: Vec, ddof = 1): number {
  const n = x.length
  if (n - ddof <= 0) return NaN
  const m = mean(x)
  let s = 0
  for (let i = 0; i < n; i++) s += (x[i] - m) ** 2
  return s / (n - ddof)
}

export function std(x: Vec, ddof = 1): number {
  return Math.sqrt(variance(x, ddof))
}

export function cov(x: Vec, y: Vec, ddof = 1): number {
  const n = Math.min(x.length, y.length)
  const mx = mean(x)
  const my = mean(y)
  let s = 0
  for (let i = 0; i < n; i++) s += (x[i] - mx) * (y[i] - my)
  return s / (n - ddof)
}

/** Pearson correlation. */
export function corr(x: Vec, y: Vec): number {
  const n = Math.min(x.length, y.length)
  const mx = mean(x)
  const my = mean(y)
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    const a = x[i] - mx
    const b = y[i] - my
    sxy += a * b
    sxx += a * a
    syy += b * b
  }
  return sxy / Math.sqrt(sxx * syy)
}

function ranks(x: Vec): number[] {
  const idx = Array.from({ length: x.length }, (_, i) => i).sort((a, b) => x[a] - x[b])
  const r = new Array<number>(x.length)
  let i = 0
  while (i < idx.length) {
    let j = i
    while (j + 1 < idx.length && x[idx[j + 1]] === x[idx[i]]) j++
    const avg = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) r[idx[k]] = avg
    i = j + 1
  }
  return r
}

export function spearman(x: Vec, y: Vec): number {
  return corr(ranks(x), ranks(y))
}

/** Sample skewness (biased moment estimator, as scipy.stats.skew default). */
export function skewness(x: Vec): number {
  const m = mean(x)
  let m2 = 0
  let m3 = 0
  for (let i = 0; i < x.length; i++) {
    const d = x[i] - m
    m2 += d * d
    m3 += d * d * d
  }
  m2 /= x.length
  m3 /= x.length
  return m3 / Math.pow(m2, 1.5)
}

/** Sample kurtosis (non-excess; normal = 3; biased moment estimator). */
export function kurtosis(x: Vec): number {
  const m = mean(x)
  let m2 = 0
  let m4 = 0
  for (let i = 0; i < x.length; i++) {
    const d = x[i] - m
    m2 += d * d
    m4 += d * d * d * d
  }
  m2 /= x.length
  m4 /= x.length
  return m4 / (m2 * m2)
}

export function diff(x: Vec): Float64Array {
  const out = new Float64Array(Math.max(0, x.length - 1))
  for (let i = 1; i < x.length; i++) out[i - 1] = x[i] - x[i - 1]
  return out
}

export function cumsum(x: Vec, start = 0): Float64Array {
  const out = new Float64Array(x.length + 1)
  out[0] = start
  for (let i = 0; i < x.length; i++) out[i + 1] = out[i] + x[i]
  return out
}

export function linspace(a: number, b: number, n: number): number[] {
  if (n === 1) return [a]
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1))
}

/** Quantile with linear interpolation (NumPy default, "type 7"). Input need not be sorted. */
export function quantile(x: Vec, q: number): number {
  const s = Array.from(x).sort((a, b) => a - b)
  if (!s.length) return NaN
  const h = (s.length - 1) * q
  const lo = Math.floor(h)
  const hi = Math.ceil(h)
  return s[lo] + (h - lo) * (s[hi] - s[lo])
}

export interface Histogram {
  edges: number[]
  counts: number[]
  /** counts normalised to a density (area = fraction of sample inside [lo, hi]) */
  density: number[]
  n: number
}

export function histogram(x: Vec, lo: number, hi: number, bins: number): Histogram {
  const counts = new Array<number>(bins).fill(0)
  const w = (hi - lo) / bins
  for (let i = 0; i < x.length; i++) {
    const v = x[i]
    if (!(v >= lo && v <= hi)) continue
    let b = Math.floor((v - lo) / w)
    if (b === bins) b = bins - 1
    counts[b]++
  }
  const edges = Array.from({ length: bins + 1 }, (_, i) => lo + i * w)
  const density = counts.map((c) => c / (x.length * w))
  return { edges, counts, density, n: x.length }
}

// ---------------------------------------------------------------- Linear algebra

/** Solve A x = b for small dense systems (Gaussian elimination, partial pivoting). */
export function solve(A: number[][], b: number[]): number[] {
  const n = A.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    const piv = M[c][c]
    if (Math.abs(piv) < 1e-14) throw new Error('singular matrix')
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / piv
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n]
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]
    x[r] = s / M[r][r]
  }
  return x
}

export function invert(A: number[][]): number[][] {
  const n = A.length
  const cols = Array.from({ length: n }, (_, j) => solve(A, Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))))
  return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]))
}

export interface OLSResult {
  beta: number[]
  se: number[]
  t: number[]
  resid: Float64Array
  sigma2: number
  r2: number
  n: number
  k: number
}

/** Ordinary least squares. `X` is given column-wise (each column length n). */
export function ols(y: Vec, Xcols: Vec[]): OLSResult {
  const n = y.length
  const k = Xcols.length
  const XtX: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0))
  const Xty = new Array<number>(k).fill(0)
  for (let a = 0; a < k; a++) {
    for (let b = a; b < k; b++) {
      let s = 0
      for (let i = 0; i < n; i++) s += Xcols[a][i] * Xcols[b][i]
      XtX[a][b] = s
      XtX[b][a] = s
    }
    let s = 0
    for (let i = 0; i < n; i++) s += Xcols[a][i] * y[i]
    Xty[a] = s
  }
  const inv = invert(XtX)
  const beta = inv.map((row) => row.reduce((acc, v, j) => acc + v * Xty[j], 0))
  const resid = new Float64Array(n)
  let ssr = 0
  for (let i = 0; i < n; i++) {
    let fit = 0
    for (let a = 0; a < k; a++) fit += beta[a] * Xcols[a][i]
    resid[i] = y[i] - fit
    ssr += resid[i] ** 2
  }
  const sigma2 = ssr / (n - k)
  const se = inv.map((row, i) => Math.sqrt(sigma2 * row[i]))
  const my = mean(y)
  let sst = 0
  for (let i = 0; i < n; i++) sst += (y[i] - my) ** 2
  return { beta, se, t: beta.map((b, i) => b / se[i]), resid, sigma2, r2: 1 - ssr / sst, n, k }
}

/** y = a + b x + e. */
export function linreg(y: Vec, x: Vec): { a: number; b: number; resid: Float64Array; r2: number; seB: number } {
  const ones = new Float64Array(y.length).fill(1)
  const r = ols(y, [ones, x])
  return { a: r.beta[0], b: r.beta[1], resid: r.resid, r2: r.r2, seB: r.se[1] }
}

// ---------------------------------------------------------------- Time series

/** Sample autocorrelation r_k = sum (x_t - m)(x_{t-k} - m) / sum (x_t - m)^2  (statsmodels `acf` convention). */
export function acf(x: Vec, maxLag: number): number[] {
  const n = x.length
  const m = mean(x)
  let d = 0
  for (let i = 0; i < n; i++) d += (x[i] - m) ** 2
  const out: number[] = []
  for (let k = 1; k <= maxLag; k++) {
    let s = 0
    for (let t = k; t < n; t++) s += (x[t] - m) * (x[t - k] - m)
    out.push(s / d)
  }
  return out
}

export interface ADFResult {
  stat: number
  gamma: number
  lags: number
  nobs: number
}

/**
 * Augmented Dickey–Fuller regression with a constant:
 *   Δx_t = a + γ x_{t-1} + Σ_{i=1..p} φ_i Δx_{t-i} + e_t
 * Returns the t-statistic on γ. Same sample alignment as
 * statsmodels.tsa.stattools.adfuller(x, maxlag=p, autolag=None, regression='c').
 */
export function adf(x: Vec, lags = 1): ADFResult {
  const n = x.length
  const dx = diff(x)
  const p = lags
  const nobs = n - 1 - p
  const y = new Float64Array(nobs)
  const level = new Float64Array(nobs)
  const lagged: Float64Array[] = Array.from({ length: p }, () => new Float64Array(nobs))
  const ones = new Float64Array(nobs).fill(1)
  for (let j = 0; j < nobs; j++) {
    const t = p + j
    y[j] = dx[t]
    level[j] = x[t]
    for (let i = 1; i <= p; i++) lagged[i - 1][j] = dx[t - i]
  }
  const r = ols(y, [level, ...lagged, ones])
  return { stat: r.t[0], gamma: r.beta[0], lags: p, nobs }
}

/** Approximate asymptotic 5% critical values (MacKinnon 2010, constant, no trend). */
export const ADF_CRIT_5 = -2.862 // known cointegrating vector / single series
export const EG_CRIT_5 = -3.336 // Engle–Granger residuals, 2 variables

/**
 * Finite-sample 5% critical value from MacKinnon's (2010) response surface,
 * c(T) = β∞ + β1/T + β2/T² + β3/T³, constant and no trend. `vars` = 1 for a plain ADF
 * test, 2 for Engle–Granger residuals of a two-asset regression. Matches
 * statsmodels.tsa.adfvalues.mackinnoncrit(N, 'c', nobs)[1].
 */
export function adfCrit5(nobs: number, vars: 1 | 2 = 1): number {
  const b = vars === 1 ? [-2.86154, -2.8903, -4.234, -40.04] : [-3.33613, -6.1101, -6.823, 0]
  return b[0] + b[1] / nobs + b[2] / nobs ** 2 + b[3] / nobs ** 3
}

// ---------------------------------------------------------------- Distributions

const SQRT2PI = Math.sqrt(2 * Math.PI)

export function normPdf(x: number, mu = 0, sd = 1): number {
  const z = (x - mu) / sd
  return Math.exp(-0.5 * z * z) / (SQRT2PI * sd)
}

/** Complementary error function, Numerical Recipes `erfcc` (fractional error < 1.2e-7). */
export function erfc(x: number): number {
  const z = Math.abs(x)
  const t = 1 / (1 + 0.5 * z)
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    )
  return x >= 0 ? r : 2 - r
}

export function normCdf(x: number, mu = 0, sd = 1): number {
  return 0.5 * erfc(-(x - mu) / (sd * Math.SQRT2))
}

/** Inverse standard normal CDF (Acklam's rational approximation + one Halley step). */
export function normInv(p: number): number {
  if (p <= 0) return -Infinity
  if (p >= 1) return Infinity
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239]
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1]
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416]
  const pl = 0.02425
  let x: number
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p))
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  } else if (p <= 1 - pl) {
    const q = p - 0.5
    const r = q * q
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p))
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  }
  const e = normCdf(x) - p
  const u = e * SQRT2PI * Math.exp((x * x) / 2)
  return x - u / (1 + (x * u) / 2)
}

/** log Γ(x) via Lanczos (g = 7, n = 9). */
export function lgamma(x: number): number {
  const g = 7
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x)
  x -= 1
  let a = c[0]
  const t = x + g + 0.5
  for (let i = 1; i < 9; i++) a += c[i] / (x + i)
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a)
}

export function betaPdf(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1) return 0
  return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - (lgamma(a) + lgamma(b) - lgamma(a + b)))
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 300
  const EPS = 3e-14
  const FPMIN = 1e-300
  const qab = a + b
  const qap = a + 1
  const qam = a - 1
  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < FPMIN) d = FPMIN
  d = 1 / d
  let h = d
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c
    if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < FPMIN) d = FPMIN
    c = 1 + aa / c
    if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < EPS) break
  }
  return h
}

/** Regularised incomplete beta I_x(a, b) = P(Beta(a,b) <= x). */
export function betaCdf(x: number, a: number, b: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x))
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a
  return 1 - (bt * betacf(b, a, 1 - x)) / b
}

export function betaQuantile(p: number, a: number, b: number): number {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2
    if (betaCdf(mid, a, b) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Arcsine law CDF: limiting distribution of the fraction of time a symmetric random walk spends positive. */
export function arcsineCdf(x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  return (2 / Math.PI) * Math.asin(Math.sqrt(x))
}

/** Kolmogorov–Smirnov distance between a sample and a reference CDF. */
export function ksDistance(x: Vec, cdf: (v: number) => number): number {
  const s = Array.from(x).sort((a, b) => a - b)
  const n = s.length
  let d = 0
  for (let i = 0; i < n; i++) {
    const F = cdf(s[i])
    d = Math.max(d, Math.abs(F - i / n), Math.abs((i + 1) / n - F))
  }
  return d
}

/** E[max of N iid N(0,1)] by Simpson integration of x · N φ(x) Φ(x)^{N-1}. */
export function expectedMaxStdNormal(N: number): number {
  if (N <= 1) return 0
  const a = -9
  const b = 9
  const m = 3600
  const h = (b - a) / m
  let s = 0
  for (let i = 0; i <= m; i++) {
    const x = a + i * h
    const f = x * N * normPdf(x) * Math.pow(normCdf(x), N - 1)
    s += f * (i === 0 || i === m ? 1 : i % 2 ? 4 : 2)
  }
  return (s * h) / 3
}

export const EULER_GAMMA = 0.5772156649015329

/** Bailey & López de Prado (2014) approximation to E[max of N iid N(0,1)]. */
export function expectedMaxApprox(N: number): number {
  if (N <= 1) return 0
  return (1 - EULER_GAMMA) * normInv(1 - 1 / N) + EULER_GAMMA * normInv(1 - 1 / (N * Math.E))
}

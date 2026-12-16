"""Generate independent reference values (NumPy / SciPy / statsmodels) for the TS math tests."""
import json, numpy as np
from scipy import stats, special, integrate
from statsmodels.tsa.stattools import adfuller, acf

rng = np.random.default_rng(42)
n = 400
rw = np.cumsum(rng.standard_normal(n))
ar = np.zeros(n)
for t in range(1, n):
    ar[t] = 0.7 * ar[t - 1] + rng.standard_normal()
x = rng.standard_normal(200); y = 0.5 + 2.0 * x + rng.standard_normal(200)
expo = rng.exponential(size=300)

ref = {
  "rw": rw.tolist(), "ar": ar.tolist(), "x": x.tolist(), "y": y.tolist(), "expo": expo.tolist(),
  "adf_rw_lag1": adfuller(rw, maxlag=1, autolag=None, regression='c')[0],
  "adf_ar_lag1": adfuller(ar, maxlag=1, autolag=None, regression='c')[0],
  "adf_ar_lag3": adfuller(ar, maxlag=3, autolag=None, regression='c')[0],
  "adf_crit5": adfuller(ar, maxlag=1, autolag=None, regression='c')[4]['5%'],
  "acf_ar": acf(ar, nlags=5, fft=False)[1:].tolist(),
  "ols_b": float(np.polyfit(x, y, 1)[0]), "ols_a": float(np.polyfit(x, y, 1)[1]),
  "corr_xy": float(np.corrcoef(x, y)[0, 1]),
  "spearman_xy": float(stats.spearmanr(x, y).statistic),
  "skew_expo": float(stats.skew(expo)), "kurt_expo": float(stats.kurtosis(expo, fisher=False)),
  "normcdf": {str(v): float(stats.norm.cdf(v)) for v in [-3, -1.5, -0.2, 0, 0.7, 1.96, 4]},
  "norminv": {str(p): float(stats.norm.ppf(p)) for p in [0.001, 0.01, 0.025, 0.3, 0.5, 0.9, 0.999]},
  "betacdf": [[xx, a, b, float(stats.beta.cdf(xx, a, b))] for xx, a, b in [(0.5, 2, 3), (0.3, 10, 10), (0.6, 55, 47), (0.05, 0.5, 0.5)]],
  "betaq": [[p, a, b, float(stats.beta.ppf(p, a, b))] for p, a, b in [(0.025, 60, 45), (0.975, 60, 45), (0.5, 2, 8)]],
  "lgamma": {str(v): float(special.gammaln(v)) for v in [0.5, 1, 3.7, 10, 150.5]},
  "emax": {},
  "arcsine_extreme": float(1 - (2/np.pi)*(np.arcsin(np.sqrt(0.9)) - np.arcsin(np.sqrt(0.1)))),
}
for N in [2, 10, 100, 1000]:
    f = lambda z: z * N * stats.norm.pdf(z) * stats.norm.cdf(z) ** (N - 1)
    ref["emax"][str(N)] = integrate.quad(f, -12, 12, limit=200)[0]
json.dump(ref, open("tests/fixtures/reference.json", "w"))
print({k: v for k, v in ref.items() if k.startswith(("adf", "emax", "ols", "arcsine"))})

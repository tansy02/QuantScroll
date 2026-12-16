import type { Concept, LabExperiment, LearningPath, DomainId } from './schema'
import { foundationConcepts } from './concepts-foundations'
import { statArbConcepts } from './concepts-statarb'
import { marketConcepts } from './concepts-markets'
import { methodConcepts } from './concepts-method'

const r = String.raw

export const concepts: Concept[] = [...foundationConcepts, ...statArbConcepts, ...marketConcepts, ...methodConcepts]
export const conceptById: Record<string, Concept> = Object.fromEntries(concepts.map((c) => [c.id, c]))

export const paths: LearningPath[] = [
  { id: 'prob-to-stoch', title: 'From probability to stochastic calculus', blurb: 'Averages, Bayes, random walks, Itô and mean reversion: the toolkit behind every model in the feed.', steps: ['clt', 'bayes', 'sqrt-time', 'arcsine', 'vol-drag', 'ou', 'garch', 'hmm'] },
  { id: 'stat-arb', title: 'Understanding statistical arbitrage', blurb: 'Why correlation is not enough, how spreads revert, and what breaks pairs trades in practice.', steps: ['sqrt-time', 'coint', 'ou', 'pairs', 'kalman', 'tx-costs', 'crowding'] },
  { id: 'researcher', title: 'Becoming a quantitative researcher', blurb: 'Telling real evidence from noise: significance, base rates, selection bias and leakage.', steps: ['win-rate', 'clt', 'sharpe-noise', 'bayes', 'ppv', 'overfit', 'leakage', 'mom-mr'] },
  { id: 'microstructure', title: 'Market microstructure from first principles', blurb: 'The order book, the spread, adverse selection, latency and why horizon changes everything.', steps: ['orderbook', 'market-making', 'tx-costs', 'lf-vs-hf', 'crowding'] },
  { id: 'robust-strategy', title: 'How to build a robust trading strategy', blurb: 'From expectancy to costs: a checklist you can apply to your own backtests.', steps: ['win-rate', 'sharpe-noise', 'overfit', 'leakage', 'tx-costs', 'mom-mr', 'crowding'] },
  { id: 'hft-maths', title: 'Mathematics behind high-frequency trading', blurb: 'Scaling laws, impact, inventory and regime detection at short horizons.', steps: ['sqrt-time', 'clt', 'orderbook', 'market-making', 'lf-vs-hf', 'hmm'] },
]

/** The curriculum beneath the feed. `cards` lists topics that already have a card; the rest are planned. */
export const curriculum: Record<DomainId, { topics: string[]; cards: string[] }> = {
  A: { topics: ['Calculus & optimisation', 'Linear algebra & decompositions', 'Eigenvalues', 'Probability', 'Conditional probability', "Bayes' theorem", 'Distributions', 'Expectation & variance', 'Covariance & correlation', 'Convex optimisation', 'Numerical methods', 'Information theory'], cards: ['win-rate', 'bayes'] },
  B: { topics: ['Hypothesis testing', 'Confidence intervals', 'Maximum likelihood', 'Regression', 'Stationarity & unit roots', 'Cointegration', 'Autoregressive models', 'GARCH', 'Bootstrap', 'Causal inference'], cards: ['clt', 'coint', 'garch'] },
  C: { topics: ['Markov chains', 'Martingales', 'Random walks', 'Brownian motion', 'SDEs', "Itô's lemma", 'Mean-reverting processes', 'Poisson & jump processes', 'Hidden Markov models', 'Stochastic volatility'], cards: ['sqrt-time', 'arcsine', 'vol-drag', 'ou', 'hmm'] },
  D: { topics: ['Pairs trading', 'Spread construction', 'Cointegration testing', 'Z-scores & half-life', 'Kalman filtering', 'Cross-sectional mean reversion', 'Factor neutralisation', 'Capacity & crowding', 'Failure modes'], cards: ['pairs', 'kalman', 'crowding'] },
  E: { topics: ['Cross-sectional factors', 'Momentum & reversal', 'Trend following', 'Carry', 'Seasonality', 'Portfolio optimisation', 'Signal construction', 'Walk-forward analysis', 'Strategy decay', 'Transaction costs'], cards: ['mom-mr', 'tx-costs'] },
  F: { topics: ['Limit order books', 'Matching engines', 'Order types', 'Tick sizes & queues', 'Spread decomposition', 'Market impact', 'Adverse selection', 'Order flow imbalance', 'Market making', 'Latency', 'Execution algorithms'], cards: ['orderbook', 'market-making', 'lf-vs-hf'] },
  G: { topics: ['Bias–variance', 'Regularisation', 'Trees & boosting', 'Clustering', 'PCA', 'Neural networks', 'Sequence models', 'Concept drift', 'Financial ML validation', 'Interpretability'], cards: ['leakage'] },
  H: { topics: ['Hypothesis formulation', 'Baselines & nulls', 'Out-of-sample evaluation', 'Purged validation', 'Multiple comparisons', 'FWER & FDR', 'Data snooping', 'Survivorship bias', 'Robustness tests', 'Economic vs statistical significance', 'Reproducibility'], cards: ['sharpe-noise', 'ppv', 'overfit'] },
}

export const lab: LabExperiment[] = [
  {
    id: 'corr-not-coint',
    title: 'Correlation is not cointegration',
    question: r`Can two series with highly correlated returns fail to share a long-run relationship, and can two unrelated series look correlated?`,
    sim: 'coint',
    concepts: ['coint', 'sqrt-time'],
    presets: [
      { label: '1 · Independent walks', params: { mode: 'independent', n: 500 } },
      { label: '2 · Correlated returns (ρ = 0.95)', params: { mode: 'correlated', rho: 0.95, n: 500 } },
      { label: '3 · Cointegrated (κ = 0.08)', params: { mode: 'coint', kappa: 0.08, n: 500 } },
      { label: '4 · Weakly cointegrated, short sample', params: { mode: 'coint', kappa: 0.01, n: 250 } },
    ],
    protocol: [
      { title: 'State the null', md: r`$H_0$: no cointegration (the Engle–Granger residual has a unit root). Decide **before** running: you will reject if the ADF statistic is below the Engle–Granger 5% critical value (about $-3.34$ for long samples, $-3.40$ at 100 observations).` },
      { title: 'Run preset 1 ten times', md: r`Use "New sample". Record the level correlation and whether the test rejects. How many of ten show $|\text{corr}|>0.5$? How many reject?` },
      { title: 'Run preset 2', md: r`High return correlation. Does the spread stay bounded? Count rejections over ten samples.` },
      { title: 'Run presets 3 and 4', md: r`A genuine leash. How often does the test detect it with 500 observations, and with a weak leash in 250? That is the test's **power**.` },
    ],
    predictionPrompt: r`Before you start: out of ten independent-walk samples, how many will show a level correlation above 0.5?`,
    reflection: [r`Which statistic would you have used to pick pairs before this experiment? Would it have worked?`, r`What economic reason would make you believe a cointegrating relationship persists out of sample?`],
    conclusion: [
      { t: 'p', md: r`Level correlation is uninformative for random walks: large values appear for independent series. Return correlation measures co-movement but not whether the spread is bounded. Cointegration tests address the right question but have limited power, especially for slow mean reversion and short samples.` },
    ],
    assumptions: [r`Gaussian random walks with unit-variance steps.`, r`Hedge ratio estimated by OLS on the full sample (fine for testing; not for trading).`, r`Asymptotic MacKinnon critical value used even in short samples.`],
  },
  {
    id: 'overfitting-trap',
    title: 'The overfitting trap',
    question: r`If you try many strategies and keep the best backtest, what should you expect out of sample?`,
    sim: 'overfit',
    concepts: ['overfit', 'sharpe-noise', 'ppv'],
    presets: [
      { label: '1 · One strategy', params: { N: 1, isY: 3, oosY: 2 } },
      { label: '2 · 20 strategies', params: { N: 20, isY: 3, oosY: 2 } },
      { label: '3 · 1,000 strategies', params: { N: 1000, isY: 3, oosY: 2 } },
      { label: '4 · 1,000 strategies, 10-year in-sample', params: { N: 1000, isY: 10, oosY: 2 } },
    ],
    protocol: [
      { title: 'Baseline', md: r`Preset 1: a single random strategy. Its in-sample Sharpe is pure noise with sd about $1/\sqrt3\approx0.58$.` },
      { title: 'Increase the search', md: r`Presets 2 and 3. Compare the best in-sample Sharpe with the "expected" readout, $E[\max Z]/\sqrt{Y}$.` },
      { title: 'Look out of sample', md: r`Record the best strategy's OOS Sharpe across five new samples. What is its average?` },
      { title: 'More data', md: r`Preset 4. Does a longer in-sample window make the winner real, or just less impressive?` },
    ],
    predictionPrompt: r`Predict the best in-sample Sharpe you will see with 1,000 zero-skill strategies over 3 years.`,
    reflection: [r`How many variants did you try in your own last backtest, counting parameter tweaks?`, r`What hurdle Sharpe would you now require before trusting the best of $N$?`],
    conclusion: [
      { t: 'p', md: r`The best in-sample result grows with the number of trials even when nothing works, and its out-of-sample performance reverts to the truth (zero). More data shrinks the inflation like $1/\sqrt Y$ but never removes selection bias. Record $N$ and deflate.` },
    ],
    assumptions: [r`Strategies are random position sequences on one iid Gaussian market; their Sharpe ratios are only weakly correlated.`, r`No transaction costs.`],
  },
  {
    id: 'mom-vs-mr',
    title: 'Mean reversion versus momentum',
    question: r`How does the data-generating process determine whether momentum or mean reversion works?`,
    sim: 'mom-mr',
    concepts: ['mom-mr', 'arcsine'],
    presets: [
      { label: '1 · Random walk, no cost', params: { phi: 0, k: 1, cost: 0 } },
      { label: '2 · Random walk, 1 bp cost', params: { phi: 0, k: 1, cost: 1 } },
      { label: '3 · Persistent returns (φ = +0.08)', params: { phi: 0.08, k: 1, cost: 1 } },
      { label: '4 · Reversing returns (φ = −0.08)', params: { phi: -0.08, k: 1, cost: 1 } },
    ],
    protocol: [
      { title: 'Null first', md: r`Preset 1: confirm the two equity curves are mirror images. Note how much each wanders despite no edge.` },
      { title: 'Add costs', md: r`Preset 2: both strategies now lose. Estimate the cost drag per year from the readouts.` },
      { title: 'Change the DGP', md: r`Presets 3 and 4. Which strategy wins in each? Compare the net Sharpe with the theoretical gross Sharpe.` },
      { title: 'Vary the lookback', md: r`In preset 3, look at the Sharpe-vs-lookback chart. Why does the edge fade with longer lookbacks for an AR(1)?` },
    ],
    predictionPrompt: r`With φ = +0.08 and 1 bp costs, will 1-day momentum have a positive net Sharpe?`,
    reflection: [r`If you saw only preset 1's momentum curve, would you have concluded momentum works or fails?`, r`What test would you run on real data to estimate $\phi$ at your horizon, and what is its standard error?`],
    conclusion: [
      { t: 'p', md: r`The sign of autocorrelation at the traded horizon decides the winner; a random walk makes both lose after costs. Single equity curves are noisy enough that the losing strategy can look good for years.` },
    ],
    assumptions: [r`Returns follow a stationary AR(1) with Gaussian shocks; real dynamics are weaker and time-varying.`, r`Linear costs per unit of position change.`],
  },
  {
    id: 'cost-of-execution',
    title: 'The cost of execution',
    question: r`How do gross and net profitability diverge as costs and signal speed change, and can trading slower help?`,
    sim: 'tx-costs',
    concepts: ['tx-costs', 'orderbook', 'lf-vs-hf'],
    presets: [
      { label: '1 · Fast signal, no costs', params: { hl: 1, ic: 0.05, cost: 0, eta: 1 } },
      { label: '2 · Fast signal, 5 bps', params: { hl: 1, ic: 0.05, cost: 5, eta: 1 } },
      { label: '3 · Fast signal, 5 bps, slower trading', params: { hl: 1, ic: 0.05, cost: 5, eta: 0.25 } },
      { label: '4 · Slow signal, 5 bps', params: { hl: 20, ic: 0.05, cost: 5, eta: 1 } },
    ],
    protocol: [
      { title: 'Gross edge', md: r`Preset 1. Compare gross Sharpe with the theory value $\mathrm{IC}\sqrt{252}/\sqrt{1+\mathrm{IC}^2}$.` },
      { title: 'Apply costs', md: r`Preset 2. Note the break-even cost. Is 5 bps above or below it?` },
      { title: 'Trade slower', md: r`Preset 3. Then read the net-Sharpe-vs-η chart. Which η is best, and is that choice itself at risk of overfitting?` },
      { title: 'Slow signal', md: r`Preset 4. Why does the same IC survive costs when the signal is persistent?` },
    ],
    predictionPrompt: r`Predict: with a 1-day half-life, IC 0.05 and 5 bps cost, is the strategy profitable after costs?`,
    reflection: [r`List every cost your own strategy pays. Which is the most uncertain?`, r`How would square-root impact (cost rising with size) change the best trading speed as AUM grows?`],
    conclusion: [
      { t: 'p', md: r`Costs scale with turnover, which scales with signal speed. A statistically strong signal can be unprofitable, and smoothing positions trades a little gross alpha for a large cost saving. Always report a cost-sensitivity curve, not a single net number.` },
    ],
    assumptions: [r`Signal is AR(1); returns are linear in the signal with constant IC.`, r`Linear costs, no market impact, no capacity limits.`, r`Ten simulated years; one sample path per seed.`],
  },
]

export const labById = Object.fromEntries(lab.map((l) => [l.id, l]))

import type { Concept } from './schema'

const r = String.raw

export const methodConcepts: Concept[] = [
  // ------------------------------------------------------------------ Sharpe noise
  {
    id: 'sharpe-noise',
    title: 'The noise in a Sharpe ratio',
    hook: 'Can a profitable backtest be statistically meaningless?',
    takeaway: r`The standard error of an annualised Sharpe ratio is about $1/\sqrt{\text{years}}$. A true Sharpe of 0.5 needs roughly 16 years of data to reach $t=2$.`,
    domain: 'H',
    tags: ['Sharpe ratio', 'standard error', 'significance', 'track record'],
    prereqs: ['clt', 'sqrt-time'],
    minutes: 3,
    sim: 'sharpe-sig',
    intuition: [
      { t: 'p', md: r`A five-year backtest with Sharpe 0.8 sounds good. But a strategy with **no skill** produces a five-year Sharpe above 0.8 about 4% of the time. Try 25 ideas and you should expect one.` },
      { t: 'p', md: r`Sharpe ratios are estimated from noisy averages, and the noise shrinks only like $1/\sqrt{T}$. Years of data are not as informative as they feel.` },
    ],
    math: [
      { t: 'p', md: r`For iid normal returns with per-period Sharpe $SR$, the estimator $\widehat{SR}=\bar r/s$ is asymptotically normal with (Lo 2002)` },
      { t: 'math', tex: r`\operatorname{Var}\big(\widehat{SR}\big)\approx\frac{1+\tfrac12SR^2}{T}.` },
      { t: 'p', md: r`Annualising with $\sqrt{252}$ and $T=252Y$ days: $\operatorname{se}(\widehat{SR}_{ann})\approx\sqrt{(1+SR_{ann}^2/504)/Y}\approx1/\sqrt Y$. Testing $H_0:SR=0$:` },
      { t: 'math', tex: r`t\approx\widehat{SR}_{ann}\sqrt{Y},\qquad Y_{t=2}\approx\Big(\frac{2}{SR_{ann}}\Big)^2 .`, caption: r`SR 0.5 needs 16 years; SR 1.0 needs 4; SR 2.0 needs 1.` },
      { t: 'note', kind: 'fact', md: r`With skewness $\gamma_3$ and kurtosis $\gamma_4$ the variance becomes $\big(1-\gamma_3SR+\tfrac{\gamma_4-1}{4}SR^2\big)/T$ (Mertens 2002, per-period $SR$). Negative skew, typical of short-volatility strategies, makes Sharpe estimates noisier.` },
    ],
    experiment: {
      intro: r`Each bar counts simulated backtests of a strategy with the chosen true Sharpe. The dashed grey curve is the same experiment for a strategy with zero skill.`,
      prompts: [
        r`Predict the probability that a true-0.5-Sharpe strategy shows a **negative** Sharpe over 5 years. Then check.`,
        r`How many years until the true-0.5 and zero-skill distributions barely overlap?`,
        r`Read off "zero-skill backtests with SR > 1" at 3 years. What does that imply if you test 50 ideas?`,
      ],
    },
    research: [
      { t: 'list', items: [r`**Autocorrelated returns** change the scaling; Lo (2002) derives the adjustment.`, r`**Selection**: the Sharpe of the best of many backtests is biased upward; see the deflated Sharpe ratio (overfitting card).`, r`**Economic vs. statistical significance**: a statistically significant SR of 0.3 may be economically useless after costs and capacity limits; an SR of 1.5 over one year may be economically exciting and statistically weak.`, r`Live track records are usually short, which is why prior information about the economic rationale matters.`] },
      { t: 'note', kind: 'warning', md: r`The formulas assume a stable data-generating process. If the edge decays, more history can make the estimate *worse* for the future.` },
    ],
    citations: [
      { text: 'Lo, A. W. (2002). The statistics of Sharpe ratios. Financial Analysts Journal, 58(4), 36–52.', url: 'https://doi.org/10.2469/faj.v58.n4.2453' },
      { text: 'Mertens, E. (2002). Comments on variance of the IID estimator in Lo (2002). Working paper, University of Basel.' },
      { text: 'Bailey, D. H., & López de Prado, M. (2012). The Sharpe ratio efficient frontier. Journal of Risk, 15(2), 3–44.' },
    ],
  },

  // ------------------------------------------------------------------ PPV
  {
    id: 'ppv',
    title: 'False discoveries and base rates',
    hook: 'If a backtest is significant at 5%, is it 95% likely to be real?',
    takeaway: r`No. $P(\text{real}\mid\text{significant})$ depends on the base rate of real effects and on power. When good ideas are rare, most "discoveries" are false.`,
    domain: 'H',
    tags: ['multiple testing', 'false discovery rate', "Bayes' theorem", 'p-values', 'FWER'],
    prereqs: ['bayes'],
    minutes: 3,
    sim: 'ppv',
    intuition: [
      { t: 'p', md: r`A p-value of 0.05 answers: *if there were no edge, how surprising is this result?* It does not answer: *given this result, how likely is the edge to be real?* Mixing up the two is the prosecutor's fallacy.` },
      { t: 'p', md: r`Suppose 1 idea in 10 has a real edge, and your test catches real edges half the time. Of 400 ideas, 40 are real, 20 are detected, and 18 of the 360 duds pass by luck. Almost half of the "significant" strategies are false.` },
    ],
    math: [
      { t: 'math', tex: r`P(\text{real}\mid\text{sig})=\frac{(1-\beta)\,\pi}{(1-\beta)\,\pi+\alpha\,(1-\pi)}\qquad\Longleftrightarrow\qquad \underbrace{\frac{P(\text{real}\mid\text{sig})}{P(\text{null}\mid\text{sig})}}_{\text{posterior odds}}=\frac{1-\beta}{\alpha}\cdot\underbrace{\frac{\pi}{1-\pi}}_{\text{prior odds}}.` },
      { t: 'p', md: r`A significant result multiplies the prior odds by the Bayes factor $(1-\beta)/\alpha$: 10 for power 0.5 and $\alpha=0.05$. Prior odds of 1:9 become about 1.1:1.` },
      { t: 'p', md: r`**Controlling errors across $m$ tests.** Family-wise error rate (FWER, probability of *any* false positive): Bonferroni uses $\alpha/m$; Holm's step-down is uniformly more powerful. False discovery rate (expected share of false positives among discoveries): Benjamini–Hochberg rejects the $k$ smallest p-values where $k=\max\{i:p_{(i)}\le i\alpha/m\}$.` },
      { t: 'note', kind: 'fact', md: r`With $m$ independent tests of true nulls at level $\alpha$, $P(\text{at least one false positive})=1-(1-\alpha)^m$: 64% for $m=20$, 99.4% for $m=100$.` },
    ],
    experiment: {
      intro: r`Each square is one strategy idea (expected counts, not a random draw). Colours show the truth and the test outcome.`,
      prompts: [
        r`Predict the share of significant results that are real for π = 5%, power 50%, α = 5%. Then set it.`,
        r`Which helps more: doubling power, or cutting α to 0.005?`,
        r`Harvey, Liu & Zhu suggest a $t$-hurdle near 3 for new factors. Set α ≈ 0.003 (two-sided $t\approx3$). What happens to P(real | significant)?`,
      ],
    },
    research: [
      { t: 'note', kind: 'empirical', md: r`Harvey, Liu & Zhu (2016) catalogued hundreds of published cross-sectional return factors and argued that, after accounting for multiple testing, a new factor should clear a $t$-statistic of about 3.0 rather than 2.0.` },
      { t: 'list', items: [r`$\pi$ is unknowable and subjective, but the qualitative lesson is robust: in a field where most ideas fail, the base rate dominates.`, r`**The effective number of tests** includes every variant you tried and discarded, every parameter tweak, every universe filter: "the garden of forking paths".`, r`Tests are not independent in practice (shared data, correlated strategies); Holm and BH remain valid under some forms of dependence, Bonferroni always.`] },
      { t: 'code', code: r`
from statsmodels.stats.multitest import multipletests
reject, p_adj, _, _ = multipletests(pvals, alpha=0.05, method="fdr_bh")   # or "holm", "bonferroni"
` },
    ],
    citations: [
      { text: 'Ioannidis, J. P. A. (2005). Why most published research findings are false. PLoS Medicine, 2(8), e124.', url: 'https://doi.org/10.1371/journal.pmed.0020124' },
      { text: 'Harvey, C. R., Liu, Y., & Zhu, H. (2016). … and the cross-section of expected returns. Review of Financial Studies, 29(1), 5–68.', url: 'https://doi.org/10.1093/rfs/hhv059' },
      { text: 'Benjamini, Y., & Hochberg, Y. (1995). Controlling the false discovery rate: A practical and powerful approach to multiple testing. Journal of the Royal Statistical Society B, 57(1), 289–300.', url: 'https://doi.org/10.1111/j.2517-6161.1995.tb02031.x' },
    ],
  },

  // ------------------------------------------------------------------ overfitting
  {
    id: 'overfit',
    title: 'Selection bias and backtest overfitting',
    hook: 'Why can the best-performing strategy in a backtest be the worst choice?',
    takeaway: r`The maximum of $N$ noisy Sharpe ratios grows like $\sqrt{2\ln N}$ even when every strategy is worthless. Picking the winner selects luck, and luck does not persist.`,
    domain: 'H',
    tags: ['overfitting', 'selection bias', 'data snooping', 'deflated Sharpe', 'out-of-sample'],
    prereqs: ['sharpe-noise', 'ppv'],
    minutes: 3,
    sim: 'overfit',
    intuition: [
      { t: 'p', md: r`Ask 200 people to flip a coin 20 times and the best will have flipped heads 15 or more times. That person is not a skilled flipper. Choosing the best backtest out of hundreds is the same selection.` },
      { t: 'p', md: r`The winner's in-sample Sharpe is mostly **noise that happened to point the right way**. Out of sample, the noise is redrawn and its expected performance falls back to its true value, here zero.` },
    ],
    math: [
      { t: 'p', md: r`If $Z_1,\dots,Z_N$ are iid $N(0,1)$, $E[\max_iZ_i]=\int z\,N\varphi(z)\Phi(z)^{N-1}dz$, which grows like $\sqrt{2\ln N}$. Bailey & López de Prado (2014) use` },
      { t: 'math', tex: r`E\Big[\max_{i\le N}Z_i\Big]\approx(1-\gamma)\,\Phi^{-1}\!\big(1-\tfrac1N\big)+\gamma\,\Phi^{-1}\!\big(1-\tfrac1{Ne}\big),\qquad\gamma\approx0.5772 .` },
      { t: 'p', md: r`With annualised-Sharpe standard error $\approx1/\sqrt Y$, the expected best in-sample Sharpe of $N$ zero-skill strategies is about $E[\max Z]/\sqrt Y$. For $N=200$, $Y=3$: $2.75/\sqrt3\approx1.59$.` },
      { t: 'p', md: r`The **deflated Sharpe ratio** asks whether the observed best $\widehat{SR}$ beats this benchmark $SR_0$, adjusting for non-normality (per-period quantities, $T$ observations):` },
      { t: 'math', tex: r`DSR=\Phi\!\left(\frac{(\widehat{SR}-SR_0)\sqrt{T-1}}{\sqrt{1-\gamma_3\widehat{SR}+\tfrac{\gamma_4-1}{4}\widehat{SR}^2}}\right).` },
    ],
    experiment: {
      intro: r`$N$ random strategies on one simulated market; none has any edge. The curve is the best in-sample strategy, before and after the split.`,
      prompts: [
        r`Predict the best in-sample Sharpe from 1,000 strategies over 3 years. Compare with the readout.`,
        r`Does a longer in-sample period fix the problem, or only shrink it?`,
        r`Look at the scatter: what does a near-zero rank correlation between IS and OOS Sharpe tell you?`,
      ],
    },
    research: [
      { t: 'list', items: [r`**Track the number of trials.** The deflation needs $N$, including variants you discarded. Keep a research log.`, r`**Reality checks:** White's (2000) Reality Check and Hansen's (2005) SPA test the best of many models against a benchmark using the bootstrap, accounting for their correlation.`, r`**Probability of backtest overfitting** (Bailey et al. 2017) estimates how often the in-sample winner underperforms the median out of sample, using combinatorially symmetric cross-validation.`, r`Hold out data you **never look at** until the end; once you peek and iterate, it has become in-sample.`] },
      { t: 'note', kind: 'warning', md: r`Out-of-sample testing is not a cure if you run it many times and keep the version that passes. That is just in-sample selection with extra steps.` },
    ],
    citations: [
      { text: 'Bailey, D. H., & López de Prado, M. (2014). The deflated Sharpe ratio: Correcting for selection bias, backtest overfitting and non-normality. Journal of Portfolio Management, 40(5), 94–107.', url: 'https://doi.org/10.3905/jpm.2014.40.5.094' },
      { text: 'Bailey, D. H., Borwein, J. M., López de Prado, M., & Zhu, Q. J. (2014). Pseudo-mathematics and financial charlatanism: The effects of backtest overfitting on out-of-sample performance. Notices of the AMS, 61(5), 458–471.' },
      { text: 'White, H. (2000). A reality check for data snooping. Econometrica, 68(5), 1097–1126.', url: 'https://doi.org/10.1111/1468-0262.00152' },
      { text: 'Hansen, P. R. (2005). A test for superior predictive ability. Journal of Business & Economic Statistics, 23(4), 365–380.' },
      { text: 'Bailey, D. H., Borwein, J., López de Prado, M., & Zhu, Q. J. (2017). The probability of backtest overfitting. Journal of Computational Finance, 20(4), 39–69.' },
    ],
  },

  // ------------------------------------------------------------------ leakage / walk-forward
  {
    id: 'leakage',
    title: 'Leakage, purging and walk-forward validation',
    hook: 'Why does ordinary cross-validation fail on some financial datasets?',
    takeaway: r`Overlapping labels plus persistent features let shuffled K-fold "see" the test labels through their neighbours in time. Purge, embargo, or validate only forward in time.`,
    domain: 'G',
    tags: ['cross-validation', 'look-ahead bias', 'purging', 'embargo', 'walk-forward', 'machine learning'],
    prereqs: ['overfit'],
    minutes: 3,
    sim: 'leakage',
    intuition: [
      { t: 'p', md: r`Label each day by the sign of the **next 10 days'** return. Day 100's label and day 101's label share nine of those ten days, so they are almost the same label. Now shuffle the data into folds: day 101 lands in training and day 100 in test.` },
      { t: 'p', md: r`If the features also change slowly, a nearest-neighbour model finds day 101 as the closest match to day 100 and copies its label. The model looks predictive. It has not learned anything about markets; it has learned the test answers through the overlap.` },
    ],
    math: [
      { t: 'p', md: r`With iid returns, labels built from $h$-day forward sums are autocorrelated:` },
      { t: 'math', tex: r`\operatorname{Corr}\Big(\sum_{i=1}^{h}r_{t+i},\ \sum_{i=1}^{h}r_{t+j+i}\Big)=\frac{h-j}{h}\quad(0\le j<h),` },
      { t: 'p', md: r`and AR(1) features have $\operatorname{Corr}(f_t,f_{t+j})=\phi^j$. Shuffled K-fold assumes exchangeable rows, but here test row $t$ has training rows $t\pm1,\dots$ that are near-duplicates in both features and labels.` },
      { t: 'p', md: r`**Purging:** if sample $i$'s label uses $[t_i+1,t_i+h]$, remove from training every $j$ whose label window overlaps the test fold's label span. **Embargo:** also drop a few samples after each test block, because serial dependence leaks backwards too. **Walk-forward:** train only on data before the test block, minus a gap of $h$.` },
      { t: 'note', kind: 'fact', md: r`With $h=1$ (non-overlapping labels) there is no leakage through labels, and shuffled CV is close to honest even with persistent features.` },
    ],
    experiment: {
      intro: r`A kNN classifier on a dataset with **no** signal. Any accuracy above about 50% is leakage. The strip shows which samples one fold uses for training, testing and purging.`,
      prompts: [
        r`Predict the shuffled K-fold accuracy for $h=10$, $\phi=0.99$, then check. Now set $h=1$.`,
        r`Set $\phi=0$ (features with no persistence). Does the leakage persist? Why not?`,
        r`Set the embargo to 0 and compare "blocked" with "purged". How much of the leakage sits at fold boundaries?`,
      ],
    },
    research: [
      { t: 'list', items: [r`**Other leakage sources:** normalising features with full-sample means and volatilities; selecting features on the full sample; survivorship-biased universes; fundamentals that were restated after the fact (use point-in-time data); timestamps that assume you traded at a price you saw only later.`, r`**Combinatorial purged CV** (López de Prado 2018) generates many train/test paths with purging and embargo, giving a distribution of performance rather than one number.`, r`**Walk-forward** is the most honest simulation of live use but uses data inefficiently and gives a single path; use it as the final check.`, r`Time-series CV choices depend on the model: for some stationary models with uncorrelated errors, standard K-fold can be valid (Bergmeir, Hyndman & Koo 2018). Leakage is about **dependence between train and test**, not about time series per se.`] },
      { t: 'note', kind: 'warning', md: r`Data leakage shows up as unusually good cross-validation accuracy. Treat a large gap between shuffled and walk-forward scores as a bug report, not as model quality.` },
      { t: 'code', caption: r`Walk-forward splits with a gap (scikit-learn).`, code: r`
from sklearn.model_selection import TimeSeriesSplit
h = 10                                   # label horizon
for tr, te in TimeSeriesSplit(n_splits=5, gap=h).split(X):
    model.fit(X[tr], y[tr]); score = model.score(X[te], y[te])
` },
    ],
    citations: [
      { text: 'López de Prado, M. (2018). Advances in Financial Machine Learning. Wiley, Ch. 7 (cross-validation in finance: purging and embargo).' },
      { text: 'Bergmeir, C., Hyndman, R. J., & Koo, B. (2018). A note on the validity of cross-validation for evaluating autoregressive time series prediction. Computational Statistics & Data Analysis, 120, 70–83.' },
      { text: 'Arnott, R., Harvey, C. R., & Markowitz, H. (2019). A backtesting protocol in the era of machine learning. Journal of Financial Data Science, 1(1), 64–74.' },
    ],
  },
]

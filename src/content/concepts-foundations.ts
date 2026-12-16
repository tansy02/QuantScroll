import type { Concept } from './schema'

const r = String.raw

export const foundationConcepts: Concept[] = [
  // ------------------------------------------------------------------ √t
  {
    id: 'sqrt-time',
    title: 'The square-root-of-time rule',
    hook: 'Why does the square root of time appear everywhere in finance?',
    takeaway: r`Independent shocks add in **variance**, not in standard deviation, so uncertainty grows like $\sqrt{t}$, but only if the shocks really are uncorrelated.`,
    domain: 'C',
    tags: ['random walk', 'Brownian motion', 'volatility', 'annualisation'],
    prereqs: [],
    minutes: 3,
    sim: 'random-walk',
    intuition: [
      { t: 'p', md: r`Take a daily return with volatility 1%. Over a year of 252 days you might guess the spread is 252%. It is closer to 16%. Good days and bad days partly **cancel**, so the typical distance travelled grows much more slowly than the number of steps.` },
      { t: 'p', md: r`Quadruple the horizon and the spread only **doubles**. That one fact turns daily vol into annual vol ($\times\sqrt{252}\approx 15.9$), sets the width of option-pricing distributions, and is why a Sharpe ratio measured over more data gets larger like $\sqrt{T}$.` },
      { t: 'note', kind: 'assumption', md: r`The rule needs **uncorrelated** increments with a stable variance. Real returns have volatility clustering and, at some horizons, autocorrelation, so $\sqrt{t}$ is a baseline to test against, not a law of markets.` },
    ],
    math: [
      { t: 'p', md: r`Let $S_n=X_1+\dots+X_n$ with $\operatorname{Var}(X_i)=\sigma^2$. In general` },
      { t: 'math', tex: r`\operatorname{Var}(S_n)=\sum_{i}\operatorname{Var}(X_i)+2\sum_{i<j}\operatorname{Cov}(X_i,X_j).` },
      { t: 'p', md: r`If the increments are uncorrelated every covariance vanishes, so $\operatorname{Var}(S_n)=n\sigma^2$ and $\operatorname{sd}(S_n)=\sigma\sqrt n$. Note that the **mean** scales linearly: $E[S_n]=n\mu$.` },
      { t: 'note', kind: 'fact', md: r`Hence the annualised Sharpe ratio: mean $\times 252$, sd $\times\sqrt{252}$, so $SR_{ann}=SR_{daily}\sqrt{252}$ (iid returns).` },
      { t: 'p', md: r`With stationary autocorrelations $\rho_k$ the variance picks up a correction. The **variance ratio** compares $q$-period variance with $q$ times the one-period variance:` },
      { t: 'math', tex: r`VR(q)=\frac{\operatorname{Var}(r_t+\dots+r_{t-q+1})}{q\operatorname{Var}(r_t)}=1+2\sum_{k=1}^{q-1}\Big(1-\frac kq\Big)\rho_k .`, caption: r`$VR>1$: positive autocorrelation (trending); $VR<1$: mean reversion; $VR=1$: consistent with a random walk.` },
      { t: 'p', md: r`In continuous time, Brownian motion $W_t$ is the scaling limit of the random walk (Donsker's theorem): $W_t\sim N(0,t)$, so $\operatorname{sd}(W_t)=\sqrt t$ exactly.` },
    ],
    experiment: {
      intro: r`Each thin line is one sample path; dashed lines are the theoretical $\pm\sigma\sqrt k$ and $\pm2\sigma\sqrt k$ envelopes. The lower chart measures the spread across paths directly.`,
      prompts: [
        r`Predict first: if you go from 250 to 1000 steps, how much wider does the envelope get? Then try it.`,
        r`With only 5 paths, how close is the sample SD curve to $\sigma\sqrt k$? With 300?`,
        r`Add a small drift. Which grows faster with $k$, the drift $\mu k$ or the noise $\sigma\sqrt k$? At what $k$ do they cross for $\mu=0.05$, $\sigma=1$?`,
      ],
    },
    research: [
      { t: 'p', md: r`**Testing it.** Lo and MacKinlay's variance-ratio test compares $\widehat{VR}(q)$ with 1 using standard errors that are robust to heteroskedasticity. For weekly US stock returns over 1962–1985 they rejected the random-walk hypothesis, finding positive autocorrelation, especially in portfolios of small stocks.` },
      { t: 'note', kind: 'warning', md: r`**Annualising a Sharpe ratio with $\sqrt{252}$ assumes iid returns.** Smoothed or autocorrelated returns (illiquid assets, marked-to-model books, overlapping holding periods) make $\sqrt{252}$ overstate the annual Sharpe; Lo (2002) gives the correction factor.` },
      { t: 'list', items: [r`**Volatility clustering:** $\sqrt t$ describes *unconditional* variance. Conditional on today's volatility, the forecast for the next week is not $\sigma\sqrt5$ with constant $\sigma$ (see the GARCH card).`, r`**Fat tails:** $\sqrt t$ scales the standard deviation, not the 1% quantile of a non-normal distribution. Scaling a 1-day VaR by $\sqrt{10}$ is a convention, not a theorem.`, r`**Microstructure noise:** at very short horizons bid–ask bounce creates negative autocorrelation, so the variance of tick-level returns is *larger* than $\sqrt t$ scaling predicts.`] },
      { t: 'code', caption: r`Variance ratio on a return series (no small-sample bias correction).`, code: r`
import numpy as np

def variance_ratio(r, q):
    r = np.asarray(r) - np.mean(r)
    rq = np.convolve(r, np.ones(q), mode="valid")   # overlapping q-period sums
    return rq.var(ddof=1) / (q * r.var(ddof=1))

rng = np.random.default_rng(0)
print(variance_ratio(rng.standard_normal(5000), 10))  # ~ 1.0
` },
    ],
    citations: [
      { text: 'Lo, A. W., & MacKinlay, A. C. (1988). Stock market prices do not follow random walks: Evidence from a simple specification test. Review of Financial Studies, 1(1), 41–66.', url: 'https://doi.org/10.1093/rfs/1.1.41' },
      { text: 'Lo, A. W. (2002). The statistics of Sharpe ratios. Financial Analysts Journal, 58(4), 36–52.', url: 'https://doi.org/10.2469/faj.v58.n4.2453' },
      { text: 'Shreve, S. E. (2004). Stochastic Calculus for Finance II: Continuous-Time Models. Springer (Ch. 3, Brownian motion).' },
    ],
  },

  // ------------------------------------------------------------------ arcsine
  {
    id: 'arcsine',
    title: 'The arcsine law',
    hook: 'Can a random walk appear to have momentum?',
    takeaway: r`A driftless random walk usually spends most of its life on **one side** of its starting point. Long "trends" are what pure noise looks like.`,
    domain: 'C',
    tags: ['random walk', 'pattern recognition', 'trend', 'null hypothesis'],
    prereqs: ['sqrt-time'],
    minutes: 3,
    sim: 'arcsine',
    intuition: [
      { t: 'p', md: r`Two players flip a fair coin for a year and keep score. Intuition says the lead should change hands often and each should be ahead about half the time. In fact the most likely outcomes are that one player leads almost **all** the time.` },
      { t: 'p', md: r`Plot such a score and it looks like a strong trend with a "regime". Nothing about the coin changed. A chart of a random walk is the wrong place to look for evidence of momentum.` },
      { t: 'note', kind: 'fact', md: r`About **41%** of long driftless walks spend more than 90% or less than 10% of the time above zero. Only about 13% spend between 40% and 60%.` },
    ],
    math: [
      { t: 'p', md: r`Let $F_n$ be the fraction of the first $n$ steps at which a symmetric random walk is positive. Then (Lévy for Brownian motion; Feller Ch. III for the coin-tossing walk)` },
      { t: 'math', tex: r`\lim_{n\to\infty}P(F_n\le x)=\frac{2}{\pi}\arcsin\sqrt{x},\qquad f(x)=\frac{1}{\pi\sqrt{x(1-x)}},\quad 0<x<1.` },
      { t: 'p', md: r`The density is U-shaped: the **mean** of $F$ is $1/2$ but $1/2$ is the *least* likely value. For example` },
      { t: 'math', tex: r`P(F<0.1\ \text{or}\ F>0.9)=1-\tfrac{2}{\pi}\big(\arcsin\sqrt{0.9}-\arcsin\sqrt{0.1}\big)\approx 0.410.` },
      { t: 'p', md: r`For the simple $\pm1$ walk there is an exact discrete version: with $u_{2k}=\binom{2k}{k}2^{-2k}$, the probability that exactly $2k$ of $2n$ steps are spent on the positive side is $u_{2k}\,u_{2n-2k}$.` },
      { t: 'note', kind: 'fact', md: r`The time of the **last zero** of Brownian motion on $[0,1]$ has the same arcsine distribution, so a walk that has been positive for a long time is not "due" to cross back.` },
    ],
    experiment: {
      intro: r`Bars are the simulated distribution of the time-above-zero fraction; the curve is the arcsine law. Orange bars are the "extreme" bins below 10% and above 90%.`,
      prompts: [
        r`Before looking: which bin do you expect to be tallest? Check the histogram.`,
        r`Does the U-shape depend on the number of steps? Try 100 and 2000.`,
        r`Look at the six example paths. How many would you have called "trending" if someone showed you only that chart?`,
      ],
    },
    research: [
      { t: 'p', md: r`The arcsine law is a warning about **visual inference**. Any claim of trend or momentum must beat a null model that already produces long one-sided excursions. Practical nulls: variance-ratio tests, autocorrelation tests, or running the same strategy on many simulated random walks (a randomised benchmark) and asking where the real result falls.` },
      { t: 'note', kind: 'empirical', md: r`There *is* published evidence of time-series momentum in futures markets (Moskowitz, Ooi & Pedersen 2012), tested across dozens of instruments and decades. The arcsine law does not refute such evidence, but it explains why a trend in one chart proves nothing.` },
      { t: 'list', items: [r`A trend-following backtest on a **single** random-walk series will often look profitable or disastrous by chance, because one path is one draw.`, r`Breadth matters: independent markets give independent evidence; one long path of a persistent process gives much less than its length suggests.`] },
    ],
    citations: [
      { text: 'Feller, W. (1968). An Introduction to Probability Theory and Its Applications, Vol. 1 (3rd ed.). Wiley, Ch. III.' },
      { text: 'Lévy, P. (1940). Sur certains processus stochastiques homogènes. Compositio Mathematica, 7, 283–339.' },
      { text: 'Moskowitz, T. J., Ooi, Y. H., & Pedersen, L. H. (2012). Time series momentum. Journal of Financial Economics, 104(2), 228–250.', url: 'https://doi.org/10.1016/j.jfineco.2011.11.003' },
    ],
  },

  // ------------------------------------------------------------------ GBM / volatility drag
  {
    id: 'vol-drag',
    title: 'Volatility drag in geometric Brownian motion',
    hook: 'How can expected wealth grow while most investors lose money?',
    takeaway: r`Under GBM the **mean** grows at $\mu$ but the **median**, the typical path, grows at $\mu-\sigma^2/2$. Volatility subtracts from compound growth.`,
    domain: 'C',
    tags: ['GBM', "Itô's lemma", 'Kelly', 'compounding'],
    prereqs: ['sqrt-time'],
    minutes: 3,
    sim: 'gbm',
    intuition: [
      { t: 'p', md: r`Gain 50%, then lose 50%: you are at 75% of where you started. The average of the two returns is 0%, but the compound return is negative. Big swings cost compound growth even when the average return is fine.` },
      { t: 'p', md: r`Across many investors the **average** wealth can be huge because a few lucky paths explode, while the **typical** investor shrinks. Mean and median tell different stories, and over a long horizon you live on one path, so its typical behaviour is what matters to you.` },
    ],
    math: [
      { t: 'p', md: r`GBM: $dS_t=\mu S_t\,dt+\sigma S_t\,dW_t$. Apply Itô's lemma to $f(S)=\ln S$ with $f'=1/S$, $f''=-1/S^2$:` },
      { t: 'math', tex: r`d\ln S_t=\frac{dS_t}{S_t}-\frac12\frac{(dS_t)^2}{S_t^2}=\Big(\mu-\frac{\sigma^2}{2}\Big)dt+\sigma\,dW_t .` },
      { t: 'p', md: r`So $S_T=S_0\exp\big((\mu-\tfrac12\sigma^2)T+\sigma W_T\big)$, a log-normal variable. Using $E[e^{\sigma W_T}]=e^{\sigma^2T/2}$:` },
      { t: 'math', tex: r`E[S_T]=S_0e^{\mu T},\qquad \operatorname{median}(S_T)=S_0e^{(\mu-\sigma^2/2)T},\qquad P(S_T<S_0)=\Phi\!\Big(-\frac{(\mu-\sigma^2/2)\sqrt T}{\sigma}\Big).` },
      { t: 'note', kind: 'fact', md: r`If $0<\mu<\sigma^2/2$ then $E[S_T]\to\infty$ while $S_T\to0$ almost surely (law of large numbers for $W_T/T$). Both statements are true at once.` },
      { t: 'p', md: r`**Leverage.** Holding $f$ times the asset (zero rates) gives drift $f\mu$ and volatility $f\sigma$, so the growth rate is $g(f)=f\mu-\tfrac12 f^2\sigma^2$, maximised at the Kelly fraction $f^*=\mu/\sigma^2$ with $g^*=\mu^2/(2\sigma^2)$. At $f=2f^*$ growth is back to zero.` },
    ],
    experiment: {
      intro: r`Solid lines are the theoretical mean and median; dashed lines are the sample mean and median of the simulated paths.`,
      prompts: [
        r`Predict: with $\mu=8\%$, $\sigma=45\%$, is the median path above or below its start after 20 years? Check $\mu-\sigma^2/2$.`,
        r`Turn off log scale. Why is the sample mean so jumpy compared with the sample median?`,
        r`Find the volatility at which the median stops growing for $\mu=10\%$.`,
      ],
    },
    research: [
      { t: 'note', kind: 'assumption', md: r`GBM assumes constant $\mu,\sigma$, continuous paths and log-normal returns. Real assets have jumps, fat tails and time-varying volatility. The drag $\sigma^2/2$ is exact only under GBM, though the qualitative arithmetic-vs-geometric gap is general.` },
      { t: 'list', items: [r`**Reporting:** the arithmetic mean of returns overstates realised compound growth by roughly $\sigma^2/2$, so be explicit about which one a performance report shows.`, r`**Kelly in practice:** $f^*=\mu/\sigma^2$ is extremely sensitive to errors in $\hat\mu$, and over-betting is far more costly than under-betting. Practitioners often use a fraction of Kelly.`, r`**Daily-rebalanced leveraged products** realise volatility drag on the leveraged exposure, so their long-run return can differ sharply from the multiple of the index return.`] },
    ],
    citations: [
      { text: 'Black, F., & Scholes, M. (1973). The pricing of options and corporate liabilities. Journal of Political Economy, 81(3), 637–654.', url: 'https://doi.org/10.1086/260062' },
      { text: 'Kelly, J. L. (1956). A new interpretation of information rate. Bell System Technical Journal, 35(4), 917–926.' },
      { text: 'Shreve, S. E. (2004). Stochastic Calculus for Finance II. Springer (Itô’s lemma, Ch. 4).' },
    ],
  },

  // ------------------------------------------------------------------ win rate
  {
    id: 'win-rate',
    title: 'Expectancy beats win rate',
    hook: 'How can a strategy win 70% of trades and still lose money?',
    takeaway: r`What matters is expectancy $pW-(1-p)L-c$, not $p$. A high win rate often just means small wins and rare large losses.`,
    domain: 'A',
    tags: ['expectation', 'skewness', 'risk', 'stop-loss'],
    prereqs: [],
    minutes: 2,
    sim: 'expectancy',
    intuition: [
      { t: 'p', md: r`Win \$1 seven times out of ten and lose \$3 the other three times. You win most trades and still lose 20 cents per trade on average. Win rate measures how *often* you are right; profit depends on how *much* you make when right versus wrong.` },
      { t: 'p', md: r`Strategies that sell insurance (short options, short volatility, many carry trades) win small amounts most of the time and occasionally lose big. They look excellent until the tail event arrives.` },
    ],
    math: [
      { t: 'math', tex: r`E[\text{P\&L per trade}]=pW-(1-p)L-c,\qquad p^*=\frac{L+c}{W+L}.`, caption: r`Break-even win rate. With payoff ratio $R=W/L$ and no costs, $p^*=1/(1+R)$.` },
      { t: 'p', md: r`With two outcomes the per-trade variance is $p(1-p)(W+L)^2$, so after $N$ iid trades the probability of being in profit is approximately $\Phi\big(E\sqrt N/\operatorname{sd}\big)$ by the CLT.` },
      { t: 'note', kind: 'fact', md: r`**Exits cannot create edge.** If the price is a martingale and your position is bounded, then for any bounded stopping time $\tau$ (take-profit, stop-loss, time stop) the optional stopping theorem gives $E[P_\tau-P_0]=0$. Stops reshape the P&L distribution (win rate, skew) without changing its mean before costs.` },
      { t: 'p', md: r`A tight take-profit and wide stop gives a high win rate and negative skew; the reverse gives a low win rate and positive skew, as in trend following. Both have zero expectancy on a martingale.` },
    ],
    experiment: {
      intro: r`Thin lines are equity curves of 30 simulated traders using the same rule; the yellow line is the expected equity $kE$.`,
      prompts: [
        r`Predict the break-even win rate for $W=1$, $L=3$, $c=0$. Then set it and check.`,
        r`Switch to fat-tailed losses. The expectancy is unchanged, so what changes in the equity curves?`,
        r`With $p=0.55$, $W=L=1$, $c=0.05$: how many trades until most paths are profitable?`,
      ],
    },
    research: [
      { t: 'list', items: [r`Estimating $L$ is hard when losses are rare: a strategy that loses big once every few years may show **no** large loss in a 3-year backtest. The backtest win rate is then badly biased upward.`, r`Report expectancy with a standard error, the distribution of trade P&L (skewness, worst losses), and the drawdown distribution, not win rate alone.`, r`Martingale "doubling" schemes raise the win rate towards 100% by accepting a small probability of ruin; with finite capital the optional stopping argument still gives zero expectancy.`] },
      { t: 'note', kind: 'warning', md: r`Optional stopping needs a martingale price, bounded stopping times and bounded positions. Where prices are genuinely predictable an exit rule can of course help; but then the edge comes from the predictability, not from the exit.` },
    ],
    citations: [
      { text: 'Williams, D. (1991). Probability with Martingales. Cambridge University Press (optional stopping, Ch. 10).' },
    ],
  },

  // ------------------------------------------------------------------ CLT
  {
    id: 'clt',
    title: 'The central limit theorem, and when it fails',
    hook: 'How many trades before your average means anything?',
    takeaway: r`Averages of iid draws with finite variance become normal, with error shrinking like $1/\sqrt n$. Skewed P&L converges slowly, and infinite-variance data never converge.`,
    domain: 'B',
    tags: ['CLT', 'law of large numbers', 'heavy tails', 'standard error'],
    prereqs: [],
    minutes: 3,
    sim: 'clt',
    intuition: [
      { t: 'p', md: r`Average enough independent noisy numbers and the average settles down (law of large numbers) and its remaining wobble looks bell-shaped (central limit theorem), whatever the original numbers looked like. That is why standard errors and t-statistics work at all.` },
      { t: 'p', md: r`But "enough" depends on the data. Highly skewed trade P&L needs far more trades before its average is roughly normal. If the distribution has no finite variance, as with the Cauchy distribution, averaging doesn't help at all.` },
    ],
    math: [
      { t: 'p', md: r`For iid $X_i$ with mean $\mu$ and variance $\sigma^2<\infty$:` },
      { t: 'math', tex: r`\bar X_n\xrightarrow{a.s.}\mu,\qquad \frac{\sqrt n(\bar X_n-\mu)}{\sigma}\Rightarrow N(0,1),\qquad \operatorname{sd}(\bar X_n)=\frac{\sigma}{\sqrt n}.` },
      { t: 'p', md: r`**Speed.** The skewness of $\bar X_n$ is $\gamma/\sqrt n$, and Berry–Esseen bounds the CDF error by $C\,E|X-\mu|^3/(\sigma^3\sqrt n)$ with $C<0.48$. Exponential data ($\gamma=2$) still have skewness 0.63 at $n=10$.` },
      { t: 'p', md: r`**Failure.** The Cauchy characteristic function is $\varphi(t)=e^{-|t|}$, so $\varphi_{\bar X_n}(t)=\varphi(t/n)^n=e^{-|t|}$: the mean of $n$ Cauchy draws is standard Cauchy for every $n$.` },
      { t: 'note', kind: 'fact', md: r`Student-$t$ with 3 degrees of freedom has finite variance (3) but infinite kurtosis. The CLT holds, but Berry–Esseen's third-moment bound is not available and tails converge slowly.` },
    ],
    experiment: {
      intro: r`Histogram: standardised sample means $Z$. Yellow curve: $N(0,1)$. Below: one long running mean with its $\pm2\sigma/\sqrt k$ band.`,
      prompts: [
        r`Exponential, $n=1$, then 5, 30, 300: watch the skewness readout fall like $2/\sqrt n$.`,
        r`Switch to Cauchy. Does increasing $n$ change anything? Watch the running mean.`,
        r`Student-t(3): at $n=30$ the histogram looks normal, but compare $P(|Z|>3)$ with 0.27%.`,
      ],
    },
    research: [
      { t: 'note', kind: 'empirical', md: r`Cont (2001) summarises evidence that return distributions are heavy-tailed with a tail index typically between 2 and 5, so the variance is finite but higher moments may not be. Earlier, Mandelbrot (1963) had proposed infinite-variance stable laws for cotton prices.` },
      { t: 'list', items: [r`**Overlapping returns** (e.g. 20-day returns sampled daily) are not independent; naive standard errors are too small. Use Newey–West or non-overlapping samples.`, r`**Small samples of skewed P&L:** a bootstrap of trade returns gives a better picture of uncertainty than $\pm2\sigma/\sqrt n$.`, r`Ask "how many effectively independent observations do I have?" rather than "how many rows?".`] },
      { t: 'code', caption: r`Bootstrap confidence interval for mean trade P&L.`, code: r`
import numpy as np
rng = np.random.default_rng(1)
pnl = rng.exponential(1.0, 40) - 0.9          # skewed toy P&L
boot = rng.choice(pnl, size=(10_000, pnl.size)).mean(axis=1)
print(pnl.mean(), np.percentile(boot, [2.5, 97.5]))
` },
    ],
    citations: [
      { text: 'Cont, R. (2001). Empirical properties of asset returns: Stylized facts and statistical issues. Quantitative Finance, 1(2), 223–236.', url: 'https://doi.org/10.1080/713665670' },
      { text: 'Mandelbrot, B. (1963). The variation of certain speculative prices. Journal of Business, 36(4), 394–419.' },
      { text: 'Shevtsova, I. (2011). On the absolute constants in the Berry–Esseen type inequalities for identically distributed summands. arXiv preprint (constant C < 0.4748).' },
    ],
  },

  // ------------------------------------------------------------------ Bayes
  {
    id: 'bayes',
    title: 'Bayesian updating',
    hook: 'How much should 20 winning trades change your mind?',
    takeaway: r`A posterior is a precision-weighted compromise between prior and data. With a Beta prior the prior acts like $a+b$ pseudo-trades.`,
    domain: 'A',
    tags: ["Bayes' theorem", 'conjugate prior', 'credible interval', 'shrinkage'],
    prereqs: [],
    minutes: 3,
    sim: 'beta-binomial',
    intuition: [
      { t: 'p', md: r`A new strategy wins 13 of its first 20 trades. Is its true win rate 65%? Probably not exactly. With 20 trades, 65% is consistent with anything from about 45% to 80%.` },
      { t: 'p', md: r`Bayes' theorem makes the trade-off explicit: start with what you believed (most strategy ideas are near coin flips), then let the data move you **in proportion to how much data you have**. A prior worth 20 pseudo-trades is overwhelmed by 1000 real ones but not by 10.` },
    ],
    math: [
      { t: 'math', tex: r`p(\theta\mid D)=\frac{p(D\mid\theta)\,p(\theta)}{p(D)}\ \propto\ \text{likelihood}\times\text{prior}.` },
      { t: 'p', md: r`With $w$ wins in $n$ exchangeable trades, $p(D\mid\theta)\propto\theta^w(1-\theta)^{n-w}$. A $\mathrm{Beta}(a,b)$ prior has density $\propto\theta^{a-1}(1-\theta)^{b-1}$, so the posterior is again Beta (conjugacy):` },
      { t: 'math', tex: r`\theta\mid D\sim\mathrm{Beta}(a+w,\ b+n-w),\qquad E[\theta\mid D]=\underbrace{\tfrac{a+b}{a+b+n}}_{\lambda}\cdot\tfrac{a}{a+b}+(1-\lambda)\cdot\tfrac wn .` },
      { t: 'p', md: r`The posterior mean shrinks the observed rate $w/n$ toward the prior mean with weight $\lambda=k/(k+n)$, $k=a+b$. The posterior variance is $\frac{a'b'}{(a'+b')^2(a'+b'+1)}\approx\frac{\hat\theta(1-\hat\theta)}{n}$ for large $n$.` },
      { t: 'note', kind: 'fact', md: r`With a uniform prior $\mathrm{Beta}(1,1)$ and 13/20 wins, the posterior is $\mathrm{Beta}(14,8)$: mean 0.636 and $P(\theta>0.5\mid D)\approx0.90$.` },
    ],
    experiment: {
      intro: r`Dashed: prior. Grey: likelihood (normalised). Orange: posterior. The lower chart shows the posterior mean and 95% credible band as trades arrive.`,
      prompts: [
        r`Set a strong prior (strength 300) centred at 0.5 and a true $p$ of 0.6. How many trades until the 95% band excludes 0.5?`,
        r`Set the prior mean to 0.65 (an optimistic researcher) with strength 100. How long does the optimism take to wash out if the truth is 0.5?`,
        r`With $n=0$ the posterior equals the prior. Check it.`,
      ],
    },
    research: [
      { t: 'note', kind: 'assumption', md: r`Conjugate updating assumes trades are exchangeable: one fixed $\theta$ with independent outcomes. If the edge decays or regimes change, old trades should count less (discounting, or a dynamic model such as a Kalman filter on the edge).` },
      { t: 'list', items: [r`**Credible vs confidence interval:** a 95% credible interval is a probability statement about $\theta$ given the data and prior; a 95% confidence interval is a statement about the procedure over repeated samples.`, r`**Win rate is not edge.** Put the prior on expectancy (or Sharpe), not on hit rate alone; see the expectancy card.`, r`**Priors are a modelling choice**: report sensitivity to them. A useful default for strategy research is a sceptical prior centred on zero edge.`] },
      { t: 'code', code: r`
from scipy import stats
a, b = 1 + 13, 1 + 7          # uniform prior + 13 wins, 7 losses
post = stats.beta(a, b)
print(post.mean(), post.interval(0.95), 1 - post.cdf(0.5))
` },
    ],
    citations: [
      { text: 'Gelman, A., Carlin, J. B., Stern, H. S., Dunson, D. B., Vehtari, A., & Rubin, D. B. (2013). Bayesian Data Analysis (3rd ed.). CRC Press, Ch. 2.' },
    ],
  },

  // ------------------------------------------------------------------ GARCH
  {
    id: 'garch',
    title: 'Volatility clustering and GARCH',
    hook: 'How can volatility be predictable when returns are not?',
    takeaway: r`Returns can be uncorrelated while their **squares** are strongly autocorrelated: the sign is unpredictable, the size is not.`,
    domain: 'B',
    tags: ['GARCH', 'volatility', 'autocorrelation', 'stylised facts'],
    prereqs: ['clt'],
    minutes: 3,
    sim: 'garch',
    intuition: [
      { t: 'p', md: r`Large moves tend to be followed by large moves, of either sign, and calm by calm. Knowing yesterday was violent doesn't tell you whether today is up or down, but it does tell you to expect a big move.` },
      { t: 'p', md: r`So "returns are unpredictable" and "volatility is predictable" are compatible. Zero autocorrelation means no *linear* dependence in returns; dependence in the second moment is a different thing.` },
      { t: 'note', kind: 'empirical', md: r`Volatility clustering is among the most robust stylised facts of asset returns (Mandelbrot 1963; Cont 2001).` },
    ],
    math: [
      { t: 'math', tex: r`r_t=\sigma_t z_t,\quad z_t\overset{iid}{\sim}(0,1),\qquad \sigma_t^2=\omega+\alpha r_{t-1}^2+\beta\sigma_{t-1}^2 .` },
      { t: 'p', md: r`Because $E[r_t\mid\mathcal F_{t-1}]=0$, returns form a martingale difference sequence, so $\operatorname{Cov}(r_t,r_{t-k})=0$. Writing $v_t=r_t^2-\sigma_t^2$ (also an MDS):` },
      { t: 'math', tex: r`r_t^2=\omega+(\alpha+\beta)\,r_{t-1}^2+v_t-\beta v_{t-1},`, caption: r`an ARMA(1,1) in $r_t^2$ with autoregressive coefficient $\alpha+\beta$, the **persistence**.` },
      { t: 'p', md: r`For $\alpha+\beta<1$: $\bar\sigma^2=E[r_t^2]=\omega/(1-\alpha-\beta)$, and the $h$-step variance forecast decays geometrically to it:` },
      { t: 'math', tex: r`E_t[\sigma_{t+h}^2]=\bar\sigma^2+(\alpha+\beta)^{h-1}\big(\sigma_{t+1}^2-\bar\sigma^2\big),\qquad \text{half-life}=\frac{\ln 0.5}{\ln(\alpha+\beta)} .` },
      { t: 'p', md: r`With normal shocks, kurtosis is $\kappa=3\frac{1-(\alpha+\beta)^2}{1-(\alpha+\beta)^2-2\alpha^2}>3$ when the denominator is positive. Clustering alone produces fat tails.` },
    ],
    experiment: {
      intro: r`Top: simulated returns and conditional volatility. Bottom: autocorrelation of returns (left) and squared returns (right) with the $\pm1.96/\sqrt n$ band expected for iid data.`,
      prompts: [
        r`Set $\alpha=0$. What happens to clustering, kurtosis and the ACF of $r^2$?`,
        r`Push $\alpha+\beta$ close to 1. Predict the vol half-life, then read it off.`,
        r`Find parameters where the sample kurtosis is far from its theoretical value. Why is kurtosis hard to estimate?`,
      ],
    },
    research: [
      { t: 'list', items: [r`**Asymmetry:** equity volatility tends to rise more after falls than after rises (the leverage effect); GJR-GARCH and EGARCH add a sign term.`, r`**Realised volatility** from intraday data is a far less noisy measure of daily variance than $r_t^2$ and often forecasts better.`, r`**Use in practice:** volatility targeting scales positions by $1/\hat\sigma_t$. Moreira & Muir (2017) report that volatility-managed factor portfolios improved Sharpe ratios in their sample.`, r`**Estimation:** GARCH is fitted by (quasi-)maximum likelihood; parameters can be unstable across periods, and $\alpha+\beta$ estimates are often close to 1 in daily data.`] },
      { t: 'note', kind: 'warning', md: r`Predictable volatility does not imply predictable returns, and a GARCH fit says nothing about direction. It also only captures what it models: jumps and regime breaks can sit outside it.` },
      { t: 'code', caption: r`Fitting GARCH(1,1) with the arch package.`, code: r`
from arch import arch_model
# r: daily returns in percent
res = arch_model(r, vol="GARCH", p=1, q=1, dist="t").fit(disp="off")
print(res.params)            # omega, alpha[1], beta[1], nu
f = res.forecast(horizon=10).variance.iloc[-1]
` },
    ],
    citations: [
      { text: 'Engle, R. F. (1982). Autoregressive conditional heteroscedasticity with estimates of the variance of United Kingdom inflation. Econometrica, 50(4), 987–1007.', url: 'https://doi.org/10.2307/1912773' },
      { text: 'Bollerslev, T. (1986). Generalized autoregressive conditional heteroskedasticity. Journal of Econometrics, 31(3), 307–327.', url: 'https://doi.org/10.1016/0304-4076(86)90063-1' },
      { text: 'Cont, R. (2001). Empirical properties of asset returns: Stylized facts and statistical issues. Quantitative Finance, 1(2), 223–236.', url: 'https://doi.org/10.1080/713665670' },
      { text: 'Moreira, A., & Muir, T. (2017). Volatility-managed portfolios. Journal of Finance, 72(4), 1611–1644.', url: 'https://doi.org/10.1111/jofi.12513' },
    ],
  },

  // ------------------------------------------------------------------ HMM
  {
    id: 'hmm',
    title: 'Hidden Markov regime models',
    hook: 'Can you detect a market regime before it is over?',
    takeaway: r`The filtered probability, which uses data up to today, always lags a regime change. The smoothed probability looks sharper because it uses the future, which you can never trade on.`,
    domain: 'C',
    tags: ['HMM', 'regimes', 'filtering', 'look-ahead bias'],
    prereqs: ['garch', 'bayes'],
    minutes: 3,
    sim: 'hmm',
    intuition: [
      { t: 'p', md: r`Imagine the market has a hidden mood, calm or turbulent, that switches occasionally. You only see returns. A single big move might be bad luck in a calm regime or the first sign of turbulence, so evidence has to accumulate before you can tell.` },
      { t: 'p', md: r`An HMM does that bookkeeping with Bayes' rule at every step. Looking back at the whole history, regime boundaries look obvious. In real time they are not.` },
    ],
    math: [
      { t: 'p', md: r`Hidden state $z_t\in\{0,1\}$ is a Markov chain with $P(z_t=j\mid z_{t-1}=i)=a_{ij}$; observations $y_t\mid z_t=k\sim N(\mu_k,\sigma_k^2)$ with density $b_k(y)$.` },
      { t: 'p', md: r`**Forward (filtering) recursion.** With $\alpha_t(j)=P(z_t=j\mid y_{1:t})$:` },
      { t: 'math', tex: r`\alpha_t(j)=\frac{b_j(y_t)\sum_i\alpha_{t-1}(i)\,a_{ij}}{\sum_{k}b_k(y_t)\sum_i\alpha_{t-1}(i)\,a_{ik}} .`, caption: r`Predict with the transition matrix, then update with the likelihood: Bayes' rule each period.` },
      { t: 'p', md: r`**Backward pass.** $\beta_t(i)\propto\sum_j a_{ij}b_j(y_{t+1})\beta_{t+1}(j)$, and the smoothed probability is $P(z_t=j\mid y_{1:T})\propto\alpha_t(j)\beta_t(j)$, which uses $y_{t+1},\dots,y_T$.` },
      { t: 'math', tex: r`E[\text{duration in }j]=\frac{1}{1-a_{jj}},\qquad \pi_1=\frac{1-a_{00}}{2-a_{00}-a_{11}} .` },
      { t: 'note', kind: 'fact', md: r`At $t=T$ the filtered and smoothed probabilities coincide. Everywhere else the smoothed one conditions on information that did not exist at $t$.` },
    ],
    experiment: {
      intro: r`Shading marks the true turbulent regime. The orange line is the filtered probability, the one you could act on in real time.`,
      prompts: [
        r`Make the two volatilities similar (1.0 vs 1.3). Predict what happens to detection lag and accuracy.`,
        r`Turn on the smoothed probability. How much better does it look? Why would a backtest using it be invalid?`,
        r`Lower $P(\text{stay turbulent})$ to 0.85. Does the filter catch short episodes?`,
      ],
    },
    research: [
      { t: 'note', kind: 'warning', md: r`Two common sources of **look-ahead bias**: (1) trading on smoothed probabilities; (2) estimating the HMM parameters (Baum–Welch/EM) on the full sample and then "backtesting" the filter. Re-estimate on expanding windows and use only filtered probabilities.` },
      { t: 'list', items: [r`Here the filter knows the true parameters. In practice they are estimated, which adds parameter uncertainty and worsens detection.`, r`**Label switching:** EM may swap state labels between fits; order states by volatility.`, r`**How many states?** Compare by out-of-sample likelihood or information criteria, not in-sample fit.`, r`Regime models are often better at describing the past than at forecasting turning points (Ang & Timmermann 2012 review the evidence).`] },
      { t: 'code', caption: r`Gaussian HMM with hmmlearn; filtered probabilities need the forward pass only.`, code: r`
import numpy as np
from hmmlearn.hmm import GaussianHMM
m = GaussianHMM(n_components=2, covariance_type="full", n_iter=200, random_state=0)
m.fit(train_returns.reshape(-1, 1))          # fit on the training window only
# predict_proba() returns SMOOTHED probabilities (uses the whole sequence passed in):
# for real-time use, pass y[:t+1] and keep the last row, or write the forward pass.
` },
    ],
    citations: [
      { text: 'Hamilton, J. D. (1989). A new approach to the economic analysis of nonstationary time series and the business cycle. Econometrica, 57(2), 357–384.', url: 'https://doi.org/10.2307/1912559' },
      { text: 'Rabiner, L. R. (1989). A tutorial on hidden Markov models and selected applications in speech recognition. Proceedings of the IEEE, 77(2), 257–286.', url: 'https://doi.org/10.1109/5.18626' },
      { text: 'Ang, A., & Timmermann, A. (2012). Regime changes and financial markets. Annual Review of Financial Economics, 4, 313–337.' },
    ],
  },
]

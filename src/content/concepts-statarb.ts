import type { Concept } from './schema'

const r = String.raw

export const statArbConcepts: Concept[] = [
  // ------------------------------------------------------------------ cointegration
  {
    id: 'coint',
    title: 'Correlation vs. cointegration',
    hook: 'Why can two highly correlated stocks be terrible pairs-trading candidates?',
    takeaway: r`Correlation is about **co-movement of returns**; cointegration is about whether the **gap between prices stays bounded**. Pairs trading needs the second.`,
    domain: 'B',
    tags: ['cointegration', 'spurious regression', 'Engle–Granger', 'ADF', 'pairs'],
    prereqs: ['sqrt-time'],
    minutes: 3,
    sim: 'coint',
    intuition: [
      { t: 'p', md: r`A drunk wanders home and her dog wanders too. Each path is a random walk. If the dog is on a leash, the two can drift anywhere together, but the distance between them stays bounded: they are **cointegrated**. Without a leash they may happen to move in the same direction on most days (correlated steps) and still end up streets apart.` },
      { t: 'p', md: r`Pairs trading bets that the gap will close. That requires the leash. Daily return correlation of 0.9 says nothing about whether the leash exists.` },
      { t: 'note', kind: 'fact', md: r`Two **independent** random walks often show large sample correlations of their *price levels*. That correlation is spurious: it doesn't shrink towards zero as the sample grows (Phillips 1986).` },
    ],
    math: [
      { t: 'p', md: r`**Correlated returns, no leash.** Let $\Delta x_t=\varepsilon_{1t}$ and $\Delta y_t=\rho\,\varepsilon_{1t}+\sqrt{1-\rho^2}\,\varepsilon_{2t}$. The spread $s_t=y_t-x_t$ has increments with variance $(\rho-1)^2+(1-\rho^2)=2(1-\rho)$, so` },
      { t: 'math', tex: r`\operatorname{Var}(s_t)=2(1-\rho)\,t\ \longrightarrow\ \infty .`, caption: r`With $\rho=0.9$ and unit daily variance, the spread's sd after 250 days is $\sqrt{0.2\cdot250}\approx7.1$: it is still a random walk.` },
      { t: 'p', md: r`**Cointegration.** $x_t,y_t$ are $I(1)$ (random-walk-like) and there exists $\beta$ such that $y_t-\beta x_t$ is $I(0)$ (stationary). Example: $y_t=\beta x_t+s_t$ with $s_t=\phi s_{t-1}+\eta_t$, $|\phi|<1$.` },
      { t: 'p', md: r`**Engle–Granger two-step test.** (1) OLS $y_t=a+\beta x_t+u_t$; under cointegration $\hat\beta$ is *super-consistent* (error $O_p(T^{-1})$). (2) ADF regression on the residuals:` },
      { t: 'math', tex: r`\Delta\hat u_t=c+\gamma\,\hat u_{t-1}+\textstyle\sum_{i=1}^p\phi_i\,\Delta\hat u_{t-i}+e_t,\qquad H_0:\gamma=0\ \text{(no cointegration)} .` },
      { t: 'note', kind: 'fact', md: r`The $t$-statistic on $\gamma$ is **not** $t$-distributed. Because $\beta$ was estimated to make residuals look stationary, the critical values are more negative than Dickey–Fuller's: about $-3.34$ at 5% for two variables with a constant (MacKinnon 2010), versus $-2.86$ for a single known series.` },
    ],
    experiment: {
      intro: r`Top: two simulated price series. Middle: the regression residual (spread). Readouts give correlations and the Engle–Granger ADF statistic.`,
      prompts: [
        r`"Correlated returns" with $\rho=0.95$: predict whether the test finds cointegration, then check. Try several new samples.`,
        r`"Independent walks": how often is the correlation of levels above 0.5? Look at the histogram.`,
        r`"Cointegrated" with tiny $\kappa=0.01$: the leash is long. With 300 observations, does the test still detect it? (Low power.)`,
      ],
    },
    research: [
      { t: 'list', items: [r`**Screening many pairs is multiple testing.** With 100 stocks there are 4,950 pairs; at a 5% level about 250 "cointegrated" pairs appear by chance. Adjust, or demand an economic reason (same index, ADR vs ordinary share, ETF vs basket).`, r`**Structural breaks:** mergers, index changes or a change in business model can cut the leash. A pair that tested cointegrated last year can stop being cointegrated.`, r`**Power:** unit-root tests have low power against slow mean reversion in short samples. "Fail to reject" is not "no relationship".`, r`More than two assets: the Johansen procedure estimates the number of cointegrating vectors.`] },
      { t: 'note', kind: 'warning', md: r`A high correlation of *price levels* is the classic spurious regression of Granger & Newbold (1974): high $R^2$, large $t$-statistics, and residuals that are themselves a random walk.` },
      { t: 'code', caption: r`Engle–Granger with statsmodels (uses MacKinnon critical values).`, code: r`
from statsmodels.tsa.stattools import coint, adfuller
import statsmodels.api as sm
t_stat, p_value, crit = coint(y, x, trend="c")
beta = sm.OLS(y, sm.add_constant(x)).fit().params[1]
spread = y - beta * x
` },
    ],
    citations: [
      { text: 'Engle, R. F., & Granger, C. W. J. (1987). Co-integration and error correction: Representation, estimation, and testing. Econometrica, 55(2), 251–276.', url: 'https://doi.org/10.2307/1913236' },
      { text: 'Granger, C. W. J., & Newbold, P. (1974). Spurious regressions in econometrics. Journal of Econometrics, 2(2), 111–120.', url: 'https://doi.org/10.1016/0304-4076(74)90034-7' },
      { text: 'Phillips, P. C. B. (1986). Understanding spurious regressions in econometrics. Journal of Econometrics, 33(3), 311–340.' },
      { text: 'MacKinnon, J. G. (2010). Critical values for cointegration tests. Queen’s Economics Department Working Paper No. 1227.' },
      { text: 'Murray, M. P. (1994). A drunk and her dog: An illustration of cointegration and error correction. The American Statistician, 48(1), 37–39.' },
    ],
  },

  // ------------------------------------------------------------------ OU
  {
    id: 'ou',
    title: 'Ornstein–Uhlenbeck mean reversion',
    hook: 'How fast does a mean-reverting spread come home?',
    takeaway: r`OU deviations decay like $e^{-\theta t}$, with half-life $\ln2/\theta$. Estimating $\theta$ from short samples is noisy and biased towards finding **too much** mean reversion.`,
    domain: 'C',
    tags: ['OU process', 'SDE', 'half-life', 'AR(1)', 'estimation bias'],
    prereqs: ['sqrt-time'],
    minutes: 3,
    sim: 'ou',
    intuition: [
      { t: 'p', md: r`Picture a ball on a spring in a noisy room. The further it is from the centre, the harder the spring pulls it back; random kicks keep it from ever settling. Its typical distance from the centre stops growing. Compare a random walk, whose spread grows like $\sqrt t$ forever.` },
      { t: 'p', md: r`For a trader the key number is the **half-life**: how long until a deviation is expected to halve. It sets holding periods, how many trades per year you get, and how much each one costs relative to its profit.` },
    ],
    math: [
      { t: 'math', tex: r`dX_t=\theta(\mu-X_t)\,dt+\sigma\,dW_t,\qquad \theta>0 .` },
      { t: 'p', md: r`Multiply by $e^{\theta t}$ and apply Itô to $e^{\theta t}X_t$: $d(e^{\theta t}X_t)=\theta\mu e^{\theta t}dt+\sigma e^{\theta t}dW_t$. Integrating,` },
      { t: 'math', tex: r`X_t=\mu+(X_0-\mu)e^{-\theta t}+\sigma\int_0^t e^{-\theta(t-s)}\,dW_s .` },
      { t: 'p', md: r`The stochastic integral is Gaussian with variance $\sigma^2\int_0^te^{-2\theta(t-s)}ds$ (Itô isometry), so` },
      { t: 'math', tex: r`E[X_t]=\mu+(X_0-\mu)e^{-\theta t},\quad \operatorname{Var}(X_t)=\frac{\sigma^2}{2\theta}\big(1-e^{-2\theta t}\big),\quad t_{1/2}=\frac{\ln 2}{\theta} .` },
      { t: 'p', md: r`**Discretely sampled** at step $\Delta$ it is exactly an AR(1): $X_{t+\Delta}=a+bX_t+\epsilon$, $b=e^{-\theta\Delta}$. So $\hat\theta=-\ln\hat b/\Delta$, $\hat\mu=\hat a/(1-\hat b)$, $\hat\sigma=\operatorname{sd}(\hat\epsilon)\sqrt{2\hat\theta/(1-\hat b^2)}$.` },
      { t: 'note', kind: 'fact', md: r`The OLS AR coefficient is biased downward in finite samples, roughly $E[\hat b]-b\approx-(1+3b)/n$ when the mean is estimated (Kendall 1954). A downward-biased $\hat b$ means an **upward-biased** $\hat\theta$ and a too-short half-life.` },
    ],
    experiment: {
      intro: r`Paths start at $X_0$; the band is the exact $E[X_t]\pm2\,\mathrm{sd}(X_t)$. Readouts compare fitted $\hat\theta$ with the true $\theta$.`,
      prompts: [
        r`Predict: doubling $\theta$ changes the half-life how? And the stationary sd?`,
        r`Set $T=2$ and $\theta=0.5$. Click "New sample" a few times. How stable is $\hat\theta$ from one path?`,
        r`Compare the median $\hat\theta$ across 100 paths with the truth for $T=2$ vs $T=20$. Which way is the bias?`,
      ],
    },
    research: [
      { t: 'note', kind: 'assumption', md: r`Fitting an OU model to a spread does **not** imply the spread will keep mean reverting. The model assumes constant $\theta,\mu,\sigma$ and a relationship that persists; spreads can break (see the pairs card).` },
      { t: 'list', items: [r`**Half-life estimation**: report a confidence interval. A spread with a 10-day estimated half-life from one year of data could plausibly have a half-life two or three times longer.`, r`**Continuous-time thresholds:** optimal entry and exit levels for an OU spread with transaction costs can be derived analytically (Bertram 2010), but they rely on the parameters being known.`, r`**Time-varying mean:** if $\mu$ drifts, a fixed-mean OU fit confuses drift with deviation. Rolling or Kalman estimates trade this off against noise.`] },
      { t: 'code', code: r`
import numpy as np
def fit_ou(x, dt):
    b, a = np.polyfit(x[:-1], x[1:], 1)        # x[t+1] = a + b x[t]
    resid = x[1:] - (a + b * x[:-1])
    theta = -np.log(b) / dt
    sigma = resid.std(ddof=2) * np.sqrt(2 * theta / (1 - b**2))
    return theta, a / (1 - b), sigma, np.log(2) / theta   # theta, mu, sigma, half-life
` },
    ],
    citations: [
      { text: 'Uhlenbeck, G. E., & Ornstein, L. S. (1930). On the theory of the Brownian motion. Physical Review, 36(5), 823–841.', url: 'https://doi.org/10.1103/PhysRev.36.823' },
      { text: 'Kendall, M. G. (1954). Note on bias in the estimation of autocorrelation. Biometrika, 41(3/4), 403–404.' },
      { text: 'Bertram, W. K. (2010). Analytic solutions for optimal statistical arbitrage trading. Physica A, 389(11), 2234–2243.' },
    ],
  },

  // ------------------------------------------------------------------ pairs trading
  {
    id: 'pairs',
    title: 'Pairs trading with z-scores',
    hook: 'What actually happens when you trade a z-score?',
    takeaway: r`A z-score rule harvests mean reversion **if** the spread keeps reverting. When the relationship breaks, the same rule keeps adding to a losing position unless a stop intervenes.`,
    domain: 'D',
    tags: ['pairs trading', 'z-score', 'stop-loss', 'structural break', 'statistical arbitrage'],
    prereqs: ['coint', 'ou'],
    minutes: 3,
    sim: 'pairs',
    intuition: [
      { t: 'p', md: r`Two related assets drift apart; you sell the rich one, buy the cheap one, and wait for the gap to close. Measured in standard deviations from its recent mean, the gap is the z-score: enter at $|z|>2$, exit near 0.` },
      { t: 'p', md: r`The trade is effectively **short volatility of the spread**: many small wins when it reverts, and a large loss when it doesn't. The rule cannot tell an unusually wide but temporary gap from the start of a permanent break.` },
    ],
    math: [
      { t: 'math', tex: r`z_t=\frac{s_t-\bar s_{t-L+1:t}}{\hat\sigma_{t-L+1:t}},\qquad \text{pos}_t=\begin{cases}-1 & z_t>z_{in}\\+1 & z_t<-z_{in}\\0&|z_t|<z_{out}\ \text{(exit)}\end{cases}` },
      { t: 'p', md: r`P&L from holding $\text{pos}_t$ over the next step is $\text{pos}_t(s_{t+1}-s_t)$, minus cost $c\,|\text{pos}_t-\text{pos}_{t-1}|$. Only data up to $t$ enter $z_t$, which is what keeps the backtest free of look-ahead.` },
      { t: 'p', md: r`If the spread reverts fully, a round trip earns roughly $(z_{in}-z_{out})\hat\sigma-2c$. With an OU spread the expected holding time scales with the half-life, so the number of trades per year scales like $1/t_{1/2}$.` },
      { t: 'note', kind: 'fact', md: r`The rolling mean and sd lag the true spread. With a lookback $L$ much longer than the half-life, z-scores are dominated by the mean-reversion you want to trade. With $L$ near the half-life, the rolling mean chases the spread and the signal weakens.` },
    ],
    experiment: {
      intro: r`Simulated spread, its trailing z-score with thresholds, and cumulative P&L gross and net of costs. Turn on the break to see what happens when cointegration fails.`,
      prompts: [
        r`Predict: does a higher entry threshold mean more or fewer trades, and higher or lower profit per trade? Then test $z_{in}=1$ vs $2.5$.`,
        r`Turn on the break. How much of the earlier profit is given back after day 600? Does a tighter stop help? (Watch how the trailing z-score adapts to the new level, so the stop rarely fires.)`,
        r`Raise cost to 0.3. Which half-life still makes money after costs, 3 days or 30 days?`,
      ],
    },
    research: [
      { t: 'note', kind: 'empirical', md: r`Gatev, Goetzmann & Rouwenhorst (2006) studied a simple distance-based pairs rule on US equities over 1962–2002 and reported economically significant excess returns, with lower profits in the later years of their sample. Do & Faff (2010) found continued decline in profitability in subsequent data.` },
      { t: 'list', items: [r`**Divergence risk** is the core risk. A z-score stop realises losses on trades that would have recovered, and against a slow drift it may never fire at all, because the trailing mean and sd adapt to the new level. Monitoring the relationship itself (rolling cointegration tests, fundamentals) matters as much as the stop.`, r`**Crowding:** in August 2007 many quantitative equity market-neutral funds suffered sharp simultaneous losses, consistent with forced unwinding of similar positions (Khandani & Lo 2011).`, r`**Implementation:** two legs to execute, borrowing costs and short-sale constraints, and a hedge ratio that drifts (next card).`, r`**Selection bias:** pairs chosen because they mean-reverted in-sample will look better in-sample than they are.`] },
      { t: 'note', kind: 'warning', md: r`This simulation's spread is OU by construction. Real spreads are only approximately so and only for a while; never read a profitable simulation as evidence that the rule works on market data.` },
    ],
    citations: [
      { text: 'Gatev, E., Goetzmann, W. N., & Rouwenhorst, K. G. (2006). Pairs trading: Performance of a relative-value arbitrage rule. Review of Financial Studies, 19(3), 797–827.', url: 'https://doi.org/10.1093/rfs/hhj020' },
      { text: 'Do, B., & Faff, R. (2010). Does simple pairs trading still work? Financial Analysts Journal, 66(4), 83–95.' },
      { text: 'Khandani, A. E., & Lo, A. W. (2011). What happened to the quants in August 2007? Evidence from factors and transactions data. Journal of Financial Markets, 14(1), 1–46.' },
      { text: 'Avellaneda, M., & Lee, J.-H. (2010). Statistical arbitrage in the US equities market. Quantitative Finance, 10(7), 761–782.' },
    ],
  },

  // ------------------------------------------------------------------ Kalman
  {
    id: 'kalman',
    title: 'Kalman filtering a dynamic hedge ratio',
    hook: 'Why does the hedge ratio keep moving, and how do you track it?',
    takeaway: r`A Kalman filter is recursive Bayesian regression. The ratio $q/r$ sets how fast it forgets; set it too high and the filter absorbs the very spread you meant to trade.`,
    domain: 'D',
    tags: ['Kalman filter', 'state space', 'hedge ratio', 'rolling regression'],
    prereqs: ['pairs', 'bayes'],
    minutes: 3,
    sim: 'kalman',
    intuition: [
      { t: 'p', md: r`The right hedge ratio between two assets changes as businesses, index weights and volatility change. Rolling OLS re-estimates it in a fixed window, forgetting everything older and weighting everything inside equally.` },
      { t: 'p', md: r`The Kalman filter instead treats $\beta_t$ as a hidden state that drifts, and updates its belief every day by an amount proportional to how surprising the new observation is and how uncertain the current estimate is.` },
    ],
    math: [
      { t: 'math', tex: r`\text{state: }\beta_t=\beta_{t-1}+w_t,\ w_t\sim N(0,q);\qquad \text{observation: }y_t=\beta_t x_t+v_t,\ v_t\sim N(0,r).` },
      { t: 'p', md: r`**Predict:** $\beta_{t\mid t-1}=\beta_{t-1\mid t-1}$, $P_{t\mid t-1}=P_{t-1\mid t-1}+q$. **Update** with the innovation $e_t=y_t-\beta_{t\mid t-1}x_t$:` },
      { t: 'math', tex: r`K_t=\frac{P_{t\mid t-1}x_t}{x_t^2P_{t\mid t-1}+r},\qquad \beta_{t\mid t}=\beta_{t\mid t-1}+K_te_t,\qquad P_{t\mid t}=(1-K_tx_t)P_{t\mid t-1}.` },
      { t: 'p', md: r`With $q=0$ and a diffuse prior this is exactly recursive least squares, i.e. OLS on an expanding window. In the scalar local-level case ($x_t\equiv1$) the steady-state prior variance solves $P^2=qP+qr$, so $P=\tfrac12\big(q+\sqrt{q^2+4qr}\big)$ and the filter is an exponentially weighted average with constant gain $K=P/(P+r)$.` },
      { t: 'note', kind: 'fact', md: r`Only the ratio $q/r$ (signal-to-noise) affects the estimates of $\beta$; the levels of $q$ and $r$ also scale the reported uncertainty $P$.` },
    ],
    experiment: {
      intro: r`Black: the true, drifting hedge ratio. Orange: Kalman one-step-ahead estimate. Blue: rolling OLS using data up to $t-1$.`,
      prompts: [
        r`Set $\log_{10}q$ to the value shown as "matched to truth". Is the Kalman RMSE lower than rolling OLS?`,
        r`Push $q$ very high ($-1$). The estimate becomes noisy. What happens to the spread sd computed with the posterior $\beta_{t\mid t}$?`,
        r`Set the true drift to 0. Which now wins, a small $q$ or a long OLS window?`,
      ],
    },
    research: [
      { t: 'note', kind: 'warning', md: r`Using the **posterior** $\beta_{t\mid t}$ to form today's spread uses $y_t$ to estimate the hedge that is then applied to $y_t$. The spread is mechanically shrunk, so a backtest on it looks too good. Trade on $\beta_{t\mid t-1}$.` },
      { t: 'list', items: [r`**Tuning:** $q$ and $r$ can be estimated by maximum likelihood via the prediction-error decomposition. Tuning them to maximise backtest P&L is another way to overfit.`, r`A very adaptive filter can make almost any pair's residual look stationary, because it absorbs persistent deviations into $\beta_t$. Stationarity of a filtered residual is weak evidence of a real relationship.`, r`Add an intercept state ($\alpha_t$) for a time-varying mean; the multivariate filter has the same structure with matrices.`] },
    ],
    citations: [
      { text: 'Kalman, R. E. (1960). A new approach to linear filtering and prediction problems. Journal of Basic Engineering, 82(1), 35–45.', url: 'https://doi.org/10.1115/1.3662552' },
      { text: 'Durbin, J., & Koopman, S. J. (2012). Time Series Analysis by State Space Methods (2nd ed.). Oxford University Press.' },
      { text: 'Chan, E. P. (2013). Algorithmic Trading: Winning Strategies and Their Rationale. Wiley (Kalman filter for pairs, Ch. 3).' },
    ],
  },

  // ------------------------------------------------------------------ crowding
  {
    id: 'crowding',
    title: 'Crowding and alpha decay',
    hook: 'What happens when thousands of traders discover the same alpha?',
    takeaway: r`In a simple equilibrium with shared price impact, per-trader profit falls like $1/(N+1)^2$ and the mispricing is mostly competed away. Crowded trades also tend to unwind together.`,
    domain: 'D',
    tags: ['capacity', 'crowding', 'market impact', 'alpha decay', 'game theory'],
    prereqs: ['tx-costs'],
    minutes: 2,
    sim: 'crowding',
    intuition: [
      { t: 'p', md: r`A mispricing is a fixed pie. One trader trading it moves the price part of the way back to fair value and keeps a big slice. Ten traders trading the same signal push the price ten times as hard: each gets a small slice, and most of the pie is eaten by price impact, which means it ends up in the price.` },
      { t: 'p', md: r`That is alpha decay seen from inside the market: the signal still "works" in the sense that prices move, but its profit is shared and competed away.` },
    ],
    math: [
      { t: 'p', md: r`**Stylised Cournot model** (an assumption). $N$ traders see mispricing $\alpha$; trader $i$ chooses size $x_i$ and the price moves by $\lambda\sum_jx_j$. Profit $\pi_i=x_i\big(\alpha-\lambda\sum_jx_j\big)$. The first-order condition $\alpha-\lambda\sum_jx_j-\lambda x_i=0$ gives the symmetric equilibrium` },
      { t: 'math', tex: r`x^*=\frac{\alpha}{\lambda(N+1)},\qquad \pi^*=\frac{\alpha^2}{\lambda(N+1)^2},\qquad \Pi=N\pi^*=\frac{N}{(N+1)^2}\frac{\alpha^2}{\lambda},\qquad \frac{\lambda Nx^*}{\alpha}=\frac{N}{N+1}.` },
      { t: 'p', md: r`With a fixed cost $F$ per trader (data, people, infrastructure), entry stops when $\pi^*<F$: $N_{\max}=\lfloor\alpha/\sqrt{\lambda F}-1\rfloor$.` },
      { t: 'note', kind: 'insight', md: r`A monopolist ($N=1$) deliberately leaves half the mispricing on the table, because trading more would cost more in impact than it earns.` },
    ],
    experiment: {
      intro: r`Profit per trader and in total as more traders share one signal (α = λ = 1). Dashed: the mispricing that survives their trading.`,
      prompts: [
        r`Predict: going from 1 to 3 traders, by what factor does profit per trader fall? (Hint: $(N+1)^2$.)`,
        r`Raise the fixed cost. How many traders can the signal support?`,
        r`Why does total profit fall even though the price correction rises?`,
      ],
    },
    research: [
      { t: 'note', kind: 'empirical', md: r`McLean & Pontiff (2016) studied 97 published cross-sectional return predictors and found portfolio returns about 26% lower out-of-sample and 58% lower after publication, which they interpret partly as investors learning from the research.` },
      { t: 'list', items: [r`**Crowding risk** is more than lower average returns: crowded positions can unwind together when one large holder deleverages (see August 2007, Khandani & Lo 2011; Stein 2009 on crowding and leverage).`, r`**Measuring crowding**: overlap of holdings, short interest, correlation of returns among funds, flows into the factor.`, r`**Capacity**: the AUM at which marginal impact cost equals marginal alpha. It falls with turnover and rises with market liquidity.`] },
      { t: 'note', kind: 'assumption', md: r`The Cournot model treats traders as identical, impact as linear and permanent, and the game as one-shot. It shows the direction of the effect, not its size in any real market.` },
    ],
    citations: [
      { text: 'McLean, R. D., & Pontiff, J. (2016). Does academic research destroy stock return predictability? Journal of Finance, 71(1), 5–32.', url: 'https://doi.org/10.1111/jofi.12365' },
      { text: 'Stein, J. C. (2009). Presidential address: Sophisticated investors and market efficiency. Journal of Finance, 64(4), 1517–1548.' },
      { text: 'Khandani, A. E., & Lo, A. W. (2011). What happened to the quants in August 2007? Evidence from factors and transactions data. Journal of Financial Markets, 14(1), 1–46.' },
    ],
  },
]

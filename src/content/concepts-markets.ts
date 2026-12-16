import type { Concept } from './schema'

const r = String.raw

export const marketConcepts: Concept[] = [
  // ------------------------------------------------------------------ order book
  {
    id: 'orderbook',
    title: 'Walking the limit order book',
    hook: 'What does it really cost to buy 1,000 shares?',
    takeaway: r`A market order pays the half-spread **plus** the cost of consuming deeper levels. Cost per share rises with size, so execution cost is a function of how much you trade, not a constant.`,
    domain: 'F',
    tags: ['limit order book', 'spread', 'slippage', 'market impact', 'VWAP'],
    prereqs: [],
    minutes: 2,
    sim: 'orderbook',
    intuition: [
      { t: 'p', md: r`The order book is a queue of resting offers to buy (bids) and sell (asks) at each price. The **mid** is halfway between the best bid and the best ask. A small buy market order fills at the best ask and pays half the spread relative to mid.` },
      { t: 'p', md: r`A large buy eats through the best ask, then the next price level, and so on. Its average price, the VWAP of its fills, is worse than the best ask. The extra cost is the order's immediate **price impact**.` },
    ],
    math: [
      { t: 'math', tex: r`\text{VWAP}=\frac{\sum_i p_iq_i}{\sum_i q_i},\qquad \text{cost (bps)}=10^4\cdot\frac{\text{VWAP}-m}{m}.` },
      { t: 'p', md: r`With flat depth $D$ shares per tick $\delta$ and spread $s$, a buy of $Q=kD$ shares consumes $k$ levels and its average price is $m+\tfrac s2+\tfrac{\delta}{2}(k-1)$: cost grows **linearly** in $Q$ in this static book.` },
      { t: 'p', md: r`**Effective spread** of a fill at price $p$ is $2|p-m|$; the **realised spread** compares $p$ with the mid some time later. Their difference is the price impact that the liquidity provider lost to the trader.` },
      { t: 'note', kind: 'empirical', md: r`Measured on metaorders (large orders split over time), average impact is closer to a **square-root law**, $I\approx Y\sigma\sqrt{Q/V}$, with $\sigma$ daily volatility, $V$ daily volume and $Y$ of order one (Tóth et al. 2011; Bouchaud et al. 2018). The book refills between child orders, so the static walk is not the whole story.` },
    ],
    experiment: {
      intro: r`Left: the book (yellow = shares your order consumes). Right: cost versus order size.`,
      prompts: [
        r`Predict: halve the depth per level. Does the cost of a 900-share order roughly double? Why not exactly?`,
        r`With a 1-tick spread and tick size 0.01, how big must an order be before impact exceeds the half-spread?`,
        r`Turn depth growth to 0 and look at the cost curve. What shape is it?`,
      ],
    },
    research: [
      { t: 'list', items: [r`**The visible book is not all the liquidity**: hidden and iceberg orders, other venues, and liquidity that arrives in response to your trade.`, r`**Optimal execution** (Almgren & Chriss 2001) splits an order over time, trading lower impact against the risk of prices moving while you wait.`, r`**Tick size matters**: in large-tick stocks the spread is pinned at one tick and queues are long; there, queue position and limit-order fill probability dominate costs.`, r`**Limit vs market orders**: a limit order earns the spread but risks not filling, or filling only when the price is moving against it (adverse selection, next card).`] },
      { t: 'note', kind: 'assumption', md: r`This simulation uses a static book with no hidden liquidity and no replenishment. It shows the mechanics of a single sweep, not realistic impact.` },
    ],
    citations: [
      { text: 'Harris, L. (2003). Trading and Exchanges: Market Microstructure for Practitioners. Oxford University Press.' },
      { text: 'Bouchaud, J.-P., Bonart, J., Donier, J., & Gould, M. (2018). Trades, Quotes and Prices: Financial Markets Under the Microscope. Cambridge University Press.' },
      { text: 'Tóth, B., Lempérière, Y., Deremble, C., de Lataillade, J., Kockelkoren, J., & Bouchaud, J.-P. (2011). Anomalous price impact and the critical nature of liquidity in financial markets. Physical Review X, 1, 021006.', url: 'https://doi.org/10.1103/PhysRevX.1.021006' },
      { text: 'Almgren, R., & Chriss, N. (2001). Optimal execution of portfolio transactions. Journal of Risk, 3(2), 5–39.' },
    ],
  },

  // ------------------------------------------------------------------ market making
  {
    id: 'market-making',
    title: 'Market making, adverse selection and latency',
    hook: 'Why can faster execution make a trading strategy more profitable?',
    takeaway: r`A market maker earns the spread from uninformed flow and loses to informed flow. Stale quotes make the informed traders' edge larger, so latency turns directly into adverse selection.`,
    domain: 'F',
    tags: ['market making', 'adverse selection', 'inventory risk', 'latency', 'Glosten–Milgrom'],
    prereqs: ['orderbook'],
    minutes: 3,
    sim: 'market-maker',
    intuition: [
      { t: 'p', md: r`A market maker posts a bid and an ask and hopes to buy low from sellers and sell high to buyers. Against random traders that is a toll booth: earn the half-spread per trade.` },
      { t: 'p', md: r`But some counterparties know where the price is going. They only trade when your quote is wrong, so you systematically buy just before the price falls and sell just before it rises. If your quotes are a few milliseconds stale, they are wrong more often and by more.` },
    ],
    math: [
      { t: 'p', md: r`**Glosten–Milgrom.** Value is $V_H$ or $V_L$ with equal probability; a fraction $\pi$ of traders know it. A competitive maker sets $\text{ask}=E[V\mid\text{buy}]$, $\text{bid}=E[V\mid\text{sell}]$. Then $P(V_H\mid\text{buy})=\tfrac{1+\pi}{2}$ and` },
      { t: 'math', tex: r`\text{ask}-\text{bid}=\pi\,(V_H-V_L).`, caption: r`The spread exists purely to compensate for adverse selection.` },
      { t: 'p', md: r`**This simulation.** Quotes are $\pm h$ around a mid that is $L$ steps stale; the mid is a Gaussian random walk. The mispricing an informed trader sees is $D\sim N(0,(L+1)\sigma^2)$, and they trade only when $|D|>h$. Expected P&L per arrival (no skew) is` },
      { t: 'math', tex: r`E=(1-\pi)\,h-\pi\cdot2\,E\big[(D-h)^+\big],\qquad E[(D-h)^+]=s\big(\varphi(h/s)-\tfrac hs(1-\Phi(h/s))\big),\ s=\sigma\sqrt{L+1}.` },
      { t: 'p', md: r`**Inventory.** Avellaneda–Stoikov quote around a reservation price $r=m-q\gamma\sigma^2(T-t)$, skewing quotes to shed inventory $q$; optimal total spread $\gamma\sigma^2(T-t)+\tfrac2\gamma\ln(1+\tfrac\gamma k)$.` },
    ],
    experiment: {
      intro: r`Total P&L decomposed into spread captured and adverse selection (the one-step markout of each fill). Readouts compare with the closed-form expectation.`,
      prompts: [
        r`Predict, then test: with π = 40% and h = 0.5, does a quote latency of 4 steps keep the maker profitable?`,
        r`Set the inventory skew to 0. What happens to the inventory path and to the variability of P&L?`,
        r`Find the break-even half-spread for π = 60%. Why does it rise with latency?`,
      ],
    },
    research: [
      { t: 'note', kind: 'empirical', md: r`Budish, Cramton & Shim (2015) document that, in continuous limit order books, quotes are routinely picked off after public price moves by the fastest traders. They argue this creates a latency arms race and propose frequent batch auctions as a market design response.` },
      { t: 'list', items: [r`Real P&L includes exchange fees and rebates, queue priority (who gets filled first at a price), partial fills and order size.`, r`**Markouts** (P&L of fills measured $\Delta t$ later, for several $\Delta t$) are the standard diagnostic for adverse selection.`, r`Menkveld (2013) studied a single high-frequency market maker and found its profit came from earning the spread on a very large number of trades, partly offset by losses on inventory.`] },
      { t: 'note', kind: 'assumption', md: r`Informed traders here know the next mid exactly and the mid is a Gaussian random walk. The model isolates mechanisms; its numbers are not estimates of real market-making profitability.` },
    ],
    citations: [
      { text: 'Glosten, L. R., & Milgrom, P. R. (1985). Bid, ask and transaction prices in a specialist market with heterogeneously informed traders. Journal of Financial Economics, 14(1), 71–100.', url: 'https://doi.org/10.1016/0304-405X(85)90044-3' },
      { text: 'Avellaneda, M., & Stoikov, S. (2008). High-frequency trading in a limit order book. Quantitative Finance, 8(3), 217–224.', url: 'https://doi.org/10.1080/14697680701381228' },
      { text: 'Budish, E., Cramton, P., & Shim, J. (2015). The high-frequency trading arms race: Frequent batch auctions as a market design response. Quarterly Journal of Economics, 130(4), 1547–1621.', url: 'https://doi.org/10.1093/qje/qjv027' },
      { text: 'Menkveld, A. J. (2013). High frequency trading and the new market makers. Journal of Financial Markets, 16(4), 712–740.' },
      { text: 'Kyle, A. S. (1985). Continuous auctions and insider trading. Econometrica, 53(6), 1315–1335.', url: 'https://doi.org/10.2307/1913210' },
    ],
  },

  // ------------------------------------------------------------------ transaction costs
  {
    id: 'tx-costs',
    title: 'Turnover and transaction costs',
    hook: 'Why does a great signal become a losing strategy?',
    takeaway: r`Net return = gross alpha − cost × turnover. Fast signals have high turnover; trading **more slowly** than the signal can raise net Sharpe even though it lowers gross Sharpe.`,
    domain: 'E',
    tags: ['transaction costs', 'turnover', 'execution', 'capacity', 'signal decay'],
    prereqs: ['win-rate', 'orderbook'],
    minutes: 3,
    sim: 'tx-costs',
    intuition: [
      { t: 'p', md: r`A signal that predicts tomorrow's return a little but changes every day forces you to trade every day. Each trade pays spread and impact. If the expected gain per trade is smaller than the cost, the strategy loses money no matter how significant its predictive power is.` },
      { t: 'p', md: r`The fix is not always a better signal. Trading only part of the way towards the signal each day sacrifices some alpha but saves more in costs.` },
    ],
    math: [
      { t: 'math', tex: r`r^{net}_{t+1}=w_t\,r_{t+1}-c\,|w_t-w_{t-1}| .` },
      { t: 'p', md: r`Let the signal be AR(1) with unit variance and persistence $\phi=2^{-1/t_{1/2}}$, and let $r_{t+1}=\sigma(\mathrm{IC}\,s_t+\sqrt{1-\mathrm{IC}^2}\,\varepsilon)$. Trading the signal fully ($w_t=s_t$):` },
      { t: 'math', tex: r`E[w_tr_{t+1}]=\mathrm{IC}\,\sigma,\qquad E|w_t-w_{t-1}|=\sqrt{2(1-\phi)}\sqrt{2/\pi},\qquad c^*=\frac{\mathrm{IC}\,\sigma}{\sqrt{2(1-\phi)}\sqrt{2/\pi}} .`, caption: r`Break-even cost $c^*$. For IC 0.05, $\sigma$ 1%, half-life 3 days: $c^*\approx9.8$ bps per unit traded.` },
      { t: 'p', md: r`**Partial adjustment** $w_t=w_{t-1}+\eta(s_t-w_{t-1})$ smooths the position. With quadratic costs, Gârleanu & Pedersen (2013) show that trading partially towards an "aim" portfolio is optimal. With linear costs the optimum is a no-trade band, of which $\eta$ is a rough proxy here.` },
      { t: 'note', kind: 'fact', md: r`Gross daily Sharpe with $\eta=1$ is $\mathrm{IC}/\sqrt{1+\mathrm{IC}^2}$, so annualised $\approx\mathrm{IC}\sqrt{252}$. That is the fundamental law $IR\approx IC\sqrt{\text{breadth}}$ with 252 independent bets a year.` },
    ],
    experiment: {
      intro: r`Cumulative gross and net returns over ten simulated years. Below: net Sharpe as a function of trading speed $\eta$ on the same data.`,
      prompts: [
        r`Predict whether a 1-day half-life signal with IC 0.05 survives 5 bps costs. Then check the break-even cost.`,
        r`Find the best $\eta$ for a 1-day half-life at 5 bps. How much gross Sharpe did you give up?`,
        r`Lengthen the half-life to 20 days. Why does trading speed matter less?`,
      ],
    },
    research: [
      { t: 'note', kind: 'empirical', md: r`Novy-Marx & Velikov (2016) estimated trading costs for a broad set of published equity anomalies and found that many high-turnover strategies do not earn significant returns after costs, while low-turnover ones mostly survive.` },
      { t: 'list', items: [r`**Costs are uncertain and size-dependent.** Always show results across a range of cost assumptions (a cost-sensitivity curve), and remember impact grows with AUM, which defines capacity.`, r`Include all costs: commissions and fees, half-spread, impact, borrow for shorts, funding, and slippage from delayed execution.`, r`**Optimising $\eta$ on the backtest is itself fitting a parameter**; validate it out of sample.`] },
      { t: 'note', kind: 'warning', md: r`Linear costs only here. With square-root impact, large positions cost more per unit traded, so the optimal speed also depends on size.` },
    ],
    citations: [
      { text: 'Novy-Marx, R., & Velikov, M. (2016). A taxonomy of anomalies and their trading costs. Review of Financial Studies, 29(1), 104–147.' },
      { text: 'Gârleanu, N., & Pedersen, L. H. (2013). Dynamic trading with predictable returns and transaction costs. Journal of Finance, 68(6), 2309–2340.', url: 'https://doi.org/10.1111/jofi.12080' },
      { text: 'Grinold, R. C., & Kahn, R. N. (2000). Active Portfolio Management (2nd ed.). McGraw-Hill.' },
    ],
  },

  // ------------------------------------------------------------------ LF vs HF
  {
    id: 'lf-vs-hf',
    title: 'Low-frequency vs. high-frequency research',
    hook: 'Is high-frequency trading just low-frequency trading, only faster?',
    takeaway: r`No. Shorter horizons shrink the price move per trade like $\sqrt h$ while costs stay roughly fixed, which changes everything: data, execution, infrastructure, capacity and how research is validated.`,
    domain: 'F',
    tags: ['HFT', 'horizon', 'microstructure noise', 'capacity', 'research methodology'],
    prereqs: ['tx-costs', 'sqrt-time'],
    minutes: 3,
    sim: 'horizon',
    intuition: [
      { t: 'p', md: r`Over a month a stock might move 7%; over a minute, a few basis points. A 2 bp round-trip cost is negligible for the first and fatal for the second unless the forecast is extremely accurate or you earn the spread instead of paying it.` },
      { t: 'p', md: r`So high-frequency strategies are mostly **about execution**: posting liquidity, queue position, latency, fees. Low-frequency strategies are mostly about **forecasting and risk**: factors, portfolio construction, avoiding overfitting with few independent observations.` },
    ],
    math: [
      { t: 'p', md: r`If forecast $f$ and $h$-horizon return are jointly normal with correlation IC, the expected gain of trading $\mathrm{sign}(f)$ is` },
      { t: 'math', tex: r`E[r_h\,\mathrm{sign}(f)]=\mathrm{IC}\,\sigma_h\sqrt{2/\pi},\qquad \sigma_h=\sigma_{day}\sqrt{h/390\,\text{min}}\quad(\text{assumed}).` },
      { t: 'p', md: r`Setting this equal to a fixed cost $c$ gives the break-even horizon $h^*=390\big(c/(\mathrm{IC}\,\sigma_{day}\sqrt{2/\pi})\big)^2$ minutes. Short horizons need high IC, low cost, or both.` },
      { t: 'p', md: r`**Microstructure noise.** Trade prices bounce between bid and ask. With efficient mid and random trade direction, Roll (1984) shows $\operatorname{Cov}(\Delta p_t,\Delta p_{t-1})=-s^2/4$, so $s=2\sqrt{-\operatorname{Cov}}$. The same noise inflates realised variance at high sampling frequencies (Zhang, Mykland & Aït-Sahalia 2005).` },
    ],
    experiment: {
      intro: r`Expected gross edge per trade (bps) versus holding horizon, under the square-root-of-time assumption, against a fixed round-trip cost.`,
      prompts: [
        r`Predict the break-even horizon for IC 0.05, 1.5% daily vol, 2 bps cost. Then read it off.`,
        r`What IC would a 1-minute strategy need at 2 bps cost? Is that plausible?`,
        r`Drop the cost to 0.2 bps, roughly what a liquidity provider might pay net of rebates. What changes?`,
      ],
    },
    research: [
      {
        t: 'table',
        head: ['Dimension', 'Low/medium frequency (days–months)', 'High frequency (ms–minutes)'],
        rows: [
          ['Data', 'Daily bars, fundamentals, alternative data; point-in-time issues, survivorship', 'Order-book messages, trades, quotes; exchange timestamps, venue fragmentation, huge volume'],
          ['Signal horizon', 'Days to months; decays slowly', 'Milliseconds to minutes; decays fast'],
          ['Costs', 'Spread and impact matter but are a fraction of edge', 'Spread and fees *are* the economics; often earn rather than pay the spread'],
          ['Execution', 'Scheduling algorithms (VWAP, implementation shortfall)', 'Queue position, order types, cancel/replace, latency'],
          ['Infrastructure', 'Research cluster, data pipelines', 'Co-location, low-latency networking, specialised hardware'],
          ['Capacity', 'Large; limited by impact at scale', 'Small per strategy; limited by available liquidity'],
          ['Statistics', 'Few independent observations; overfitting is the main danger', 'Millions of observations, but non-stationary and dominated by microstructure noise'],
          ['Validation', 'Walk-forward backtests, cross-sectional tests, cost sensitivity', 'Event-level simulation with queue and fill models; live A/B tests'],
          ['Main risks', 'Factor exposure, crowding, regime change', 'Adverse selection, inventory, technology and operational risk'],
        ],
      },
      { t: 'note', kind: 'warning', md: r`The square-root-of-time assumption breaks most at short horizons, where returns have negative autocorrelation from bid–ask bounce, and IC itself is horizon-specific. The chart is an order-of-magnitude argument, not a model of any market.` },
    ],
    citations: [
      { text: 'Roll, R. (1984). A simple implicit measure of the effective bid-ask spread in an efficient market. Journal of Finance, 39(4), 1127–1139.' },
      { text: 'Zhang, L., Mykland, P. A., & Aït-Sahalia, Y. (2005). A tale of two time scales: Determining integrated volatility with noisy high-frequency data. Journal of the American Statistical Association, 100(472), 1394–1411.' },
      { text: 'Cartea, Á., Jaimungal, S., & Penalva, J. (2015). Algorithmic and High-Frequency Trading. Cambridge University Press.' },
      { text: 'Hasbrouck, J. (2007). Empirical Market Microstructure. Oxford University Press.' },
    ],
  },

  // ------------------------------------------------------------------ momentum vs mean reversion
  {
    id: 'mom-mr',
    title: 'Momentum vs. mean reversion',
    hook: 'Momentum or mean reversion: which one is right?',
    takeaway: r`Neither in general. The sign of return autocorrelation at a given horizon decides, and both lose to costs when prices are a random walk.`,
    domain: 'E',
    tags: ['momentum', 'mean reversion', 'autocorrelation', 'AR(1)', 'trend following'],
    prereqs: ['arcsine', 'sqrt-time'],
    minutes: 3,
    sim: 'mom-mr',
    intuition: [
      { t: 'p', md: r`Momentum bets that recent winners keep winning; mean reversion bets they give back. They are the same bet with opposite sign. Which one makes money depends on whether returns are positively or negatively autocorrelated at the horizon you trade.` },
      { t: 'p', md: r`Real markets can show both at different horizons and in different assets, which is why the horizon must be part of the hypothesis.` },
    ],
    math: [
      { t: 'p', md: r`Let returns be AR(1): $r_{t+1}=\phi r_t+e_{t+1}$, $\operatorname{Var}(r)=\sigma^2$. The covariance between the trailing $k$-day return and tomorrow's return is` },
      { t: 'math', tex: r`\operatorname{Cov}\Big(\sum_{i=0}^{k-1}r_{t-i},\,r_{t+1}\Big)=\sigma^2\sum_{i=0}^{k-1}\phi^{i+1}=\sigma^2\,\frac{\phi(1-\phi^k)}{1-\phi}.` },
      { t: 'p', md: r`For $k=1$ and Gaussian shocks, $E[\mathrm{sign}(r_t)\,r_{t+1}]=\phi\,\sigma\sqrt{2/\pi}$, so the gross daily Sharpe of momentum is $\phi\sqrt{2/\pi}/\sqrt{1-2\phi^2/\pi}$, and mean reversion's is exactly the negative.` },
      { t: 'note', kind: 'fact', md: r`Before costs the two strategies' P&L are mirror images. After costs both lose when $\phi=0$, since both pay to trade a series with nothing to predict.` },
    ],
    experiment: {
      intro: r`Ten simulated years of AR(1) returns. Top: cumulative net returns. Bottom: net Sharpe of each strategy across lookbacks on the same returns.`,
      prompts: [
        r`Set $\phi=0$ and cost 0. Are the two equity curves exact mirror images? Now add 1 bp cost.`,
        r`Set $\phi=-0.1$. Which lookback works best for mean reversion, and why does a long lookback dilute it?`,
        r`At $\phi=0.03$, does the theoretical gross Sharpe survive 1 bp per trade? Compare readouts.`,
      ],
    },
    research: [
      { t: 'note', kind: 'empirical', md: r`Published evidence differs by horizon and asset: short-horizon (weekly to monthly) **reversal** in individual US stocks (Lehmann 1990; Jegadeesh 1990), intermediate-horizon (3–12 month) cross-sectional **momentum** (Jegadeesh & Titman 1993), and **time-series momentum** across futures markets (Moskowitz, Ooi & Pedersen 2012).` },
      { t: 'list', items: [r`**Time-series vs. cross-sectional**: TSMOM trades each asset on its own past; cross-sectional momentum ranks assets against each other. They are different hypotheses.`, r`**Momentum crashes**: Daniel & Moskowitz (2016) document severe momentum losses in rebounds after market declines.`, r`An AR(1) is a toy. Real return dynamics are weak, time-varying and noisy, and a backtest's apparent $\phi$ is itself estimated with error of about $1/\sqrt T$.`] },
    ],
    citations: [
      { text: 'Jegadeesh, N., & Titman, S. (1993). Returns to buying winners and selling losers: Implications for stock market efficiency. Journal of Finance, 48(1), 65–91.', url: 'https://doi.org/10.1111/j.1540-6261.1993.tb04702.x' },
      { text: 'Jegadeesh, N. (1990). Evidence of predictable behavior of security returns. Journal of Finance, 45(3), 881–898.' },
      { text: 'Lehmann, B. N. (1990). Fads, martingales, and market efficiency. Quarterly Journal of Economics, 105(1), 1–28.' },
      { text: 'Moskowitz, T. J., Ooi, Y. H., & Pedersen, L. H. (2012). Time series momentum. Journal of Financial Economics, 104(2), 228–250.', url: 'https://doi.org/10.1016/j.jfineco.2011.11.003' },
      { text: 'Daniel, K., & Moskowitz, T. J. (2016). Momentum crashes. Journal of Financial Economics, 122(2), 221–247.' },
    ],
  },
]

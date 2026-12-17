# QuantScroll

A swipeable, short-form learning feed for quantitative research: every card asks a sharp question, then offers four optional depths — **intuition → mathematics → live simulation → researcher's perspective** — with spaced-repetition quick checks, learning paths, a prerequisite knowledge map, guided research-lab experiments and a progress dashboard.

Everything runs locally in the browser. No backend, no paid APIs, no market data.

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # 71 tests: maths vs SciPy/statsmodels, content, recommender, persistence, feedback, questions
npm run build          # multi-file build in dist/
npm run build:single   # one self-contained dist-single/index.html (open it straight from disk)
python3 scripts/make_reference.py   # regenerate the SciPy/statsmodels reference fixture
```

## What is in the MVP

| Area | Status |
|---|---|
| Discovery feed | Vertical scroll-snap feed, mobile-first; keyboard `j/k`, `1–4`, `Enter`, `b`, `?` |
| Cards | 22 concepts, each with 4 depth levels, labelled claims (fact / assumption / empirical / hypothesis / simulation / failure mode), Python snippets and references |
| Simulations | 22 interactive, seeded simulations (sample paths vs. theory, readouts compared with closed forms) |
| Challenge mode | 47 questions (multiple choice, numeric, predict-then-see), confidence rating before reveal, calibration stats |
| Spaced repetition | Simplified SM-2 per concept; confident errors are rescheduled soonest |
| Learning paths | The six paths from the brief, with demonstrated-understanding progress |
| Knowledge map | Layered prerequisite DAG coloured by domain and mastery + full A–H syllabus |
| Research lab | 4 guided experiments: correlation vs. cointegration, overfitting, momentum vs. mean reversion, cost of execution |
| Glossary | 81 searchable terms (one-line definition, formula, tiny example), tappable underlined terms in card text open a pop-up, each entry lists the cards that use it, terms can be saved (`quantscroll.glossary.v1`) |
| Persistence | `localStorage` (`quantscroll.progress.v1`), export/import JSON, reset |

## Architecture

```
src/
  lib/          pure, tested maths: rng, stats (OLS, ADF, ACF, distributions), processes
                (RW, GBM, OU, GARCH, HMM filter/smoother, Kalman), finance, experiments, srs, recommend
  sims/         one SimDef per simulation: param schema + pure compute() + View + readouts()
  content/      typed lesson data: concepts-*.ts, challenges.ts, paths/curriculum/lab in index.ts
  components/   SimShell (auto-generated controls, seeds, readouts), SVG charts, KaTeX rich text, Question
  screens/      Feed, Concept, Practice, Explore (paths + map), Lab, Progress (+ Saved)
  state/        learner model + persistence (store.tsx), hash router
tests/          vitest suites; fixtures/reference.json from SciPy/statsmodels
```

**Adding a card:** add a `Concept` object to a `content/concepts-*.ts` file (rich text supports `$inline$`, `$$display$$`, `**bold**`), point `sim` at an existing simulation id or add a new `SimDef` to `sims/` and `sims/registry.ts`, add at least one challenge, and run `npm test` — the content suite checks that the sim exists, prerequisites form a DAG, challenge/preset parameters are valid, and every LaTeX fragment compiles.

**Adding a glossary term:** add an entry to `content/glossary.ts`. `match` lists the phrasings that become tappable in card text (whole words; phrases with two capitals in a row, such as `OU`, only match in capitals). Avoid everyday words; give an ambiguous term a parenthetical name such as `Spread (pairs)` so only its listed phrasings link. `npm test` checks references, KaTeX, that no phrase belongs to two entries and that every entry is used by a card. Links are off inside quiz prompts and options (they could give the answer away) and inside buttons.

**Recommendations** are deliberately rule-based and explained on every card: new discoveries in a curated order (unseen prerequisites inserted next), a retrieval check a few cards after first exposure, due spaced reviews, re-shown weak concepts, and "apply" suggestions once prerequisites are demonstrated. There is no ML model.

## Verification performed

- `tsc` clean; production and single-file builds succeed (single file ≈ 1.25 MB).
- Unit tests: ADF statistic matches `statsmodels.adfuller` to 1e-8; ACF, OLS, Spearman, skew/kurtosis, normal CDF/inverse, log-gamma, beta CDF/quantiles and E[max of N normals] match SciPy; Monte Carlo checks for √t scaling, GBM mean/median, OU moments and fitting, GARCH variance/kurtosis, HMM filter/smoother vs. brute-force enumeration, Kalman = recursive least squares at q = 0, Sharpe SE (Lo 2002), market-maker P&L vs. closed form, leakage and overfitting experiments.
- Content: 22 cards × 4 levels, >300 LaTeX fragments compile; every simulation runs at every preset used by the content within 400 ms.
- Browser (headless Chrome, 390×844 and 1440×900): feed scrolling and keyboard navigation, level switching, slider changes updating readouts, answering questions, bookmarks and progress surviving a reload, all 88 concept levels rendering with no KaTeX errors, no console errors.

## Known limitations / not yet built

- 22 of roughly 90 syllabus topics have cards; the rest are listed as planned on the Knowledge map.
- Simulations run on the main thread; very large settings (e.g. 5,000 paths × 2,000 steps) can pause the UI briefly.
- Charts have text readouts and ARIA labels but no per-chart data-table view yet.
- Progress lives in one browser's storage (export/import is the only sync).
- Some references are given without links where a DOI could not be confirmed; all are standard, verifiable publications.
- Future hooks (not implemented): Python exercises, AI tutoring, real datasets, research notebooks.

All charts are illustrative simulations from stated models, never market data.

## iPad / offline app

The built app lives in `docs/` and is served by GitHub Pages (Settings → Pages → Deploy from branch `main`, folder `/docs`). Open the Pages URL once in Safari, then Share → Add to Home Screen.

- **Offline + updates:** `sw/sw.template.js` is written to `sw.js` at build time with a version hash, so each release gets a new cache and the app shows "A new version is ready · Update now". See `AUDIT.md` → Priority 2.
- **Data safety:** progress and comments are validated on load, unreadable data is quarantined (never overwritten), daily snapshots, restore and full backup live in Progress → Your data. See `AUDIT.md` → Priority 3.
- **Feedback:** comment buttons on cards, levels, simulations, questions and lab experiments. Export as JSON (`FEEDBACK_FORMAT.md`) and run `node scripts/feedback-report.mjs <file>` for a worklist.
- **Real-device testing:** `IPAD_TESTING.md`.

To release: `npm ci && npm test && npm run build:single && rm -rf docs/* && cp dist-single/* docs/ && touch docs/.nojekyll`, then commit and push to `main`.

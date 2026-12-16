# QuantScroll post-MVP audit (v0.1 → v0.2)

Date: 2026-12-16 · Scope: the five priorities in the external review · Baseline: commit `4ca19fd` (v0.1.0 as deployed to GitHub Pages).

Every finding is labelled:

- **Verified defect**: reproduced, or demonstrated by a failing case that is now a test.
- **Design weakness**: works as written, but limits reliability or learning value.
- **Hypothetical risk**: plausible, not observed. Hardened only when that was cheap.

"Fixed" means the change is in this branch and covered by a test or a scripted browser check. Anything that needs a real iPad is listed under [What remains unverified](#what-remains-unverified).

## Summary

| # | Area | Finding | Type | Status |
|---|---|---|---|---|
| P3.1 | Persistence | Unreadable saved progress is replaced with empty progress and then **overwritten** on the next save | Verified defect | Fixed |
| P3.2 | Persistence | Progress saved by a newer app version is reset to empty by an older cached copy, and overwritten | Verified defect | Fixed |
| P3.3 | Persistence | A wrongly typed field (for example non-array `attempts`) crashes rendering to a blank screen, with no recovery path | Verified defect | Fixed |
| P2.1 | Offline | A fixed cache name with stale-while-revalidate means updates need two launches, can lag a further 10 min behind the HTTP cache, and are invisible to the user | Verified defect | Fixed |
| P4.1 | Questions | 25 of 33 multiple-choice answers are option 2, in a fixed order, so "always pick B" scores about 76% | Verified defect | Fixed |
| P4.2 | Questions | A decimal comma ("19,05") is parsed as 1905 and marked wrong | Verified defect | Fixed |
| P1 | Feedback | No categories, versions, editing, JSON, status, or comments on levels, sims and questions | Missing feature | Built |
| P3.4 | Persistence | Import and reset could not be undone. Import silently dropped bookmarks to unknown concepts | Verified defect | Fixed |
| P5.1 | Maths | Engle–Granger test used the asymptotic 5% critical value at every sample size (−3.34 vs −3.40 at n = 100) | Design weakness | Fixed |
| P5.2 | Maths | Pairs sim: some slider combinations make the rule degenerate, with no warning | Design weakness | Fixed |
| P5.3 | Maths | HMM filter can underflow to NaN on far outliers | Hypothetical risk | Hardened |
| P4.3 | Questions | About 2 questions per concept. Reviews recycle the same items, which trains recognition of the item rather than the concept | Design weakness | Proposed |
| P4.4 | Questions | 14 of 22 concepts have no transfer question, and 7 have no reasoning question | Design weakness | Proposed |
| P5.4 | Maths | Pairs and Kalman sims hand the model the true hedge structure and noise level, which flatters both methods | Design weakness | Proposed (content) |

No defects were found in the numerical cores (OU, ADF, HMM, Kalman, Sharpe statistics, BH and Holm). They already matched SciPy and statsmodels in the existing tests, and the new checks agree.

---

## Priority 1: Offline feedback system

**Before (v0.1, `src/state/feedback.ts`):** comments were `{id, at, text, rating?, card?}` in `quantscroll.feedback.v1`. They had no category, no app or content version, and no edit or status. Export was plain text only. They could be attached to feed cards or left as general comments, nothing else.

**After:**

- `src/state/feedback.ts`. Each note records `id`, `createdAt`, `updatedAt`, `appVersion` (package.json), `contentVersion` (a build-time hash of `src/content/*`), `category` (error, confusing, too-hard, too-easy, bug, idea, praise, other), an optional `rating`, `text`, a structured `target`, a `label` and a `status` (new, exported, reviewed, with timestamps).
- Targets cover a card, a single depth level (`conceptId` + `level`), a simulation (`simId`, `conceptId`, **current params and seed**, so the exact chart can be reproduced), a question (`questionId`), a lab experiment, or general.
- Comment buttons are on feed cards (`src/screens/Feed.tsx`), the concept header for the current level (`src/screens/Concept.tsx`), every full simulation (`src/components/SimShell.tsx`), every answered question (`src/components/Question.tsx`) and lab experiments (`src/screens/Lab.tsx`).
- `src/screens/Feedback.tsx` has edit, delete (with confirm), mark reviewed and mark new, plus New / Exported / Reviewed / All filters.
- Export options: **Copy JSON**, **Share file** (iPadOS share sheet, where `navigator.canShare({files})` allows it) and **Save file**. Exporting marks notes `exported` and **never deletes**. Every export contains all notes not yet marked reviewed, so a lost paste loses nothing.
- Migration: v1 comments are merged into v2 on load, and the v1 key is left untouched. Stored as `{schema, notes}` in `quantscroll.feedback.v2`. An unknown future schema makes the store read-only instead of being overwritten.
- Comments are included in daily snapshots and full backups (see Priority 3).
- For Claude Code: [`FEEDBACK_FORMAT.md`](FEEDBACK_FORMAT.md) documents the schema. `node scripts/feedback-report.mjs export.json` validates an export and prints a prioritised checklist that maps each comment to its source file, concept and level, or sim with params.

Tests: `tests/feedback.test.ts` covers validation, v1 migration, v1+v2 merging without duplicates, corrupt-store quarantine, newer-schema read-only, and the export round trip.

## Priority 2: Offline reliability

**Before (`public/sw.js`, v0.1):**

- **P2.1 Verified defect.** The cache name was a constant (`quantscroll-v1`), with stale-while-revalidate for every request:
  - The first launch after a release served the old app. The new one arrived only on the following launch, and the user had no way to tell.
  - Revalidation used `fetch(req)` through the HTTP cache. GitHub Pages sends `Cache-Control: max-age=600` (checked against the live site), so the "new" copy could itself be up to 10 minutes stale.
  - Old app code could start up after a newer version had already written data, which led to P3.2 below.
- Design weakness: no recovery if the cache was partly evicted, and no offline message for files that were never cached.

**After (`sw/sw.template.js` → `dist-single/sw.js`, written by the `quantscroll-sw` plugin in `vite.config.ts`):**

- The service worker version is a hash of the built `index.html`, so every release ships a byte-different `sw.js` and a **new cache name**. Browsers re-check `sw.js` itself without the HTTP cache.
- On install, files are precached with `cache: 'reload'`, which bypasses the HTTP cache. The new worker **waits** while the old one keeps serving its own consistent cache.
- `src/lib/pwa.ts` detects the waiting worker and shows **"A new version of QuantScroll is ready · Update now"** (`src/components/StatusBanner.tsx`). Tapping it activates the new worker, deletes the old caches and reloads. It also checks for updates whenever the app returns to the foreground, because iPad apps are rarely relaunched.
- Serving is cache-only for precached files. On a cache miss it tries the network, then **any older QuantScroll cache**, then returns a plain "open once while online" response.
- `navigator.storage.persist()` is requested on start (best effort).

Browser-checked (headless Chrome, iPad viewport, local server): first install → controlled. Offline reload works. Simulated release → banner appears → "Update now" → new cache active, old cache deleted, new HTML served, comments intact.

iPadOS facts that shape the workflow, from WebKit's documented behaviour. These are not bugs:

- A Home Screen web app has **storage separate from Safari**. Progress made in a Safari tab does not appear in the installed app. Export a backup and import it if needed.
- Home Screen web apps are exempt from Safari's 7-day script-writable-storage cap. Storage can still be cleared by the user, or by iPadOS under severe storage pressure. Daily snapshots don't help there because they live in the same storage, which is why **Export full backup** exists.

The real-device test plan is in [`IPAD_TESTING.md`](IPAD_TESTING.md).

## Priority 3: Data persistence

**Before (`src/state/store.tsx` v0.1, `loadProgress` / `save` / `importJSON`):**

- **P3.1 Verified defect.** `JSON.parse` failure → `return empty()` → the next state change saves the empty state over the unreadable original. Data loss with no notice. The new test "corrupted JSON is quarantined verbatim" checks this.
- **P3.2 Verified defect.** `if (p.v !== 1) return empty()` treats data from a *newer* schema as empty, and the next save destroys it. This is reachable through the old service worker's stale launch (P2.1).
- **P3.3 Verified defect.** `{ ...empty(), ...p }` trusts every field's type. For example `attempts: {}` throws in `recentAccuracy` during render, which gives a blank screen with no recovery, because there was no error boundary.
- **P3.4 Verified defect.** Import checked only `v` and `typeof seen`. It replaced all progress with no undo, as did reset. Import also filtered bookmarks to *currently known* concept ids, so renaming a card deleted bookmarks.
- Design weakness: saves are debounced by 150 ms. iPadOS can suspend or kill a backgrounded web app, so the final change could be lost.

**After:**

- `src/state/persist.ts` holds shared safe-storage rules:
  - Never overwrite data that couldn't be read. A verbatim copy goes to a recovery slot first (`quantscroll.recovery.v1`, last 3).
  - Never write over data from a newer version.
  - Take snapshots before destructive actions and once a day (`quantscroll.snapshots.v1`, last 5, deduplicated, trimmed oldest-first if storage is full, live data never touched).
  - Wrap every storage access in try/catch.
- `sanitizeProgress` repairs entries one at a time: bad entries are dropped individually, numbers are clamped, and **unknown concept ids are kept**. `loadProgressFrom` returns `ok`, `new`, `recovered`, `newer-version` (shown read-only, never written) or `unavailable`. `PROGRESS_VERSION` and a marked spot in `loadProgressFrom` are where future migrations go.
- `parseImport` accepts a progress export or a full raw backup (progress plus comments) and rejects junk with a reason. Import and reset both snapshot first.
- Pending saves are flushed on `visibilitychange` (hidden) and `pagehide`.
- `src/components/ErrorBoundary.tsx`: a render crash shows a recovery page with **Copy a backup of my data** and Reload, instead of a blank screen.
- Progress → *Your data* has **Export full backup**, Import, **Automatic backups → Restore** (which snapshots the current state first, so a restore can be undone) and **Recovery copies → Copy raw data**. A banner appears whenever data was recovered, is read-only, or can't be saved.

Tests: `tests/persist.test.ts` (16 cases) covers missing, valid round trip, corrupt, newer version, partial damage, junk types, unknown ids, clamping, three import shapes, snapshot cap, dedupe and restore, the daily cadence, a full device, and the raw dump.

Hypothetical risk, not changed: `attempts` grows without limit. At roughly 100 bytes per answer, the 5 MB origin quota allows about 50,000 answers.

## Priority 4: Learning effectiveness

Each of the 47 questions is now tagged with what it measures (`skill` in `src/content/schema.ts`, set in `src/content/challenges.ts`):

| Skill | Meaning | Count |
|---|---|---|
| Recognition | recall a definition or named result | 5 |
| Mathematical reasoning | carry out a derivation or calculation | 19 |
| Prediction | commit to what a model or simulation will do, then see it | 15 |
| Transfer | apply the idea to an unfamiliar research situation | 8 |

Progress now reports accuracy per skill next to calibration.

Findings:

- **P4.1 Verified defect.** 25 of 33 choice questions have the correct answer in position 2, and options were always shown in authored order. Accuracy therefore partly measured position memory. **Fixed:** options are reshuffled on every attempt (`shuffledOrder` in `src/components/Question.tsx`, keyboard digits follow the shown order). A test records the authored bias so it can't silently return.
- **P4.2 Verified defect.** `Number(text.replace(/[,%\s]/g,''))` turned "19,05" into 1905. **Fixed:** `parseNumber` handles decimal commas, thousands separators and the Unicode minus, and rejects ambiguous input.
- **P4.3 Design weakness.** About 2.1 questions per concept. Spaced review is per concept and rotates through at most 3 items, so after a few reviews the learner recognises *the question*. This is the biggest limit on what "mastery" means today.
- **P4.4 Design weakness.** Coverage gaps:
  - No transfer question: bayes, clt, coint, crowding, garch, kalman, lf-vs-hf, market-making, mom-mr, ou, ppv, sharpe-noise, tx-costs, vol-drag.
  - No reasoning question: arcsine, kalman, leakage, lf-vs-hf, market-making, overfit, pairs.
- Design weakness: mastery is 75% recency-weighted accuracy with weight 0.5 on the latest answer, so one answer moves it by up to 37 points.
- Strengths worth keeping: confidence is collected before the answer is revealed, confidently wrong answers are rescheduled soonest, and calibration is shown.

Proposed next steps. These are deliberately **not** done, because the review asked not to expand content before Priorities 1 and 2:

1. **Parametrised questions**: numeric items generated from the existing `lib/` functions with fresh numbers on every review, for example an OU half-life from a random θ, or a Kalman gain for given q and r. This addresses P4.3 without writing new prose and reuses the tested maths.
2. **One transfer item per concept**, written as a short research scenario (a backtest, a referee report, a data quirk), starting with the 14 concepts that have none.
3. **Predict, then run**: for every `predict` item, require the learner to set the simulation to the predicted configuration before revealing. This turns prediction into experimentation.
4. **Short "why" items**: after a correct answer, one tap picks the reason from 3 explanations. This separates a correct guess from understanding, at a cost of about 5 seconds.
5. **Mastery per skill**: show a concept as solid only once it has a correct reasoning *and* a correct transfer answer, not just a high recent accuracy.

All of these keep the 30-second card format. They run inside the existing quick-check slot.

## Priority 5: Mathematical audit

| Topic | Code | Checked | Result |
|---|---|---|---|
| Ornstein–Uhlenbeck | `src/lib/processes.ts` `ouPath`, `ouMoments`, `fitOU`. Sim `ou` in `src/sims/timeseries.tsx`. Card in `src/content/concepts-statarb.ts` | Exact AR(1) transition, moments, AR(1)→(θ, μ, σ) mapping, half-life ln2/θ, Kendall bias statement −(1+3b)/n | **Correct.** Risk: σ formula divides by θ, but slider minimum 0.05 prevents θ = 0. `fitOU` returns NaN when b ∉ (0, 1) and the UI handles it |
| ADF / Engle–Granger | `stats.ts` `adf`. Sim `coint` | Regression and alignment match `statsmodels.adfuller` to 1e-8 (existing test) | **P5.1 weakness, fixed.** Asymptotic EG value −3.336 was used for n = 100–2000. New `adfCrit5(nobs, vars)` uses MacKinnon (2010) finite-sample surfaces and matches `statsmodels…mackinnoncrit` to 1e-7 (new test). The sim and lab text now show the sample-size value. Remaining limitation: fixed lag 1 with no information-criterion lag choice, stated in the model text |
| Hidden Markov model | `hmmFilterSmooth`, `simulateHMM`. Sim `hmm` | Scaled forward–backward. Stationary initial distribution. Smoothed probabilities labelled as using future data | **Correct** (existing brute-force test). **P5.3:** emission densities could underflow to 0 for far outliers, making everything NaN. Not reachable with current slider ranges. Hardened by per-step log scaling, with a new test using a 60σ outlier |
| Kalman hedge ratio | `kalmanHedge`. Sim `kalman` | Random-walk β, scalar observation, prior β(t\|t−1) used for trading, posterior look-ahead shown as a warning | **Correct and consistent with its DGP** (q = 0 equals recursive least squares, existing test). **P5.4 weakness:** no intercept, and the filter is handed the true observation noise r = 0.25, so it looks better than it would with r estimated |
| Pairs / stat arb | `pairsBacktest`. Sim `pairs` | Trailing z-score uses information at t, position earns s(t+1) − s(t), costs per unit traded | **No look-ahead.** **P5.2, fixed:** exit ≥ entry (next-day churn) and entry ≥ stop (never trades) now show a rule-check warning. **P5.4 weakness:** the spread is simulated directly with a known hedge ratio, so hedge-estimation error, a main real-world failure, is absent. The card should say so |
| Multiple testing | `ppv`, `bhAdjust`, `holmAdjust`, `expectedMaxStdNormal`, `expectedMaxApprox`, `sharpeSE`. Sims `ppv`, `sharpe-sig`, `overfit` | PPV formula, BH step-up, Holm step-down (existing tests), E[max] by Simpson vs the Bailey–López de Prado approximation, annual Sharpe SE √((1+SR²/504)/years) | **Correct.** Weakness: the overfitting experiment's strategies are nearly independent sign-flips, while real searches test correlated variants, so the effective number of trials is smaller. Worth one sentence on the card |

## Implementation plan

Done in this branch, in order:

1. Persistence layer, validation, migrations, snapshots, error boundary (P3).
2. Feedback v2 with JSON export, status, edit and contextual targets (P1).
3. Versioned service worker with the update banner (P2).
4. Question shuffling, numeric parsing, skill tags and per-skill progress (P4.1, P4.2).
5. Finite-sample critical values, HMM hardening, pairs rule check (P5).
6. Tests (42 → 71), this report, the iPad checklist, and the feedback format and report script.

Next, after Sean's iPad pass:

1. Run [`IPAD_TESTING.md`](IPAD_TESTING.md) on a real iPad and fix anything it finds.
2. Parametrised review questions (P4.3).
3. Transfer and reasoning items for the gaps in P4.4.
4. Content notes for P5.4 (known hedge ratio, true r) and the overfitting effective-N caveat.
5. Then resume curriculum expansion.

## What remains unverified

- **Nothing in this release has been run on a real iPad.** Every browser check used desktop Chrome, headless, at iPad viewport sizes. Safari and WebKit service-worker behaviour, the Home Screen install, the share sheet with files, `navigator.storage.persist()` and background-kill save flushing all need the [`IPAD_TESTING.md`](IPAD_TESTING.md) pass.
- Whether iPadOS shows the "Save file" download from a standalone Home Screen app, or only through the share sheet.
- Behaviour when the device's storage quota is actually reached (simulated with an in-memory quota in tests only).
- Pre-existing and cosmetic: on first paint of the pairs and Kalman simulations, the browser console logs transient "NaN" SVG attribute warnings, which clear on the next render. This is also present in v0.1. No visible effect; left for a chart-layer cleanup.
- The v0.1 → v0.2 upgrade on Sean's iPad. v0.1's service worker uses stale-while-revalidate, so the first launch after deploy still shows v0.1. The second launch loads v0.2, which migrates v1 comments. Verify this happens and nothing is lost.

# Feedback export format (`quantscroll.feedback/2`)

QuantScroll keeps comments on the device. **You → Feedback → Copy JSON / Share file / Save file** produces one JSON document:

```json
{
  "schema": "quantscroll.feedback/2",
  "exportedAt": "2026-12-16T15:04:11.000Z",
  "appVersion": "0.2.0",
  "contentVersion": "9cc282fce4",
  "count": 2,
  "notes": [
    {
      "id": "m4x1k2ab3c",
      "createdAt": 1797431051000,
      "createdAtISO": "2026-12-16T15:04:11.000Z",
      "updatedAt": 1797431051000,
      "appVersion": "0.2.0",
      "contentVersion": "9cc282fce4",
      "category": "error",
      "rating": "down",
      "text": "Is sigma here the diffusion volatility or the stationary sd? The notation switches.",
      "target": { "type": "level", "conceptId": "ou", "level": 2 },
      "label": "Ornstein–Uhlenbeck mean reversion · Mathematics",
      "status": "exported",
      "exportedAt": 1797431100000
    },
    {
      "id": "m4x1k9zz1q",
      "createdAt": 1797431200000,
      "createdAtISO": "2026-12-16T15:06:40.000Z",
      "updatedAt": 1797431200000,
      "appVersion": "0.2.0",
      "contentVersion": "9cc282fce4",
      "category": "confusing",
      "text": "Why does the half-life readout jump when I move sigma?",
      "target": { "type": "simulation", "simId": "ou", "conceptId": "ou", "seed": 42, "params": { "theta": 1, "mu": 0, "sigma": 2.5, "x0": 3, "T": 10, "paths": 20 } },
      "label": "Ornstein–Uhlenbeck sample paths",
      "status": "new"
    }
  ]
}
```

(The example values are illustrative.)

## Fields

| Field | Meaning |
|---|---|
| `id` | Stable id. Use it to refer back to a comment |
| `createdAt`, `updatedAt` | Epoch ms. `updatedAt > createdAt` means the comment was edited |
| `appVersion` | `package.json` version of the build the comment was written in |
| `contentVersion` | First 10 hex digits of a SHA-256 over `src/content/*` at build time. If it differs from the current build's, the wording the comment refers to may have changed |
| `category` | `error` · `bug` · `confusing` · `too-hard` · `too-easy` · `idea` · `praise` · `other` |
| `rating` | Optional `up` / `down` |
| `text` | Free text, may be empty if only a rating was given |
| `label` | Human-readable title shown in the app when the comment was made |
| `status` | `new` (never exported), `exported`, `reviewed`. Exports include everything not `reviewed` |
| `target.type = card` | `conceptId`: the feed card (hook, takeaway, first paragraph) |
| `target.type = level` | `conceptId`, `level` 1–4 = intuition, math, experiment, research blocks of that concept |
| `target.type = simulation` | `simId`, optional `conceptId`, `seed`, `params`: exactly reproduces the chart the learner saw |
| `target.type = question` | `questionId` in `src/content/challenges.ts`, `conceptId` |
| `target.type = lab` | `experimentId` in `src/content/index.ts` (`lab`) |
| `target.type = general` | App-wide comment |

## Processing with Claude Code

```bash
node scripts/feedback-report.mjs quantscroll-feedback-2026-12-16.json
```

This validates the schema, then prints a Markdown checklist ordered P1 (errors, bugs) → P5 (praise). Each item names the file and object to edit, for example `src/content/concepts-statarb.ts → concept ou → math`, or `src/sims/timeseries.tsx → sim ou with params {…}, seed 42`. Suggested loop: run the report, fix the P1 items with tests, then tell the learner which comment ids were addressed so they can mark them **reviewed** in the app.

## Compatibility

- Comments from v0.1 (`quantscroll.feedback.v1`, plain `{id, at, text, rating?, card?}`) are migrated on load with `appVersion: "0.1.0"`, `contentVersion: "unknown"`. The v1 key is left in place.
- A store whose `schema` is not `quantscroll.feedback/2` (a future format) is opened read-only by this version, never rewritten.
- Comments are included in the daily automatic snapshots and in **Progress → Export full backup**.

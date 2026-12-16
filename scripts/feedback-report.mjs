#!/usr/bin/env node
// Turn a QuantScroll feedback export (schema "quantscroll.feedback/2") into a
// prioritised Markdown worklist, mapping every comment to the source file to edit.
//
//   node scripts/feedback-report.mjs quantscroll-feedback-2026-12-16.json > feedback.md
//
// No dependencies. Exits non-zero (with the reason) if the file is not a valid export.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const file = process.argv[2]
if (!file) {
  console.error('usage: node scripts/feedback-report.mjs <export.json>')
  process.exit(2)
}

let data
try {
  data = JSON.parse(readFileSync(file, 'utf8'))
} catch (e) {
  console.error(`Not valid JSON: ${e.message}`)
  process.exit(1)
}
if (data.schema !== 'quantscroll.feedback/2' || !Array.isArray(data.notes)) {
  console.error(`Unexpected schema ${JSON.stringify(data.schema)}; expected "quantscroll.feedback/2".`)
  process.exit(1)
}

// Where each kind of target lives in the source tree.
const root = new URL('..', import.meta.url).pathname
const contentDir = join(root, 'src/content')
const conceptFile = {}
for (const f of readdirSync(contentDir).filter((f) => f.startsWith('concepts-'))) {
  const src = readFileSync(join(contentDir, f), 'utf8')
  for (const m of src.matchAll(/\n\s{2,4}id: '([\w-]+)',\n\s+title:/g)) conceptFile[m[1]] = `src/content/${f}`
}
const simFile = {}
for (const f of readdirSync(join(root, 'src/sims')).filter((f) => f.endsWith('.tsx'))) {
  const src = readFileSync(join(root, 'src/sims', f), 'utf8')
  for (const m of src.matchAll(/defineSim\(\{\s*\n\s*id: '([\w-]+)'/g)) simFile[m[1]] = `src/sims/${f}`
}
const LEVEL = ['intuition', 'math', 'experiment', 'research']
const where = (t) => {
  switch (t.type) {
    case 'card': return `${conceptFile[t.conceptId] ?? 'src/content/?'} → concept \`${t.conceptId}\` (hook / takeaway / intuition)`
    case 'level': return `${conceptFile[t.conceptId] ?? 'src/content/?'} → concept \`${t.conceptId}\` → \`${LEVEL[t.level - 1]}\``
    case 'simulation': return `${simFile[t.simId] ?? 'src/sims/?'} → sim \`${t.simId}\`${t.params ? ` with params ${JSON.stringify(t.params)}` : ''}${t.seed !== undefined ? `, seed ${t.seed}` : ''}`
    case 'question': return `src/content/challenges.ts → question \`${t.questionId}\` (concept \`${t.conceptId}\`)`
    case 'lab': return `src/content/index.ts → lab experiment \`${t.experimentId}\``
    default: return 'general (app-wide)'
  }
}

const PRIORITY = { error: 1, bug: 1, confusing: 2, 'too-hard': 2, 'too-easy': 3, idea: 3, other: 4, praise: 5 }
const open = data.notes.filter((n) => n.status !== 'reviewed')
open.sort((a, b) => (PRIORITY[a.category] ?? 4) - (PRIORITY[b.category] ?? 4) || a.createdAt - b.createdAt)

const out = []
out.push(`# QuantScroll feedback worklist`, '')
out.push(`Export ${data.exportedAt} · app ${data.appVersion} · content ${data.contentVersion} · ${open.length} open of ${data.notes.length}`, '')
const stale = open.filter((n) => n.contentVersion !== data.contentVersion)
if (stale.length) out.push(`> ${stale.length} comment(s) were written against older content (contentVersion differs); check the wording still matches before editing.`, '')
let lastP = 0
for (const n of open) {
  const p = PRIORITY[n.category] ?? 4
  if (p !== lastP) {
    if (lastP) out.push('')
    out.push(`## ${['', 'P1 · errors and bugs', 'P2 · clarity and difficulty', 'P3 · depth and ideas', 'P4 · other', 'P5 · praise (what to keep)'][p]}`, '')
    lastP = p
  }
  out.push(`- [ ] **${n.label || n.target.type}** · ${n.category}${n.rating ? ` · ${n.rating === 'up' ? 'liked' : 'disliked'}` : ''} · id \`${n.id}\``)
  out.push(`  - where: ${where(n.target)}`)
  if (n.text) out.push(`  - says: ${n.text.replace(/\n/g, ' ')}`)
}
console.log(out.join('\n'))

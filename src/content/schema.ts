// Content schema. Lessons are data, not components, so new cards can be added
// (or generated, or loaded from JSON later) without touching UI code.

export type DomainId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H'

export const DOMAINS: Record<DomainId, { name: string; short: string; color: string }> = {
  A: { name: 'Mathematical foundations', short: 'Maths', color: 'var(--color-s1)' },
  B: { name: 'Statistics & econometrics', short: 'Stats', color: 'var(--color-s3)' },
  C: { name: 'Stochastic processes', short: 'Stochastic', color: 'var(--color-s7)' },
  D: { name: 'Statistical arbitrage', short: 'Stat arb', color: 'var(--color-s2)' },
  E: { name: 'Low/medium-frequency research', short: 'LF research', color: 'var(--color-s4)' },
  F: { name: 'Microstructure & HFT', short: 'Microstructure', color: 'var(--color-s5)' },
  G: { name: 'Machine learning for finance', short: 'ML', color: 'var(--color-s6)' },
  H: { name: 'Research methodology', short: 'Methodology', color: 'var(--color-s8)' },
}

/** What kind of claim a statement is. Every card labels its claims with these. */
export type Epistemic = 'fact' | 'assumption' | 'empirical' | 'hypothesis' | 'simulation' | 'warning' | 'insight'

export const EPISTEMIC: Record<Epistemic, { label: string; color: string; blurb: string }> = {
  fact: { label: 'Mathematical fact', color: 'var(--color-s1)', blurb: 'Follows by proof from the stated definitions.' },
  assumption: { label: 'Modelling assumption', color: 'var(--color-s4)', blurb: 'Chosen for tractability; may be false for real markets.' },
  empirical: { label: 'Empirical observation', color: 'var(--color-s3)', blurb: 'Reported in published studies of real data; see citations.' },
  hypothesis: { label: 'Hypothesis', color: 'var(--color-s7)', blurb: 'A testable claim, not established.' },
  simulation: { label: 'Illustrative simulation', color: 'var(--color-s2)', blurb: 'Generated from a stated model. Not market data.' },
  warning: { label: 'Where it breaks', color: 'var(--color-s8)', blurb: 'A failure mode or common misreading.' },
  insight: { label: 'Research insight', color: 'var(--color-accent)', blurb: 'How practitioners use or test this.' },
}

/** Lightweight rich text: `$inline$`, `$$display$$`, **bold**, *italic*, `code`. */
export type Md = string

export type Block =
  | { t: 'p'; md: Md }
  | { t: 'math'; tex: string; caption?: Md }
  | { t: 'note'; kind: Epistemic; md: Md }
  | { t: 'list'; items: Md[]; ordered?: boolean }
  | { t: 'code'; code: string; caption?: Md }
  | { t: 'table'; head: Md[]; rows: Md[][] }
  | { t: 'steps'; items: { title: string; md: Md }[] }

export interface Citation {
  text: string
  url?: string
}

export type SimId = string

export interface Concept {
  id: string
  title: string
  /** the scroll-stopping question */
  hook: string
  /** one-sentence takeaway */
  takeaway: Md
  domain: DomainId
  tags: string[]
  prereqs: string[]
  minutes: number
  sim: SimId
  /** parameter overrides for the feed teaser / experiment */
  simParams?: Record<string, number | string | boolean>
  intuition: Block[]
  math: Block[]
  experiment: { intro: Md; prompts: Md[] }
  research: Block[]
  citations: Citation[]
}

/**
 * What a question measures (see AUDIT.md, "Learning effectiveness"):
 * - recognition: recall a definition, fact or named result
 * - reasoning:   carry out a derivation or calculation
 * - prediction:  commit to what a model or simulation will do before seeing it
 * - transfer:    apply the idea to an unfamiliar, practical research situation
 */
export type Skill = 'recognition' | 'reasoning' | 'prediction' | 'transfer'
export const SKILLS: { id: Skill; label: string }[] = [
  { id: 'recognition', label: 'Recognition' },
  { id: 'reasoning', label: 'Mathematical reasoning' },
  { id: 'prediction', label: 'Prediction' },
  { id: 'transfer', label: 'Transfer' },
]

export interface Challenge {
  id: string
  concept: string
  skill: Skill
  /** 'predict' questions show a simulation after the reveal */
  kind: 'mcq' | 'predict' | 'numeric'
  prompt: Md
  options?: Md[]
  answer: number // option index, or numeric value
  tolerance?: number // numeric: absolute tolerance
  unit?: string
  explain: Md
  difficulty: 1 | 2 | 3
  sim?: { id: SimId; params?: Record<string, number | string | boolean> }
}

export interface LearningPath {
  id: string
  title: string
  blurb: string
  steps: string[] // concept ids
}

export interface LabExperiment {
  id: string
  title: string
  question: Md
  sim: SimId
  presets: { label: string; params: Record<string, number | string | boolean> }[]
  protocol: { title: string; md: Md }[]
  predictionPrompt: Md
  reflection: Md[]
  conclusion: Block[]
  assumptions: Md[]
  concepts: string[]
}

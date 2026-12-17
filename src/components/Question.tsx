import { useEffect, useState } from 'react'
import type { Challenge } from '../content/schema'
import type { Confidence } from '../lib/srs'
import { Md } from './Rich'
import { NoTerms } from '../state/glossary'
import { ICheck, IX } from './Icons'
import { FeedbackButton } from './Feedback'

const CONF: { v: Confidence; label: string }[] = [
  { v: 1, label: 'Guessing' },
  { v: 2, label: 'Fairly sure' },
  { v: 3, label: 'Certain' },
]

/**
 * Parse a typed number the way people type it on an iPad: "19.05", "19,05" (decimal
 * comma), "1,000" (thousands), "−3" (Unicode minus), "20 %". Returns NaN if unclear.
 */
export function parseNumber(text: string): number {
  let t = text.trim().replace(/[\u2212\u2013]/g, '-').replace(/[%\s]/g, '')
  if (!t) return NaN
  if (t.includes('.')) t = t.replace(/,/g, '')
  else if (/^-?\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.') // decimal comma
  else t = t.replace(/,/g, '')
  return /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(t) ? Number(t) : NaN
}

export function isCorrect(q: Challenge, choice: number | null, text: string): boolean {
  if (q.kind === 'numeric') {
    const x = parseNumber(text)
    return Number.isFinite(x) && Math.abs(x - q.answer) <= (q.tolerance ?? 1e-9)
  }
  return choice === q.answer
}

/** A fresh random order of option indices, so the correct answer's position can't be memorised. */
export function shuffledOrder(n: number, rand: () => number = Math.random): number[] {
  const o = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[o[i], o[j]] = [o[j], o[i]]
  }
  return o
}

export interface QuestionProps {
  q: Challenge
  onAnswer: (ok: boolean, conf: Confidence) => void
  /** extra content shown after the reveal, e.g. a simulation */
  after?: React.ReactNode
  dense?: boolean
  keyboard?: boolean
}

export function Question({ q, onAnswer, after, dense = false, keyboard = false }: QuestionProps) {
  const [choice, setChoice] = useState<number | null>(null)
  const [text, setText] = useState('')
  const [conf, setConf] = useState<Confidence | null>(null)
  const [done, setDone] = useState<boolean | null>(null)
  const [order, setOrder] = useState<number[]>(() => shuffledOrder(q.options?.length ?? 0))

  useEffect(() => {
    setChoice(null)
    setText('')
    setConf(null)
    setDone(null)
    setOrder(shuffledOrder(q.options?.length ?? 0))
  }, [q.id, q.options?.length])

  const ready = conf !== null && (q.kind === 'numeric' ? text.trim() !== '' : choice !== null)
  const submit = () => {
    if (!ready || done !== null) return
    const ok = isCorrect(q, choice, text)
    setDone(ok)
    onAnswer(ok, conf!)
  }

  useEffect(() => {
    if (!keyboard) return
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (done === null && q.options && /^[1-9]$/.test(e.key)) {
        const i = Number(e.key) - 1
        if (i < order.length) setChoice(order[i])
      }
      if (e.key === 'Enter' && done === null) submit()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  })

  return (
    <div className={dense ? 'space-y-3' : 'space-y-4'}>
      {q.kind === 'predict' && <div className="text-[13px] font-semibold text-accent">Predict before you look</div>}
      <div className={`prose-q ${dense ? 'text-[16px]' : 'text-[17px]'} leading-snug text-ink`}>
        <NoTerms>
          <Md md={q.prompt} />
        </NoTerms>
      </div>
      {q.kind === 'numeric' ? (
        <div className="flex items-center gap-2">
          <input
            inputMode="decimal"
            aria-label="Your answer"
            disabled={done !== null}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            className="min-h-11 w-40 rounded-xl border border-line bg-raised px-3 font-mono text-[16px] text-ink outline-none focus:border-accent"
            placeholder="Your answer"
          />
          {q.unit && <span className="text-muted">{q.unit}</span>}
        </div>
      ) : (
        <div className="grid gap-2" role="radiogroup" aria-label="Answer options">
          {order.map((i, pos) => {
            const o = q.options![i]
            const right = done !== null && i === q.answer
            const wrong = done === false && i === choice
            return (
              <button
                key={i}
                role="radio"
                aria-checked={choice === i}
                disabled={done !== null}
                onClick={() => setChoice(i)}
                className={`flex min-h-11 items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-[15px] transition-colors ${
                  right ? 'border-good bg-good/10' : wrong ? 'border-bad bg-bad/10' : choice === i ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-faint'
                }`}
              >
                <span className="mt-px flex h-5 w-5 flex-none items-center justify-center rounded-md bg-raised font-mono text-[12px] text-muted">{pos + 1}</span>
                <span className="text-ink">
                  <NoTerms>
                    <Md md={o} />
                  </NoTerms>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {done === null && (
        <div>
          <div className="mb-1.5 text-[13px] text-muted">How confident are you?</div>
          <div className="flex flex-wrap gap-2">
            {CONF.map((c) => (
              <button key={c.v} onClick={() => setConf(c.v)} aria-pressed={conf === c.v} className={`min-h-10 rounded-full border px-3.5 text-[14px] ${conf === c.v ? 'border-accent bg-accent/15 text-ink' : 'border-line text-muted hover:text-ink'}`}>
                {c.label}
              </button>
            ))}
            <button onClick={submit} disabled={!ready} className="ml-auto min-h-10 rounded-full bg-accent px-5 text-[14px] font-semibold text-accent-ink disabled:opacity-35">
              Check
            </button>
          </div>
        </div>
      )}
      {done !== null && (
        <div className="rise rounded-xl border border-line bg-surface p-3.5">
          <div className={`mb-1 flex flex-wrap items-center gap-x-1.5 font-semibold ${done ? 'text-good' : 'text-bad'}`}>
            {done ? <ICheck size={18} /> : <IX size={18} />}
            {done ? 'Correct' : q.kind === 'numeric' ? `Not quite. Answer: ${q.answer}${q.unit ? ' ' + q.unit : ''}` : 'Not quite'}
            {!done && conf === 3 && <span className="basis-full text-[13px] font-normal text-muted">Confidently wrong, so this concept comes back for review within minutes.</span>}
          </div>
          <div className="prose-q text-[15px] text-[#d6dbe1]">
            <Md md={q.explain} />
          </div>
          {after}
          <div className="mt-3 flex justify-end">
            <FeedbackButton size="sm" text="Comment on this question" target={{ type: 'question', questionId: q.id, conceptId: q.concept }} label={q.prompt.replace(/[$*`\\]/g, '').slice(0, 90)} context="this question" defaultCategory="error" />
          </div>
        </div>
      )}
    </div>
  )
}

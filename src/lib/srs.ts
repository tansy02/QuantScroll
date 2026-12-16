// A small, transparent spaced-repetition scheduler (a simplified SM-2).
// Quality q ∈ {0..5} is derived from correctness and stated confidence, so a
// confidently wrong answer is scheduled soonest.

export interface SrsCard {
  ease: number
  interval: number // days
  reps: number
  lapses: number
  due: number // epoch ms
  last: number
}

export type Confidence = 1 | 2 | 3 // low, medium, high

export const DAY = 86_400_000

export function quality(correct: boolean, confidence: Confidence): number {
  if (correct) return confidence === 3 ? 5 : confidence === 2 ? 4 : 3
  return confidence === 3 ? 0 : confidence === 2 ? 1 : 2
}

export function newCard(now: number): SrsCard {
  // First retrieval is due right away: the feed schedules a quick check a few cards later.
  return { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now, last: now }
}

export function review(card: SrsCard, q: number, now: number): SrsCard {
  const c = { ...card, last: now }
  if (q < 3) {
    c.reps = 0
    c.lapses += 1
    c.interval = 0 // relearn: due again in 10 minutes
    c.due = now + 10 * 60_000
  } else {
    c.reps += 1
    c.interval = c.reps === 1 ? 1 : c.reps === 2 ? 3 : Math.round(c.interval * c.ease)
    c.due = now + c.interval * DAY
  }
  c.ease = Math.max(1.3, c.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  return c
}

export function isDue(card: SrsCard | undefined, now: number): boolean {
  return !!card && card.due <= now
}

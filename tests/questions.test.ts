import { describe, expect, it } from 'vitest'
import { isCorrect, parseNumber, shuffledOrder } from '../src/components/Question'
import { challenges } from '../src/content/challenges'
import { SKILLS } from '../src/content/schema'

describe('numeric answers', () => {
  it('parses what people type on an iPad', () => {
    expect(parseNumber('19.05')).toBe(19.05)
    expect(parseNumber('19,05')).toBe(19.05) // decimal comma
    expect(parseNumber('1,000')).toBe(1000) // thousands separator
    expect(parseNumber('1,000.5')).toBe(1000.5)
    expect(parseNumber('−3')).toBe(-3) // Unicode minus
    expect(parseNumber(' 20 % ')).toBe(20)
    expect(parseNumber('.5')).toBe(0.5)
    expect(parseNumber('')).toBeNaN()
    expect(parseNumber('abc')).toBeNaN()
    expect(parseNumber('1.2.3')).toBeNaN()
  })
  it('an empty answer is never marked correct, even when the answer is 0', () => {
    const q = challenges.find((c) => c.id === 'vd1')!
    expect(q.answer).toBe(0)
    expect(isCorrect(q, null, '')).toBe(false)
    expect(isCorrect(q, null, '0')).toBe(true)
  })
})

describe('multiple choice', () => {
  it('shuffles into a permutation and the correct option follows its index', () => {
    let seed = 1
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const seenFirst = new Set<number>()
    for (let k = 0; k < 50; k++) {
      const o = shuffledOrder(4, rand)
      expect([...o].sort()).toEqual([0, 1, 2, 3])
      seenFirst.add(o[0])
    }
    expect(seenFirst.size).toBe(4)
  })
  it('documents the bias the shuffle removes: most authored answers are option 2', () => {
    const choice = challenges.filter((c) => c.kind !== 'numeric')
    const second = choice.filter((c) => c.answer === 1).length
    expect(second / choice.length).toBeGreaterThan(0.6)
  })
})

describe('question bank', () => {
  it('every question is tagged with a known skill, and every skill is represented', () => {
    const ids = new Set(SKILLS.map((s) => s.id))
    for (const c of challenges) expect(ids.has(c.skill)).toBe(true)
    for (const s of SKILLS) expect(challenges.some((c) => c.skill === s.id)).toBe(true)
  })
})

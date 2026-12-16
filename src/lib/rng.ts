// Seeded pseudo-random numbers. Every simulation takes an explicit seed so a
// learner can reproduce (and share) exactly the same sample path.

/** mulberry32: small, fast, 32-bit state PRNG. Good enough for teaching sims (not crypto). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Mix several integers into one 32-bit seed (so sub-streams don't overlap trivially). */
export function hashSeed(...parts: number[]): number {
  let h = 0x811c9dc5
  for (const p of parts) {
    let x = Math.floor(p) | 0
    for (let i = 0; i < 4; i++) {
      h ^= x & 0xff
      h = Math.imul(h, 0x01000193)
      x >>>= 8
    }
  }
  return h >>> 0
}

export class RNG {
  private next: () => number
  private spare: number | null = null

  constructor(seed: number) {
    this.next = mulberry32(seed)
  }

  /** Uniform on the open interval (0, 1). */
  uniform(): number {
    let u = this.next()
    while (u === 0) u = this.next()
    return u
  }

  /** Standard normal via the Marsaglia polar method. */
  normal(): number {
    if (this.spare !== null) {
      const s = this.spare
      this.spare = null
      return s
    }
    let u: number, v: number, s: number
    do {
      u = 2 * this.next() - 1
      v = 2 * this.next() - 1
      s = u * u + v * v
    } while (s >= 1 || s === 0)
    const m = Math.sqrt((-2 * Math.log(s)) / s)
    this.spare = v * m
    return u * m
  }

  normals(n: number, sd = 1, mean = 0): Float64Array {
    const out = new Float64Array(n)
    for (let i = 0; i < n; i++) out[i] = mean + sd * this.normal()
    return out
  }

  /** Gamma(shape k, scale 1) via Marsaglia–Tsang (with the k<1 boost). */
  gamma(k: number): number {
    if (k < 1) return this.gamma(k + 1) * Math.pow(this.uniform(), 1 / k)
    const d = k - 1 / 3
    const c = 1 / Math.sqrt(9 * d)
    for (;;) {
      let x: number, v: number
      do {
        x = this.normal()
        v = 1 + c * x
      } while (v <= 0)
      v = v * v * v
      const u = this.uniform()
      if (u < 1 - 0.0331 * x * x * x * x) return d * v
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
    }
  }

  chiSquare(df: number): number {
    return 2 * this.gamma(df / 2)
  }

  /** Student-t with `df` degrees of freedom (unit scale, variance df/(df-2)). */
  studentT(df: number): number {
    return this.normal() / Math.sqrt(this.chiSquare(df) / df)
  }

  cauchy(): number {
    return Math.tan(Math.PI * (this.uniform() - 0.5))
  }

  exponential(rate = 1): number {
    return -Math.log(this.uniform()) / rate
  }

  bernoulli(p: number): boolean {
    return this.next() < p
  }

  int(n: number): number {
    return Math.floor(this.next() * n)
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1)
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
}

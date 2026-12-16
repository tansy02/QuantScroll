/** Minimal in-memory Storage for tests, with an optional quota to simulate a full device. */
export class MemStore implements Storage {
  m = new Map<string, string>()
  quota = Infinity
  get length() {
    return this.m.size
  }
  clear() {
    this.m.clear()
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  setItem(k: string, v: string) {
    let size = v.length
    for (const [kk, vv] of this.m) if (kk !== k) size += vv.length
    if (size > this.quota) throw new DOMException('QuotaExceededError')
    this.m.set(k, String(v))
  }
  [name: string]: unknown
}

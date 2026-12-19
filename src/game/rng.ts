export type Rng = () => number

/** Small deterministic PRNG (mulberry32) so runs and tests are reproducible. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function randomSeed(): number {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1
    }
  } catch {
    // Fall through to Math.random when crypto is unavailable.
  }
  return Math.floor(Math.random() * 0xffffffff) || 1
}

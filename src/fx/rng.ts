// Deterministic cosmetic randomness for battle effects.
// Never use Math.random() in drawing code: replays and screenshots must repeat.

/** Integer hash of any number of integers (xmur3-style mixing). */
export function hash(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const part of parts) {
    h = Math.imul(h ^ (part | 0), 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
  }
  h ^= h >>> 15;
  return h >>> 0;
}

/** A value in [0, 1) for a seed and an index. */
export const noise = (seed: number, i: number) => hash(seed, i) / 4294967296;

/** A small seeded generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo: number, hi: number) => lo + (hi - lo) * next(),
    sign: () => (next() < 0.5 ? -1 : 1),
  };
}
export type Rng = ReturnType<typeof rng>;

/** Jagged 1-D noise for edges: changes topology when `step` changes. */
export function jag(seed: number, step: number, i: number) {
  return noise(hash(seed, step), i) * 2 - 1;
}

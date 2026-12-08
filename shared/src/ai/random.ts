/**
 * The one random-number generator of the simulation (ADR 0007). Deterministic, integer
 * maths only (a 32-bit "mulberry32" generator), so a seed gives the same numbers on every
 * engine. Every source of AI variety draws from it; nothing uses Math.random.
 */
import { imul } from "../math/index.js";

const UINT32 = 4294967296;
const GOLDEN = 0x9e3779b9;

/** Next value in [0, 1) and the new generator state. */
export function nextRandom(state: number): { readonly value: number; readonly state: number } {
  const s = (state + 0x6d2b79f5) | 0;
  let t = imul(s ^ (s >>> 15), 1 | s);
  t = (t + imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / UINT32, state: s };
}

/** Independent generator state for stream `index` of a race seed (e.g. one per car). */
export function deriveSeed(seed: number, index: number): number {
  let h = imul(seed ^ GOLDEN, 0x85ebca6b) ^ imul(index + 1, 0xc2b2ae35);
  h ^= h >>> 16;
  h = imul(h, 0x7feb352d);
  h ^= h >>> 15;
  return h >>> 0;
}

/** A small mutable wrapper for code that draws several numbers in a row. */
export class Random {
  constructor(public state: number) {}

  next(): number {
    const r = nextRandom(this.state);
    this.state = r.state;
    return r.value;
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Uniform in [lo, hi). */
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }

  /** Integer in [0, n). */
  int(n: number): number {
    return (this.next() * n) | 0;
  }
}

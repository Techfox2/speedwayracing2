/**
 * Replayable maths for the simulation (ADR 0003).
 *
 * Every Math.* function the physics, track and simulation code needs goes through this
 * module. The rest of shared/src must not use `Math` directly: Biome's
 * `style/noRestrictedGlobals` rule (see biome.json, override for shared/src) fails the
 * lint if it does.
 *
 * Why: + - * / and sqrt on JavaScript numbers are exactly rounded in every engine, but
 * sin, cos, atan2, exp, pow and similar may differ in the last bits between browsers and
 * Node. A server re-running a race must get the same answer as the client.
 *
 * M1 strategy: plain JavaScript Math plus determinism tests (ADR 0003 allows this for the
 * prototype). The final strategy (own implementations / tolerance check / fixed-point) is
 * still open: TODO(open-question #22). Switching strategy means changing only this file.
 */

export const PI = Math.PI;
export const TAU = 2 * Math.PI;

// --- Engine-dependent functions (candidates for replacement) -------------------------

export function sin(x: number): number {
  return Math.sin(x);
}

export function cos(x: number): number {
  return Math.cos(x);
}

export function tan(x: number): number {
  return Math.tan(x);
}

export function atan(x: number): number {
  return Math.atan(x);
}

export function atan2(y: number, x: number): number {
  return Math.atan2(y, x);
}

// --- Exactly rounded functions (safe in every engine, routed here for one rule) ------

export function sqrt(x: number): number {
  return Math.sqrt(x);
}

export function abs(x: number): number {
  return Math.abs(x);
}

export function min(a: number, b: number): number {
  return Math.min(a, b);
}

export function max(a: number, b: number): number {
  return Math.max(a, b);
}

export function floor(x: number): number {
  return Math.floor(x);
}

export function ceil(x: number): number {
  return Math.ceil(x);
}

export function sign(x: number): number {
  return Math.sign(x);
}

/** 32-bit integer multiply (exact), used by the state hash. */
export function imul(a: number, b: number): number {
  return Math.imul(a, b);
}

// --- Helpers built only from the functions above -------------------------------------

export function clamp(x: number, lo: number, hi: number): number {
  return min(max(x, lo), hi);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Moves `value` towards `target` by at most `maxDelta`, never overshooting. */
export function moveTowards(value: number, target: number, maxDelta: number): number {
  if (abs(target - value) <= maxDelta) return target;
  return value + sign(target - value) * maxDelta;
}

/** Wraps an angle in radians into [-PI, PI). */
export function wrapAngle(a: number): number {
  return a - TAU * floor((a + PI) / TAU);
}

/** Wraps a value into [0, period). */
export function wrapPositive(x: number, period: number): number {
  return x - period * floor(x / period);
}

/** Wraps a value into [−period/2, period/2) (e.g. a signed distance along a lap). */
export function wrapSigned(x: number, period: number): number {
  return wrapPositive(x + period / 2, period) - period / 2;
}

export function degToRad(deg: number): number {
  return (deg * PI) / 180;
}

/** Length of the vector (x, y). Uses sqrt instead of Math.hypot, which is not exactly rounded. */
export function length2d(x: number, y: number): number {
  return sqrt(x * x + y * y);
}

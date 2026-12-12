/**
 * Tyre wear (prompt 12, docs/game-design/cars.md, targets W1–W6). Pure and deterministic,
 * all maths through ../math.
 *
 * Each of the four tyres has a wear value from 0 (new) to 1 (worn out) in the car's state.
 * Wear comes from tyre work, the same forces that slow the car: cornering drag, slide scrub,
 * braking and drive (computed per axle in `stepCar`, physics.ts). Each axle's work is split
 * between its left and right tyre by a simple lateral load-transfer rule (`outsideShare`),
 * so on left-turning ovals the right-side tyres wear faster. Grip falls with wear on a gentle
 * line with a steeper drop past a cliff (`wearGripFactor`), applied per axle (the average of
 * its two tyres).
 *
 * Pit stops (prompt 15, ../race/pit.ts): `fitFreshTyres` replaces the four values and
 * `fitFreshRightTyres` the two right-side ones, which is all a stop does to the car; wear
 * builds up and costs grip the same way before and after.
 */
import { clamp, max, min } from "../math/index.js";
import type { CarParams, CarState, TyreWear } from "./types.js";

/** A new set: no wear on any tyre. */
export const FRESH_TYRES: TyreWear = { fl: 0, fr: 0, rl: 0, rr: 0 };

/** The outside tyre of an axle never carries more than this share of its work. */
export const MAX_OUTSIDE_SHARE = 0.9;

/** The same car on a fresh set of four tyres (a pit stop's tyre change). */
export function fitFreshTyres(state: CarState): CarState {
  return { ...state, tyreWear: FRESH_TYRES };
}

/**
 * The same car with fresh tyres on the right side only (prompt 15: an oval pit stop's quicker
 * two-tyre service; the right-side tyres wear fastest on a left-turning oval). The left-side
 * tyres keep their wear.
 */
export function fitFreshRightTyres(state: CarState): CarState {
  return { ...state, tyreWear: { ...state.tyreWear, fr: 0, rr: 0 } };
}

/**
 * Grip multiplier (0..1) of a tyre with wear `wear`: 1 − loss × wear along the gentle part,
 * then an extra `tyreWearCliffLoss` × ((wear − cliff) / (1 − cliff))² past the cliff.
 * Exactly 1 on a fresh tyre.
 */
export function wearGripFactor(params: CarParams, wear: number): number {
  const w = clamp(wear, 0, 1);
  const past = max(0, w - params.tyreWearCliff) / max(1e-9, 1 - params.tyreWearCliff);
  return 1 - params.tyreWearGripLoss * w - params.tyreWearCliffLoss * past * past;
}

/** Grip multipliers of the front and rear axles: each the average of its two tyres. */
export function axleWearGrip(
  params: CarParams,
  wear: TyreWear,
): { readonly front: number; readonly rear: number } {
  return {
    front: (wearGripFactor(params, wear.fl) + wearGripFactor(params, wear.fr)) / 2,
    rear: (wearGripFactor(params, wear.rl) + wearGripFactor(params, wear.rr)) / 2,
  };
}

/**
 * Grip multiplier of the whole car (the lower axle's): what the AI and the test drivers
 * plan their corner speeds with, so they drive within the limit on worn tyres.
 */
export function carWearGrip(params: CarParams, wear: TyreWear): number {
  const axles = axleWearGrip(params, wear);
  return min(axles.front, axles.rear);
}

/**
 * Share (0.5..`MAX_OUTSIDE_SHARE`) of an axle's work the RIGHT tyre takes, for a car whose
 * sideways acceleration is `lateralAccel` (m/s², positive = to the car's left, i.e. turning
 * left, which loads the right side). Turning right loads the left side the same way.
 */
export function rightShare(params: CarParams, lateralAccel: number): number {
  const lo = 1 - MAX_OUTSIDE_SHARE;
  return clamp(0.5 + params.tyreLateralTransfer * lateralAccel, lo, MAX_OUTSIDE_SHARE);
}

/**
 * New wear after an axle's tyre work: `front` and `rear` are the wear added to each axle's
 * average this step, `right` the right tyres' share of it (`rightShare`). Each value stops
 * at 1 (worn out).
 */
export function addWear(wear: TyreWear, front: number, rear: number, right: number): TyreWear {
  return {
    fl: min(1, wear.fl + 2 * (1 - right) * front),
    fr: min(1, wear.fr + 2 * right * front),
    rl: min(1, wear.rl + 2 * (1 - right) * rear),
    rr: min(1, wear.rr + 2 * right * rear),
  };
}

/** Mean wear of the four tyres (0..1), for the HUD and the benches. */
export function meanWear(wear: TyreWear): number {
  return (wear.fl + wear.fr + wear.rl + wear.rr) / 4;
}

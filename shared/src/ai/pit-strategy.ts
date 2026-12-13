/**
 * The AI's pit strategy (prompt 15, docs/game-design/ai-opponents.md "Pit strategy"). Pure.
 *
 * Once a lap, a little before the pit entry, each AI driver works out three things from its
 * tyres, how fast they wore over the last lap, the laps left and what a stop costs on this
 * track: the time its tyres will lose if it never stops, if it stops now, and if it stops on
 * a later lap (four tyres, or on an oval the right-side pair). It stops now if that is the
 * cheapest after adding its own seeded bias (`bias`, a few seconds either way) to the stop,
 * so a field on the same tyres spreads its stops over two or three laps. After a stop the
 * plan may hold one more (where the tyres wear out within a stint, as at High wear on
 * Brinecliff). A stop is never worth it when the tyres stay far from their cliff (Normal
 * wear in today's race lengths).
 *
 * Lap time lost to wear: the car's grip share g (`carWearGrip`) costs about
 * `WEAR_LAP_COST × (1 − g)²` of a lap, fitted to Medium AI lap times on the Proving Oval at
 * 3× (about 14% of a lap at 61% grip, 30% at 45%). The wear per lap is measured over the
 * last lap, not the whole stint: worn tyres slide more and wear faster. A rear-heavy car
 * (the mid- and rear-engined GT makes) counts rears worn below its fronts twice (prompt 17).
 */

import type { CarParams, PitService, TyreWear } from "../car/types.js";
import { axleWearGrip, carWearGrip } from "../car/tyres.js";
import { floor, max, min } from "../math/index.js";

/** Share of a lap a car loses at grip share g: `WEAR_LAP_COST × (1 − g)²`. */
export const WEAR_LAP_COST = 1.0;
/**
 * Cars with more of their weight than this on the rear (`cgToFront`) count worn rears as
 * loose in `lapCost`: the mid- and rear-engined GT makes (0.57, 0.61); not the stock (0.5),
 * open (0.54) or front-engined GT (0.49) cars.
 */
const REAR_HEAVY_CG = 0.55;
/** A stop must save at least this much (s) over not stopping. */
export const PIT_MIN_GAIN = 1;

export interface PitDecisionInput {
  readonly params: CarParams;
  readonly wear: TyreWear;
  /** Laps driven so far (fractional), from which the wear per lap is worked out. */
  readonly lapsDriven: number;
  /**
   * The wear `laps` laps ago (the last decision or stop): if given, the wear per lap comes
   * from those laps instead, since worn tyres slide more and wear faster.
   */
  readonly since?: { readonly wear: TyreWear; readonly laps: number } | undefined;
  /** Laps still to race after a stop now. */
  readonly lapsLeft: number;
  /** The car's lap time, s. */
  readonly lapSeconds: number;
  /** Time a stop costs, s, by service; `right` undefined where only four is allowed. */
  readonly pitLoss: { readonly four: number; readonly right: number | undefined };
  /** This driver's bias, s (positive: stops later). */
  readonly bias: number;
}

function lapCost(params: CarParams, wear: TyreWear, lapSeconds: number): number {
  // A rear-heavy car (prompt 17: the mid- and rear-engined GT makes) on rears worn below
  // its fronts is loose, which costs more than the grip alone: the gap counts twice.
  const axles = axleWearGrip(params, wear);
  const loose = params.cgToFront > REAR_HEAVY_CG ? max(0, axles.front - axles.rear) : 0;
  const g = carWearGrip(params, wear) - loose;
  return lapSeconds * WEAR_LAP_COST * (1 - g) * (1 - g);
}

function grown(wear: TyreWear, rate: TyreWear, laps: number): TyreWear {
  return {
    fl: min(1, wear.fl + rate.fl * laps),
    fr: min(1, wear.fr + rate.fr * laps),
    rl: min(1, wear.rl + rate.rl * laps),
    rr: min(1, wear.rr + rate.rr * laps),
  };
}

/** Wear lost over `laps` laps starting on `wear`, s. */
function stintCost(
  params: CarParams,
  wear: TyreWear,
  rate: TyreWear,
  laps: number,
  lapSeconds: number,
): number {
  let cost = 0;
  for (let k = 1; k <= laps; k++) cost += lapCost(params, grown(wear, rate, k), lapSeconds);
  return cost;
}

function serviced(wear: TyreWear, service: PitService): TyreWear {
  return service === "right" ? { ...wear, fr: 0, rr: 0 } : { fl: 0, fr: 0, rl: 0, rr: 0 };
}

/** What the rest of the race costs in wear and stops, s, by plan (see `pitPlanCosts`). */
export interface PitPlanCosts {
  /** Never stopping. */
  readonly noStop: number;
  /** The cheapest stop now, and its service. */
  readonly now: { readonly service: PitService; readonly cost: number } | undefined;
  /** The cheapest first stop on a later lap. */
  readonly later: number;
}

/** The costs `aiPitDecision` compares (exported for the pit bench and tests). */
export function pitPlanCosts(input: PitDecisionInput): PitPlanCosts | undefined {
  const { params, wear, lapsDriven, since, lapsLeft, lapSeconds, pitLoss } = input;
  const left = max(0, floor(lapsLeft));
  if (left < 1 || lapsDriven < 0.5) return undefined;
  // Wear per lap: over the laps since the mark if given (worn tyres slide more and wear
  // faster), but never below the average so far (a tyre that wore out since the mark shows
  // no recent wear, yet a fresh one would).
  const per = (now: number, then: number | undefined) => {
    const average = now / lapsDriven;
    return since === undefined || then === undefined
      ? average
      : max(average, max(0, now - then) / since.laps);
  };
  const rate: TyreWear = {
    fl: per(wear.fl, since?.wear.fl),
    fr: per(wear.fr, since?.wear.fr),
    rl: per(wear.rl, since?.wear.rl),
    rr: per(wear.rr, since?.wear.rr),
  };
  const services: PitService[] = pitLoss.right === undefined ? ["four"] : ["four", "right"];
  const loss = (s: PitService) => (s === "right" ? (pitLoss.right ?? pitLoss.four) : pitLoss.four);
  // The rest of the race after a stop, `laps` laps on `fresh`: the cheaper of no further
  // stop and one more four-tyre stop (where tyres wear out within a stint, a second stop
  // beats any single one; without it, stopping later would look cheaper than now).
  const after = (fresh: TyreWear, laps: number) => {
    let best = stintCost(params, fresh, rate, laps, lapSeconds);
    for (let w = 1; w < laps; w++) {
      const at = grown(fresh, rate, w);
      const again =
        stintCost(params, fresh, rate, w, lapSeconds) +
        pitLoss.four +
        stintCost(params, serviced(at, "four"), rate, laps - w, lapSeconds);
      best = min(best, again);
    }
    return best;
  };
  // Stop after `wait` more laps with service s: the laps until then on these tyres, then the
  // stop, then the rest on the serviced set.
  const plan = (wait: number, s: PitService) => {
    const before = stintCost(params, wear, rate, wait, lapSeconds);
    const at = grown(wear, rate, wait);
    return before + loss(s) + after(serviced(at, s), left - wait);
  };
  let now: { service: PitService; cost: number } | undefined;
  let later = Number.POSITIVE_INFINITY;
  for (const s of services) {
    const cost = plan(0, s);
    if (now === undefined || cost < now.cost) now = { service: s, cost };
    for (let wait = 1; wait < left; wait++) later = min(later, plan(wait, s));
  }
  return { noStop: stintCost(params, wear, rate, left, lapSeconds), now, later };
}

/**
 * The service to stop for now, or undefined to stay out this lap (see the module comment).
 */
export function aiPitDecision(input: PitDecisionInput): PitService | undefined {
  const costs = pitPlanCosts(input);
  if (costs?.now === undefined) return undefined;
  if (costs.now.cost + input.bias > costs.noStop - PIT_MIN_GAIN) return undefined;
  if (costs.now.cost + input.bias > costs.later) return undefined;
  return costs.now.service;
}

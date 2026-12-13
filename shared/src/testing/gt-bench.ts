/**
 * The SRL GT benchmark (prompt 17, docs/game-design/cars.md "The GT class", targets G1–G4):
 * the measured categories each make is compared on (G3), the character measures that follow
 * from the engine position (G4), and the predicted laps on every GT track (G1, G2).
 * `pnpm bench:handling gt` prints it; ./gt.test.ts checks the targets. NOT part of the public
 * API of @game/shared: like the test driver it exists to measure the physics.
 */
import { lineLateral } from "../ai/racing-line.js";
import { GT_MAKE_IDS, GT_MAKE_PARAMS, type GtMakeId } from "../car/gt.js";
import {
  availableGrip,
  axleSlipAngles,
  gripTurnSpeed,
  steeringLimitSpeed,
  stepCar,
  tractionThrottle,
} from "../car/physics.js";
import { createCarState } from "../car/state.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { abs, max, min, PI } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { buildTrackSpec } from "../track/builder.js";
import type { TrackSpec } from "../track/spec.js";
import { buildTrack, curvatureAt, projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import { driverInput, racingLineSetup } from "./driver.js";
import { brakingDistance, velocity } from "./driving-bench.js";
import { slidingCar } from "./spin-bench.js";

const KMH = 1 / 3.6;
const DEG = 180 / PI;

/** Radius of the "fast corner" category, m (flat): a fast sweeper. */
export const GT_FAST_CORNER_RADIUS = 150;
/** Radius of the "medium corner" category, m (flat). */
export const GT_MEDIUM_CORNER_RADIUS = 70;

/**
 * The hairpin test course: two 600 m straights joined by two 25 m right-hand hairpins (a
 * "paperclip"), paved run-off. The hairpin-exit category drives it on its racing line.
 */
export const GT_HAIRPIN_TEST_SPEC: TrackSpec = {
  id: "gt-hairpin-test",
  name: "GT hairpin test",
  type: "road-course",
  series: "practice",
  width: 12,
  apronWidth: 1,
  wallHeight: 1,
  road: { kerbWidth: 1.5, runoff: { surface: "paved", width: 25 } },
  pieces: [
    { kind: "straight", length: 600, close: "along" },
    {
      kind: "turn",
      direction: "right",
      radius: 25,
      angleDeg: 180,
      bankingDeg: 0,
      spiralIn: 12,
      spiralOut: 12,
      label: "Hairpin 1",
    },
    { kind: "straight", length: 600 },
    {
      kind: "turn",
      direction: "right",
      radius: 25,
      closesHeading: true,
      bankingDeg: 0,
      spiralIn: 12,
      spiralOut: 12,
      label: "Hairpin 2",
    },
  ],
  checkpoints: { at: [0, 400, 900] },
  venue: {
    environment: "plains",
    scenery: { conifer: 0, broadleaf: 0, palm: 0, cactus: 0, rock: 0, bush: 0 },
    grandstands: { front: 0, turns: 0, back: 0, tall: false },
    sponsors: [],
  },
};

/**
 * A flat, very wide test area (a 400 m-wide oval with 1 km straights) for the steady-turn,
 * lift-off, braking-in-a-turn and direction-change measures: a car turning on it stays on
 * tarmac far from any edge.
 */
export const GT_SKIDPAD: Track = buildTrack({
  id: "gt-skidpad",
  name: "GT skidpad",
  width: 400,
  start: { x: 0, y: 0, heading: 0 },
  bankingTransition: 0,
  apronWidth: 1,
  wallHeight: 1,
  segments: [
    { kind: "straight", length: 1000, banking: 0 },
    { kind: "arc", radius: 600, angle: PI, banking: 0 },
    { kind: "straight", length: 1000, banking: 0 },
    { kind: "arc", radius: 600, angle: PI, banking: 0 },
  ],
  checkpoints: [0, 2000],
});
/** Where the measures start: 100 m into the first straight, 100 m right of the middle. */
const PAD_S = 100;
const PAD_LATERAL = 100;

/** A car on the skidpad at `speed` (m/s), pointing along the straight. */
export function onPad(params: CarParams, speed: number): CarState {
  const car = { ...createCarState(GT_SKIDPAD, PAD_S, PAD_LATERAL), speed };
  return stepCar(car, { steer: 0, throttle: 1, brake: 0 }, params, GT_SKIDPAD);
}

let hairpinTrack: Track | undefined;
/** The hairpin test course, built once. */
export function gtHairpinTrack(): Track {
  hairpinTrack ??= buildTrackSpec(GT_HAIRPIN_TEST_SPEC).track;
  return hairpinTrack;
}

/** Seconds from standstill to `toKmh` at full throttle on a flat straight. */
export function accelerationTime(params: CarParams, toKmh = 200): number {
  let car = createCarState(GT_SKIDPAD, PAD_S, 0);
  for (let i = 1; i < 60 * STEPS_PER_SECOND; i++) {
    car = stepCar(car, { steer: 0, throttle: 1, brake: 0 }, params, GT_SKIDPAD);
    if (car.speed >= toKmh * KMH) return i / STEPS_PER_SECOND;
  }
  return Number.POSITIVE_INFINITY;
}

/** Braking distance from 200 to 80 km/h at full brake on a flat straight, m. */
export function brakingDistance200to80(params: CarParams): number {
  return brakingDistance(params, 200 * KMH, 80 * KMH);
}

/**
 * The fastest steady speed (km/h) round a flat corner of `radius` m: the physics' own grip
 * (tyres plus downforce, `gripTurnSpeed`) and steering limit, at most the top speed.
 */
export function cornerSpeedKmh(params: CarParams, radius: number): number {
  const grip = availableGrip(params, 0, 0, 0);
  const v = min(gripTurnSpeed(params, grip, radius), steeringLimitSpeed(params, radius));
  return min(v, params.topSpeed) / KMH;
}

/** Apex speed the hairpin-exit measure starts from, km/h (below every make's limit there). */
export const GT_HAIRPIN_APEX_KMH = 70;

/**
 * Hairpin exit: on the hairpin test course, every make starts at the apex of hairpin 1 on the
 * racing line at `GT_HAIRPIN_APEX_KMH` and drives out on the bench driver's racing line (96%
 * of the grip, the throttle kept within what the rear tyres put down while turning, as the AI
 * does). Seconds from the apex to 200 m down the following straight: traction and
 * acceleration out of a slow corner.
 */
export function hairpinExitTime(params: CarParams, after = 200): number {
  const track = gtHairpinTrack();
  const setup = racingLineSetup({ kind: "grip", use: 0.96, decel: params.braking * 0.8 });
  // Hairpin 1 (the first turn, spirals included): its apex is its middle, and the measure
  // ends 200 m down the straight after it.
  let start = -1;
  let end = -1;
  for (let s = 0; s < track.length && end < 0; s += 0.5) {
    const turning = curvatureAt(track, s) !== 0;
    if (turning && start < 0) start = s;
    if (!turning && start >= 0) end = s;
  }
  const apex = (start + end) / 2;
  const exitEnd = end + after;
  let car = slidingCar(track, apex, lineLateral(track, apex, 0), GT_HAIRPIN_APEX_KMH * KMH, 0);
  for (let i = 1; i < 30 * STEPS_PER_SECOND; i++) {
    car = stepCar(car, driverInput(car, track, setup, params), params, track);
    if (projectToTrack(track, car.x, car.y).s >= exitEnd) return i / STEPS_PER_SECOND;
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Traction out of a slow corner: the most throttle the rear tyres put down at 15 m/s while
 * the car still uses 80% of its grip turning (`tractionThrottle`, the AI's own limit).
 */
export function slowCornerTraction(params: CarParams): number {
  return tractionThrottle(params, 15, availableGrip(params, 0, 0, 0, 15), 0.8, 1);
}

/**
 * Steady state on a flat circle: steering that holds `share` of the grip at `speed`, found by
 * driving a constant steer for a few seconds (the car settles into its own turn). Returns the
 * settled car and its steer.
 */
function settleTurn(
  params: CarParams,
  speed: number,
  steer: number,
  seconds = 3,
): { car: CarState; steer: number } {
  let car = onPad(params, speed);
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
    car = stepCar(car, holdSpeed(car, speed, steer), params, GT_SKIDPAD);
  }
  return { car, steer };
}

/** Throttle that holds about `speed`, steering `steer`. */
function holdSpeed(car: CarState, speed: number, steer: number): CarInput {
  const throttle = min(1, max(0, 0.6 + (speed - car.speed) * 0.5));
  return { steer, throttle, brake: 0 };
}

/**
 * Steering (−1..0, a left turn) at which a car at `speed` turns at `share` of its flat-ground
 * grip in a steady turn on the skidpad (bisection).
 */
function steerForShare(params: CarParams, speed: number, share: number): number {
  const want = share * availableGrip(params, 0, 0, 0, speed);
  let lo = -1;
  let hi = 0;
  for (let k = 0; k < 18; k++) {
    const mid = (lo + hi) / 2;
    const { car } = settleTurn(params, speed, mid, 1.2);
    const lateral = abs(car.yawRate * car.speed);
    if (lateral > want) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Settles a steady turn at `speed` using `share` of the grip, then replaces the pedals with
 * `pedals` (the steering held) for `seconds`. Returns how far the rear axle's slip angle grows
 * (degrees, without the geometric slip a long car has in any turn) and how far the yaw rate
 * grows (degrees per second) at most.
 */
function pedalChange(
  params: CarParams,
  speed: number,
  share: number,
  pedals: { readonly throttle: number; readonly brake: number },
  seconds: number,
): { readonly rearSlip: number; readonly yawRate: number } {
  const steer = steerForShare(params, speed, share);
  let { car } = settleTurn(params, speed, steer, 1.2);
  const slip0 = abs(axleSlipAngles(car, params, steer).rear);
  const yaw0 = abs(car.yawRate);
  let slip = 0;
  let yaw = 0;
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
    car = stepCar(car, { steer, ...pedals }, params, GT_SKIDPAD);
    if (velocity(car) <= 5) continue;
    slip = max(slip, abs(axleSlipAngles(car, params, steer).rear) - slip0);
    yaw = max(yaw, abs(car.yawRate) - yaw0);
  }
  return { rearSlip: slip * DEG, yawRate: yaw * DEG };
}

/**
 * Lift-off rotation (G4): at 90% of the grip in a steady turn at 40 m/s (a medium-fast
 * corner) the throttle snaps shut with the steering held. How much faster the car turns
 * within 1 s, degrees per second: how readily the rear rotates.
 */
export function liftOffRotation(params: CarParams): number {
  return pedalChange(params, 40, 0.9, { throttle: 0, brake: 0 }, 1).yawRate;
}

/**
 * Braking stability (G4): in a steady turn at 40 m/s using 70% of the grip (turning into a
 * fast corner), the driver brakes at 40% with the steering held. How far the rear axle's slip
 * grows within 1.5 s, degrees: the smaller, the more stable under braking.
 */
export function brakingInTurnSlip(params: CarParams): number {
  return pedalChange(params, 40, 0.7, { throttle: 0, brake: 0.4 }, 1.5).rearSlip;
}

/**
 * Direction change (G4, a chicane): at 25 m/s (90 km/h), full left lock for 0.4 s, then full
 * right lock. Returns the seconds from the switch until the car turns right at half the yaw
 * rate it turned left at: the quicker, the more agile.
 */
export function directionChangeTime(params: CarParams, speed = 25): number {
  let car = onPad(params, speed);
  let peakLeft = 0;
  for (let i = 0; i < 0.4 * STEPS_PER_SECOND; i++) {
    car = stepCar(car, holdSpeed(car, speed, -1), params, GT_SKIDPAD);
    peakLeft = max(peakLeft, car.yawRate);
  }
  for (let i = 1; i < 2 * STEPS_PER_SECOND; i++) {
    const before = car.yawRate;
    car = stepCar(car, holdSpeed(car, speed, 1), params, GT_SKIDPAD);
    const target = -0.5 * peakLeft;
    if (car.yawRate <= target) {
      // Between steps: where the yaw rate crossed the target.
      const f = (before - target) / max(before - car.yawRate, 1e-9);
      return (i - 1 + f) / STEPS_PER_SECOND;
    }
  }
  return Number.POSITIVE_INFINITY;
}

/** One make's measured categories (G3) and character measures (G4). */
export interface GtMakeBench {
  readonly make: GtMakeId;
  /** Top speed, km/h. */
  readonly topSpeedKmh: number;
  /** 0–200 km/h, s. */
  readonly accel0to200: number;
  /** 200–80 km/h, m. */
  readonly braking200to80: number;
  /** Fastest steady speed round a 200 m flat corner, km/h. */
  readonly fastCornerKmh: number;
  /** Fastest steady speed round a 70 m flat corner, km/h. */
  readonly mediumCornerKmh: number;
  /** Apex of a 25 m hairpin to 200 m down the straight after it, s. */
  readonly hairpinExit: number;
  /** Throttle the rear takes at 15 m/s using 80% of the grip (0..1). */
  readonly traction: number;
  /** Yaw rate gained within 1 s of a lift at 90% grip, 40 m/s, degrees per second. */
  readonly liftOffYaw: number;
  /** Rear slip gained braking at 40% in a turn at 70% grip, 40 m/s, degrees. */
  readonly brakingSlip: number;
  /** Left-to-right lock switch at 25 m/s: seconds to half the yaw rate the other way. */
  readonly directionChange: number;
}

export function gtMakeBench(make: GtMakeId, params: CarParams = GT_MAKE_PARAMS[make]): GtMakeBench {
  return {
    make,
    topSpeedKmh: params.topSpeed / KMH,
    accel0to200: accelerationTime(params),
    braking200to80: brakingDistance200to80(params),
    fastCornerKmh: cornerSpeedKmh(params, GT_FAST_CORNER_RADIUS),
    mediumCornerKmh: cornerSpeedKmh(params, GT_MEDIUM_CORNER_RADIUS),
    hairpinExit: hairpinExitTime(params),
    traction: slowCornerTraction(params),
    liftOffYaw: liftOffRotation(params),
    brakingSlip: brakingInTurnSlip(params),
    directionChange: directionChangeTime(params),
  };
}

/** Every make's bench. */
export function gtBench(): GtMakeBench[] {
  return GT_MAKE_IDS.map((m) => gtMakeBench(m));
}

/** A category: its name, how to read it from a bench row, and whether higher is better. */
export interface GtCategory {
  readonly id: string;
  readonly label: string;
  readonly value: (b: GtMakeBench) => number;
  readonly higherIsBetter: boolean;
}

/** G3's measured categories. */
export const GT_CATEGORIES: readonly GtCategory[] = [
  { id: "top", label: "Top speed (km/h)", value: (b) => b.topSpeedKmh, higherIsBetter: true },
  { id: "accel", label: "0–200 km/h (s)", value: (b) => b.accel0to200, higherIsBetter: false },
  {
    id: "brake",
    label: "200–80 km/h (m)",
    value: (b) => b.braking200to80,
    higherIsBetter: false,
  },
  {
    id: "fast",
    label: `Fast corner, R ${GT_FAST_CORNER_RADIUS} m (km/h)`,
    value: (b) => b.fastCornerKmh,
    higherIsBetter: true,
  },
  {
    id: "medium",
    label: `Medium corner, R ${GT_MEDIUM_CORNER_RADIUS} m (km/h)`,
    value: (b) => b.mediumCornerKmh,
    higherIsBetter: true,
  },
  { id: "hairpin", label: "Hairpin exit (s)", value: (b) => b.hairpinExit, higherIsBetter: false },
];

/** The make that is best in a category. */
export function bestIn(rows: readonly GtMakeBench[], category: GtCategory): GtMakeId | undefined {
  let best: GtMakeBench | undefined;
  for (const r of rows) {
    if (!best) best = r;
    else {
      const a = category.value(r);
      const b = category.value(best);
      if (category.higherIsBetter ? a > b : a < b) best = r;
    }
  }
  return best?.make;
}

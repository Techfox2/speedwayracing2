/**
 * Automatic test driver for handling benchmarks and tests. NOT part of the public API of
 * @game/shared (not exported from src/index.ts) and not game AI: it exists to measure the
 * physics. Pure and deterministic, like the physics itself.
 *
 * Steering: geometric pure pursuit towards a point `lookahead` metres ahead on the target
 * lane: it asks for the turn rate of the circle through the car and that point
 * (2·v·sin(bearing) / distance), as a share of full lock. On a steady turn this holds the
 * lane exactly, so how far a car runs wide measures the physics, not the driver (B1).
 * Throttle: flat out, or lift to a fixed throttle while in (or approaching) a turn.
 */
import { fullLockYawRate, stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { abs, atan2, clamp, cos, length2d, max, min, sin, wrapAngle } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { curvatureAt, poseAt, projectToTrack, startLineCrossing } from "../track/track.js";
import type { Track } from "../track/types.js";

export type Lane = "inside" | "centre" | "outside";

/** Lateral offset of each lane's centre, in metres (positive = outside on an oval). */
export const LANE_OFFSET: Readonly<Record<Lane, number>> = {
  inside: -6,
  centre: 0,
  outside: 6,
};

export type ThrottlePlan =
  | { readonly kind: "flat" }
  | {
      readonly kind: "lift";
      readonly turnThrottle: number;
      /** Seconds of travel before a turn at which the lift starts (default 1). */
      readonly anticipationSeconds?: number;
      /**
       * Optional speed the driver does not exceed in (or approaching) a turn, m/s: it eases
       * off further when faster. Used where drafting changes the speed into the turns.
       */
      readonly turnSpeedCap?: number;
    };

export interface DriverSetup {
  /** Target lateral offset on the straights. */
  readonly straightLateral: number;
  /** Target lateral offset in the turns. */
  readonly turnLateral: number;
  readonly plan: ThrottlePlan;
}

/** Driver tuning (not car tuning). */
const MIN_LOOKAHEAD = 12;
const LOOKAHEAD_SECONDS = 0.45;
/** Full lock is never taken as less than this, rad/s (it fades out near standstill). */
const MIN_FULL_LOCK = 0.05;
/** Default: start lifting this many seconds of travel before a turn. */
const LIFT_ANTICIPATION_SECONDS = 1;
/** Throttle per m/s above a turn speed cap. */
const TURN_CAP_GAIN = 1;

export function laneSetup(lane: Lane, plan: ThrottlePlan): DriverSetup {
  return { straightLateral: LANE_OFFSET[lane], turnLateral: LANE_OFFSET[lane], plan };
}

/** Input the test driver would give in `state` (driving a car with `params`). */
export function driverInput(
  state: CarState,
  track: Track,
  setup: DriverSetup,
  params: CarParams = STOCK_CAR,
): CarInput {
  const speed = abs(state.speed);
  const here = projectToTrack(track, state.x, state.y);
  const lookahead = max(MIN_LOOKAHEAD, speed * LOOKAHEAD_SECONDS);
  const aheadS = here.s + lookahead;
  const turning = curvatureAt(track, aheadS) !== 0;
  const lateral = turning ? setup.turnLateral : setup.straightLateral;
  const ahead = poseAt(track, aheadS);
  const tx = ahead.x + sin(ahead.heading) * lateral;
  const ty = ahead.y - cos(ahead.heading) * lateral;
  const bearing = wrapAngle(atan2(ty - state.y, tx - state.x) - state.heading);
  const distance = max(1, length2d(tx - state.x, ty - state.y));
  // Turn rate of the circle through the target point; positive (left) = negative steer.
  const wantYaw = (2 * speed * sin(bearing)) / distance;
  const fullLock = max(MIN_FULL_LOCK, fullLockYawRate(params, speed));
  const steer = clamp(-wantYaw / fullLock, -1, 1);

  let throttle = 1;
  if (setup.plan.kind === "lift") {
    const anticipation = speed * (setup.plan.anticipationSeconds ?? LIFT_ANTICIPATION_SECONDS);
    const inTurn =
      curvatureAt(track, here.s) !== 0 || curvatureAt(track, here.s + anticipation) !== 0;
    if (inTurn) throttle = setup.plan.turnThrottle;
    const cap = setup.plan.turnSpeedCap;
    if (inTurn && cap !== undefined) {
      throttle = min(throttle, clamp(1 + (cap - speed) * TURN_CAP_GAIN, 0, 1));
    }
  }
  return { steer, throttle, brake: 0 };
}

export interface LapStats {
  /** Mean time of the timed laps in seconds, or undefined if they did not complete. */
  readonly lapTime: number | undefined;
  readonly timedLaps: number;
  /** Steps touching the outer wall, per timed lap. */
  readonly wallStepsPerLap: number;
  /** Steps with the car's centre on the grass, per timed lap. */
  readonly grassStepsPerLap: number;
  /** Lowest speed during the timed laps, m/s. */
  readonly minSpeed: number;
  /** Furthest the car ran outside its target lane during the timed laps, m. */
  readonly maxWide: number;
  /** Largest angle between the nose and the direction of travel during the timed laps, rad. */
  readonly maxSlip: number;
}

/** Simulated-time limit, so a driver that gets stuck cannot loop forever. */
const MAX_SECONDS = 300;

/**
 * Drives one standing-start warm-up lap (untimed), then `timedLaps` flying laps.
 * `dragFactor` below 1 drives the whole way in a steady draft (see stepCar), for runs
 * above the normal top speed.
 */
export function driveLaps(
  track: Track,
  params: CarParams,
  setup: DriverSetup,
  timedLaps = 2,
  dragFactor = 1,
): LapStats {
  const wallLimit = track.halfWidth - params.halfWidth;
  let state = createCarState(track, 0, clamp(setup.straightLateral, -wallLimit, wallLimit));
  let prevS = projectToTrack(track, state.x, state.y).s;
  let crossings = 0;
  let timedStart = 0;
  let wallSteps = 0;
  let grassSteps = 0;
  let minSpeed = Number.POSITIVE_INFINITY;
  let maxWide = 0;
  let maxSlip = 0;
  const maxSteps = MAX_SECONDS * STEPS_PER_SECOND;
  for (let step = 1; step <= maxSteps; step++) {
    state = stepCar(state, driverInput(state, track, setup, params), params, track, dragFactor);
    const p = projectToTrack(track, state.x, state.y);
    if (startLineCrossing(track, prevS, p.s) === 1) {
      crossings++;
      if (crossings === 1) timedStart = step;
      if (crossings === timedLaps + 1) {
        return {
          lapTime: (step - timedStart) / STEPS_PER_SECOND / timedLaps,
          timedLaps,
          wallStepsPerLap: wallSteps / timedLaps,
          grassStepsPerLap: grassSteps / timedLaps,
          minSpeed,
          maxWide,
          maxSlip,
        };
      }
    }
    prevS = p.s;
    if (crossings >= 1) {
      if (state.wallContact) wallSteps++;
      if (abs(p.lateral) > track.halfWidth) grassSteps++;
      minSpeed = min(minSpeed, state.speed);
      const target = curvatureAt(track, p.s) !== 0 ? setup.turnLateral : setup.straightLateral;
      maxWide = max(maxWide, p.lateral - target);
      maxSlip = max(maxSlip, abs(atan2(state.lateralSpeed, abs(state.speed))));
    }
  }
  return {
    lapTime: undefined,
    timedLaps: 0,
    wallStepsPerLap: wallSteps,
    grassStepsPerLap: grassSteps,
    minSpeed,
    maxWide,
    maxSlip,
  };
}

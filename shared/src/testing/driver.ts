/**
 * Automatic test driver for handling benchmarks and tests. NOT part of the public API of
 * @game/shared (not exported from src/index.ts) and not game AI: it exists to measure the
 * physics. Pure and deterministic, like the physics itself.
 *
 * Steering: geometric pure pursuit towards a point `lookahead` metres ahead on the target
 * lane: it asks for the turn rate of the circle through the car and that point
 * (2·v·sin(bearing) / distance), as a share of full lock. On a steady turn this holds the
 * lane exactly, so how far a car runs wide measures the physics, not the driver (B1).
 * Throttle: flat out, or lift to a fixed throttle while in (or approaching) a turn. Like a
 * real driver it never brakes or lifts harder than the car takes while turning
 * (`maxTurnDecel`, with a margin): it brakes in a straight line and trails off.
 */

import { lineCornerSpeed, lineLateral } from "../ai/racing-line.js";
import {
  availableGrip,
  fullLockYawRate,
  gripTurnSpeed,
  limitDecel,
  maxTurnDecel,
  steeringLimitSpeed,
  stepCar,
  tractionThrottle,
} from "../car/physics.js";
import { plannedSpeed } from "../car/speed-plan.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { carWearGrip } from "../car/tyres.js";
import {
  abs,
  atan2,
  clamp,
  cos,
  length2d,
  max,
  min,
  PI,
  sign,
  sin,
  wrapAngle,
} from "../math/index.js";
import { beyondTrackLimits } from "../race/track-limits.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { halfWidthAt } from "../track/road.js";
import {
  bankingAt,
  curvatureAt,
  poseAt,
  projectToTrack,
  startLineCrossing,
} from "../track/track.js";
import type { Track } from "../track/types.js";

export type Lane = "inside" | "centre" | "outside";

/** Lateral offset of each lane's centre, in metres (positive = outside on an oval). */
export const LANE_OFFSET: Readonly<Record<Lane, number>> = {
  inside: -6,
  centre: 0,
  outside: 6,
};

/**
 * Lateral offset of a lane on any track: two thirds of the half-width either side of the
 * centreline (±6 m on the 18 m Proving Oval, the same as LANE_OFFSET; the AI's lanes use
 * the same share).
 */
export function laneLateral(track: Track, lane: Lane): number {
  const side = lane === "inside" ? -1 : lane === "outside" ? 1 : 0;
  return (side * track.halfWidth * 2) / 3;
}

export type ThrottlePlan =
  | { readonly kind: "flat" }
  | {
      /**
       * The fastest way round a track whose turns need a lift or a brake: keep to the speed
       * at which `use` × the grip the physics gives (banking included) holds the line's
       * curvature, looking ahead and braking at `decel` to get there.
       */
      readonly kind: "grip";
      readonly use: number;
      readonly decel: number;
      /**
       * Brakes this many metres late (prompt 16, R1): plans for each corner as if it were
       * that much further on. Default 0.
       */
      readonly lateBy?: number;
    }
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
  /**
   * Road courses (prompt 14): the offsets above are from the track's racing line
   * (../ai/racing-line.ts) instead of the centreline, and the grip plan reads the line's
   * curvature.
   */
  readonly racingLine?: boolean;
}

/** Follows a road course's racing line (offset `rel` m from it) with throttle plan `plan`. */
export function racingLineSetup(plan: ThrottlePlan, rel = 0): DriverSetup {
  return { straightLateral: rel, turnLateral: rel, plan, racingLine: true };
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
/** Share of `maxTurnDecel` the driver uses when braking or lifting in a turn. */
const TURN_DECEL_MARGIN = 0.8;
/** Share of the rear grip the drive force may use on a road course (as the AI). */
const TRACTION_MARGIN = 0.8;
/** The traction limit fades in as the slip grows to this angle (as the AI), rad. */
const TRACTION_SLIP = (8 * PI) / 180;
const TRACTION_SLIP_SPEED = 10;

/**
 * Holds `lane` all the way round. Without a track the lane is LANE_OFFSET (the Proving
 * Oval's ±6 m); with one it is `laneLateral` (the same share of any track's width).
 */
export function laneSetup(lane: Lane, plan: ThrottlePlan, track?: Track): DriverSetup {
  const lateral = track === undefined ? LANE_OFFSET[lane] : laneLateral(track, lane);
  return { straightLateral: lateral, turnLateral: lateral, plan };
}

/** How far ahead (m) and how finely the "grip" plan looks for turns. */
const GRIP_PLAN_DISTANCE = 300;
const GRIP_PLAN_STEP = 5;
/** Throttle per m/s under the target speed, brake per m/s over it (grip plan). */
const GRIP_THROTTLE_GAIN = 1;
const GRIP_BRAKE_GAIN = 0.5;
const GRIP_BRAKE_MARGIN = 0.5;
/**
 * Road courses: brake per m/s over the target, and no margin. Their braking zones are short
 * and steep; a softer brake lags the plan by a few m/s and arrives at the corner too fast.
 */
const ROAD_BRAKE_GAIN = 4;

/**
 * Speed (m/s) at which the car holds lateral line `lat` at distance s, times `use`: the
 * lower of what the grip allows (banking included, × `wear`, the worn tyres' share of their
 * grip, prompt 12) and what full steering lock allows.
 */
function lineSpeed(
  track: Track,
  params: CarParams,
  s: number,
  lat: number,
  use: number,
  wear: number,
  onLine = false,
) {
  if (onLine) return lineCornerSpeed(track, params, s, lat, use, wear);
  const k = curvatureAt(track, s);
  if (k === 0) return Number.POSITIVE_INFINITY;
  const radius = max(1, 1 / abs(k) + sign(k) * lat);
  const grip = availableGrip(params, bankingAt(track, s), k > 0 ? 1 : 0, 0) * wear;
  return min(gripTurnSpeed(params, grip, radius), steeringLimitSpeed(params, radius)) * use;
}

/** Throttle and brake of the "grip" plan at `speed`, distance s, on lateral line `lat`. */
function gripPlanInput(
  track: Track,
  params: CarParams,
  s: number,
  lat: number,
  speed: number,
  use: number,
  decel: number,
  wear: number,
  onLine = false,
): { throttle: number; brake: number } {
  const target = plannedSpeed(
    params,
    (d) => lineSpeed(track, params, s + d, lat, 1, wear, onLine),
    use,
    decel,
    TURN_DECEL_MARGIN,
    GRIP_PLAN_DISTANCE,
    GRIP_PLAN_STEP,
  );
  return {
    throttle: clamp(1 + (target - speed) * GRIP_THROTTLE_GAIN, 0, 1),
    brake: onLine
      ? clamp((speed - target) * ROAD_BRAKE_GAIN, 0, 1)
      : clamp((speed - target - GRIP_BRAKE_MARGIN) * GRIP_BRAKE_GAIN, 0, 1),
  };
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
  const onLine = setup.racingLine === true;
  const aimAt = onLine ? lineLateral(track, aheadS, lateral) : lateral;
  const ahead = poseAt(track, aheadS);
  const tx = ahead.x + sin(ahead.heading) * aimAt;
  const ty = ahead.y - cos(ahead.heading) * aimAt;
  const bearing = wrapAngle(atan2(ty - state.y, tx - state.x) - state.heading);
  const distance = max(1, length2d(tx - state.x, ty - state.y));
  // Turn rate of the circle through the target point; positive (left) = negative steer.
  const wantYaw = (2 * speed * sin(bearing)) / distance;
  const fullLock = max(MIN_FULL_LOCK, fullLockYawRate(params, speed));
  const steer = clamp(-wantYaw / fullLock, -1, 1);

  // Share of the grip the car is using right now (its sideways acceleration), on the grip
  // its tyres have left.
  const wear = carWearGrip(params, state.tyreWear);
  const bank = bankingAt(track, here.s);
  const grip = onLine
    ? availableGrip(
        params,
        abs(bank),
        state.yawRate * bank > 0 ? 1 : 0,
        0,
        speed,
        1,
        state.yawRate * bank < 0 ? 1 : 0,
      ) * wear
    : availableGrip(params, bank, state.yawRate > 0 ? 1 : 0, 0, speed) * wear;
  const lateralShare = abs(state.yawRate * speed) / grip;
  const maxDecel = maxTurnDecel(params, lateralShare, speed) * TURN_DECEL_MARGIN;
  let throttle = 1;
  if (setup.plan.kind === "grip") {
    const { use, decel } = setup.plan;
    const late = setup.plan.lateBy ?? 0;
    const pedals = gripPlanInput(
      track,
      params,
      here.s - late,
      lateral,
      speed,
      use,
      decel,
      wear,
      onLine,
    );
    const limited = limitDecel(params, speed, pedals, maxDecel);
    if (!onLine) return { steer, ...limited };
    // Road courses: slow corners, so like the AI it never asks the rear tyres for more drive
    // than they put down while turning (power oversteer).
    // Traction control by feel, as the AI: more throttle while the car runs straight.
    const slipFeel = abs(atan2(state.lateralSpeed, max(speed, TRACTION_SLIP_SPEED)));
    const traction = max(
      tractionThrottle(params, speed, grip, lateralShare, TRACTION_MARGIN),
      min(1, 1 - slipFeel / TRACTION_SLIP),
    );
    return { steer, throttle: min(limited.throttle, traction), brake: limited.brake };
  }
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
  return { steer, ...limitDecel(params, speed, { throttle, brake: 0 }, maxDecel) };
}

export interface LapStats {
  /** Mean time of the timed laps in seconds, or undefined if they did not complete. */
  readonly lapTime: number | undefined;
  readonly timedLaps: number;
  /** Steps touching the outer wall, per timed lap. */
  readonly wallStepsPerLap: number;
  /** Steps with the car's centre on the grass, per timed lap. */
  readonly grassStepsPerLap: number;
  /** Road courses: steps beyond the track limits (whole car past the kerb), per timed lap. */
  readonly limitStepsPerLap: number;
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
  const onLine = setup.racingLine === true;
  const startLateral = onLine
    ? lineLateral(track, 0, setup.straightLateral)
    : clamp(setup.straightLateral, -wallLimit, wallLimit);
  let state = createCarState(track, 0, startLateral);
  let prevS = projectToTrack(track, state.x, state.y).s;
  let crossings = 0;
  let timedStart = 0;
  let wallSteps = 0;
  let grassSteps = 0;
  let limitSteps = 0;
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
          limitStepsPerLap: limitSteps / timedLaps,
          minSpeed,
          maxWide,
          maxSlip,
        };
      }
    }
    prevS = p.s;
    if (crossings >= 1) {
      if (state.wallContact) wallSteps++;
      if (abs(p.lateral) > halfWidthAt(track, p.s)) grassSteps++;
      if (beyondTrackLimits(track, p, params.halfWidth)) limitSteps++;
      minSpeed = min(minSpeed, state.speed);
      const target = curvatureAt(track, p.s) !== 0 ? setup.turnLateral : setup.straightLateral;
      // Off a road course's line, either side counts (its turns go both ways).
      maxWide = onLine
        ? max(maxWide, abs(p.lateral - lineLateral(track, p.s, target)))
        : max(maxWide, p.lateral - target);
      maxSlip = max(maxSlip, abs(atan2(state.lateralSpeed, abs(state.speed))));
    }
  }
  return {
    lapTime: undefined,
    timedLaps: 0,
    wallStepsPerLap: wallSteps,
    grassStepsPerLap: grassSteps,
    limitStepsPerLap: limitSteps,
    minSpeed,
    maxWide,
    maxSlip,
  };
}

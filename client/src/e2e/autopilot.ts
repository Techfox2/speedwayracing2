/**
 * Scripted driver for end-to-end tests only. Loaded only in the e2e build
 * (`vite build --mode e2e`, see e2e/hooks.ts); the normal production build does not contain it.
 * Pure pursuit along a lane (the inside lane unless told otherwise). Where the banking holds
 * top speed (the Proving Oval, the tri-oval, the superspeedway) it stays flat out; where a
 * turn does not (the short oval), it looks ahead and lifts or brakes in time for the speed
 * the turn's grip and the steering allow, with a margin. On a road course it follows the
 * racing line with the shared benches' test driver (prompt 14).
 */
import {
  availableGrip,
  bankingAt,
  type CarInput,
  type CarParams,
  type CarState,
  curvatureAt,
  poseAt,
  projectToTrack,
  steeringLimitSpeed,
  type Track,
} from "@game/shared";
import { driverInput, racingLineSetup } from "@game/shared/testing";
import type { InputSource } from "../input/input-source.js";

const MIN_LOOKAHEAD = 12;
const LOOKAHEAD_SECONDS = 0.45;
const STEER_GAIN = 5;
/**
 * Share of the turn's limit the autopilot aims for (above top speed on the Proving Oval, so
 * it stays flat out there as before), and the braking it plans with, m/s².
 */
const TURN_SPEED_SHARE = 0.97;
const PLAN_DECEL = 15;
const PLAN_DISTANCE = 300;
const PLAN_STEP = 5;
/**
 * Road courses: share of the corner speeds and of the braking the autopilot uses (a little
 * under the bench's best lap, so it never runs wide).
 */
const ROAD_USE = 0.9;
const ROAD_BRAKE_SHARE = 0.6;
/** Inside lane: two thirds of the way from the centre to the inner edge. */
const INSIDE_LANE_SHARE = 2 / 3;

/** The inside lane's lateral offset on `track`, m (−6 on the Proving Oval). */
export function insideLane(track: Track): number {
  return -track.halfWidth * INSIDE_LANE_SHARE;
}

/** Fastest speed the autopilot plans for at `s` on lateral `lane` (∞ on a straight). */
function laneLimit(track: Track, params: CarParams, s: number, lane: number): number {
  const k = curvatureAt(track, s);
  if (k === 0) return Number.POSITIVE_INFINITY;
  const radius = Math.max(1, 1 / Math.abs(k) + Math.sign(k) * lane);
  const grip = availableGrip(params, bankingAt(track, s), k > 0 ? 1 : 0, 0);
  return Math.min(Math.sqrt(grip * radius), steeringLimitSpeed(params, radius)) * TURN_SPEED_SHARE;
}

export function autopilotInput(
  car: CarState,
  track: Track,
  params: CarParams,
  lane?: number,
): CarInput {
  // Road courses: the test driver of the shared benches, on the racing line, with margin.
  if (track.def.road && lane === undefined) {
    const plan = { kind: "grip", use: ROAD_USE, decel: params.braking * ROAD_BRAKE_SHARE } as const;
    return driverInput(car, track, racingLineSetup(plan), params);
  }
  return ovalInput(car, track, params, lane ?? insideLane(track));
}

function ovalInput(car: CarState, track: Track, params: CarParams, lane: number): CarInput {
  const speed = Math.abs(car.speed);
  const here = projectToTrack(track, car.x, car.y);
  const ahead = poseAt(track, here.s + Math.max(MIN_LOOKAHEAD, speed * LOOKAHEAD_SECONDS));
  const tx = ahead.x + Math.sin(ahead.heading) * lane;
  const ty = ahead.y - Math.cos(ahead.heading) * lane;
  let error = Math.atan2(ty - car.y, tx - car.x) - car.heading;
  error = Math.atan2(Math.sin(error), Math.cos(error));
  let target = Number.POSITIVE_INFINITY;
  for (let d = 0; d <= PLAN_DISTANCE; d += PLAN_STEP) {
    const v = laneLimit(track, params, here.s + d, lane);
    if (v !== Number.POSITIVE_INFINITY)
      target = Math.min(target, Math.sqrt(v * v + 2 * PLAN_DECEL * d));
  }
  // Only ever below top speed on a turn that needs it: elsewhere this is flat out.
  const throttle = target >= params.topSpeed ? 1 : Math.max(0, Math.min(1, 1 + target - speed));
  const brake = Math.max(0, Math.min(1, (speed - target - 0.5) * 0.5));
  return { steer: Math.max(-1, Math.min(1, -STEER_GAIN * error)), throttle, brake };
}

/** An InputSource that drives the car while `enabled` is true. `lane` undefined = inside. */
export function createAutopilot(
  car: () => CarState | undefined,
  track: () => Track,
  params: () => CarParams,
): InputSource & { enabled: boolean; lane: number | undefined } {
  return {
    enabled: false,
    lane: undefined,
    sample() {
      const state = car();
      if (!this.enabled || state === undefined) return { steer: 0, throttle: 0, brake: 0 };
      return autopilotInput(state, track(), params(), this.lane);
    },
    consumeActions: () => new Set(),
    releaseAll() {},
    dispose() {},
  };
}

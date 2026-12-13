/**
 * Scripted driver for end-to-end tests only. Loaded only in the e2e build
 * (`vite build --mode e2e`, see e2e/hooks.ts); the normal production build does not contain it.
 * Pure pursuit along a lane (the inside lane unless told otherwise). Where the banking holds
 * top speed (the Proving Oval, the tri-oval, the superspeedway) it stays flat out; where a
 * turn does not (the short oval), it looks ahead and lifts or brakes in time for the speed
 * the turn's grip and the steering allow, with a margin. On a road course it follows the
 * racing line with the shared benches' test driver (prompt 14); in a race, as the benches'
 * driver in traffic (prompt 17: it lifts behind a car in its path and catches a spin, which
 * the open car needed on Copperbeck Ridge's first lap). Told to stop on a lap
 * (prompt 15), it heads for the pits before the entry on that lap and drives the lane with
 * the shared pit-stop test driver.
 */
import {
  availableGrip,
  bankingAt,
  type CarInput,
  type CarParams,
  type CarState,
  curvatureAt,
  inPitLane,
  type PitService,
  pitLayout,
  poseAt,
  projectToTrack,
  type RaceState,
  steeringLimitSpeed,
  type Track,
  usesPitPlan,
} from "@game/shared";
import {
  benchDriverFor,
  benchTrafficInput,
  driverInput,
  PIT_DRIVER_APPROACH,
  pitStopDriverInput,
  racingLineSetup,
} from "@game/shared/testing";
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

/** The race and the player's index in it, for the pit stop. */
export interface AutopilotRace {
  readonly race: RaceState;
  readonly index: number;
}

/**
 * The autopilot's input on the lap it stops on, or undefined to drive as usual: the pit-stop
 * driver from the approach to the pit entry until the car is back on the track.
 */
function pitStopInput(
  at: AutopilotRace,
  track: Track,
  params: CarParams,
  pitLap: number,
  service: PitService,
): CarInput | undefined {
  const rc = at.race.cars[at.index];
  const layout = pitLayout(track);
  if (!rc || !layout) return undefined;
  const want = rc.progress.lapsCompleted + 1 === pitLap && rc.pit.stops === 0;
  const toEntry = (((layout.def.entry - rc.point.s) % track.length) + track.length) % track.length;
  // Past the entry the car is still "out" until the pit-in line and toEntry wraps to a
  // whole lap: the pit-lane plan's own test keeps it, and so does being in the lane.
  const plan =
    usesPitPlan(track, rc.point, rc.pit.phase, want) ||
    inPitLane(track, rc.point.s, rc.point.lateral);
  if (!plan && !(want && toEntry < PIT_DRIVER_APPROACH)) return undefined;
  return pitStopDriverInput(
    at.race,
    at.index,
    track,
    params,
    benchDriverFor(track, params),
    want,
    service,
  );
}

/** An InputSource that drives the car while `enabled` is true. `lane` undefined = inside. */
export function createAutopilot(
  car: () => CarState | undefined,
  track: () => Track,
  params: () => CarParams,
  race: () => AutopilotRace | undefined = () => undefined,
): InputSource & {
  enabled: boolean;
  lane: number | undefined;
  /** Stop in the pits at the end of this lap (1-based; undefined = never). */
  pitLap: number | undefined;
  pitService: PitService;
  /** Fixed input that replaces the driving while set (the prompt 16 brake-in-slide test). */
  manual: CarInput | undefined;
} {
  return {
    enabled: false,
    manual: undefined,
    lane: undefined,
    pitLap: undefined,
    pitService: "four",
    sample() {
      const state = car();
      if (!this.enabled || state === undefined) return { steer: 0, throttle: 0, brake: 0 };
      if (this.manual !== undefined) return this.manual;
      const at = race();
      if (this.pitLap !== undefined && at !== undefined) {
        const pit = pitStopInput(at, track(), params(), this.pitLap, this.pitService);
        if (pit !== undefined) return pit;
      }
      const t = track();
      if (t.def.road && this.lane === undefined && at !== undefined) {
        const p = params();
        const plan = { kind: "grip", use: ROAD_USE, decel: p.braking * ROAD_BRAKE_SHARE } as const;
        return benchTrafficInput(at.race, at.index, t, racingLineSetup(plan), p);
      }
      return autopilotInput(state, t, params(), this.lane);
    },
    consumeActions: () => new Set(),
    releaseAll() {},
    dispose() {},
  };
}

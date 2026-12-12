/**
 * Pit stops (prompt 15, docs/game-design/game-modes.md "Pit stops"). Pure and deterministic,
 * like the lap rules: the server re-runs them from the same inputs. The lane itself (where it
 * is, its walls and boxes) is track data, ../track/pit.ts.
 *
 * A car that drives into the pit lane makes a stop:
 *
 *   out ─(pit-in line, in the lane)→ lane ─(near its box)→ stopping ─(stopped in the box)→
 *   service ─(time up)→ leaving ─(back on the track through the exit)→ out
 *
 * - From the pit-in line to the pit-out line the **speed limiter** holds the car at the lane's
 *   limit (it cuts the throttle and brakes if the car is too fast); the HUD shows it.
 * - Near its box the car **brakes and steers itself** into the box (a light assist),
 *   whoever drives it: it brakes in its lane, then turns in just after the box before its own
 *   (`pitTurnIn`, ../track/pit.ts), so it never cuts across a car being serviced there.
 * - Stopped in the box, the **service** runs: four tyres (`PIT_SERVICE_SECONDS.four`) or, on
 *   an oval, the right-side tyres only (`PIT_SERVICE_SECONDS.right`), as the driver chose
 *   (`CarInput.pitService`; four if not chosen). The tyres are changed when the time is up.
 * - Then the driver drives out; the limiter switches off at the pit-out line, and the stop is
 *   over when the car is back on the track at the end of the exit.
 * - A car that goes past its box without stopping drives on through the lane (no service).
 *
 * TODO(open-question #57): pit rules in ranked (stop times, the limiter, the assist).
 */
import { limitDecel, maxTurnDecel } from "../car/physics.js";
import type { CarInput, CarParams, CarState, PitService } from "../car/types.js";
import { fitFreshRightTyres, fitFreshTyres } from "../car/tyres.js";
import { abs, atan2, clamp, cos, max, min, sin, sqrt, wrapAngle } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import {
  inPitLane,
  inSpeedLimitZone,
  type PitLayout,
  pitBox,
  pitFastLaneLateral,
  pitLayout,
  pitSection,
  pitTurnIn,
  pitU,
} from "../track/pit.js";
import { poseAt } from "../track/track.js";
import type { Track } from "../track/types.js";
import type { TrackPoint } from "./laps.js";

/** Service times, s: four tyres, or the two right-side tyres (ovals only). */
export const PIT_SERVICE_SECONDS: Readonly<Record<PitService, number>> = { four: 10, right: 6 };
/** Deceleration the assist plans to stop in the box with, m/s². */
export const PIT_ASSIST_DECEL = 5;
/**
 * A car coming in faster takes the assist sooner, braking in its lane at this, m/s², to
 * reach the turn-in at the assist's speed.
 */
export const PIT_ASSIST_BRAKE_DECEL = 8;
/** Stopped (slower than this, m/s) within `PIT_STOP_TOLERANCE` m of the box: the service starts. */
export const PIT_STOP_SPEED = 0.6;
export const PIT_STOP_TOLERANCE = 1.5;
/** Past the box by more than this (m) without stopping: the stop is missed. */
export const PIT_MISS_DISTANCE = 4;
/** Shortest look-ahead of the assist's steering, m. */
const PIT_ASSIST_LOOKAHEAD = 3.5;
/** The assist creeps the last metres at this speed, m/s. */
const PIT_CREEP_SPEED = 2.5;
/** The limiter brakes this hard per m/s over the limit (brake 0..1). */
const LIMITER_BRAKE_GAIN = 0.4;
/** ... and gives this much throttle per m/s under it. */
const LIMITER_THROTTLE_GAIN = 1.5;
/** The limiter aims this far under the limit, m/s, so it never runs over it. */
const LIMITER_MARGIN = 0.3;

export type PitPhase = "out" | "lane" | "stopping" | "service" | "leaving";

export interface PitCarState {
  readonly phase: PitPhase;
  /** Stops made (services completed). */
  readonly stops: number;
  /** Service of the stop under way, or of the last one. */
  readonly service: PitService;
  /** Step at which the service under way ends (-1 when none). */
  readonly serviceEndStep: number;
}

export const NO_PIT: PitCarState = { phase: "out", stops: 0, service: "four", serviceEndStep: -1 };

/** True if the track's pit lane offers the right-side-only service (ovals). */
export function rightSideServiceAllowed(track: Track): boolean {
  return track.def.pit !== undefined && track.def.road === undefined;
}

/** The service a driver asked for, as allowed on this track (four on a road course). */
export function pitServiceFor(track: Track, asked: PitService | undefined): PitService {
  return asked === "right" && rightSideServiceAllowed(track) ? "right" : "four";
}

/** The car after a service: fresh tyres, four or right side. */
export function applyPitService(car: CarState, service: PitService): CarState {
  return service === "right" ? fitFreshRightTyres(car) : fitFreshTyres(car);
}

/** True while the speed limiter holds the car (between the lines, in the lane). */
export function limiterActive(track: Track, pit: PitCarState, point: TrackPoint): boolean {
  if (pit.phase === "out") return false;
  return inSpeedLimitZone(track, point.s) && inPitLane(track, point.s, point.lateral);
}

/** The input with the speed limiter applied (`limit` m/s). */
export function limitedInput(input: CarInput, speed: number, limit: number): CarInput {
  const aim = limit - LIMITER_MARGIN;
  if (speed > aim) {
    return {
      ...input,
      throttle: 0,
      brake: max(input.brake, clamp((speed - aim) * LIMITER_BRAKE_GAIN, 0, 1)),
    };
  }
  return {
    ...input,
    throttle: min(input.throttle, clamp((aim - speed) * LIMITER_THROTTLE_GAIN, 0, 1)),
  };
}

/**
 * Pure pursuit towards lateral `lateral` a little ahead (the assist's steering). The short
 * look-ahead at box speeds brings the car into the box row and straight before it stops, so
 * its tail does not stick out into the fast lane.
 */
function steerTowards(track: Track, car: CarState, point: TrackPoint, lateral: number): number {
  const lookahead = max(PIT_ASSIST_LOOKAHEAD, abs(car.speed) * 0.6);
  const ahead = poseAt(track, point.s + lookahead);
  const tx = ahead.x + sin(ahead.heading) * lateral;
  const ty = ahead.y - cos(ahead.heading) * lateral;
  const error = wrapAngle(atan2(ty - car.y, tx - car.x) - car.heading);
  return clamp(-5 * error, -1, 1);
}

/**
 * How far before its box the assist takes over a car at `speed`: at the turn-in
 * (`pitTurnIn`), or sooner for a fast car (see `PIT_ASSIST_BRAKE_DECEL`).
 */
export function assistDistance(layout: PitLayout, speed: number): number {
  const turnIn = pitTurnIn(layout);
  const turnInSpeed = sqrt(2 * PIT_ASSIST_DECEL * turnIn);
  const over = max(0, speed - turnInSpeed);
  return turnIn + (over * (speed + turnInSpeed)) / (2 * PIT_ASSIST_BRAKE_DECEL);
}

/**
 * The assist's input in the last metres before box `slot`'s: steer into the box row and brake
 * to stop at the box, within the rear tyres' grip (`maxTurnDecel`).
 */
export function assistInput(
  track: Track,
  params: CarParams,
  car: CarState,
  point: TrackPoint,
  slot: number,
): CarInput {
  const box = pitBox(track, slot);
  const layout = pitLayout(track);
  if (!box || !layout) return { steer: 0, throttle: 0, brake: 1 };
  const u = pitU(layout, track, point.s) ?? box.u;
  const toGo = box.u - u;
  const want =
    toGo <= PIT_STOP_TOLERANCE / 2
      ? 0
      : max(min(sqrt(2 * PIT_ASSIST_DECEL * toGo), layout.def.speedLimit), PIT_CREEP_SPEED);
  const speed = car.speed;
  // Not yet at the turn-in: brake in the fast lane (clear of the cars in their boxes). From
  // the turn-in: an S from the fast lane into the box row (eased at both ends, steered at a
  // point a little ahead on it), so the car stops in the row and straight.
  const turnIn = pitTurnIn(layout);
  const lane = pitFastLaneLateral(track, point.s) ?? box.lateral;
  const lookahead = max(PIT_ASSIST_LOOKAHEAD, abs(car.speed) * 0.6);
  const t = clamp(1 - (toGo - lookahead) / turnIn, 0, 1);
  const lateral =
    toGo > turnIn + lookahead ? lane : lane + (box.lateral - lane) * t * t * (3 - 2 * t);
  let throttle = clamp((want - speed) * 1.5, 0, 1);
  let brake = speed < 0.3 ? 0 : clamp((speed - want) * 0.8, 0, 1);
  if (toGo <= PIT_STOP_TOLERANCE / 2) {
    throttle = 0;
    brake = speed > 0.3 ? 1 : 0;
  }
  const share = clamp(abs(car.yawRate * speed) / max(1, params.lateralGrip), 0, 1);
  const pedals = limitDecel(params, speed, { throttle, brake }, maxTurnDecel(params, share));
  return { steer: steerTowards(track, car, point, lateral), ...pedals };
}

/**
 * The input a car actually drives with this step: the service holds it still, the assist
 * takes over near its box, and the limiter caps it in the lane. Unchanged on track.
 */
export function pitInput(
  track: Track,
  params: CarParams,
  pit: PitCarState,
  car: CarState,
  point: TrackPoint,
  slot: number,
  input: CarInput,
): CarInput {
  if (pit.phase === "out" || track.def.pit === undefined) return input;
  if (pit.phase === "service") return { steer: 0, throttle: 0, brake: 0 };
  const given = pit.phase === "stopping" ? assistInput(track, params, car, point, slot) : input;
  return limiterActive(track, pit, point)
    ? limitedInput(given, car.speed, track.def.pit.speedLimit)
    : given;
}

/**
 * Advances a car's pit state by one step that ended at `step`, from `prev` to `next` (its
 * position before and after). Returns the new pit state and the car (with fresh tyres when a
 * service ends).
 */
export function updatePit(
  pit: PitCarState,
  track: Track,
  slot: number,
  car: CarState,
  prev: TrackPoint,
  next: TrackPoint,
  step: number,
  asked: PitService | undefined,
): { readonly pit: PitCarState; readonly car: CarState } {
  const layout = pitLayout(track);
  if (!layout) return { pit, car };
  const u0 = pitU(layout, track, prev.s);
  const u1 = pitU(layout, track, next.s);
  const lane = inPitLane(track, next.s, next.lateral);
  const crossed = (line: number) =>
    u0 !== undefined && u1 !== undefined && u0 < line && u1 >= line && u1 - u0 < 20;
  switch (pit.phase) {
    case "out":
      if (crossed(layout.pitIn) && lane) return { pit: { ...pit, phase: "lane" }, car };
      return { pit, car };
    case "lane":
    case "stopping": {
      const box = pitBox(track, slot);
      if (!box || u1 === undefined || !lane) return { pit: { ...pit, phase: "leaving" }, car };
      const toGo = box.u - u1;
      if (toGo < -PIT_MISS_DISTANCE) return { pit: { ...pit, phase: "leaving" }, car };
      if (abs(toGo) <= PIT_STOP_TOLERANCE && abs(car.speed) < PIT_STOP_SPEED) {
        const service = pitServiceFor(track, asked);
        return {
          pit: {
            ...pit,
            phase: "service",
            service,
            serviceEndStep: step + PIT_SERVICE_SECONDS[service] * STEPS_PER_SECOND,
          },
          car,
        };
      }
      if (pit.phase === "lane" && toGo <= assistDistance(layout, car.speed)) {
        return { pit: { ...pit, phase: "stopping" }, car };
      }
      return { pit, car };
    }
    case "service":
      if (step < pit.serviceEndStep) return { pit, car };
      return {
        pit: { ...pit, phase: "leaving", stops: pit.stops + 1, serviceEndStep: -1 },
        car: applyPitService(car, pit.service),
      };
    case "leaving":
      // Out of the lane: past its end, or back on the track through the exit.
      if (u1 === undefined || (u1 > layout.pitOut && !lane)) {
        return { pit: { ...pit, phase: "out" }, car };
      }
      return { pit, car };
  }
}

/** Seconds left in the service under way (0 when none). */
export function serviceSecondsLeft(pit: PitCarState, step: number): number {
  return pit.phase === "service" ? max(0, pit.serviceEndStep - step) / STEPS_PER_SECOND : 0;
}

/**
 * Rough time a stop costs on a track, s (for the AI's strategy, and as a sanity check against
 * the measured numbers in docs/game-design/game-modes.md): the limited part of the lane at
 * the limit, slowing down and pulling away, and the service, against the same distance at
 * `raceSpeed` (m/s, the car's typical speed there).
 */
export function estimatedPitLoss(
  track: Track,
  params: CarParams,
  service: PitService,
  raceSpeed: number,
): number {
  const layout = pitLayout(track);
  if (!layout) return Number.POSITIVE_INFINITY;
  const limit = layout.def.speedLimit;
  const slow = max(0, raceSpeed - limit);
  const braking = (slow * slow) / (2 * params.braking * 0.6);
  const pulling = (slow * slow) / (2 * params.acceleration * 0.6);
  const limited = layout.pitOut - layout.pitIn;
  const lane =
    limited / limit +
    // Into the box and out of it from the limit.
    limit / PIT_ASSIST_DECEL / 2 +
    limit / params.acceleration / 2 +
    (braking + pulling) / ((raceSpeed + limit) / 2);
  const racing = (limited + braking + pulling) / raceSpeed;
  return lane - racing + PIT_SERVICE_SECONDS[service];
}

/** Lateral offset the pit lane's middle is at, at `s` (for drivers aiming into it). */
export function pitLaneMiddle(track: Track, s: number): number | undefined {
  const layout = pitLayout(track);
  const sec = pitSection(track, s);
  if (!layout || !sec) return undefined;
  return layout.sign * (sec.laneIn + sec.laneOut) * 0.5;
}

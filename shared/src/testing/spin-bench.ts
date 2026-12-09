/**
 * Spin scenarios for handling targets S2–S8 (docs/game-design/cars.md) and the AI spin
 * count A6. NOT part of the public API of @game/shared: like the test driver it exists to
 * measure the physics. Pure and deterministic.
 *
 * Sign convention: the slip angle is the angle from the direction of travel to the nose,
 * positive when the nose points left of the path (`atan2(lateralSpeed, |speed|)`). In the
 * left-hand turns of every oval, oversteer (the rear stepping out) makes it positive and
 * counter-steering means steering right (positive steer).
 */
import { resolveContacts } from "../car/contact.js";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { abs, atan2, clamp, cos, floor, length2d as hypot, max, PI, sin } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { curvatureAt, poseAt, projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import { type DriverSetup, driverInput } from "./driver.js";

const DEG = PI / 180;

/** A slide wider than this while moving is a spin (S2–S6, A6). Past S4's point of no return. */
export const SPIN_ANGLE = 45 * DEG;
/** Below this speed a car is not spinning any more, m/s (walking pace is ~1.5 m/s). */
export const SPIN_MIN_SPEED = 5;
/** Walking pace, m/s (S5). */
export const WALKING_PACE = 1.5;

/** Slip angle of the car's body, radians (see the sign convention above). */
export function slipAngle(car: CarState): number {
  return atan2(car.lateralSpeed, abs(car.speed));
}

/** Whether the car is spinning now: sliding wider than `SPIN_ANGLE` while still moving. */
export function isSpinning(car: CarState): boolean {
  return abs(slipAngle(car)) > SPIN_ANGLE && hypot(car.speed, car.lateralSpeed) > SPIN_MIN_SPEED;
}

/**
 * A car at `s`, `lateral` travelling along the track at `speed`, its nose `slip` radians
 * left of the path (positive = oversteer in a left turn), turning with the path's
 * curvature.
 */
export function slidingCar(
  track: Track,
  s: number,
  lateral: number,
  speed: number,
  slip: number,
): CarState {
  const base = createCarState(track, s, lateral);
  const pose = poseAt(track, s);
  const radiusShift = 1 - curvatureAt(track, s) * lateral;
  const pathRate = (curvatureAt(track, s) * speed) / (radiusShift === 0 ? 1 : radiusShift);
  return {
    ...base,
    heading: pose.heading + slip,
    speed: speed * cos(slip),
    lateralSpeed: speed * sin(slip),
    vx: speed * cos(pose.heading),
    vy: speed * sin(pose.heading),
    yawRate: pathRate,
  };
}

/** What a scenario's driver does, step by step (`t` = seconds since the scenario began). */
export type Controller = (car: CarState, t: number) => CarInput;

export interface ScenarioResult {
  /** Widest slip angle, radians (absolute). */
  readonly maxSlip: number;
  /** Whether the car spun (`isSpinning` at any step). */
  readonly spun: boolean;
  /** Slip angle at the end, radians (absolute). */
  readonly endSlip: number;
  /** Speed (length of the velocity) at the end, m/s. */
  readonly endSpeed: number;
  /** Seconds until the car first dropped below walking pace (Infinity = never). */
  readonly secondsToWalkingPace: number;
  /** Largest gain in speed from one step to the next, m/s (a spin must never add speed). */
  readonly maxSpeedGain: number;
  /** Furthest the car's centre got outside the track centreline, m. */
  readonly maxLateral: number;
  /** Whether the car touched the outer wall. */
  readonly wallContact: boolean;
  /** Largest absolute yaw rate, rad/s. */
  readonly maxYawRate: number;
  /** Speed lost over the scenario, m/s. */
  readonly speedLost: number;
  readonly final: CarState;
}

/** Runs `controller` from `start` for `seconds` and measures the slide. */
export function runScenario(
  track: Track,
  start: CarState,
  controller: Controller,
  seconds: number,
  params: CarParams = STOCK_CAR,
): ScenarioResult {
  let car = start;
  let maxSlip = 0;
  let spun = false;
  let walking = Number.POSITIVE_INFINITY;
  let maxSpeedGain = Number.NEGATIVE_INFINITY;
  let maxLateral = Number.NEGATIVE_INFINITY;
  let wallContact = false;
  let maxYawRate = 0;
  const startSpeed = hypot(start.speed, start.lateralSpeed);
  const steps = floor(seconds * STEPS_PER_SECOND + 0.5);
  for (let i = 0; i < steps; i++) {
    const before = hypot(car.speed, car.lateralSpeed);
    car = stepCar(car, controller(car, i / STEPS_PER_SECOND), params, track);
    const speed = hypot(car.speed, car.lateralSpeed);
    maxSpeedGain = max(maxSpeedGain, speed - before);
    if (speed > SPIN_MIN_SPEED) maxSlip = max(maxSlip, abs(slipAngle(car)));
    spun ||= isSpinning(car);
    if (speed < WALKING_PACE && walking === Number.POSITIVE_INFINITY) {
      walking = (i + 1) / STEPS_PER_SECOND;
    }
    maxLateral = max(maxLateral, projectToTrack(track, car.x, car.y).lateral);
    wallContact ||= car.wallContact;
    maxYawRate = max(maxYawRate, abs(car.yawRate));
  }
  const endSpeed = hypot(car.speed, car.lateralSpeed);
  return {
    maxSlip,
    spun,
    endSlip: endSpeed > SPIN_MIN_SPEED ? abs(slipAngle(car)) : 0,
    endSpeed,
    secondsToWalkingPace: walking,
    maxSpeedGain,
    maxLateral,
    wallContact,
    maxYawRate,
    speedLost: startSpeed - endSpeed,
    final: car,
  };
}

/** Holds one input for the whole scenario. */
export const hold =
  (input: CarInput): Controller =>
  () =>
    input;

/**
 * A driver catching a slide: steers against the slip angle (and the yaw rate, which says
 * where the slip is going), off the throttle. `gain` is steering per radian of slip;
 * 0.3 per degree is a quick but not perfect hand.
 */
export function counterSteer(car: CarState, gain = 0.3 / DEG, yawGain = 0.4): number {
  return clamp(gain * slipAngle(car) + yawGain * car.yawRate, -1, 1) * (car.speed < 0 ? -1 : 1);
}

/**
 * Catches a slide after `reaction` seconds of `first`, then counter-steers with
 * `throttle` until the slide is gone.
 */
export function catchAfter(reaction: number, first: CarInput, throttle = 0): Controller {
  return (car, t) => (t < reaction ? first : { steer: counterSteer(car), throttle, brake: 0 });
}

/**
 * Drives `setup` until the middle of the first turn of lap 2 (where the turn is tightest
 * or, on a constant arc, `at` × the lap into it) and returns the car there with the input
 * the driver was using. "At the limit" when `setup` uses all the grip.
 */
export function driveToMidTurn(
  track: Track,
  setup: DriverSetup,
  params: CarParams = STOCK_CAR,
  at = 0.4,
): { car: CarState; input: CarInput } {
  let car = createCarState(track, 0, setup.straightLateral);
  let prevS = 0;
  let lap = 0;
  for (let i = 0; i < 300 * STEPS_PER_SECOND; i++) {
    const p = projectToTrack(track, car.x, car.y);
    if (p.s < prevS - track.length / 2) lap++;
    prevS = p.s;
    const input = driverInput(car, track, setup, params);
    if (lap >= 1 && curvatureAt(track, p.s) !== 0 && p.s > track.length * at) {
      return { car, input };
    }
    car = stepCar(car, input, params, track);
  }
  throw new Error("the driver never reached the turn");
}

export interface ContactScenarioResult {
  /** The hit car's run, as `runScenario` measures it. */
  readonly hit: Pick<ScenarioResult, "maxSlip" | "spun" | "endSpeed">;
  /** Steps the two cars touched. */
  readonly contactSteps: number;
  /** The hitting car's speed at the end, m/s. */
  readonly hitterEndSpeed: number;
}

/**
 * Car B drives straight at `speed` (no steering, half throttle: it does not try to catch
 * anything) along the straight from `s`; car A comes from behind `closingSpeed` faster, its
 * centre `offset` m to the side of B's, its nose just touching B's tail. With an offset
 * of about a car's half-width, A's nose hits B's rear quarter; with 0, it is a straight
 * push. Both cars step through the real physics and contact.
 */
export function contactScenario(
  track: Track,
  s: number,
  speed: number,
  closingSpeed: number,
  offset: number,
  seconds = 4,
  params: CarParams = STOCK_CAR,
): ContactScenarioResult {
  const at = (ds: number, lateral: number, v: number): CarState => {
    const c = createCarState(track, s + ds, lateral);
    return {
      ...c,
      speed: v,
      vx: v * cos(c.heading),
      vy: v * sin(c.heading),
    };
  };
  let b = at(0, 0, speed);
  let a = at(-2 * params.halfLength + 0.05, offset, speed + closingSpeed);
  const bInput: CarInput = { steer: 0, throttle: 0.5, brake: 0 };
  const aInput: CarInput = { steer: 0, throttle: 0, brake: 0 };
  let maxSlip = 0;
  let spun = false;
  let contactSteps = 0;
  for (let i = 0; i < floor(seconds * STEPS_PER_SECOND + 0.5); i++) {
    const out = resolveContacts(
      [stepCar(a, aInput, params, track), stepCar(b, bInput, params, track)],
      params,
      track,
    );
    [a, b] = out.cars as [CarState, CarState];
    if (out.contacts.length > 0) contactSteps++;
    if (hypot(b.speed, b.lateralSpeed) > SPIN_MIN_SPEED) maxSlip = max(maxSlip, abs(slipAngle(b)));
    spun ||= isSpinning(b);
  }
  return {
    hit: { maxSlip, spun, endSpeed: hypot(b.speed, b.lateralSpeed) },
    contactSteps,
    hitterEndSpeed: hypot(a.speed, a.lateralSpeed),
  };
}

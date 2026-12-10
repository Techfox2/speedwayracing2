import { angleDelta } from "../game/interpolate.js";

/**
 * Visual-only car motion derived from the rendered poses: wheel spin, front-wheel steer,
 * body roll and pitch, brake lights. Nothing here feeds back into the simulation; it only
 * reads the speed and heading the renderer already draws (ADR 0003: shared/ owns physics).
 * Since prompt 09 the car can slide and spin, so the steer and roll follow how fast the
 * direction of travel turns (when the pose has a velocity), not the nose: a spinning car
 * does not wave its front wheels round with the spin.
 */

/** Must match the car model (assets/source/models/car_stock_01.py). */
export const TYRE_RADIUS = 0.335;
export const WHEELBASE = 2.72;
/** Half the distance between the left and right wheel centres, m. */
export const WHEEL_HALF_TRACK = 0.8;

/** The drawn size of a car class: wheels, axles and the Low preset's blob shadow, m. */
export interface CarShape {
  readonly tyreRadius: number;
  readonly wheelbase: number;
  /** Half the distance between the left and right wheel centres (rear axle). */
  readonly halfTrack: number;
  /** Rear axle from the car's centre (negative: behind). */
  readonly rearAxle: number;
  readonly blob: { readonly length: number; readonly width: number };
}

/**
 * Per car class (id = series id). Must match the models: car_stock_01.py, and car_open_01.py
 * whose size comes from shared/src/car/open.ts (0.70 m tyres, 3.0 m wheelbase, rear axle
 * 1.25 m from the tail, rear wheel centres 0.78 m off the centreline).
 */
export const CAR_SHAPES: Readonly<Record<string, CarShape>> = {
  stock: {
    tyreRadius: TYRE_RADIUS,
    wheelbase: WHEELBASE,
    halfTrack: WHEEL_HALF_TRACK,
    rearAxle: -1.35,
    blob: { length: 4.9, width: 2.3 },
  },
  open: {
    tyreRadius: 0.35,
    wheelbase: 3,
    halfTrack: 0.78,
    rearAxle: -1.25,
    blob: { length: 5.2, width: 2.2 },
  },
};

/** The shape of car class `carClass` (the stock car's for an unknown id). */
export function carShape(carClass: string): CarShape {
  return CAR_SHAPES[carClass] ?? (CAR_SHAPES.stock as CarShape);
}
/** Largest drawn steering angle of the front wheels, rad. */
const MAX_STEER = 0.35;
/** Below this speed the steer angle cannot be told from the yaw rate, m/s. */
const STEER_MIN_SPEED = 3;
/** Body roll per m/s² of sideways acceleration, rad, and its limit. */
const ROLL_PER_ACCEL = 0.0013;
const MAX_ROLL = 0.05;
/** Body pitch per m/s² of forward acceleration, rad, and its limit. */
const PITCH_PER_ACCEL = 0.0016;
const MAX_PITCH = 0.04;
/** Deceleration that counts as braking (coasting is about 8 m/s², brakes 25 m/s²). */
const BRAKE_DECELERATION = 12;
/** Smoothing rates, 1/s: higher follows the input faster. */
const YAW_SMOOTHING = 12;
const ACCEL_SMOOTHING = 8;
const BODY_SMOOTHING = 6;
/** Frames longer than this (tab switch, hitch) reset the derivatives, s. */
const MAX_FRAME = 0.25;

export interface CarMotion {
  /** Wheel rotation about the axle, rad (0..2π). */
  wheelAngle: number;
  /** Front-wheel steer angle, rad; positive turns left. */
  steer: number;
  /** Body roll about the forward axis, rad; positive leans the roof to the right. */
  roll: number;
  /** Body pitch about the sideways axis, rad; positive lifts the nose. */
  pitch: number;
  braking: boolean;
  /** How fast the direction of travel turns, rad/s (smoothed). */
  yawRate: number;
  accel: number;
  lastSpeed: number | undefined;
  /** Direction of travel (the heading when stopped) at the last frame, rad. */
  lastHeading: number | undefined;
  /** The car's tyre radius, m (wheel spin). */
  readonly tyreRadius: number;
}

export function createCarMotion(tyreRadius = TYRE_RADIUS): CarMotion {
  return {
    tyreRadius,
    wheelAngle: 0,
    steer: 0,
    roll: 0,
    pitch: 0,
    braking: false,
    yawRate: 0,
    accel: 0,
    lastSpeed: undefined,
    lastHeading: undefined,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const follow = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

/** Advances the motion by one rendered frame of `dt` seconds. */
export function updateCarMotion(
  m: CarMotion,
  pose: {
    readonly speed: number;
    readonly heading: number;
    readonly vx?: number;
    readonly vy?: number;
  },
  dt: number,
): void {
  const moving =
    pose.vx !== undefined && pose.vy !== undefined && Math.hypot(pose.vx, pose.vy) > 0.5;
  const direction = moving ? Math.atan2(pose.vy ?? 0, pose.vx ?? 0) : pose.heading;
  m.wheelAngle = (m.wheelAngle + (pose.speed * dt) / m.tyreRadius) % (2 * Math.PI);
  if (m.wheelAngle < 0) m.wheelAngle += 2 * Math.PI;
  if (dt <= 0) return;
  if (m.lastSpeed === undefined || m.lastHeading === undefined || dt > MAX_FRAME) {
    m.lastSpeed = pose.speed;
    m.lastHeading = direction;
    return;
  }
  const yawRate = angleDelta(m.lastHeading, direction) / dt;
  const accel = (pose.speed - m.lastSpeed) / dt;
  m.lastSpeed = pose.speed;
  m.lastHeading = direction;
  m.yawRate = follow(m.yawRate, yawRate, YAW_SMOOTHING, dt);
  m.accel = follow(m.accel, accel, ACCEL_SMOOTHING, dt);

  // Bicycle model: the steer angle that gives this yaw rate at this speed.
  const speed = Math.abs(pose.speed);
  const steer =
    speed < STEER_MIN_SPEED
      ? 0
      : clamp(Math.atan((m.yawRate * WHEELBASE) / speed), -MAX_STEER, MAX_STEER);
  m.steer = follow(m.steer, steer, YAW_SMOOTHING, dt);
  // Sideways acceleration (speed × yaw rate) leans the body to the outside of the turn.
  const sideways = pose.speed * m.yawRate;
  m.roll = follow(
    m.roll,
    clamp(sideways * ROLL_PER_ACCEL, -MAX_ROLL, MAX_ROLL),
    BODY_SMOOTHING,
    dt,
  );
  m.pitch = follow(
    m.pitch,
    clamp(m.accel * PITCH_PER_ACCEL, -MAX_PITCH, MAX_PITCH),
    BODY_SMOOTHING,
    dt,
  );
  m.braking = pose.speed > 1 && m.accel < -BRAKE_DECELERATION;
}

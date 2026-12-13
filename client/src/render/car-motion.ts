import { GT_DIMENSIONS, GT_MAKE_IDS } from "@game/shared";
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
  // SRL GT (prompt 17): one shape per make, keyed "gt:<make>", from the same GT_DIMENSIONS
  // the models are built from (car_gt_01.py). The tyre radius is the rear tyre's.
  ...Object.fromEntries(
    GT_MAKE_IDS.map((make) => {
      const d = GT_DIMENSIONS[make];
      const shape: CarShape = {
        tyreRadius: d.rearTyreDiameter / 2,
        wheelbase: d.wheelbase,
        halfTrack: d.rearTrackHalf,
        rearAxle: -d.length / 2 + d.rearOverhang,
        blob: { length: d.length + 0.2, width: d.width + 0.2 },
      };
      return [`gt:${make}`, shape];
    }),
  ),
};

/**
 * The shape of car class `carClass` (the stock car's for an unknown id); for SRL GT, of
 * `make` (the first make's if none is given).
 */
export function carShape(carClass: string, make?: string): CarShape {
  if (carClass === "gt") {
    return CAR_SHAPES[`gt:${make ?? GT_MAKE_IDS[0]}`] ?? (CAR_SHAPES.stock as CarShape);
  }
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
/**
 * Deceleration that counts as braking when the pose carries no brake pressure (the model
 * viewer; coasting is about 8 m/s², brakes 22 m/s² and more).
 */
const BRAKE_DECELERATION = 12;
/** Brake pressure (`CarState.brake`) from which the brake lights glow. */
const BRAKE_LIGHT_PRESSURE = 0.05;
/**
 * Extra tread speed of fully spinning rear wheels, m/s (`CarState.wheelSlip.rear` 1): a
 * short, readable wheelspin when pulling away hard.
 */
export const WHEELSPIN_SPEED = 8;
/** Smoothing rates, 1/s: higher follows the input faster. */
const YAW_SMOOTHING = 12;
const ACCEL_SMOOTHING = 8;
const BODY_SMOOTHING = 6;
/** Frames longer than this (tab switch, hitch) reset the derivatives, s. */
const MAX_FRAME = 0.25;

export interface CarMotion {
  /** Front wheels' rotation about the axle, rad (0..2π). */
  wheelAngle: number;
  /** Rear wheels' rotation about the axle, rad (0..2π). */
  rearWheelAngle: number;
  /** Tread speed of the front and rear wheels at the last frame, m/s (`wheelRollSpeed`). */
  frontRoll: number;
  rearRoll: number;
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
    rearWheelAngle: 0,
    frontRoll: 0,
    rearRoll: 0,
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

/**
 * Tread speed of an axle's wheels, m/s (prompt 16): the ground speed along the wheel
 * (`ground`, the car's speed along its nose: negative only when it genuinely rolls
 * backwards), slowed by braking down to 0 for locked wheels (`slip` −1..0), or sped up by
 * wheelspin (`slip` above 0, forwards only). Never opposite to the ground speed while
 * braking or sliding (D-A2).
 */
export function wheelRollSpeed(ground: number, slip: number): number {
  if (!(slip > 0)) return ground * (1 + Math.max(-1, Math.min(0, slip || 0)));
  return ground + Math.min(1, slip) * WHEELSPIN_SPEED;
}

/** What the motion reads from a drawn car: the interpolated pose (../game/interpolate.ts). */
export interface MotionPose {
  readonly speed: number;
  readonly heading: number;
  readonly vx?: number;
  readonly vy?: number;
  /** Brake pressure 0..1 (`CarState.brake`); without it the deceleration lights the brakes. */
  readonly brake?: number;
  /** Wheel slip of each axle (`CarState.wheelSlip`); without it the wheels roll. */
  readonly wheelSlipFront?: number;
  readonly wheelSlipRear?: number;
}

function turnWheel(angle: number, tread: number, dt: number, radius: number): number {
  const a = (angle + (tread * dt) / radius) % (2 * Math.PI);
  return a < 0 ? a + 2 * Math.PI : a;
}

/** Advances the motion by one rendered frame of `dt` seconds. */
export function updateCarMotion(m: CarMotion, pose: MotionPose, dt: number): void {
  const moving =
    pose.vx !== undefined && pose.vy !== undefined && Math.hypot(pose.vx, pose.vy) > 0.5;
  const direction = moving ? Math.atan2(pose.vy ?? 0, pose.vx ?? 0) : pose.heading;
  // Each axle's wheels follow the ground along them, slowed by the brakes or spun by the
  // drive (prompt 16), not the body: a car sliding sideways barely turns its wheels.
  const front = wheelRollSpeed(pose.speed, pose.wheelSlipFront ?? 0);
  const rear = wheelRollSpeed(pose.speed, pose.wheelSlipRear ?? 0);
  m.frontRoll = front;
  m.rearRoll = rear;
  m.wheelAngle = turnWheel(m.wheelAngle, front, dt, m.tyreRadius);
  m.rearWheelAngle = turnWheel(m.rearWheelAngle, rear, dt, m.tyreRadius);
  if (pose.brake !== undefined) m.braking = pose.brake > BRAKE_LIGHT_PRESSURE;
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
  if (pose.brake === undefined) m.braking = pose.speed > 1 && m.accel < -BRAKE_DECELERATION;
}

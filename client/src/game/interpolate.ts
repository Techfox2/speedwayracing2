import type { CarState } from "@game/shared";

export interface CarPose {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  readonly speed: number;
  /** World velocity, m/s: the direction of travel, which differs from the heading in a slide. */
  readonly vx: number;
  readonly vy: number;
  /** Sideways speed, m/s (positive: the car moves to its right), for smoke and skid marks. */
  readonly lateralSpeed: number;
  /** Yaw rate, rad/s. */
  readonly yawRate: number;
  /** Brake pressure 0..1 (brake lights; prompt 16). */
  readonly brake: number;
  /** Wheel slip of the front and rear wheels (wheel spin; prompt 16). */
  readonly wheelSlipFront: number;
  readonly wheelSlipRear: number;
}

/** Difference b - a wrapped into [-PI, PI), so turning takes the short way round. */
export function angleDelta(a: number, b: number): number {
  const d = b - a;
  return d - 2 * Math.PI * Math.floor((d + Math.PI) / (2 * Math.PI));
}

/** Pose between two consecutive physics states, for smooth rendering. alpha in 0..1. */
export function interpolateCar(prev: CarState, next: CarState, alpha: number): CarPose {
  return {
    x: prev.x + (next.x - prev.x) * alpha,
    y: prev.y + (next.y - prev.y) * alpha,
    heading: prev.heading + angleDelta(prev.heading, next.heading) * alpha,
    speed: prev.speed + (next.speed - prev.speed) * alpha,
    vx: prev.vx + (next.vx - prev.vx) * alpha,
    vy: prev.vy + (next.vy - prev.vy) * alpha,
    lateralSpeed: prev.lateralSpeed + (next.lateralSpeed - prev.lateralSpeed) * alpha,
    yawRate: prev.yawRate + (next.yawRate - prev.yawRate) * alpha,
    brake: prev.brake + (next.brake - prev.brake) * alpha,
    wheelSlipFront: prev.wheelSlip.front + (next.wheelSlip.front - prev.wheelSlip.front) * alpha,
    wheelSlipRear: prev.wheelSlip.rear + (next.wheelSlip.rear - prev.wheelSlip.rear) * alpha,
  };
}

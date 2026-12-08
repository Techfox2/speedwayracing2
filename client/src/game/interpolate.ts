import type { CarState } from "@game/shared";

export interface CarPose {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  readonly speed: number;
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
  };
}

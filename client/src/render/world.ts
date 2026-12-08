import { Vector3 } from "three";

/**
 * Coordinate mapping between the simulation and Three.js.
 * Simulation: 2D ground plane, x east, y north, heading counter-clockwise from +x.
 * Three.js:   Y is up, so sim (x, y) maps to (x, -y) on the X/Z plane; height goes to Y.
 * With this mapping, a Three.js rotation.y equal to the sim heading points local +X
 * along the heading, and local +Z is the car's right side.
 */
export function toWorld(x: number, y: number, height = 0, out = new Vector3()): Vector3 {
  return out.set(x, height, -y);
}

/** Unit forward vector in Three.js space for a sim heading. */
export function forwardVector(heading: number, out = new Vector3()): Vector3 {
  return out.set(Math.cos(heading), 0, -Math.sin(heading));
}

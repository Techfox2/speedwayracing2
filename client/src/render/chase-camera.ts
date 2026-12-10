import { type PerspectiveCamera, Vector3 } from "three";
import { forwardVector } from "./world.js";

const DISTANCE_BEHIND = 9;
const HEIGHT_ABOVE = 3.2;
const LOOK_AHEAD = 8;
const LOOK_HEIGHT = 1.1;
/** Higher = camera follows more tightly (1/s). */
const POSITION_STIFFNESS = 10;
const TARGET_STIFFNESS = 16;
/**
 * The camera leans with this share of the car's roll on the banking (the horizon tilts a
 * little, so the banking is felt), following it slowly so it never snaps or sways.
 */
const ROLL_SHARE = 0.35;
const ROLL_STIFFNESS = 3;
/**
 * In a slide or spin the camera looks along a blend of the car's heading and its direction
 * of travel (prompt 09): this share of the way to the travel direction at speed, fading
 * to the heading alone below `TRAVEL_FULL_SPEED` (a stopped car has no travel direction).
 */
const TRAVEL_SHARE = 0.6;
const TRAVEL_FULL_SPEED = 12;
/** How quickly the camera's heading follows, 1/s, and its fastest swing, rad/s. */
const HEADING_STIFFNESS = 5;
const MAX_HEADING_RATE = 2.5;

/** Wraps `b - a` into [-PI, PI). */
function angleDelta(a: number, b: number): number {
  const d = b - a;
  return d - 2 * Math.PI * Math.floor((d + Math.PI) / (2 * Math.PI));
}

/**
 * Where the camera should look from (a heading, rad), given the one it had: a damped,
 * rate-limited follow of a blend of the car's heading and travel direction. In normal
 * driving the two agree and the camera sits behind the car; in a spin it swings round
 * smoothly instead of whipping with the nose, and settles behind the car once it stops.
 */
export function cameraHeading(
  previous: number,
  heading: number,
  vx: number,
  vy: number,
  frameSeconds: number,
): number {
  const speed = Math.hypot(vx, vy);
  const travel = Math.atan2(vy, vx);
  const share = TRAVEL_SHARE * Math.min(1, speed / TRAVEL_FULL_SPEED);
  const target = heading + angleDelta(heading, travel) * share;
  const wanted = angleDelta(previous, target) * (1 - Math.exp(-HEADING_STIFFNESS * frameSeconds));
  const limit = MAX_HEADING_RATE * frameSeconds;
  return previous + Math.max(-limit, Math.min(limit, wanted));
}

/** Chase camera behind the car with light, frame-rate independent smoothing. */
export class ChaseCamera {
  private readonly position = new Vector3();
  private readonly target = new Vector3();
  private readonly forward = new Vector3();
  private readonly desired = new Vector3();
  private roll = 0;
  private heading = 0;
  private initialised = false;

  constructor(private readonly camera: PerspectiveCamera) {}

  /** The next update jumps straight behind the car (the track editor's preview). */
  reset(): void {
    this.initialised = false;
  }

  /**
   * `roll` is the car's roll on the ground, rad (positive: its right side is higher);
   * `vx`, `vy` its world velocity (physics axes), for the direction of travel.
   */
  update(
    carPosition: Vector3,
    heading: number,
    frameSeconds: number,
    roll = 0,
    vx = Math.cos(heading),
    vy = Math.sin(heading),
  ): void {
    this.heading = this.initialised
      ? cameraHeading(this.heading, heading, vx, vy, frameSeconds)
      : heading;
    forwardVector(this.heading, this.forward);
    this.desired
      .copy(carPosition)
      .addScaledVector(this.forward, -DISTANCE_BEHIND)
      .setY(carPosition.y + HEIGHT_ABOVE);
    const lookAt = carPosition.clone().addScaledVector(this.forward, LOOK_AHEAD);
    lookAt.y += LOOK_HEIGHT;
    if (!this.initialised) {
      this.position.copy(this.desired);
      this.target.copy(lookAt);
      this.roll = roll * ROLL_SHARE;
      this.initialised = true;
    } else {
      this.position.lerp(this.desired, 1 - Math.exp(-POSITION_STIFFNESS * frameSeconds));
      this.target.lerp(lookAt, 1 - Math.exp(-TARGET_STIFFNESS * frameSeconds));
      this.roll += (roll * ROLL_SHARE - this.roll) * (1 - Math.exp(-ROLL_STIFFNESS * frameSeconds));
    }
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.target);
    // Roll about the view axis: positive turns the camera's right side up, like the car.
    this.camera.rotateZ(this.roll);
  }
}

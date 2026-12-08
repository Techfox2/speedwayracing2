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

/** Chase camera behind the car with light, frame-rate independent smoothing. */
export class ChaseCamera {
  private readonly position = new Vector3();
  private readonly target = new Vector3();
  private readonly forward = new Vector3();
  private readonly desired = new Vector3();
  private roll = 0;
  private initialised = false;

  constructor(private readonly camera: PerspectiveCamera) {}

  /** `roll` is the car's roll on the ground, rad (positive: its right side is higher). */
  update(carPosition: Vector3, heading: number, frameSeconds: number, roll = 0): void {
    forwardVector(heading, this.forward);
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

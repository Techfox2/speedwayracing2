import { type PerspectiveCamera, Vector3 } from "three";
import { forwardVector } from "./world.js";

const DISTANCE_BEHIND = 9;
const HEIGHT_ABOVE = 3.2;
const LOOK_AHEAD = 8;
const LOOK_HEIGHT = 1.1;
/** Higher = camera follows more tightly (1/s). */
const POSITION_STIFFNESS = 10;
const TARGET_STIFFNESS = 16;

/** Chase camera behind the car with light, frame-rate independent smoothing. */
export class ChaseCamera {
  private readonly position = new Vector3();
  private readonly target = new Vector3();
  private readonly forward = new Vector3();
  private readonly desired = new Vector3();
  private initialised = false;

  constructor(private readonly camera: PerspectiveCamera) {}

  update(carPosition: Vector3, heading: number, frameSeconds: number): void {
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
      this.initialised = true;
    } else {
      this.position.lerp(this.desired, 1 - Math.exp(-POSITION_STIFFNESS * frameSeconds));
      this.target.lerp(lookAt, 1 - Math.exp(-TARGET_STIFFNESS * frameSeconds));
    }
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.target);
  }
}

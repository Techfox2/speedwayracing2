import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { PALETTE } from "./palette.js";

// Placeholder stock car made of boxes: original, simple, low-poly. Local axes:
// +X forward, +Y up, +Z right. Sizes in metres.
const BODY = { length: 4.6, height: 0.7, width: 1.9, ride: 0.35 };
const CABIN = { length: 2.1, height: 0.62, width: 1.55, offset: -0.35 };
const STRIPE = { length: 4.62, height: 0.08, width: 0.36 };
const SPOILER = { length: 0.35, height: 0.12, width: 1.8, post: 0.3 };
const WHEEL = { radius: 0.36, width: 0.32, segments: 8, axle: 1.45, track: 0.86 };

function material(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, flatShading: true, roughness: 0.6 });
}

function box(w: number, h: number, d: number, color: number): Mesh {
  return new Mesh(new BoxGeometry(w, h, d), material(color));
}

/**
 * Builds the placeholder car. Returns an outer group (position + heading) and the inner
 * `body` group (tilted for banking), so the two rotations stay independent.
 */
export function buildCarMesh(): { root: Group; body: Group } {
  const root = new Group();
  root.name = "car";
  const body = new Group();
  root.add(body);

  const hull = box(BODY.length, BODY.height, BODY.width, PALETTE.carBody);
  hull.position.y = BODY.ride + BODY.height / 2;
  body.add(hull);

  const cabin = box(CABIN.length, CABIN.height, CABIN.width, PALETTE.carCabin);
  cabin.position.set(CABIN.offset, BODY.ride + BODY.height + CABIN.height / 2, 0);
  body.add(cabin);

  const stripe = box(STRIPE.length, STRIPE.height, STRIPE.width, PALETTE.carStripe);
  stripe.position.y = BODY.ride + BODY.height + STRIPE.height / 2 - 0.02;
  body.add(stripe);

  const spoiler = box(SPOILER.length, SPOILER.height, SPOILER.width, PALETTE.carCabin);
  spoiler.position.set(
    -BODY.length / 2 + SPOILER.length / 2,
    BODY.ride + BODY.height + SPOILER.post,
    0,
  );
  body.add(spoiler);

  const wheelGeometry = new CylinderGeometry(
    WHEEL.radius,
    WHEEL.radius,
    WHEEL.width,
    WHEEL.segments,
  );
  wheelGeometry.rotateX(Math.PI / 2); // cylinder axis along Z (sideways)
  const tyre = material(PALETTE.tyre);
  for (const x of [WHEEL.axle, -WHEEL.axle]) {
    for (const z of [WHEEL.track, -WHEEL.track]) {
      const wheel = new Mesh(wheelGeometry, tyre);
      wheel.position.set(x, WHEEL.radius, z);
      body.add(wheel);
    }
  }
  return { root, body };
}

import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { PALETTE } from "./palette.js";

// Placeholder stock car made of boxes: original, simple, low-poly. Local axes:
// +X forward, +Y up, +Z right. Sizes in metres.
const BODY = { length: 4.6, height: 0.7, width: 1.9, ride: 0.35 };
const CABIN = { length: 2.1, height: 0.62, width: 1.55, offset: -0.35 };
const STRIPE = { length: 4.62, height: 0.08, width: 0.36 };
const SPOILER = { length: 0.35, height: 0.12, width: 1.8, post: 0.3 };
const WHEEL = { radius: 0.36, width: 0.32, segments: 8, axle: 1.45, track: 0.86 };
/** Number plates of AI cars: on the roof (seen from the chase camera) and on the tail. */
const ROOF_PLATE = { size: 1.1, lift: 0.01 };
const TAIL_PLATE = { size: 0.55 };
const PLATE_PIXELS = 128;

function material(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, flatShading: true, roughness: 0.6 });
}

function box(w: number, h: number, d: number, color: number): Mesh {
  return new Mesh(new BoxGeometry(w, h, d), material(color));
}

/** A square texture with the car number, drawn in code (no image files). */
function numberTexture(number: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = PLATE_PIXELS;
  canvas.height = PLATE_PIXELS;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = PALETTE.numberPlate;
    ctx.beginPath();
    ctx.arc(PLATE_PIXELS / 2, PLATE_PIXELS / 2, PLATE_PIXELS / 2 - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.numberText;
    ctx.font = `bold ${PLATE_PIXELS * 0.62}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(number), PLATE_PIXELS / 2, PLATE_PIXELS * 0.54);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function addNumberPlates(body: Group, number: number): void {
  const material = new MeshBasicMaterial({ map: numberTexture(number), transparent: true });
  const roof = new Mesh(new PlaneGeometry(ROOF_PLATE.size, ROOF_PLATE.size), material);
  // Flat on the roof, the top of the number pointing forward (+X).
  roof.rotateX(-Math.PI / 2);
  roof.rotateZ(-Math.PI / 2);
  roof.position.set(CABIN.offset, BODY.ride + BODY.height + CABIN.height + ROOF_PLATE.lift, 0);
  body.add(roof);
  const tail = new Mesh(new PlaneGeometry(TAIL_PLATE.size, TAIL_PLATE.size), material);
  // On the back of the hull, facing backwards (-X).
  tail.rotateY(-Math.PI / 2);
  tail.position.set(-BODY.length / 2 - 0.01, BODY.ride + BODY.height / 2, 0);
  body.add(tail);
}

/**
 * Builds the placeholder car in `color`, with number plates if `number` is given. Returns
 * an outer group (position + heading) and the inner `body` group (tilted for banking), so
 * the two rotations stay independent.
 */
export function buildCarMesh(
  color: number = PALETTE.carBody,
  number?: number,
): { root: Group; body: Group } {
  const root = new Group();
  root.name = "car";
  const body = new Group();
  root.add(body);

  const hull = box(BODY.length, BODY.height, BODY.width, color);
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
  if (number !== undefined) addNumberPlates(body, number);
  return { root, body };
}

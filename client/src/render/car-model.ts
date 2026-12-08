import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  LOD,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  type Texture,
} from "three";
import { bake, paintRanges } from "./bake.js";
import { type CarMotion, createCarMotion, updateCarMotion } from "./car-motion.js";
import { requireNode } from "./models.js";
import { PALETTE } from "./palette.js";
import type { QualityPreset } from "./quality.js";
import { blobShadowTexture, numberTexture } from "./textures.js";

/**
 * The stock car built from car_stock_01.glb: one model, many liveries (paint colour,
 * stripe colour, number), two levels of detail, steering and spinning wheels, visual body
 * roll and pitch, and brake lights. Material names are the contract with the generator
 * (assets/source/models/car_stock_01.py).
 */

export interface CarLivery {
  readonly paint: number;
  readonly stripe: number;
  /** Number on doors, roof and tail; undefined shows no number (the player's car). */
  readonly number: number | undefined;
  /** Colour of the ring round the number. */
  readonly numberRing: string;
}

const WHEELS = ["fl", "fr", "rl", "rr"] as const;
const FRONT_WHEELS = new Set(["fl", "fr"]);
/** Brake-light glow (emissive intensity) when off and when braking. */
const TAIL_GLOW = 0.35;
const BRAKE_GLOW = 4;
/** The blob shadow (Low preset) in metres. */
const BLOB = { length: 5.2, width: 2.6, lift: 0.04 };

interface LodTemplate {
  readonly body: BufferGeometry;
  readonly ranges: ReadonlyMap<string, readonly (readonly [number, number])[]>;
  readonly glass: BufferGeometry | undefined;
  readonly tail: BufferGeometry | undefined;
  readonly number: BufferGeometry | undefined;
  /** Wheel pivots (lod0 only): position, mesh rotation, and the shared wheel geometry. */
  readonly wheels: readonly { name: string; pivot: Object3D }[];
  readonly wheel: BufferGeometry | undefined;
}

const SEPARATE = new Set(["glass", "taillight", "number"]);

/** Shared geometry and materials for every car of a race. */
export class CarKit {
  private readonly lods: readonly LodTemplate[];
  private readonly bodyMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.15,
  });
  private readonly wheelMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    metalness: 0.1,
  });
  private readonly glassMaterial = new MeshStandardMaterial({
    color: 0x1e2a38,
    roughness: 0.08,
    metalness: 0.6,
  });
  private readonly shadowMaterial: MeshBasicMaterial | undefined;
  private readonly shadowGeometry: PlaneGeometry | undefined;
  private readonly owned: { dispose(): void }[] = [];

  constructor(
    model: Group,
    private readonly preset: QualityPreset,
  ) {
    this.lods = ["lod0", "lod1"].map((lod) => this.template(model, lod));
    this.owned.push(this.bodyMaterial, this.wheelMaterial, this.glassMaterial);
    if (!preset.shadows) {
      const texture = blobShadowTexture();
      this.shadowMaterial = new MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      this.shadowGeometry = new PlaneGeometry(BLOB.length, BLOB.width).rotateX(-Math.PI / 2);
      this.owned.push(texture, this.shadowMaterial, this.shadowGeometry);
    }
  }

  private template(model: Group, lod: string): LodTemplate {
    const root = requireNode(model, `car_${lod}`);
    const detailed = lod === "lod0";
    const isWheel = (mesh: Object3D) => {
      for (let n: Object3D | null = mesh; n && n !== root; n = n.parent) {
        if (/_wheel_[a-z]{2}$/.test(n.name)) return true;
      }
      return false;
    };
    const white = new Color(1, 1, 1);
    const body = bake(root, {
      // The far level keeps its glass and wheels in the body (fewer draw calls).
      include: (name, mesh) =>
        detailed ? !SEPARATE.has(name) && !isWheel(mesh) : name === "glass" || !SEPARATE.has(name),
      // Livery parts are baked white and repainted per car.
      colour: (name, material) => (name === "paint" || name === "stripe" ? white : material.color),
      ao: { height: 0.55, strength: 0.35 },
    });
    if (!body) throw new Error(`car_${lod} has no body`);
    const part = (name: string) => bake(root, { include: (n) => n === name, keepUvs: true });
    const wheels = WHEELS.map((w) => ({ name: w, pivot: requireNode(model, `${lod}_wheel_${w}`) }));
    let wheel: BufferGeometry | undefined;
    const first = wheels[0];
    if (detailed && first) wheel = bake(first.pivot)?.geometry;
    if (wheel) this.owned.push(wheel);
    const glass = part("glass")?.geometry;
    const tail = part("taillight")?.geometry;
    const number = part("number")?.geometry;
    for (const g of [body.geometry, glass, tail, number]) if (g) this.owned.push(g);
    return {
      body: body.geometry,
      ranges: body.ranges,
      glass: detailed ? glass : undefined,
      tail,
      number,
      wheels: detailed ? wheels : [],
      wheel,
    };
  }

  /** A new car in the given livery. `alwaysNear` keeps the detailed level (player). */
  create(livery: CarLivery, alwaysNear = false): CarVisual {
    return new CarVisual(this, livery, alwaysNear);
  }

  /** Builds the meshes of one level of detail for a car. */
  buildLevel(
    index: number,
    livery: CarLivery,
    perCar: PerCarMaterials,
  ): {
    group: Group;
    wheels: { name: string; steer: Group; spin: Group }[];
    geometries: BufferGeometry[];
  } {
    const t = this.lods[index];
    if (!t) throw new Error(`no car level ${index}`);
    const group = new Group();
    const geometries: BufferGeometry[] = [];
    // Body: shared positions and normals, own colours for the livery.
    const body = new BufferGeometry();
    body.setIndex(t.body.getIndex());
    body.setAttribute("position", t.body.getAttribute("position"));
    body.setAttribute("normal", t.body.getAttribute("normal"));
    const colours = (t.body.getAttribute("color").array as Float32Array).slice();
    paintRanges(colours, t.ranges.get("paint"), new Color(livery.paint));
    paintRanges(colours, t.ranges.get("stripe"), new Color(livery.stripe));
    body.setAttribute("color", new BufferAttribute(colours, 3));
    body.boundingSphere = t.body.boundingSphere;
    geometries.push(body);
    const shadows = this.preset.shadows;
    const add = (geometry: BufferGeometry | undefined, material: MeshStandardMaterial) => {
      if (!geometry) return;
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = shadows;
      group.add(mesh);
    };
    add(body, this.bodyMaterial);
    add(t.glass, this.glassMaterial);
    add(t.tail, perCar.tail);
    if (perCar.number) add(t.number, perCar.number);
    const wheels = t.wheels.map(({ name, pivot }) => {
      const steer = new Group();
      steer.position.copy(pivot.position);
      const spin = new Group();
      const mesh = new Mesh(t.wheel, this.wheelMaterial);
      mesh.quaternion.copy(pivot.quaternion);
      mesh.castShadow = shadows;
      spin.add(mesh);
      steer.add(spin);
      group.add(steer);
      return { name, steer, spin };
    });
    return { group, wheels, geometries };
  }

  /** The far level's geometry with white paint, for instanced parked cars. */
  parkedCarGeometry(): BufferGeometry | undefined {
    return this.lods[1]?.body;
  }

  blobShadow(): Mesh | undefined {
    if (!this.shadowGeometry || !this.shadowMaterial) return undefined;
    const mesh = new Mesh(this.shadowGeometry, this.shadowMaterial);
    mesh.position.y = BLOB.lift;
    mesh.renderOrder = 1;
    return mesh;
  }

  get detailDistance(): number {
    return this.preset.carDetailDistance;
  }

  dispose(): void {
    for (const item of this.owned) item.dispose();
  }
}

interface PerCarMaterials {
  readonly tail: MeshStandardMaterial;
  readonly number: MeshStandardMaterial | undefined;
}

/** One car in the scene: position, banking tilt, visual motion and its two levels. */
export class CarVisual {
  /** Positioned and turned by the renderer (heading). */
  readonly root = new Group();
  /** Tilted to the banked surface by the renderer. */
  readonly body = new Group();
  /** Visual roll and pitch on top of the banking. */
  private readonly suspension = new Group();
  private readonly motion: CarMotion = createCarMotion();
  private readonly wheels: { name: string; steer: Group; spin: Group }[] = [];
  private readonly materials: PerCarMaterials;
  private readonly geometries: BufferGeometry[] = [];
  private readonly textures: Texture[] = [];

  constructor(kit: CarKit, livery: CarLivery, alwaysNear: boolean) {
    this.root.name = "car";
    this.body.rotation.order = "YXZ";
    this.root.add(this.body);
    this.body.add(this.suspension);
    const tail = new MeshStandardMaterial({
      color: 0x7a1010,
      emissive: 0xff2a1a,
      emissiveIntensity: TAIL_GLOW,
      roughness: 0.4,
    });
    let number: MeshStandardMaterial | undefined;
    if (livery.number !== undefined) {
      const texture = numberTexture(livery.number, livery.numberRing);
      this.textures.push(texture);
      number = new MeshStandardMaterial({
        map: texture,
        alphaTest: 0.5,
        roughness: 0.5,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        side: DoubleSide,
      });
    }
    this.materials = { tail, number };
    const lod = new LOD();
    for (const [index, distance] of [
      [0, 0],
      [1, alwaysNear ? Number.POSITIVE_INFINITY : kit.detailDistance],
    ] as const) {
      if (index === 1 && alwaysNear) continue;
      const level = kit.buildLevel(index, livery, this.materials);
      this.geometries.push(...level.geometries);
      if (index === 0) this.wheels.push(...level.wheels);
      lod.addLevel(level.group, distance);
    }
    this.suspension.add(lod);
    const blob = kit.blobShadow();
    if (blob) this.body.add(blob);
  }

  /** Visual motion for this frame: wheels, steering, roll, pitch, brake lights. */
  animate(pose: { readonly speed: number; readonly heading: number }, dt: number): void {
    updateCarMotion(this.motion, pose, dt);
    const m = this.motion;
    for (const w of this.wheels) {
      w.spin.rotation.z = -m.wheelAngle;
      w.steer.rotation.y = FRONT_WHEELS.has(w.name) ? m.steer : 0;
    }
    this.suspension.rotation.set(m.roll, 0, m.pitch);
    this.materials.tail.emissiveIntensity = m.braking ? BRAKE_GLOW : TAIL_GLOW;
  }

  get braking(): boolean {
    return this.motion.braking;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const t of this.textures) t.dispose();
    this.materials.tail.dispose();
    this.materials.number?.dispose();
  }
}

/** Livery for a car: AI cars in the AI colours, the player in the player colour. */
export function liveryFor(paint: number, number: number | undefined): CarLivery {
  const c = new Color(paint);
  // Perceived brightness (on sRGB values) picks a stripe that stands out from the paint.
  const srgb = c.clone().convertLinearToSRGB();
  const light = 0.299 * srgb.r + 0.587 * srgb.g + 0.114 * srgb.b > 0.6;
  return {
    paint,
    stripe: number === undefined ? PALETTE.carStripePlayer : light ? 0x1f2a36 : PALETTE.carStripe,
    number,
    numberRing: light ? "#1f2a36" : "#f7f4ec",
  };
}

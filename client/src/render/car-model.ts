import type { GtMakeId } from "@game/shared";
import {
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LOD,
  Mesh,
  type MeshToonMaterial,
  MultiplyBlending,
  type Object3D,
  PlaneGeometry,
  type Texture,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { css, type Hex } from "../theme/colour.js";
import {
  aiLiveriesFor,
  CAR_PARTS,
  GT_WORKS_LIVERIES,
  LIGHT,
  type LiveryScheme,
  PLAYER_NUMBER,
  TINT_WHITE,
} from "../theme/tokens.js";
import { bake, paintRanges } from "./bake.js";
import {
  type CarMotion,
  type CarShape,
  carShape,
  createCarMotion,
  type MotionPose,
  updateCarMotion,
} from "./car-motion.js";
import { CELLS, type Cell, cellUv, numberCell, SPONSORS } from "./decals.js";
import { requireNode } from "./models.js";
import { DEFAULT_PLAYER_STYLE, PLAYER_PLATE_CELL, type PlayerStyle } from "./player-look.js";
import type { QualityPreset } from "./quality.js";
import { tag, toonMaterial, unlitMaterial, withHull } from "./toon.js";

/**
 * A car class's car built from its model (car_stock_01.glb, or car_open_01.glb for SRL Open):
 * one model, many liveries (main and second colour, number, sponsors), two levels of detail,
 * steering and spinning wheels, visual body roll and pitch, and brake lights. Material names
 * are the contract with the generators (assets/source/models/car_stock_01.py and
 * car_open_01.py).
 *
 * Draw calls per detailed car: body (paint, glass and every decal, outlined), tail lights,
 * four wheels. The far level: body with wheels, tail lights.
 */

export interface CarLivery {
  readonly scheme: LiveryScheme;
  /** Race number as printed ("00", "7"). */
  readonly number: string;
  readonly hoodSponsor: number;
  readonly sideSponsor: number;
  readonly contingency: number;
  /**
   * The player's car (prompt 21 part B): the yellow 00 plate on the roof (stock, GT) or rear
   * wing (open), drawn in the player's own atlas copy.
   */
  readonly plate?: boolean;
  /** Helmet shell and trim (the player's design); undefined keeps the car's own helmet. */
  readonly helmet?: { readonly shell: number; readonly trim: number } | undefined;
}

const WHEELS = ["fl", "fr", "rl", "rr"] as const;
const FRONT_WHEELS = new Set(["fl", "fr"]);
/** Brake-light glow (emissive intensity) when off and when braking. */
const TAIL_GLOW = 0.25;
const BRAKE_GLOW = 2.2;
/** The blob shadow's height above the ground (Low preset), m; its size is per class. */
const BLOB_LIFT = 0.04;

/** Livery parts painted per car. */
const LIVERY_PARTS = new Set(["paint", "stripe"]);
/**
 * The driver's helmet (prompt 21 part B): kept as ranges so the player's design can paint it.
 * Other cars keep their own helmet: the open car's second colour, the GT car's light shell.
 */
const HELMET_PARTS = new Set(["helmet", "helmet_trim"]);
/** Slots that carry the player's yellow plate in place of the number. */
const PLATE_SLOTS = new Set(["decal_number_roof", "decal_number_wing"]);

interface LodTemplate {
  /** Body with its outline hull, then the decals (no hull). Shared attributes for every car. */
  readonly body: BufferGeometry;
  readonly ranges: ReadonlyMap<string, readonly (readonly [number, number])[]>;
  /** Vertex count of the solid part (the hull copy follows it). */
  readonly solidCount: number;
  readonly tail: BufferGeometry | undefined;
  /** Each detailed wheel's pivot and geometry (front and rear can differ in width). */
  readonly wheels: readonly { name: string; pivot: Object3D; geometry: BufferGeometry }[];
}

/**
 * Livery for car `index` of a race: the player's scheme, or the AI schemes of the car class
 * (id = series id) in grid order. An SRL GT car of `make` can wear its make's works scheme
 * (`works`, prompt 17). The player's car wears `style` (the garage, prompt 21 part B) with
 * its yellow plate; an AI car never wears the main colour `avoid` (the player's paint).
 */
export function liveryFor(
  index: number,
  player: boolean,
  number?: string,
  carClass = "stock",
  make?: string,
  works = false,
  style?: PlayerStyle,
  avoid?: Hex,
): CarLivery {
  if (player) {
    const look = style ?? DEFAULT_PLAYER_STYLE;
    return {
      scheme: look.scheme,
      number: number ?? PLAYER_NUMBER,
      hoodSponsor: look.sponsor,
      sideSponsor: style ? look.sponsor : (look.sponsor + 9) % SPONSORS.length,
      contingency: index % 2,
      plate: true,
      helmet: look.helmet,
    };
  }
  const schemes = aiLiveriesFor(carClass);
  const worksScheme = works && make !== undefined ? GT_WORKS_LIVERIES[make] : undefined;
  const scheme =
    worksScheme !== undefined && worksScheme.main !== avoid
      ? worksScheme
      : avoidPlayerScheme(schemes, index, avoid);
  const hood = (index * 3 + 2) % SPONSORS.length;
  return {
    scheme,
    number: number ?? String(index + 1),
    hoodSponsor: hood,
    sideSponsor: (hood + 9) % SPONSORS.length,
    contingency: index % 2,
  };
}

/**
 * The AI scheme for grid index `index`, skipping any scheme whose main colour is `avoid` (the
 * player's paint): the next scheme in the list takes its place, so no AI car looks like the
 * player's. Two AI cars can then share a scheme; their numbers still tell them apart.
 */
export function avoidPlayerScheme(
  schemes: readonly LiveryScheme[],
  index: number,
  avoid?: Hex,
): LiveryScheme {
  for (let k = 0; k < schemes.length; k++) {
    const scheme = schemes[(index + k) % schemes.length];
    if (scheme && scheme.main !== avoid) return scheme;
  }
  return schemes[0] ?? AI_FALLBACK;
}

/** Never used in practice (every class has schemes): an ink car with a light number. */
const AI_FALLBACK: LiveryScheme = {
  name: "Ink",
  main: CAR_PARTS.trim,
  second: CAR_PARTS.rim,
  number: CAR_PARTS.rim,
};

/** Atlas cell and tint for each decal slot of a livery (`make`: an SRL GT car's make). */
export function decalFor(
  slot: string,
  livery: CarLivery,
  carClass: string,
  make: GtMakeId | undefined,
): { cell: Cell; tint: number } {
  const white = TINT_WHITE;
  if (make !== undefined) {
    // SRL GT (prompt 17): the make's own lamps, mouth, vents and mark, and the GT badge.
    if (slot.startsWith("decal_lamp_")) return { cell: CELLS.gtLamp(make), tint: white };
    if (slot === "decal_grille") return { cell: CELLS.gtGrille(make), tint: white };
    if (slot.startsWith("decal_vent_")) return { cell: CELLS.gtVent(make), tint: white };
    if (slot.startsWith("decal_make_")) return { cell: CELLS.gtBadge(make), tint: white };
    if (slot.startsWith("decal_badge_")) return { cell: CELLS.badgeGt, tint: white };
    if (slot === "decal_banner") return { cell: CELLS.banner(1), tint: white };
    // The cabin behind the open side windows: a dark, flat inside (no outline: it is a decal).
    if (slot === "decal_cabin") return { cell: CELLS.white, tint: CAR_PARTS.under };
  }
  if (livery.plate === true && PLATE_SLOTS.has(slot))
    return { cell: PLAYER_PLATE_CELL, tint: white };
  if (slot.startsWith("decal_number_"))
    return { cell: numberCell(livery.number), tint: livery.scheme.number };
  if (slot === "decal_swoosh_l") return { cell: CELLS.swoosh("l"), tint: livery.scheme.second };
  if (slot === "decal_swoosh_r") return { cell: CELLS.swoosh("r"), tint: livery.scheme.second };
  if (slot === "decal_sponsor_hood" || slot === "decal_sponsor_front")
    return { cell: CELLS.sponsor(livery.hoodSponsor), tint: white };
  if (slot.startsWith("decal_sponsor_"))
    return { cell: CELLS.sponsor(livery.sideSponsor), tint: white };
  if (slot.startsWith("decal_cont_"))
    return { cell: CELLS.contingency(livery.contingency), tint: white };
  if (slot.startsWith("decal_badge_"))
    return { cell: carClass === "open" ? CELLS.badgeOpen : CELLS.badgeStock, tint: white };
  if (slot === "decal_banner") return { cell: CELLS.banner(0), tint: white };
  if (slot === "decal_nose") return { cell: CELLS.nose, tint: white };
  if (slot === "decal_tail") return { cell: CELLS.tail, tint: white };
  if (slot === "decal_tyre") return { cell: CELLS.tyre, tint: white };
  return { cell: CELLS.white, tint: white };
}

/** Points every vertex of `geometry` at the atlas's white cell (plain painted faces). */
function whiteUvs(geometry: BufferGeometry): void {
  const { u0, v0, u1, v1 } = cellUv(CELLS.white);
  const count = geometry.getAttribute("position").count;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) uv.set([(u0 + u1) / 2, (v0 + v1) / 2], i * 2);
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
}

/** Maps a vertex range's UVs (0..1 on the slot) into an atlas cell. */
function mapRange(
  uv: Float32Array,
  source: ArrayLike<number>,
  range: readonly [number, number],
  cell: Cell,
) {
  const { u0, v0, u1, v1 } = cellUv(cell);
  const [start, count] = range;
  for (let i = start; i < start + count; i++) {
    uv[i * 2] = u0 + (u1 - u0) * (source[i * 2] ?? 0);
    uv[i * 2 + 1] = v0 + (v1 - v0) * (source[i * 2 + 1] ?? 0);
  }
}

/** Adds the outline attributes (all zero) to a decal geometry so it can join a hull mesh. */
function noOutline(geometry: BufferGeometry): BufferGeometry {
  const n = geometry.getAttribute("position").count;
  geometry.setAttribute("outlineFlag", new BufferAttribute(new Float32Array(n), 1));
  geometry.setAttribute("outlineNormal", new BufferAttribute(new Float32Array(n * 3), 3));
  return geometry;
}

/** Solid part with its hull, then the decals appended (decals get no outline). */
function hullThenDecals(solid: BufferGeometry, decals: BufferGeometry | undefined): BufferGeometry {
  whiteUvs(solid);
  const hulled = withHull(solid);
  if (!decals) return hulled;
  const merged = mergeGeometries([hulled, noOutline(decals)], false);
  if (!merged) throw new Error("could not merge the car's decals");
  merged.userData.hull = true;
  merged.computeBoundingSphere();
  return merged;
}

/** The decal slots' ranges in a merged geometry, shifted by `offset` vertices. */
function shiftRanges(
  ranges: ReadonlyMap<string, readonly (readonly [number, number])[]>,
  offset: number,
): Map<string, (readonly [number, number])[]> {
  const out = new Map<string, (readonly [number, number])[]>();
  for (const [name, list] of ranges)
    out.set(
      name,
      list.map(([s, c]) => [s + offset, c] as const),
    );
  return out;
}

/** Shared geometry and materials for every car of a race. */
export class CarKit {
  private readonly lods: readonly LodTemplate[];
  /** Body, glass, decals and wheels: one outlined toon material on the decal atlas. */
  readonly bodyMaterial: MeshToonMaterial;
  private readonly shadowMaterial;
  private readonly shadowGeometry: PlaneGeometry | undefined;
  private readonly owned: { dispose(): void }[] = [];
  /** Drawn size of this class (wheels, blob shadow). */
  readonly shape: CarShape;

  constructor(
    model: Group,
    private readonly preset: QualityPreset,
    atlas: Texture,
    /** Car class (id = series id): picks the decal badge and the drawn size. */
    readonly carClass = "stock",
    /** SRL GT (prompt 17): the make, whose lamps, mouth, vents and mark the decals show. */
    readonly make?: GtMakeId,
  ) {
    this.shape = carShape(carClass, make);
    this.bodyMaterial = toonMaterial({
      vertexColors: true,
      map: atlas,
      alphaTest: 0.5,
      outline: true,
    });
    this.owned.push(this.bodyMaterial);
    this.lods = ["lod0", "lod1"].map((lod) => this.template(model, lod));
    if (!preset.shadows) {
      const texture = blobShadowTexture();
      this.shadowMaterial = unlitMaterial({
        map: texture,
        transparent: true,
        premultipliedAlpha: true,
        blending: MultiplyBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      this.shadowGeometry = new PlaneGeometry(
        this.shape.blob.length,
        this.shape.blob.width,
      ).rotateX(-Math.PI / 2);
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
    const isDecal = (name: string) => name.startsWith("decal_");
    const white = new Color(1, 1, 1);
    // The far level keeps its wheels in the body (fewer draw calls).
    const solid = bake(root, {
      include: (name, mesh) =>
        !isDecal(name) && name !== "taillight" && (!detailed || !isWheel(mesh)),
      colour: (name, material) => (LIVERY_PARTS.has(name) ? white : material.color),
    });
    if (!solid) throw new Error(`car_${lod} has no body`);
    const decals = bake(root, {
      include: (name, mesh) => isDecal(name) && name !== "decal_tyre" && !isWheel(mesh),
      colour: () => white,
      keepUvs: true,
    });
    const solidCount = solid.geometry.getAttribute("position").count;
    const body = hullThenDecals(solid.geometry, decals?.geometry);
    // Livery ranges in the solid part, repeated on its hull copy (for "local" outlines).
    const ranges = new Map<string, (readonly [number, number])[]>();
    for (const [name, list] of solid.ranges) {
      if (!LIVERY_PARTS.has(name) && !HELMET_PARTS.has(name)) continue;
      ranges.set(name, [...list, ...list.map(([s, c]) => [s + solidCount, c] as const)]);
    }
    if (decals)
      for (const [name, list] of shiftRanges(decals.ranges, solidCount * 2)) ranges.set(name, list);
    body.userData.decalUvs = (body.getAttribute("uv").array as Float32Array).slice();
    solid.geometry.dispose();
    decals?.geometry.dispose();
    this.owned.push(body);

    const tail = bake(root, { include: (n) => n === "taillight" })?.geometry;
    if (tail) this.owned.push(tail);
    // One wheel geometry per axle (the left wheel's; the right one is the same mesh turned).
    const wheels: { name: string; pivot: Object3D; geometry: BufferGeometry }[] = [];
    if (detailed) {
      const perAxle = new Map<string, BufferGeometry | undefined>();
      for (const w of WHEELS) {
        const pivot = requireNode(model, `${lod}_wheel_${w}`);
        const axle = w.charAt(0);
        if (!perAxle.has(axle)) {
          const geometry = this.wheelGeometry(pivot);
          if (geometry) this.owned.push(geometry);
          perAxle.set(axle, geometry);
        }
        const geometry = perAxle.get(axle);
        if (geometry) wheels.push({ name: w, pivot, geometry });
      }
    }
    return { body, ranges, solidCount, tail, wheels };
  }

  /** Tyre and rim with the sidewall lettering mapped into the atlas. */
  private wheelGeometry(pivot: Object3D): BufferGeometry | undefined {
    const solid = bake(pivot, { include: (n) => n !== "decal_tyre" });
    const ring = bake(pivot, { include: (n) => n === "decal_tyre", keepUvs: true });
    if (!solid) return undefined;
    if (ring) {
      const uv = ring.geometry.getAttribute("uv").array as Float32Array;
      const source = uv.slice();
      mapRange(uv, source, [0, ring.geometry.getAttribute("position").count], CELLS.tyre);
    }
    const geometry = hullThenDecals(solid.geometry, ring?.geometry);
    solid.geometry.dispose();
    ring?.geometry.dispose();
    return geometry;
  }

  /** The body material on the player's own atlas copy (prompt 21 part B), and that atlas. */
  private playerMaterial: { atlas: Texture; material: MeshToonMaterial } | undefined;

  /**
   * The body material on `atlas` (the kit's own when undefined). One other atlas at a time:
   * the player's; a new one replaces (and frees) the last.
   */
  materialFor(atlas: Texture | undefined): MeshToonMaterial {
    if (!atlas) return this.bodyMaterial;
    if (this.playerMaterial?.atlas === atlas) return this.playerMaterial.material;
    this.playerMaterial?.material.dispose();
    const material = toonMaterial({
      vertexColors: true,
      map: atlas,
      alphaTest: 0.5,
      outline: true,
    });
    this.playerMaterial = { atlas, material };
    return material;
  }

  /**
   * A new car in the given livery. `alwaysNear` keeps the detailed level (player); `atlas` is
   * the player's own copy of the decal atlas.
   */
  create(livery: CarLivery, alwaysNear = false, atlas?: Texture): CarVisual {
    return new CarVisual(this, livery, alwaysNear, this.materialFor(atlas));
  }

  /** Builds the meshes of one level of detail for a car. */
  buildLevel(
    index: number,
    livery: CarLivery,
    tailMaterial: MeshToonMaterial,
    bodyMaterial: MeshToonMaterial = this.bodyMaterial,
  ): {
    group: Group;
    wheels: { name: string; steer: Group; spin: Group }[];
    geometries: BufferGeometry[];
  } {
    const t = this.lods[index];
    if (!t) throw new Error(`no car level ${index}`);
    const group = new Group();
    // Body: shared positions, normals and outline data; own colours and decal UVs.
    const body = t.body.clone();
    for (const name of Object.keys(t.body.attributes)) {
      if (name !== "color" && name !== "uv") body.setAttribute(name, t.body.getAttribute(name));
    }
    body.setIndex(t.body.getIndex());
    const colours = (t.body.getAttribute("color").array as Float32Array).slice();
    paintRanges(colours, t.ranges.get("paint"), new Color(livery.scheme.main));
    paintRanges(colours, t.ranges.get("stripe"), new Color(livery.scheme.second));
    // The helmet: the player's design, else the open car's second colour (as before prompt
    // 21), else the model's own colour (the GT car's light shell).
    const helmet =
      livery.helmet ??
      (this.carClass === "open"
        ? { shell: livery.scheme.second, trim: livery.scheme.second }
        : undefined);
    if (helmet) {
      paintRanges(colours, t.ranges.get("helmet"), new Color(helmet.shell));
      paintRanges(colours, t.ranges.get("helmet_trim"), new Color(helmet.trim));
    }
    const uv = (t.body.getAttribute("uv").array as Float32Array).slice();
    const source = t.body.userData.decalUvs as Float32Array;
    for (const [name, list] of t.ranges) {
      if (!name.startsWith("decal_")) continue;
      const { cell, tint } = decalFor(name, livery, this.carClass, this.make);
      for (const range of list) {
        mapRange(uv, source, range, cell);
        paintRanges(colours, [range], new Color(tint));
      }
    }
    body.setAttribute("color", new BufferAttribute(colours, 3));
    body.setAttribute("uv", new BufferAttribute(uv, 2));
    body.userData.hull = true;
    const shadows = this.preset.shadows;
    const add = (
      geometry: BufferGeometry | undefined,
      material: MeshToonMaterial,
      category: "object" | "decal",
    ) => {
      if (!geometry) return;
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = shadows;
      tag(mesh, category);
      group.add(mesh);
    };
    add(body, bodyMaterial, "object");
    add(t.tail, tailMaterial, "decal");
    const wheels = t.wheels.map(({ name, pivot, geometry }) => {
      const steer = new Group();
      steer.position.copy(pivot.position);
      const spin = new Group();
      const mesh = new Mesh(geometry, bodyMaterial);
      mesh.quaternion.copy(pivot.quaternion);
      mesh.castShadow = shadows;
      tag(mesh, "object");
      spin.add(mesh);
      steer.add(spin);
      group.add(steer);
      return { name, steer, spin };
    });
    return { group, wheels, geometries: [body] };
  }

  /** The far level's body (paint white, no decals), for instanced parked cars. */
  parkedCarGeometry(): BufferGeometry | undefined {
    const t = this.lods[1];
    if (!t) return undefined;
    const g = t.body.clone();
    const total = t.solidCount * 2;
    g.setDrawRange(0, Number.POSITIVE_INFINITY);
    // Only the solid part and its hull: drop the decal triangles from the index.
    const index = t.body.getIndex();
    if (index) {
      const kept = Array.from(index.array as ArrayLike<number>).filter((_, k, arr) => {
        const tri = Math.floor(k / 3) * 3;
        return (arr[tri] ?? 0) < total;
      });
      g.setIndex(kept);
    }
    g.userData.hull = true;
    return g;
  }

  blobShadow(): Mesh | undefined {
    if (!this.shadowGeometry || !this.shadowMaterial) return undefined;
    const mesh = new Mesh(this.shadowGeometry, this.shadowMaterial);
    mesh.position.y = BLOB_LIFT;
    mesh.renderOrder = 1;
    tag(mesh, "fx");
    return mesh;
  }

  get detailDistance(): number {
    return this.preset.carDetailDistance;
  }

  dispose(): void {
    for (const item of this.owned) item.dispose();
    this.playerMaterial?.material.dispose();
  }
}

/**
 * The cheap car shadow on Low: a hard-edged ellipse multiplied over the ground by the same
 * factor a cast shadow gives (LIGHT.shadowLevel, tinted by the ambient), so Low and High
 * shadows read alike.
 */
function blobShadowTexture(): CanvasTexture {
  const w = 64;
  const h = 128;
  const canvas =
    typeof document !== "undefined" ? document.createElement("canvas") : ({} as HTMLCanvasElement);
  canvas.width = w;
  canvas.height = h;
  const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  if (ctx) {
    ctx.fillStyle = css(TINT_WHITE);
    ctx.fillRect(0, 0, w, h);
    const ambient = new Color(LIGHT.ambient);
    const lum = 0.2126 * ambient.r + 0.7152 * ambient.g + 0.0722 * ambient.b;
    const factor = ambient.multiplyScalar(LIGHT.shadowLevel / lum).convertLinearToSRGB();
    ctx.fillStyle = `#${factor.getHexString()}`;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, w / 2 - 2, h / 2 - 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  return texture;
}

/** One car in the scene: position, banking tilt, visual motion and its two levels. */
export class CarVisual {
  /** Positioned and turned by the renderer (heading). */
  readonly root = new Group();
  /** Tilted to the banked surface by the renderer. */
  readonly body = new Group();
  /** Visual roll and pitch on top of the banking. */
  private readonly suspension = new Group();
  private readonly motion: CarMotion;
  private readonly wheels: { name: string; steer: Group; spin: Group }[] = [];
  private readonly tail: MeshToonMaterial;
  private readonly geometries: BufferGeometry[] = [];
  /** This car's drawn size (its class's, or its make's in SRL GT). */
  readonly shape: CarShape;

  constructor(
    kit: CarKit,
    /** The livery it was built in (tests read it). */
    readonly livery: CarLivery,
    alwaysNear: boolean,
    bodyMaterial: MeshToonMaterial = kit.bodyMaterial,
  ) {
    this.shape = kit.shape;
    this.motion = createCarMotion(kit.shape.tyreRadius);
    this.root.name = "car";
    this.body.rotation.order = "YXZ";
    this.root.add(this.body);
    this.body.add(this.suspension);
    this.tail = toonMaterial({
      color: CAR_PARTS.tailLight,
      emissive: CAR_PARTS.tailGlow,
      emissiveIntensity: TAIL_GLOW,
    });
    const lod = new LOD();
    for (const [index, distance] of [
      [0, 0],
      [1, alwaysNear ? Number.POSITIVE_INFINITY : kit.detailDistance],
    ] as const) {
      if (index === 1 && alwaysNear) continue;
      const level = kit.buildLevel(index, livery, this.tail, bodyMaterial);
      this.geometries.push(...level.geometries);
      if (index === 0) this.wheels.push(...level.wheels);
      lod.addLevel(level.group, distance);
    }
    this.suspension.add(lod);
    const blob = kit.blobShadow();
    if (blob) this.body.add(blob);
  }

  /** Visual motion for this frame: wheels, steering, roll, pitch, brake lights. */
  animate(pose: MotionPose, dt: number): void {
    updateCarMotion(this.motion, pose, dt);
    const m = this.motion;
    for (const w of this.wheels) {
      const front = FRONT_WHEELS.has(w.name);
      w.spin.rotation.z = -(front ? m.wheelAngle : m.rearWheelAngle);
      w.steer.rotation.y = front ? m.steer : 0;
    }
    this.suspension.rotation.set(m.roll, 0, m.pitch);
    this.tail.emissiveIntensity = m.braking ? BRAKE_GLOW : TAIL_GLOW;
  }

  get braking(): boolean {
    return this.motion.braking;
  }

  /** Wheel tread speeds (front, rear axle; m/s) and the brake lights, for tests. */
  wheelRolls(): { readonly front: number; readonly rear: number; readonly braking: boolean } {
    const m = this.motion;
    return { front: m.frontRoll, rear: m.rearRoll, braking: m.braking };
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.tail.dispose();
  }
}

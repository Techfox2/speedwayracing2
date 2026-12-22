/**
 * The 3D stage behind every menu (prompt 22): the academy's pit garage in the game's
 * cel-shaded look, open at the back onto a sunny pit lane, with the player's own car on the
 * stand (their paint, pattern and number) and a helmet in their design beside it. It is one
 * scene that stays loaded; a page only moves the camera (./stage-shots.ts) and says which cars
 * stand there: the player's car, or a line-up side by side (the series, the makes).
 *
 * The room is one mesh of flat-coloured blocks, plus a few of the venue's own props outside,
 * so the whole stage costs far less than a race on every graphics preset.
 */
import {
  AmbientLight,
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  Float32BufferAttribute,
  Fog,
  Group,
  Matrix4,
  Mesh,
  type MeshToonMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  SphereGeometry,
  type Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CAR_PARTS, ENV, ENVIRONMENTS, LIGHT, STAGE, SWATCH } from "../theme/tokens.js";
import { disposeTree } from "./bake.js";
import { type CarVisual, liveryFor } from "./car-model.js";
import type { KitCache } from "./kit-cache.js";
import type { GameModels } from "./models.js";
import type { PlayerStyle } from "./player-look.js";
import type { QualityPreset } from "./quality.js";
import {
  BILLBOARD_ATLAS_COLUMNS,
  BILLBOARD_ATLAS_ROWS,
  billboardAtlasTexture,
  type SignageStyle,
} from "./signage.js";
import { buildSkyDome } from "./sky.js";
import {
  blendShots,
  inColumn,
  lineUp,
  MOVE_SECONDS,
  moveEase,
  SHOTS,
  type Shot,
  type ShotName,
  shotDistance,
} from "./stage-shots.js";
import { lightIntensities, tag, toonMaterial, withHull } from "./toon.js";
import { atlasCell, PropBatch } from "./venue.js";

/** A car of the stage: its class, its make in SRL GT, and the player's look on it. */
export interface StageCar {
  readonly carClass: string;
  readonly make: string | undefined;
  readonly style: PlayerStyle;
}

/** The garage's size, m: half its width, its height, the back wall and the open front. */
const HALF_WIDTH = 14;
const HEIGHT = 6.4;
const BACK = -7;
/** The garage door in the back wall, from left to right, and its height. */
const DOOR = { left: -4.6, right: 11.4, height: 4.5 } as const;
const STAND_RADIUS = 3.4;
const STAND_HEIGHT = 0.08;
const SKY_RADIUS = 260;
/** Where the helmet stands (the camera's `helmet` shot looks here). */
const HELMET = { x: 5.4, y: 1.3, z: 1.2 } as const;
/** The camera sways this much round its shot, degrees, over this many seconds. */
const SWAY_DEGREES = 2.2;
const SWAY_SECONDS = 14;
/** The focused car of a line-up drives forward this far, m, this quickly (1/s). */
const DRIVE_FORWARD = 2.4;
const DRIVE_STIFFNESS = 6;

/** Collects flat-coloured solids and merges them into one outlined mesh. */
class Blocks {
  private readonly parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, colour: number, matrix: Matrix4): this {
    geometry.applyMatrix4(matrix);
    geometry.deleteAttribute("uv");
    const c = new Color(colour);
    const n = geometry.getAttribute("position").count;
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colours.set([c.r, c.g, c.b], i * 3);
    geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
    this.parts.push(geometry);
    return this;
  }

  /** A box by its centre on the floor plan and the height of its underside. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, colour: number): this {
    return this.add(
      new BoxGeometry(w, h, d),
      colour,
      new Matrix4().makeTranslation(x, y + h / 2, z),
    );
  }

  /** A slanted block on a wall: the UI's shape, `slant` m further right at the top. */
  slanted(w: number, h: number, x: number, y: number, z: number, slant: number, c: number): this {
    const shear = new Matrix4().makeShear(0, 0, slant / h, 0, 0, 0);
    return this.add(
      new BoxGeometry(w, h, 0.06),
      c,
      new Matrix4().makeTranslation(x, y + h / 2, z).multiply(shear),
    );
  }

  cylinder(r: number, h: number, x: number, y: number, z: number, colour: number, sides = 20) {
    return this.add(
      new CylinderGeometry(r, r, h, sides),
      colour,
      new Matrix4().makeTranslation(x, y + h / 2, z),
    );
  }

  build(outlined: boolean, material: MeshToonMaterial): Mesh {
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error("could not merge the stage's blocks");
    for (const p of this.parts) p.dispose();
    const geometry = outlined ? withHull(merged) : merged;
    if (outlined) merged.dispose();
    return tag(new Mesh(geometry, material), outlined ? "object" : "ground");
  }
}

/** The garage's walls, floor and equipment. */
function buildRoom(): { floor: Blocks; walls: Blocks } {
  const floor = new Blocks();
  floor.box(HALF_WIDTH * 2, 0.2, 30, 0, -0.2, 8, STAGE.floor);
  // Big floor tiles, and the painted bay the car stands in.
  for (let x = -3; x <= 3; x++)
    for (let z = -1; z <= 4; z++)
      if ((x + z) % 2 === 0) floor.box(4, 0.012, 4, x * 4, 0, z * 4, STAGE.floorTile);
  for (const x of [-5.4, 5.4]) floor.box(0.14, 0.022, 11, x, 0, 0, STAGE.line);
  floor.box(10.94, 0.022, 0.14, 0, 0, 5.5, STAGE.line);
  // Outside: the pit lane, its line, and the track beyond the pit wall.
  floor.box(160, 0.1, 13, 0, -0.14, BACK - 6.5, ENV.pitRoad);
  floor.box(160, 0.11, 0.2, 0, -0.14, BACK - 7, ENV.paint);
  floor.box(160, 0.1, 18, 0, -0.14, BACK - 22.5, ENV.asphalt);
  floor.box(400, 0.1, 160, 0, -0.2, BACK - 90, ENVIRONMENTS.parkland.ground);

  const w = new Blocks();
  const leftWidth = HALF_WIDTH + DOOR.left;
  const rightWidth = HALF_WIDTH - DOOR.right;
  const doorWidth = DOOR.right - DOOR.left;
  const wall = (width: number, x: number) => {
    w.box(width, HEIGHT, 0.4, x, 0, BACK, STAGE.wall);
    w.box(width, 1.1, 0.5, x, 0, BACK, STAGE.wallLow);
  };
  wall(leftWidth, -HALF_WIDTH + leftWidth / 2);
  wall(rightWidth, HALF_WIDTH - rightWidth / 2);
  w.box(doorWidth, HEIGHT - DOOR.height, 0.4, 0, DOOR.height, BACK, STAGE.wall);
  // The lintel's middle is the door's.
  w.box(doorWidth + 0.5, 0.35, 0.7, (DOOR.left + DOOR.right) / 2, DOOR.height, BACK, STAGE.frame);
  for (const x of [DOOR.left, DOOR.right]) w.box(0.35, DOOR.height, 0.7, x, 0, BACK, STAGE.frame);
  for (const side of [-1, 1]) {
    const x = side * HALF_WIDTH;
    w.box(0.4, HEIGHT, 26, x, 0, BACK + 13, STAGE.wall);
    w.box(0.5, 1.1, 26, x, 0, BACK + 13, STAGE.wallLow);
    for (const z of [-3, 3, 9]) w.box(0.6, HEIGHT, 0.4, x, 0, z, STAGE.frame);
  }
  // The academy's slanted stripes on the back wall.
  w.slanted(0.9, 3.6, -11.6, 1.8, BACK + 0.24, 0.9, STAGE.stripeA);
  w.slanted(0.9, 3.6, -10.3, 1.8, BACK + 0.24, 0.9, STAGE.stripeB);
  w.slanted(0.5, 3.6, -9.25, 1.8, BACK + 0.24, 0.9, STAGE.stripeA);
  // Roof beams with their lamps.
  for (const z of [-4, 1.5, 7]) {
    w.box(HALF_WIDTH * 2, 0.3, 0.3, 0, HEIGHT - 0.3, z, STAGE.frame);
    for (const x of [-7.5, 0, 7.5]) w.box(4, 0.14, 0.5, x, HEIGHT - 0.55, z, STAGE.lamp);
  }
  // The stand.
  w.cylinder(STAND_RADIUS + 0.14, STAND_HEIGHT * 0.7, 0, 0, 0, STAGE.standRim, 56);
  w.cylinder(STAND_RADIUS, STAND_HEIGHT, 0, 0, 0, STAGE.stand, 56);

  // Tool cabinets, tyre stacks, crates and the pit cart, along the walls.
  const cabinet = (x: number, z: number, colour: number) => {
    w.box(1.5, 1.05, 0.7, x, 0.12, z, colour);
    w.box(1.6, 0.08, 0.8, x, 1.17, z, STAGE.cabinetTop);
    for (let i = 0; i < 3; i++) w.box(1.3, 0.06, 0.04, x, 0.38 + i * 0.28, z + 0.36, STAGE.drawer);
  };
  cabinet(-7.4, -6.2, STAGE.cabinet);
  cabinet(-5.8, -6.2, STAGE.cabinet);
  cabinet(12.7, -5.9, STAGE.crate);
  const tyres = (x: number, z: number, count: number) => {
    for (let i = 0; i < count; i++) {
      w.cylinder(0.36, 0.27, x, i * 0.29, z, STAGE.tyre);
      w.cylinder(0.2, 0.285, x, i * 0.29, z, STAGE.rim, 12);
    }
  };
  tyres(-12.6, -5.8, 4);
  tyres(-11.7, -6, 3);
  tyres(-12.9, -4.8, 2);
  tyres(9.8, -5.9, 4);
  tyres(10.7, -5.6, 2);
  tyres(8.2, 1.4, 3);
  w.box(0.9, 0.6, 0.9, 12.6, 0, -2.4, STAGE.crate);
  w.box(0.7, 0.5, 0.7, 12.7, 0.6, -2.4, STAGE.cabinet);
  // The pit wall outside.
  w.box(160, 1, 0.3, 0, -0.04, BACK - 13.4, ENV.concreteLight);
  w.box(160, 0.16, 0.36, 0, 0.96, BACK - 13.4, SWATCH.yellow);
  return { floor, walls: w };
}

/** A pedestal with a driver's helmet in the design's shell and trim colours. */
function buildHelmet(style: PlayerStyle, material: MeshToonMaterial): Mesh {
  const shell = style.helmet?.shell ?? CAR_PARTS.helmet;
  const trim = style.helmet?.trim ?? STAGE.wall;
  const turn = new Quaternion().setFromEuler(new Euler(0, 0.5, 0));
  const at = (sx: number, sy: number, sz: number, dy = 0) =>
    new Matrix4().compose(
      new Vector3(HELMET.x, HELMET.y + dy, HELMET.z),
      turn,
      new Vector3(sx, sy, sz),
    );
  const half = Math.PI / 2;
  const blocks = new Blocks();
  blocks.box(0.62, HELMET.y - 0.24, 0.62, HELMET.x, 0, HELMET.z, STAGE.pedestal);
  blocks.box(0.74, 0.07, 0.74, HELMET.x, HELMET.y - 0.24, HELMET.z, STAGE.standRim);
  // The visor faces +z; the trim runs over the top from front to back.
  blocks
    .add(new SphereGeometry(0.3, 28, 18), shell, at(0.92, 1, 1.08))
    .add(
      new SphereGeometry(0.307, 22, 8, half - 1.05, 2.1, half - 0.34, 0.5),
      STAGE.visor,
      at(0.92, 1, 1.08),
    )
    .add(new SphereGeometry(0.305, 8, 22, -half - 0.2, 0.4, 0.1, 1.9), trim, at(0.92, 1, 1.08))
    .add(new SphereGeometry(0.305, 8, 10, half - 0.2, 0.4, 0.1, 1), trim, at(0.92, 1, 1.08))
    .add(new CylinderGeometry(0.27, 0.25, 0.1, 24), trim, at(0.92, 1, 1.08, -0.21));
  return blocks.build(true, material);
}

/** The boards on the walls: the league's over the door, sponsors along the sides. */
function buildBoards(texture: Texture): Mesh {
  const parts: BufferGeometry[] = [];
  const board = (cell: number, w: number, x: number, y: number, z: number, yaw: number) => {
    const plane = new BoxGeometry(w, (w * 152) / 512, 0.08);
    // The billboard atlas is drawn for glTF parts, whose pictures start at the top.
    const uv = plane.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const matrix = new Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    parts.push(atlasCell(plane, matrix, cell, BILLBOARD_ATLAS_COLUMNS, BILLBOARD_ATLAS_ROWS));
    plane.dispose();
  };
  board(6, 5.4, (DOOR.left + DOOR.right) / 2, 5.5, BACK + 0.26, 0);
  board(0, 3.6, -HALF_WIDTH + 0.26, 3.4, 0, Math.PI / 2);
  board(1, 3.6, -HALF_WIDTH + 0.26, 3.4, 6, Math.PI / 2);
  board(2, 3.6, HALF_WIDTH - 0.26, 3.4, 0, -Math.PI / 2);
  board(3, 3.6, HALF_WIDTH - 0.26, 3.4, 6, -Math.PI / 2);
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("could not merge the stage's boards");
  for (const p of parts) p.dispose();
  return tag(new Mesh(merged, toonMaterial({ map: texture })), "decal");
}

export class MenuStage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(34, 1, 0.1, SKY_RADIUS * 2);
  private readonly blocks = toonMaterial({ vertexColors: true, outline: true });
  private readonly texture: Texture;
  /** The player's car on the stand, and what it shows. */
  private car: { visual: CarVisual; shown: StageCar } | undefined;
  private helmet: Mesh | undefined;
  /** The line-up (series or makes) in place of the car. */
  private row: { cars: CarVisual[]; key: string; focused: number; out: number[] } | undefined;
  private from: Shot = SHOTS.race;
  private to: Shot = SHOTS.race;
  private now: Shot = SHOTS.race;
  private moved = MOVE_SECONDS;
  private swaying = 0;
  private aspect = 16 / 9;
  /** No sway and no moves: the player's system asks for less motion. */
  still = false;

  constructor(
    models: GameModels,
    private readonly kits: KitCache,
    preset: QualityPreset,
    signage: SignageStyle,
  ) {
    const env = ENVIRONMENTS.parkland;
    this.scene.background = new Color(env.haze);
    this.scene.fog = new Fog(env.haze, 60, SKY_RADIUS * 1.6);
    const sunDirection = new Vector3(0.42, 0.72, 0.62).normalize();
    this.scene.add(buildSkyDome(SKY_RADIUS, sunDirection, env));
    const intensity = lightIntensities();
    this.scene.add(new AmbientLight(LIGHT.ambient, intensity.ambient));
    const sun = new DirectionalLight(LIGHT.sun, intensity.sun);
    sun.position.copy(sunDirection).multiplyScalar(30);
    if (preset.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, {
        left: -9,
        right: 9,
        top: 9,
        bottom: -9,
        near: 1,
        far: 70,
      });
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.04;
    }
    this.scene.add(sun);
    const { floor, walls } = buildRoom();
    const ground = floor.build(false, toonMaterial({ vertexColors: true }));
    ground.receiveShadow = preset.shadows;
    this.scene.add(ground, walls.build(true, this.blocks));
    this.texture = billboardAtlasTexture(signage);
    this.scene.add(buildBoards(this.texture));
    // The venue outside: grandstands across the track, the team's truck, trees behind.
    const outside = new Group();
    const props = new PropBatch(models.venue, env);
    const at = (x: number, z: number, yaw = 0) =>
      new Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
    for (const x of [-37, -12.4, 12.2, 36.8]) props.place("grandstand", at(x, BACK - 33, Math.PI));
    for (let i = 0; i < 9; i++)
      props.place("tree_broadleaf", at(-60 + i * 15, BACK - 62 - (i % 3) * 5, i), env.leaves);
    props.place("light_tower", at(-25, BACK - 52));
    props.place("light_tower", at(25, BACK - 52));
    props.place("team_truck", at(20.5, BACK - 9.5, 0), SWATCH.teal);
    props.build(outside, preset);
    this.scene.add(outside);
    props.dispose();
    this.fitCamera();
  }

  /** The car on the stand. */
  shownCar(): StageCar | undefined {
    return this.car?.shown;
  }

  /** The player's car on the stand (and their helmet), in place of any line-up. */
  setCar(car: StageCar): void {
    this.clearRow();
    if (this.helmet) this.helmet.visible = true;
    if (this.car && sameCar(this.car.shown, car)) {
      this.car.visual.root.visible = true;
      return;
    }
    this.removeCar();
    const visual = this.build(car);
    visual.root.position.y = STAND_HEIGHT;
    this.scene.add(visual.root);
    const helmetChanged = this.helmet?.userData.style !== car.style.helmet;
    this.car = { visual, shown: car };
    if (!this.helmet || helmetChanged) {
      if (this.helmet) {
        this.scene.remove(this.helmet);
        this.helmet.geometry.dispose();
      }
      this.helmet = buildHelmet(car.style, this.blocks);
      this.helmet.userData.style = car.style.helmet;
      this.scene.add(this.helmet);
    }
  }

  /** Cars side by side, one per column of the page; the focused one drives forward. */
  setLineUp(cars: readonly StageCar[], focused: number): void {
    const key = cars.map((c) => `${c.carClass}:${c.make ?? ""}`).join("|");
    if (this.row?.key !== key) {
      this.clearRow();
      const visuals = cars.map((c) => this.build(c));
      for (const v of visuals) this.scene.add(v.root);
      this.row = { cars: visuals, key, focused, out: cars.map(() => 0) };
    }
    this.row.focused = focused;
    if (this.car) this.car.visual.root.visible = false;
    if (this.helmet) this.helmet.visible = false;
    this.go(lineUp(cars.length, this.aspect).shot);
  }

  private build(car: StageCar): CarVisual {
    const livery = liveryFor(0, true, undefined, car.carClass, undefined, false, car.style);
    const kit = this.kits.kit(car.carClass, car.make);
    return kit.create(livery, true, this.kits.playerAtlas(car.style));
  }

  private removeCar(): void {
    if (!this.car) return;
    this.scene.remove(this.car.visual.root);
    this.car.visual.dispose();
    this.car = undefined;
  }

  private clearRow(): void {
    if (!this.row) return;
    for (const c of this.row.cars) {
      this.scene.remove(c.root);
      c.dispose();
    }
    this.row = undefined;
  }

  /** The camera moves to a page's shot from wherever it is (or cuts there). */
  show(name: ShotName, cut = false): void {
    if (this.row) return;
    this.go(SHOTS[name], cut);
  }

  private go(shot: Shot, cut = false): void {
    if (shot === this.to) return;
    this.from = this.now;
    this.to = shot;
    this.moved = cut || this.still ? MOVE_SECONDS : 0;
  }

  /** The camera has reached its shot (tests and screenshots). */
  get settled(): boolean {
    return this.moved >= MOVE_SECONDS;
  }

  /** Ends the camera's move and its sway now (screenshots). */
  settle(): void {
    this.moved = MOVE_SECONDS;
    this.swaying = 0;
    this.still = true;
  }

  resize(aspect: number): void {
    this.aspect = aspect;
    if (this.row) {
      this.to = lineUp(this.row.cars.length, aspect).shot;
      this.moved = MOVE_SECONDS;
    }
    this.fitCamera();
  }

  update(seconds: number): void {
    const dt = Math.min(seconds, 0.1);
    this.moved = Math.min(MOVE_SECONDS, this.moved + dt);
    this.now = blendShots(this.from, this.to, moveEase(this.moved / MOVE_SECONDS));
    this.swaying = this.still || this.row ? 0 : this.swaying + dt;
    if (this.car) this.car.visual.root.rotation.y = (this.now.turn * Math.PI) / 180;
    if (this.row) this.updateRow(this.row, dt);
    this.fitCamera();
  }

  private updateRow(row: NonNullable<MenuStage["row"]>, dt: number): void {
    const { xs, shot } = lineUp(row.cars.length, this.aspect);
    row.cars.forEach((car, k) => {
      const goal = k === row.focused ? DRIVE_FORWARD : 0;
      const before = row.out[k] ?? 0;
      const share = this.still ? 1 : 1 - Math.exp(-DRIVE_STIFFNESS * dt);
      const out = before + (goal - before) * share;
      row.out[k] = out;
      const speed = dt > 0 && !this.still ? (out - before) / dt : 0;
      const z = out - DRIVE_FORWARD / 2;
      const x = inColumn(xs[k] ?? 0, z, shot.distance);
      car.root.position.set(x, 0, z);
      // Nose towards the camera, a little to the side, so the number shows. Each car faces the
      // camera itself, not only the front of the garage: the outer ones stay in the picture.
      car.root.rotation.y = ((270 - 16) * Math.PI) / 180 - Math.atan2(x, shot.distance - z);
      car.animate({ ...PARKED, speed }, dt);
    });
  }

  private fitCamera(): void {
    const s = this.now;
    const c = this.camera;
    const sway = Math.sin((this.swaying / SWAY_SECONDS) * Math.PI * 2) * SWAY_DEGREES;
    const azimuth = ((s.azimuth + sway) * Math.PI) / 180;
    const elevation = (s.elevation * Math.PI) / 180;
    const distance = this.row ? s.distance : shotDistance(s, this.aspect);
    c.position.set(
      s.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
      s.y + Math.sin(elevation) * distance,
      s.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
    );
    c.lookAt(s.x, s.y, s.z);
    c.fov = s.fov;
    c.aspect = this.aspect;
    const width = 1000;
    const height = width / this.aspect;
    c.setViewOffset(width, height, -s.right * width, s.up * height, width, height);
    c.updateProjectionMatrix();
  }

  dispose(): void {
    this.clearRow();
    this.removeCar();
    disposeTree(this.scene);
    this.texture.dispose();
  }
}

/** A standing car's pose, for the wheels and the body's motion. */
const PARKED = { speed: 0, heading: 0 } as const;

function sameCar(a: StageCar, b: StageCar): boolean {
  return (
    a.carClass === b.carClass &&
    a.make === b.make &&
    JSON.stringify(a.style) === JSON.stringify(b.style)
  );
}

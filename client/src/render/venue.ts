import { poseAt, type SceneryKind, type Track, type TrackData } from "@game/shared";
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  type Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  AI_LIVERIES,
  CROWD_COLOURS,
  ENV,
  type EnvironmentColours,
  propColoursFor,
  TINT_WHITE,
} from "../theme/tokens.js";
import { bake, mergePlaced } from "./bake.js";
import type { CarKit } from "./car-model.js";
import { requireNode } from "./models.js";
import type { QualityPreset } from "./quality.js";
import {
  BILLBOARD_ATLAS_COLUMNS,
  BILLBOARD_ATLAS_ROWS,
  BILLBOARD_COUNT,
  billboardAtlasTexture,
  gantrySignTexture,
  type SignageStyle,
  type TimingTower,
  timingTower,
} from "./signage.js";
import { seededRandom } from "./textures.js";
import { tag, toonMaterial, withHull } from "./toon.js";
import { fencePostMatrices } from "./track-mesh.js";
import {
  type FrameSpot,
  footbridgeName,
  framePoint,
  gantryName,
  type Rect,
  STAND_DEPTH,
  scatterBushes,
  scatterScenery,
  TALL_STAND_DEPTH,
  type VenueLayout,
  venueLayout,
} from "./venue-layout.js";
import { toWorld } from "./world.js";

/**
 * Lays out the venue around the oval from the props in venue_props_01.glb: grandstands
 * with a crowd, press box, light towers, pit garages, paddock buildings and trucks, the
 * start/finish gantry, timing pylon, billboards, flags, a footbridge, trees, bushes and a
 * car park. Repeated props are instanced; every prop is baked to vertex colours so it
 * draws in one call. Placement is fixed (seeded), so the venue looks the same each time.
 */

const TEXTURED = new Set(["sign_gantry", "pylon_face", "billboard_face", "shop_face"]);
/** Props coloured per instance. */
const TINTED = new Set([
  "team_truck",
  "flag_pole",
  "tree_conifer",
  "tree_broadleaf",
  "tree_palm",
  "cactus",
  "rock",
  "bush",
  "city_block_low",
  "city_block_mid",
  "city_block_tall",
]);

/** Spectator shirts, flags and team trucks use the palette; skin tones are natural. */
const SHIRTS = CROWD_COLOURS;
const SKIN = ENV.skin;
const FLAG_COLOURS = CROWD_COLOURS.slice(0, 6);
const TRUCK_COLOURS = CROWD_COLOURS;
/** Props that cast sun shadows on High (the rest are too far from the track to matter). */
const CASTERS = new Set([
  "gantry",
  "gantry_road",
  "pit_stall",
  "grandstand",
  "billboard",
  "footbridge",
]);

/** The prop that stands for each kind of scenery in the theme's mix. */
export const SCENERY_PROPS: Readonly<Record<SceneryKind, string>> = {
  conifer: "tree_conifer",
  broadleaf: "tree_broadleaf",
  palm: "tree_palm",
  cactus: "cactus",
  rock: "rock",
  bush: "bush",
};

/**
 * A prop part's colour: the token for its model material (PROP_COLOURS, foliage and rock
 * by environment), never the file's.
 */
export function propColour(
  name: string,
  material: MeshStandardMaterial,
  colours: Readonly<Record<string, number>>,
): Color {
  const hex = colours[name];
  return hex === undefined ? material.color.clone() : new Color(hex);
}

export interface Template {
  readonly geometry: BufferGeometry | undefined;
  /** Parts with generated textures, kept separate with their UVs. */
  readonly textured: ReadonlyMap<string, BufferGeometry>;
  readonly root: Object3D;
}

/** Where a prop goes: sim position, height, and turn about the vertical axis. */
export function matrixAt(x: number, y: number, height: number, yaw: number, scale = 1): Matrix4 {
  return new Matrix4().compose(
    toWorld(x, y, height),
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw),
    new Vector3(scale, scale, scale),
  );
}

/** A point beside the track: `lateral` metres right of the centreline at distance s. */
function beside(track: Track, s: number, lateral: number) {
  const pose = poseAt(track, s);
  return {
    x: pose.x + Math.sin(pose.heading) * lateral,
    y: pose.y - Math.cos(pose.heading) * lateral,
    heading: pose.heading,
  };
}

/** Faces the track from the outside (props face local -Z, the left of travel). */
function outside(track: Track, s: number, lateral: number, height = 0): Matrix4 {
  const p = beside(track, s, lateral);
  return matrixAt(p.x, p.y, height, p.heading);
}

/** Faces the track from the infield. */
function inside(track: Track, s: number, lateral: number, height = 0): Matrix4 {
  const p = beside(track, s, -lateral);
  return matrixAt(p.x, p.y, height, p.heading + Math.PI);
}

/** Props in the scene from one model file: each placed prop name becomes one instanced mesh. */
export class PropBatch {
  private readonly material = toonMaterial({ vertexColors: true, outline: true });
  private readonly colours: Readonly<Record<string, number>>;
  private readonly templates = new Map<string, Template>();
  readonly placements = new Map<string, { matrix: Matrix4; colour?: number | undefined }[]>();

  constructor(
    private readonly model: Group,
    env: EnvironmentColours,
  ) {
    this.colours = propColoursFor(env);
  }

  template(name: string): Template {
    const cached = this.templates.get(name);
    if (cached) return cached;
    const root = requireNode(this.model, name);
    const baked = bake(root, {
      include: (m) => !TEXTURED.has(m),
      colour: (name, material) => propColour(name, material, this.colours),
    })?.geometry;
    const geometry = baked ? withHull(baked) : undefined;
    baked?.dispose();
    const textured = new Map<string, BufferGeometry>();
    for (const m of TEXTURED) {
      const part = bake(root, { include: (n) => n === m, keepUvs: true });
      if (part) textured.set(m, part.geometry);
    }
    const t = { geometry, textured, root };
    this.templates.set(name, t);
    return t;
  }

  readonly place = (name: string, matrix: Matrix4, colour?: number): void => {
    const list = this.placements.get(name) ?? [];
    list.push({ matrix, colour });
    this.placements.set(name, list);
  };

  /** A textured part of every placement of a prop, ready to merge. */
  placedPart(name: string, part: string): { geometry: BufferGeometry; matrix: Matrix4 }[] {
    return (this.placements.get(name) ?? []).flatMap((p) => {
      const g = this.template(name).textured.get(part);
      return g ? [{ geometry: g, matrix: p.matrix }] : [];
    });
  }

  /** One instanced mesh per prop, coloured per instance where it varies. */
  build(group: Group, preset: QualityPreset): void {
    for (const [name, list] of this.placements) {
      const t = this.template(name);
      if (!t.geometry) continue;
      const mesh = new InstancedMesh(t.geometry, this.material, list.length);
      list.forEach((p, i) => {
        mesh.setMatrixAt(i, p.matrix);
        if (TINTED.has(name)) mesh.setColorAt(i, new Color(p.colour ?? TINT_WHITE));
      });
      mesh.name = name;
      mesh.computeBoundingSphere();
      mesh.castShadow = preset.shadows && CASTERS.has(name.replace(/_(w|l)\d.*$/, ""));
      mesh.receiveShadow = preset.shadows && name === "pit_stall";
      group.add(tag(mesh, "object"));
    }
  }

  /** Frees the textured parts kept for merging (the instanced geometries stay in use). */
  dispose(): void {
    for (const t of this.templates.values()) {
      for (const g of t.textured.values()) g.dispose();
    }
  }
}

/** A textured mesh drawn over its prop (signs, faces), in the decal pass. */
export function addDecalMesh(group: Group, geometry: BufferGeometry | undefined, map: Texture) {
  if (!geometry) return;
  const mesh = new Mesh(
    geometry,
    toonMaterial({ map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  );
  group.add(tag(mesh, "decal"));
}

/** A copy of a face placed at `matrix`, its UVs moved into cell `index` of an atlas. */
export function atlasCell(
  geometry: BufferGeometry,
  matrix: Matrix4,
  index: number,
  columns: number,
  rows: number,
): BufferGeometry {
  const g = geometry.clone().applyMatrix4(matrix);
  const uv = g.getAttribute("uv");
  const col = index % columns;
  const row = Math.floor(index / columns) % rows;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (col + uv.getX(i)) / columns, (row + uv.getY(i)) / rows);
  }
  return g;
}

export interface Venue {
  readonly group: Group;
  readonly textures: readonly Texture[];
  /** The timing tower's display (redrawn with the live running order). */
  readonly tower: TimingTower;
}

export function buildVenue(
  track: Track,
  data: TrackData,
  model: Group,
  kit: CarKit,
  preset: QualityPreset,
  style: SignageStyle,
  env: EnvironmentColours,
): Venue {
  const group = new Group();
  group.name = "venue";
  const textures: Texture[] = [];
  const rnd = seededRandom(20261208);
  const props = new PropBatch(model, env);
  const { place, placements } = props;
  const template = (name: string) => props.template(name);

  const layout = venueLayout(track, data);
  const P = layout.pit;
  const frame = (spot: FrameSpot) => {
    const p = framePoint(layout, spot.u, spot.v);
    return matrixAt(p.x, p.y, 0, layout.frame.heading + spot.yaw);
  };

  // Grandstands from the theme: front stretch (two tiers at big venues), round the outside
  // of both turns, and the back straight.
  const standGroups: { tall: boolean; matrices: Matrix4[] }[] = layout.stands.map((g) => ({
    tall: g.tall,
    matrices: g.sections.map((sec) => outside(track, sec.s, sec.lateral)),
  }));
  for (const g of standGroups)
    for (const m of g.matrices) place(g.tall ? "grandstand_tall" : "grandstand", m);
  // Press box on the roof of the middle front section; flags along the roofs.
  const front = standGroups[0];
  const middle = front?.matrices[Math.floor(front.matrices.length / 2)];
  const roofHeight = (tall: boolean) => (tall ? 23.0 : 12.4);
  const roofBack = (tall: boolean) => (tall ? 22.0 : 9.5);
  if (middle && front) {
    place(
      "press_box",
      middle
        .clone()
        .multiply(new Matrix4().makeTranslation(0, roofHeight(front.tall), roofBack(front.tall))),
    );
  }
  if (preset.flags) {
    let i = 0;
    for (const g of standGroups) {
      for (const m of g.matrices) {
        if (i % 2 === 0) {
          const flag = m
            .clone()
            .multiply(
              new Matrix4().makeTranslation(-11, roofHeight(g.tall), roofBack(g.tall) + 4.9),
            );
          place("flag_pole", flag, FLAG_COLOURS[i % FLAG_COLOURS.length]);
        }
        i++;
      }
    }
  }

  // Light towers round the outside (behind the stands where there are stands).
  for (const t of layout.lightTowers) place("light_tower", outside(track, t.s, t.lateral));

  // Pit garages along the pit road, facing it.
  for (let s = P.s0 + P.stallLength / 2; s < P.s1; s += P.stallLength) {
    place("pit_stall", inside(track, s, -P.roadFar));
  }

  // Paddock in the infield, sized to what fits: media centre, garages, trucks, timing tower.
  const paddock = layout.paddock;
  for (const m of paddock.media) place("media_centre", frame(m));
  for (const g of paddock.garages) place("garage_block", frame(g));
  paddock.trucks.forEach((t, k) => {
    place("team_truck", frame(t), TRUCK_COLOURS[(k * 3) % TRUCK_COLOURS.length]);
  });
  if (paddock.pylon) place("timing_pylon", frame(paddock.pylon));

  // Start/finish gantry over the line and a footbridge over the back straight, each built
  // for this track's width. Since prompt 16 (open question #60) the gantry's inner leg stands
  // on the pit wall at the line (ovalGantryLegs), not in the pit lane.
  const gantry = gantryName(track.def.width);
  const footbridge = footbridgeName(track.def.width);
  place(gantry, outside(track, 0, 0));
  place(footbridge, outside(track, track.length / 2, 0));

  // Billboards: behind the wall on the back straight, and in the turn infields.
  const boards = layout.billboards.map((b) => ({
    matrix: b.inside ? inside(track, b.s, b.lateral) : outside(track, b.s, b.lateral),
    brand: b.brand,
  }));
  for (const b of boards) place("billboard", b.matrix);

  // Catch-fence posts on the wall cap.
  for (const m of fencePostMatrices(track, preset.fencePostSpacing)) place("fence_post", m);

  // Scenery from the theme's mix (trees, palms, cacti, rocks, bushes), then bushes.
  for (const item of scatterScenery(track, layout, preset.trees, rnd)) {
    const shade = 0.82 + rnd() * 0.3;
    const prop = SCENERY_PROPS[item.kind];
    const scale = item.kind === "rock" ? 0.7 + rnd() * 1.1 : 0.8 + rnd() * 0.55;
    place(
      prop,
      matrixAt(item.x, item.y, 0, rnd() * Math.PI * 2, scale),
      new Color(shade, shade * (0.95 + rnd() * 0.1), shade * 0.9).getHex(),
    );
  }
  for (const b of scatterBushes(track, layout, preset.bushes, rnd)) {
    place("bush", matrixAt(b.x, b.y, 0, rnd() * Math.PI * 2, 0.7 + rnd() * 0.8), TINT_WHITE);
  }

  props.build(group, preset);

  // Textured parts: gantry sign, timing tower and billboards (one atlas), decal style.
  const gantrySign = gantrySignTexture(track.def.name, style);
  const tower = timingTower(style);
  const pylon = tower.texture;
  const atlas = billboardAtlasTexture(style, layout.theme.sponsors);
  textures.push(gantrySign, pylon, atlas);
  const texturedMesh = (geometry: BufferGeometry | undefined, map: Texture) =>
    addDecalMesh(group, geometry, map);
  const placedPart = (name: string, part: string) => props.placedPart(name, part);
  texturedMesh(mergePlaced(placedPart(gantry, "sign_gantry")), gantrySign);
  texturedMesh(mergePlaced(placedPart("timing_pylon", "pylon_face")), pylon);
  const boardFace = template("billboard").textured.get("billboard_face");
  const bridgeFace = template(footbridge).textured.get("billboard_face");
  const atlasParts: BufferGeometry[] = [];
  const cell = (geometry: BufferGeometry, matrix: Matrix4, brand: number) =>
    atlasParts.push(
      atlasCell(geometry, matrix, brand, BILLBOARD_ATLAS_COLUMNS, BILLBOARD_ATLAS_ROWS),
    );
  if (boardFace) for (const b of boards) cell(boardFace, b.matrix, b.brand % BILLBOARD_COUNT);
  const bridge = placements.get(footbridge)?.[0];
  if (bridgeFace && bridge) cell(bridgeFace, bridge.matrix, 6);
  texturedMesh(mergeGeometries(atlasParts, false) ?? undefined, atlas);
  for (const g of atlasParts) g.dispose();

  addCrowd(
    group,
    (tall) => template(tall ? "grandstand_tall" : "grandstand").root,
    template("crowd_person").root,
    standGroups,
    preset,
    rnd,
  );
  addGround(group, track, layout, env, kit, preset, rnd);

  props.dispose();
  return { group, textures, tower };
}

/**
 * The Proving Oval's 29 standard stands: the crowd never has more people than this, so a big
 * venue thins its crowd instead of costing more to draw (the Low budget).
 */
const CROWD_BUDGET_SEATS = 29 * 592;

/** Spectators on the seats of every grandstand, density by quality preset. */
export function addCrowd(
  group: Group,
  standFor: (tall: boolean) => Object3D,
  person: Object3D,
  standGroups: readonly { readonly tall: boolean; readonly matrices: readonly Matrix4[] }[],
  preset: QualityPreset,
  rnd: () => number,
): void {
  const spacing = 0.55;
  const markersOf = (stand: Object3D) => {
    stand.updateWorldMatrix(true, true);
    const toStand = new Matrix4().copy(stand.matrixWorld).invert();
    const markers: { matrix: Matrix4; length: number }[] = [];
    stand.traverse((node) => {
      if (!node.name.startsWith("seats_")) return;
      const local = new Matrix4().multiplyMatrices(toStand, node.matrixWorld);
      const position = new Vector3().setFromMatrixPosition(local);
      markers.push({
        matrix: new Matrix4().makeTranslation(position.x, position.y, position.z),
        length: node.scale.x,
      });
    });
    return markers;
  };
  const markers = { normal: markersOf(standFor(false)), tall: markersOf(standFor(true)) };
  const seatsIn = (list: readonly { length: number }[]) =>
    list.reduce((sum, m) => sum + Math.floor(m.length / spacing), 0);
  const totalSeats = standGroups.reduce(
    (sum, g) => sum + g.matrices.length * seatsIn(g.tall ? markers.tall : markers.normal),
    0,
  );
  const density = preset.crowdDensity * Math.min(1, CROWD_BUDGET_SEATS / Math.max(1, totalSeats));
  const material = toonMaterial({ outline: true });
  let body: BufferGeometry | undefined;
  let head: BufferGeometry | undefined;
  const hulled = (g: BufferGeometry | undefined) => {
    if (!g) return undefined;
    const h = withHull(g);
    g.dispose();
    return h;
  };
  if (preset.crowdDetail) {
    body = hulled(bake(person, { include: (m) => m === "shirt" })?.geometry);
    head = hulled(bake(person, { include: (m) => m === "skin" })?.geometry);
  } else {
    body = hulled(new BoxGeometry(0.38, 0.62, 0.3).translate(0, 0.31, 0));
  }
  const yawJitter = new Matrix4();
  for (const stands of standGroups) {
    const matrices: Matrix4[] = [];
    const seatMarkers = stands.tall ? markers.tall : markers.normal;
    for (const standMatrix of stands.matrices) {
      for (const marker of seatMarkers) {
        const n = Math.floor(marker.length / spacing);
        for (let i = 0; i < n; i++) {
          if (rnd() > density) continue;
          const x = -marker.length / 2 + (i + 0.5) * spacing;
          yawJitter.makeRotationY((rnd() - 0.5) * 0.5);
          matrices.push(
            standMatrix
              .clone()
              .multiply(marker.matrix)
              .multiply(new Matrix4().makeTranslation(x, 0, 0))
              .multiply(yawJitter),
          );
        }
      }
    }
    for (const [geometry, palette] of [
      [body, SHIRTS],
      [head, SKIN],
    ] as const) {
      if (!geometry || matrices.length === 0) continue;
      const mesh = new InstancedMesh(geometry, material, matrices.length);
      const c = new Color();
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.setHex(palette[Math.floor(rnd() * palette.length)] ?? TINT_WHITE));
      });
      mesh.name = "crowd";
      mesh.computeBoundingSphere();
      group.add(tag(mesh, "object"));
    }
  }
}

/** Ground with patches of grass, the paddock, the car park with parked cars, a road and,
 * at a coastal venue, the beach and the sea. */
function addGround(
  group: Group,
  track: Track,
  layout: VenueLayout,
  env: EnvironmentColours,
  kit: CarKit,
  preset: QualityPreset,
  rnd: () => number,
): void {
  // Outfield: a large disc with flat patches of lighter and drier ground (one colour per face).
  const radius = Math.max(2300, layout.hillsInner + 1150);
  const mesh = new Mesh(groundGeometry(radius, rnd, env), toonMaterial({ vertexColors: true }));
  mesh.receiveShadow = preset.shadows;
  group.add(tag(mesh, "ground"));

  // Flat patches just above the ground, in the frame of the start line.
  const heading = layout.frame.heading;
  const patch = (r: Rect, colour: number, height: number) => {
    const g = new PlaneGeometry(r.u1 - r.u0, r.v1 - r.v0).rotateX(-Math.PI / 2);
    g.rotateY(heading);
    const centre = framePoint(layout, (r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
    const c = toWorld(centre.x, centre.y, height);
    g.translate(c.x, c.y, c.z);
    const m = new Mesh(g, toonMaterial({ color: colour }));
    m.receiveShadow = preset.shadows;
    group.add(tag(m, "ground"));
  };
  if (layout.paddock.ground) patch(layout.paddock.ground, ENV.concrete, 0.0);
  const park = layout.carPark;
  patch(park, ENV.parking, 0.0);
  const standBack = layout.stands[0]?.tall ? TALL_STAND_DEPTH : STAND_DEPTH;
  patch({ u0: -6, u1: 6, v0: park.v1, v1: -(track.halfWidth + 16 + standBack) }, ENV.gravel, 0.005);

  // Coastal: a beach, then the sea to the horizon (flat bands, a lighter strip at the shore).
  if (layout.shoreY !== undefined) {
    // The bands lie on the ground disc; a polygon offset keeps them on top of it even far
    // from the camera, where a small height difference is lost in the depth buffer.
    const strip = (y0: number, y1: number, colour: number) => {
      const g = new PlaneGeometry(radius * 2, y1 - y0).rotateX(-Math.PI / 2);
      const c = toWorld(0, (y0 + y1) / 2, 0.01);
      g.translate(c.x, c.y, c.z);
      const m = toonMaterial({ color: colour });
      m.polygonOffset = true;
      m.polygonOffsetFactor = -2;
      m.polygonOffsetUnits = -4;
      group.add(tag(new Mesh(g, m), "ground"));
    };
    const shore = layout.shoreY;
    strip(shore - 45, shore, env.sand);
    strip(shore, shore + 18, env.waterLight);
    strip(shore + 18, radius, env.water);
  }

  addCarPark(group, park, heading, (u, v) => framePoint(layout, u, v), 0, kit, preset, rnd);
}

/**
 * Parking bay lines and parked cars in rows facing each other, in a car park given in a frame
 * (`point` turns frame u, v into sim x, y), on ground at `height`.
 */
export function addCarPark(
  group: Group,
  park: Rect,
  heading: number,
  point: (u: number, v: number) => { x: number; y: number },
  height: number,
  kit: CarKit,
  preset: QualityPreset,
  rnd: () => number,
): void {
  // Parking bay lines and parked cars in rows facing each other.
  const lines: BufferGeometry[] = [];
  const cars: Matrix4[] = [];
  const rows = [park.v0 + 6, park.v0 + 17, park.v0 + 28, park.v0 + 39, park.v0 + 50];
  rows.forEach((rowV, r) => {
    for (let u = park.u0 + 4; u < park.u1 - 4; u += 3) {
      const g = new PlaneGeometry(0.12, 5).rotateX(-Math.PI / 2).rotateY(heading);
      const line = point(u, rowV);
      const c = toWorld(line.x, line.y, height + 0.012);
      lines.push(g.translate(c.x, c.y, c.z));
      const car = point(u + 1.5, rowV);
      cars.push(
        matrixAt(
          car.x,
          car.y,
          height,
          heading + ((r % 2 === 0 ? 1 : -1) * Math.PI) / 2 + (rnd() - 0.5) * 0.06,
        ),
      );
    }
  });
  const lineMesh = new Mesh(
    mergeGeometries(lines, false) ?? undefined,
    toonMaterial({ color: ENV.paint }),
  );
  for (const l of lines) l.dispose();
  group.add(tag(lineMesh, "decal"));
  const parked = cars.filter(() => rnd() < preset.parkedCars / cars.length);
  const carGeometry = kit.parkedCarGeometry();
  if (carGeometry && parked.length > 0) {
    const carMesh = new InstancedMesh(carGeometry, kit.bodyMaterial, parked.length);
    const c = new Color();
    parked.forEach((m, i) => {
      carMesh.setMatrixAt(i, m);
      const livery = AI_LIVERIES[Math.floor(rnd() * AI_LIVERIES.length)];
      carMesh.setColorAt(i, c.setHex(livery?.main ?? TINT_WHITE));
    });
    carMesh.computeBoundingSphere();
    group.add(tag(carMesh, "object"));
  }
}

/** A ring-segmented disc with flat patches of grass (one colour per triangle, from noise). */
export function groundGeometry(
  radius: number,
  rnd: () => number,
  env: EnvironmentColours,
): BufferGeometry {
  const rings = 40;
  const segments = 96;
  const base = new Color(env.ground);
  const light = new Color(env.groundLight);
  const dry = new Color(env.groundDry);
  const waves = Array.from({ length: 6 }, () => ({
    a: rnd() * Math.PI * 2,
    f: 0.004 + rnd() * 0.012,
    p: rnd() * Math.PI * 2,
  }));
  const noise = (x: number, z: number) =>
    waves.reduce(
      (sum, w) => sum + Math.sin((x * Math.cos(w.a) + z * Math.sin(w.a)) * w.f + w.p),
      0,
    ) / waves.length;
  const ring = (r: number, k: number): readonly [number, number] => {
    if (r === 0) return [0, 0];
    const rad = radius * (r / rings) ** 1.6;
    const a = ((k % segments) / segments) * Math.PI * 2;
    return [Math.cos(a) * rad, Math.sin(a) * rad];
  };
  const positions: number[] = [];
  const colours: number[] = [];
  const tri = (pts: readonly (readonly [number, number])[]) => {
    let cx = 0;
    let cz = 0;
    for (const [x, z] of pts) {
      positions.push(x, -0.05, z);
      cx += x / 3;
      cz += z / 3;
    }
    const n = noise(cx, cz);
    const c = n > 0.28 ? light : n < -0.32 ? dry : base;
    for (let k = 0; k < 3; k++) colours.push(c.r, c.g, c.b);
  };
  for (let r = 0; r < rings; r++) {
    for (let k = 0; k < segments; k++) {
      if (r === 0) {
        tri([ring(0, 0), ring(1, k + 1), ring(1, k)]);
        continue;
      }
      tri([ring(r, k), ring(r, k + 1), ring(r + 1, k)]);
      tri([ring(r, k + 1), ring(r + 1, k + 1), ring(r + 1, k)]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}

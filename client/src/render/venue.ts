import { poseAt, type Track } from "@game/shared";
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  type Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bake, mergePlaced } from "./bake.js";
import type { CarKit } from "./car-model.js";
import { requireNode } from "./models.js";
import { AI_CAR_COLOURS, PALETTE } from "./palette.js";
import type { QualityPreset } from "./quality.js";
import {
  BILLBOARD_ATLAS_COLUMNS,
  BILLBOARD_ATLAS_ROWS,
  BILLBOARD_BRANDS,
  billboardAtlasTexture,
  gantrySignTexture,
  grassTexture,
  pylonTexture,
  seededRandom,
} from "./textures.js";
import { fencePostMatrices, TRACKSIDE } from "./track-mesh.js";
import { toWorld } from "./world.js";

/**
 * Lays out the venue around the oval from the props in venue_props_01.glb: grandstands
 * with a crowd, press box, light towers, pit garages, paddock buildings and trucks, the
 * start/finish gantry, timing pylon, billboards, flags, a footbridge, trees, bushes and a
 * car park. Repeated props are instanced; every prop is baked to vertex colours so it
 * draws in one call. Placement is fixed (seeded), so the venue looks the same each time.
 */

const TEXTURED = new Set(["sign_gantry", "pylon_face", "billboard_face"]);

/** Spectator shirt colours and skin tones (instance colours). */
const SHIRTS = [
  0xd6463c, 0x2d6cdf, 0xf2cf3a, 0xf4f1ea, 0x2fa84f, 0x1b2430, 0xe84393, 0xff9a3c, 0x17a2a2,
  0x8e44ad, 0x9aa1ab,
];
const SKIN = [0xf1c7a5, 0xd9a37f, 0xa9714b, 0x7a4a2d, 0xe8b894];
const FLAG_COLOURS = [0xd6463c, 0x2d6cdf, 0xf2cf3a, 0xf4f1ea, 0x1f8a8a];
const TRUCK_COLOURS = [
  0x2d6cdf, 0xd63c3c, 0x2fa84f, 0xf2cf3a, 0x8e44ad, 0x17a2a2, 0xeeeeee, 0x34495e, 0xe84393,
];

interface Template {
  readonly geometry: BufferGeometry | undefined;
  /** Parts with generated textures, kept separate with their UVs. */
  readonly textured: ReadonlyMap<string, BufferGeometry>;
  readonly root: Object3D;
}

/** Where a prop goes: sim position, height, and turn about the vertical axis. */
function matrixAt(x: number, y: number, height: number, yaw: number, scale = 1): Matrix4 {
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

export interface Venue {
  readonly group: Group;
  readonly textures: readonly Texture[];
}

export function buildVenue(track: Track, model: Group, kit: CarKit, preset: QualityPreset): Venue {
  const group = new Group();
  group.name = "venue";
  const hw = track.halfWidth;
  const textures: Texture[] = [];
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const rnd = seededRandom(20261208);
  const templates = new Map<string, Template>();
  const template = (name: string): Template => {
    const cached = templates.get(name);
    if (cached) return cached;
    const root = requireNode(model, name);
    const geometry = bake(root, {
      include: (m) => !TEXTURED.has(m),
      ao: { height: 4, strength: 0.3 },
    })?.geometry;
    const textured = new Map<string, BufferGeometry>();
    for (const m of TEXTURED) {
      const part = bake(root, { include: (n) => n === m, keepUvs: true });
      if (part) textured.set(m, part.geometry);
    }
    const t = { geometry, textured, root };
    templates.set(name, t);
    return t;
  };
  const placements = new Map<string, { matrix: Matrix4; colour?: number | undefined }[]>();
  const place = (name: string, matrix: Matrix4, colour?: number) => {
    const list = placements.get(name) ?? [];
    list.push({ matrix, colour });
    placements.set(name, list);
  };

  // Grandstands: along the front straight, and round the outside of both turns.
  const standGroups: Matrix4[][] = [[], [], []];
  const sectionLength = 24;
  for (let k = -5; k <= 5; k++) {
    const m = outside(track, k * sectionLength, hw + 16);
    standGroups[0]?.push(m);
  }
  const turnLateral = hw + 20;
  const turnStep = (sectionLength * 150) / (150 + turnLateral + 6);
  for (let k = 0; k < 9; k++) {
    standGroups[1]?.push(outside(track, 230 + k * turnStep, turnLateral));
    standGroups[2]?.push(outside(track, track.length - 230 - k * turnStep, turnLateral));
  }
  for (const list of standGroups) for (const m of list) place("grandstand", m);
  // Press box on the roof of the middle section; flags along the roofs.
  const middle = standGroups[0]?.[5];
  if (middle)
    place("press_box", middle.clone().multiply(new Matrix4().makeTranslation(0, 12.4, 9.5)));
  if (preset.flags) {
    standGroups.flat().forEach((m, i) => {
      if (i % 2 === 0) {
        const flag = m.clone().multiply(new Matrix4().makeTranslation(-11, 12.4, 14.4));
        place("flag_pole", flag, FLAG_COLOURS[i % FLAG_COLOURS.length]);
      }
    });
  }

  // Light towers round the outside.
  const towers = 12;
  for (let k = 0; k < towers; k++) {
    const s = ((k + 0.5) / towers) * track.length;
    place("light_tower", outside(track, s, hw + (Math.abs(s - track.length / 2) > 600 ? 50 : 34)));
  }

  // Pit lane garages along the front straight, facing the pit road.
  const P = TRACKSIDE.pit;
  for (let s = P.s0 + P.stallLength / 2; s < P.s1; s += P.stallLength) {
    place("pit_stall", inside(track, s, -P.roadFar));
  }

  // Paddock in the infield: garages, media centre, trucks, timing pylon.
  const start = poseAt(track, 0);
  const cy = start.y; // the front straight runs along y = cy
  place("garage_block", matrixAt(-50, cy + 95, 0, Math.PI));
  place("garage_block", matrixAt(50, cy + 95, 0, Math.PI));
  place("garage_block", matrixAt(0, cy + 160, 0, 0));
  place("media_centre", matrixAt(0, cy + 62, 0, Math.PI));
  for (let k = 0; k < 7; k++) {
    const x = -90 + k * 30;
    place("team_truck", matrixAt(x, cy + 118, 0, 0), TRUCK_COLOURS[k % TRUCK_COLOURS.length]);
    place(
      "team_truck",
      matrixAt(x + 8, cy + 134, 0, Math.PI),
      TRUCK_COLOURS[(k + 4) % TRUCK_COLOURS.length],
    );
  }
  place("timing_pylon", matrixAt(-150, cy + 60, 0, 0));

  // Start/finish gantry over the line and a footbridge over the back straight.
  // TODO(open-question #31): props are visual only; the gantry's inner leg has no collision.
  place("gantry", outside(track, 0, 0));
  place("footbridge", outside(track, track.length / 2, 0));

  // Billboards: behind the wall on the back straight, and in the turn infields.
  const boards: { matrix: Matrix4; brand: number }[] = [];
  // Six boards centred on the back straight (the longest straight segment).
  const back = track.segments.reduce((a, b) =>
    b.def.kind === "straight" && b.length > a.length ? b : a,
  );
  const boardStep = Math.min(56, (back.length - 40) / 5);
  const back0 = back.s0 + (back.length - 5 * boardStep) / 2;
  for (let k = 0; k < 6; k++) {
    boards.push({ matrix: outside(track, back0 + k * boardStep, hw + 15), brand: k });
  }
  boards.push({ matrix: inside(track, 435, hw + 22), brand: 6 });
  boards.push({ matrix: inside(track, 1307, hw + 22), brand: 7 });
  for (const b of boards) place("billboard", b.matrix);

  // Catch-fence posts on the wall cap.
  for (const m of fencePostMatrices(track, preset.fencePostSpacing)) place("fence_post", m);

  // Trees and bushes outside the venue's busy areas.
  const trees = scatterTrees(track, preset.trees, rnd);
  trees.forEach((t, i) => {
    const kind = i % 9 < 5 ? "tree_conifer" : "tree_broadleaf";
    const shade = 0.82 + rnd() * 0.3;
    place(
      kind,
      matrixAt(t.x, t.y, 0, rnd() * Math.PI * 2, 0.8 + rnd() * 0.55),
      new Color(shade, shade * (0.95 + rnd() * 0.1), shade * 0.9).getHex(),
    );
  });
  for (let k = 0; k < preset.bushes; k++) {
    const side = k % 3;
    let x: number;
    let y: number;
    if (side === 0) {
      // Along the paddock's edges.
      x = -125 + rnd() * 250;
      y = cy + (rnd() < 0.5 ? 48 : 175) + rnd() * 4;
    } else {
      const p = beside(track, rnd() * track.length, hw + 26 + rnd() * 10);
      x = p.x;
      y = p.y;
    }
    if (side !== 0 && Math.abs(y - cy) < 60 && Math.abs(x) < 200) continue;
    place("bush", matrixAt(x, y, 0, rnd() * Math.PI * 2, 0.7 + rnd() * 0.8));
  }

  // Build: one instanced mesh per prop, coloured per instance where it varies.
  const tinted = new Set(["team_truck", "flag_pole", "tree_conifer", "tree_broadleaf"]);
  for (const [name, list] of placements) {
    const t = template(name);
    if (t.geometry) {
      const mesh = new InstancedMesh(t.geometry, material, list.length);
      list.forEach((p, i) => {
        mesh.setMatrixAt(i, p.matrix);
        if (tinted.has(name)) mesh.setColorAt(i, new Color(p.colour ?? 0xffffff));
      });
      mesh.name = name;
      mesh.computeBoundingSphere();
      mesh.receiveShadow = preset.shadows && name === "pit_stall";
      group.add(mesh);
    }
  }

  // Textured parts: gantry sign, pylon boards and billboards (one atlas).
  const gantrySign = gantrySignTexture(track.def.name);
  const pylon = pylonTexture();
  const atlas = billboardAtlasTexture();
  textures.push(gantrySign, pylon, atlas);
  const texturedMesh = (geometry: BufferGeometry | undefined, map: Texture) => {
    if (!geometry) return;
    const mesh = new Mesh(
      geometry,
      new MeshStandardMaterial({
        map,
        roughness: 0.6,
        emissive: 0xffffff,
        emissiveMap: map,
        emissiveIntensity: 0.25,
      }),
    );
    group.add(mesh);
  };
  const placedPart = (name: string, part: string) =>
    (placements.get(name) ?? []).flatMap((p) => {
      const g = template(name).textured.get(part);
      return g ? [{ geometry: g, matrix: p.matrix }] : [];
    });
  texturedMesh(mergePlaced(placedPart("gantry", "sign_gantry")), gantrySign);
  texturedMesh(mergePlaced(placedPart("timing_pylon", "pylon_face")), pylon);
  const boardFace = template("billboard").textured.get("billboard_face");
  const bridgeFace = template("footbridge").textured.get("billboard_face");
  const atlasParts: BufferGeometry[] = [];
  const cell = (geometry: BufferGeometry, matrix: Matrix4, brand: number) => {
    const g = geometry.clone().applyMatrix4(matrix);
    const uv = g.getAttribute("uv");
    const col = brand % BILLBOARD_ATLAS_COLUMNS;
    const row = Math.floor(brand / BILLBOARD_ATLAS_COLUMNS) % BILLBOARD_ATLAS_ROWS;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (col + uv.getX(i)) / BILLBOARD_ATLAS_COLUMNS,
        (row + uv.getY(i)) / BILLBOARD_ATLAS_ROWS,
      );
    }
    atlasParts.push(g);
  };
  if (boardFace)
    for (const b of boards) cell(boardFace, b.matrix, b.brand % BILLBOARD_BRANDS.length);
  const bridge = placements.get("footbridge")?.[0];
  if (bridgeFace && bridge) cell(bridgeFace, bridge.matrix, 2);
  texturedMesh(mergeGeometries(atlasParts, false) ?? undefined, atlas);
  for (const g of atlasParts) g.dispose();

  addCrowd(
    group,
    template("grandstand").root,
    template("crowd_person").root,
    standGroups,
    preset,
    rnd,
  );
  addGround(group, track, kit, preset, rnd, textures);

  for (const t of templates.values()) {
    for (const g of t.textured.values()) g.dispose();
  }
  return { group, textures };
}

/** Tree positions: a wide ring outside the oval, clear of stands, car park and roads. */
function scatterTrees(track: Track, count: number, rnd: () => number) {
  const hw = track.halfWidth;
  const result: { x: number; y: number }[] = [];
  const cy = poseAt(track, 0).y;
  let guard = 0;
  while (result.length < count && guard++ < count * 20) {
    const s = rnd() * track.length;
    const infield = rnd() < 0.18;
    const lateral = infield ? -(hw + 45 + rnd() * 60) : hw + 62 + rnd() * 150;
    const p = beside(track, s, lateral);
    // Not in front of the main stand, the car park or the paddock.
    if (!infield && p.y < cy && Math.abs(p.x) < 240 && p.y > cy - 300) continue;
    if (infield && Math.abs(p.x) < 175) continue;
    // Not too close to another tree.
    if (result.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 36)) continue;
    result.push({ x: p.x, y: p.y });
  }
  return result;
}

/** Spectators on the seats of every grandstand, density by quality preset. */
function addCrowd(
  group: Group,
  stand: Object3D,
  person: Object3D,
  standGroups: readonly (readonly Matrix4[])[],
  preset: QualityPreset,
  rnd: () => number,
): void {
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
  const material = new MeshStandardMaterial({ roughness: 0.9 });
  let body: BufferGeometry | undefined;
  let head: BufferGeometry | undefined;
  if (preset.crowdDetail) {
    body = bake(person, { include: (m) => m === "shirt" })?.geometry;
    head = bake(person, { include: (m) => m === "skin" })?.geometry;
  } else {
    body = new BoxGeometry(0.38, 0.62, 0.3).translate(0, 0.31, 0);
  }
  const spacing = 0.55;
  const yawJitter = new Matrix4();
  for (const stands of standGroups) {
    const matrices: Matrix4[] = [];
    for (const standMatrix of stands) {
      for (const marker of markers) {
        const n = Math.floor(marker.length / spacing);
        for (let i = 0; i < n; i++) {
          if (rnd() > preset.crowdDensity) continue;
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
        mesh.setColorAt(i, c.setHex(palette[Math.floor(rnd() * palette.length)] ?? 0xffffff));
      });
      mesh.name = "crowd";
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
}

/** Ground with varied grass, the paddock, the car park with parked cars, and a road. */
function addGround(
  group: Group,
  track: Track,
  kit: CarKit,
  preset: QualityPreset,
  rnd: () => number,
  textures: Texture[],
): void {
  const grass = grassTexture();
  grass.repeat.set(1, 1);
  textures.push(grass);
  const cy = poseAt(track, 0).y;
  const hw = track.halfWidth;

  // Outfield: a large disc with patches of lighter and darker grass in vertex colours.
  const ground = groundGeometry(2300, rnd);
  const mesh = new Mesh(
    ground,
    new MeshStandardMaterial({ vertexColors: true, map: grass, roughness: 1 }),
  );
  mesh.receiveShadow = preset.shadows;
  group.add(mesh);

  // Paddock (concrete) and car park (asphalt) patches just above the grass.
  const patch = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    colour: number,
    height: number,
  ) => {
    const g = new PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2);
    const c = toWorld((x0 + x1) / 2, (y0 + y1) / 2, height);
    g.translate(c.x, c.y, c.z);
    const m = new Mesh(g, new MeshStandardMaterial({ color: colour, map: grass, roughness: 0.95 }));
    m.receiveShadow = preset.shadows;
    group.add(m);
  };
  patch(-130, 130, cy + 40, cy + 180, PALETTE.paddock, 0.0);
  const park = { x0: -170, x1: 170, y0: cy - hw - 125, y1: cy - hw - 62 };
  patch(park.x0, park.x1, park.y0, park.y1, PALETTE.parking, 0.0);
  patch(-6, 6, park.y1, cy - hw - 30, PALETTE.gravel, 0.005);

  // Parking bay lines and parked cars in rows facing each other.
  const lines: BufferGeometry[] = [];
  const cars: Matrix4[] = [];
  const rows = [park.y0 + 6, park.y0 + 17, park.y0 + 28, park.y0 + 39, park.y0 + 50];
  rows.forEach((rowY, r) => {
    for (let x = park.x0 + 4; x < park.x1 - 4; x += 3) {
      const g = new PlaneGeometry(0.12, 5).rotateX(-Math.PI / 2);
      const c = toWorld(x, rowY, 0.012);
      lines.push(g.translate(c.x, c.y, c.z));
      cars.push(
        matrixAt(x + 1.5, rowY, 0, ((r % 2 === 0 ? 1 : -1) * Math.PI) / 2 + (rnd() - 0.5) * 0.06),
      );
    }
  });
  const lineMesh = new Mesh(
    mergeGeometries(lines, false) ?? undefined,
    new MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.8 }),
  );
  for (const l of lines) l.dispose();
  group.add(lineMesh);
  const parked = cars.filter(() => rnd() < preset.parkedCars / cars.length);
  const carGeometry = kit.parkedCarGeometry();
  if (carGeometry && parked.length > 0) {
    const carMesh = new InstancedMesh(
      carGeometry,
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
      parked.length,
    );
    const c = new Color();
    parked.forEach((m, i) => {
      carMesh.setMatrixAt(i, m);
      carMesh.setColorAt(
        i,
        c.setHex(AI_CAR_COLOURS[Math.floor(rnd() * AI_CAR_COLOURS.length)] ?? 0xffffff),
      );
    });
    carMesh.computeBoundingSphere();
    group.add(carMesh);
  }
}

/** A ring-segmented disc with patches of varied grass (value noise in vertex colours). */
function groundGeometry(radius: number, rnd: () => number): BufferGeometry {
  const rings = 40;
  const segments = 96;
  const base = new Color(PALETTE.outfield);
  const light = new Color(PALETTE.infield);
  const dry = new Color(0x9aa356);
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
  const positions: number[] = [0, -0.05, 0];
  const colours: number[] = [base.r, base.g, base.b];
  const uvs: number[] = [0, 0];
  const index: number[] = [];
  const c = new Color();
  for (let r = 1; r <= rings; r++) {
    const rad = radius * (r / rings) ** 1.6;
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      positions.push(x, -0.05, z);
      uvs.push(x / 8, z / 8);
      const n = noise(x, z);
      c.copy(base).lerp(n > 0 ? light : dry, Math.min(1, Math.abs(n) * 1.4));
      colours.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let k = 0; k < segments; k++) {
      const k1 = (k + 1) % segments;
      if (r === 0) {
        index.push(0, 1 + k1, 1 + k);
        continue;
      }
      const a = 1 + (r - 1) * segments + k;
      const b = 1 + (r - 1) * segments + k1;
      const d = 1 + r * segments + k;
      const e = 1 + r * segments + k1;
      index.push(a, b, d, b, e, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colours, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

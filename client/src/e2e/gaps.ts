/**
 * The e2e gap test's helpers (prompt 19, tests/e2e/gaps.e2e.mjs): the low camera views along
 * every kerb and track edge, a "trap" in the test colour under the drivable area, and the
 * pixel count. Test-only: imported by the e2e hooks, never by game code.
 *
 * How it finds a gap: the sky is hidden and the scene's background set to a colour nothing
 * else uses. Under the drivable and run-off area (barrier to barrier on a road course, the
 * apron's inner edge to the wall on an oval) a closed trough in that same colour faces
 * inwards, so it can only be seen from inside: through a gap in the surfaces above it. A ray
 * through a gap therefore shows the test colour, whether it would have reached the void or the
 * underside of the world. Rays that legitimately leave the world (past the edge of the ground
 * disc or the far plane, just below the horizon) are not counted.
 */
import {
  halfWidthAt,
  kerbAt,
  pitLayout,
  pitS,
  poseAt,
  type Side,
  surfaceHeight,
  type Track,
} from "@game/shared";
import {
  Color,
  Fog,
  type Mesh,
  type MeshBasicMaterial,
  type PerspectiveCamera,
  type Scene,
  Mesh as ThreeMesh,
  Vector3,
} from "three";
import { barrierDistance, ROADSIDE, roadStations } from "../render/road-mesh.js";
import { roadBarrierAt, roadGroundHeight } from "../render/road-venue-layout.js";
import type { CameraView } from "../render/scene.js";
import { unlitMaterial } from "../render/toon.js";
import { type ProfilePoint, type Station, stations, sweep } from "../render/track-geometry.js";
import { TRACKSIDE } from "../render/track-mesh.js";
import { toWorld } from "../render/world.js";

/**
 * The test colour: pure magenta, which no material, texture or fog in the game uses. It is
 * deliberately outside the palette (theme tokens), so it is written as linear RGB here, as
 * is the black of the distance pass: neither is a game colour.
 */
export const GAP_COLOUR = new Color(1, 0, 1);
const DISTANCE_BLACK = new Color(0, 0, 0);
/**
 * A road course's trough: its floor lies this far below each barrier's foot, its walls start
 * at the foot of the barrier's back (road-mesh.ts: 0.3 m below the foot), m. Where the road
 * runs lowest the floor is under the outfield, which then shows through a gap instead (the
 * road is 0.4 m above the outfield there).
 */
const TROUGH_DEPTH = 0.5;
const BARRIER_BACK_FOOT = 0.3;
/** The trough's floor is split into pieces at most this wide, m. */
const TROUGH_STEP = 4;

/** The widest the trough gets: its greatest distance from the centreline, m. */
function maxReach(track: Track): number {
  if (!track.def.road) return track.halfWidth + track.def.apronWidth + TRACKSIDE.wallThickness;
  let reach = 0;
  for (let s = 0; s < track.length; s += 2) {
    for (const side of ["left", "right"] as const) {
      reach = Math.max(
        reach,
        halfWidthAt(track, s) + barrierDistance(track, s, side) + ROADSIDE.barrierThickness,
      );
    }
  }
  return reach;
}
/** An oval's trough floor: just above the outfield disc (−0.05 m). */
const OVAL_FLOOR = -0.045;
/**
 * Top of an oval trough's wall at the apron's inner edge: below the infield grass (−0.02 m),
 * so a ray grazing along that edge never meets both at one depth.
 */
const OVAL_EDGE_TOP = -0.035;
/**
 * Near plane of the test's cameras, m: the game's 0.3 m would clip the ground in front of a
 * camera 0.3 m above a banked surface and show what lies under it.
 */
export const GAP_NEAR = 0.05;
/**
 * Only test-colour pixels closer than this count, m (depth along the view). The cameras stand
 * every 100–120 m round the lap and look both ways, so every stretch is checked from close
 * by; further out a slit is far below a pixel wide and the depth buffer cannot tell a 10 cm
 * lip from what lies a few metres behind it.
 */
export const GAP_RANGE = 250;
/** The distance pass fogs the trough to black over this depth, m. */
const DISTANCE_FOG = 1000;
/** The outfield disc's smallest radius (venue.ts, road-venue.ts) and the camera's far plane, m. */
const GROUND_RADIUS = 2300;
const FAR = 3400;

/** Height of the outfield disc under everything. */
export function gapWorldGround(track: Track): number {
  return track.def.road ? roadGroundHeight(track) + 0.03 : -0.05;
}

/** One camera of the gap test: where it is along the lap, which edge it watches, and the view. */
export interface GapView extends CameraView {
  readonly label: string;
  readonly s: number;
}

/** Result of one view: test-colour pixels below the horizon, and where the first one is. */
export interface GapCount {
  readonly pixels: number;
  /** Test-colour pixels not counted: their ray leaves the world, or they lie beyond `GAP_RANGE`. */
  readonly exempt: number;
  /** Bounding box of the counted pixels (x right, y down, in frame pixels), if any. */
  readonly box: readonly [number, number, number, number] | undefined;
  /** A few of the counted pixels (x right, y down), for looking into a failure. */
  readonly sample: readonly (readonly [number, number])[];
}

/**
 * The closed trough in the test colour under the drivable area (see the module comment),
 * swept over the same stations as the meshes so its walls lie on their chords. A road
 * course's runs from the back of one barrier to the other: its walls stand in the plane of
 * each barrier's back, from the back's foot (where the skirt starts) down, facing inwards, so
 * from the track they hide behind the barrier and from outside they face away; its floor lies
 * `TROUGH_DEPTH` below the barriers' feet. An oval's runs from the apron's inner edge (its
 * wall's top under the infield grass, behind the apron's lip) to the back of the outer wall.
 */
export function buildGapTrap(track: Track): Mesh {
  // The floor in pieces at most `TROUGH_STEP` wide (the same number at every station): very
  // large triangles that the near plane clips can cover a stray pixel beside them.
  const pieces = Math.ceil((2 * maxReach(track)) / TROUGH_STEP);
  const floor = (l: number, hl: number, r: number, hr: number): ProfilePoint[] =>
    Array.from({ length: pieces + 1 }, (_, i) => {
      const t = i / pieces;
      return [l + (r - l) * t, hl + (hr - hl) * t] as const;
    });
  const list = track.def.road ? roadStations(track) : stations(track, TRACKSIDE.spacing);
  const profile = track.def.road
    ? (st: Station): ProfilePoint[] => {
        const hw = halfWidthAt(track, st.s);
        const face = (side: Side) => hw + barrierDistance(track, st.s, side);
        const l = -(face("left") + ROADSIDE.barrierThickness);
        const r = face("right") + ROADSIDE.barrierThickness;
        const hl = surfaceHeight(track, st.s, -face("left"));
        const hr = surfaceHeight(track, st.s, face("right"));
        // Left wall top to bottom, the floor left to right, the right wall bottom to top: every
        // face looks into the trough (sweep's winding rules).
        return [
          [l, hl - BARRIER_BACK_FOOT],
          ...floor(l, hl - TROUGH_DEPTH, r, hr - TROUGH_DEPTH),
          [r, hr - BARRIER_BACK_FOOT],
        ];
      }
    : (st: Station): ProfilePoint[] => {
        const hw = track.halfWidth;
        const l = -hw - track.def.apronWidth;
        const r = hw + TRACKSIDE.wallThickness;
        const bankTop = Math.max(OVAL_FLOOR, surfaceHeight(track, st.s, hw) - 0.4);
        return [[l, OVAL_EDGE_TOP], ...floor(l, OVAL_FLOOR, r, OVAL_FLOOR), [r, bankTop]];
      };
  // No polygon offset: at grazing angles it would pull the trough in front of the road.
  const material = unlitMaterial({ color: GAP_COLOUR, fog: false });
  const mesh = new ThreeMesh(sweep(list, profile), material);
  mesh.name = "gap-trap";
  mesh.frustumCulled = false;
  return mesh;
}

/** Turns the gap mode on (sky hidden, test background, trap) or off (as before). */
export function setGapMode(scene: Scene, track: Track, on: boolean): void {
  const sky = scene.getObjectByName("sky");
  const old = scene.getObjectByName("gap-trap");
  if (old) {
    scene.remove(old);
    (old as Mesh).geometry.dispose();
  }
  if (on) {
    scene.userData.gapBackground ??= scene.background;
    scene.background = GAP_COLOUR.clone();
    scene.add(buildGapTrap(track));
  } else if (scene.userData.gapBackground !== undefined) {
    scene.background = scene.userData.gapBackground as Color;
    delete scene.userData.gapBackground;
  }
  if (sky) sky.visible = !on;
}

/**
 * Turns the distance pass on or off (gap mode only): the trough fades to black with depth
 * (scene fog from 0 to `DISTANCE_FOG`), so a second frame tells how far away each of its
 * pixels is; the bare background turns black. Everything else is fogged too, which does not
 * matter: only pixels that showed the test colour in the first frame are read.
 */
export function setGapDistance(scene: Scene, on: boolean): void {
  const trap = scene.getObjectByName("gap-trap") as Mesh | undefined;
  if (!trap) return;
  const material = trap.material as MeshBasicMaterial;
  if (on) {
    scene.userData.gapFog = scene.fog;
    scene.fog = new Fog(DISTANCE_BLACK, 0, DISTANCE_FOG);
    scene.background = DISTANCE_BLACK.clone();
  } else {
    scene.fog = (scene.userData.gapFog as Fog | null | undefined) ?? null;
    scene.background = GAP_COLOUR.clone();
    delete scene.userData.gapFog;
  }
  material.fog = on;
  material.needsUpdate = true;
}

/** Depth (m) of a pixel of the distance pass from its red channel (sRGB). */
function distanceOf(red: number): number {
  const c = red / 255;
  const linear = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  // Three.js fog: factor = smoothstep(0, DISTANCE_FOG, depth); the colour is (1 - factor).
  const factor = 1 - linear;
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2;
    if (mid * mid * (3 - 2 * mid) < factor) lo = mid;
    else hi = mid;
  }
  return lo * DISTANCE_FOG;
}

/** World point at distance `s` along the lap, `lateral` across, `up` above the ground there. */
function at(track: Track, s: number, lateral: number, up: number): number[] {
  const p = poseAt(track, ((s % track.length) + track.length) % track.length);
  const rx = Math.sin(p.heading);
  const ry = -Math.cos(p.heading);
  const w = toWorld(p.x + rx * lateral, p.y + ry * lateral, surfaceHeight(track, s, lateral) + up);
  return [w.x, w.y, w.z];
}

/** Distances along the lap to look at: every `step` m, plus the pit lane's entry and exit. */
function samples(track: Track, step: number): number[] {
  const count = Math.max(4, Math.round(track.length / step));
  const list = Array.from({ length: count }, (_, i) => (i * track.length) / count + 7);
  const lane = pitLayout(track);
  if (lane) {
    const taper = lane.def.taper;
    for (const u of [2, taper / 2, taper, lane.exitTaper, lane.length - taper / 2, lane.length - 2])
      list.push(pitS(lane, track, u));
  }
  return list;
}

/**
 * The gap test's cameras: 0.3–1.5 m above the ground, along and across each kerb and track
 * edge at grazing angles, on and beside the kerb, and from the run-off (an oval: the infield)
 * looking back at the road.
 */
export function gapViews(track: Track): GapView[] {
  const views: GapView[] = [];
  const view = (label: string, s: number, from: readonly number[], to: readonly number[]) =>
    views.push({ label, s: Math.round(s), position: from, target: to });
  if (track.def.road) {
    for (const s of samples(track, 100)) {
      for (const side of ["left", "right"] as const) {
        const sign = side === "left" ? -1 : 1;
        const hw = halfWidthAt(track, s);
        const k = kerbAt(track, s, side);
        const b = roadBarrierAt(track, s, side);
        const e = (d: number) => sign * (hw + d);
        const p = (ds: number, d: number, up: number) => at(track, s + ds, e(d), up);
        view(`${side} edge, along`, s, p(0, -1, 0.3), p(20, k, 0));
        view(`${side} edge, back`, s, p(0, -0.5, 0.5), p(-20, k + 0.5, 0));
        view(`${side} edge, across`, s, p(0, -4, 0.8), p(5, k + 2, 0));
        view(`${side} kerb, along`, s, p(0, Math.max(k, 0.6) / 2, 1), p(25, k, 0));
        const runoff = Math.max(k + 0.5, Math.min(k + 4, b - 1));
        view(`${side} run-off, back`, s, p(0, runoff, 1.5), p(10, -3, 0));
      }
    }
    return views;
  }
  const hw = track.halfWidth;
  const edge = -hw - track.def.apronWidth;
  for (const s of samples(track, 120)) {
    const p = (ds: number, lateral: number, up: number) => at(track, s + ds, lateral, up);
    view("track edge to apron, along", s, p(0, -hw + 1, 0.3), p(20, -hw - 1, 0));
    view("apron to infield, across", s, p(0, edge - 3, 0.4), p(6, edge + 1, 0));
    view("apron to infield, along", s, p(0, edge + 1, 0.5), p(20, edge, 0));
    view("infield, back", s, p(0, edge - 6, 1.5), p(10, 0, 0));
    view("wall base, along", s, p(0, hw - 1, 0.3), p(20, hw, 0));
    view("wall base, back", s, p(0, hw - 3, 1), p(-15, hw, 0.2));
  }
  return views;
}

const ray = new Vector3();

/**
 * Counts the test-colour pixels of a frame (RGBA, bottom row first) whose view ray points
 * below the horizon and would reach the outfield disc (at `world`) inside the world: only a
 * gap in the surfaces can show the test colour there. Rays that leave the world (past the edge
 * of the disc or the far plane) are counted as exempt. With `distance` (the same view's
 * distance pass), pixels further away than `GAP_RANGE` are exempt too; a pixel of bare
 * background has no depth, so the distance along its ray to the outfield stands in for it.
 */
export function countGapPixels(
  frame: { width: number; height: number; pixels: Uint8Array },
  camera: PerspectiveCamera,
  world: number,
  distance?: { pixels: Uint8Array },
): GapCount {
  const { width, height, pixels } = frame;
  const origin = camera.position;
  let count = 0;
  let exempt = 0;
  let box: [number, number, number, number] | undefined;
  const sample: [number, number][] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      // Exactly the test colour (255, 0, 255), give or take rounding.
      if ((pixels[i] ?? 0) < 253 || (pixels[i + 1] ?? 0) > 2 || (pixels[i + 2] ?? 0) < 253) {
        continue;
      }
      ray
        .set(((x + 0.5) / width) * 2 - 1, ((y + 0.5) / height) * 2 - 1, 0.5)
        .unproject(camera)
        .sub(origin)
        .normalize();
      if (ray.y >= 0) continue;
      const t = (origin.y - world) / -ray.y;
      const leaves =
        t > 0.95 * FAR ||
        Math.hypot(origin.x + ray.x * t, origin.z + ray.z * t) > 0.95 * GROUND_RADIUS;
      // How far: the trough's depth from the distance pass, or for the bare background (black
      // there: nothing drawn at all) the ray's distance to the outfield.
      const red = distance?.pixels[i];
      const far = red !== undefined && (red === 0 ? t : distanceOf(red)) > GAP_RANGE;
      if (leaves || far) {
        exempt++;
        continue;
      }
      count++;
      const row = height - 1 - y;
      if (count % 7 === 1 && sample.length < 6) sample.push([x, row]);
      box = box
        ? [Math.min(box[0], x), Math.min(box[1], row), Math.max(box[2], x), Math.max(box[3], row)]
        : [x, row, x, row];
    }
  }
  return { pixels: count, exempt, box, sample };
}

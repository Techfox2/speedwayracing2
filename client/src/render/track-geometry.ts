import { poseAt, surfaceHeight, type Track } from "@game/shared";
import { BufferAttribute, BufferGeometry } from "three";
import { toWorld } from "./world.js";

/**
 * Geometry that follows the track data from @game/shared exactly: the racing surface,
 * markings, apron, wall, fence and pit road are swept along the centreline, so what is
 * drawn lines up with what the simulation uses (no exported mesh can drift from it).
 */

/** A cross-section position along the track. */
export interface Station {
  readonly s: number;
  readonly heading: number;
  readonly x: number;
  readonly y: number;
  /** Unit vector to the right of the direction of travel (sim coordinates). */
  readonly rx: number;
  readonly ry: number;
}

/** The station at distance `s` along the lap. */
export function stationAt(track: Track, s: number): Station {
  const pose = poseAt(track, s);
  return {
    s,
    heading: pose.heading,
    x: pose.x,
    y: pose.y,
    rx: Math.sin(pose.heading),
    ry: -Math.cos(pose.heading),
  };
}

/**
 * Stations at the distances `list` (ascending). A list that runs round the whole lap, from 0
 * to the track's length, ends on an exact copy of its first station's position (prompt 19), so
 * a sweep closes on itself at the line without a hairline crack.
 */
export function stationsAt(track: Track, list: readonly number[]): Station[] {
  const out = list.map((s) => stationAt(track, s));
  const first = out[0];
  const last = out.at(-1);
  if (first && last && out.length > 1 && first.s === 0 && last.s === track.length) {
    out[out.length - 1] = { ...first, s: track.length };
  }
  return out;
}

/** Stations every `spacing` metres from s0 to s1 (the whole lap by default). */
export function stations(track: Track, spacing: number, s0 = 0, s1 = track.length): Station[] {
  const count = Math.max(1, Math.round((s1 - s0) / spacing));
  const list: number[] = [];
  for (let i = 0; i < count; i++) list.push(s0 + ((s1 - s0) * i) / count);
  list.push(s1);
  return stationsAt(track, list);
}

/** A profile point: lateral offset (+ = right of travel) and absolute height. */
export type ProfilePoint = readonly [lateral: number, height: number];

export interface SweepOptions {
  /** UV per vertex (default none). `along` is the station's s, `across` the profile index. */
  readonly uv?: (along: number, across: number, point: ProfilePoint) => readonly [number, number];
  /** Vertex colour per vertex, linear RGB (default none). */
  readonly colour?: (along: number, point: ProfilePoint) => readonly [number, number, number];
}

/**
 * Sweeps a profile along stations into an indexed triangle grid. Faces point along
 * (profile direction) × (direction of travel), so order the points: left to right for a
 * surface seen from above, bottom to top for a face seen from the left (infield) side,
 * top to bottom for a face seen from the right (outside).
 */
export function sweep(
  list: readonly Station[],
  profile: (station: Station) => readonly ProfilePoint[],
  options: SweepOptions = {},
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colours: number[] = [];
  let width = 0;
  for (const st of list) {
    const points = profile(st);
    width = points.length;
    points.forEach((point, j) => {
      const [lateral, height] = point;
      const p = toWorld(st.x + st.rx * lateral, st.y + st.ry * lateral, height);
      positions.push(p.x, p.y, p.z);
      if (options.uv) uvs.push(...options.uv(st.s, j, point));
      if (options.colour) colours.push(...options.colour(st.s, point));
    });
  }
  const index: number[] = [];
  for (let i = 0; i < list.length - 1; i++) {
    for (let j = 0; j < width - 1; j++) {
      const a = i * width + j;
      const b = a + 1;
      const c = a + width;
      const d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  if (options.uv) geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  if (options.colour) {
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(colours), 3));
  }
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Profile across the surface at lateral offsets `laterals`, `lift` above the data. */
export function surfaceProfile(
  track: Track,
  laterals: readonly number[],
  lift = 0,
): (st: Station) => ProfilePoint[] {
  return (st) => laterals.map((l) => [l, surfaceHeight(track, st.s, l) + lift] as const);
}

/**
 * Evenly spaced values from a to b (inclusive), at most `step` apart. The ends are exactly a
 * and b, so two profiles that meet at a shared value share their edge vertices.
 */
export function range(a: number, b: number, step: number): number[] {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => (i === n ? b : a + ((b - a) * i) / n));
}

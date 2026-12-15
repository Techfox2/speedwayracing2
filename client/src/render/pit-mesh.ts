/**
 * The pit lane's meshes (prompt 15), drawn from the shared pit-lane data (`pitSection`,
 * `pitLayout`, `pitBox` in @game/shared), so what you see is what the physics collides with:
 * the paved lane from its open entry to its exit, the pit wall between the track and the
 * lane, the low garage wall along its outer edge, the pit-in and pit-out lines, the line
 * between the fast lane and the box row, and a painted box for each car. One builder for the
 * ovals and the road courses: only the ground height differs.
 */
import {
  PIT_BOX_WALL_GAP,
  PIT_FAST_LANE_GAP,
  pitLayout,
  pitS,
  pitSection,
  surfaceHeight,
  type Track,
} from "@game/shared";
import type { BufferGeometry, Group, MeshToonMaterial } from "three";
import { Mesh } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ENV, SWATCH } from "../theme/tokens.js";
import type { QualityPreset } from "./quality.js";
import { PIT_GARAGE_WALL_THICKNESS } from "./road-venue-layout.js";
import { tag, toonMaterial } from "./toon.js";
import { type ProfilePoint, type Station, stations, sweep } from "./track-geometry.js";

/** Pit lane dressing, m. */
export const PIT_MESH = {
  /** Cross-sections every this many metres. */
  spacing: 2,
  wallHeight: 1.1,
  garageWallHeight: 0.5,
  garageWallThickness: PIT_GARAGE_WALL_THICKNESS,
  lineWidth: 0.2,
  /** A box's painted outline: its length and width (a car is about 5 × 2 m). */
  boxLength: 7,
  boxWidth: 3.4,
  /** Lift of the paved lane above the ground under it, and of its painted lines. */
  laneLift: 0.008,
  lift: 0.012,
  /** The lane's edges turn down this far below the ground under it, m. */
  lipDepth: 0.04,
} as const;

/** The u ranges (along the lane) where the pit wall stands, as one run. */
function wallRun(track: Track): { u0: number; u1: number } | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  let u0: number | undefined;
  let u1 = 0;
  for (let u = 0; u <= layout.length; u += 0.5) {
    const sec = pitSection(track, pitS(layout, track, u));
    if (sec?.wall) {
      u0 ??= u;
      u1 = u;
    }
  }
  return u0 === undefined ? undefined : { u0, u1 };
}

/**
 * Adds the pit lane of `track` to `group`, if it has one. `flat` puts the lane on flat ground
 * at height 0 (an oval's infield) instead of on the track's surface height (a road course).
 */
export function buildPitMeshes(
  track: Track,
  group: Group,
  preset: QualityPreset,
  white: MeshToonMaterial,
  flat: boolean,
): void {
  const layout = pitLayout(track);
  if (!layout) return;
  const { sign } = layout;
  // Track distance of lane position u, unwrapped so the stations run on across the line.
  const sAt = (u: number) => layout.def.entry + u;
  const height = (s: number, lateral: number) => (flat ? 0 : surfaceHeight(track, s, lateral));
  const point = (st: Station, d: number, lift = 0): ProfilePoint => [
    sign * d,
    height(st.s, sign * d) + lift,
  ];
  // Profiles run left to right in lateral terms.
  const ordered = (points: ProfilePoint[]) => (sign > 0 ? points : points.reverse());
  const section = (st: Station) => {
    // (The end stations may round a hair outside the lane.)
    const sec =
      pitSection(track, st.s) ?? pitSection(track, st.s - 1e-6) ?? pitSection(track, st.s + 1e-6);
    if (!sec) throw new Error(`no pit section at ${st.s}`);
    return sec;
  };
  const add = (geometry: BufferGeometry | undefined, mat: MeshToonMaterial, cast = false) => {
    if (!geometry) return;
    const mesh = new Mesh(geometry, mat);
    mesh.receiveShadow = preset.shadows;
    mesh.castShadow = cast && preset.shadows;
    group.add(tag(mesh, "ground"));
  };
  const merged = (parts: BufferGeometry[]) => {
    const out = mergeGeometries(parts, false) ?? undefined;
    for (const p of parts) p.dispose();
    return out;
  };

  const all = stations(track, PIT_MESH.spacing, sAt(0), sAt(layout.length));

  // The paved lane: from the track edge in the open entry and exit, from the pit wall behind it.
  // It lies a little above the ground under it, so both edges turn down past that ground in a
  // lip (prompt 19: no slit along its edges). Each lip's top point is doubled: the zero-width
  // strip between keeps the lane's shading flat to its edges.
  add(
    sweep(all, (st) => {
      const sec = section(st);
      const top = PIT_MESH.laneLift;
      const lip = -PIT_MESH.lipDepth;
      return ordered([
        point(st, sec.pavedIn, lip),
        point(st, sec.pavedIn, top),
        point(st, sec.pavedIn, top),
        point(st, sec.laneOut, top),
        point(st, sec.laneOut, top),
        point(st, sec.laneOut, lip),
      ]);
    }),
    toonMaterial({ color: ENV.pitRoad }),
  );

  // Painted lines: fast lane / box row, and the pit-in and pit-out lines across the lane.
  const lines: BufferGeometry[] = [];
  const boxRow = PIT_BOX_WALL_GAP + PIT_FAST_LANE_GAP / 2;
  const half = PIT_MESH.lineWidth / 2;
  lines.push(
    sweep(stations(track, PIT_MESH.spacing, sAt(layout.pitIn), sAt(layout.pitOut)), (st) => {
      const sec = section(st);
      const d = sec.laneOut - boxRow;
      return ordered([point(st, d - half, PIT_MESH.lift), point(st, d + half, PIT_MESH.lift)]);
    }),
  );
  for (const u of [layout.pitIn, layout.pitOut]) {
    lines.push(
      sweep(
        stations(track, PIT_MESH.lineWidth * 2, sAt(u), sAt(u) + PIT_MESH.lineWidth * 2),
        (st) => {
          const sec = section(st);
          return ordered([
            point(st, sec.pavedIn, PIT_MESH.lift),
            point(st, sec.laneOut, PIT_MESH.lift),
          ]);
        },
      ),
    );
  }
  // A box outline per car: two lines along and two across.
  for (const u of layout.boxes) {
    const s0 = sAt(u - PIT_MESH.boxLength / 2);
    const s1 = sAt(u + PIT_MESH.boxLength / 2);
    const middle = (st: Station) => section(st).laneOut - PIT_BOX_WALL_GAP;
    for (const off of [-PIT_MESH.boxWidth / 2, PIT_MESH.boxWidth / 2]) {
      lines.push(
        sweep(stations(track, 1, s0, s1), (st) => {
          const d = middle(st) + off;
          return ordered([point(st, d - half, PIT_MESH.lift), point(st, d + half, PIT_MESH.lift)]);
        }),
      );
    }
    for (const s of [s0, s1 - PIT_MESH.lineWidth]) {
      lines.push(
        sweep(stations(track, PIT_MESH.lineWidth, s, s + PIT_MESH.lineWidth), (st) => {
          const d = middle(st);
          return ordered([
            point(st, d - PIT_MESH.boxWidth / 2, PIT_MESH.lift),
            point(st, d + PIT_MESH.boxWidth / 2, PIT_MESH.lift),
          ]);
        }),
      );
    }
  }
  add(merged(lines), white);

  // The pit wall: its track-side face, the top and its lane-side face.
  const run = wallRun(track);
  if (run) {
    const list = stations(track, PIT_MESH.spacing / 2, sAt(run.u0), sAt(run.u1));
    const top = (st: Station, d: number) => point(st, d, PIT_MESH.wallHeight);
    add(
      sweep(list, (st) => {
        const sec = section(st);
        // Through the exit the wall's track-side face never comes inside the track edge.
        const near = Math.max(sec.wallIn, sec.edge);
        const far = Math.max(sec.laneIn, near + 0.05);
        return ordered([point(st, near), top(st, near), top(st, far), point(st, far)]);
      }),
      toonMaterial({ color: ENV.concreteLight }),
      true,
    );
  }

  // The garage wall along the outer edge, the whole length.
  add(
    sweep(all, (st) => {
      const sec = section(st);
      const d0 = sec.laneOut;
      const d1 = d0 + PIT_MESH.garageWallThickness;
      return ordered([
        point(st, d0),
        point(st, d0, PIT_MESH.garageWallHeight),
        point(st, d1, PIT_MESH.garageWallHeight),
        point(st, d1),
      ]);
    }),
    toonMaterial({ color: SWATCH.ink }),
  );
}

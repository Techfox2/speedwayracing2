import {
  halfWidthAt,
  kerbAt,
  type RoadSpan,
  type RunoffSurface,
  type Side,
  surfaceHeight,
  type Track,
} from "@game/shared";
import { type BufferGeometry, Group, Mesh, type MeshToonMaterial, type Texture } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ENV, type EnvironmentColours, SWATCH } from "../theme/tokens.js";
import { buildPitMeshes } from "./pit-mesh.js";
import type { QualityPreset } from "./quality.js";
import { roadBarrierAt as barrierAt, roadGroundHeight } from "./road-venue-layout.js";
import { checkerTexture, paddingTexture } from "./textures.js";
import { type MeshCategory, tag, toonMaterial } from "./toon.js";
import { type ProfilePoint, type Station, stations, sweep } from "./track-geometry.js";

/**
 * Road-course and street-circuit track meshes (prompt 14): a racing surface whose width
 * changes, painted edge lines, red and white kerbs, run-off of grass, gravel or paved
 * strips, and barriers on both sides, all at the shared surface height (elevation and
 * camber included). Everything is swept from the shared road data, so what is drawn is
 * exactly where the physics puts each surface.
 */
export const ROADSIDE = {
  /** Cross-sections every this many metres. */
  spacing: 3,
  /** Lateral spacing of points across the racing surface, m. */
  surfaceStep: 1.5,
  edgeLineInset: 0.3,
  edgeLineWidth: 0.25,
  /** Kerb stripes: red and white blocks of this length, m. */
  kerbStripe: 2,
  /** The ridged kerb is drawn this far above the track, m (the physics keeps it flat). */
  kerbLift: 0.03,
  barrierHeight: 1.1,
  barrierThickness: 0.5,
  /** Ground falls away behind the barrier: horizontal run per metre of drop, and at least this run, m. */
  skirtRunPerDrop: 2.2,
  skirtMinRun: 6,
  startLineDepth: 1.2,
} as const;

const LIFT = 0.004;
const RUNOFF_COLOURS = (env: EnvironmentColours): Record<RunoffSurface, number> => ({
  grass: env.ground,
  gravel: ENV.gravel,
  paved: ENV.runoffPaved,
});

/** A profile where each point gives its lateral offset at the station. */
type LateralProfile = (st: Station) => readonly number[];

function onSurface(track: Track, laterals: LateralProfile, lift = 0) {
  return (st: Station): ProfilePoint[] =>
    laterals(st).map((l) => [l, surfaceHeight(track, st.s, l) + lift] as const);
}

/** Lateral offset `d` metres out from the edge of the racing surface on `side`. */
function out(track: Track, s: number, side: Side, d: number): number {
  const hw = halfWidthAt(track, s);
  return side === "left" ? -(hw + d) : hw + d;
}

/** Where each span runs: [s0, s1) for every span, the last to the end of the lap. */
function spanRanges(track: Track): { span: RoadSpan; s0: number; s1: number }[] {
  const spans = track.def.road?.spans ?? [];
  return spans.map((span, i) => ({
    span,
    s0: span.s0,
    s1: (spans[i + 1] as RoadSpan | undefined)?.s0 ?? track.length,
  }));
}

/** Short pieces from `from` to `to`: `length` long with `gap` between (kerb stripes). */
function pieces(
  track: Track,
  from: number,
  to: number,
  length: number,
  gap: number,
  profile: (st: Station) => readonly ProfilePoint[],
): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  for (let s = from; s < to - 0.01; s += length + gap) {
    const end = Math.min(to, s + length);
    parts.push(sweep(stations(track, Math.min(1, end - s), s, end), profile));
  }
  return parts;
}

function merged(parts: readonly BufferGeometry[]): BufferGeometry | undefined {
  if (parts.length === 0) return undefined;
  const geometry = mergeGeometries([...parts], false) ?? undefined;
  for (const p of parts) p.dispose();
  return geometry;
}

export interface RoadMeshes {
  readonly group: Group;
  readonly textures: readonly Texture[];
}

/** Builds every mesh of a track with road data (`track.def.road`). */
export function buildRoadMeshes(
  track: Track,
  preset: QualityPreset,
  env: EnvironmentColours,
): RoadMeshes {
  const R = ROADSIDE;
  const group = new Group();
  group.name = "track";
  const checker = checkerTexture();
  const padding = paddingTexture();
  const textures: Texture[] = [checker, padding];
  const add = (
    geometry: BufferGeometry | undefined,
    mat: MeshToonMaterial,
    category: MeshCategory = "ground",
    cast = false,
  ) => {
    if (!geometry) return;
    const mesh = new Mesh(geometry, mat);
    mesh.receiveShadow = preset.shadows;
    mesh.castShadow = cast && preset.shadows;
    tag(mesh, category);
    group.add(mesh);
  };
  const decal = (color: number, order = 2) =>
    toonMaterial({
      color,
      polygonOffset: true,
      polygonOffsetFactor: -order,
      polygonOffsetUnits: -order,
    });
  const all = stations(track, R.spacing);
  let maxHalf = 0;
  for (const st of all) maxHalf = Math.max(maxHalf, halfWidthAt(track, st.s));
  const across = Math.max(2, Math.ceil((2 * maxHalf) / R.surfaceStep));
  const fractions = Array.from({ length: across + 1 }, (_, i) => -1 + (2 * i) / across);

  // Racing surface: as wide as the data says at each station.
  add(
    sweep(
      all,
      onSurface(track, (st) => fractions.map((f) => f * halfWidthAt(track, st.s))),
    ),
    toonMaterial({ color: ENV.asphalt }),
  );

  // Edge lines, just inside each edge.
  const lineAt = (st: Station, side: Side) => {
    const hw = halfWidthAt(track, st.s);
    const a = hw - R.edgeLineInset;
    const b = a - R.edgeLineWidth;
    return side === "left" ? [-a, -b] : [b, a];
  };
  add(
    merged([
      sweep(
        all,
        onSurface(track, (st) => lineAt(st, "left"), LIFT),
      ),
      sweep(
        all,
        onSurface(track, (st) => lineAt(st, "right"), LIFT),
      ),
    ]),
    decal(ENV.paint),
    "decal",
  );

  // Start/finish: a chequered band across the full width.
  checker.repeat.set((2 * halfWidthAt(track, 0)) / 4.8, 1);
  add(
    sweep(
      stations(track, R.startLineDepth, 0, R.startLineDepth),
      onSurface(track, (st) => [-halfWidthAt(track, st.s), halfWidthAt(track, st.s)], LIFT * 2),
      {
        uv: (s, j) => [j, s / R.startLineDepth],
      },
    ),
    toonMaterial({
      map: checker,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    "decal",
  );

  // Kerbs: a red strip with white blocks on it, where the data has a kerb.
  const red: BufferGeometry[] = [];
  const white: BufferGeometry[] = [];
  for (const { span, s0, s1 } of spanRanges(track)) {
    for (const side of ["left", "right"] as const) {
      if (span[side].kerb <= 0) continue;
      const kerb = (st: Station) => {
        const k = kerbAt(track, st.s, side);
        return side === "left"
          ? [out(track, st.s, side, k), out(track, st.s, side, 0)]
          : [out(track, st.s, side, 0), out(track, st.s, side, k)];
      };
      red.push(sweep(stations(track, 1, s0, s1), onSurface(track, kerb, R.kerbLift)));
      white.push(
        ...pieces(
          track,
          s0,
          s1,
          R.kerbStripe,
          R.kerbStripe,
          onSurface(track, kerb, R.kerbLift + LIFT),
        ),
      );
    }
  }
  add(merged(red), toonMaterial({ color: ENV.kerbRed }));
  add(merged(white), decal(ENV.kerbWhite), "decal");

  // Run-off between the kerb and the barrier, one mesh per surface.
  const runoff: Record<RunoffSurface, BufferGeometry[]> = { grass: [], gravel: [], paved: [] };
  for (const { span, s0, s1 } of spanRanges(track)) {
    for (const side of ["left", "right"] as const) {
      // The profile needs the same number of points at every station of a sweep.
      const list = stations(track, R.spacing, s0, s1);
      const widest = Math.max(...list.map((st) => barrierAt(track, st.s, side)));
      const most = Math.max(2, Math.ceil(widest / 4) + 1);
      const even = (st: Station) => {
        const k = kerbAt(track, st.s, side);
        const b = Math.max(k, barrierAt(track, st.s, side));
        const ds = Array.from({ length: most }, (_, i) => k + ((b - k) * i) / (most - 1));
        const laterals = ds.map((d) => out(track, st.s, side, d));
        return side === "left" ? laterals.reverse() : laterals;
      };
      runoff[span[side].runoff].push(sweep(list, onSurface(track, even, -LIFT)));
    }
  }
  const colours = RUNOFF_COLOURS(env);
  for (const surface of ["grass", "gravel", "paved"] as const) {
    add(merged(runoff[surface]), toonMaterial({ color: colours[surface] }));
  }

  // Barriers on both sides: padded face, an ink cap and a concrete back.
  const groundY = roadGroundHeight(track);
  const faces: BufferGeometry[] = [];
  const caps: BufferGeometry[] = [];
  const backs: BufferGeometry[] = [];
  const skirts: BufferGeometry[] = [];
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? -1 : 1;
    const face = (st: Station) => out(track, st.s, side, barrierAt(track, st.s, side));
    const base = (st: Station) => surfaceHeight(track, st.s, face(st));
    const top = (st: Station) => base(st) + R.barrierHeight;
    const back = (st: Station) => face(st) + sign * R.barrierThickness;
    // Faces seen from the track: bottom to top on the right, top to bottom on the left.
    const order = <T>(a: T, b: T): [T, T] => (side === "right" ? [a, b] : [b, a]);
    faces.push(
      sweep(
        all,
        (st) => order<ProfilePoint>([face(st), base(st)], [face(st), top(st)]) as ProfilePoint[],
        { uv: (s, j) => [s / 4, side === "right" ? j : 1 - j] },
      ),
    );
    caps.push(sweep(all, (st) => order<ProfilePoint>([face(st), top(st)], [back(st), top(st)])));
    backs.push(
      sweep(all, (st) =>
        // Seen from outside: top to bottom on the right, bottom to top on the left.
        order<ProfilePoint>([back(st), top(st)], [back(st), base(st) - 0.3]),
      ),
    );
    // Behind the barrier the ground falls (or rises) to the flat outfield.
    skirts.push(
      sweep(all, (st) => {
        const drop = Math.max(0, base(st) - 0.3 - groundY);
        const run = Math.max(R.skirtMinRun, drop * R.skirtRunPerDrop);
        return order<ProfilePoint>([back(st), base(st) - 0.3], [back(st) + sign * run, groundY]);
      }),
    );
  }
  padding.repeat.set(1, 1);
  add(merged(faces), toonMaterial({ map: padding }), "ground", true);
  add(merged(caps), toonMaterial({ color: SWATCH.ink }));
  add(merged(backs), toonMaterial({ color: ENV.concrete }));
  add(merged(skirts), toonMaterial({ color: env.bank }));
  // The pit lane (prompt 15), on the run-off at the surface's height.
  buildPitMeshes(track, group, preset, decal(ENV.paint), false);
  // The flat outfield itself comes with the venue (road-venue.ts), at the same height.
  return { group, textures };
}

import {
  halfWidthAt,
  kerbAt,
  poseAt,
  type RunoffSurface,
  roadSideAt,
  type Side,
  surfaceHeight,
  type Track,
} from "@game/shared";
import {
  type BufferGeometry,
  Color,
  Group,
  Mesh,
  type MeshToonMaterial,
  type Texture,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ENV, type EnvironmentColours, SWATCH } from "../theme/tokens.js";
import { buildPitMeshes } from "./pit-mesh.js";
import type { QualityPreset } from "./quality.js";
import { roadBarrierAt as barrierAt, roadGroundHeight } from "./road-venue-layout.js";
import { checkerTexture, kerbTexture, paddingTexture } from "./textures.js";
import { type MeshCategory, tag, toonMaterial } from "./toon.js";
import { type ProfilePoint, type Station, stations, stationsAt, sweep } from "./track-geometry.js";

/**
 * Road-course and street-circuit track meshes (prompt 14): a racing surface whose width
 * changes, painted edge lines, red and white kerbs, run-off of grass, gravel or paved
 * strips, and barriers on both sides, all at the shared surface height (elevation and
 * camber included). Everything is swept from the shared road data, so what is drawn is
 * exactly where the physics puts each surface.
 *
 * Watertight (prompt 19): the racing surface, the kerbs, the run-off and the barrier are all
 * swept over one list of stations (`roadStations`), and each meets its neighbour on the same
 * edge points (same lateral offset, same height), so no slit can open between them at any
 * distance. A kerb is a closed, low ridge whose feet sit on those shared edges; where a kerb
 * starts or ends (a span boundary) its cross-section shrinks to nothing over a few centimetres,
 * which closes its ends. Behind each barrier a skirt runs down to the outfield. Only paint
 * (edge lines, the start line) sits on a surface with a lift and a polygon offset.
 */
export const ROADSIDE = {
  /** Cross-sections at most this many metres apart (on straights and gentle bends)... */
  spacing: 3,
  /** ... closer in tight corners, so the heading turns at most this much between them (rad)... */
  maxTurn: 0.035,
  /** ... but at least this far apart, m. */
  minSpacing: 1,
  /** A kerb starts or ends over this distance at a span boundary, m. */
  kerbEnd: 0.05,
  /** Lateral spacing of points across the racing surface, and at most across the run-off, m. */
  surfaceStep: 1.5,
  runoffStep: 4,
  edgeLineInset: 0.3,
  edgeLineWidth: 0.25,
  /** Kerb stripes: red and white blocks of this length, m. */
  kerbStripe: 2,
  /** The ridged kerb's top is drawn this far above the track, m (the physics keeps it flat). */
  kerbLift: 0.03,
  /** Its sloped sides: horizontal run from the ground to the top, m. */
  kerbSlope: 0.15,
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

/** Distance from the track edge to the barrier face on `side`: never inside the kerb. */
export function barrierDistance(track: Track, s: number, side: Side): number {
  return Math.max(kerbAt(track, s, side), barrierAt(track, s, side));
}

/** Turn of the centreline over a metre at `s`, rad (its curvature, 1/m). */
function turnAt(track: Track, s: number): number {
  const a = poseAt(track, Math.max(0, s - 0.5)).heading;
  const b = poseAt(track, Math.min(track.length, s + 0.5)).heading;
  return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
}

/**
 * The stations every part of a road course is swept over (prompt 19): at most `spacing`
 * apart, closer in tight corners, and at every span boundary a pair (`kerbEnd` before it and
 * on it), so a kerb starts and ends where the data says. Every sweep of the road uses this
 * list or a run of it, so neighbouring surfaces share their edge vertices exactly.
 */
export function roadStations(track: Track): Station[] {
  const R = ROADSIDE;
  const L = track.length;
  const bounds = new Set<number>();
  for (const { s0 } of track.def.road?.spans ?? []) {
    if (s0 > R.kerbEnd && s0 < L) {
      bounds.add(s0 - R.kerbEnd);
      bounds.add(s0);
    }
  }
  const marks: number[] = [];
  for (let s = 0; s < L - R.minSpacing / 2; ) {
    marks.push(s);
    const turn = turnAt(track, s);
    s += Math.min(R.spacing, Math.max(R.minSpacing, R.maxTurn / Math.max(turn, 1e-9)));
  }
  // No sliver next to a boundary pair: drop regular marks that crowd it.
  const near = (s: number) => [...bounds].some((b) => Math.abs(s - b) < R.minSpacing / 3);
  const list = [...marks.filter((s) => s === 0 || !near(s)), ...bounds, L];
  list.sort((a, b) => a - b);
  return stationsAt(track, list);
}

/**
 * Index runs of `list` where `has` holds, each widened by one station at both ends (where it
 * does not hold, so a kerb's cross-section starts and ends at nothing). A run that reaches
 * the end of the lap carries on in the one from the start.
 */
function runsWhere(list: readonly Station[], has: (st: Station) => boolean): Station[][] {
  const runs: Station[][] = [];
  let i = 0;
  while (i < list.length) {
    if (!has(list[i] as Station)) {
      i++;
      continue;
    }
    const from = Math.max(0, i - 1);
    while (i < list.length && has(list[i] as Station)) i++;
    runs.push(list.slice(from, Math.min(list.length, i + 1)));
  }
  return runs;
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
  const kerbStripes = kerbTexture();
  const textures: Texture[] = [checker, padding, kerbStripes];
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
  const all = roadStations(track);
  let maxHalf = 0;
  for (const st of all) maxHalf = Math.max(maxHalf, halfWidthAt(track, st.s));
  const across = Math.max(2, Math.ceil((2 * maxHalf) / R.surfaceStep));
  const fractions = Array.from({ length: across + 1 }, (_, i) =>
    i === across ? 1 : -1 + (2 * i) / across,
  );

  // Racing surface: as wide as the data says at each station; its edges are exactly ±hw,
  // where the kerb (or the run-off) starts.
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

  // Kerbs: a closed, low ridge with red and white stripes, where the data has a kerb. Its
  // inner foot is the racing surface's edge, its outer foot the run-off's inner edge.
  const kerbs: BufferGeometry[] = [];
  for (const side of ["left", "right"] as const) {
    const profile = (st: Station): ProfilePoint[] => {
      const k = kerbAt(track, st.s, side);
      const r = Math.min(R.kerbSlope, k / 2);
      const top = k > 0 ? R.kerbLift : 0;
      const points = (
        [
          [0, 0],
          [r, top],
          [k - r, top],
          [k, 0],
        ] as const
      ).map(([d, lift]): ProfilePoint => {
        const l = out(track, st.s, side, d);
        return [l, surfaceHeight(track, st.s, l) + lift];
      });
      return side === "left" ? points.reverse() : points;
    };
    for (const run of runsWhere(all, (st) => kerbAt(track, st.s, side) > 0)) {
      kerbs.push(sweep(run, profile, { uv: (s, j) => [s / (2 * R.kerbStripe), j / 3] }));
    }
  }
  add(merged(kerbs), toonMaterial({ map: kerbStripes }));

  // Run-off between the kerb and the barrier at the surface's own height: one sweep per side
  // round the whole lap, so there is no seam between spans. Its inner edge is the kerb's
  // outer foot (or the track edge), its outer edge the barrier's foot. Each
  // station is coloured for its span's surface (grass, gravel or paved), changing over the
  // `kerbEnd` step at a span boundary.
  const colours = RUNOFF_COLOURS(env);
  const tint: Record<RunoffSurface, Color> = {
    grass: new Color(colours.grass),
    gravel: new Color(colours.gravel),
    paved: new Color(colours.paved),
  };
  const runoff: BufferGeometry[] = [];
  for (const side of ["left", "right"] as const) {
    // Points about `runoffStep` apart across the widest run-off of the side (the same number at
    // every station): very long, thin triangles crack where the camera's near plane clips them.
    const widest = Math.max(
      ...all.map((st) => barrierDistance(track, st.s, side) - kerbAt(track, st.s, side)),
    );
    const most = Math.max(2, Math.ceil(widest / R.runoffStep) + 1);
    const edges = (st: Station) => {
      const k = kerbAt(track, st.s, side);
      const b = barrierDistance(track, st.s, side);
      const laterals = Array.from({ length: most }, (_, i) =>
        out(track, st.s, side, i === most - 1 ? b : k + ((b - k) * i) / (most - 1)),
      );
      return side === "left" ? laterals.reverse() : laterals;
    };
    runoff.push(
      sweep(all, onSurface(track, edges), {
        colour: (s) => {
          const c = tint[roadSideAt(track, s, side)?.runoff ?? "grass"];
          return [c.r, c.g, c.b];
        },
      }),
    );
  }
  add(merged(runoff), toonMaterial({ vertexColors: true }));

  // Barriers on both sides: padded face, an ink cap and a concrete back.
  const groundY = roadGroundHeight(track);
  const faces: BufferGeometry[] = [];
  const caps: BufferGeometry[] = [];
  const backs: BufferGeometry[] = [];
  const skirts: BufferGeometry[] = [];
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? -1 : 1;
    // The face's foot is the run-off's outer edge (the same point at every station).
    const face = (st: Station) => out(track, st.s, side, barrierDistance(track, st.s, side));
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

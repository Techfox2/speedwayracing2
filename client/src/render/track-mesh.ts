import { surfaceHeight, type Track } from "@game/shared";
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  type MeshToonMaterial,
  Quaternion,
  type Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ENV, SWATCH } from "../theme/tokens.js";
import type { QualityPreset } from "./quality.js";
import { checkerTexture, fenceTexture, paddingTexture } from "./textures.js";
import { type MeshCategory, type ToonOptions, tag, toonMaterial } from "./toon.js";
import { range, type Station, stations, surfaceProfile, sweep } from "./track-geometry.js";
import { toWorld } from "./world.js";

/** Layout of everything that runs alongside the racing surface, in metres. */
export const TRACKSIDE = {
  /** Cross-sections every this many metres. */
  spacing: 4,
  /** Lateral spacing of the cross-section points on the curved apron, m. */
  apronStep: 0.5,
  /** Coloured band on the apron where the banking starts. */
  bandWidth: 0.8,
  edgeLineInset: 0.4,
  edgeLineWidth: 0.35,
  laneDash: { length: 3, gap: 6, width: 0.15 },
  startLineDepth: 1.2,
  wallThickness: 0.6,
  /** The fence stands this far behind the wall's inner face, on the wall cap. */
  fenceInset: 0.3,
  fenceHeight: 3.6,
  fenceLean: { length: 0.9, angle: (35 * Math.PI) / 180 },
  /** Grass bank behind the wall: horizontal run per metre of drop. */
  embankmentRun: 2.2,
  /**
   * Pit lane on the infield side of the front straight (lateral offsets are negative).
   * Visual only. TODO(open-question #31): the pit wall has no collision.
   */
  pit: {
    s0: -185,
    s1: 185,
    taper: 55,
    wallNear: -17.0,
    wallFar: -17.6,
    wallHeight: 1.1,
    roadFar: -30,
    stallLength: 12,
  },
  infieldHeight: -0.02,
} as const;

const LIFT = 0.004;

/**
 * Inner edge of the paved apron (its width and curved shape come from the shared track
 * data). TODO(open-question #30): physics still treats the apron as grass.
 */
function infieldEdge(track: Track): number {
  return -track.halfWidth - track.def.apronWidth;
}

/** The darker racing groove low in the track: a flat painted band (lateral range, m). */
const GROOVE = { from: -6.2, to: 0.6 } as const;

function material(params: ToonOptions) {
  return toonMaterial(params);
}

function decal(params: ToonOptions, order = 2) {
  return material({
    polygonOffset: true,
    polygonOffsetFactor: -order,
    polygonOffsetUnits: -order,
    ...params,
  });
}

/** Short pieces of a lateral strip (dashed lines, pit-box lines). */
function dashes(
  track: Track,
  from: number,
  to: number,
  length: number,
  gap: number,
  lateral0: number,
  lateral1: number,
  lift = LIFT,
): BufferGeometry | undefined {
  const parts: BufferGeometry[] = [];
  for (let s = from; s + length <= to; s += length + gap) {
    parts.push(
      sweep(
        stations(track, length, s, s + length),
        surfaceProfile(track, [lateral0, lateral1], lift),
      ),
    );
  }
  const merged = mergeGeometries(parts, false) ?? undefined;
  for (const p of parts) p.dispose();
  return merged;
}

export interface TrackMeshes {
  readonly group: Group;
  readonly textures: readonly Texture[];
}

/**
 * Racing surface, markings, apron, infield, outer wall with padding and cap, grass bank,
 * catch-fence mesh and the pit lane. Built from the shared track data at load time.
 */
export function buildTrackMeshes(track: Track, preset: QualityPreset): TrackMeshes {
  const group = new Group();
  group.name = "track";
  const hw = track.halfWidth;
  const T = TRACKSIDE;
  const all = stations(track, T.spacing);
  const checker = checkerTexture();
  const padding = paddingTexture();
  const textures: Texture[] = [checker, padding];
  const add = (
    geometry: BufferGeometry | undefined,
    mat: MeshToonMaterial,
    receive = true,
    category: MeshCategory = "ground",
  ) => {
    if (!geometry) return undefined;
    const mesh = new Mesh(geometry, mat);
    mesh.receiveShadow = receive && preset.shadows;
    tag(mesh, category);
    group.add(mesh);
    return mesh;
  };

  // Racing surface: flat asphalt with a darker painted groove low in the track.
  add(sweep(all, surfaceProfile(track, range(-hw, hw, 1.5))), material({ color: ENV.asphalt }));
  add(
    sweep(all, surfaceProfile(track, range(GROOVE.from, GROOVE.to, 1.5), LIFT / 2)),
    decal({ color: ENV.groove }, 1),
    true,
    "decal",
  );

  // Markings: painted edge lines, a dashed lane line, the chequered start/finish line.
  const white = decal({ color: ENV.paint });
  const lines = [
    sweep(
      all,
      surfaceProfile(track, [-hw + T.edgeLineInset, -hw + T.edgeLineInset + T.edgeLineWidth], LIFT),
    ),
    sweep(
      all,
      surfaceProfile(track, [hw - T.edgeLineInset - T.edgeLineWidth, hw - T.edgeLineInset], LIFT),
    ),
    dashes(
      track,
      6,
      track.length - 6,
      T.laneDash.length,
      T.laneDash.gap,
      -T.laneDash.width / 2,
      T.laneDash.width / 2,
    ),
  ].filter((g): g is BufferGeometry => g !== undefined);
  add(mergeGeometries(lines, false) ?? undefined, white, true, "decal");
  for (const l of lines) l.dispose();
  checker.repeat.set((2 * hw) / 4.8, 1);
  add(
    sweep(
      stations(track, T.startLineDepth, 0, T.startLineDepth),
      surfaceProfile(track, [-hw, hw], LIFT * 2),
      {
        uv: (s, _j, p) => [(p[0] + hw) / (2 * hw), s / T.startLineDepth],
      },
    ),
    decal({ map: checker }, 3),
    true,
    "decal",
  );

  // Apron below the banking: it curves from flat at the infield up to the banking (the
  // shared surface), with a coloured band where the banking starts.
  const edge = infieldEdge(track);
  add(
    sweep(all, surfaceProfile(track, range(edge, -hw, T.apronStep))),
    material({ color: ENV.apron }),
  );
  add(
    sweep(all, surfaceProfile(track, range(-hw - T.bandWidth, -hw, T.apronStep / 2), LIFT)),
    decal({ color: SWATCH.periwinkle }),
    true,
    "decal",
  );

  // Infield grass: a fan from the middle of the oval to the apron's inner edge.
  add(infieldGeometry(all, edge), material({ color: ENV.grassLight }));

  // Outer wall: padded inner face, an ink cap line, concrete back, then a grass bank.
  const top = (st: Station) => surfaceHeight(track, st.s, hw) + track.def.wallHeight;
  padding.repeat.set(1, 1);
  add(
    sweep(
      all,
      (st) => [
        [hw, surfaceHeight(track, st.s, hw)],
        [hw, top(st)],
      ],
      {
        uv: (s, j) => [s / 4, j],
      },
    ),
    material({ map: padding }),
  );
  add(
    sweep(all, (st) => [
      [hw, top(st)],
      [hw + T.wallThickness, top(st)],
    ]),
    material({ color: SWATCH.ink }),
  );
  const bankTop = (st: Station) => surfaceHeight(track, st.s, hw) - 0.4;
  add(
    sweep(all, (st) => [
      [hw + T.wallThickness, top(st)],
      [hw + T.wallThickness, bankTop(st)],
    ]),
    material({ color: ENV.concrete }),
  );
  add(
    sweep(all, (st) => [
      [hw + T.wallThickness, bankTop(st)],
      [hw + T.wallThickness + 1.5 + T.embankmentRun * Math.max(0, bankTop(st)), -0.04],
    ]),
    material({ color: ENV.grass }),
  );

  // Catch-fence mesh on the wall cap, leaning over the track at the top.
  if (preset.fenceMesh) {
    const fence = fenceTexture();
    textures.push(fence);
    const lean = T.fenceLean;
    const f = hw + T.fenceInset;
    add(
      sweep(
        all,
        (st) => [
          [f, top(st)],
          [f, top(st) + T.fenceHeight],
          [
            f - lean.length * Math.sin(lean.angle),
            top(st) + T.fenceHeight + lean.length * Math.cos(lean.angle),
          ],
        ],
        { uv: (s, j) => [s / 1.5, [0, T.fenceHeight, T.fenceHeight + lean.length][j] ?? 0] },
      ),
      material({ map: fence, alphaTest: 0.5, side: DoubleSide }),
      false,
      "decal",
    );
  }

  buildPitLane(track, group, white, preset);
  return { group, textures };
}

function buildPitLane(
  track: Track,
  group: Group,
  white: MeshToonMaterial,
  preset: QualityPreset,
): void {
  const P = TRACKSIDE.pit;
  const pitStations = stations(track, TRACKSIDE.spacing, P.s0, P.s1);
  const road = toonMaterial({ color: ENV.pitRoad });
  const parts = [
    sweep(
      pitStations,
      () => [
        [P.roadFar, 0.01],
        [P.wallFar, 0.01],
      ],
      {
        uv: (s, _j, p) => [p[0] / 8, s / 8],
      },
    ),
  ];
  // Entry and exit: the road narrows to meet the apron.
  const edge = infieldEdge(track);
  for (const [a, b, wide] of [
    [P.s0 - P.taper, P.s0, 1],
    [P.s1, P.s1 + P.taper, 0],
  ] as const) {
    const list = stations(track, 5, a, b);
    parts.push(
      sweep(
        list,
        (st) => {
          const t = (st.s - a) / (b - a);
          const k = wide ? t : 1 - t;
          return [
            [edge + (P.roadFar - edge) * k, 0.01],
            [edge, 0.01],
          ];
        },
        { uv: (s, _j, p) => [p[0] / 8, s / 8] },
      ),
    );
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const roadMesh = new Mesh(merged ?? undefined, road);
  roadMesh.receiveShadow = preset.shadows;
  group.add(tag(roadMesh, "ground"));

  // Painted lines: along the pit wall, and a box line between stalls.
  const lineParts = [
    sweep(pitStations, () => [
      [P.wallFar - 0.6, 0.016],
      [P.wallFar - 0.45, 0.016],
    ]),
    dashes(track, P.s0, P.s1, 0.15, P.stallLength - 0.15, P.roadFar, P.roadFar + 6, 0.016),
  ].filter((g): g is BufferGeometry => g !== undefined);
  group.add(tag(new Mesh(mergeGeometries(lineParts, false) ?? undefined, white), "decal"));
  for (const p of lineParts) p.dispose();

  // Pit wall: pit side up, across the top, track side down.
  const wallParts = [
    sweep(pitStations, () => [
      [P.wallFar, 0],
      [P.wallFar, P.wallHeight],
      [P.wallNear, P.wallHeight],
      [P.wallNear, 0],
    ]),
  ];
  const wall = new Mesh(
    mergeGeometries(wallParts, false) ?? undefined,
    toonMaterial({ color: ENV.concreteLight }),
  );
  wall.castShadow = preset.shadows;
  wall.receiveShadow = preset.shadows;
  group.add(tag(wall, "ground"));
  const cap = sweep(pitStations, () => [
    [P.wallFar - 0.02, P.wallHeight + 0.01],
    [P.wallNear + 0.02, P.wallHeight + 0.01],
  ]);
  group.add(tag(new Mesh(cap, toonMaterial({ color: SWATCH.ink })), "ground"));
}

/** A fan of triangles from the middle of the oval to the infield edge. */
function infieldGeometry(list: readonly Station[], edge: number): BufferGeometry {
  const ring = list.map((st) => [st.x + st.rx * edge, st.y + st.ry * edge] as const);
  let cx = 0;
  let cy = 0;
  for (const [x, y] of ring) {
    cx += x / ring.length;
    cy += y / ring.length;
  }
  const h = TRACKSIDE.infieldHeight;
  const positions: number[] = [];
  const uvs: number[] = [];
  const centre = toWorld(cx, cy, h);
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    if (!a || !b) continue;
    const pa = toWorld(a[0], a[1], h);
    const pb = toWorld(b[0], b[1], h);
    // The ring runs counter-clockwise seen from above, so (centre, a, b) faces up.
    positions.push(centre.x, centre.y, centre.z, pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
    uvs.push(cx / 6, cy / 6, a[0] / 6, a[1] / 6, b[0] / 6, b[1] / 6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** World transforms of the catch-fence posts along the wall cap. */
export function fencePostMatrices(track: Track, spacing: number): Matrix4[] {
  const list = stations(track, spacing);
  list.pop(); // the last station is the first one again
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  return list.map((st) => {
    const lateral = track.halfWidth + TRACKSIDE.fenceInset;
    const p = toWorld(
      st.x + st.rx * lateral,
      st.y + st.ry * lateral,
      surfaceHeight(track, st.s, track.halfWidth) + track.def.wallHeight,
    );
    q.setFromAxisAngle(up, st.heading);
    return new Matrix4().compose(p, q, new Vector3(1, 1, 1));
  });
}

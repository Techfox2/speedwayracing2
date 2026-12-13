/**
 * Where everything around an oval goes, worked out from its track data alone (prompt 08):
 * pit road, grandstands, light towers, billboards, the paddock, the car park, scenery and
 * the hills. Pure numbers (no Three.js), so it is tested on every track. venue.ts and
 * track-mesh.ts turn it into meshes. Nothing here branches on a track id.
 */
import {
  bendsOf,
  MAJOR_TURN_ANGLE,
  pitS,
  pitSection,
  poseAt,
  projectToTrack,
  type SceneryKind,
  pitLayout as sharedPitLayout,
  type Track,
  type TrackData,
  type VenueTheme,
} from "@game/shared";

/** Gantry and footbridge props are built per track width (venue_props_01.py). */
export const gantryName = (width: number): string => `gantry_w${width}`;
export const footbridgeName = (width: number): string => `footbridge_w${width}`;

/**
 * The footbridge's stair towers (venue_props_01.py `footbridge`): 4 m square, their centres
 * this far past the track's edges (outer, beyond the wall; inner, in the infield), m.
 */
export const FOOTBRIDGE_TOWERS = { outer: 8, inner: 14, half: 2 } as const;
/** The gantry legs' footings (venue_props_01.py `gantry`): 1.5 m along the track, m. */
export const GANTRY_FOOTING_ALONG = 1.5;
/** ... and 1.5 m across it, or the pit wall's thickness where the leg stands on the wall. */
export const GANTRY_FOOTING_ACROSS = 1.5;

/** Grandstand section length and depth behind its front edge (venue_props_01.py), m. */
export const STAND_LENGTH = 24;
export const STAND_DEPTH = 14.6;
export const TALL_STAND_DEPTH = 29.3;

/**
 * The pit road on the infield side of the line, laterals negative (inside), for placing the
 * pit garages and keeping the paddock clear of them. Read from the shared pit-lane data
 * (prompt 15) where the track has a pit lane: the garages stand one per box behind the garage
 * wall. s0..s1 spans the boxes.
 */
export interface PitLayout {
  readonly s0: number;
  readonly s1: number;
  readonly taper: number;
  /** The pit wall's track-side and lane-side faces, and its height. */
  readonly wallNear: number;
  readonly wallFar: number;
  readonly wallHeight: number;
  /** Behind the garage wall: where the garages' fronts stand. */
  readonly roadFar: number;
  readonly stallLength: number;
}

/** The garages stand this far behind the lane's outer edge (the garage wall), m. */
const GARAGE_SETBACK = 0.4;

/** Without pit-lane data: the pit road never runs longer than this either side of the line, m. */
const PIT_MAX_HALF = 260;
/** ... and runs this far into the first turn's entry spiral (share of the spiral). */
const PIT_SPIRAL_SHARE = 0.375;

/** A bend of at least 60°: one of the oval's two turns (not a tri-oval kink). */
export function majorTurns(track: Track): { s0: number; s1: number; apex: number }[] {
  return bendsOf(track.def.segments)
    .filter((b) => b.angle >= MAJOR_TURN_ANGLE)
    .map((b) => ({ s0: b.s0, s1: b.s1, apex: (b.s0 + b.s1) / 2 }));
}

/** Length of the segment that starts at `s` (the first turn's entry spiral). */
function segmentAt(track: Track, s: number): { length: number; radius: number } {
  for (const seg of track.segments) {
    if (s >= seg.s0 - 1e-6 && s < seg.s0 + seg.length) {
      return { length: seg.length, radius: seg.def.kind === "arc" ? seg.def.radius : 0 };
    }
  }
  return { length: 0, radius: 0 };
}

/** The radius of the first turn's constant-radius part, m. */
function turnRadius(track: Track): number {
  for (const seg of track.segments)
    if (seg.def.kind === "arc" && seg.length > 50) {
      if (Math.abs(seg.def.angle) >= MAJOR_TURN_ANGLE) return seg.def.radius;
    }
  return 150;
}

export function pitLayout(track: Track): PitLayout {
  const lane = sharedPitLayout(track);
  const first = lane?.boxes[0];
  const last = lane?.boxes[lane.boxes.length - 1];
  if (lane && first !== undefined && last !== undefined) {
    // Box positions as distances from the line (negative before it).
    const sOf = (u: number) => {
      const s = lane.def.entry + u;
      return s > track.length / 2 ? s - track.length : s;
    };
    const spacing = lane.def.boxSpacing;
    const sec = pitSection(track, pitS(lane, track, (first + last) / 2));
    const laneIn = sec?.laneIn ?? track.halfWidth;
    const laneOut = sec?.laneOut ?? track.halfWidth;
    return {
      s0: sOf(first) - spacing / 2,
      s1: sOf(last) + spacing / 2,
      taper: lane.def.taper,
      wallNear: -(laneIn - lane.def.wallThickness),
      wallFar: -laneIn,
      wallHeight: 1.1,
      roadFar: -(laneOut + GARAGE_SETBACK),
      stallLength: spacing,
    };
  }
  const turn1 = majorTurns(track)[0];
  const spiral = turn1 ? segmentAt(track, turn1.s0).length : 0;
  const half = Math.min((turn1?.s0 ?? 140) + PIT_SPIRAL_SHARE * spiral, PIT_MAX_HALF);
  const wallNear = -(track.halfWidth + track.def.apronWidth + 4);
  return {
    s0: -half,
    s1: half,
    taper: 55,
    wallNear,
    wallFar: wallNear - 0.6,
    wallHeight: 1.1,
    roadFar: wallNear - 13,
    stallLength: 12,
  };
}

/** A prop beside the track: distance along the lap and lateral offset (right = outside). */
export interface TrackSpot {
  readonly s: number;
  readonly lateral: number;
}

export type StandZone = "front" | "turn1" | "turn2" | "back";

export interface StandGroup {
  readonly zone: StandZone;
  readonly tall: boolean;
  readonly sections: readonly TrackSpot[];
}

/** A prop in the frame of the start line: u along the front stretch, v into the infield. */
export interface FrameSpot {
  readonly u: number;
  readonly v: number;
  /** Turn about the vertical, relative to the line's heading. */
  readonly yaw: number;
}

export interface Rect {
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

export interface Paddock {
  readonly media: readonly FrameSpot[];
  readonly garages: readonly FrameSpot[];
  readonly trucks: readonly FrameSpot[];
  readonly pylon: FrameSpot | undefined;
  /** The concrete under it all (frame rectangle), or undefined if nothing fits. */
  readonly ground: Rect | undefined;
}

export interface SceneryItem {
  readonly kind: SceneryKind;
  readonly x: number;
  readonly y: number;
}

export interface VenueLayout {
  readonly theme: VenueTheme;
  /** The start line's pose: the frame of the paddock and car park. */
  readonly frame: { readonly x: number; readonly y: number; readonly heading: number };
  readonly pit: PitLayout;
  readonly stands: readonly StandGroup[];
  readonly lightTowers: readonly TrackSpot[];
  /** Billboards behind the outer wall (outside) or in the turn infields (inside). */
  readonly billboards: readonly (TrackSpot & {
    readonly inside: boolean;
    readonly brand: number;
  })[];
  readonly paddock: Paddock;
  readonly carPark: Rect;
  /** Farthest point of the track's outer edge from the origin, m. */
  readonly radius: number;
  /** Inner radius of the near hill ring, m. */
  readonly hillsInner: number;
  /** Coastal venues: sim y of the shoreline (the sea lies beyond, to the north). */
  readonly shoreY: number | undefined;
}

/** World (sim) position of a frame spot. */
export function framePoint(layout: VenueLayout, u: number, v: number): { x: number; y: number } {
  const { x, y, heading } = layout.frame;
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return { x: x + u * c - v * s, y: y + u * s + v * c };
}

/** A point `lateral` metres right of the centreline at distance s (sim axes). */
export function besideTrack(track: Track, s: number, lateral: number) {
  const pose = poseAt(track, s);
  return {
    x: pose.x + Math.sin(pose.heading) * lateral,
    y: pose.y - Math.cos(pose.heading) * lateral,
    heading: pose.heading,
  };
}

/**
 * Walks `count` sections from `s0` in direction `dir`, keeping `step` metres between them at
 * `lateral` (wider outside a turn of radius `radius`, so sections stay side by side).
 */
function sectionsAlong(
  s0: number,
  count: number,
  lateral: number,
  dir: 1 | -1,
  radius: number,
  depth: number,
): TrackSpot[] {
  const step =
    radius > 0 ? (STAND_LENGTH * radius) / (radius + lateral + depth / 2 - 1.3) : STAND_LENGTH;
  return Array.from({ length: count }, (_, k) => ({ s: s0 + dir * k * step, lateral }));
}

/** Margin kept between paddock buildings and the racing surface's inner edge, m. */
const PADDOCK_CLEARANCE = 10;
/** Gap between paddock rows, m. */
const ROW_GAP = 6;

/** How far inside the inner edge of the track a point is (negative = on or outside it). */
function infieldDepth(track: Track, x: number, y: number): number {
  const p = projectToTrack(track, x, y);
  return -p.lateral - track.halfWidth - track.def.apronWidth;
}

function buildPaddock(track: Track, layout: Omit<VenueLayout, "paddock">): Paddock {
  // Buildings stay clear of the pit garages (behind the pit road) everywhere.
  const clear = -layout.pit.roadFar + PADDOCK_CLEARANCE - track.halfWidth - track.def.apronWidth;
  const fits = (r: Rect) => {
    for (const u of [r.u0, (r.u0 + r.u1) / 2, r.u1]) {
      for (const v of [r.v0, (r.v0 + r.v1) / 2, r.v1]) {
        const p = framePoint(layout as VenueLayout, u, v);
        if (infieldDepth(track, p.x, p.y) < clear) return false;
      }
    }
    return true;
  };
  // First clear row behind the pit road.
  let v = 0;
  while (v < 400 && !fits({ u0: -2, u1: 2, v0: v, v1: v })) v += 2;
  const media: FrameSpot[] = [];
  const garages: FrameSpot[] = [];
  const trucks: FrameSpot[] = [];
  let pylon: FrameSpot | undefined;
  const placed: Rect[] = [];
  const take = (r: Rect) => {
    placed.push(r);
    return true;
  };
  // Rows from the pit road inwards; a row that does not fit is skipped.
  type Row = { height: number; place: (v: number) => boolean };
  const rows: Row[] = [
    {
      height: 16,
      place: (v0) => {
        const r = { u0: -12, u1: 12, v0, v1: v0 + 16 };
        if (!fits(r)) return false;
        media.push({ u: 0, v: v0 + 2, yaw: Math.PI });
        const pr = { u0: -152, u1: -148, v0, v1: v0 + 2 };
        if (fits(pr)) {
          pylon = { u: -150, v: v0, yaw: 0 };
          take(pr);
        }
        return take(r);
      },
    },
    {
      height: 13,
      place: (v0) => {
        let any = false;
        for (const u of [-50, 50]) {
          const r = { u0: u - 18, u1: u + 18, v0, v1: v0 + 13 };
          if (fits(r)) {
            garages.push({ u, v: v0 + 1, yaw: Math.PI });
            any = take(r);
          }
        }
        return any;
      },
    },
    ...[0, 1].map(
      (row): Row => ({
        height: 8,
        place: (v0) => {
          let any = false;
          for (let k = 0; k < 7; k++) {
            const u = -90 + k * 30 + row * 8;
            const r = { u0: u - 8, u1: u + 8, v0, v1: v0 + 3 };
            if (fits(r)) {
              trucks.push({ u, v: v0 + 1.5, yaw: row === 0 ? 0 : Math.PI });
              any = take(r);
            }
          }
          return any;
        },
      }),
    ),
    {
      height: 13,
      place: (v0) => {
        const r = { u0: -18, u1: 18, v0, v1: v0 + 13 };
        if (!fits(r)) return false;
        garages.push({ u: 0, v: v0 + 12, yaw: 0 });
        return take(r);
      },
    },
  ];
  let cursor = v + 8;
  for (const row of rows) {
    if (row.place(cursor)) cursor += row.height + ROW_GAP;
  }
  const ground =
    placed.length === 0
      ? undefined
      : {
          u0: Math.min(...placed.map((r) => r.u0)) - 8,
          u1: Math.max(...placed.map((r) => r.u1)) + 8,
          v0: Math.min(...placed.map((r) => r.v0)) - 8,
          v1: Math.max(...placed.map((r) => r.v1)) + 8,
        };
  return { media, garages, trucks, pylon, ground };
}

/** Light towers: about one per 145 m of lap. */
const TOWER_SPACING = 145;

export function venueLayout(track: Track, data: TrackData): VenueLayout {
  const theme = data.venue;
  const hw = track.halfWidth;
  const turns = majorTurns(track);
  const turn1 = turns[0] ?? { s0: 140, s1: 731, apex: 436 };
  const radius = turnRadius(track);
  const spiral = segmentAt(track, turn1.s0).length;
  const L = track.length;
  const g = theme.grandstands;

  // Grandstands: the front stretch (centred on the line), round the outside of both turns
  // from just into the entry spiral, and the back straight.
  const stands: StandGroup[] = [];
  const frontLat = hw + 16;
  const frontDepth = g.tall ? TALL_STAND_DEPTH : STAND_DEPTH;
  const front = Array.from({ length: g.front }, (_, k) => ({
    s: (k - (g.front - 1) / 2) * STAND_LENGTH,
    lateral: frontLat,
  }));
  stands.push({ zone: "front", tall: g.tall, sections: front });
  const turnLat = hw + 20;
  const turnStart = turn1.s0 + 0.75 * spiral;
  stands.push({
    zone: "turn1",
    tall: false,
    sections: sectionsAlong(turnStart, g.turns, turnLat, 1, radius, STAND_DEPTH),
  });
  stands.push({
    zone: "turn2",
    tall: false,
    sections: sectionsAlong(L - turnStart, g.turns, turnLat, -1, radius, STAND_DEPTH),
  });
  stands.push({
    zone: "back",
    tall: false,
    sections: Array.from({ length: g.back }, (_, k) => ({
      s: L / 2 + (k - (g.back - 1) / 2) * STAND_LENGTH,
      lateral: hw + 16,
    })),
  });

  // Is a point along the lap covered by a stand? Then a tower stands behind it.
  const covering = (s: number) => {
    for (const group of stands) {
      const depth = group.tall ? TALL_STAND_DEPTH : STAND_DEPTH;
      for (const sec of group.sections) {
        const d = Math.abs(((s - sec.s + L * 1.5) % L) - L / 2);
        if (d < STAND_LENGTH * 0.75) return sec.lateral + depth;
      }
    }
    return undefined;
  };
  const towers = Math.max(6, Math.round(L / TOWER_SPACING));
  const lightTowers = Array.from({ length: towers }, (_, k) => {
    const s = ((k + 0.5) / towers) * L;
    const behind = covering(s);
    return { s, lateral: behind === undefined ? hw + 34 : behind + 8 };
  });

  // Billboards: six along the back straight (the longest straight), one in each turn infield.
  const back = track.segments.reduce((a, b) =>
    b.def.kind === "straight" && b.length > a.length ? b : a,
  );
  const boardStep = Math.min(56, (back.length - 40) / 5);
  const back0 = back.s0 + (back.length - 5 * boardStep) / 2;
  const billboards = [
    ...Array.from({ length: 6 }, (_, k) => ({
      s: back0 + k * boardStep,
      lateral: hw + 15,
      inside: false,
      brand: k,
    })),
    ...turns
      .slice(0, 2)
      .map((t, k) => ({ s: t.apex, lateral: hw + 22, inside: true, brand: 6 + k })),
  ];

  // Extent and hills.
  let extent = 0;
  for (let s = 0; s < L; s += 10) {
    const p = poseAt(track, s);
    extent = Math.max(extent, Math.hypot(p.x, p.y) + hw);
  }
  const start = poseAt(track, 0);
  const opposite = poseAt(track, L / 2);
  const shoreY =
    theme.shoreDistance === undefined ? undefined : opposite.y + hw + theme.shoreDistance;
  const frontHalf = (g.front * STAND_LENGTH) / 2;
  const parkLat = hw + 16 + frontDepth + 17;
  const partial = {
    theme,
    frame: { x: start.x, y: start.y, heading: start.heading },
    pit: pitLayout(track),
    stands,
    lightTowers,
    billboards,
    carPark: {
      u0: -Math.min(170, frontHalf + 40),
      u1: Math.min(170, frontHalf + 40),
      v0: -(parkLat + 63),
      v1: -parkLat,
    },
    radius: extent,
    hillsInner: Math.max(1150, extent + 350),
    shoreY,
  };
  return { ...partial, paddock: buildPaddock(track, partial) };
}

/** Is a frame point inside a rectangle (with a margin)? */
function inRect(r: Rect, u: number, v: number, margin = 0): boolean {
  return u > r.u0 - margin && u < r.u1 + margin && v > r.v0 - margin && v < r.v1 + margin;
}

/** Frame coordinates of a sim point. */
export function toFrame(layout: VenueLayout, x: number, y: number): { u: number; v: number } {
  const { heading } = layout.frame;
  const dx = x - layout.frame.x;
  const dy = y - layout.frame.y;
  return {
    u: dx * Math.cos(heading) + dy * Math.sin(heading),
    v: -dx * Math.sin(heading) + dy * Math.cos(heading),
  };
}

/** Scenery kinds weighted by the theme's mix. */
function pickKind(theme: VenueTheme, r: number): SceneryKind {
  const entries = Object.entries(theme.scenery) as [SceneryKind, number][];
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let t = r * total;
  for (const [kind, w] of entries) {
    t -= w;
    if (t <= 0) return kind;
  }
  return entries[entries.length - 1]?.[0] ?? "bush";
}

/**
 * Scenery (trees, palms, cacti, rocks, bushes) in a wide ring outside the oval and some in
 * the infield, clear of the stands, car park, paddock, pit road and the sea. `count` is the
 * preset's number for the Proving Oval; bigger venues get proportionally more, up to 1.6×.
 */
export function scatterScenery(
  track: Track,
  layout: VenueLayout,
  count: number,
  rnd: () => number,
): SceneryItem[] {
  const hw = track.halfWidth;
  const target = Math.round(count * Math.min(1.6, Math.max(0.6, track.length / 1742)));
  const result: SceneryItem[] = [];
  const frontHalf = (layout.theme.grandstands.front * STAND_LENGTH) / 2;
  let guard = 0;
  while (result.length < target && guard++ < target * 30) {
    const s = rnd() * track.length;
    const infield = rnd() < 0.18;
    const lateral = infield ? -(hw + 45 + rnd() * 60) : hw + 62 + rnd() * 150;
    const p = besideTrack(track, s, lateral);
    const f = toFrame(layout, p.x, p.y);
    if (!infield) {
      // Not in front of the main stand or on the car park.
      if (Math.abs(f.u) < frontHalf + 110 && f.v < 0 && f.v > -300) continue;
      if (layout.shoreY !== undefined && p.y > layout.shoreY - 40) continue;
    } else {
      if (infieldDepth(track, p.x, p.y) < 20) continue;
      const ground = layout.paddock.ground;
      if (ground && inRect(ground, f.u, f.v, 25)) continue;
      if (Math.abs(f.u) < Math.abs(layout.pit.s0) && f.v < -layout.pit.roadFar + 20) continue;
    }
    if (result.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 36)) continue;
    result.push({ kind: pickKind(layout.theme, rnd()), x: p.x, y: p.y });
  }
  return result;
}

/** Bushes along the paddock's edges and in a band outside the turns, clear of stands. */
export function scatterBushes(
  track: Track,
  layout: VenueLayout,
  count: number,
  rnd: () => number,
): { x: number; y: number }[] {
  const hw = track.halfWidth;
  const out: { x: number; y: number }[] = [];
  const ground = layout.paddock.ground;
  const frontHalf = (layout.theme.grandstands.front * STAND_LENGTH) / 2;
  for (let k = 0; k < count; k++) {
    if (k % 3 === 0 && ground) {
      const u = ground.u0 + 5 + rnd() * (ground.u1 - ground.u0 - 10);
      const v = (rnd() < 0.5 ? ground.v0 : ground.v1) + (rnd() - 0.5) * 4;
      const p = framePoint(layout, u, v);
      if (infieldDepth(track, p.x, p.y) > 8) out.push(p);
      continue;
    }
    const s = rnd() * track.length;
    const lateral = hw + 40 + rnd() * 14;
    const p = besideTrack(track, s, lateral);
    const f = toFrame(layout, p.x, p.y);
    if (Math.abs(f.u) < frontHalf + 60 && f.v < 0) continue;
    if (layout.shoreY !== undefined && p.y > layout.shoreY - 30) continue;
    out.push({ x: p.x, y: p.y });
  }
  return out;
}

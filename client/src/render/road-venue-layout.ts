/**
 * Where everything around a road course or street circuit goes (prompt 14 part 4), worked
 * out from its track data alone, as venue-layout.ts does for ovals: pit garages along the
 * pit straight, the main grandstands opposite them, grandstands outside the slowest corners,
 * marshal posts at every corner, billboards, the start/finish gantry, a paddock and car park,
 * scenery, and on a street circuit rows of city blocks and catch fences on the close walls.
 * Pure numbers (no Three.js), so it is tested on every road layout; road-venue.ts turns it
 * into meshes. Nothing here branches on a track id.
 *
 * Everything stands on the flat outfield (`groundY`), beyond each barrier and the bank that
 * falls from it to the outfield (road-mesh.ts), and clear of every other part of the track
 * and of everything placed before it.
 */
import {
  curvatureAt,
  barrierAt as dataBarrierAt,
  halfWidthAt,
  pitLayout,
  pitSection,
  poseAt,
  projectToTrack,
  type SceneryKind,
  type Side,
  startGantrySpan,
  surfaceHeight,
  type Track,
  type TrackData,
  type VenueTheme,
} from "@game/shared";
import { type Rect, STAND_DEPTH, STAND_LENGTH } from "./venue-layout.js";

/** The pit lane's garage wall is this thick, m (pit-mesh.ts draws it). */
export const PIT_GARAGE_WALL_THICKNESS = 0.4;

/**
 * The barrier's distance from the track edge on `side` at `s`: the track data's, or along the
 * pit lane on its side (prompt 15) the back of the lane's garage wall, where the physics puts
 * the limit too. Everything beside a road course (meshes, props, paddock) uses this.
 */
export function roadBarrierAt(track: Track, s: number, side: Side): number {
  const lane = pitLayout(track);
  const sec =
    lane && (lane.sign > 0 ? "right" : "left") === side ? pitSection(track, s) : undefined;
  if (!sec) return dataBarrierAt(track, s, side);
  return sec.laneOut - sec.edge + PIT_GARAGE_WALL_THICKNESS;
}

export const ROAD_VENUE = {
  /** Samples along the lap for the outfield height and the corner search, m. */
  sampleStep: 3,
  /** Barrier thickness and the bank behind it (as road-mesh.ts draws them). */
  barrierThickness: 0.5,
  bankRunPerDrop: 2.2,
  bankMinRun: 6,
  /** Props stand this far beyond the foot of the bank, m. */
  propGap: 3,
  /** Pit garages (pit_stall props, 12 m each) along the pit side of the pit straight. */
  pitStalls: 10,
  stallLength: 12,
  stallDepth: 7,
  /** A corner turns at least this much (radians); slower corners first get grandstands. */
  cornerMinAngle: (30 * Math.PI) / 180,
  /** Curvature above this counts as turning, 1/m. */
  cornerMinCurvature: 1 / 600,
  cornerStandCorners: 2,
  billboardLength: 12,
  billboardSpacing: 40,
  /** City blocks (street circuits): pavement in front, size and spacing, m. */
  cityPavement: 4,
  cityWidth: 22,
  cityDepth: 16,
  cityStep: 23,
  /** The grid of blocks that fills the rest of the city: street width, how far it reaches
   * beyond the circuit, and how far it keeps from the barriers, m. */
  cityStreet: 12,
  cityFillMargin: 160,
  cityFillClearance: 14,
  /** Catch fences on barriers no further than this from the kerb, m. */
  fenceMaxBarrier: 5,
} as const;

/** A prop beside the track: where along the lap, how far out (right +), where, which way. */
export interface RoadSpot {
  readonly s: number;
  readonly lateral: number;
  readonly x: number;
  readonly y: number;
  /** Turn about the vertical: the prop's front (local -Z) faces the track. */
  readonly yaw: number;
}

export interface Corner {
  readonly s0: number;
  readonly s1: number;
  readonly apex: number;
  /** Signed angle turned (+ = left), radians. */
  readonly angle: number;
  readonly minRadius: number;
}

export type CityBlockKind = "city_block_low" | "city_block_mid" | "city_block_tall";

export interface RoadVenueLayout {
  readonly theme: VenueTheme;
  /** Height of the flat outfield (as road-mesh.ts). */
  readonly groundY: number;
  /** The start line's pose: the frame of the paddock and car park (as venue-layout.ts). */
  readonly frame: { readonly x: number; readonly y: number; readonly heading: number };
  /** The straight through the line, m along the lap (s0 is negative: before the line). */
  readonly mainStraight: { readonly s0: number; readonly s1: number };
  /** The side of the pit straight the pits are on: the inside of the lap. */
  readonly pitSide: Side;
  readonly corners: readonly Corner[];
  readonly pits: readonly RoadSpot[];
  readonly stands: readonly {
    readonly zone: "main" | "corner";
    readonly sections: readonly RoadSpot[];
  }[];
  readonly marshals: readonly RoadSpot[];
  readonly billboards: readonly (RoadSpot & { readonly brand: number })[];
  /** The start/finish gantry (`gantry_road_lL_rR`) over the line. */
  readonly gantry: { readonly name: string; readonly spot: RoadSpot };
  readonly paddock: {
    readonly garages: readonly RoadSpot[];
    readonly trucks: readonly RoadSpot[];
    readonly ground: Rect | undefined;
  };
  readonly carPark: Rect | undefined;
  /** The timing pylon, beside the track before the pit garages. */
  readonly pylon: RoadSpot | undefined;
  readonly city: readonly {
    readonly kind: CityBlockKind;
    readonly spot: RoadSpot;
    /** Cell of the shop-sign atlas, or −1 for a block without a sign (the city behind). */
    readonly shop: number;
  }[];
  /** Catch-fence runs along close barriers: [s0, s1) on one side. */
  readonly fences: readonly { readonly s0: number; readonly s1: number; readonly side: Side }[];
  /** Farthest point of the circuit from the origin, m, and the hills' inner radius. */
  readonly radius: number;
  readonly hillsInner: number;
}

const sideSign = (side: Side) => (side === "left" ? -1 : 1);
const otherSide = (side: Side): Side => (side === "left" ? "right" : "left");

/** A spot `lateral` m right of the centreline at s, facing the track. */
export function roadSpot(track: Track, s: number, lateral: number): RoadSpot {
  const pose = poseAt(track, s);
  return {
    s,
    lateral,
    x: pose.x + Math.sin(pose.heading) * lateral,
    y: pose.y - Math.cos(pose.heading) * lateral,
    yaw: lateral >= 0 ? pose.heading : pose.heading + Math.PI,
  };
}

/** Height of the flat outfield: a little below the lowest point at either barrier. */
export function roadGroundHeight(track: Track): number {
  let lowest = 0;
  for (let s = 0; s <= track.length; s += ROAD_VENUE.sampleStep) {
    for (const side of ["left", "right"] as const) {
      const face = sideSign(side) * (halfWidthAt(track, s) + roadBarrierAt(track, s, side));
      lowest = Math.min(lowest, surfaceHeight(track, s, face));
    }
  }
  return lowest - 0.4;
}

/** Lateral offset of the barrier's back face, m (signed). */
function barrierBack(track: Track, s: number, side: Side): number {
  return (
    sideSign(side) *
    (halfWidthAt(track, s) + roadBarrierAt(track, s, side) + ROAD_VENUE.barrierThickness)
  );
}

/** Lateral offset (signed) of the first flat ground behind the barrier on `side`, plus `extra`. */
export function behindBarrier(
  track: Track,
  s: number,
  side: Side,
  groundY: number,
  extra = 0,
): number {
  const face = sideSign(side) * (halfWidthAt(track, s) + roadBarrierAt(track, s, side));
  const drop = Math.max(0, surfaceHeight(track, s, face) - 0.3 - groundY);
  const run = Math.max(ROAD_VENUE.bankMinRun, drop * ROAD_VENUE.bankRunPerDrop);
  return barrierBack(track, s, side) + sideSign(side) * (run + extra);
}

/** Is (x, y) behind the barrier of the nearest part of the track, by at least `margin`? */
export function clearOfTrack(track: Track, x: number, y: number, margin: number): boolean {
  const p = projectToTrack(track, x, y);
  const side: Side = p.lateral < 0 ? "left" : "right";
  return Math.abs(p.lateral) >= Math.abs(barrierBack(track, p.s, side)) + margin;
}

/** Corners: runs of curvature one way that turn at least `cornerMinAngle`. */
export function roadCorners(track: Track): Corner[] {
  const step = 2;
  const out: Corner[] = [];
  let run: { s0: number; angle: number; maxK: number; apex: number; sign: number } | undefined;
  const close = (s: number) => {
    if (run && Math.abs(run.angle) >= ROAD_VENUE.cornerMinAngle) {
      out.push({ s0: run.s0, s1: s, apex: run.apex, angle: run.angle, minRadius: 1 / run.maxK });
    }
    run = undefined;
  };
  for (let s = 0; s < track.length; s += step) {
    const k = curvatureAt(track, s);
    const sign = Math.abs(k) < ROAD_VENUE.cornerMinCurvature ? 0 : Math.sign(k);
    if (run && sign !== run.sign) close(s);
    if (sign !== 0) {
      run ??= { s0: s, angle: 0, maxK: 0, apex: s, sign };
      run.angle += k * step;
      if (Math.abs(k) > run.maxK + 1e-9) {
        run.maxK = Math.abs(k);
        run.apex = s;
      }
    }
  }
  close(track.length);
  return out;
}

/** Signed area of the centreline loop: positive when it runs anticlockwise. */
function loopArea(track: Track): number {
  let area = 0;
  let prev = poseAt(track, 0);
  for (let s = 10; s <= track.length; s += 10) {
    const p = poseAt(track, Math.min(s, track.length));
    area += (prev.x * p.y - p.x * prev.y) / 2;
    prev = p;
  }
  return area;
}

/** The straight through the line: from the last straight segments to the first ones. */
function straightThroughLine(track: Track): { s0: number; s1: number } {
  let s1 = 0;
  for (const seg of track.segments) {
    if (seg.def.kind !== "straight") break;
    s1 = seg.s0 + seg.length;
  }
  let s0 = 0;
  for (let i = track.segments.length - 1; i >= 0; i--) {
    const seg = track.segments[i];
    if (seg?.def.kind !== "straight") break;
    s0 = seg.s0 - track.length;
  }
  return { s0, s1 };
}

/** A prop's footprint on the ground: a rectangle from its front edge back, away from the track. */
interface Footprint {
  readonly cx: number;
  readonly cy: number;
  /** Unit vectors along the front and away from the track. */
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly halfLength: number;
  readonly halfDepth: number;
}

function footprint(spot: RoadSpot, halfLength: number, depth: number): Footprint {
  // The spot's yaw faces the track; "away" is the opposite of its front.
  const ax = Math.cos(spot.yaw);
  const ay = Math.sin(spot.yaw);
  const bx = Math.sin(spot.yaw);
  const by = -Math.cos(spot.yaw);
  return {
    cx: spot.x + (bx * depth) / 2,
    cy: spot.y + (by * depth) / 2,
    ax,
    ay,
    bx,
    by,
    halfLength,
    halfDepth: depth / 2,
  };
}

/** Do two footprints overlap by more than a few centimetres (separating axes)? */
function overlaps(p: Footprint, q: Footprint): boolean {
  const dx = q.cx - p.cx;
  const dy = q.cy - p.cy;
  const slack = 0.05;
  for (const [ux, uy] of [
    [p.ax, p.ay],
    [p.bx, p.by],
    [q.ax, q.ay],
    [q.bx, q.by],
  ] as const) {
    const rp =
      p.halfLength * Math.abs(p.ax * ux + p.ay * uy) +
      p.halfDepth * Math.abs(p.bx * ux + p.by * uy);
    const rq =
      q.halfLength * Math.abs(q.ax * ux + q.ay * uy) +
      q.halfDepth * Math.abs(q.bx * ux + q.by * uy);
    if (Math.abs(dx * ux + dy * uy) >= rp + rq - slack) return false;
  }
  return true;
}

/** Footprints taken so far, so props never overlap one another or stand on the track. */
class Occupancy {
  private readonly taken: Footprint[] = [];
  /** Points round the edge and through the middle of a footprint, every 2 m or closer. */
  private points(f: Footprint) {
    const pts: { x: number; y: number }[] = [];
    const n = Math.max(1, Math.ceil((2 * f.halfLength) / 2));
    const m = Math.max(1, Math.ceil((2 * f.halfDepth) / 2));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= m; j++) {
        const a = -f.halfLength + (2 * f.halfLength * i) / n;
        const d = -f.halfDepth + (2 * f.halfDepth * j) / m;
        pts.push({ x: f.cx + f.ax * a + f.bx * d, y: f.cy + f.ay * a + f.by * d });
      }
    }
    return pts;
  }
  fits(track: Track, spot: RoadSpot, halfLength: number, depth: number, margin = 1): boolean {
    const f = footprint(spot, halfLength, depth);
    if (this.taken.some((t) => overlaps(t, f))) return false;
    return this.points(f).every((p) => clearOfTrack(track, p.x, p.y, margin));
  }
  take(spot: RoadSpot, halfLength: number, depth: number): void {
    this.taken.push(footprint(spot, halfLength, depth));
  }
  /** Places the prop if it fits; true if placed. */
  place(track: Track, spot: RoadSpot, halfLength: number, depth: number, margin = 1): boolean {
    if (!this.fits(track, spot, halfLength, depth, margin)) return false;
    this.take(spot, halfLength, depth);
    return true;
  }
}

/** A small deterministic random sequence (the layout is the same every time). */
function sequence(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Number of shop-sign cells (signage.ts draws the atlas). */
export const SHOP_SIGN_COUNT = 16;

/**
 * Gantry prop name for a road course's span (venue_props_01.py builds one per span). A half
 * metre is written "p5" (l21p5): three.js drops "." from node names when it loads them.
 */
export function roadGantryName(span: { left: number; right: number }): string {
  const m = (v: number) => String(v).replace(".", "p");
  return `gantry_road_l${m(span.left)}_r${m(span.right)}`;
}

export function roadVenueLayout(track: Track, data: TrackData): RoadVenueLayout {
  const V = ROAD_VENUE;
  const theme = data.venue;
  const g = theme.grandstands;
  const L = track.length;
  const city = theme.environment === "city";
  const groundY = roadGroundHeight(track);
  const occupied = new Occupancy();
  const rnd = sequence(20261210);
  const behind = (s: number, side: Side, extra = 0) =>
    behindBarrier(track, s, side, groundY, V.propGap + extra);
  const spot = (s: number, side: Side, extra = 0) => roadSpot(track, s, behind(s, side, extra));

  const main = straightThroughLine(track);
  // The pits on the pit lane's side (prompt 15), else the inside of the lap.
  const lane = pitLayout(track);
  const pitSide: Side = lane
    ? lane.sign > 0
      ? "right"
      : "left"
    : loopArea(track) > 0
      ? "left"
      : "right";
  const standSide = otherSide(pitSide);
  const corners = roadCorners(track);

  // The gantry over the line (legs behind both barriers).
  const span = startGantrySpan(track) ?? {
    left: track.halfWidth + 10,
    right: track.halfWidth + 10,
  };
  const gantry = { name: roadGantryName(span), spot: roadSpot(track, 0, 0) };
  occupied.take(roadSpot(track, -3, -span.left), 3, 3);
  occupied.take(roadSpot(track, -3, span.right), 3, 3);

  // Pit garages: one behind each box of the pit lane (prompt 15), else along the inside of
  // the pit straight from just before the line.
  const pits: RoadSpot[] = [];
  const boxS = lane?.boxes.map((u) => {
    const s = lane.def.entry + u;
    return s > L / 2 ? s - L : s;
  });
  const stallCount = boxS?.length ?? V.pitStalls;
  const stallLength = lane?.def.boxSpacing ?? V.stallLength;
  const pitStart =
    boxS?.[0] !== undefined
      ? boxS[0] - stallLength / 2
      : Math.max(main.s0 + 40, -V.stallLength * 3);
  // One line for the whole row: as far out as the farthest barrier along it.
  const stallAt = (k: number) => boxS?.[k] ?? pitStart + V.stallLength * (k + 0.5);
  let pitLateral = 0;
  for (let k = 0; k < stallCount; k++) {
    for (const ds of [-V.stallLength / 2, 0, V.stallLength / 2]) {
      const l = behind(stallAt(k) + ds, pitSide);
      if (Math.abs(l) > Math.abs(pitLateral)) pitLateral = l;
    }
  }
  for (let k = 0; k < stallCount; k++) {
    const s = stallAt(k);
    if (!lane && s > main.s1 - 30) break;
    const at = roadSpot(track, s, pitLateral);
    if (occupied.place(track, at, V.stallLength / 2, V.stallDepth)) pits.push(at);
  }

  // The timing pylon just before the pit garages, where the drivers see it on the straight.
  let pylon: RoadSpot | undefined;
  for (const s of [pitStart - 12, pitStart - 24, main.s0 + 20]) {
    const at = spot(s, pitSide, -V.propGap + 2);
    if (occupied.place(track, at, 2.5, 2.5)) {
      pylon = at;
      break;
    }
  }

  // Main grandstands opposite the pits, centred on the line.
  const stands: { zone: "main" | "corner"; sections: RoadSpot[] }[] = [];
  const mainSections: RoadSpot[] = [];
  for (let k = 0; k < g.front; k++) {
    const s = (k - (g.front - 1) / 2) * STAND_LENGTH;
    if (s < main.s0 + 20 || s > main.s1 - 20) continue;
    const at = spot(s, standSide);
    if (occupied.place(track, at, STAND_LENGTH / 2, STAND_DEPTH)) mainSections.push(at);
  }
  stands.push({ zone: "main", sections: mainSections });

  // Grandstands outside the slowest corners, spread round the outside of the bend.
  const slowest = [...corners].sort((a, b) => a.minRadius - b.minRadius);
  let standCorners = 0;
  for (const c of slowest) {
    if (standCorners >= V.cornerStandCorners) break;
    const outside: Side = c.angle > 0 ? "right" : "left";
    const sections: RoadSpot[] = [];
    // From the apex back towards the entry, then forwards past it.
    const tryAt = (s: number) => {
      const at = spot(s, outside, 2);
      if (occupied.place(track, at, STAND_LENGTH / 2, STAND_DEPTH)) sections.push(at);
    };
    const stepAt = (s: number) =>
      STAND_LENGTH / (1 + Math.abs(curvatureAt(track, s)) * Math.abs(behind(s, outside, 2)));
    let back = c.apex;
    let fwd = c.apex + stepAt(c.apex);
    for (let k = 0; k < g.turns * 3 && sections.length < g.turns; k++) {
      if (k % 2 === 0) {
        tryAt(back);
        back -= stepAt(back);
      } else {
        tryAt(fwd);
        fwd += stepAt(fwd);
      }
    }
    if (sections.length > 0) {
      stands.push({ zone: "corner", sections });
      standCorners++;
    }
  }

  // Marshal posts: one outside the entry of every corner.
  const marshals: RoadSpot[] = [];
  for (const c of corners) {
    const outside: Side = c.angle > 0 ? "right" : "left";
    for (const s of [c.s0 + 6, c.s0 - 10, c.apex]) {
      const at = spot(s, outside, -V.propGap + 1);
      if (occupied.place(track, at, 1.8, 3)) {
        marshals.push(at);
        break;
      }
    }
  }

  // Billboards: six sponsors along the longest straight after the pit straight, then the
  // league and series boards by the main grandstands.
  const billboards: (RoadSpot & { brand: number })[] = [];
  const straights = track.segments
    .filter((seg) => seg.def.kind === "straight" && seg.s0 > 0 && seg.s0 + seg.length < L + main.s0)
    .sort((a, b) => b.length - a.length);
  const back = straights[0];
  if (back) {
    const n = Math.min(6, Math.floor((back.length - 40) / V.billboardSpacing) + 1);
    const s0 = back.s0 + (back.length - (n - 1) * V.billboardSpacing) / 2;
    for (let k = 0; k < n; k++) {
      for (const side of [standSide, pitSide]) {
        const at = spot(s0 + k * V.billboardSpacing, side, -V.propGap + 2);
        if (occupied.place(track, at, V.billboardLength / 2, 1)) {
          billboards.push({ ...at, brand: k });
          break;
        }
      }
    }
  }
  const mainEnd = (g.front * STAND_LENGTH) / 2 + 20;
  for (const [s, brand] of [
    [-mainEnd, 6],
    [mainEnd, 7],
  ] as const) {
    const at = spot(s, standSide, -V.propGap + 2);
    if (
      s > main.s0 + 10 &&
      s < main.s1 - 10 &&
      occupied.place(track, at, V.billboardLength / 2, 1)
    ) {
      billboards.push({ ...at, brand });
    }
  }

  // Paddock behind the pit garages: garage blocks, then a row of team trucks.
  const garages: RoadSpot[] = [];
  const trucks: RoadSpot[] = [];
  const paddockRow = (extra: number, halfLength: number, depth: number, step: number) => {
    const placed: RoadSpot[] = [];
    for (let s = pitStart + halfLength; s < pitStart + stallCount * stallLength; s += step) {
      const at = roadSpot(track, s, pitLateral + sideSign(pitSide) * (V.stallDepth + extra));
      if (occupied.place(track, at, halfLength, depth)) placed.push(at);
    }
    return placed;
  };
  garages.push(...paddockRow(8, 18, 12, 44));
  trucks.push(...paddockRow(8 + 12 + 6, 8.5, 3.2, 22));
  const frame = poseAt(track, 0);
  const toFrame = (p: { x: number; y: number }) => {
    const dx = p.x - frame.x;
    const dy = p.y - frame.y;
    const c = Math.cos(frame.heading);
    const s = Math.sin(frame.heading);
    return { u: dx * c + dy * s, v: -dx * s + dy * c };
  };
  const boundsOf = (spots: readonly RoadSpot[], depth: number): Rect | undefined => {
    if (spots.length === 0) return undefined;
    const pts = spots.flatMap((p) => {
      const away = { x: Math.sin(p.yaw), y: -Math.cos(p.yaw) };
      return [toFrame(p), toFrame({ x: p.x + away.x * depth, y: p.y + away.y * depth })];
    });
    return {
      u0: Math.min(...pts.map((p) => p.u)) - 24,
      u1: Math.max(...pts.map((p) => p.u)) + 24,
      v0: Math.min(...pts.map((p) => p.v)) - 6,
      v1: Math.max(...pts.map((p) => p.v)) + 6,
    };
  };
  const paddockGround = boundsOf([...pits, ...garages, ...trucks], 4);

  // Car park behind the main grandstands, where it is clear of the track.
  let carPark: Rect | undefined;
  if (mainSections.length > 0) {
    const sign = standSide === "left" ? 1 : -1; // frame v is + on the left
    const half = Math.min(170, (g.front * STAND_LENGTH) / 2 + 30);
    const near = Math.abs(behind(0, standSide)) + STAND_DEPTH + 12;
    const rect = {
      u0: -half,
      u1: half,
      v0: sign > 0 ? near : -(near + 63),
      v1: sign > 0 ? near + 63 : -near,
    };
    const corners4 = [
      [rect.u0, rect.v0],
      [rect.u1, rect.v0],
      [rect.u0, rect.v1],
      [rect.u1, rect.v1],
      [0, (rect.v0 + rect.v1) / 2],
    ] as const;
    const c = Math.cos(frame.heading);
    const s = Math.sin(frame.heading);
    const clear = corners4.every(([u, v]) =>
      clearOfTrack(track, frame.x + u * c - v * s, frame.y + u * s + v * c, 10),
    );
    if (clear && !city) carPark = rect;
  }

  // City blocks along both sides of every straight (street circuits).
  const cityBlocks: { kind: CityBlockKind; spot: RoadSpot; shop: number }[] = [];
  if (city) {
    for (const seg of track.segments) {
      if (seg.def.kind !== "straight" || seg.length < V.cityWidth + 10) continue;
      for (const side of ["left", "right"] as const) {
        for (
          let s = seg.s0 + V.cityWidth / 2 + 6;
          s <= seg.s0 + seg.length - V.cityWidth / 2 - 6;
          s += V.cityStep
        ) {
          const at = spot(s, side, V.cityPavement - V.propGap);
          if (!occupied.place(track, at, V.cityWidth / 2, V.cityDepth, 2)) continue;
          const r = rnd();
          const kind: CityBlockKind =
            r < 0.45 ? "city_block_low" : r < 0.8 ? "city_block_mid" : "city_block_tall";
          cityBlocks.push({ kind, spot: at, shop: Math.floor(rnd() * SHOP_SIGN_COUNT) });
        }
      }
    }
    // The rest of the city: a grid of blocks along the streets of the start line's frame,
    // wherever they are clear of the circuit (no shop signs: they are seen from afar).
    const f = poseAt(track, 0);
    const c = Math.cos(f.heading);
    const sn = Math.sin(f.heading);
    const toU = (x: number, y: number) => (x - f.x) * c + (y - f.y) * sn;
    const toV = (x: number, y: number) => -(x - f.x) * sn + (y - f.y) * c;
    let u0 = Number.POSITIVE_INFINITY;
    let u1 = Number.NEGATIVE_INFINITY;
    let v0 = Number.POSITIVE_INFINITY;
    let v1 = Number.NEGATIVE_INFINITY;
    for (let s = 0; s < L; s += 10) {
      const p = poseAt(track, s);
      u0 = Math.min(u0, toU(p.x, p.y));
      u1 = Math.max(u1, toU(p.x, p.y));
      v0 = Math.min(v0, toV(p.x, p.y));
      v1 = Math.max(v1, toV(p.x, p.y));
    }
    const m = V.cityFillMargin;
    for (let u = u0 - m; u <= u1 + m; u += V.cityWidth + V.cityStreet) {
      for (let v = v0 - m; v <= v1 + m; v += V.cityDepth + V.cityStreet) {
        // Blocks face +v or −v in alternate rows (back to back across their yards).
        const yaw =
          f.heading + (Math.round((v - v0) / (V.cityDepth + V.cityStreet)) % 2 === 0 ? 0 : Math.PI);
        const at: RoadSpot = {
          s: -1,
          lateral: 0,
          x: f.x + u * c - v * sn,
          y: f.y + u * sn + v * c,
          yaw,
        };
        if (!occupied.place(track, at, V.cityWidth / 2, V.cityDepth, V.cityFillClearance)) continue;
        const kind: CityBlockKind = rnd() < 0.55 ? "city_block_low" : "city_block_mid";
        cityBlocks.push({ kind, spot: at, shop: -1 });
      }
    }
  }

  // Catch fences on close barriers.
  const fences: { s0: number; s1: number; side: Side }[] = [];
  for (const side of ["left", "right"] as const) {
    let start: number | undefined;
    for (let s = 0; s <= L; s += V.sampleStep) {
      const close = roadBarrierAt(track, s, side) <= V.fenceMaxBarrier && s < L;
      if (close && start === undefined) start = s;
      if (!close && start !== undefined) {
        fences.push({ s0: start, s1: s, side });
        start = undefined;
      }
    }
  }

  // Extent and hills.
  let extent = 0;
  for (let s = 0; s < L; s += 10) {
    const p = poseAt(track, s);
    extent = Math.max(extent, Math.hypot(p.x, p.y) + 60);
  }

  return {
    theme,
    groundY,
    frame: { x: frame.x, y: frame.y, heading: frame.heading },
    mainStraight: main,
    pitSide,
    corners,
    pits,
    stands,
    marshals,
    billboards,
    gantry,
    paddock: { garages, trucks, ground: paddockGround },
    carPark,
    pylon,
    city: cityBlocks,
    fences,
    radius: extent,
    hillsInner: Math.max(1150, extent + 350),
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
 * Trees, rocks and bushes from the theme's mix round the circuit, clear of the track, the
 * props and the car park. `count` is the preset's number for the Proving Oval; a bigger
 * circuit gets more, by the area of its bounding box (up to 4×), in clumps like woods; a
 * woodland venue 2.2× as many. A street circuit gets a few trees in its squares only (a third
 * as many, scattered).
 */
export function scatterRoadScenery(
  track: Track,
  layout: RoadVenueLayout,
  count: number,
  rnd: () => number,
): { kind: SceneryKind; x: number; y: number }[] {
  const city = layout.theme.environment === "city";
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let s = 0; s < track.length; s += 20) {
    const p = poseAt(track, s);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const margin = city ? 40 : 220;
  const area = (x1 - x0 + 2 * margin) * (y1 - y0 + 2 * margin);
  // Woodland (prompt 17): a denser forest, the trees a little closer to the track.
  const woods = layout.theme.environment === "woodland" ? WOODLAND_DENSITY : 1;
  const target = Math.round(
    city ? count / 3 : count * woods * Math.min(4, Math.max(0.6, area / PROVING_SCENERY_AREA)),
  );
  const placed: { x: number; y: number }[] = [
    ...layout.pits,
    ...layout.stands.flatMap((g) => g.sections),
    ...layout.paddock.garages,
    ...layout.paddock.trucks,
    ...layout.city.map((c) => c.spot),
    ...layout.marshals,
    ...layout.billboards,
  ];
  const near = (x: number, y: number, r: number) =>
    placed.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < r * r);
  const park = layout.carPark;
  const inPark = (x: number, y: number) => {
    if (!park) return false;
    const { heading } = layout.frame;
    const dx = x - layout.frame.x;
    const dy = y - layout.frame.y;
    const u = dx * Math.cos(heading) + dy * Math.sin(heading);
    const v = -dx * Math.sin(heading) + dy * Math.cos(heading);
    return u > park.u0 - 15 && u < park.u1 + 15 && v > park.v0 - 15 && v < park.v1 + 15;
  };
  const out: { kind: SceneryKind; x: number; y: number }[] = [];
  const tryAt = (x: number, y: number) => {
    if (!clearOfTrack(track, x, y, city ? 6 : woods > 1 ? 10 : 12)) return;
    if (near(x, y, city ? 22 : 30) || inPark(x, y)) return;
    if (out.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 36)) return;
    out.push({ kind: pickKind(layout.theme, rnd()), x, y });
  };
  let guard = 0;
  while (out.length < target && guard++ < target * 40) {
    const x = x0 - margin + rnd() * (x1 - x0 + 2 * margin);
    const y = y0 - margin + rnd() * (y1 - y0 + 2 * margin);
    if (city) {
      tryAt(x, y);
      continue;
    }
    // A clump: up to a dozen around a centre, closer together near it.
    const n = 4 + Math.floor(rnd() * 9);
    for (let k = 0; k < n && out.length < target; k++) {
      const a = rnd() * Math.PI * 2;
      const r = SCENERY_CLUMP_RADIUS * Math.sqrt(rnd());
      tryAt(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  }
  return out;
}

/** About the Proving Oval's scenery area (its bounding box and margin), m², and a clump's radius. */
const PROVING_SCENERY_AREA = 0.85e6;
const SCENERY_CLUMP_RADIUS = 38;
/** A woodland venue's trees, against the same area elsewhere. */
const WOODLAND_DENSITY = 2.2;

import {
  buildTrack,
  ovalGantryLegs,
  pitPavedBand,
  projectToTrack,
  TRACK_LIST,
  type Track,
  type TrackData,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { ENVIRONMENTS } from "../theme/tokens.js";
import { SPONSORS } from "./decals.js";
import { seededRandom } from "./textures.js";
import {
  besideTrack,
  FOOTBRIDGE_TOWERS,
  framePoint,
  GANTRY_FOOTING_ACROSS,
  GANTRY_FOOTING_ALONG,
  majorTurns,
  pitLayout,
  STAND_DEPTH,
  scatterBushes,
  scatterScenery,
  venueLayout,
} from "./venue-layout.js";

/** How far outside the outer wall (+) or inside the apron's inner edge (−) a point is. */
function clearance(data: TrackData, x: number, y: number) {
  const track = buildTrack(data.def);
  const p = projectToTrack(track, x, y);
  if (p.lateral > 0) return p.lateral - track.halfWidth;
  return p.lateral + track.halfWidth + data.def.apronWidth;
}

/** A prop's footprint on the ground: centre (s along the lap, lateral; right = outside) and half sizes, m. */
interface Footprint {
  readonly name: string;
  readonly s: number;
  readonly lateral: number;
  readonly halfAlong: number;
  readonly halfAcross: number;
}

/**
 * What a footprint stands on that no prop may (prompt 16, open question #60): the racing
 * surface (the apron included) or the paved pit lane, sampled every half metre over it.
 */
function blockedBy(track: Track, data: TrackData, f: Footprint): string | undefined {
  const EPS = 0.01;
  for (let a = -f.halfAlong; a <= f.halfAlong + 1e-9; a += 0.5) {
    for (let c = -f.halfAcross; c <= f.halfAcross + 1e-9; c += 0.25) {
      const s = f.s + a;
      const lat = f.lateral + c;
      if (lat < track.halfWidth - EPS && lat > -(track.halfWidth + data.def.apronWidth) + EPS) {
        return `racing surface at s ${s.toFixed(1)}, lateral ${lat.toFixed(2)}`;
      }
      const band = pitPavedBand(track, ((s % track.length) + track.length) % track.length);
      if (band && lat > band[0] + EPS && lat < band[1] - EPS) {
        return `pit lane at s ${s.toFixed(1)}, lateral ${lat.toFixed(2)}`;
      }
    }
  }
  return undefined;
}

/** Footprints of the props placed by the track (client/src/render/venue.ts), from the layout. */
function footprints(track: Track, data: TrackData): Footprint[] {
  const layout = venueLayout(track, data);
  const hw = data.def.width / 2;
  const legs = ovalGantryLegs(track);
  if (!legs) throw new Error(`${data.def.id}: no gantry legs`);
  const out: Footprint[] = [
    {
      name: "gantry inner leg",
      s: 0,
      lateral: -legs.inner,
      halfAlong: GANTRY_FOOTING_ALONG / 2,
      halfAcross: (legs.base ?? GANTRY_FOOTING_ACROSS) / 2,
    },
    {
      name: "gantry outer leg",
      s: 0,
      lateral: legs.outer,
      halfAlong: GANTRY_FOOTING_ALONG / 2,
      halfAcross: GANTRY_FOOTING_ACROSS / 2,
    },
  ];
  for (const lateral of [hw + FOOTBRIDGE_TOWERS.outer, -(hw + FOOTBRIDGE_TOWERS.inner)]) {
    const half = FOOTBRIDGE_TOWERS.half;
    out.push({
      name: "footbridge tower",
      s: track.length / 2,
      lateral,
      halfAlong: half,
      halfAcross: half,
    });
  }
  const spot = (name: string, s: number, lateral: number, half = 1): Footprint => ({
    name,
    s,
    lateral,
    halfAlong: half,
    halfAcross: half,
  });
  for (const t of layout.lightTowers) out.push(spot("light tower", t.s, t.lateral));
  for (const b of layout.billboards)
    out.push(spot("billboard", b.s, b.inside ? -b.lateral : b.lateral));
  for (const g of layout.stands) {
    for (const sec of g.sections) out.push(spot("grandstand", sec.s, sec.lateral));
  }
  const P = layout.pit;
  for (let s = P.s0 + P.stallLength / 2; s < P.s1; s += P.stallLength) {
    out.push({
      name: "pit stall",
      s,
      lateral: P.roadFar - 1,
      halfAlong: P.stallLength / 2 - 0.5,
      halfAcross: 1,
    });
  }
  const pd = layout.paddock;
  for (const f of [...pd.media, ...pd.garages, ...pd.trucks, ...(pd.pylon ? [pd.pylon] : [])]) {
    const p = framePoint(layout, f.u, f.v);
    const q = projectToTrack(track, p.x, p.y);
    out.push(spot("paddock", q.s, q.lateral));
  }
  return out;
}

describe.each(TRACK_LIST.filter((d) => !d.def.road).map((d) => [d.def.name, d] as const))(
  "venue props clear of the track and the pit lane: %s",
  (_, data) => {
    it("stands no prop on the racing surface or in the pit lane (prompt 16, open question #60)", () => {
      const track = buildTrack(data.def);
      const legs = ovalGantryLegs(track);
      // Every oval has its pit wall at the line: the gantry's inner leg stands on it.
      expect(legs?.base).toBeDefined();
      for (const f of footprints(track, data))
        expect(blockedBy(track, data, f), f.name).toBeUndefined();
    });
  },
);

describe.each(TRACK_LIST.filter((d) => !d.def.road).map((d) => [d.def.name, d] as const))(
  "venue layout: %s",
  (_, data) => {
    const track = buildTrack(data.def);
    const layout = venueLayout(track, data);

    it("builds the Proving Oval's pit buildings from its pit lane (prompt 15)", () => {
      if (data.def.id !== "proving-oval") return;
      // Twelve 13 m boxes ending at the line, behind a 0.8 m pit wall.
      expect(pitLayout(track)).toMatchObject({
        s0: -155,
        s1: 1,
        wallNear: -15,
        wallFar: -15.8,
        roadFar: -28.2,
      });
    });

    it("puts the pit road on the front stretch, inside the apron", () => {
      const pit = layout.pit;
      // One stall per box of the shared pit lane, around the line.
      expect(pit.s1 - pit.s0).toBeGreaterThanOrEqual(12 * pit.stallLength);
      // Along the front stretch: it may reach into a turn's entry or exit, not its apex.
      const turns = majorTurns(track);
      expect(pit.s1).toBeLessThan(turns[0]?.apex ?? 0);
      expect(pit.s0).toBeGreaterThan((turns[turns.length - 1]?.apex ?? 0) - track.length);
      expect(pit.wallNear).toBeLessThan(-(track.halfWidth + data.def.apronWidth));
      // Stalls behind the pit road stay clear of the far side of the infield.
      for (const s of [pit.s0, 0, pit.s1]) {
        const p = besideTrack(track, s, pit.roadFar - 8);
        expect(clearance(data, p.x, p.y)).toBeLessThan(0);
      }
    });

    it("builds the theme's grandstands outside the wall, clear of the track", () => {
      const g = data.venue.grandstands;
      const counts = Object.fromEntries(layout.stands.map((s) => [s.zone, s.sections.length]));
      expect(counts).toEqual({ front: g.front, turn1: g.turns, turn2: g.turns, back: g.back });
      for (const group of layout.stands) {
        for (const sec of group.sections) {
          const p = besideTrack(track, sec.s, sec.lateral);
          expect(clearance(data, p.x, p.y)).toBeGreaterThan(5);
        }
      }
    });

    it("fits a paddock in the infield, clear of the track", () => {
      const pd = layout.paddock;
      expect(pd.media.length + pd.garages.length + pd.trucks.length).toBeGreaterThan(0);
      for (const spot of [...pd.media, ...pd.garages, ...pd.trucks]) {
        const p = framePoint(layout, spot.u, spot.v);
        expect(clearance(data, p.x, p.y)).toBeLessThan(-10);
      }
    });

    it("puts the car park behind the main stand, off the track", () => {
      const park = layout.carPark;
      for (const [u, v] of [
        [park.u0, park.v0],
        [park.u1, park.v1],
        [0, park.v1],
      ] as const) {
        const p = framePoint(layout, u, v);
        expect(clearance(data, p.x, p.y)).toBeGreaterThan(16 + STAND_DEPTH);
      }
    });

    it("scatters scenery from the theme's mix, never on the track", () => {
      const items = scatterScenery(track, layout, 200, seededRandom(1));
      expect(items.length).toBeGreaterThan(100);
      const kinds = new Set(items.map((i) => i.kind));
      for (const [kind, weight] of Object.entries(data.venue.scenery)) {
        if (weight > 0) expect(kinds.has(kind as never), kind).toBe(true);
      }
      for (const i of items) expect(Math.abs(clearance(data, i.x, i.y))).toBeGreaterThan(15);
      for (const b of scatterBushes(track, layout, 60, seededRandom(2))) {
        expect(Math.abs(clearance(data, b.x, b.y))).toBeGreaterThan(5);
      }
      if (layout.shoreY !== undefined) {
        for (const i of items) expect(i.y).toBeLessThan(layout.shoreY);
      }
    });

    it("uses made-up sponsors the decals know, and a known environment", () => {
      expect(data.venue.sponsors).toHaveLength(6);
      for (const name of data.venue.sponsors) {
        expect(
          SPONSORS.some((s) => s.name === name),
          name,
        ).toBe(true);
      }
      expect(ENVIRONMENTS[data.venue.environment]).toBeDefined();
    });

    it("keeps the hills outside the venue", () => {
      expect(layout.hillsInner).toBeGreaterThan(layout.radius + 300);
    });
  },
);

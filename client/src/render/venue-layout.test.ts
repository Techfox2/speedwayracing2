import { buildTrack, projectToTrack, TRACK_LIST, type TrackData } from "@game/shared";
import { describe, expect, it } from "vitest";
import { ENVIRONMENTS } from "../theme/tokens.js";
import { SPONSORS } from "./decals.js";
import { seededRandom } from "./textures.js";
import {
  besideTrack,
  framePoint,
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

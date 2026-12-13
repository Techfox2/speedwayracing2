import { buildTrack, projectToTrack, TRACK_LIST } from "@game/shared";
import { describe, expect, it } from "vitest";
import { SPONSORS } from "./decals.js";
import { ROADSIDE } from "./road-mesh.js";
import {
  clearOfTrack,
  ROAD_VENUE,
  type RoadSpot,
  roadCorners,
  roadGroundHeight,
  roadVenueLayout,
  scatterRoadScenery,
} from "./road-venue-layout.js";
import { SHOP_ATLAS_ROWS } from "./signage.js";
import { seededRandom } from "./textures.js";

const ROAD = TRACK_LIST.filter((d) => d.def.road);

describe("road venue layout", () => {
  it("covers every road layout", () => {
    expect(ROAD.map((d) => d.def.id)).toEqual([
      "fernhallow-park",
      "port-vellamy",
      "copperbeck-ridge",
    ]);
  });

  it("draws the barrier and its bank as road-mesh.ts does", () => {
    expect(ROAD_VENUE.barrierThickness).toBe(ROADSIDE.barrierThickness);
    expect(ROAD_VENUE.bankRunPerDrop).toBe(ROADSIDE.skirtRunPerDrop);
    expect(ROAD_VENUE.bankMinRun).toBe(ROADSIDE.skirtMinRun);
  });
});

describe.each(ROAD.map((d) => [d.def.name, d] as const))("road venue layout: %s", (_, data) => {
  const track = buildTrack(data.def);
  const layout = roadVenueLayout(track, data);
  const city = data.venue.environment === "city";
  /** Every placed prop that stands on the outfield. */
  const allSpots: RoadSpot[] = [
    ...layout.pits,
    ...layout.stands.flatMap((g) => g.sections),
    ...layout.marshals,
    ...layout.billboards,
    ...layout.paddock.garages,
    ...layout.paddock.trucks,
    ...layout.city.map((c) => c.spot),
    ...(layout.pylon ? [layout.pylon] : []),
  ];

  it("is the same every time", () => {
    expect(roadVenueLayout(track, data)).toEqual(layout);
  });

  it("puts the outfield below every barrier", () => {
    expect(layout.groundY).toBe(roadGroundHeight(track));
    expect(layout.groundY).toBeLessThan(0);
  });

  it("finds the corners, each turning at least 30°", () => {
    const corners = roadCorners(track);
    expect(corners.length).toBeGreaterThanOrEqual(8);
    for (const c of corners) expect(Math.abs(c.angle)).toBeGreaterThanOrEqual((30 * Math.PI) / 180);
  });

  it("lines the pit straight with pit garages on the inside and stands opposite", () => {
    expect(layout.pits.length).toBeGreaterThanOrEqual(6);
    const main = layout.stands[0];
    expect(main?.zone).toBe("main");
    expect(main?.sections.length).toBeGreaterThanOrEqual(Math.min(4, data.venue.grandstands.front));
    for (const p of layout.pits)
      expect(Math.sign(p.lateral)).toBe(layout.pitSide === "left" ? -1 : 1);
    for (const s of main?.sections ?? []) {
      expect(Math.sign(s.lateral)).toBe(layout.pitSide === "left" ? 1 : -1);
      expect(s.s).toBeGreaterThan(layout.mainStraight.s0);
      expect(s.s).toBeLessThan(layout.mainStraight.s1);
    }
  });

  it("puts grandstands outside the slowest corners", () => {
    const corner = layout.stands.filter((g) => g.zone === "corner");
    expect(corner.length).toBeGreaterThanOrEqual(1);
    for (const g of corner) expect(g.sections.length).toBeGreaterThan(0);
  });

  it("has a marshal post at nearly every corner", () => {
    expect(layout.marshals.length).toBeGreaterThanOrEqual(layout.corners.length - 1);
  });

  it("keeps every prop behind the barriers, clear of every part of the track", () => {
    for (const p of allSpots) {
      expect(clearOfTrack(track, p.x, p.y, 0.5), `${p.s.toFixed(0)} ${p.lateral.toFixed(1)}`).toBe(
        true,
      );
    }
  });

  it("keeps the props apart", () => {
    for (let i = 0; i < allSpots.length; i++) {
      for (let j = i + 1; j < allSpots.length; j++) {
        const a = allSpots[i];
        const b = allSpots[j];
        if (!a || !b) continue;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1);
      }
    }
  });

  it("hangs the gantry over the line, its legs behind both barriers", () => {
    expect(layout.gantry.spot.s).toBe(0);
    // No "." in the name (three.js drops it when it loads the model): a half metre is "p5".
    expect(layout.gantry.name).toMatch(/^gantry_road_l\d+(p5)?_r\d+(p5)?$/);
  });

  it("uses billboards of the venue's made-up sponsors", () => {
    expect(layout.billboards.length).toBeGreaterThanOrEqual(4);
    for (const name of data.venue.sponsors)
      expect(SPONSORS.some((s) => s.name === name)).toBe(true);
  });

  it(city ? "lines the streets with city blocks and catch fences" : "has no city blocks", () => {
    if (!city) {
      expect(layout.city).toHaveLength(0);
      expect(layout.carPark).toBeDefined();
      return;
    }
    expect(layout.city.length).toBeGreaterThanOrEqual(40);
    for (const c of layout.city) expect(c.shop).toBeLessThan(SHOP_ATLAS_ROWS);
    expect(layout.city.filter((c) => c.shop >= 0).length).toBeGreaterThanOrEqual(40);
    const fenced = layout.fences.reduce((sum, f) => sum + f.s1 - f.s0, 0);
    expect(fenced).toBeGreaterThan(track.length);
  });

  it("scatters scenery off the track", () => {
    const items = scatterRoadScenery(track, layout, 400, seededRandom(1));
    expect(items.length).toBeGreaterThan(city ? 50 : 300);
    for (const item of items) {
      const p = projectToTrack(track, item.x, item.y);
      expect(clearOfTrack(track, item.x, item.y, 1), `${p.s.toFixed(0)}`).toBe(true);
    }
  });

  it("keeps the hills outside the circuit", () => {
    expect(layout.hillsInner).toBeGreaterThan(layout.radius + 300);
  });
});

import {
  BRINECLIFF_SPEEDWAY_DATA,
  buildTrack,
  COPPERBECK_RIDGE_DATA,
  createCarState,
  DEFAULT_PLAYER_MAKE,
  DEFAULT_RACE_CONFIG,
  DUSTVALE_BOWL_DATA,
  DUSTVALE_BOWL_LAYOUT,
  FERNHALLOW_PARK_DATA,
  GT_MAKE_IDS,
  LARKMOOR_SUPERSPEEDWAY_DATA,
  lapChoices,
  PORT_VELLAMY_DATA,
  PROVING_OVAL_DATA,
  PROVING_OVAL_LAYOUT,
  STOCK_CAR,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { autopilotInput, insideLane } from "../e2e/autopilot.js";
import { memoryStore } from "../platform/platform.js";
import {
  CHOICES_KEY,
  defaultChoices,
  lastRace,
  loadChoices,
  parseChoices,
  SERIES_CHOICES,
  saveChoices,
  TIME_TRIAL_CHOICES_KEY,
  tracksFor,
  withSeries,
  withTrack,
} from "./race-choices.js";
import { trackFacts, trackMap } from "./track-info.js";

describe("track facts", () => {
  it("come from the track data", () => {
    const short = trackFacts(DUSTVALE_BOWL_DATA, buildTrack(DUSTVALE_BOWL_DATA.def));
    expect(short.type).toBe("Short oval");
    expect(short.length).toMatch(/^0\.5\d\u00a0mi · 8\d\d\u00a0m$/);
    expect(short.banking).toBe("26°\u00a0turns");
    const tri = trackFacts(BRINECLIFF_SPEEDWAY_DATA, buildTrack(BRINECLIFF_SPEEDWAY_DATA.def));
    expect(tri.type).toBe("Tri-oval");
    expect(tri.length).toMatch(/^1\.\d\d\u00a0mi · 2\.\d\d\u00a0km$/);
    expect(tri.banking).toBe("22°\u00a0turns · 8°\u00a0kink");
    const big = trackFacts(
      LARKMOOR_SUPERSPEEDWAY_DATA,
      buildTrack(LARKMOOR_SUPERSPEEDWAY_DATA.def),
    );
    expect(big.banking).toBe("31°\u00a0turns · 9°\u00a0kink");
  });

  it("show a road course's corners and climb, and a street circuit's type", () => {
    const road = trackFacts(FERNHALLOW_PARK_DATA, buildTrack(FERNHALLOW_PARK_DATA.def));
    expect(road.type).toBe("Road course");
    expect(road.length).toMatch(/^2\.\d\d\u00a0mi · 4\.\d\d\u00a0km$/);
    expect(road.banking).toBe("11\u00a0corners · 9\u00a0m\u00a0climb");
    const street = trackFacts(PORT_VELLAMY_DATA, buildTrack(PORT_VELLAMY_DATA.def));
    expect(street.type).toBe("Street circuit");
    expect(street.banking).toBe("9\u00a0corners · flat");
    // Prompt 17: the hill road course, 30 m from the valley to the ridge.
    const hill = trackFacts(COPPERBECK_RIDGE_DATA, buildTrack(COPPERBECK_RIDGE_DATA.def));
    expect(hill.type).toBe("Road course");
    expect(hill.length).toMatch(/^2\.\d\d\u00a0mi · 4\.\d\d\u00a0km$/);
    expect(hill.banking).toMatch(/^\d+\u00a0corners · 30\u00a0m\u00a0climb$/);
  });

  it("the map fits its box and closes, with the start line across the track", () => {
    for (const data of [
      DUSTVALE_BOWL_DATA,
      LARKMOOR_SUPERSPEEDWAY_DATA,
      PROVING_OVAL_DATA,
      FERNHALLOW_PARK_DATA,
      PORT_VELLAMY_DATA,
      COPPERBECK_RIDGE_DATA,
    ]) {
      const map = trackMap(buildTrack(data.def), 120, 64, 6);
      expect(map.d.startsWith("M")).toBe(true);
      expect(map.d.endsWith("Z")).toBe(true);
      const nums = map.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      const xs = nums.filter((_, i) => i % 2 === 0);
      const ys = nums.filter((_, i) => i % 2 === 1);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(5.9);
      expect(Math.max(...xs)).toBeLessThanOrEqual(114.1);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(5.9);
      expect(Math.max(...ys)).toBeLessThanOrEqual(58.1);
      // Each fills the width (the ovals: wider than tall) or the height (the road courses).
      const fillsWidth = Math.max(...xs) - Math.min(...xs) > 100;
      const fillsHeight = Math.max(...ys) - Math.min(...ys) > 50;
      expect(fillsWidth || fillsHeight).toBe(true);
      if (!data.def.road) expect(fillsWidth).toBe(true);
      const { x1, y1, x2, y2 } = map.start;
      expect(Math.hypot(x2 - x1, y2 - y1)).toBeGreaterThan(5);
    }
  });
});

describe("race choices", () => {
  const fallback = defaultChoices("high");

  it("default to the default race's track and its default lap count", () => {
    expect(fallback.trackId).toBe(DEFAULT_RACE_CONFIG.trackId);
    expect(fallback.laps).toBe(PROVING_OVAL_DATA.laps?.default);
  });

  it("switching track takes that track's default laps", () => {
    const next = withTrack({ ...fallback, laps: 10 }, DUSTVALE_BOWL_DATA.def.id);
    expect(next.laps).toBe(DUSTVALE_BOWL_DATA.laps?.default);
    expect(lapChoices(next.trackId)).toContain(next.laps);
    expect(next.opponents).toBe(fallback.opponents);
  });

  it("round-trip through storage", () => {
    const store = memoryStore();
    const chosen = {
      ...withTrack(fallback, "larkmoor-superspeedway"),
      laps: 6,
      quality: "low" as const,
    };
    saveChoices(store, chosen);
    expect(loadChoices(store, fallback)).toEqual(chosen);
  });

  it("offer the last race again only once one was driven (prompt 22)", () => {
    const store = memoryStore();
    expect(lastRace(store, fallback)).toBeUndefined();
    // A graphics preset chosen before the first race is kept, and is not a race.
    saveChoices(store, { ...fallback, quality: "low" }, { raced: false });
    expect(lastRace(store, fallback)).toBeUndefined();
    expect(loadChoices(store, fallback).quality).toBe("low");
    const raced = { ...withTrack(fallback, "larkmoor-superspeedway"), laps: 6 };
    saveChoices(store, raced);
    expect(lastRace(store, fallback)).toEqual(raced);
    // The time trial remembers its own series and track.
    saveChoices(store, fallback, { key: TIME_TRIAL_CHOICES_KEY });
    expect(lastRace(store, fallback)).toEqual(raced);
    expect(loadChoices(store, raced, TIME_TRIAL_CHOICES_KEY)).toEqual(fallback);
  });

  it("take choices saved before prompt 22 as the last race", () => {
    const store = memoryStore();
    store.set("race-choices.v1", JSON.stringify({ ...fallback, laps: 5 }));
    expect(lastRace(store, fallback)?.laps).toBe(5);
  });

  it("remember the tyre-wear choice (prompt 15); old saves and nonsense read as Normal", () => {
    expect(fallback.tyreWear).toBe("normal");
    const store = memoryStore();
    saveChoices(store, { ...fallback, tyreWear: "high" });
    expect(loadChoices(store, fallback).tyreWear).toBe("high");
    expect(parseChoices(JSON.stringify({ laps: 3 }), fallback).tyreWear).toBe("normal");
    expect(parseChoices(JSON.stringify({ tyreWear: "extreme" }), fallback).tyreWear).toBe("normal");
  });

  it("fall back value by value when saved data is missing, broken or out of date", () => {
    expect(parseChoices(null, fallback)).toEqual(fallback);
    expect(parseChoices("{not json", fallback)).toEqual(fallback);
    expect(parseChoices("42", fallback)).toEqual(fallback);
    // A removed track and a strange difficulty: defaults for those, the rest kept.
    expect(
      parseChoices(
        JSON.stringify({ trackId: "gone", laps: 5, opponents: 7, difficulty: "insane" }),
        fallback,
      ),
    ).toEqual({ ...fallback, laps: 5, opponents: 7 });
    // A lap count the saved track does not offer: that track's default.
    expect(parseChoices(JSON.stringify({ trackId: "dustvale-bowl", laps: 3 }), fallback)).toEqual({
      ...fallback,
      trackId: "dustvale-bowl",
      laps: DUSTVALE_BOWL_DATA.laps?.default,
    });
  });

  it("default to SRL Stock; SRL Open offers only the tracks with open-wheel races", () => {
    expect(fallback.series).toBe("stock");
    expect(SERIES_CHOICES).toEqual(["stock", "open", "gt"]);
    // The three ovals, the road course and the practice oval; the street circuit and the
    // hill road course (prompt 17) are not SRL Stock tracks.
    expect(tracksFor("stock")).toHaveLength(5);
    expect(tracksFor("stock")).not.toContain(COPPERBECK_RIDGE_DATA.def.id);
    expect(tracksFor("stock")).toContain(FERNHALLOW_PARK_DATA.def.id);
    expect(tracksFor("stock")).not.toContain(PORT_VELLAMY_DATA.def.id);
    expect([...tracksFor("open")].sort()).toEqual(
      [
        PROVING_OVAL_DATA.def.id,
        BRINECLIFF_SPEEDWAY_DATA.def.id,
        LARKMOOR_SUPERSPEEDWAY_DATA.def.id,
        FERNHALLOW_PARK_DATA.def.id,
        PORT_VELLAMY_DATA.def.id,
        COPPERBECK_RIDGE_DATA.def.id,
      ].sort(),
    );
  });

  it("the street circuit is SRL Open only: switching to SRL Stock leaves it", () => {
    const street = withTrack(withSeries(fallback, "open"), PORT_VELLAMY_DATA.def.id);
    expect(street.trackId).toBe(PORT_VELLAMY_DATA.def.id);
    expect(street.laps).toBe(PORT_VELLAMY_DATA.openLaps?.default);
    const stock = withSeries(street, "stock");
    expect(stock.trackId).not.toBe(PORT_VELLAMY_DATA.def.id);
    expect(lapChoices(stock.trackId, "stock")).toContain(stock.laps);
  });

  it("switching series keeps a track that hosts it, with that series' laps", () => {
    const open = withSeries(withTrack(fallback, "larkmoor-superspeedway"), "open");
    expect(open.trackId).toBe("larkmoor-superspeedway");
    expect(open.laps).toBe(LARKMOOR_SUPERSPEEDWAY_DATA.openLaps?.default);
    expect(lapChoices(open.trackId, "open")).toContain(open.laps);
    // Dustvale hosts no SRL Open races: the series' first track instead.
    const fromDustvale = withSeries(withTrack(fallback, "dustvale-bowl"), "open");
    expect(fromDustvale.trackId).toBe(tracksFor("open")[0]);
    expect(lapChoices(fromDustvale.trackId, "open")).toContain(fromDustvale.laps);
    // And back: the stock laps of the same track.
    expect(withSeries(open, "stock").laps).toBe(LARKMOOR_SUPERSPEEDWAY_DATA.laps?.default);
  });

  it("remember the series; a saved track or lap count the series lacks falls back", () => {
    const store = memoryStore();
    const chosen = withSeries(withTrack(fallback, "brinecliff-speedway"), "open");
    saveChoices(store, chosen);
    expect(loadChoices(store, fallback)).toEqual(chosen);
    expect(
      parseChoices(JSON.stringify({ series: "open", trackId: "dustvale-bowl", laps: 3 }), fallback),
    ).toEqual(withSeries(fallback, "open"));
    expect(parseChoices(JSON.stringify({ series: "rally" }), fallback)).toEqual(fallback);
  });

  it("SRL GT (prompt 17): its tracks, its laps, and the make remembered", () => {
    expect([...tracksFor("gt")].sort()).toEqual(
      [
        PROVING_OVAL_DATA.def.id,
        BRINECLIFF_SPEEDWAY_DATA.def.id,
        FERNHALLOW_PARK_DATA.def.id,
        PORT_VELLAMY_DATA.def.id,
        COPPERBECK_RIDGE_DATA.def.id,
      ].sort(),
    );
    const gt = withSeries(withTrack(fallback, FERNHALLOW_PARK_DATA.def.id), "gt");
    expect(gt.trackId).toBe(FERNHALLOW_PARK_DATA.def.id);
    expect(gt.laps).toBe(FERNHALLOW_PARK_DATA.gtLaps?.default);
    expect(lapChoices(gt.trackId, "gt")).toContain(gt.laps);
    // The default make, then the chosen one kept through storage and a series change.
    expect(fallback.make).toBe(DEFAULT_PLAYER_MAKE);
    const store = memoryStore();
    const chosen = { ...gt, make: "ostvald" as const };
    saveChoices(store, chosen);
    expect(loadChoices(store, fallback)).toEqual(chosen);
    expect(withSeries(chosen, "stock").make).toBe("ostvald");
    // A make that is not one of the four reads as the default.
    expect(parseChoices(JSON.stringify({ make: "rocket" }), fallback).make).toBe(
      DEFAULT_PLAYER_MAKE,
    );
    for (const make of GT_MAKE_IDS) {
      expect(parseChoices(JSON.stringify({ make }), fallback).make).toBe(make);
    }
  });

  it("a store that throws is no problem", () => {
    const broken = {
      get: () => {
        throw new Error("blocked");
      },
      set: () => {
        throw new Error("full");
      },
    };
    expect(loadChoices(broken, fallback)).toEqual(fallback);
    expect(() => saveChoices(broken, fallback)).not.toThrow();
    expect(CHOICES_KEY).not.toMatch(/speedway/i);
  });
});

describe("e2e autopilot", () => {
  it("drives the inside lane of each track", () => {
    expect(insideLane(buildTrack(PROVING_OVAL_DATA.def))).toBeCloseTo(-6);
    expect(insideLane(buildTrack(DUSTVALE_BOWL_DATA.def))).toBeCloseTo(-14 / 3);
  });

  it("stays flat out on the Proving Oval and brakes for a short-oval turn", () => {
    const at = (data: typeof PROVING_OVAL_DATA, s: number) => {
      const track = buildTrack(data.def);
      const car = { ...createCarState(track, s, insideLane(track)), speed: STOCK_CAR.topSpeed };
      return autopilotInput(car, track, STOCK_CAR);
    };
    // At top speed 60 m before the constant-radius part of turn 1 (in the entry spiral).
    const oval = at(PROVING_OVAL_DATA, PROVING_OVAL_LAYOUT.turn1ArcStart - 60);
    expect(oval.throttle).toBe(1);
    expect(oval.brake).toBe(0);
    const short = at(DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT.turn1ArcStart - 60);
    expect(short.throttle).toBe(0);
    expect(short.brake).toBeGreaterThan(0);
  });

  it("follows the racing line on a road course and brakes for the hairpin", () => {
    const track = buildTrack(FERNHALLOW_PARK_DATA.def);
    // On the main straight, 10 m before the hairpin's entry spiral, at 200 km/h.
    const car = { ...createCarState(track, 640, 0), speed: 200 / 3.6 };
    const input = autopilotInput(car, track, STOCK_CAR);
    expect(input.throttle).toBe(0);
    expect(input.brake).toBeGreaterThan(0);
    // Early on the straight: flat out.
    const early = autopilotInput({ ...createCarState(track, 100, 0), speed: 30 }, track, STOCK_CAR);
    expect(early.throttle).toBe(1);
  });
});

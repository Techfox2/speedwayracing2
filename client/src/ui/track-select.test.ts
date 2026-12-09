import {
  BRINECLIFF_SPEEDWAY_DATA,
  buildTrack,
  createCarState,
  DEFAULT_RACE_CONFIG,
  DUSTVALE_BOWL_DATA,
  DUSTVALE_BOWL_LAYOUT,
  LARKMOOR_SUPERSPEEDWAY_DATA,
  lapChoices,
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
  loadChoices,
  parseChoices,
  saveChoices,
  withTrack,
} from "./race-choices.js";
import { trackFacts, trackMap } from "./track-info.js";

describe("track facts on the start screen", () => {
  it("come from the track data", () => {
    const short = trackFacts(DUSTVALE_BOWL_DATA, buildTrack(DUSTVALE_BOWL_DATA.def));
    expect(short.type).toBe("Short oval");
    expect(short.length).toMatch(/^0\.5\d mi · 8\d\d m$/);
    expect(short.banking).toBe("26° turns");
    const tri = trackFacts(BRINECLIFF_SPEEDWAY_DATA, buildTrack(BRINECLIFF_SPEEDWAY_DATA.def));
    expect(tri.type).toBe("Tri-oval");
    expect(tri.length).toMatch(/^1\.\d\d mi · 2\.\d\d km$/);
    expect(tri.banking).toBe("22° turns · 8° kink");
    const big = trackFacts(
      LARKMOOR_SUPERSPEEDWAY_DATA,
      buildTrack(LARKMOOR_SUPERSPEEDWAY_DATA.def),
    );
    expect(big.banking).toBe("31° turns · 9° kink");
  });

  it("the map fits its box and closes, with the start line across the track", () => {
    for (const data of [DUSTVALE_BOWL_DATA, LARKMOOR_SUPERSPEEDWAY_DATA, PROVING_OVAL_DATA]) {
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
      // The ovals are wider than tall: they fill the width.
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(100);
      const { x1, y1, x2, y2 } = map.start;
      expect(Math.hypot(x2 - x1, y2 - y1)).toBeGreaterThan(5);
    }
  });
});

describe("start-screen choices", () => {
  const fallback = defaultChoices("high");

  it("default to the default race's track and its default lap count", () => {
    expect(fallback.trackId).toBe(DEFAULT_RACE_CONFIG.trackId);
    expect(fallback.laps).toBe(PROVING_OVAL_DATA.laps.default);
  });

  it("switching track takes that track's default laps", () => {
    const next = withTrack({ ...fallback, laps: 10 }, DUSTVALE_BOWL_DATA.def.id);
    expect(next.laps).toBe(DUSTVALE_BOWL_DATA.laps.default);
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
      laps: DUSTVALE_BOWL_DATA.laps.default,
    });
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
});

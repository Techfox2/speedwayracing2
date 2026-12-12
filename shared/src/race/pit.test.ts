/**
 * Pit lanes and pit stops (prompt 15 part A, docs/game-design/game-modes.md "Pit stops"):
 * P1 containment and the pit rules. The race benches (P2–P4), the AI (P5) and the golden
 * hash (P6) are in ../testing/pit-stops.test.ts.
 */
import { describe, expect, it } from "vitest";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarState } from "../car/types.js";
import { fitFreshRightTyres, fitFreshTyres } from "../car/tyres.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { benchDriverFor } from "../testing/ai-bench.js";
import { pitStopDriverInput } from "../testing/pit-bench.js";
import { inSpeedLimitZone, pitLayout, pitS, pitSection } from "../track/pit.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import {
  lapChoices,
  type RaceConfig,
  resolveRaceConfig,
  SOLO_RACE_CONFIG,
  TRACK_LIST,
} from "./config.js";
import { PIT_SERVICE_SECONDS, pitServiceFor, rightSideServiceAllowed } from "./pit.js";
import { createRace, type RaceState, raceResults, stepRace } from "./race.js";

const trackOf = (id: string): Track => {
  const data = TRACK_LIST.find((d) => d.def.id === id);
  if (!data) throw new Error(id);
  return buildTrack(data.def);
};

/** d (towards the pit side) of a car, and the lane's cross-section there. */
function sideOf(track: Track, car: CarState) {
  const layout = pitLayout(track);
  const p = projectToTrack(track, car.x, car.y);
  return { d: (layout?.sign ?? 1) * p.lateral, sec: pitSection(track, p.s) };
}

const moving = (car: CarState, speed: number): CarState => ({
  ...car,
  speed,
  vx: speed * Math.cos(car.heading),
  vy: speed * Math.sin(car.heading),
});

describe("P1: the lane is contained and the pit wall stops cars", () => {
  for (const id of ["proving-oval", "dustvale-bowl", "fernhallow-park", "port-vellamy"]) {
    const track = trackOf(id);
    const layout = pitLayout(track);
    if (!layout) throw new Error(`${id} has no pit lane`);
    const s = pitS(layout, track, (layout.pitIn + layout.pitOut) / 2);
    const sec = pitSection(track, s);
    if (!sec) throw new Error("no section");

    it(`${id}: a car in the lane cannot leave it sideways, flat out at full lock`, () => {
      for (const steer of [-1, 1]) {
        const lateral = layout.sign * ((sec.laneIn + sec.laneOut) / 2);
        let car = moving(createCarState(track, s, lateral), 20);
        for (let i = 0; i < 3 * STEPS_PER_SECOND; i++) {
          car = stepCar(car, { steer, throttle: 1, brake: 0 }, STOCK_CAR, track);
          const { d, sec: here } = sideOf(track, car);
          if (!here?.wall) break; // carried on along the lane, out of its walled part
          expect(d).toBeGreaterThan(here.laneIn);
          expect(d).toBeLessThan(here.laneOut);
        }
      }
    });

    it(`${id}: a car on the track steered at the pit wall stays on the track side`, () => {
      const steer = layout.sign > 0 ? 0.6 : -0.6; // positive steer turns right
      for (const speed of [30, 60]) {
        let car = moving(createCarState(track, s - 40, layout.sign * (sec.edge - 3)), speed);
        for (let i = 0; i < 2 * STEPS_PER_SECOND; i++) {
          car = stepCar(car, { steer, throttle: 1, brake: 0 }, STOCK_CAR, track);
          const { d, sec: here } = sideOf(track, car);
          if (here?.wall) expect(d).toBeLessThan(here.wallIn);
        }
      }
    });
  }
});

describe("pit rules", () => {
  it("only an oval offers the right-side-only service; four tyres if none chosen", () => {
    const oval = trackOf("proving-oval");
    const road = trackOf("fernhallow-park");
    expect(rightSideServiceAllowed(oval)).toBe(true);
    expect(rightSideServiceAllowed(road)).toBe(false);
    expect(pitServiceFor(road, "right")).toBe("four");
    expect(pitServiceFor(oval, "right")).toBe("right");
    expect(pitServiceFor(oval, undefined)).toBe("four");
  });

  it("four tyres or the right side only: the tyres not changed keep their wear", () => {
    const car = createCarState(trackOf("proving-oval"), 0);
    const worn = { ...car, tyreWear: { fl: 0.2, fr: 0.4, rl: 0.1, rr: 0.3 } };
    expect(fitFreshTyres(worn).tyreWear).toEqual({ fl: 0, fr: 0, rl: 0, rr: 0 });
    expect(fitFreshRightTyres(worn).tyreWear).toEqual({ fl: 0.2, fr: 0, rl: 0.1, rr: 0 });
    expect({ ...fitFreshRightTyres(worn), tyreWear: worn.tyreWear }).toEqual(worn);
  });

  it.each([
    ["proving-oval", "four"],
    ["proving-oval", "right"],
    ["fernhallow-park", "four"],
  ] as const)(
    "%s, %s: the limiter holds the limit, the service takes its time, the lap through the lane counts",
    (trackId, service) => {
      const config: RaceConfig = {
        ...SOLO_RACE_CONFIG,
        trackId,
        carClass: "stock",
        laps: lapChoices(trackId, "stock")[0] ?? 3,
        tyreWear: 3,
      };
      const { track, params } = resolveRaceConfig(config);
      const race0 = createRace({ ...config, laps: 3 }, track, ["human"]);
      const layout = pitLayout(track);
      if (!layout) throw new Error("no lane");
      const bench = benchDriverFor(track, params);
      let race: RaceState = race0;
      let over = 0;
      let overAtLine = 0;
      let zoneSteps = 0;
      let serviceSteps = 0;
      let wearAtService: CarState["tyreWear"] | undefined;
      while (race.phase !== "finished" && race.step < 600 * STEPS_PER_SECOND) {
        const c = race.cars[0];
        if (!c) break;
        const want = c.progress.lapsCompleted === 0 && c.pit.stops === 0;
        let input: CarInput = pitStopDriverInput(race, 0, track, params, bench, want, service);
        // Flat out in the lane: the limiter, not the driver, keeps the speed.
        if (c.pit.phase === "lane") input = { ...input, throttle: 1, brake: 0 };
        race = stepRace(race, [input], track, params);
        const after = race.cars[0];
        if (!after) break;
        if (after.pit.phase !== "out" && inSpeedLimitZone(track, after.point.s)) {
          // The limiter brings a car that crosses the line a little fast down within a
          // second, then holds it.
          const excess = after.car.speed - layout.def.speedLimit;
          if (zoneSteps++ < STEPS_PER_SECOND) overAtLine = Math.max(overAtLine, excess);
          else over = Math.max(over, excess);
        }
        if (after.pit.phase === "service") {
          if (serviceSteps === 0) wearAtService = after.car.tyreWear;
          serviceSteps++;
        }
      }
      const result = raceResults(race, track)[0];
      expect(result?.pitStops).toBe(1);
      expect(over).toBeLessThan(0.05);
      expect(overAtLine).toBeLessThan(1);
      expect(serviceSteps / STEPS_PER_SECOND).toBeCloseTo(PIT_SERVICE_SECONDS[service], 1);
      // The stop's lap counted: three valid laps, the second started in the pit lane.
      expect(result?.laps.map((l) => l.valid)).toEqual([true, true, true]);
      const wear = race.cars[0]?.car.tyreWear;
      expect(wearAtService).toBeDefined();
      if (service === "right" && wear && wearAtService) {
        // The left side was not changed: it carries on from where it was.
        expect(wear.fl).toBeGreaterThanOrEqual(wearAtService.fl);
      }
    },
    120_000,
  );
});

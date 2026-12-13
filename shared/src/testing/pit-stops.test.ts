/**
 * Pit stops in races (prompt 15 part A, targets P2–P6; docs/game-design/game-modes.md "Pit
 * stops"): what a stop costs per track, when a stop pays at High wear, the right-side-only
 * stop, the AI's stops and the golden hash of a High-wear race with stops. Containment (P1)
 * and the pit rules are in ../race/pit.test.ts.
 */
import { describe, expect, it } from "vitest";
import type { PitService } from "../car/types.js";
import {
  CAR_CLASSES,
  DEFAULT_RACE_CONFIG,
  hostsCarClass,
  type RaceConfig,
  resolveRaceConfig,
  TRACK_LIST,
  TYRE_WEAR_CHOICES,
  tyreWearFor,
} from "../race/config.js";
import { PIT_SERVICE_SECONDS } from "../race/pit.js";
import {
  createRace,
  positionEntries,
  type RaceState,
  racePositions,
  raceResults,
  stepRace,
} from "../race/race.js";
import { hashCarStates } from "../sim/hash.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { inPitLane } from "../track/pit.js";
import { buildTrack } from "../track/track.js";
import { benchDriverFor } from "./ai-bench.js";
import { driveLaps } from "./driver.js";
import { withoutPitLane } from "./no-pit.js";
import { pitRun, pitStopCost } from "./pit-bench.js";

describe("a pit lane changes nothing for a car that does not use it", () => {
  it.each(TRACK_LIST.map((d) => [d.def.name, d] as const))(
    "%s: the bench driver's laps are the same to the bit with and without the lane",
    (_, data) => {
      for (const carClass of ["stock", "open"]) {
        if (!hostsCarClass(data.def.id, carClass)) continue;
        const params = CAR_CLASSES[carClass];
        if (!params) throw new Error(carClass);
        const withLane = buildTrack(data.def);
        const without = buildTrack(withoutPitLane(data.def));
        const a = driveLaps(withLane, params, benchDriverFor(withLane, params), 1);
        const b = driveLaps(without, params, benchDriverFor(without, params), 1);
        expect(a.lapTime, carClass).toBeDefined();
        expect(a.lapTime, carClass).toBe(b.lapTime);
      }
    },
    60_000,
  );
});

/** One solo bench race (see ./pit-bench.ts). */
const run = (
  trackId: string,
  tyreWear: number,
  stopLaps: number[] = [],
  service: PitService = "four",
) => pitRun({ trackId, laps: 10, tyreWear, stopLaps, service }).seconds ?? Number.NaN;

describe("P2: what a stop costs", () => {
  it.each([
    ["proving-oval", "stock"],
    ["fernhallow-park", "stock"],
    ["port-vellamy", "open"],
  ] as const)(
    "%s (%s): a four-tyre stop costs 18–26 s; on an oval two tyres cost 4 s less",
    (trackId, carClass) => {
      const four = pitStopCost(trackId, carClass, "four").seconds;
      expect(four).toBeGreaterThan(18);
      expect(four).toBeLessThan(26);
      if (trackId === "proving-oval") {
        const right = pitStopCost(trackId, carClass, "right").seconds;
        expect(four - right).toBeCloseTo(PIT_SERVICE_SECONDS.four - PIT_SERVICE_SECONDS.right, 1);
      }
    },
    120_000,
  );
});

describe("P3/P4: when a stop pays", () => {
  const high = TYRE_WEAR_CHOICES.high;
  const normal = TYRE_WEAR_CHOICES.normal;

  it("Proving Oval, 10 laps: at High wear a stop after lap 5 beats no stop; at Normal it never does", () => {
    const none = run("proving-oval", high);
    expect(run("proving-oval", high, [5], "four")).toBeLessThan(none - 1);
    const calm = run("proving-oval", normal);
    for (const lap of [3, 5, 7])
      expect(run("proving-oval", normal, [lap], "four")).toBeGreaterThan(calm);
  }, 300_000);

  it("Brinecliff, 10 laps: at its High wear (2.5×) a stop after lap 4 or 5 beats no stop by a lot", () => {
    const brinecliffHigh = tyreWearFor("high", "brinecliff-speedway");
    expect(brinecliffHigh).toBe(2.5);
    const none = run("brinecliff-speedway", brinecliffHigh);
    expect(run("brinecliff-speedway", brinecliffHigh, [4], "four")).toBeLessThan(none - 10);
    expect(run("brinecliff-speedway", brinecliffHigh, [5], "four")).toBeLessThan(none - 10);
    expect(run("brinecliff-speedway", normal, [5], "four")).toBeGreaterThan(
      run("brinecliff-speedway", normal),
    );
  }, 300_000);

  it("Fernhallow Park, 4 laps (stock): at High wear the car needs a stop to finish, and one stop does", () => {
    const longest = (laps: number[] = []) =>
      pitRun({
        trackId: "fernhallow-park",
        laps: 4,
        tyreWear: tyreWearFor("high", "fernhallow-park"),
        stopLaps: laps,
      }).seconds;
    expect(longest()).toBeUndefined();
    expect(longest([2])).toBeDefined();
  }, 300_000);

  // TODO(open-question #59): on Larkmoor the car is flat out with grip to spare, so even
  // tyres worn past the cliff (10×) cost no lap time and a stop never pays. A per-track High
  // factor cannot help; a wear model where worn tyres need more slip angle for the same grip
  // (more cornering drag on the banking) might.
  it.todo(
    "Larkmoor, 6 laps: at High wear a stop is at least worth considering (open question #59)",
  );

  it("P4: late in the race the right-side stop is nearly as good as four tyres", () => {
    const four = run("proving-oval", high, [7], "four");
    const right = run("proving-oval", high, [7], "right");
    expect(right).toBeLessThan(four + 1);
  }, 300_000);
});

interface AiPitRace {
  readonly stops: readonly { readonly car: number; readonly lap: number }[];
  readonly pitContacts: number;
  readonly finished: number;
  readonly cars: number;
  readonly hash: string;
}

/** A 12-car Medium AI race, counting stops and contacts in the pit lane. */
function aiPitRace(trackId: string, laps: number, tyreWear: number, seed = 1): AiPitRace {
  const config: RaceConfig = {
    ...DEFAULT_RACE_CONFIG,
    trackId,
    carClass: "stock",
    opponents: 11,
    aiDifficulty: "medium",
    seed,
    laps,
    tyreWear,
  };
  const { track, params } = resolveRaceConfig(config);
  let race = createRace(
    config,
    track,
    Array.from({ length: 12 }, () => "medium" as const),
  );
  const stops: { car: number; lap: number }[] = [];
  let pitContacts = 0;
  while (race.phase !== "finished" && race.step < 1200 * STEPS_PER_SECOND) {
    const prev = race;
    race = stepRace(race, [], track, params);
    race.cars.forEach((c, i) => {
      const p = prev.cars[i];
      if (!p) return;
      if (c.contacts > p.contacts && inPitLane(track, c.point.s, c.point.lateral)) {
        pitContacts += c.contacts - p.contacts;
      }
      if (c.pit.phase === "service" && p.pit.phase !== "service") {
        stops.push({ car: i, lap: c.progress.lapsCompleted });
      }
    });
  }
  const results = raceResults(race, track);
  return {
    stops,
    pitContacts,
    finished: results.filter((r) => r.finished).length,
    cars: results.length,
    hash: hashCarStates(race.cars.map((c) => c.car)),
  };
}

describe("P5: the AI stops sensibly", () => {
  it("Proving Oval, 10 laps, High wear: most stop once, spread over laps, all finish, little contact in the lane", () => {
    const r = aiPitRace("proving-oval", 10, TYRE_WEAR_CHOICES.high);
    expect(r.finished).toBe(r.cars);
    expect(r.stops.length).toBeGreaterThanOrEqual(6);
    expect(new Set(r.stops.map((s) => s.car)).size).toBe(r.stops.length); // one stop each
    expect(new Set(r.stops.map((s) => s.lap)).size).toBeGreaterThanOrEqual(2); // staggered
    for (const s of r.stops) expect(s.lap).toBeGreaterThanOrEqual(3); // not on fresh tyres
    expect(r.pitContacts).toBeLessThanOrEqual(6);
  }, 300_000);

  it("Brinecliff, 10 laps, its High wear (2.5× on a surface that wears 1.8× faster): all stop once or twice and finish", () => {
    // Prompt 16 (open question #59): at 3× a set was gone in about 3 laps and cars stalled on
    // the banking on dead tyres; at 2.5× every car makes one stop and the new set lasts.
    const r = aiPitRace("brinecliff-speedway", 10, tyreWearFor("high", "brinecliff-speedway"));
    expect(r.finished).toBe(r.cars);
    const perCar = new Map<number, number>();
    for (const s of r.stops) perCar.set(s.car, (perCar.get(s.car) ?? 0) + 1);
    expect(perCar.size).toBeGreaterThanOrEqual(r.cars - 2); // nearly everyone stops
    for (const n of perCar.values()) expect(n).toBeLessThanOrEqual(2);
    expect(new Set(r.stops.map((s) => s.lap)).size).toBeGreaterThanOrEqual(2); // staggered
    expect(r.pitContacts).toBeLessThanOrEqual(2);
  }, 300_000);

  it("at Normal wear no AI car stops", () => {
    expect(aiPitRace("proving-oval", 10, TYRE_WEAR_CHOICES.normal).stops).toEqual([]);
  }, 300_000);
});

/**
 * Half the field (the six leaders after lap 1) told to stop at the end of lap 2, so they
 * arrive at the pit entry together: counts contacts in the pit lane (prompt 16, open
 * question #58).
 */
function halfFieldStops(trackId: string, laps: number, seed = 1) {
  const config: RaceConfig = {
    ...DEFAULT_RACE_CONFIG,
    trackId,
    carClass: "stock",
    opponents: 11,
    aiDifficulty: "medium",
    seed,
    laps: lapChoicesFor(trackId),
    tyreWear: TYRE_WEAR_CHOICES.normal,
  };
  const { track, params } = resolveRaceConfig(config);
  let race: RaceState = createRace(
    { ...config, laps },
    track,
    Array.from({ length: 12 }, () => "medium" as const),
  );
  let chosen: Set<number> | undefined;
  let pitContacts = 0;
  let stops = 0;
  while (race.phase !== "finished" && race.step < 1200 * STEPS_PER_SECOND) {
    if (!chosen && race.cars.some((c) => c.progress.lapsCompleted >= 1)) {
      const positions = racePositions(positionEntries(race, track));
      chosen = new Set(positions.flatMap((p, i) => (p <= 6 ? [i] : [])));
    }
    const told = chosen;
    if (told) {
      race = {
        ...race,
        cars: race.cars.map((c, i) =>
          told.has(i) && c.pit.stops === 0 && c.pit.phase === "out" && c.progress.lapsCompleted >= 1
            ? { ...c, pitPlan: "four" as const }
            : c,
        ),
      };
    }
    const prev = race;
    race = stepRace(race, [], track, params);
    race.cars.forEach((c, i) => {
      const p = prev.cars[i];
      if (!p) return;
      if (c.contacts > p.contacts && inPitLane(track, c.point.s, c.point.lateral)) {
        pitContacts += c.contacts - p.contacts;
      }
      if (c.pit.phase === "service" && p.pit.phase !== "service") stops++;
    });
  }
  return {
    stops,
    pitContacts,
    finished: raceResults(race, track).filter((r) => r.finished).length,
  };
}

/** Any lap choice of the track (the race itself runs `laps`). */
const lapChoicesFor = (trackId: string) =>
  TRACK_LIST.find((d) => d.def.id === trackId)?.laps?.default ?? 3;

describe("#58: half the field stops on the same lap", () => {
  it.each([
    ["proving-oval", 5],
    ["dustvale-bowl", 6],
    ["brinecliff-speedway", 6],
  ] as const)(
    "%s: six cars arriving together queue in the lane without touching",
    (trackId, laps) => {
      const r = halfFieldStops(trackId, laps);
      expect(r.stops).toBe(6);
      expect(r.pitContacts).toBe(0);
      expect(r.finished).toBe(12);
    },
    300_000,
  );
});

describe("P6: deterministic", () => {
  /**
   * Hash of all 12 cars at the finish of the Proving Oval P5 race (High wear, seed 1, ten
   * stops). Pins the pit rules, the AI's pit strategy and its pit-lane driving. If it changes
   * on purpose, copy the received hash here and say so in the commit message. Changed in
   * prompt 16: brakes and reverse in the physics, and the AI's `limitDecel`.
   */
  const GOLDEN_PIT_RACE_HASH = "8817d9c8";

  it("a High-wear race with stops gives the same result twice, and matches its golden hash", () => {
    const a = aiPitRace("proving-oval", 10, TYRE_WEAR_CHOICES.high);
    const b = aiPitRace("proving-oval", 10, TYRE_WEAR_CHOICES.high);
    expect(b).toEqual(a);
    expect(a.stops.length).toBeGreaterThan(0);
    expect(a.hash).toBe(GOLDEN_PIT_RACE_HASH);
  }, 300_000);
});

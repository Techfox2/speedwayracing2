import { describe, expect, it } from "vitest";
import { type CarInput, type CarState, NEUTRAL_INPUT } from "../car/types.js";
import { hashCarState } from "../sim/hash.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { driverInput, laneSetup } from "../testing/driver.js";
import { withoutPitLane } from "../testing/no-pit.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import {
  CAR_CLASSES,
  DEFAULT_LAP_COUNT,
  DEFAULT_RACE_CONFIG,
  defaultLapCount,
  hostsCarClass,
  isLapCount,
  type LapCount,
  lapChoices,
  type RaceConfig,
  resolveRaceConfig,
  SOLO_RACE_CONFIG,
  TRACK_LIST,
} from "./config.js";
import {
  COUNTDOWN_STEPS,
  countdownValue,
  createRace,
  type PositionEntry,
  type RaceState,
  racePositions,
  raceResults,
  stepRace,
} from "./race.js";
import { simulateRace } from "./simulate-race.js";

const { track, params } = resolveRaceConfig(SOLO_RACE_CONFIG);
const FULL_THROTTLE: CarInput = { steer: 0, throttle: 1, brake: 0 };
const cleanDriver = laneSetup("inside", {
  kind: "lift",
  turnThrottle: 0.92,
  anticipationSeconds: 1.5,
});
const MAX_STEPS = 10 * 60 * STEPS_PER_SECOND;

function config(laps: LapCount): RaceConfig {
  return { ...SOLO_RACE_CONFIG, laps };
}

/** Runs a race to the end with the test driver; returns the final state and every input. */
function driveRace(
  cfg: RaceConfig,
  drive = (car: CarState) => driverInput(car, track, cleanDriver),
) {
  let race = createRace(cfg, track);
  const inputs: CarInput[][] = [];
  while (race.phase !== "finished" && race.step < MAX_STEPS) {
    const car = race.cars[0]?.car as CarState;
    const input = [drive(car)];
    inputs.push(input);
    race = stepRace(race, input, track, params);
  }
  return { race, inputs };
}

describe("race config", () => {
  it("offers 3, 5 and 10 laps on the Proving Oval, with the default from its data", () => {
    expect(lapChoices("proving-oval")).toEqual([3, 5, 10]);
    expect(DEFAULT_RACE_CONFIG.laps).toBe(DEFAULT_LAP_COUNT);
    expect(defaultLapCount("proving-oval")).toBe(3);
  });

  it("gives every track three lap choices per class it hosts, in order, with the default among them", () => {
    for (const t of TRACK_LIST) {
      for (const carClass of Object.keys(CAR_CLASSES)) {
        if (!hostsCarClass(t.def.id, carClass)) continue;
        const choices = lapChoices(t.def.id, carClass);
        expect(choices).toHaveLength(3);
        expect([...choices].sort((a, b) => a - b)).toEqual(choices);
        expect(choices).toContain(defaultLapCount(t.def.id, carClass));
        for (const laps of choices) {
          expect(isLapCount(laps, t.def.id, carClass)).toBe(true);
          expect(() =>
            resolveRaceConfig({ ...SOLO_RACE_CONFIG, trackId: t.def.id, carClass, laps }),
          ).not.toThrow();
        }
      }
    }
    // Every track hosts at least one class; the street circuit is SRL Open only.
    for (const t of TRACK_LIST) {
      expect(Object.keys(CAR_CLASSES).some((c) => hostsCarClass(t.def.id, c))).toBe(true);
    }
    expect(hostsCarClass("port-vellamy", "stock")).toBe(false);
    expect(() =>
      resolveRaceConfig({ ...SOLO_RACE_CONFIG, trackId: "port-vellamy", laps: 1 }),
    ).toThrow(/No stock races/);
  });

  it("checks the lap count against the chosen track's choices", () => {
    expect(() =>
      resolveRaceConfig({ ...SOLO_RACE_CONFIG, trackId: "dustvale-bowl", laps: 3 }),
    ).toThrow();
    expect(isLapCount(6, "proving-oval")).toBe(false);
  });

  it("rejects unknown tracks, car classes and lap counts", () => {
    expect(() => resolveRaceConfig({ ...DEFAULT_RACE_CONFIG, trackId: "nope" })).toThrow();
    expect(() => resolveRaceConfig({ ...DEFAULT_RACE_CONFIG, carClass: "nope" })).toThrow();
    expect(() => resolveRaceConfig({ ...DEFAULT_RACE_CONFIG, laps: 4 as LapCount })).toThrow();
  });
});

describe("race flow", () => {
  it("counts down 3-2-1 with inputs ignored, then starts", () => {
    let race = createRace(config(3), track);
    const start = race.cars[0]?.car;
    const shown = new Set<number>();
    for (let i = 0; i < COUNTDOWN_STEPS; i++) {
      expect(race.phase).toBe("countdown");
      shown.add(countdownValue(race));
      race = stepRace(race, [FULL_THROTTLE], track, params);
    }
    expect([...shown]).toEqual([3, 2, 1]);
    expect(race.cars[0]?.car.x).toBe(start?.x);
    expect(race.cars[0]?.car.speed).toBe(0);
    expect(race.phase).toBe("racing");
    expect(countdownValue(race)).toBe(0);
    race = stepRace(race, [FULL_THROTTLE], track, params);
    expect(race.cars[0]?.car.speed).toBeGreaterThan(0);
  });

  it("finishes after exactly N valid laps, and lap times sum to the total time", () => {
    const { race } = driveRace(config(3));
    expect(race.phase).toBe("finished");
    const car = race.cars[0];
    expect(car?.finished).toBe(true);
    expect(car?.progress.lapsCompleted).toBe(3);
    const [result] = raceResults(race, track);
    expect(result?.position).toBe(1);
    expect(result?.laps).toHaveLength(3);
    expect(result?.laps.every((l) => l.valid)).toBe(true);
    const sum = result?.laps.reduce((t, l) => t + l.seconds, 0) ?? 0;
    expect(sum).toBeCloseTo(result?.totalSeconds ?? -1, 9);
    // Lap 1 is a standing start, so a flying lap is the best one.
    expect(result?.bestLapIndex).toBeGreaterThan(0);
    expect(result?.bestLapSeconds).toBe(result?.laps[result.bestLapIndex ?? 0]?.seconds);
  });

  it("is not finished one lap early", () => {
    let race = createRace(config(3), track);
    while ((race.cars[0]?.progress.lapsCompleted ?? 0) < 2) {
      race = stepRace(
        race,
        [driverInput(race.cars[0]?.car as CarState, track, cleanDriver)],
        track,
        params,
      );
    }
    expect(race.phase).toBe("racing");
    expect(race.cars[0]?.finished).toBe(false);
  });

  it("does not count a lap that cuts across the infield (real physics)", () => {
    // Steer at waypoints across the infield from the front straight to the back
    // straight, skipping the turn-1 gate, then drive normally. The oval without its pit
    // lane: the pit walls in the infield would stop the car (prompt 15).
    const track = buildTrack(withoutPitLane(PROVING_OVAL));
    const waypoints = [
      { x: 60, y: -120 },
      { x: 120, y: 0 },
      { x: 100, y: 150 },
    ];
    let wp = 0;
    const drive = (car: CarState): CarInput => {
      const target = waypoints[wp];
      if (target === undefined) return driverInput(car, track, cleanDriver);
      if (Math.hypot(target.x - car.x, target.y - car.y) < 15) wp++;
      const want = Math.atan2(target.y - car.y, target.x - car.x);
      let err = want - car.heading;
      while (err > Math.PI) err -= 2 * Math.PI;
      while (err < -Math.PI) err += 2 * Math.PI;
      // Half throttle: more spins the rear tyres on the grass (power oversteer, prompt 09).
      return { steer: Math.max(-1, Math.min(1, -3 * err)), throttle: 0.5, brake: 0 };
    };
    let race = createRace(config(3), track);
    let minLateral = 0;
    while ((race.cars[0]?.progress.laps.length ?? 0) < 1 && race.step < MAX_STEPS) {
      const car = race.cars[0]?.car as CarState;
      race = stepRace(race, [drive(car)], track, params);
      const c = race.cars[0]?.car as CarState;
      minLateral = Math.min(minLateral, projectToTrack(track, c.x, c.y).lateral);
    }
    expect(minLateral).toBeLessThan(-50); // it really went across the infield
    const progress = race.cars[0]?.progress;
    expect(progress?.laps).toEqual([expect.objectContaining({ valid: false })]);
    expect(progress?.lapsCompleted).toBe(0);
  });

  it("after the finish the car coasts to a stop, but laps and times no longer change", () => {
    const { race } = driveRace(config(3));
    const before = raceResults(race, track);
    let after = race;
    for (let i = 0; i < 20 * STEPS_PER_SECOND; i++) {
      after = stepRace(after, [FULL_THROTTLE], track, params);
    }
    expect(after.phase).toBe("finished");
    expect(raceResults(after, track)).toEqual(before);
    expect(after.cars[0]?.car.speed).toBeLessThan(1.5);
  });
});

describe("racePositions", () => {
  const e = (lapsCompleted: number, lapDistance: number, finishStep?: number): PositionEntry => ({
    finishStep,
    lapsCompleted,
    lapDistance,
  });

  it("orders finished cars by finishing time, then by laps, then by distance", () => {
    const entries = [e(2, 500), e(3, 0, 9000), e(2, 900), e(3, 0, 8000), e(1, 1700)];
    expect(racePositions(entries)).toEqual([4, 2, 3, 1, 5]);
  });

  it("keeps input order for exact ties", () => {
    expect(racePositions([e(1, 100), e(1, 100)])).toEqual([1, 2]);
  });
});

describe("simulateRace", () => {
  it("is deterministic and matches stepping the race by hand", () => {
    const { race: byHand, inputs } = driveRace(config(3));
    const a = simulateRace(config(3), inputs);
    const b = simulateRace(config(3), inputs);
    expect(a).toEqual(b);
    expect(a).toEqual(byHand);
    expect(hashCarState(a.cars[0]?.car as CarState)).toBe(
      hashCarState(byHand.cars[0]?.car as CarState),
    );
  });

  it("stops at the finish even if more inputs follow", () => {
    const { inputs } = driveRace(config(3));
    const extra = [...inputs, ...Array.from({ length: 600 }, () => [NEUTRAL_INPUT])];
    const race: RaceState = simulateRace(config(3), extra);
    expect(race.step).toBe(inputs.length);
  });
});

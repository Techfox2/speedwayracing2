import { describe, expect, it } from "vitest";
import type { CarInput } from "../car/types.js";
import { RECORDED_INPUTS } from "../sim/fixtures/recorded-inputs.js";
import { hashCarStates } from "../sim/hash.js";
import {
  carCount,
  DEFAULT_OPPONENT_COUNT,
  DEFAULT_RACE_CONFIG,
  OPPONENT_COUNT_CHOICES,
  playerSlot,
  type RaceConfig,
  resolveRaceConfig,
} from "./config.js";
import {
  COUNTDOWN_STEPS,
  createRace,
  defaultDrivers,
  FINISH_GRACE_SECONDS,
  type RaceState,
  racePositions,
  raceResults,
  stepRace,
} from "./race.js";
import { simulateRace } from "./simulate-race.js";

/** 12 cars: 11 Medium AI and the player at the back, driving the recorded inputs. */
const TWELVE: RaceConfig = {
  ...DEFAULT_RACE_CONFIG,
  opponents: 11,
  aiDifficulty: "medium",
  seed: 7,
};
const { track, params } = resolveRaceConfig(TWELVE);
const HUMAN_INPUTS: CarInput[][] = RECORDED_INPUTS.map((input) => [input]);

/**
 * Hash of all 12 cars after HUMAN_INPUTS in the TWELVE race (countdown, then AI racing,
 * drafting and contact). Pins the whole multi-car simulation: physics, drafts, contact
 * and AI.
 *
 * If this test fails, the multi-car simulation changed. If that was NOT intended, find
 * the bug. If it WAS intended (you tuned the AI, contact or drafting on purpose):
 *   1. run `pnpm --filter @game/shared test`,
 *   2. copy the received hash from the failure message into GOLDEN_RACE_HASH,
 *   3. say in the commit message that races changed (old race replays will not match).
 * The solo golden hash in ../sim/simulate.test.ts must not change for AI or contact work.
 *
 * Changed in prompt 09: the tyre model, contact yaw kicks, the pack draft (#44), the wall
 * (#42), and the AI driving within the new limits (the friction-circle cool-down, creeping
 * round a stopped car, and slowing for a slower car in the lane it is moving into).
 *
 * Changed in prompt 12: cornering drag and tyre wear in the physics (see
 * ../sim/simulate.test.ts), and the AI's passing (commits to passes, passes on the inside
 * in turns, a stopped car seen further ahead, each Easy driver's own pace, wear in its
 * grip model).
 *
 * Changed in prompt 15: the recorded-input car at the back of the grid leaves the track
 * into the Proving Oval's infield, where the new pit lane's walls now stand; the AI cars
 * then race round it differently. Without the pit lane the hash is the old one (9f444cd5):
 * the physics and the AI on the track did not change.
 *
 * Changed in prompt 16: the brakes and reverse in the physics (see ../sim/simulate.test.ts),
 * and `limitDecel` now knows the brake takes over the engine braking, so the AI no longer
 * adds a little throttle while braking at its limit.
 */
const GOLDEN_RACE_HASH = "dfcc48c1";

describe("multi-car race config", () => {
  it("offers 5, 7 or 11 opponents, with the default from one constant", () => {
    expect(OPPONENT_COUNT_CHOICES).toEqual([5, 7, 11]);
    expect(DEFAULT_RACE_CONFIG.opponents).toBe(DEFAULT_OPPONENT_COUNT);
    expect(carCount(DEFAULT_RACE_CONFIG)).toBe(DEFAULT_OPPONENT_COUNT + 1);
  });

  it("puts the player at the back of the grid by default", () => {
    expect(playerSlot(TWELVE)).toBe(11);
    expect(playerSlot({ ...TWELVE, playerGridSlot: 0 })).toBe(0);
    expect(playerSlot({ ...TWELVE, playerGridSlot: 99 })).toBe(11);
    const drivers = defaultDrivers(TWELVE);
    expect(drivers.filter((d) => d === "human")).toHaveLength(1);
    expect(drivers[11]).toBe("human");
    expect(drivers.slice(0, 11).every((d) => d === "medium")).toBe(true);
  });

  it("rejects unknown opponent counts, difficulties and bad seeds", () => {
    expect(() => resolveRaceConfig({ ...TWELVE, opponents: 4 })).toThrow();
    expect(() => resolveRaceConfig({ ...TWELVE, aiDifficulty: "pro" as "easy" })).toThrow();
    expect(() => resolveRaceConfig({ ...TWELVE, seed: -1 })).toThrow();
    expect(() => resolveRaceConfig({ ...TWELVE, seed: 1.5 })).toThrow();
  });

  it("lines cars up in rows of two with no overlaps", () => {
    const race = createRace(TWELVE, track);
    expect(race.cars).toHaveLength(12);
    for (let i = 0; i < race.cars.length; i++) {
      for (let j = i + 1; j < race.cars.length; j++) {
        const a = race.cars[i]?.car;
        const b = race.cars[j]?.car;
        if (!a || !b) throw new Error("missing car");
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(5);
      }
    }
  });
});

describe("multi-car simulation", () => {
  it("is deterministic with 12 cars: same config and human inputs, same race", () => {
    const run = () => {
      let race: RaceState = createRace(TWELVE, track);
      const hashes: string[] = [];
      for (const input of HUMAN_INPUTS) {
        race = stepRace(race, input, track, params);
        hashes.push(hashCarStates(race.cars.map((c) => c.car)));
      }
      return { hashes, race };
    };
    const a = run();
    const b = run();
    expect(a.hashes).toEqual(b.hashes);
    expect(a.race).toEqual(b.race);
  });

  it("simulateRace takes human inputs only and regenerates the AI from the seed", () => {
    const a = simulateRace(TWELVE, HUMAN_INPUTS);
    const b = simulateRace(TWELVE, HUMAN_INPUTS);
    expect(hashCarStates(a.cars.map((c) => c.car))).toBe(hashCarStates(b.cars.map((c) => c.car)));
    // A different seed gives a different race.
    const c = simulateRace({ ...TWELVE, seed: 8 }, HUMAN_INPUTS);
    expect(hashCarStates(c.cars.map((x) => x.car))).not.toBe(
      hashCarStates(a.cars.map((x) => x.car)),
    );
  });

  it("matches the golden race hash", () => {
    const race = simulateRace(TWELVE, HUMAN_INPUTS);
    expect(race.step).toBe(HUMAN_INPUTS.length);
    expect(hashCarStates(race.cars.map((c) => c.car))).toBe(GOLDEN_RACE_HASH);
  });

  it("keeps every car still during the countdown and moves the AI after go", () => {
    let race = createRace(TWELVE, track);
    const start = race.cars.map((c) => c.car);
    for (let i = 0; i < COUNTDOWN_STEPS; i++) race = stepRace(race, [], track, params);
    race.cars.forEach((c, i) => {
      expect([c.car.x, c.car.y, c.car.speed]).toEqual([start[i]?.x, start[i]?.y, 0]);
    });
    for (let i = 0; i < 120; i++) race = stepRace(race, [], track, params);
    const ai = race.cars.filter((c) => c.driver.kind === "ai");
    expect(ai.every((c) => c.car.speed > 10)).toBe(true);
    // The player gave no input and has not moved.
    expect(race.cars[11]?.car.speed).toBe(0);
  });
});

describe("chequered flag", () => {
  it("lapped cars finish at their next crossing, a lap down; a stopped car is a DNF", () => {
    // 3 laps, 5 Easy AI, and a player who never moves.
    const cfg: RaceConfig = { ...DEFAULT_RACE_CONFIG, laps: 3, opponents: 5, seed: 3 };
    let race = createRace(cfg, track);
    while (race.phase !== "finished" && race.step < 20 * 60 * 60) {
      race = stepRace(race, [], track, params);
    }
    expect(race.phase).toBe("finished");
    const results = raceResults(race, track);
    expect(results).toHaveLength(6);
    const player = results.find((r) => r.carId === playerSlot(cfg));
    expect(player?.dnf).toBe(true);
    expect(player?.position).toBe(6);
    expect(player?.finished).toBe(false);
    const winner = results[0];
    if (!winner || winner.totalSeconds === undefined || race.flagStep === undefined) {
      throw new Error("no winner");
    }
    // The race ended FINISH_GRACE_SECONDS after the winner, because of the DNF.
    expect(race.step - race.flagStep).toBe(FINISH_GRACE_SECONDS * 60);
    for (const r of results.slice(0, 5)) {
      expect(r.finished).toBe(true);
      expect(r.lapsDown).toBe(0);
    }
  });

  it("orders lapped finishers behind lead-lap finishers, DNFs last", () => {
    const positions = racePositions([
      { finishStep: 100, lapsCompleted: 2, lapDistance: 0 }, // lapped, crossed early
      { finishStep: 200, lapsCompleted: 3, lapDistance: 0 }, // winner
      { finishStep: undefined, lapsCompleted: 3, lapDistance: 50, dnf: true },
      { finishStep: undefined, lapsCompleted: 2, lapDistance: 900 }, // still running
      { finishStep: 210, lapsCompleted: 3, lapDistance: 0 },
    ]);
    expect(positions).toEqual([3, 1, 5, 4, 2]);
  });
});

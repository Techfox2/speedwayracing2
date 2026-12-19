import { describe, expect, it } from "vitest";
import { DEFAULT_RACE_CONFIG, type RaceConfig, resolveRaceConfig } from "../race/config.js";
import { createRace, type DriverSpec, type RaceState, stepRace } from "../race/race.js";
import { hashCarStates } from "../sim/hash.js";
import { playerRace } from "./award.js";
import { EMPTY_TALLY, type RaceTally, updateRaceTally } from "./race-tally.js";
import { raceXp } from "./xp.js";

/** Six cars on the Proving Oval: five Easy AI and, at the back, a Medium AI as "the player". */
const CONFIG: RaceConfig = { ...DEFAULT_RACE_CONFIG, opponents: 5, laps: 3, seed: 21 };
const DRIVERS: DriverSpec[] = ["easy", "easy", "easy", "easy", "easy", "medium"];
const SLOT = 5;

function run(withTally: boolean): { race: RaceState; tally: RaceTally } {
  const { track, params } = resolveRaceConfig(CONFIG);
  let race = createRace(CONFIG, track, DRIVERS);
  let tally = EMPTY_TALLY;
  for (let i = 0; i < 60 * 60 * 6 && race.phase !== "finished"; i++) {
    const next = stepRace(race, [], track, params);
    if (withTally) tally = updateRaceTally(tally, race, next, track, SLOT);
    race = next;
  }
  return { race, tally };
}

describe("the race tally", () => {
  const { race, tally } = run(true);
  const { track } = resolveRaceConfig(CONFIG);

  it("counts overtakes (each car once), laps led and the distance driven", () => {
    expect(race.phase).toBe("finished");
    expect(tally.overtakes).toBe(new Set(tally.passed).size);
    expect(tally.overtakes).toBeLessThanOrEqual(5);
    expect(tally.passed).not.toContain(SLOT);
    expect(tally.lapsLed).toBeLessThanOrEqual(CONFIG.laps);
    // About three laps of the oval (the car stops counting at its flag).
    expect(tally.distance).toBeGreaterThan(track.length * 2.9);
    expect(tally.distance).toBeLessThan(track.length * 3.2);
  });

  it("only reads the race: the cars end exactly as without it", () => {
    const plain = run(false).race;
    expect(hashCarStates(race.cars.map((c) => c.car))).toBe(
      hashCarStates(plain.cars.map((c) => c.car)),
    );
  });

  it("feeds the XP rules from the race's own results", () => {
    const me = playerRace(race, track, SLOT, tally);
    expect(me.input.cars).toBe(6);
    expect(me.input.overtakes).toBe(tally.overtakes);
    expect(me.input.raceLaps).toBe(3);
    expect(me.summary.distance).toBe(tally.distance);
    const xp = raceXp(me.input, { firstWinAvailable: true, shortRaceXp: 0 });
    expect(xp.total).toBeGreaterThan(0);
    // Gaining places from the back: the overtakes were noticed.
    if (me.input.position < 6) expect(tally.overtakes).toBeGreaterThan(0);
  });
});

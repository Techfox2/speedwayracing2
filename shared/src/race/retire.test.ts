import { describe, expect, it } from "vitest";
import { type CarInput, NEUTRAL_INPUT } from "../car/types.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { pitBox } from "../track/pit.js";
import { projectToTrack } from "../track/track.js";
import { DEFAULT_RACE_CONFIG, playerSlot, type RaceConfig, resolveRaceConfig } from "./config.js";
import { createRace, type RaceState, raceResults, retireCar, stepRace } from "./race.js";

// Retiring (prompt 18 part C, open question #61): a championship round's "Retire".
const config: RaceConfig = { ...DEFAULT_RACE_CONFIG, opponents: 5, laps: 3, seed: 18 };
const { track, params } = resolveRaceConfig(config);
const FLAT_OUT: CarInput = { steer: 0, throttle: 1, brake: 0 };

function run(race: RaceState, seconds: number, input: CarInput): RaceState {
  let r = race;
  for (let i = 0; i < seconds * STEPS_PER_SECOND && r.phase !== "finished"; i++) {
    r = stepRace(r, [input], track, params);
  }
  return r;
}

describe("retireCar", () => {
  it("parks the car in its pit box, out of the race, and the field races on to the flag", () => {
    const slot = playerSlot(config);
    // The player sits on the grid while the field gets going, then retires.
    let race = run(createRace(config, track), 8, NEUTRAL_INPUT);
    race = retireCar(race, track, slot);
    const me = race.cars[slot];
    expect(me?.finished).toBe(true);
    expect(me?.dnf).toBe(true);
    expect(me?.finishStep).toBeUndefined();
    expect(me?.car.speed).toBe(0);
    const box = pitBox(track, slot);
    if (!box || !me) throw new Error("the Proving Oval has a pit lane");
    const at = projectToTrack(track, me.car.x, me.car.y);
    expect(Math.abs(at.s - box.s)).toBeLessThan(0.5);
    expect(Math.abs(at.lateral - box.lateral)).toBeLessThan(0.5);
    const parked = { x: me.car.x, y: me.car.y };

    // The player's keys no longer move it; the others race to the flag.
    race = run(race, 600, FLAT_OUT);
    expect(race.phase).toBe("finished");
    const after = race.cars[slot]?.car;
    expect(Math.hypot((after?.x ?? 0) - parked.x, (after?.y ?? 0) - parked.y)).toBeLessThan(0.05);
    const results = raceResults(race, track);
    const mine = results.find((r) => r.carId === race.cars[slot]?.id);
    expect(mine?.dnf).toBe(true);
    expect(mine?.finished).toBe(false);
    expect(mine?.position).toBe(results.length);
    expect(results.filter((r) => r.finished)).toHaveLength(results.length - 1);
  }, 60_000);

  it("leaves a finished car's result alone", () => {
    const race = createRace(config, track);
    const slot = playerSlot(config);
    const done: RaceState = {
      ...race,
      cars: race.cars.map((c, i) => (i === slot ? { ...c, finished: true, finishStep: 100 } : c)),
    };
    expect(retireCar(done, track, slot)).toBe(done);
  });
});

import {
  carParamsFor,
  createRace,
  createRecorder,
  ghostKey,
  type RaceState,
  recordStep,
  replayGhost,
  resolveRaceConfig,
  STEPS_PER_SECOND,
  stepRace,
  type TimeTrialKey,
  type TimeTrialLap,
  timeTrialConfig,
  timeTrialInput,
} from "@game/shared";
import { benchDriverFor, benchTrafficInput } from "@game/shared/testing";
import { describe, expect, it } from "vitest";
import { memoryStore } from "../platform/platform.js";
import { TimeTrialRun } from "./time-trial.js";

const KEY: TimeTrialKey = { trackId: "proving-oval", carClass: "stock" };

/** One time-trial lap on Proving Oval, driven by the bench driver. */
function driveLap() {
  const config = timeTrialConfig(KEY.trackId, KEY.carClass);
  const { track, params } = resolveRaceConfig(config);
  const own = carParamsFor(config, 0, params);
  const setup = benchDriverFor(track, own);
  let race: RaceState = createRace(config, track);
  let recorder = createRecorder(KEY);
  let lap: TimeTrialLap | undefined;
  while (!lap && race.step < 5 * 60 * STEPS_PER_SECOND) {
    const input = timeTrialInput(benchTrafficInput(race, 0, track, setup, own));
    const next = stepRace(race, [input], track, params);
    const recorded = recordStep(recorder, input, race, next);
    recorder = recorded.recorder;
    lap = recorded.lap;
    race = next;
  }
  if (!lap) throw new Error("no lap");
  const cars = replayGhost(lap.ghost, track, params)?.cars ?? [];
  return { lap, cars, track, params, step: race.step };
}

describe("a time-trial run (prompt 21 part D)", () => {
  const { lap, cars, track, params, step } = driveLap();

  it("saves the first counted lap as the ghost and shows it", () => {
    const store = memoryStore();
    const run = new TimeTrialRun(store, KEY, track, params, undefined);
    expect(run.ghostStatus).toBe("none");
    expect(run.ghostAt(0)).toBeUndefined();
    run.completeLap(lap, cars, true, [], step);
    expect(store.get(ghostKey(KEY))).not.toBeNull();
    expect(run.ghostStatus).toBe("shown");
    expect(run.ghostLapSeconds).toBe(lap.steps / STEPS_PER_SECOND);
    const hud = run.hud(step, []);
    expect(hud.message).toBe("New personal best");
    expect(hud.best).toBe(lap.steps / STEPS_PER_SECOND);
    // The message goes after a few seconds.
    expect(run.hud(step + 10 * STEPS_PER_SECOND, []).message).toBeUndefined();
  });

  it("loads the saved ghost next time, and gives splits against it", () => {
    const store = memoryStore();
    new TimeTrialRun(store, KEY, track, params, undefined).completeLap(lap, cars, true, [], step);
    const again = new TimeTrialRun(store, KEY, track, params, lap.steps);
    expect(again.ghostStatus).toBe("shown");
    expect(again.ghostAt(0)).toEqual(cars[0]);
    const split = again.hud(0, [(lap.splits[0] ?? 0) + 30]).split;
    expect(split).toEqual({ index: 1, delta: 0.5 });
  });

  it("does not count a cut lap, and keeps the ghost", () => {
    const store = memoryStore();
    const run = new TimeTrialRun(store, KEY, track, params, undefined);
    run.completeLap(lap, cars, true, [], step);
    const saved = store.get(ghostKey(KEY));
    run.completeLap({ ...lap, valid: false, steps: lap.steps - 100 }, cars, false, [], step + 1);
    expect(run.hud(step + 1, []).message).toBe("Lap not counted");
    expect(store.get(ghostKey(KEY))).toBe(saved);
    // A slower counted lap: the gap to the best.
    run.completeLap({ ...lap, steps: lap.steps + 30 }, cars, false, [], step + 2);
    expect(run.hud(step + 2, []).message).toBe("+0.500 s");
  });

  it("marks a ghost from other physics outdated and does not show it", () => {
    const store = memoryStore();
    store.set(ghostKey(KEY), JSON.stringify({ ...lap.ghost, finalHash: "00000000" }));
    const run = new TimeTrialRun(store, KEY, track, params, lap.steps);
    expect(run.ghostStatus).toBe("outdated");
    expect(run.ghostAt(0)).toBeUndefined();
    expect(run.hud(0, []).ghost).toBe("outdated");
  });
});

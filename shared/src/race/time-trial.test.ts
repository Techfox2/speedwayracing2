import { describe, expect, it } from "vitest";
import { GT_MAKE_PARAMS, type GtMakeId } from "../car/gt.js";
import type { CarInput } from "../car/types.js";
import { hashCarState } from "../sim/hash.js";
import { benchDriverFor, benchTrafficInput } from "../testing/ai-bench.js";
import { carParamsFor, resolveRaceConfig } from "./config.js";
import { createRace, type RaceState, stepRace } from "./race.js";
import {
  createRecorder,
  decodeInputs,
  encodeInputs,
  type Ghost,
  ghostKey,
  parseGhost,
  recordStep,
  replayGhost,
  type TimeTrialKey,
  type TimeTrialLap,
  timeTrialConfig,
  timeTrialInput,
  timeTrialLapValid,
} from "./time-trial.js";

/** Drives a time trial with the bench driver until `laps` laps are done; returns them. */
function driveTimeTrial(key: TimeTrialKey, laps: number) {
  const config = timeTrialConfig(key.trackId, key.carClass, key.make);
  const { track, params } = resolveRaceConfig(config);
  const own = carParamsFor(config, 0, params);
  const setup = benchDriverFor(track, own);
  let race: RaceState = createRace(config, track);
  let recorder = createRecorder(key);
  const done: TimeTrialLap[] = [];
  while (done.length < laps && race.step < 20 * 60 * 60) {
    const input = timeTrialInput(benchTrafficInput(race, 0, track, setup, own));
    const next = stepRace(race, [input], track, params);
    const recorded = recordStep(recorder, input, race, next);
    recorder = recorded.recorder;
    if (recorded.lap) done.push(recorded.lap);
    race = next;
  }
  return { laps: done, track, params, race };
}

describe("time-trial inputs", () => {
  it("quantises steering and pedals to a byte each, pit service four tyres", () => {
    const q = timeTrialInput({ steer: -0.3337, throttle: 0.5, brake: 1, pitService: "right" });
    expect(q.steer * 127).toBeCloseTo(-42, 9);
    expect(q.throttle * 255).toBeCloseTo(128, 9);
    expect(q.brake).toBe(1);
    expect(q.pitService).toBe("four");
    // Quantising twice changes nothing (the stored ghost replays the very same numbers).
    expect(timeTrialInput(q)).toEqual(q);
  });

  it("codes and decodes a lap's inputs exactly", () => {
    const inputs: CarInput[] = [];
    let seed = 7;
    for (let i = 0; i < 2000; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const r = seed / 2147483648;
      inputs.push(
        timeTrialInput({
          steer: i % 300 < 150 ? r * 2 - 1 : 0,
          throttle: i % 500 < 400 ? 1 : 0,
          brake: i % 500 < 400 ? 0 : r,
        }),
      );
    }
    const code = encodeInputs(inputs);
    expect(decodeInputs(code, inputs.length)).toEqual(inputs);
    // Damaged or cut-short codes are refused, not misread.
    expect(decodeInputs(code, inputs.length + 1)).toBeUndefined();
    expect(decodeInputs(`${code}AAAA`, inputs.length)).toBeUndefined();
    expect(decodeInputs("not base64!", inputs.length)).toBeUndefined();
  });

  it("counts a lap only with every checkpoint and no track-limit warning", () => {
    expect(timeTrialLapValid({ steps: 100, valid: true }, 2, 2)).toBe(true);
    expect(timeTrialLapValid({ steps: 100, valid: true }, 2, 3)).toBe(false);
    expect(timeTrialLapValid({ steps: 100, valid: false }, 0, 0)).toBe(false);
  });
});

describe("time-trial ghosts", () => {
  it("has no AI and no tyre wear, and the track's longest run of laps", () => {
    const config = timeTrialConfig("proving-oval", "stock");
    expect(config.opponents).toBe(0);
    expect(config.tyreWear).toBe(0);
    expect(createRace(config, resolveRaceConfig(config).track).cars).toHaveLength(1);
    expect(timeTrialConfig("fernhallow-park", "gt", "brennvik").makes).toEqual(["brennvik"]);
    expect(ghostKey({ trackId: "fernhallow-park", carClass: "gt", make: "brennvik" })).toBe(
      "ghost.fernhallow-park.gt.brennvik",
    );
  });

  const cases: { name: string; key: TimeTrialKey }[] = [
    { name: "an oval in SRL Stock", key: { trackId: "proving-oval", carClass: "stock" } },
    {
      name: "a road course in SRL GT",
      key: { trackId: "fernhallow-park", carClass: "gt", make: "ostvald" },
    },
  ];
  for (const { name, key } of cases) {
    it(`replays a saved lap to the same lap time and final hash on ${name}`, () => {
      const { laps, track, params } = driveTimeTrial(key, 2);
      expect(laps).toHaveLength(2);
      for (const lap of laps) {
        expect(lap.valid).toBe(true);
        // Through storage and back, as the game keeps it.
        const ghost = parseGhost(JSON.stringify(lap.ghost)) as Ghost;
        const replay = replayGhost(ghost, track, params);
        expect(replay).toBeDefined();
        expect(replay?.cars).toHaveLength(lap.steps + 1);
        expect(hashCarState(replay?.cars[lap.steps] as never)).toBe(lap.ghost.finalHash);
        expect(replay?.splits).toEqual(lap.splits);
        expect(lap.splits.length).toBe(track.checkpoints.length - 1);
        // Compact: a lap of a minute or two takes a few kilobytes.
        expect(JSON.stringify(ghost).length).toBeLessThan(16_000);
      }
      // The first lap is a standing start, the second a flying lap: faster.
      expect(laps[1]?.steps ?? 0).toBeLessThan(laps[0]?.steps ?? 0);
    });
  }

  it("marks a ghost from other physics, another track or a damaged save as outdated", () => {
    const key: TimeTrialKey = { trackId: "proving-oval", carClass: "stock" };
    const { laps, track, params } = driveTimeTrial(key, 1);
    const ghost = laps[0]?.ghost as Ghost;
    expect(replayGhost(ghost, track, params)).toBeDefined();
    // The physics changed (a little more acceleration): the replay no longer ends the same way.
    const changed = { ...params, acceleration: params.acceleration * 1.01 };
    expect(replayGhost(ghost, track, changed)).toBeUndefined();
    const other = resolveRaceConfig(timeTrialConfig("dustvale-bowl", "stock")).track;
    expect(replayGhost(ghost, other, params)).toBeUndefined();
    expect(replayGhost({ ...ghost, finalHash: "00000000" }, track, params)).toBeUndefined();
    expect(replayGhost({ ...ghost, start: "{" }, track, params)).toBeUndefined();
    expect(parseGhost("{}")).toBeUndefined();
    expect(parseGhost("nonsense")).toBeUndefined();
    expect(parseGhost(null)).toBeUndefined();
  });

  it("drives each GT make with its own parameters", () => {
    const make: GtMakeId = "ilvane";
    const config = timeTrialConfig("proving-oval", "gt", make);
    const { params } = resolveRaceConfig(config);
    expect(carParamsFor(config, 0, params)).toBe(GT_MAKE_PARAMS[make]);
  });
});

/**
 * Golden hashes for SRL Open races (prompt 10): one solo run and one 12-car race with the
 * open-wheel car on each of its tracks. The stock car's hashes (./track-golden.test.ts,
 * ../sim/simulate.test.ts, ../race/multi-car.test.ts) must not change for open-wheel work.
 * Update these the same way as ./track-golden.test.ts explains.
 */
import { describe, expect, it } from "vitest";
import { OPEN_CAR } from "../car/open.js";
import { createCarState } from "../car/state.js";
import type { CarInput } from "../car/types.js";
import { DEFAULT_RACE_CONFIG, type RaceConfig, resolveRaceConfig } from "../race/config.js";
import { createRace, stepRace } from "../race/race.js";
import { RECORDED_INPUTS } from "../sim/fixtures/recorded-inputs.js";
import { hashCarState, hashCarStates } from "../sim/hash.js";
import { simulate } from "../sim/simulate.js";
import { BRINECLIFF_SPEEDWAY_DATA } from "./brinecliff-speedway.js";
import { LARKMOOR_SUPERSPEEDWAY_DATA } from "./larkmoor-superspeedway.js";
import { PROVING_OVAL_DATA } from "./proving-oval.js";
import { buildTrack } from "./track.js";

// Changed in prompt 12 (cornering drag, tyre wear, AI passing): see
// ../sim/simulate.test.ts and ../race/multi-car.test.ts. Brinecliff's changed again in
// prompt 13: its surface wears tyres 1.8× as fast (`tyreWear` in its track data, open
// question #50). The Proving Oval keeps the factor 1 and Larkmoor too, so theirs did not.
// Changed in prompt 15 (all but the Proving Oval's solo run): the recorded inputs drive the
// car into the infield, where the new pit lane's walls now stand (without the pit lane every
// hash is the same as before; the physics did not change). All changed in prompt 16:
// brakes and reverse (see ../sim/simulate.test.ts and ../race/multi-car.test.ts).
const GOLDEN: Record<string, { readonly solo: string; readonly race: string }> = {
  [PROVING_OVAL_DATA.def.id]: { solo: "0360c12c", race: "e6b6bf00" },
  [BRINECLIFF_SPEEDWAY_DATA.def.id]: { solo: "8f9cbef4", race: "2f3f8eee" },
  [LARKMOOR_SUPERSPEEDWAY_DATA.def.id]: { solo: "f478115a", race: "27c3813d" },
};

const HUMAN_INPUTS: CarInput[][] = RECORDED_INPUTS.map((input) => [input]);

describe.each([PROVING_OVAL_DATA, BRINECLIFF_SPEEDWAY_DATA, LARKMOOR_SUPERSPEEDWAY_DATA])(
  "SRL Open golden hashes: $def.name",
  (data) => {
    const golden = GOLDEN[data.def.id];

    it("solo: the recorded inputs from the start line", () => {
      const track = buildTrack(data.def);
      const states = simulate(createCarState(track, 0), RECORDED_INPUTS, OPEN_CAR, track);
      const final = states[states.length - 1];
      if (!final) throw new Error("no final state");
      expect(hashCarState(final)).toBe(golden?.solo);
    });

    it("12 cars: 11 Medium AI and the recorded inputs at the back", () => {
      const config: RaceConfig = {
        ...DEFAULT_RACE_CONFIG,
        trackId: data.def.id,
        carClass: OPEN_CAR.id,
        laps: data.openLaps?.default ?? 0,
        opponents: 11,
        aiDifficulty: "medium",
        seed: 7,
      };
      const { track, params } = resolveRaceConfig(config);
      let race = createRace(config, track);
      for (const input of HUMAN_INPUTS) race = stepRace(race, input, track, params);
      expect(hashCarStates(race.cars.map((c) => c.car))).toBe(golden?.race);
    });
  },
);

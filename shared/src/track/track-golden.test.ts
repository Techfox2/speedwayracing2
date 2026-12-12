/**
 * Golden hashes for the SRL Stock tracks (prompt 08): one solo run and one 12-car race on
 * each track, so a change to a track's data, the oval helper or the track builder cannot
 * slip through unnoticed. The Proving Oval keeps its own hashes in ../sim/simulate.test.ts
 * and ../race/multi-car.test.ts; they must not change for track work.
 *
 * If a test here fails, the track or the simulation on it changed. If that was NOT
 * intended, find the bug. If it WAS intended (you changed a track's layout, width or
 * banking, or tuned physics, drafting, contact or the AI on purpose):
 *   1. run `pnpm --filter @game/shared test`,
 *   2. copy the received hash from the failure message into GOLDEN below,
 *   3. say in the commit message which track changed (old replays on it will not match).
 */
import { describe, expect, it } from "vitest";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput } from "../car/types.js";
import {
  DEFAULT_RACE_CONFIG,
  OPPONENT_COUNT_CHOICES,
  type RaceConfig,
  resolveRaceConfig,
  TRACK_LIST,
} from "../race/config.js";
import { createRace, GRID_DISTANCE_AFTER_LINE, GRID_ROW_SPACING, stepRace } from "../race/race.js";
import { RECORDED_INPUTS } from "../sim/fixtures/recorded-inputs.js";
import { hashCarState, hashCarStates } from "../sim/hash.js";
import { simulate } from "../sim/simulate.js";
import { BRINECLIFF_SPEEDWAY_DATA } from "./brinecliff-speedway.js";
import { DUSTVALE_BOWL_DATA } from "./dustvale-bowl.js";
import { LARKMOOR_SUPERSPEEDWAY_DATA } from "./larkmoor-superspeedway.js";
import { buildTrack } from "./track.js";

// Changed in prompt 09 (tyre model, contact spin, pack draft, wall, AI) and in prompt 12
// (cornering drag, tyre wear, AI passing): see ../sim/simulate.test.ts and
// ../race/multi-car.test.ts. Brinecliff's changed again in prompt 13: its surface wears
// tyres 1.8× as fast (`tyreWear` in its track data, open question #50); the others' tracks
// keep the factor 1, so their hashes did not change. All three changed in prompt 15: the
// recorded inputs drive the car off the inside of the track into the infield, where the new
// pit lane's walls now stand (without the pit lane every hash is the same as before; the
// physics did not change). All changed in prompt 16: brakes and reverse (see
// ../sim/simulate.test.ts and ../race/multi-car.test.ts).
const GOLDEN: Record<string, { readonly solo: string; readonly race: string }> = {
  [DUSTVALE_BOWL_DATA.def.id]: { solo: "516136bd", race: "b14e471a" },
  [BRINECLIFF_SPEEDWAY_DATA.def.id]: { solo: "0cb25493", race: "124beb7a" },
  [LARKMOOR_SUPERSPEEDWAY_DATA.def.id]: { solo: "37278c94", race: "032658fa" },
};

const HUMAN_INPUTS: CarInput[][] = RECORDED_INPUTS.map((input) => [input]);

describe.each([DUSTVALE_BOWL_DATA, BRINECLIFF_SPEEDWAY_DATA, LARKMOOR_SUPERSPEEDWAY_DATA])(
  "golden hashes: $def.name",
  (data) => {
    const golden = GOLDEN[data.def.id];

    it("solo: the recorded inputs from the start line", () => {
      const track = buildTrack(data.def);
      const states = simulate(createCarState(track, 0), RECORDED_INPUTS, STOCK_CAR, track);
      const final = states[states.length - 1];
      if (!final) throw new Error("no final state");
      expect(hashCarState(final)).toBe(golden?.solo);
    });

    it("12 cars: 11 Medium AI and the recorded inputs at the back", () => {
      const config: RaceConfig = {
        ...DEFAULT_RACE_CONFIG,
        trackId: data.def.id,
        laps: data.laps?.default ?? 1,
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

describe("grids and the final gate", () => {
  // The last row of the biggest grid starts this far behind the line, m.
  const lastRow = Math.ceil((Math.max(...OPPONENT_COUNT_CHOICES) + 1) / 2) - 1;
  const gridBack = lastRow * GRID_ROW_SPACING - GRID_DISTANCE_AFTER_LINE;
  it.each(TRACK_LIST.map((d) => [d.def.name, d] as const))(
    "%s: the whole grid starts past the final gate, so lap 1 counts",
    (_, data) => {
      const track = buildTrack(data.def);
      const last = track.checkpoints[track.checkpoints.length - 1] ?? 0;
      // At least a car length of room behind the back row.
      expect(track.length - last).toBeGreaterThan(gridBack + 2 * STOCK_CAR.halfLength);
    },
  );
});

import { describe, expect, it } from "vitest";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import { RECORDED_INPUTS } from "./fixtures/recorded-inputs.js";
import { hashCarState } from "./hash.js";
import { simulate } from "./simulate.js";

const track = buildTrack(PROVING_OVAL);

/**
 * Final-state hash of RECORDED_INPUTS from the start line with the stock car on the
 * proving oval.
 *
 * If this test fails, the physics output changed. If that was NOT intended, find the bug.
 * If it WAS intended (you tuned constants or changed the model on purpose):
 *   1. run `pnpm --filter @game/shared test`,
 *   2. copy the received hash from the failure message into GOLDEN_FINAL_HASH,
 *   3. say in the commit message that the physics changed (old replays will no longer match).
 *
 * Changed in prompt 09: the two-axle tyre model (oversteer and spins) replaced the yaw-rate
 * limit and slip cap, and the wall's brush loss went up (#42).
 *
 * Changed in prompt 12: cornering drag (each axle loses speed in proportion to how hard it
 * works sideways, ADR 0010) and tyre wear (four tyres in the car state and the hash; wear
 * lowers grip). Replays recorded before prompt 12 no longer match.
 *
 * Changed in prompt 16: brakes and reverse (ADR 0010 addendum). The car state gains the
 * brake pressure, the reverse hold and each axle's wheel slip (all hashed); the brake ramps
 * up over 0.12 s, each axle brakes up to its tyres' grip and shares it with cornering, the
 * brake takes over the engine braking, and reverse needs a real stop. Replays recorded
 * before prompt 16 no longer match.
 */
const GOLDEN_FINAL_HASH = "da4dea0d";

describe("simulate", () => {
  it("returns the initial state plus one state per input", () => {
    const states = simulate(createCarState(track, 0), RECORDED_INPUTS, STOCK_CAR, track);
    expect(states).toHaveLength(RECORDED_INPUTS.length + 1);
  });

  it("is deterministic: same start and inputs give identical states", () => {
    const a = simulate(createCarState(track, 0), RECORDED_INPUTS, STOCK_CAR, track).map(
      hashCarState,
    );
    const b = simulate(createCarState(track, 0), RECORDED_INPUTS, STOCK_CAR, track).map(
      hashCarState,
    );
    expect(a).toEqual(b);
  });

  it("matches the golden final hash for the recorded input sequence", () => {
    const states = simulate(createCarState(track, 0), RECORDED_INPUTS, STOCK_CAR, track);
    const final = states[states.length - 1];
    if (!final) throw new Error("no final state");
    expect(hashCarState(final)).toBe(GOLDEN_FINAL_HASH);
  });

  it("hashes differ when any field differs", () => {
    const s = createCarState(track, 0);
    expect(hashCarState(s)).toBe(hashCarState({ ...s }));
    expect(hashCarState(s)).not.toBe(hashCarState({ ...s, x: s.x + 1e-12 }));
    expect(hashCarState(s)).not.toBe(hashCarState({ ...s, wallContact: true }));
    expect(hashCarState(s)).not.toBe(hashCarState({ ...s, brake: 0.5 }));
    expect(hashCarState(s)).not.toBe(hashCarState({ ...s, reverseHold: 0.1 }));
    expect(hashCarState(s)).not.toBe(hashCarState({ ...s, wheelSlip: { front: -1, rear: 0 } }));
  });
});

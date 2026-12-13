/**
 * G1 and G2 on one track (prompt 17, docs/game-design/cars.md "The GT class"): the four GT
 * makes' best clean laps (the handling bench's best-lap search, `predictLap`) are within
 * `GT_BALANCE_SPREAD` of each other (G2, the balance of performance), and with `classes` a
 * clean GT lap is faster than the stock car's and slower than the open car's (G1). One file
 * per track (../gt-balance-*.test.ts) so they run in parallel.
 */
import { describe, expect, it } from "vitest";
import { GT_MAKE_IDS, GT_MAKE_PARAMS } from "../../car/gt.js";
import { OPEN_CAR } from "../../car/open.js";
import { STOCK_CAR } from "../../car/stock.js";
import { max, min } from "../../math/index.js";
import { buildTrack } from "../../track/track.js";
import type { TrackData } from "../../track/types.js";
import { predictLap } from "../track-check.js";

/** G2: the slowest make's best lap at most this much slower than the fastest's (about 1%). */
export const GT_BALANCE_SPREAD = 0.01;
const TIMEOUT_MS = 300_000;

export function describeGtBalance(data: TrackData, classes = false): void {
  describe(`${classes ? "G1 and G2" : "G2"} on ${data.def.name}`, () => {
    const track = buildTrack(data.def);
    let laps: Record<string, number> | undefined;
    const lapsOf = () => {
      laps ??= Object.fromEntries(
        GT_MAKE_IDS.map((m) => [
          m,
          predictLap(track, GT_MAKE_PARAMS[m]).lapTime ?? Number.POSITIVE_INFINITY,
        ]),
      );
      return laps;
    };

    it(
      `G2: the four makes' best clean laps are within ${GT_BALANCE_SPREAD * 100}% of each other`,
      () => {
        const times = Object.values(lapsOf());
        for (const t of times) expect(t).toBeLessThan(Number.POSITIVE_INFINITY);
        const best = times.reduce((a, b) => min(a, b));
        const worst = times.reduce((a, b) => max(a, b));
        expect((worst - best) / best).toBeLessThanOrEqual(GT_BALANCE_SPREAD);
      },
      TIMEOUT_MS,
    );

    if (classes) {
      it(
        "G1: every make's clean lap is faster than the stock car's and slower than the open car's",
        () => {
          const stock = predictLap(track, STOCK_CAR).lapTime ?? 0;
          const open = predictLap(track, OPEN_CAR).lapTime ?? Number.POSITIVE_INFINITY;
          for (const [m, t] of Object.entries(lapsOf())) {
            expect(t, m).toBeLessThan(stock);
            expect(t, m).toBeGreaterThan(open);
          }
        },
        TIMEOUT_MS,
      );
    }
  });
}

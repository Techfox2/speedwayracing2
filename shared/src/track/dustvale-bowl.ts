import { ovalTrack } from "./oval.js";
import type { TrackData } from "./types.js";

/**
 * Dustvale Bowl: the SRL Stock short oval, a desert short track (original, fictional layout
 * and name). Half a mile: two tight, almost round turns banked 26° joined by short
 * straights. The turns are mostly spiral (100 m in and out of a 62 m arc), so they tighten
 * into the apex and open out again. At this radius full steering lock, not the grip, limits
 * the speed (`steeringLimitSpeed`): top speed into the turn runs into the wall, and the best
 * lap lifts and brakes to about 60% of top speed at the apex (target T1). Narrow (14 m), so
 * the field races nose to tail.
 */
export const DUSTVALE_BOWL_LAYOUT_SPEC = {
  id: "dustvale-bowl",
  name: "Dustvale Bowl",
  width: 14,
  apronWidth: 4,
  wallHeight: 1.2,
  straightBankingDeg: 4,
  frontStraight: 54,
  turn: { radius: 62, spiral: 100, bankingDeg: 26 },
  /** Behind the back row of a 12-car grid (47 m), so every car starts ahead of it. */
  finalGateBeforeLine: 60,
  /** The turns need a real brake: plan for it, or the AI lifts half a straight early. */
  ai: { planDecel: 12 },
  /**
   * Tyre wear as on the Proving Oval (prompt 13). TODO(open-question #50): no factor gives
   * W3's 1–3% here: full lock, not grip, limits the speed, so wear costs no lap time until
   * the worn rears let go (a 15° slide on the last laps at 1.1×).
   */
  tyreWear: 1,
} as const;

const built = ovalTrack(DUSTVALE_BOWL_LAYOUT_SPEC);
export const DUSTVALE_BOWL = built.def;
/** Where things are on Dustvale Bowl, m along the centreline (tests, benches, tools). */
export const DUSTVALE_BOWL_LAYOUT = built.layout;

export const DUSTVALE_BOWL_DATA: TrackData = {
  def: DUSTVALE_BOWL,
  type: "short-oval",
  series: "stock",
  // About 14.5 s a lap: 6 / 12 / 20 laps ≈ 1.5 / 3 / 5 minutes.
  laps: { choices: [6, 12, 20], default: 6 },
  venue: {
    environment: "desert",
    scenery: { conifer: 0, broadleaf: 0, palm: 0, cactus: 5, rock: 4, bush: 2 },
    // A packed bowl: stands all the way round the outside.
    grandstands: { front: 6, turns: 8, back: 6, tall: false },
    sponsors: ["DUNEHOLT", "RUSTBELL", "ZOOMBERRY", "HAULVANE", "TORQMOSS", "GRITMORE"],
  },
};

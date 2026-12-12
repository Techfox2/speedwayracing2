import type { TrackSpec } from "../spec.js";

/** Spec of Dustvale Bowl (ADR 0011): the oval template's numbers; see ../dustvale-bowl.ts. */
export const DUSTVALE_BOWL_SPEC: TrackSpec = {
  id: "dustvale-bowl",
  name: "Dustvale Bowl",
  type: "short-oval",
  series: "stock",
  width: 14,
  apronWidth: 4,
  wallHeight: 1.2,
  oval: {
    straightBankingDeg: 4,
    frontStraight: 54,
    turn: { radius: 62, spiral: 100, bankingDeg: 26 },
  },
  checkpoints: { auto: { finalGateBeforeLine: 60 } },
  // The pit lane (prompt 15): a short track's pit road wraps round the ends of the infield;
  // in from turn 2's exit spiral, out into turn 1's entry spiral, with a low limit.
  pit: {
    side: "left",
    entry: 150,
    exit: 150,
    speedLimitKmh: 80,
    boxes: 12,
    taper: 50,
    wallGap: 5,
  },
  laps: { choices: [6, 12, 20], default: 6 },
  ai: { planDecel: 12 },
  tyreWear: 1,
  venue: {
    environment: "desert",
    scenery: { conifer: 0, broadleaf: 0, palm: 0, cactus: 5, rock: 4, bush: 2 },
    grandstands: { front: 6, turns: 8, back: 6, tall: false },
    sponsors: ["DUNEHOLT", "RUSTBELL", "ZOOMBERRY", "HAULVANE", "TORQMOSS", "GRITMORE"],
  },
};

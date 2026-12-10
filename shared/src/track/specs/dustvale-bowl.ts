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

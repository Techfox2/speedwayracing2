import type { TrackSpec } from "../spec.js";

/**
 * Spec of Larkmoor Superspeedway (ADR 0011): the oval template's numbers; see
 * ../larkmoor-superspeedway.ts.
 */
export const LARKMOOR_SUPERSPEEDWAY_SPEC: TrackSpec = {
  id: "larkmoor-superspeedway",
  name: "Larkmoor Superspeedway",
  type: "superspeedway",
  series: "stock",
  width: 24,
  apronWidth: 6,
  wallHeight: 1.3,
  oval: {
    straightBankingDeg: 4,
    frontStraight: 137,
    turn: { radius: 290, spiral: 300, bankingDeg: 31 },
    kink: { radius: 1100, spiral: 200, angleDeg: 24, bankingDeg: 9 },
  },
  checkpoints: { auto: { finalGateBeforeLine: 250 } },
  // The pit lane (prompt 15): on the infield along the front stretch, a fast limit for a
  // superspeedway.
  pit: {
    side: "left",
    entry: 350,
    exit: 500,
    speedLimitKmh: 130,
    boxes: 12,
    taper: 80,
    wallGap: 8,
  },
  laps: { choices: [2, 3, 6], default: 2 },
  openLaps: { choices: [2, 4, 6], default: 2 },
  ai: { straightCurvature: 1 / 1000 },
  tyreWear: 1,
  venue: {
    environment: "plains",
    scenery: { conifer: 3, broadleaf: 3, palm: 0, cactus: 0, rock: 0, bush: 2 },
    grandstands: { front: 16, turns: 4, back: 0, tall: true },
    sponsors: ["COBALTINE", "PELLARO", "BRIGHTWICK", "VOLTWREN", "ORBITOAST", "SNAPRIDGE"],
  },
};

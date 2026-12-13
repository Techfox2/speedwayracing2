import type { TrackSpec } from "../spec.js";

/**
 * Spec of Brinecliff Speedway (ADR 0011): the oval template's numbers; see
 * ../brinecliff-speedway.ts.
 */
export const BRINECLIFF_SPEEDWAY_SPEC: TrackSpec = {
  id: "brinecliff-speedway",
  name: "Brinecliff Speedway",
  type: "tri-oval",
  series: "stock",
  width: 20,
  apronWidth: 5,
  wallHeight: 1.2,
  oval: {
    straightBankingDeg: 5,
    frontStraight: 133,
    turn: { radius: 143, spiral: 220, bankingDeg: 22 },
    kink: { radius: 500, spiral: 120, angleDeg: 26, bankingDeg: 8 },
  },
  checkpoints: { auto: { finalGateBeforeLine: 150 } },
  // The pit lane (prompt 15): on the infield inside the tri-oval kink, boxes before the line.
  pit: {
    side: "left",
    entry: 300,
    exit: 420,
    speedLimitKmh: 120,
    boxes: 12,
    taper: 70,
    wallGap: 7,
  },
  laps: { choices: [3, 6, 10], default: 3 },
  openLaps: { choices: [3, 6, 11], default: 3 },
  // SRL GT (prompt 17): about 1.5, 3 and 5 minutes at the GT cars' 29.8–30.0 s laps.
  gtLaps: { choices: [3, 6, 10], default: 3 },
  ai: { straightCurvature: 1 / 450 },
  tyreWear: 1.8,
  // High wear (prompt 16, open question #59): 2.5× here, not 3× (5.4× on this surface left
  // a set dead in about 3 laps, so cars stalled on the banking after one stop); at 4.5× one
  // stop after lap 5 beats none by about 26 s and the new set lasts the race.
  highTyreWear: 2.5,
  venue: {
    environment: "coastal",
    scenery: { conifer: 0, broadleaf: 2, palm: 5, cactus: 0, rock: 1, bush: 3 },
    grandstands: { front: 14, turns: 6, back: 0, tall: false },
    sponsors: ["QUILLFAST", "KESTRAFIN", "MAPLEFLUX", "PLINKWAVE", "TOVELLO", "BUBBLECRATE"],
    shoreDistance: 260,
  },
};

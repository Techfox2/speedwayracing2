import type { TrackSpec } from "../spec.js";

/**
 * Spec of the Proving Oval (ADR 0011; written by hand or by the track editor). Its numbers
 * reproduce the hand-written track of prompts 02–13 exactly: the start sits 150 m plus the
 * spirals' shift below the origin and the five gates are where they were placed by hand.
 */
export const PROVING_OVAL_SPEC: TrackSpec = {
  id: "proving-oval",
  name: "Proving Oval",
  type: "practice-oval",
  series: "practice",
  width: 18,
  apronWidth: 4,
  wallHeight: 1.2,
  bankingTransition: 0,
  start: { x: 0, y: -153.97714285714287, heading: 0 },
  pieces: [
    { kind: "straight", length: 140, bankingDeg: 4 },
    {
      kind: "turn",
      label: "Turn 1",
      direction: "left",
      radius: 150,
      angleDeg: 180,
      bankingDeg: 18,
      spiralIn: 120,
      spiralOut: 120,
    },
    { kind: "straight", length: 280, bankingDeg: 4 },
    {
      kind: "turn",
      label: "Turn 2",
      direction: "left",
      radius: 150,
      angleDeg: 180,
      bankingDeg: 18,
      spiralIn: 120,
      spiralOut: 120,
    },
    { kind: "straight", length: 140, bankingDeg: 4 },
  ],
  checkpoints: {
    at: [0, 435.6194490192345, 871.238898038469, 1306.8583470577034, 1642.477796076938],
  },
  // The pit lane (prompt 15): on the infield along the front straight, 2 m beyond the apron;
  // in from turn 2's exit spiral, out into turn 1's entry spiral.
  pit: { side: "left", entry: 230, exit: 210, speedLimitKmh: 120, boxes: 12, wallGap: 6 },
  laps: { choices: [3, 5, 10], default: 3 },
  openLaps: { choices: [4, 9, 15], default: 4 },
  // SRL GT (prompt 17): about 1.5, 3 and 5 minutes at the GT cars' 21.8–21.9 s laps.
  gtLaps: { choices: [4, 8, 14], default: 4 },
  tyreWear: 1,
  venue: {
    environment: "parkland",
    scenery: { conifer: 5, broadleaf: 4, palm: 0, cactus: 0, rock: 0, bush: 3 },
    grandstands: { front: 11, turns: 9, back: 0, tall: false },
    sponsors: ["ZOOMBERRY", "MAPLEFLUX", "HALVIK", "KESTRAFIN", "TOVELLO", "COBALTINE"],
  },
};

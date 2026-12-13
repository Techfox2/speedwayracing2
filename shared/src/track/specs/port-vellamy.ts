import type { PieceSpec, TrackSpec } from "../spec.js";

/** A square city corner: a 90° turn with short spirals, flat. */
const corner = (
  direction: "left" | "right",
  radius: number,
  label: string,
  outsideRunoff?: number,
  spiral = 10,
): PieceSpec => ({
  kind: "turn",
  direction,
  radius,
  angleDeg: 90,
  bankingDeg: 0,
  spiralIn: spiral,
  spiralOut: spiral,
  label,
  ...(outsideRunoff === undefined ? {} : { runoff: { outside: { width: outsideRunoff } } }),
});

/**
 * Spec of Port Vellamy (ADR 0011): the SRL Open street circuit through a harbour town's
 * blocks, raced clockwise; see ../port-vellamy.ts.
 */
export const PORT_VELLAMY_SPEC: TrackSpec = {
  id: "port-vellamy",
  name: "Port Vellamy",
  type: "street-circuit",
  series: "open",
  width: 12,
  apronWidth: 4,
  wallHeight: 1.2,
  road: { kerbWidth: 1, runoff: { surface: "paved", width: 3 } },
  pieces: [
    { kind: "straight", length: 600, close: "along" },
    corner("right", 22, "Turn 1", 12),
    { kind: "straight", length: 150 },
    corner("left", 24, "Turn 2"),
    { kind: "straight", length: 120 },
    corner("right", 24, "Turn 3"),
    { kind: "straight", length: 200 },
    corner("right", 26, "Turn 4", 10, 12),
    { kind: "straight", length: 900, label: "Boulevard" },
    corner("right", 22, "Turn 5", 12),
    { kind: "straight", length: 120 },
    corner("right", 22, "Turn 6"),
    { kind: "straight", length: 200 },
    {
      kind: "turn",
      direction: "left",
      radius: 13,
      angleDeg: 180,
      bankingDeg: 0,
      spiralIn: 12,
      spiralOut: 12,
      label: "Hairpin",
      runoff: { outside: { width: 10 } },
    },
    { kind: "straight", length: 140 },
    corner("right", 22, "Turn 8"),
    { kind: "straight", length: 200, close: "across" },
    {
      kind: "turn",
      direction: "right",
      radius: 25,
      closesHeading: true,
      bankingDeg: 0,
      spiralIn: 10,
      spiralOut: 10,
      label: "Turn 9",
      runoff: { outside: { width: 8 } },
    },
    { kind: "straight", length: 120 },
  ],
  checkpoints: { auto: { finalGateBeforeLine: 80 } },
  // The pit lane (prompt 15): a tight street pit lane behind the right-hand barrier of the
  // start straight, in just after Turn 9, narrow, with a short taper and a low limit.
  pit: {
    side: "right",
    entry: 110,
    exit: 380,
    speedLimitKmh: 60,
    boxes: 12,
    taper: 40,
    wallGap: 1,
    laneWidth: 10,
  },
  openLaps: { choices: [1, 3, 5], default: 1 },
  // SRL GT (prompt 17): 67 s laps; four laps is about 4.5 minutes.
  gtLaps: { choices: [1, 3, 4], default: 1 },
  tyreWear: 0.7,
  venue: {
    environment: "city",
    scenery: { conifer: 0, broadleaf: 3, palm: 2, cactus: 0, rock: 0, bush: 2 },
    grandstands: { front: 6, turns: 3, back: 0, tall: false },
    sponsors: ["PLINKWAVE", "SNAPRIDGE", "BRIGHTWICK", "ORBITOAST", "VOLTWREN", "QUILLFAST"],
  },
};

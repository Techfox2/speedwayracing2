import type { PieceSpec, RoadPieceFields, TrackSpec } from "../spec.js";

type PieceRunoff = NonNullable<RoadPieceFields["runoff"]>;

/** Gravel on the outside of a turn, `width` m to the barrier. */
const gravelOutside = (width: number): PieceRunoff => ({
  outside: { surface: "gravel", width },
});
/** Gravel on both sides (the chicane), `width` m to the barrier. */
const gravelBoth = (width: number): PieceRunoff => ({
  left: { surface: "gravel", width },
  right: { surface: "gravel", width },
});
const turn = (
  direction: "left" | "right",
  radius: number,
  angleDeg: number,
  bankingDeg: number,
  spiral: number,
  extra: Partial<PieceSpec> = {},
): PieceSpec =>
  ({
    kind: "turn",
    direction,
    radius,
    angleDeg,
    bankingDeg,
    spiralIn: spiral,
    spiralOut: spiral,
    ...extra,
  }) as PieceSpec;

/**
 * Spec of Fernhallow Park (ADR 0011): the permanent road course in open parkland, raced
 * clockwise by both series; see ../fernhallow-park.ts.
 */
export const FERNHALLOW_PARK_SPEC: TrackSpec = {
  id: "fernhallow-park",
  name: "Fernhallow Park",
  type: "road-course",
  series: "stock",
  width: 14,
  apronWidth: 4,
  wallHeight: 1.2,
  road: { kerbWidth: 1.5, runoff: { surface: "grass", width: 22 } },
  pieces: [
    // The pit straight: grandstands outside, the pits inside (part 5).
    {
      kind: "straight",
      length: 650,
      close: "along",
      elevation: 0,
      runoff: { right: { surface: "grass", width: 10 } },
    },
    turn("right", 25, 135, 0, 12, {
      label: "Hairpin",
      runoff: { outside: { surface: "gravel", width: 45 }, inside: { surface: "grass", width: 4 } },
      elevation: 0,
    }),
    { kind: "straight", length: 220, runoff: { left: { surface: "grass", width: 10 } } },
    turn("left", 90, 45, 2, 30, { label: "Turn 2", runoff: gravelOutside(30), elevation: 3 }),
    { kind: "straight", length: 60 },
    turn("right", 170, 50, 3, 60, { label: "Sweepers", runoff: gravelOutside(40) }),
    turn("left", 160, 60, 3, 60, { runoff: gravelOutside(40) }),
    turn("right", 180, 50, 3, 60, { runoff: gravelOutside(40), elevation: 9 }),
    { kind: "straight", length: 80 },
    turn("right", 90, 50, 2, 30, { label: "Turn 6", runoff: gravelOutside(35) }),
    { kind: "straight", length: 450, elevation: 9 },
    turn("left", 32, 50, 0, 10, { label: "Chicane", runoff: gravelBoth(30) }),
    turn("right", 32, 50, 0, 10, { runoff: gravelBoth(30) }),
    { kind: "straight", length: 220, elevation: 6 },
    turn("right", 55, 90, 0, 25, { label: "Turn 9", runoff: gravelOutside(35) }),
    { kind: "straight", length: 250, close: "across", elevation: 3 },
    turn("right", 170, 45, 3, 50, { label: "Fast right", runoff: gravelOutside(40) }),
    { kind: "straight", length: 200 },
    {
      kind: "turn",
      direction: "right",
      radius: 80,
      closesHeading: true,
      bankingDeg: 0,
      spiralIn: 25,
      spiralOut: 25,
      label: "Last turn",
      runoff: gravelOutside(35),
    },
    { kind: "straight", length: 300, elevation: 0 },
  ],
  checkpoints: { auto: { finalGateBeforeLine: 100 } },
  // The pit lane (prompt 15): inside the main straight (the right-hand side), in from the
  // last straight, out well before the braking zone of the hairpin.
  pit: { side: "right", entry: 250, exit: 450, speedLimitKmh: 80, boxes: 12, wallGap: 6 },
  laps: { choices: [1, 3, 4], default: 1 },
  openLaps: { choices: [1, 3, 5], default: 1 },
  // SRL GT (prompt 17): 63–64 s laps; one lap is the nearest to 1.5 minutes.
  gtLaps: { choices: [1, 3, 5], default: 1 },
  tyreWear: 0.6,
  venue: {
    environment: "parkland",
    scenery: { conifer: 5, broadleaf: 4, palm: 0, cactus: 0, rock: 1, bush: 3 },
    grandstands: { front: 8, turns: 4, back: 0, tall: false },
    sponsors: ["GRITMORE", "HALVIK", "PELLARO", "DUNEHOLT", "HAULVANE", "RUSTBELL"],
  },
};

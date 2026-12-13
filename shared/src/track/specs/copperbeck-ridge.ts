import type { PieceSpec, RoadPieceFields, TrackSpec } from "../spec.js";

type PieceRunoff = NonNullable<RoadPieceFields["runoff"]>;

/** Gravel on the outside of a turn, `width` m to the barrier. */
const gravelOutside = (width: number): PieceRunoff => ({
  outside: { surface: "gravel", width },
});
/** Grass on the outside (a fast bend where a car slides wide), `width` m to the barrier. */
const grassOutside = (width: number): PieceRunoff => ({
  outside: { surface: "grass", width },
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
 * Spec of Copperbeck Ridge (prompt 17 part D): a road course through hills and woodland,
 * raced anticlockwise, the SRL GT series' home track; see ../copperbeck-ridge.ts.
 */
export const COPPERBECK_RIDGE_SPEC: TrackSpec = {
  id: "copperbeck-ridge",
  name: "Copperbeck Ridge",
  type: "road-course",
  series: "gt",
  width: 13,
  apronWidth: 4,
  wallHeight: 1.2,
  road: { kerbWidth: 1.5, runoff: { surface: "grass", width: 18 } },
  pieces: [
    // The valley straight: the pits on the inside (left), the paddock and stands outside.
    {
      kind: "straight",
      length: 820,
      close: "along",
      elevation: 0,
      runoff: { left: { surface: "grass", width: 10 } },
    },
    turn("left", 40, 90, 0, 20, {
      label: "Millrace",
      runoff: { outside: { surface: "gravel", width: 40 }, inside: { surface: "grass", width: 6 } },
    }),
    { kind: "straight", length: 170 },
    // The climb into the woods: a rising right and left.
    turn("right", 130, 40, 2, 40, { label: "Beckside", runoff: gravelOutside(30) }),
    turn("left", 120, 60, 2, 40, { runoff: gravelOutside(30) }),
    { kind: "straight", length: 220 },
    // The fast section along the ridge: three long bends taken near flat out.
    turn("left", 170, 45, 3, 60, {
      label: "Ridge Sweepers",
      runoff: grassOutside(35),
    }),
    turn("right", 190, 30, 3, 30, { runoff: grassOutside(35) }),
    // The top of the ridge, 30 m above the valley.
    turn("left", 160, 55, 3, 60, { runoff: grassOutside(35), elevation: 30 }),
    { kind: "straight", length: 400 },
    // The ridge esses: a medium-speed right and left between the trees.
    turn("right", 110, 35, 2, 30, { label: "Ridge Esses", runoff: gravelOutside(30) }),
    turn("left", 110, 35, 2, 30, { runoff: gravelOutside(30), elevation: 30 }),
    { kind: "straight", length: 480 },
    // The slow technical section: a downhill hairpin into the old quarry, then a tight
    // right-left twist out of it.
    turn("left", 22, 120, 0, 12, {
      label: "Quarry Hairpin",
      // A short gravel trap before the quarry wall; a narrow verge on the tight inside.
      runoff: { outside: { surface: "gravel", width: 20 }, inside: { surface: "grass", width: 4 } },
      elevation: 22,
    }),
    { kind: "straight", length: 110 },
    turn("right", 50, 75, 0, 16, { label: "Keeper's Twist", runoff: gravelOutside(25) }),
    { kind: "straight", length: 40 },
    turn("left", 50, 85, 0, 16, { runoff: gravelOutside(25) }),
    // Down the hill to the valley, through the fast double bend over the beck.
    { kind: "straight", length: 300, close: "across" },
    turn("right", 260, 25, 2, 50, { label: "Beck Bends", runoff: grassOutside(30) }),
    turn("left", 260, 25, 2, 50, { runoff: grassOutside(30) }),
    { kind: "straight", length: 150 },
    turn("left", 150, 20, 2, 20, {
      label: "Copper Corner",
      runoff: gravelOutside(35),
      elevation: 0,
    }),
    { kind: "straight", length: 80 },
    {
      kind: "turn",
      direction: "left",
      radius: 95,
      closesHeading: true,
      bankingDeg: 2,
      spiralIn: 30,
      spiralOut: 30,
      label: "Valley Bend",
      runoff: gravelOutside(35),
    },
    { kind: "straight", length: 120 },
  ],
  checkpoints: { auto: { finalGateBeforeLine: 100 } },
  // The pit lane: inside the valley straight (the left), in after Valley Bend (an entry
  // 230 m before the line branched off at the bend's apex, where the racing line runs), out
  // well before the braking zone for Millrace.
  pit: { side: "left", entry: 110, exit: 470, speedLimitKmh: 80, boxes: 12, wallGap: 6 },
  // About 1.1, 3.4 and 5.6 minutes at the open car's best lap (66.1 s) and the GT makes'
  // (67.05–67.55 s).
  openLaps: { choices: [1, 3, 5], default: 1 },
  gtLaps: { choices: [1, 3, 5], default: 1 },
  tyreWear: 0.8,
  venue: {
    environment: "woodland",
    scenery: { conifer: 6, broadleaf: 5, palm: 0, cactus: 0, rock: 2, bush: 2 },
    grandstands: { front: 6, turns: 3, back: 0, tall: false },
    sponsors: ["TORQMOSS", "MAPLEFLUX", "KESTRAFIN", "GLIMMERJAR", "HALVIK", "COBALTINE"],
  },
};

/**
 * Starting points for new tracks (ADR 0011, docs/game-design/tracks.md "How to add a track"):
 * one spec per track type in the SRL roster, with sensible numbers, so a new track starts from
 * something that closes and drives. Copy one, give it an id, name and venue, then adjust it
 * with `pnpm track check` or the track editor. The layouts are generic shapes, not any real
 * circuit.
 */
import type { PieceSpec, TrackSpec } from "./spec.js";
import type { TrackType, VenueTheme } from "./types.js";

export type TemplateKind = Exclude<TrackType, "practice-oval">;

const VENUE: VenueTheme = {
  environment: "parkland",
  scenery: { conifer: 4, broadleaf: 4, palm: 0, cactus: 0, rock: 1, bush: 3 },
  grandstands: { front: 8, turns: 4, back: 0, tall: false },
  sponsors: ["ZOOMBERRY", "MAPLEFLUX", "HALVIK", "KESTRAFIN", "TOVELLO", "COBALTINE"],
};

function base(
  type: TemplateKind,
  name: string,
): Omit<TrackSpec, "pieces" | "oval" | "checkpoints"> {
  return {
    id: `new-${type}`,
    name,
    type,
    series: "stock",
    width: 18,
    apronWidth: 4,
    wallHeight: 1.2,
    laps: { choices: [3, 6, 10], default: 3 },
    tyreWear: 1,
    venue: VENUE,
  };
}

const left = (
  radius: number,
  angleDeg: number,
  bankingDeg: number,
  spiral: number,
  label?: string,
) =>
  ({
    kind: "turn",
    direction: "left",
    radius,
    angleDeg,
    bankingDeg,
    spiralIn: spiral,
    spiralOut: spiral,
    ...(label ? { label } : {}),
  }) as const satisfies PieceSpec;
const right = (
  radius: number,
  angleDeg: number,
  bankingDeg: number,
  spiral: number,
  label?: string,
) => ({ ...left(radius, angleDeg, bankingDeg, spiral, label), direction: "right" }) as const;

/** A left turn whose angle the builder sets so the loop's heading closes. */
const closingLeft = (radius: number, bankingDeg: number, spiral: number, label: string) =>
  ({
    kind: "turn",
    direction: "left",
    radius,
    closesHeading: true,
    bankingDeg,
    spiralIn: spiral,
    spiralOut: spiral,
    label,
  }) as const satisfies PieceSpec;

/** Every template, by track type. Each call returns a fresh spec. */
export const TRACK_TEMPLATES: Readonly<Record<TemplateKind, () => TrackSpec>> = {
  /** A half-mile bowl: tight, steeply banked turns that need a brake. */
  "short-oval": () => ({
    ...base("short-oval", "New Short Oval"),
    width: 14,
    oval: {
      straightBankingDeg: 4,
      frontStraight: 60,
      turn: { radius: 62, spiral: 100, bankingDeg: 24 },
    },
    checkpoints: { auto: { finalGateBeforeLine: 60 } },
    laps: { choices: [6, 12, 20], default: 6 },
    ai: { planDecel: 12 },
  }),
  /** A mile-and-a-half tri-oval with a flat-out kink on the front stretch. */
  "tri-oval": () => ({
    ...base("tri-oval", "New Tri-Oval"),
    width: 20,
    apronWidth: 5,
    oval: {
      straightBankingDeg: 5,
      frontStraight: 130,
      turn: { radius: 145, spiral: 220, bankingDeg: 22 },
      kink: { radius: 500, spiral: 120, angleDeg: 26, bankingDeg: 8 },
    },
    checkpoints: { auto: { finalGateBeforeLine: 150 } },
    ai: { straightCurvature: 1 / 450 },
  }),
  /** Two and a half miles of flat-out, steeply banked pack racing. */
  superspeedway: () => ({
    ...base("superspeedway", "New Superspeedway"),
    width: 24,
    apronWidth: 6,
    wallHeight: 1.3,
    oval: {
      straightBankingDeg: 4,
      frontStraight: 140,
      turn: { radius: 290, spiral: 300, bankingDeg: 31 },
      kink: { radius: 1100, spiral: 200, angleDeg: 24, bankingDeg: 9 },
    },
    checkpoints: { auto: { finalGateBeforeLine: 250 } },
    laps: { choices: [2, 3, 6], default: 2 },
    ai: { straightCurvature: 1 / 1000 },
  }),
  /** A flat mile: long straights into lightly banked turns that need a lift and a brake. */
  "flat-oval": () => ({
    ...base("flat-oval", "New Flat Oval"),
    oval: {
      straightBankingDeg: 1,
      frontStraight: 200,
      turn: { radius: 130, spiral: 120, bankingDeg: 6 },
    },
    checkpoints: { auto: { finalGateBeforeLine: 100 } },
    ai: { planDecel: 10 },
  }),
  /** An egg: one wide, fast turn and one tight one, joined by straights that are not parallel. */
  "egg-oval": () => ({
    ...base("egg-oval", "New Egg-Shaped Oval"),
    pieces: [
      { kind: "straight", length: 300, bankingDeg: 4, close: "along" },
      left(220, 200, 20, 160, "Turn 1"),
      { kind: "straight", length: 250, bankingDeg: 4, close: "across" },
      closingLeft(110, 24, 120, "Turn 2"),
    ],
    checkpoints: { auto: { finalGateBeforeLine: 100 } },
  }),
  /** An oval with a flat infield section: two banked turns and a loop off the back straight. */
  roval: () => ({
    ...base("roval", "New Roval"),
    // The banked oval keeps its wall close; the infield has kerbs and grass run-off.
    road: { kerbWidth: 1.2, runoff: { surface: "grass", width: 2 } },
    pieces: [
      { kind: "straight", length: 220, bankingDeg: 4, close: "along" },
      left(150, 180, 18, 120, "Turn 1"),
      { kind: "straight", length: 100, bankingDeg: 4 },
      {
        ...left(40, 90, 0, 20, "Infield 1"),
        runoff: { left: { width: 12 }, right: { width: 12 } },
      },
      { kind: "straight", length: 80 },
      {
        ...right(40, 90, 0, 20, "Infield 2"),
        runoff: { left: { width: 12 }, right: { width: 12 } },
      },
      { kind: "straight", length: 120 },
      {
        ...right(40, 90, 0, 20, "Infield 3"),
        runoff: { left: { width: 12 }, right: { width: 12 } },
      },
      { kind: "straight", length: 80, close: "across" },
      {
        ...left(40, 90, 0, 20, "Infield 4"),
        runoff: { left: { width: 12 }, right: { width: 12 } },
      },
      { kind: "straight", length: 100, bankingDeg: 4 },
      closingLeft(150, 18, 120, "Turn 2"),
      { kind: "straight", length: 220, bankingDeg: 4 },
    ],
    checkpoints: { auto: { finalGateBeforeLine: 100 } },
  }),
  /** A permanent road course: long main straight, esses, a tight corner, a chicane, a sweeper. */
  "road-course": () => ({
    ...base("road-course", "New Road Course"),
    width: 14,
    road: { kerbWidth: 1.5, runoff: { surface: "grass", width: 20 } },
    pieces: [
      { kind: "straight", length: 700, close: "along", elevation: 0 },
      {
        ...left(80, 90, 0, 30, "Turn 1"),
        runoff: { outside: { surface: "gravel", width: 35 } },
        elevation: 2,
      },
      { kind: "straight", length: 150, width: 12 },
      { ...right(100, 40, 3, 30, "Esses"), width: 12 },
      { ...left(100, 40, 3, 30), width: 12, elevation: 8 },
      { kind: "straight", length: 150, close: "across" },
      {
        ...left(30, 90, 0, 15, "Tight left"),
        runoff: { outside: { surface: "gravel", width: 30 } },
        elevation: 8,
      },
      { kind: "straight", length: 300, elevation: 4 },
      { ...right(40, 40, 0, 10, "Chicane"), runoff: { left: { surface: "gravel" } } },
      { ...left(40, 40, 0, 10), runoff: { right: { surface: "gravel" } } },
      { kind: "straight", length: 250 },
      { ...left(150, 90, 4, 60, "Sweeper"), elevation: 2 },
      { kind: "straight", length: 400 },
      {
        ...closingLeft(70, 0, 30, "Last turn"),
        runoff: { outside: { surface: "gravel", width: 30 } },
      },
      { kind: "straight", length: 150 },
    ],
    checkpoints: { auto: { finalGateBeforeLine: 100 } },
    laps: { choices: [2, 4, 6], default: 2 },
  }),
  /** A street circuit: square corners round city blocks, a hairpin and a long boulevard. */
  "street-circuit": () => ({
    ...base("street-circuit", "New Street Circuit"),
    width: 12,
    road: { kerbWidth: 1, runoff: { surface: "paved", width: 3 } },
    pieces: [
      { kind: "straight", length: 600, close: "along" },
      left(22, 90, 0, 10, "Turn 1"),
      { kind: "straight", length: 200, close: "across" },
      left(22, 90, 0, 10, "Turn 2"),
      { kind: "straight", length: 150 },
      right(22, 90, 0, 10, "Turn 3"),
      { kind: "straight", length: 120 },
      { ...left(18, 180, 0, 8, "Hairpin"), runoff: { outside: { width: 10 } } },
      { kind: "straight", length: 120 },
      right(22, 90, 0, 10, "Turn 5"),
      { kind: "straight", length: 250 },
      left(22, 90, 0, 10, "Turn 6"),
      { kind: "straight", length: 220 },
      closingLeft(22, 0, 10, "Turn 7"),
      { kind: "straight", length: 100 },
    ],
    checkpoints: { auto: { finalGateBeforeLine: 80 } },
    laps: { choices: [3, 6, 10], default: 3 },
  }),
};

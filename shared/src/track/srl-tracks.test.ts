/**
 * The SRL Stock tracks (prompt 08) and the oval layout helper that builds them: geometry,
 * banking, checkpoints (an infield cut misses a gate), smooth ground, and the per-track
 * data (docs/game-design/tracks.md).
 */
import { describe, expect, it } from "vitest";
import { createLapProgress, type TrackPoint, updateLapProgress } from "../race/laps.js";
import { BRINECLIFF_SPEEDWAY_DATA, BRINECLIFF_SPEEDWAY_LAYOUT } from "./brinecliff-speedway.js";
import { DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT } from "./dustvale-bowl.js";
import {
  LARKMOOR_SUPERSPEEDWAY_DATA,
  LARKMOOR_SUPERSPEEDWAY_LAYOUT,
} from "./larkmoor-superspeedway.js";
import { bendsOf, MAJOR_TURN_ANGLE, type OvalLayout, ovalTrack } from "./oval.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "./proving-oval.js";
import { bankingAt, buildTrack, curvatureAt, poseAt, surfacePose } from "./track.js";
import type { Track, TrackData } from "./types.js";

const DEG = Math.PI / 180;
const MILE = 1609.344;

interface Case {
  readonly data: TrackData;
  readonly layout: OvalLayout;
  readonly miles: number;
  /** Turn banking range and kink banking range (degrees) from the prompt. */
  readonly turnBanking: readonly [number, number];
  readonly kinkBanking?: readonly [number, number];
}

const CASES: readonly Case[] = [
  {
    data: DUSTVALE_BOWL_DATA,
    layout: DUSTVALE_BOWL_LAYOUT,
    miles: 0.5,
    turnBanking: [24, 28],
  },
  {
    data: BRINECLIFF_SPEEDWAY_DATA,
    layout: BRINECLIFF_SPEEDWAY_LAYOUT,
    miles: 1.5,
    turnBanking: [20, 24],
    kinkBanking: [6, 10],
  },
  {
    data: LARKMOOR_SUPERSPEEDWAY_DATA,
    layout: LARKMOOR_SUPERSPEEDWAY_LAYOUT,
    miles: 2.5,
    turnBanking: [28, 32],
    kinkBanking: [6, 10],
  },
];

/** Feeds a path of points (one per step) through the lap rules. */
function drive(track: Track, points: readonly TrackPoint[]) {
  let progress = createLapProgress(0);
  for (let i = 1; i < points.length; i++) {
    progress = updateLapProgress(
      progress,
      track,
      points[i - 1] as TrackPoint,
      points[i] as TrackPoint,
      i,
    );
  }
  return progress;
}

function along(track: Track, s0: number, s1: number, lateral = 0): TrackPoint[] {
  const L = track.length;
  const pts: TrackPoint[] = [];
  for (let s = s0; s <= s1; s += 1) pts.push({ s: ((s % L) + L) % L, lateral });
  return pts;
}

describe("oval layout helper", () => {
  it("rebuilds the Proving Oval's shape from its numbers (closing length 280 m)", () => {
    const { def, layout } = ovalTrack({
      id: "copy",
      name: "Copy",
      width: 18,
      apronWidth: 4,
      wallHeight: 1.2,
      straightBankingDeg: 4,
      frontStraight: 140,
      turn: { radius: 150, spiral: 120, bankingDeg: 18 },
      finalGateBeforeLine: 100,
    });
    const copy = buildTrack(def);
    const original = buildTrack(PROVING_OVAL);
    expect(copy.length).toBeCloseTo(original.length, 6);
    expect(layout.backStraight).toBeCloseTo(280, 6);
    expect(layout.turn1Apex).toBeCloseTo(PROVING_OVAL_LAYOUT.turn1Apex, 6);
    expect(layout.turn2Apex).toBeCloseTo(PROVING_OVAL_LAYOUT.turn2Apex, 6);
    // Generated gates match the Proving Oval's hand-placed ones.
    copy.checkpoints.forEach((cp, i) => {
      expect(cp).toBeCloseTo(original.checkpoints[i] ?? Number.NaN, 6);
    });
  });

  it("finds the Proving Oval's two 180° turns", () => {
    const bends = bendsOf(PROVING_OVAL.segments);
    expect(bends).toHaveLength(2);
    for (const b of bends) expect(b.angle).toBeCloseTo(Math.PI, 9);
  });

  it("rejects spirals too long for their turn", () => {
    const base = {
      id: "bad",
      name: "Bad",
      width: 18,
      apronWidth: 4,
      wallHeight: 1.2,
      straightBankingDeg: 4,
      frontStraight: 100,
      finalGateBeforeLine: 50,
    };
    expect(() => ovalTrack({ ...base, turn: { radius: 50, spiral: 200, bankingDeg: 20 } })).toThrow(
      /too long/,
    );
  });
});

describe.each(CASES)("$data.def.name", ({ data, layout, miles, turnBanking, kinkBanking }) => {
  const track = buildTrack(data.def);
  const hw = track.halfWidth;

  it(`is about ${miles} mi long and closes`, () => {
    expect(track.length / MILE).toBeGreaterThan(miles * 0.95);
    expect(track.length / MILE).toBeLessThan(miles * 1.05);
    const end = poseAt(track, track.length);
    expect(Math.hypot(end.x - data.def.start.x, end.y - data.def.start.y)).toBeLessThan(0.01);
  });

  it("starts on the line heading east, centred on the origin", () => {
    expect(data.def.start.heading).toBe(0);
    expect(data.def.start.x).toBe(0);
    const back = poseAt(track, track.length / 2);
    expect(back.x).toBeCloseTo(0, 6);
    expect(back.y + data.def.start.y).toBeCloseTo(0, 6);
  });

  it("banks the turns and the kink within the prompt's ranges", () => {
    const apex1 = bankingAt(track, layout.turn1Apex) / DEG;
    const apex2 = bankingAt(track, layout.turn2Apex) / DEG;
    for (const b of [apex1, apex2]) {
      expect(b).toBeGreaterThanOrEqual(turnBanking[0]);
      expect(b).toBeLessThanOrEqual(turnBanking[1]);
    }
    if (kinkBanking) {
      const kink = bankingAt(track, 0) / DEG;
      expect(kink).toBeGreaterThanOrEqual(kinkBanking[0]);
      expect(kink).toBeLessThanOrEqual(kinkBanking[1]);
      expect(curvatureAt(track, 0)).toBeGreaterThan(0);
    } else expect(curvatureAt(track, 0)).toBe(0);
  });

  it("has two major turns (and a gentle kink on a tri-oval), all to the left", () => {
    const bends = bendsOf(data.def.segments);
    const turns = bends.filter((b) => b.angle >= MAJOR_TURN_ANGLE);
    expect(turns).toHaveLength(2);
    const kinks = bends.filter((b) => b.angle < MAJOR_TURN_ANGLE);
    expect(kinks).toHaveLength(kinkBanking ? 1 : 0);
    for (const k of kinks) {
      expect(k.angle).toBeGreaterThan(15 * DEG);
      expect(k.angle).toBeLessThan(35 * DEG);
    }
    const total = bends.reduce((sum, b) => sum + b.angle, 0);
    expect(total).toBeCloseTo(2 * Math.PI, 9);
  });

  it("generates checkpoints: the line, both apexes, the back straight and a late gate", () => {
    const cps = track.checkpoints;
    expect(cps).toHaveLength(5);
    expect(cps[0]).toBe(0);
    expect(cps[1]).toBeCloseTo(layout.turn1Apex, 6);
    expect(cps[2]).toBeCloseTo((layout.backStraightStart + layout.backStraightEnd) / 2, 6);
    expect(cps[3]).toBeCloseTo(layout.turn2Apex, 6);
    expect(cps[4]).toBeGreaterThan(layout.turn2Apex);
  });

  it("counts a clean lap and refuses one that cuts the infield", () => {
    expect(drive(track, along(track, 3, track.length + 3)).lapsCompleted).toBe(1);
    // Off into the infield before turn 1, back on the back straight: misses the turn gate.
    const cut = [
      ...along(track, 3, layout.turn1Start),
      ...along(track, layout.turn1Start, layout.backStraightStart + 20, -(hw + 30)),
      ...along(track, layout.backStraightStart + 20, track.length + 3),
    ];
    const progress = drive(track, cut);
    expect(progress.lapsCompleted).toBe(0);
    expect(progress.laps[0]?.valid).toBe(false);
  });

  it("gives the ground no jump in roll or pitch along any lane", () => {
    for (const lateral of [-hw * (2 / 3), 0, hw * (2 / 3)]) {
      let prev: ReturnType<typeof surfacePose> | undefined;
      for (let s = 0; s < track.length; s += 1) {
        const p = poseAt(track, s);
        const x = p.x + Math.sin(p.heading) * lateral;
        const y = p.y - Math.cos(p.heading) * lateral;
        const pose = surfacePose(track, x, y, p.heading, 0.8, 1.36);
        if (prev) {
          expect(Math.abs(pose.roll - prev.roll), `s ${s}`).toBeLessThan(0.5 * DEG);
          expect(Math.abs(pose.pitch - prev.pitch), `s ${s}`).toBeLessThan(0.5 * DEG);
        }
        prev = pose;
      }
    }
  });

  it("keeps per-track data sensible: SRL Stock, three lap choices, up to six sponsors", () => {
    expect(data.series).toBe("stock");
    expect(data.laps?.choices).toContain(data.laps?.default);
    expect(data.venue.sponsors.length).toBeGreaterThan(0);
    expect(data.venue.sponsors.length).toBeLessThanOrEqual(6);
    expect(Object.values(data.venue.scenery).some((w) => w > 0)).toBe(true);
  });
});

describe("widths", () => {
  it("the short oval is the narrowest and the superspeedway the widest", () => {
    expect(DUSTVALE_BOWL_DATA.def.width).toBeLessThan(PROVING_OVAL.width);
    expect(LARKMOOR_SUPERSPEEDWAY_DATA.def.width).toBeGreaterThan(
      BRINECLIFF_SPEEDWAY_DATA.def.width,
    );
  });
});

/**
 * Track specs and the builder (ADR 0011): the converted ovals must give exactly the data the
 * hand-written tracks and the prompt-08 oval helper gave (frozen copies in ./fixtures/), so
 * every golden hash stays the same; and automatic closing must close a loop. Since prompt 15
 * each track also has a pit lane (`TrackDef.pit`), which the old data did not: everything
 * else must still match exactly.
 */
import { describe, expect, it } from "vitest";
import { BRINECLIFF_SPEEDWAY, BRINECLIFF_SPEEDWAY_LAYOUT } from "./brinecliff-speedway.js";
import { buildTrackDef, buildTrackSpec, CLOSE_TOLERANCE, TrackSpecError } from "./builder.js";
import { DUSTVALE_BOWL, DUSTVALE_BOWL_LAYOUT } from "./dustvale-bowl.js";
import { ovalTrack as legacyOvalTrack } from "./fixtures/legacy-oval.js";
import { PROVING_OVAL_DATA as LEGACY_PROVING } from "./fixtures/legacy-proving-oval.js";
import { LARKMOOR_SUPERSPEEDWAY, LARKMOOR_SUPERSPEEDWAY_LAYOUT } from "./larkmoor-superspeedway.js";
import { PROVING_OVAL_DATA } from "./proving-oval.js";
import type { TrackSpec } from "./spec.js";
import { BRINECLIFF_SPEEDWAY_SPEC } from "./specs/brinecliff-speedway.js";
import { DUSTVALE_BOWL_SPEC } from "./specs/dustvale-bowl.js";
import { LARKMOOR_SUPERSPEEDWAY_SPEC } from "./specs/larkmoor-superspeedway.js";
import { TRACK_TEMPLATES } from "./templates.js";
import { buildTrack } from "./track.js";

function legacy(spec: TrackSpec) {
  if (!spec.oval || !("auto" in spec.checkpoints)) throw new Error("not an oval spec");
  return legacyOvalTrack({
    id: spec.id,
    name: spec.name,
    width: spec.width,
    apronWidth: spec.apronWidth,
    wallHeight: spec.wallHeight,
    ...spec.oval,
    finalGateBeforeLine: spec.checkpoints.auto.finalGateBeforeLine,
    ...(spec.ai ? { ai: spec.ai } : {}),
    ...(spec.tyreWear !== undefined ? { tyreWear: spec.tyreWear } : {}),
  });
}

describe("the converted ovals build exactly the old track data", () => {
  it.each([
    [DUSTVALE_BOWL_SPEC, DUSTVALE_BOWL, DUSTVALE_BOWL_LAYOUT],
    [BRINECLIFF_SPEEDWAY_SPEC, BRINECLIFF_SPEEDWAY, BRINECLIFF_SPEEDWAY_LAYOUT],
    [LARKMOOR_SUPERSPEEDWAY_SPEC, LARKMOOR_SUPERSPEEDWAY, LARKMOOR_SUPERSPEEDWAY_LAYOUT],
  ] as const)("%s", (spec, def, layout) => {
    const old = legacy(spec);
    const { pit, ...rest } = def;
    expect(pit).toBeDefined();
    expect(rest).toEqual(old.def);
    expect(layout).toEqual(old.layout);
  });

  it("proving-oval (hand-written pieces, start and gates)", () => {
    const { pit, ...def } = PROVING_OVAL_DATA.def;
    expect(pit).toBeDefined();
    // SRL GT lap choices came later (prompt 17).
    const { gtLaps, ...data } = PROVING_OVAL_DATA;
    expect(gtLaps).toBeDefined();
    expect({ ...data, def }).toEqual(LEGACY_PROVING);
  });
});

describe("automatic closing", () => {
  const { oval: _oval, ...dustvale } = DUSTVALE_BOWL_SPEC;
  const base: TrackSpec = {
    ...dustvale,
    id: "closing-test",
    pieces: [
      { kind: "straight", length: 120, close: "along" },
      {
        kind: "turn",
        direction: "left",
        radius: 80,
        angleDeg: 180,
        bankingDeg: 10,
        spiralIn: 40,
        spiralOut: 40,
      },
      { kind: "straight", length: 130 },
      {
        kind: "turn",
        direction: "left",
        radius: 80,
        closesHeading: true,
        bankingDeg: 10,
        spiralIn: 40,
        spiralOut: 40,
      },
    ],
    checkpoints: { auto: { finalGateBeforeLine: 30 } },
  };

  it("adjusts the closing straight and reports how far off the loop was", () => {
    const built = buildTrackDef(base);
    expect(built.closing.gapBefore).toBeCloseTo(10, 6);
    expect(built.closing.gapAfter).toBeLessThan(1e-9);
    expect(built.closing.adjusted).toEqual([{ piece: 0, from: 120, to: expect.any(Number) }]);
    expect(built.closing.adjusted[0]?.to).toBeCloseTo(130, 6);
    expect(() => buildTrack(built.def)).not.toThrow();
  });

  it("closes in two directions with an across straight", () => {
    const spec: TrackSpec = {
      ...base,
      pieces: [
        { kind: "straight", length: 100, close: "along" },
        {
          kind: "turn",
          direction: "left",
          radius: 90,
          angleDeg: 120,
          bankingDeg: 0,
          spiralIn: 30,
          spiralOut: 30,
        },
        { kind: "straight", length: 100, close: "across" },
        {
          kind: "turn",
          direction: "left",
          radius: 90,
          angleDeg: 120,
          bankingDeg: 0,
          spiralIn: 30,
          spiralOut: 30,
        },
        { kind: "straight", length: 140 },
        {
          kind: "turn",
          direction: "left",
          radius: 90,
          closesHeading: true,
          bankingDeg: 0,
          spiralIn: 30,
          spiralOut: 30,
        },
      ],
    };
    const built = buildTrackDef(spec);
    expect(built.closing.gapBefore).toBeGreaterThan(1);
    expect(built.closing.gapAfter).toBeLessThan(1e-6);
    expect(built.closing.headingError).toBeCloseTo(0, 9);
  });

  it("turns that close the heading make the loop turn exactly 360°", () => {
    const built = buildTrackDef(base);
    const turning = built.layout.reduce((sum, p) => sum + p.angle, 0);
    expect(turning).toBeCloseTo(2 * Math.PI, 12);
  });

  it("reports what stops a spec from making a track", () => {
    const bad: TrackSpec = {
      ...base,
      pieces: [
        { kind: "straight", length: 100, close: "along" },
        {
          kind: "turn",
          direction: "left",
          radius: 20,
          angleDeg: 30,
          bankingDeg: 0,
          spiralIn: 80,
          spiralOut: 80,
        },
      ],
    };
    expect(() => buildTrackDef(bad)).toThrow(TrackSpecError);
    expect(() => buildTrackDef(bad)).toThrow(/too long/);
  });

  it("lays out the pieces end to end round the lap", () => {
    const built = buildTrackDef(base);
    const track = buildTrack(built.def);
    built.layout.forEach((p, i) => {
      const next = built.layout[i + 1];
      if (next) expect(next.s0).toBeCloseTo(p.s1, 9);
    });
    expect(built.layout[built.layout.length - 1]?.s1).toBeCloseTo(track.length, 6);
  });
});

describe("templates", () => {
  it.each(Object.entries(TRACK_TEMPLATES))("%s builds a closed track", (_, make) => {
    const built = buildTrackSpec(make());
    expect(built.closing.gapAfter).toBeLessThan(CLOSE_TOLERANCE);
    expect(built.track.length).toBeGreaterThan(500);
  });
});

import { describe, expect, it } from "vitest";
import { STOCK_CAR } from "../car/stock.js";
import { mixedField, runRace } from "../testing/ai-bench.js";
import { buildTrackSpec } from "../track/builder.js";
import { halfWidthAt } from "../track/road.js";
import { TRACK_TEMPLATES } from "../track/templates.js";
import { LINE_EDGE_MARGIN, lineCornerSpeed, lineOffsetAt, racingLine } from "./racing-line.js";

const course = buildTrackSpec(TRACK_TEMPLATES["road-course"]());
const track = course.track;

describe("racing line (prompt 14)", () => {
  it("is worked out from the track alone, once, and kept within the edges", () => {
    expect(racingLine(track)).toBe(racingLine(track));
    for (let s = 0; s < track.length; s += 3) {
      expect(Math.abs(lineOffsetAt(track, s))).toBeLessThanOrEqual(
        halfWidthAt(track, s) - LINE_EDGE_MARGIN + 0.05,
      );
    }
  });

  it("clips the inside at every apex and uses the width of the road", () => {
    for (const piece of course.layout) {
      if (piece.apex === undefined || piece.piece.kind === "straight") continue;
      // Left turns (angle > 0) have their inside on the left (negative lateral).
      const inside = piece.angle > 0 ? -1 : 1;
      expect(inside * lineOffsetAt(track, piece.apex), `apex at ${piece.apex}`).toBeGreaterThan(1);
    }
    let left = 0;
    let right = 0;
    for (let s = 0; s < track.length; s += 2) {
      left = Math.min(left, lineOffsetAt(track, s));
      right = Math.max(right, lineOffsetAt(track, s));
    }
    expect(left).toBeLessThan(-4);
    expect(right).toBeGreaterThan(4);
  });

  it("corner speed comes from class grip: the open car corners faster", async () => {
    const { OPEN_CAR } = await import("../car/open.js");
    const t1 = course.layout[1];
    const s = t1?.apex ?? 0;
    const stock = lineCornerSpeed(track, STOCK_CAR, s, 0, 1, 1);
    const open = lineCornerSpeed(track, OPEN_CAR, s, 0, 1, 1);
    expect(open).toBeGreaterThan(stock);
  });

  it("a mixed AI field races a road course cleanly", () => {
    const stats = runRace({
      seed: 1,
      laps: 1,
      trackId: track.def.id,
      carClass: "stock",
      drivers: mixedField(6, 1),
      track,
    });
    expect(stats.results.filter((r) => r.finished).length).toBe(6);
    expect(stats.spins.reduce((a, b) => a + b, 0)).toBe(0);
    expect(stats.wallLaps).toBe(0);
  }, 120_000);
});

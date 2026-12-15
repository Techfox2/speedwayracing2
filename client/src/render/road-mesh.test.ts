import { buildTrack, TRACK_LIST } from "@game/shared";
import { describe, expect, it } from "vitest";
import { ROADSIDE, roadStations } from "./road-mesh.js";
import { range, stations } from "./track-geometry.js";

// Prompt 19: the ground is watertight only if neighbouring surfaces share their edge vertices
// exactly. These check the station and profile rules that make that so.

describe("shared stations and exact edges (prompt 19)", () => {
  it("ends a range exactly on its last value", () => {
    for (const [a, b, step] of [
      [0.1, 0.7, 0.2],
      [-13.37, -6.2, 0.5],
      [2.3, 41.9, 4],
    ] as const) {
      expect(range(a, b, step).at(-1)).toBe(b);
      expect(range(a, b, step)[0]).toBe(a);
    }
  });

  it("closes a full-lap station list on an exact copy of its first position", () => {
    for (const data of TRACK_LIST) {
      const track = buildTrack(data.def);
      const list = stations(track, 4);
      const first = list[0];
      const last = list.at(-1);
      expect(last?.s).toBe(track.length);
      expect([last?.x, last?.y, last?.rx, last?.ry]).toEqual([
        first?.x,
        first?.y,
        first?.rx,
        first?.ry,
      ]);
    }
  });

  for (const data of TRACK_LIST.filter((d) => d.def.road)) {
    it(`${data.def.id}: one station list with a pair at every kerb and run-off change`, () => {
      const track = buildTrack(data.def);
      const list = roadStations(track).map((st) => st.s);
      expect(list[0]).toBe(0);
      expect(list.at(-1)).toBe(track.length);
      for (let i = 1; i < list.length; i++) {
        const step = (list[i] ?? 0) - (list[i - 1] ?? 0);
        expect(step).toBeGreaterThan(0);
        // At most the spacing, plus the slack where a mark near a change or the line is dropped.
        expect(step).toBeLessThanOrEqual(ROADSIDE.spacing + ROADSIDE.minSpacing / 2 + 1e-9);
      }
      for (const { s0 } of track.def.road?.spans ?? []) {
        if (s0 <= ROADSIDE.kerbEnd || s0 >= track.length) continue;
        expect(list).toContain(s0);
        expect(list).toContain(s0 - ROADSIDE.kerbEnd);
      }
    });
  }
});

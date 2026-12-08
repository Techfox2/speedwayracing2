import { buildTrack, PROVING_OVAL, poseAt, surfaceHeight } from "@game/shared";
import { describe, expect, it } from "vitest";
import { range, stations, surfaceProfile, sweep } from "./track-geometry.js";

const track = buildTrack(PROVING_OVAL);
const hw = track.halfWidth;

describe("track geometry follows the shared track data", () => {
  const list = stations(track, 4);
  // The same sweep the racing surface uses (track-mesh.ts).
  const laterals = range(-hw, hw, 1.5);
  const surface = sweep(list, surfaceProfile(track, laterals));
  const pos = surface.getAttribute("position");

  it("covers the whole lap and closes on itself", () => {
    expect(list[0]?.s).toBe(0);
    expect(list.at(-1)?.s).toBeCloseTo(track.length, 6);
    const a = list[0];
    const b = list.at(-1);
    expect(Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0))).toBeLessThan(1e-6);
  });

  it("puts every surface vertex at the shared position, height and width", () => {
    let worst = 0;
    list.forEach((st, i) => {
      const pose = poseAt(track, st.s);
      laterals.forEach((lateral, j) => {
        const k = i * laterals.length + j;
        // Three.js (x, height, -y) back to sim coordinates.
        const x = pos.getX(k);
        const y = -pos.getZ(k);
        const h = pos.getY(k);
        const ex = pose.x + Math.sin(pose.heading) * lateral;
        const ey = pose.y - Math.cos(pose.heading) * lateral;
        worst = Math.max(
          worst,
          Math.hypot(x - ex, y - ey),
          Math.abs(h - surfaceHeight(track, st.s, lateral)),
        );
      });
    });
    // Float32 storage at ~700 m from the origin.
    expect(worst).toBeLessThan(1e-3);
  });

  it("spans exactly the track width, edge to edge", () => {
    expect(laterals[0]).toBe(-hw);
    expect(laterals.at(-1)).toBe(hw);
  });

  it("banks the turns: the outside edge is higher than the inside edge", () => {
    const turn = list.find((st) => st.s > 400 && st.s < 460);
    if (!turn) throw new Error("no turn station");
    expect(surfaceHeight(track, turn.s, hw)).toBeGreaterThan(surfaceHeight(track, turn.s, -hw) + 4);
  });

  it("faces the surface up", () => {
    const normals = surface.getAttribute("normal");
    for (let k = 0; k < normals.count; k += 7) expect(normals.getY(k)).toBeGreaterThan(0.9);
  });
});

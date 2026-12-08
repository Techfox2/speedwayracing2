import { buildTrack, PROVING_OVAL, poseAt, surfaceHeight } from "@game/shared";
import { describe, expect, it } from "vitest";
import { range, stations, surfaceProfile, sweep } from "./track-geometry.js";
import { TRACKSIDE } from "./track-mesh.js";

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

describe("the drawn ground matches the physics surface between vertices", () => {
  // The racing surface and the curved apron, swept as in track-mesh.ts.
  const list = stations(track, TRACKSIDE.spacing);
  const apronEdge = -hw - track.def.apronWidth;
  const laterals = [
    ...range(apronEdge, -hw, TRACKSIDE.apronStep).slice(0, -1),
    ...range(-hw, hw, 1.5),
  ];
  const geometry = sweep(list, surfaceProfile(track, laterals));
  const pos = geometry.getAttribute("position");
  const height = (i: number, j: number) => pos.getY(i * laterals.length + j);

  /** Height of the drawn triangles at a fraction (u along, v across) of grid cell (i, j). */
  function drawn(i: number, j: number, u: number, v: number): number {
    // sweep() splits each cell along the diagonal from (i, j + 1) to (i + 1, j).
    if (u + v <= 1) {
      const a = height(i, j);
      return a + v * (height(i, j + 1) - a) + u * (height(i + 1, j) - a);
    }
    const d = height(i + 1, j + 1);
    return d + (1 - v) * (height(i + 1, j) - d) + (1 - u) * (height(i, j + 1) - d);
  }

  it("is within 1 cm of surfaceHeight everywhere, transitions and apron included", () => {
    let worst = 0;
    for (let i = 0; i < list.length - 1; i++) {
      const s0 = list[i]?.s ?? 0;
      const s1 = list[i + 1]?.s ?? 0;
      for (let j = 0; j < laterals.length - 1; j++) {
        const l0 = laterals[j] ?? 0;
        const l1 = laterals[j + 1] ?? 0;
        for (const [u, v] of [
          [0.5, 0.5],
          [0.25, 0.25],
          [0.75, 0.75],
          [0.5, 0.1],
        ] as const) {
          const truth = surfaceHeight(track, s0 + u * (s1 - s0), l0 + v * (l1 - l0));
          worst = Math.max(worst, Math.abs(drawn(i, j, u, v) - truth));
        }
      }
    }
    expect(worst).toBeLessThan(0.01);
  });

  it("meets the flat infield at the apron's inner edge with no step", () => {
    for (let i = 0; i < list.length; i += 10) expect(height(i, 0)).toBeCloseTo(0, 6);
  });
});

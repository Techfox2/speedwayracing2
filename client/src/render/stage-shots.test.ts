import { describe, expect, it } from "vitest";
import { blendShots, inColumn, lineUp, moveEase, SHOTS, shotDistance } from "./stage-shots.js";

describe("the menu stage's camera (prompt 22)", () => {
  it("starts a move at the old shot and ends it exactly at the new one", () => {
    expect(moveEase(0)).toBe(0);
    expect(moveEase(1)).toBe(1);
    expect(blendShots(SHOTS.race, SHOTS.garage, 0)).toEqual(SHOTS.race);
    expect(blendShots(SHOTS.race, SHOTS.garage, 1)).toEqual(SHOTS.garage);
  });

  it("turns the car the short way round", () => {
    const half = blendShots({ ...SHOTS.race, turn: 350 }, { ...SHOTS.race, turn: 20 }, 0.5);
    expect(half.turn).toBe(365);
  });

  it("steps back in windows narrower than 16:9, never in wider ones", () => {
    expect(shotDistance(SHOTS.race, 16 / 9)).toBe(SHOTS.race.distance);
    expect(shotDistance(SHOTS.race, 21 / 9)).toBe(SHOTS.race.distance);
    expect(shotDistance(SHOTS.race, 4 / 3)).toBeGreaterThan(SHOTS.race.distance);
  });

  it.each([4 / 3, 16 / 9, 32 / 9])("puts each car in the middle of its column at %f", (aspect) => {
    for (const count of [3, 4]) {
      const { xs, shot } = lineUp(count, aspect);
      const half = Math.tan((shot.fov / 2) * (Math.PI / 180)) * aspect * shot.distance;
      xs.forEach((x, k) => {
        // The column's middle, −1 at the left edge of the picture and 1 at the right.
        expect(x / half).toBeCloseTo(((k + 0.5) / count) * 2 - 1, 6);
      });
    }
  });

  it("keeps a car in its column when it drives towards the camera", () => {
    // The same angle from the camera: x over its distance.
    expect(inColumn(4, 1.5, 12) / (12 - 1.5)).toBeCloseTo(4 / 12, 9);
    expect(inColumn(4, 0, 12)).toBe(4);
  });
});

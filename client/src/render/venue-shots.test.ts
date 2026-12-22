import { buildTrack, projectToTrack, surfaceHeight, TRACK_LIST, type Track } from "@game/shared";
import { describe, expect, it } from "vitest";
import type { CameraView } from "./scene.js";
import {
  ATTRACT_SHOT_SECONDS,
  attractView,
  gridView,
  introView,
  venueView,
} from "./venue-shots.js";

const tracks = TRACK_LIST.map((d) => [d.def.id, buildTrack(d.def)] as const);

type Point = readonly number[];
const apart = (a: Point, b: Point) => Math.hypot(...a.map((v, i) => v - (b[i] ?? Number.NaN)));

/** The camera's height over the track's edge nearest to it, m. */
function clearance(track: Track, view: CameraView): number {
  const [x = Number.NaN, y = Number.NaN, z = Number.NaN] = view.position;
  const { s, lateral } = projectToTrack(track, x, -z);
  const edge = Math.max(-track.halfWidth, Math.min(track.halfWidth, lateral));
  return y - surfaceHeight(track, s, edge);
}

describe.each(tracks)("the venue cameras on %s (prompt 22)", (_id, track) => {
  const times = [0, 4, 11, 17, 23, 31, 40];

  it("stay above the ground and look at something in front of them", () => {
    const car = { x: track.def.start.x, y: track.def.start.y, heading: track.def.start.heading };
    const lead = { s: track.length * 0.3, lateral: 2, speed: 60 };
    for (const t of times) {
      for (const view of [
        venueView(track, t),
        gridView(track, car, t),
        introView(track, t),
        attractView(track, lead, t, lead.s - 40),
      ]) {
        expect(clearance(track, view)).toBeGreaterThan(1);
        expect(apart(view.position, view.target)).toBeGreaterThan(4);
      }
    }
  });

  it("drift slowly over the track page's venue", () => {
    for (const t of times) {
      expect(apart(venueView(track, t).position, venueView(track, t + 1).position)).toBeLessThan(8);
    }
  });
});

it("the trackside camera of the title's race stands still while the pack comes by", () => {
  const track = tracks[0]?.[1];
  if (!track) throw new Error("no track");
  const t = ATTRACT_SHOT_SECONDS;
  const at = (s: number, seconds: number) =>
    attractView(track, { s, lateral: 0, speed: 50 }, seconds, 100).position;
  expect(at(150, t + 1)).toEqual(at(350, t + 5));
});

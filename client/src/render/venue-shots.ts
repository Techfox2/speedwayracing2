/**
 * Cameras over the real venue for the menus (prompt 22): the slow look at a track on the track
 * page, the grid behind the race setup and before the start, and the television cameras of the
 * title screen's race. Pure functions of the track and a time in seconds, so they are
 * unit-tested.
 */
import { poseAt, projectToTrack, surfaceHeight, type Track } from "@game/shared";
import type { CameraView } from "./scene.js";

/** A point of the venue in Three.js space: `s` along, `lateral` right of the centreline. */
function at(track: Track, s: number, lateral: number, height: number): [number, number, number] {
  const p = poseAt(track, s);
  const x = p.x + Math.sin(p.heading) * lateral;
  const y = p.y - Math.cos(p.heading) * lateral;
  const edge = track.halfWidth;
  const ground = surfaceHeight(track, s, Math.max(-edge, Math.min(edge, lateral)));
  return [x, ground + height, -y];
}

/** Back and forth between −1 and 1, once in `period` seconds. */
const sway = (seconds: number, period: number) => Math.sin((seconds / period) * Math.PI * 2);

/** The track page: a crane over the infield side drifts past the start line and the stands. */
export function venueView(track: Track, seconds: number): CameraView {
  const s = -30 + 38 * sway(seconds, 46);
  // Ovals have their stands outside the turns; the road courses' face the pits from the left.
  const side = track.def.road ? 1 : -1;
  return {
    position: at(track, s, side * (track.halfWidth + 26), 15 + 2.5 * sway(seconds + 9, 31)),
    target: at(track, 34 + s * 0.35, -side * (track.halfWidth + 4), 3.5),
  };
}

export interface CarOnTrack {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
}

/** How far right of the middle a car stands in the picture, share of its distance. */
const RIGHT_OF_MIDDLE = 0.24;

/** The race setup: the player's own car on the grid from behind, the field ahead of it. */
export function gridView(track: Track, car: CarOnTrack, seconds: number): CameraView {
  const angle = car.heading + Math.PI - 0.5 + 0.08 * sway(seconds, 24);
  const distance = 8.2;
  const { s, lateral } = projectToTrack(track, car.x, car.y);
  const ground = surfaceHeight(
    track,
    s,
    Math.max(-track.halfWidth, Math.min(track.halfWidth, lateral)),
  );
  const x = car.x + Math.cos(angle) * distance;
  const y = car.y + Math.sin(angle) * distance;
  // Looking from the camera to the car, right is this way; the target moves left.
  const rx = Math.sin(angle + Math.PI);
  const ry = -Math.cos(angle + Math.PI);
  const shift = distance * RIGHT_OF_MIDDLE;
  return {
    position: [x, ground + 2.1, -y],
    target: [car.x - rx * shift, ground + 0.9, -(car.y - ry * shift)],
  };
}

/** The grid from ahead of the front row, rising: the picture behind the race's title. */
export function introView(track: Track, seconds: number): CameraView {
  const t = Math.min(1, seconds / 3.4);
  return {
    position: at(track, 15 - 3 * t, -(track.halfWidth * 0.55) + 2.4 * t, 1.5 + 1.9 * t),
    target: at(track, -16, track.halfWidth * 0.2, 1),
  };
}

/** Each television camera of the title's race stays this long, s. */
export const ATTRACT_SHOT_SECONDS = 6;

/**
 * The title's race: three cameras in turn. One at the trackside lets the pack come by, one
 * drives ahead of the leader and looks back, one flies behind the field.
 */
export function attractView(
  track: Track,
  lead: { readonly s: number; readonly lateral: number; readonly speed: number },
  seconds: number,
  /** Where the leader was when the shot began (`s`), for the camera that stands still. */
  from: number,
): CameraView {
  const shot = Math.floor(seconds / ATTRACT_SHOT_SECONDS) % 3;
  const t = (seconds % ATTRACT_SHOT_SECONDS) / ATTRACT_SHOT_SECONDS;
  const target = at(track, lead.s - 3, lead.lateral, 0.9);
  if (shot === 0) {
    return {
      position: at(track, lead.s + 12 - 3 * t, lead.lateral * 0.5 - 2.6 + 5 * t, 1.5 + 0.5 * t),
      target,
    };
  }
  if (shot === 1) {
    const ahead = Math.max(60, lead.speed * ATTRACT_SHOT_SECONDS * 0.55);
    return { position: at(track, from + ahead, -(track.halfWidth + 5), 2.6), target };
  }
  return {
    position: at(track, lead.s - 34 + 12 * t, -(track.halfWidth * 0.8), 10 - 3 * t),
    target: at(track, lead.s + 6, lead.lateral, 0.5),
  };
}

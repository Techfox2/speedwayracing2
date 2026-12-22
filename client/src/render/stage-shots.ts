/**
 * The camera of the menu stage (prompt 22): one shot per page, the move between two shots, and
 * where the cars of a line-up stand. Pure numbers (no Three.js), so it is unit-tested.
 */

/** A shot of the stage, as angles round the point it looks at. */
export interface Shot {
  /** Round the point, degrees: 0 looks from the front of the garage, positive from the right. */
  readonly azimuth: number;
  /** Above the floor, degrees. */
  readonly elevation: number;
  /** Distance to the point, m (at 16:9; narrower windows step back). */
  readonly distance: number;
  /** The point looked at, m from the middle of the stand. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Vertical field of view, degrees. */
  readonly fov: number;
  /** The car's turn on the stand, degrees (0: nose to the right). */
  readonly turn: number;
  /** Where the point sits in the picture: right and up of the middle, share of the picture. */
  readonly right: number;
  readonly up: number;
}

const base: Shot = {
  azimuth: 0,
  elevation: 9,
  distance: 8.6,
  x: 0,
  y: 0.62,
  z: 0,
  fov: 34,
  turn: 215,
  right: 0.17,
  up: 0,
};

/** Every page's shot. */
export const SHOTS = {
  /** The main menu, by focused item. */
  race: { ...base },
  championship: { ...base, azimuth: 24, elevation: 5, distance: 8.2, turn: 232 },
  timeTrial: { ...base, azimuth: -8, elevation: 4, distance: 7.4, turn: 186, y: 0.7 },
  garage: { ...base, azimuth: 30, elevation: 17, distance: 7.6, turn: 246 },
  challenges: { ...base, azimuth: -20, elevation: 13, distance: 8.8, turn: 322 },
  corner: { ...base, azimuth: 14, elevation: 7, distance: 9.6, turn: 222 },
  /** A championship season: the car over the row of posters. */
  season: { ...base, azimuth: 20, elevation: 7, distance: 9.4, turn: 228, right: 0, up: 0.24 },
  /** Pages with a tall sheet at the left. */
  aside: { ...base, azimuth: 10, elevation: 8, distance: 10, right: 0.27, turn: 222 },
  /** The garage, by the part being changed. */
  paint: { ...base, azimuth: 8, elevation: 11, distance: 8.6, turn: 218, right: 0.08, up: 0.1 },
  pattern: { ...base, elevation: 5, distance: 7.6, turn: 180, right: 0.08, up: 0.1 },
  number: { ...base, elevation: 6, distance: 5, turn: 184, right: 0.08, up: 0.1, x: 0.2 },
  sponsor: {
    ...base,
    azimuth: 4,
    elevation: 20,
    distance: 5.6,
    turn: 236,
    right: 0.1,
    up: 0.17,
    x: -0.6,
  },
  helmet: {
    ...base,
    azimuth: 12,
    elevation: 6,
    distance: 2.1,
    x: 5.4,
    y: 1.32,
    z: 1.2,
    right: 0.1,
    up: 0.1,
  },
  driver: { ...base, azimuth: -14, elevation: 6, distance: 9.4, turn: 300, right: 0.12, up: 0.06 },
  /** Finishing order, XP and a level-up. */
  results: { ...base, azimuth: 18, elevation: 6, distance: 8.4, turn: 226, right: 0.2, up: 0.04 },
} as const satisfies Record<string, Shot>;

export type ShotName = keyof typeof SHOTS;

/** A move from one shot to the next takes this long, s (the page is usable throughout). */
export const MOVE_SECONDS = 0.55;

/** The share of a move done after `t` (0..1) of its time: quick away, soft at the end. */
export function moveEase(t: number): number {
  const left = 1 - Math.max(0, Math.min(1, t));
  return 1 - left ** 3;
}

/** The shot `share` (0..1) of the way from `a` to `b`; the car turns the short way round. */
export function blendShots(a: Shot, b: Shot, share: number): Shot {
  const mix = (x: number, y: number) => x + (y - x) * share;
  const turn = ((((b.turn - a.turn + 180) % 360) + 360) % 360) - 180;
  return {
    azimuth: mix(a.azimuth, b.azimuth),
    elevation: mix(a.elevation, b.elevation),
    distance: mix(a.distance, b.distance),
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    z: mix(a.z, b.z),
    fov: mix(a.fov, b.fov),
    turn: a.turn + turn * share,
    right: mix(a.right, b.right),
    up: mix(a.up, b.up),
  };
}

/** The window shape the shots are framed for; narrower ones step back by the difference. */
const FRAMED_ASPECT = 16 / 9;

/** The camera's distance for a shot in a window of this aspect ratio. */
export function shotDistance(shot: Shot, aspect: number): number {
  return shot.distance * Math.max(1, FRAMED_ASPECT / Math.max(0.5, aspect));
}

/** A row of cars side by side (the series, the makes), filling the picture's width. */
export interface LineUp {
  /** Each car's x on the floor, m. */
  readonly xs: readonly number[];
  readonly shot: Shot;
}

/** Space between two cars of a row, m, and the closest the camera comes. */
const ROW_SPACING = 4.2;
const ROW_FOV = 30;
const ROW_MIN_DISTANCE = 11;

/**
 * The row and its shot: the camera stands where the `count` cars' columns fill the window's
 * width exactly, so column k of a page (`count` equal columns) always holds car k. In a very
 * wide window the cars spread out instead of growing out of the picture.
 */
export function lineUp(count: number, aspect: number): LineUp {
  const half = Math.tan((ROW_FOV / 2) * (Math.PI / 180)) * aspect;
  const fitted = (count * ROW_SPACING) / 2 / half;
  const distance = Math.max(ROW_MIN_DISTANCE, fitted);
  const spacing = (2 * half * distance) / count;
  return {
    xs: Array.from({ length: count }, (_, k) => (k - (count - 1) / 2) * spacing),
    shot: {
      ...base,
      azimuth: 0,
      elevation: 9,
      distance,
      y: 0.9,
      fov: ROW_FOV,
      right: 0,
      // Four plates carry stat bars: the cars stand higher in the picture.
      up: count > 3 ? 0.13 : 0.03,
      turn: 270,
    },
  };
}

/**
 * Where a car of the row that stands `z` metres nearer the camera has to be, so that it keeps to
 * the middle of its column: nearer things move out towards the edge of the picture.
 */
export function inColumn(x: number, z: number, distance: number): number {
  return (x * (distance - z)) / distance;
}

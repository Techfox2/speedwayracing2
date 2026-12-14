/**
 * The game's audio mix as pure functions (prompt 18 part B): where an AI engine sits in the
 * stereo field and how loud it is, which cars get one of the few engine voices, and how loud
 * the tyres, the wind, the crowd and an impact are. No Web Audio here (unit-tested).
 */

/** Where the listener is: behind the player's car, facing its way (sim axes, radians CCW). */
export interface Listener {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  readonly vx: number;
  readonly vy: number;
}

export interface Placed {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

/** Speed of sound, m/s (for the Doppler shift of passing cars). */
const SOUND_SPEED = 343;
/** An AI engine at this distance or closer plays at its full level, m. */
export const AI_NEAR_DISTANCE = 8;
/** AI engines further than this are not given a voice, m. */
export const AI_MAX_DISTANCE = 160;
/** Doppler is kept within this factor of the true pitch, so it stays a hint. */
const DOPPLER_LIMIT = 0.12;

export interface Spatial {
  /** 0..1 */
  readonly gain: number;
  /** −1 (left) .. 1 (right) */
  readonly pan: number;
  /** Pitch factor from the Doppler shift (>1 coming closer). */
  readonly doppler: number;
  readonly distance: number;
}

/**
 * Level, stereo position and Doppler of a sound source for the listener: the level falls
 * with distance past `AI_NEAR_DISTANCE` (about 1/d), the pan follows the bearing (right of the
 * listener's heading is positive), and the pitch shifts with the closing speed.
 */
export function spatial(listener: Listener, source: Placed): Spatial {
  const dx = source.x - listener.x;
  const dy = source.y - listener.y;
  const distance = Math.hypot(dx, dy);
  const gain = distance <= AI_NEAR_DISTANCE ? 1 : AI_NEAR_DISTANCE / distance;
  if (distance < 1e-6) return { gain: 1, pan: 0, doppler: 1, distance };
  const ux = dx / distance;
  const uy = dy / distance;
  // The listener's right: the heading turned 90° clockwise.
  const rx = Math.sin(listener.heading);
  const ry = -Math.cos(listener.heading);
  const pan = Math.max(-1, Math.min(1, ux * rx + uy * ry));
  // Positive closing speed: the source and listener come closer, the pitch rises.
  const closing = -((source.vx - listener.vx) * ux + (source.vy - listener.vy) * uy);
  const raw = SOUND_SPEED / Math.max(1, SOUND_SPEED - closing);
  const doppler = Math.max(1 - DOPPLER_LIMIT, Math.min(1 + DOPPLER_LIMIT, raw));
  return { gain, pan, doppler, distance };
}

/**
 * The cars that get the AI engine voices: the nearest within `AI_MAX_DISTANCE`, at most
 * `voices`. A car keeps its voice (and slot) until another is clearly nearer (by `keep`), so
 * voices don't flip between two cars at the same distance. Returns, per voice slot, the car
 * index or −1.
 */
export function assignVoices(
  distances: readonly number[],
  exclude: number,
  current: readonly number[],
  keep = 0.8,
): number[] {
  const ranked = distances
    .map((d, i) => ({ d, i }))
    .filter(({ d, i }) => i !== exclude && d <= AI_MAX_DISTANCE)
    .sort((a, b) => a.d - b.d || a.i - b.i);
  const wanted = ranked.slice(0, current.length).map((c) => c.i);
  // The distance of the furthest car that would get a voice: a held car keeps its slot while
  // it is within 1 / keep of it.
  const cutoff = ranked[current.length - 1]?.d ?? Number.POSITIVE_INFINITY;
  const out = current.map((held) => {
    if (held < 0 || held === exclude) return -1;
    const d = distances[held] ?? Number.POSITIVE_INFINITY;
    if (d > AI_MAX_DISTANCE) return -1;
    return wanted.includes(held) || d * keep <= cutoff ? held : -1;
  });
  for (const i of wanted) {
    if (out.includes(i)) continue;
    const free = out.indexOf(-1);
    if (free < 0) break;
    out[free] = i;
  }
  return out;
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Tyre squeal starts at this slip angle and is full at the second, degrees. */
export const SQUEAL_SLIP_DEG = { start: 3.5, full: 11 } as const;

/**
 * How loud the tyres squeal, 0..1: from the larger axle slip angle (radians), only with some
 * speed, and when the wheels lock under braking (wheel slip −1).
 */
export function squealLevel(
  slipFront: number,
  slipRear: number,
  speed: number,
  wheelSlipFront = 0,
  wheelSlipRear = 0,
): number {
  const slipDeg = (Math.max(Math.abs(slipFront), Math.abs(slipRear)) * 180) / Math.PI;
  const moving = smoothstep(4, 14, Math.abs(speed));
  const slide = smoothstep(SQUEAL_SLIP_DEG.start, SQUEAL_SLIP_DEG.full, slipDeg);
  const lock = smoothstep(0.3, 0.9, -Math.min(wheelSlipFront, wheelSlipRear, 0));
  return moving * Math.max(slide, 0.8 * lock);
}

/** Wind level 0..1 from the speed's share of top speed (it grows with speed squared). */
export function windLevel(speed: number, topSpeed: number): number {
  const u = Math.min(1.2, Math.abs(speed) / Math.max(1, topSpeed));
  return u * u;
}

/** Crowd swell within this lap distance of the start/finish line (the main grandstand), m. */
export const CROWD_SWELL_DISTANCE = 240;
/** The crowd's level away from the main grandstand (the turns' stands), 0..1. */
export const CROWD_BASE = 0.25;

/**
 * Crowd level 0..1 from the player's lap distance: the main grandstand faces the start/finish
 * line, so the crowd swells as the player passes it.
 */
export function crowdLevel(s: number, trackLength: number): number {
  const along = ((s % trackLength) + trackLength) % trackLength;
  const d = Math.min(along, trackLength - along);
  const near = 1 - smoothstep(0, CROWD_SWELL_DISTANCE, d);
  return CROWD_BASE + (1 - CROWD_BASE) * near;
}

/** A contact or wall hit at this speed change or less makes no sound; full at the second, m/s. */
export const IMPACT_SPEED = { min: 0.6, full: 12 } as const;

/** Loudness of an impact from the speed it took out of the car, 0..1 (0 = too soft to hear). */
export function impactLevel(deltaV: number): number {
  if (deltaV < IMPACT_SPEED.min) return 0;
  return Math.min(
    1,
    0.25 + (0.75 * (deltaV - IMPACT_SPEED.min)) / (IMPACT_SPEED.full - IMPACT_SPEED.min),
  );
}

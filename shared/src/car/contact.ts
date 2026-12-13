/**
 * Car-to-car contact for M1: simple bump and push (ADR 0003). Pure and deterministic.
 * Each car is a capsule (a segment along its heading, rounded by its half-width). After all
 * cars have stepped, overlapping pairs are pushed apart in a fixed order (by car index),
 * closing speed is exchanged with a little bounce and a little loss, and cars rubbing side
 * by side both slow down. A hit away from a car's centre also turns it (prompt 09): the
 * yaw kick is the rigid-body one (lever arm × impulse / yaw inertia) times `contactSpin`,
 * so a hit on a rear quarter can spin a car while a straight push from behind (through the
 * centre line) does not. No damage. The outer wall is applied again afterwards, so a push
 * never puts a car through it.
 *
 * Since prompt 17 each car may have its own `CarParams` (SRL GT's makes differ in size, spin
 * and losses): a pair's capsules, touch distance and bounce use both cars' values, each car's
 * yaw kick, bump loss and rub drag its own. With one set for every car the arithmetic is the
 * same as before, bit for bit.
 */
import { abs, clamp, cos, max, sin, sqrt } from "../math/index.js";
import { FIXED_DT } from "../sim/timestep.js";
import { projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import type { CarParams, CarState } from "./types.js";
import { wallBounds } from "./walls.js";

/** Cars closer than this (m) count as touching even if no longer overlapping. */
export const CONTACT_TOUCH_MARGIN = 0.05;
/** Push-apart passes per step (each pass removes overlap left by the walls or other cars). */
const CONTACT_ITERATIONS = 4;
/** Below this distance between centres, a fixed normal is used (cars exactly on top). */
const MIN_NORMAL_LENGTH = 1e-6;

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  yaw: number;
  readonly heading: number;
  wall: boolean;
  /** Position before the contact pass (which side of a pit wall the car is on). */
  readonly x0: number;
  readonly y0: number;
}

export interface Contact {
  /** Car indices, a < b. */
  readonly a: number;
  readonly b: number;
  /** Closing speed along the contact normal, m/s (0 for a light touch). */
  readonly closingSpeed: number;
}

/** Closest points of two segments p1–q1 and p2–q2 (2D), as parameters s, t in 0..1. */
function closestParams(
  p1x: number,
  p1y: number,
  d1x: number,
  d1y: number,
  p2x: number,
  p2y: number,
  d2x: number,
  d2y: number,
): { s: number; t: number } {
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const a = d1x * d1x + d1y * d1y;
  const e = d2x * d2x + d2y * d2y;
  const f = d2x * rx + d2y * ry;
  const c = d1x * rx + d1y * ry;
  const b = d1x * d2x + d1y * d2y;
  const denom = a * e - b * b;
  let s = denom > 1e-12 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
  let t = (b * s + f) / e;
  if (t < 0) {
    t = 0;
    s = clamp(-c / a, 0, 1);
  } else if (t > 1) {
    t = 1;
    s = clamp((b - c) / a, 0, 1);
  }
  return { s, t };
}

/** Car `i`'s parameters: one set for every car, or a set per car. */
export function paramsOf(params: CarParams | readonly CarParams[], i: number): CarParams {
  if (!isList(params)) return params;
  const p = params[i] ?? params[0];
  if (p === undefined) throw new Error("no car parameters");
  return p;
}

function isList(params: CarParams | readonly CarParams[]): params is readonly CarParams[] {
  return Array.isArray(params);
}

function capsule(body: Body, params: CarParams) {
  const half = params.halfLength - params.halfWidth;
  const fx = cos(body.heading) * half;
  const fy = sin(body.heading) * half;
  return { px: body.x - fx, py: body.y - fy, dx: 2 * fx, dy: 2 * fy };
}

/** Distance between two cars' capsule cores and the unit normal pointing from b to a. */
function separation(a: Body, b: Body, pa: CarParams, pb: CarParams) {
  const ca = capsule(a, pa);
  const cb = capsule(b, pb);
  const { s, t } = closestParams(ca.px, ca.py, ca.dx, ca.dy, cb.px, cb.py, cb.dx, cb.dy);
  let nx = ca.px + ca.dx * s - (cb.px + cb.dx * t);
  let ny = ca.py + ca.dy * s - (cb.py + cb.dy * t);
  let d = sqrt(nx * nx + ny * ny);
  if (d < MIN_NORMAL_LENGTH) {
    // Exactly on top of each other: push sideways relative to car b.
    nx = sin(b.heading);
    ny = -cos(b.heading);
    d = 0;
  } else {
    nx /= d;
    ny /= d;
  }
  // Where along each car the cores are closest, relative to its centre (the lever arms).
  return {
    d,
    nx,
    ny,
    ax: ca.px + ca.dx * s - a.x,
    ay: ca.py + ca.dy * s - a.y,
    bx: cb.px + cb.dx * t - b.x,
    by: cb.py + cb.dy * t - b.y,
  };
}

function keepInsideWall(body: Body, params: CarParams, track: Track): void {
  const p = projectToTrack(track, body.x, body.y);
  // Which side of a pit wall the car was on before the contact moved it (prompt 15).
  const prevLateral =
    track.def.pit === undefined ? p.lateral : projectToTrack(track, body.x0, body.y0).lateral;
  const { lower, upper } = wallBounds(track, p.s, prevLateral, params.halfWidth);
  const side = p.lateral > upper ? 1 : p.lateral < lower ? -1 : 0;
  if (side === 0) return;
  const nx = side * sin(p.heading);
  const ny = -side * cos(p.heading);
  const depth = side > 0 ? p.lateral - upper : lower - p.lateral;
  body.x -= nx * depth;
  body.y -= ny * depth;
  const out = body.vx * nx + body.vy * ny;
  if (out > 0) {
    body.vx -= out * nx;
    body.vy -= out * ny;
  }
  body.wall = true;
}

function scaleSpeed(body: Body, loss: number): void {
  const v = sqrt(body.vx * body.vx + body.vy * body.vy);
  if (v <= 0) return;
  const k = max(0, v - loss) / v;
  body.vx *= k;
  body.vy *= k;
}

/**
 * Resolves contact between all cars after a physics step. `active[i]` false = car i takes
 * no part (for example, not on track any more). Returns the new states and the touching
 * pairs of this step.
 */
export function resolveContacts(
  cars: readonly CarState[],
  params: CarParams | readonly CarParams[],
  track: Track,
  active: readonly boolean[] = cars.map(() => true),
): { readonly cars: CarState[]; readonly contacts: Contact[] } {
  const bodies: Body[] = cars.map((c) => ({
    x: c.x,
    y: c.y,
    vx: c.vx,
    vy: c.vy,
    yaw: c.yawRate,
    heading: c.heading,
    wall: c.wallContact,
    x0: c.x,
    y0: c.y,
  }));
  const contacts: Contact[] = [];
  const moved = new Array<boolean>(cars.length).fill(false);

  for (let pass = 0; pass < CONTACT_ITERATIONS; pass++) {
    let any = false;
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i] as Body;
      if (!active[i]) continue;
      const pa = paramsOf(params, i);
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j] as Body;
        if (!active[j]) continue;
        const pb = paramsOf(params, j);
        // Cheap reject: centres further apart than the two cars' lengths.
        const reach = pa.halfLength + pb.halfLength + CONTACT_TOUCH_MARGIN;
        if (abs(a.x - b.x) > reach || abs(a.y - b.y) > reach) continue;
        const { d, nx, ny, ax, ay, bx, by } = separation(a, b, pa, pb);
        const overlap = pa.halfWidth + pb.halfWidth - d;
        if (overlap <= -CONTACT_TOUCH_MARGIN) continue;
        if (pass === 0) {
          // Velocity effects once per pair and step.
          const closing = -((a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
          if (closing > 0) {
            const restitution = (pa.contactRestitution + pb.contactRestitution) / 2;
            const impulse = ((1 + restitution) * closing) / 2;
            a.vx += impulse * nx;
            a.vy += impulse * ny;
            b.vx -= impulse * nx;
            b.vy -= impulse * ny;
            // Yaw kick: lever arm × impulse (per unit mass) / yaw inertia, each car its own.
            const spinA = (pa.contactSpin * impulse) / pa.yawInertia;
            const spinB = (pb.contactSpin * impulse) / pb.yawInertia;
            a.yaw += spinA * (ax * ny - ay * nx);
            b.yaw -= spinB * (bx * ny - by * nx);
            scaleSpeed(a, pa.contactBumpLoss * closing);
            scaleSpeed(b, pb.contactBumpLoss * closing);
          }
          scaleSpeed(a, pa.contactRubDrag * FIXED_DT);
          scaleSpeed(b, pb.contactRubDrag * FIXED_DT);
          contacts.push({ a: i, b: j, closingSpeed: max(0, closing) });
        }
        if (overlap > 0) {
          a.x += (nx * overlap) / 2;
          a.y += (ny * overlap) / 2;
          b.x -= (nx * overlap) / 2;
          b.y -= (ny * overlap) / 2;
          moved[i] = true;
          moved[j] = true;
          any = true;
        }
      }
    }
    for (let i = 0; i < bodies.length; i++) {
      if (moved[i]) keepInsideWall(bodies[i] as Body, paramsOf(params, i), track);
    }
    if (!any) break;
  }

  const out = cars.map((c, i) => {
    const b = bodies[i] as Body;
    if (b.x === c.x && b.y === c.y && b.vx === c.vx && b.vy === c.vy && b.yaw === c.yawRate)
      return c;
    const fx = cos(c.heading);
    const fy = sin(c.heading);
    return {
      ...c,
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      speed: b.vx * fx + b.vy * fy,
      lateralSpeed: b.vx * fy - b.vy * fx,
      yawRate: b.yaw,
      wallContact: b.wall,
    };
  });
  return { cars: out, contacts };
}

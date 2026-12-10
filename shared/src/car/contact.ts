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
 */
import { abs, clamp, cos, max, sin, sqrt } from "../math/index.js";
import { FIXED_DT } from "../sim/timestep.js";
import { barrierLateral } from "../track/road.js";
import { projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import type { CarParams, CarState } from "./types.js";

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

function capsule(body: Body, params: CarParams) {
  const half = params.halfLength - params.halfWidth;
  const fx = cos(body.heading) * half;
  const fy = sin(body.heading) * half;
  return { px: body.x - fx, py: body.y - fy, dx: 2 * fx, dy: 2 * fy };
}

/** Distance between two cars' capsule cores and the unit normal pointing from b to a. */
function separation(a: Body, b: Body, params: CarParams) {
  const ca = capsule(a, params);
  const cb = capsule(b, params);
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
  if (track.def.road) {
    keepInsideBarriers(body, params, track, p);
    return;
  }
  const limit = track.halfWidth - params.halfWidth;
  if (p.lateral <= limit) return;
  const nx = sin(p.heading);
  const ny = -cos(p.heading);
  body.x -= nx * (p.lateral - limit);
  body.y -= ny * (p.lateral - limit);
  const out = body.vx * nx + body.vy * ny;
  if (out > 0) {
    body.vx -= out * nx;
    body.vy -= out * ny;
  }
  body.wall = true;
}

/** A road course's barriers on both sides (prompt 14): the same push as the oval's wall. */
function keepInsideBarriers(
  body: Body,
  params: CarParams,
  track: Track,
  p: { readonly s: number; readonly lateral: number; readonly heading: number },
): void {
  const right = barrierLateral(track, p.s, "right") - params.halfWidth;
  const left = barrierLateral(track, p.s, "left") + params.halfWidth;
  const side = p.lateral > right ? 1 : p.lateral < left ? -1 : 0;
  if (side === 0) return;
  const nx = side * sin(p.heading);
  const ny = -side * cos(p.heading);
  const depth = side > 0 ? p.lateral - right : left - p.lateral;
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
  params: CarParams,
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
  }));
  const touchDistance = 2 * params.halfWidth;
  const reach = 2 * params.halfLength + CONTACT_TOUCH_MARGIN;
  const contacts: Contact[] = [];
  const moved = new Array<boolean>(cars.length).fill(false);

  for (let pass = 0; pass < CONTACT_ITERATIONS; pass++) {
    let any = false;
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i] as Body;
      if (!active[i]) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j] as Body;
        if (!active[j]) continue;
        // Cheap reject: centres further apart than two car lengths.
        if (abs(a.x - b.x) > reach || abs(a.y - b.y) > reach) continue;
        const { d, nx, ny, ax, ay, bx, by } = separation(a, b, params);
        const overlap = touchDistance - d;
        if (overlap <= -CONTACT_TOUCH_MARGIN) continue;
        if (pass === 0) {
          // Velocity effects once per pair and step.
          const closing = -((a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
          if (closing > 0) {
            const impulse = ((1 + params.contactRestitution) * closing) / 2;
            a.vx += impulse * nx;
            a.vy += impulse * ny;
            b.vx -= impulse * nx;
            b.vy -= impulse * ny;
            // Yaw kick: lever arm × impulse (per unit mass) / yaw inertia.
            const spin = (params.contactSpin * impulse) / params.yawInertia;
            a.yaw += spin * (ax * ny - ay * nx);
            b.yaw -= spin * (bx * ny - by * nx);
            scaleSpeed(a, params.contactBumpLoss * closing);
            scaleSpeed(b, params.contactBumpLoss * closing);
          }
          scaleSpeed(a, params.contactRubDrag * FIXED_DT);
          scaleSpeed(b, params.contactRubDrag * FIXED_DT);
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
      if (moved[i]) keepInsideWall(bodies[i] as Body, params, track);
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

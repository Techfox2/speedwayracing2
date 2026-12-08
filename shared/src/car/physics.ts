/**
 * Arcade car physics (ADR 0003). Pure: the next state depends only on the arguments.
 * No clock, no randomness, no I/O, and no direct Math.* calls (use ../math).
 *
 * The car's velocity is kept in its own frame: forward `speed` and sideways
 * `lateralSpeed`. Per fixed step:
 * 1. Longitudinal: throttle drives forward; brake slows down, then reverses once stopped;
 *    lifting gives engine braking (in proportion to speed); rolling resistance, air drag and grass drag (scaled by how much of the car is on the
 *    grass) slow the car towards zero.
 * 2. Steering: full lock asks for a turn rate that shrinks with speed (`fullLockYawRate`,
 *    the same for every input device). The car may rotate up to `slideYawFactor` × what
 *    the grip can follow; asking for more scrubs speed (understeer).
 * 3. Grip and slide: after rotating, the old velocity has a sideways part in the new
 *    frame. Grip removes up to `grip × dt` of it per step; anything left is a slide
 *    (travel lags heading), capped at `maxSlipAngle`, and scrubs forward speed. Banking
 *    adds grip (from the sideways slope of the ground under the car, `surfaceBankAt`) only
 *    when turning towards the low side; grass reduces grip.
 * 4. Move (semi-implicit Euler).
 * 5. Outer wall: push back inside, remove the velocity into the wall, lose extra speed in
 *    proportion to how hard the hit was, scrape while touching, and turn the car parallel
 *    to the wall over several steps.
 */
import {
  abs,
  clamp,
  cos,
  lerp,
  max,
  min,
  moveTowards,
  PI,
  sign,
  sin,
  sqrt,
  tan,
  wrapAngle,
} from "../math/index.js";
import { FIXED_DT } from "../sim/timestep.js";
import { projectToTrack, surfaceBankAt } from "../track/track.js";
import type { Track } from "../track/types.js";
import { type CarInput, type CarParams, type CarState, Surface } from "./types.js";

/** Speeds below this (m/s) count as stopped, so brake switches to reverse. */
const STOP_SPEED = 0.05;
/** Avoids dividing by zero speed when computing turn limits, m/s. */
const MIN_TURN_SPEED = 0.1;

function sanitise(value: number, lo: number, hi: number): number {
  return Number.isFinite(value) ? clamp(value, lo, hi) : 0;
}

/** Fraction (0..1) of the car's width beyond the edge of the racing surface. */
export function grassFraction(lateral: number, track: Track, params: CarParams): number {
  return clamp(
    (abs(lateral) - (track.halfWidth - params.halfWidth)) / (2 * params.halfWidth),
    0,
    1,
  );
}

/**
 * Turn rate asked for by full steering lock at `speed` (m/s), rad/s: the speed-sensitive
 * maximum lock, the same for every input device, the AI and the server. Tight at low speed
 * (`steeringRate`, faded out below `steeringMinSpeed` so the car cannot turn on the spot)
 * and halved by `steeringFalloffSpeed`, so at racing speed full lock asks for about 1.3×
 * the turn rate the proving oval's racing line needs (target K2, docs/game-design/cars.md).
 * Holding full lock through a turn therefore tightens the line a little instead of
 * swerving; grip (step 2 of `stepCar`) may still allow less.
 */
export function fullLockYawRate(params: CarParams, speed: number): number {
  const speedAbs = abs(speed);
  const lowSpeedFade = min(1, speedAbs / params.steeringMinSpeed);
  return (params.steeringRate * lowSpeedFade) / (1 + speedAbs / params.steeringFalloffSpeed);
}

/**
 * One physics step. `dragFactor` scales air drag (1 = alone; less than 1 in a draft, see
 * ./draft.ts). A car on its own always passes 1, so drafting cannot change solo driving.
 */
export function stepCar(
  state: CarState,
  rawInput: CarInput,
  params: CarParams,
  track: Track,
  dragFactor = 1,
): CarState {
  const dt = FIXED_DT;
  // Inputs may come from the network one day: never trust their range.
  const steer = sanitise(rawInput.steer, -1, 1);
  const throttle = sanitise(rawInput.throttle, 0, 1);
  const brake = sanitise(rawInput.brake, 0, 1);

  const here = projectToTrack(track, state.x, state.y);
  const onGrass = grassFraction(here.lateral, track, params);
  // Sideways slope of the ground under the car: the banking on the racing surface, fading
  // to 0 across the curved apron, so the grip bonus has no step at the inner edge.
  const banking = surfaceBankAt(track, here.s, here.lateral);

  // 1. Longitudinal ---------------------------------------------------------------------
  let speed = state.speed;
  const movingForward = speed > STOP_SPEED;
  const movingBackward = speed < -STOP_SPEED;

  let drive = 0; // pushes the speed in a direction
  let decel = params.rollingResistance + params.dragCoefficient * dragFactor * speed * speed;
  if (!movingBackward) drive += throttle * params.acceleration;
  else decel += throttle * params.braking; // throttle while reversing acts as a brake
  if (movingForward) {
    // Engine braking grows with speed, so a part-throttle car can always pull away.
    const engineBraking = params.engineBraking * min(1, speed / params.topSpeed);
    decel += brake * params.braking + (1 - throttle) * engineBraking;
  } else drive -= brake * params.reverseAcceleration;
  decel += onGrass * (params.offTrackDrag + params.offTrackSpeedDrag * abs(speed));

  speed = moveTowards(speed + drive * dt, 0, decel * dt);
  // Top speed is where drag balances the engine; less drag in a draft raises it (exactly
  // topSpeed when dragFactor is 1). A car already faster (it just left a draft, or was
  // bumped) is not cut back at once: drag slows it down over the next seconds.
  const draftTopSpeed = dragFactor === 1 ? params.topSpeed : params.topSpeed / sqrt(dragFactor);
  const topSpeed = max(draftTopSpeed, state.speed);
  speed = clamp(speed, -params.reverseTopSpeed, topSpeed);

  // 2. Steering -------------------------------------------------------------------------
  const speedAbs = abs(speed);
  // Positive steer is right, which is clockwise (negative yaw). Reversing flips it.
  const requestedYaw = -steer * sign(speed) * fullLockYawRate(params, speedAbs);

  // Banking helps only when the turn pulls the car towards the low (left) side of the
  // track: the car's left, compared with the track's left, weighted by direction.
  const turningLeft = sign(speed * requestedYaw);
  const intoCorner = max(0, turningLeft * cos(state.heading - here.heading));
  const bankBonus = params.bankingGripGain * sin(banking) * intoCorner;
  const grip = (params.lateralGrip + bankBonus) * lerp(1, params.offTrackGripFactor, onGrass);

  const turnSpeed = max(speedAbs, MIN_TURN_SPEED);
  const maxYaw = (grip * params.slideYawFactor) / turnSpeed;
  const yawRate = clamp(requestedYaw, -maxYaw, maxYaw);
  const excessLateral = (abs(requestedYaw) - abs(yawRate)) * speedAbs;
  if (excessLateral > 0) speed = moveTowards(speed, 0, params.understeerScrub * excessLateral * dt);
  const oldHeading = state.heading;
  let heading = wrapAngle(oldHeading + yawRate * dt);

  // 3. Grip and slide -------------------------------------------------------------------
  // Velocity from the old frame (updated forward speed, previous slide)...
  const oldRightX = sin(oldHeading);
  const oldRightY = -cos(oldHeading);
  let vx = speed * cos(oldHeading) + state.lateralSpeed * oldRightX;
  let vy = speed * sin(oldHeading) + state.lateralSpeed * oldRightY;
  // ...seen from the new heading.
  let forward = vx * cos(heading) + vy * sin(heading);
  let lateral = vx * sin(heading) - vy * cos(heading);
  lateral = moveTowards(lateral, 0, grip * dt);
  const maxLateral = abs(forward) * tan(params.maxSlipAngle);
  lateral = clamp(lateral, -maxLateral, maxLateral);
  // Tyre scrub: a sliding car loses forward speed in proportion to the slide.
  forward = moveTowards(forward, 0, params.slideDrag * abs(lateral) * dt);

  // 4. Move ------------------------------------------------------------------------------
  vx = forward * cos(heading) + lateral * sin(heading);
  vy = forward * sin(heading) - lateral * cos(heading);
  let x = state.x + vx * dt;
  let y = state.y + vy * dt;

  // 5. Outer wall -------------------------------------------------------------------------
  let wallContact = false;
  const moved = projectToTrack(track, x, y);
  const wallLimit = track.halfWidth - params.halfWidth;
  if (moved.lateral > wallLimit) {
    wallContact = true;
    // Outward normal = right of the track direction.
    const nx = sin(moved.heading);
    const ny = -cos(moved.heading);
    const penetration = moved.lateral - wallLimit;
    x -= nx * penetration;
    y -= ny * penetration;
    const intoWall = max(0, vx * nx + vy * ny);
    vx -= intoWall * nx;
    vy -= intoWall * ny;
    const alongWall = sqrt(vx * vx + vy * vy);
    if (alongWall > 0) {
      // The impact costs only on the first step of a contact; while the car stays on the
      // wall it just scrapes (speed-proportional, so it can never pin a slow car).
      const impact = state.wallContact
        ? 0
        : params.wallHitLoss * alongWall + params.wallImpactLoss * intoWall;
      const friction = params.wallFriction * intoWall;
      const kept =
        max(0, alongWall - impact - friction - params.wallScrapeDrag * alongWall * dt) / alongWall;
      vx *= kept;
      vy *= kept;
    }
    // Turn towards the wall direction nearest to the car's heading, part of the way.
    const wallHeading = moved.heading;
    let offset = wrapAngle(heading - wallHeading);
    if (abs(offset) > PI / 2) offset = wrapAngle(offset - PI);
    heading = wrapAngle(heading - offset * params.wallAlignFraction);
    forward = vx * cos(heading) + vy * sin(heading);
    lateral = vx * sin(heading) - vy * cos(heading);
  }

  const final = wallContact ? projectToTrack(track, x, y) : moved;
  const surface = abs(final.lateral) <= track.halfWidth ? Surface.Track : Surface.Grass;

  return {
    x,
    y,
    heading,
    speed: clamp(forward, -params.reverseTopSpeed, topSpeed),
    lateralSpeed: lateral,
    vx,
    vy,
    yawRate,
    surface,
    wallContact,
  };
}

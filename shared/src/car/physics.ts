/**
 * Arcade car physics (ADR 0003). Pure: the next state depends only on the arguments.
 * No clock, no randomness, no I/O, and no direct Math.* calls (use ../math).
 *
 * Model, per fixed step:
 * 1. Longitudinal: throttle drives forward; brake slows down, then reverses once stopped;
 *    rolling resistance, air drag and grass drag slow the car towards zero.
 * 2. Steering: requested turn rate shrinks with speed; sideways acceleration
 *    (speed × turn rate) is capped by grip, which banking increases and grass reduces.
 *    Asking for more than the grip allows scrubs speed (understeer).
 * 3. Move along the heading (semi-implicit Euler).
 * 4. Outer wall: push the car back inside, remove the velocity into the wall, lose extra
 *    speed in proportion to how hard the car hit, scrape while touching, and align the car
 *    with the wall.
 */
import {
  abs,
  atan2,
  clamp,
  cos,
  max,
  min,
  moveTowards,
  PI,
  sign,
  sin,
  sqrt,
  wrapAngle,
} from "../math/index.js";
import { FIXED_DT } from "../sim/timestep.js";
import { bankingAt, projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import { type CarInput, type CarParams, type CarState, Surface } from "./types.js";

/** Speeds below this (m/s) count as stopped, so brake switches to reverse. */
const STOP_SPEED = 0.05;
/** Below this speed along the wall (m/s), a wall hit leaves the heading unchanged. */
const MIN_WALL_SLIDE_SPEED = 0.01;

function sanitise(value: number, lo: number, hi: number): number {
  return Number.isFinite(value) ? clamp(value, lo, hi) : 0;
}

export function stepCar(
  state: CarState,
  rawInput: CarInput,
  params: CarParams,
  track: Track,
): CarState {
  const dt = FIXED_DT;
  // Inputs may come from the network one day: never trust their range.
  const steer = sanitise(rawInput.steer, -1, 1);
  const throttle = sanitise(rawInput.throttle, 0, 1);
  const brake = sanitise(rawInput.brake, 0, 1);

  const here = projectToTrack(track, state.x, state.y);
  const onTrack = abs(here.lateral) <= track.halfWidth;
  const banking = onTrack ? bankingAt(track, here.s) : 0;

  // 1. Longitudinal ---------------------------------------------------------------------
  let speed = state.speed;
  const movingForward = speed > STOP_SPEED;
  const movingBackward = speed < -STOP_SPEED;

  let drive = 0; // pushes the speed in a direction
  let decel = params.rollingResistance + params.dragCoefficient * speed * speed; // towards 0
  if (!movingBackward) drive += throttle * params.acceleration;
  else decel += throttle * params.braking;
  if (movingForward) decel += brake * params.braking;
  else drive -= brake * params.reverseAcceleration;
  if (!onTrack) decel += params.offTrackDrag + params.offTrackSpeedDrag * abs(speed);

  speed = moveTowards(speed + drive * dt, 0, decel * dt);
  speed = clamp(speed, -params.reverseTopSpeed, params.topSpeed);

  // 2. Steering and grip --------------------------------------------------------------
  const speedAbs = abs(speed);
  const lowSpeedFade = min(1, speedAbs / params.steeringMinSpeed);
  // Positive steer is right, which is clockwise (negative yaw). Reversing flips it.
  const requestedYaw =
    (-steer * sign(speed) * params.steeringRate * lowSpeedFade) /
    (1 + speedAbs / params.steeringFalloffSpeed);
  const surfaceGrip = onTrack ? 1 : params.offTrackGripFactor;
  // Arcade simplification: banking helps grip whichever way the car turns.
  const gripLimit = (params.lateralGrip + params.bankingGripGain * sin(banking)) * surfaceGrip;
  const requestedLateral = speedAbs * abs(requestedYaw);
  let yawRate = requestedYaw;
  if (requestedLateral > gripLimit) {
    yawRate = (sign(requestedYaw) * gripLimit) / speedAbs;
    const excess = requestedLateral - gripLimit;
    speed = moveTowards(speed, 0, params.understeerScrub * excess * dt);
  }
  let heading = wrapAngle(state.heading + yawRate * dt);

  // 3. Move ---------------------------------------------------------------------------
  let vx = speed * cos(heading);
  let vy = speed * sin(heading);
  let x = state.x + vx * dt;
  let y = state.y + vy * dt;

  // 4. Outer wall ---------------------------------------------------------------------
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
    const slide = max(
      0,
      alongWall - params.wallImpactLoss * intoWall - params.wallScrapeDeceleration * dt,
    );
    if (alongWall > MIN_WALL_SLIDE_SPEED) {
      const travel = atan2(vy, vx);
      heading = wrapAngle(speed >= 0 ? travel : travel + PI);
    }
    speed = speed >= 0 ? slide : -slide;
    vx = speed * cos(heading);
    vy = speed * sin(heading);
  }

  const final = wallContact ? projectToTrack(track, x, y) : moved;
  const surface = abs(final.lateral) <= track.halfWidth ? Surface.Track : Surface.Grass;

  return {
    x,
    y,
    heading,
    speed,
    vx,
    vy,
    yawRate,
    surface,
    wallContact,
  };
}

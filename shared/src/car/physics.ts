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
 *    the grip can follow; asking for more scrubs speed (understeer). Grip comes from the
 *    tyres plus the banking (`bankedGrip`, from the sideways slope of the ground under the
 *    car, `surfaceBankAt`), which helps only when turning towards the low side; grass
 *    reduces grip.
 * 3. Grip and slide: after rotating, the path (velocity) lags the nose. Grip turns the
 *    path towards the nose by at most `grip × dt / speed` per step, so the path never
 *    turns faster than the grip allows; what is left is a slide, which scrubs forward
 *    speed (`slideDrag`). The nose may point at most `maxSlipAngle` inside the direction of
 *    travel: beyond that, this step's rotation is taken back, so a car asking for more
 *    turn than the grip allows runs wide with its nose and path together (understeer)
 *    instead of pointing in while sliding out.
 * 4. Move (semi-implicit Euler).
 * 5. Outer wall: push back inside, remove the velocity into the wall, lose extra speed in
 *    proportion to how hard the hit was, scrape while touching, and turn the car parallel
 *    to the wall over several steps.
 */
import {
  abs,
  atan2,
  clamp,
  cos,
  length2d,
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

/** Acceleration due to gravity, m/s². */
export const GRAVITY = 9.81;
/**
 * Smallest denominator of the banked-turn formula in `bankedGrip`: keeps the grip finite
 * on any banking (it reaches this only beyond ~40° with the stock car).
 */
const MIN_BANKING_DIVISOR = 0.2;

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
 * Sideways grip (m/s², horizontal) of a car turning towards the low side of ground banked
 * at `banking` radians: the banked-turn formula. With tyre grip G = μ·g (`lateralGrip`),
 * the friction the tyres must supply in a turn of horizontal acceleration a is
 * a·cos θ − g·sin θ (the slope carries the rest), and the tyres can give μ times their load
 * g·cos θ + a·sin θ. Solving gives a = (G·cos θ + g·sin θ) / (cos θ − μ·sin θ). Arcade grip
 * (μ ≈ 2.6) would make 21° of banking bottomless, so only `bankingLoadFactor` of the extra
 * load counts: μ in the divisor becomes μ × bankingLoadFactor. Equals `lateralGrip` on
 * flat ground and grows faster the steeper the banking (stock car: 26 m/s² flat, 28.7 at
 * 4°, 43.1 at 18°).
 */
export function bankedGrip(params: CarParams, banking: number): number {
  const c = cos(banking);
  const s = sin(banking);
  const mu = params.lateralGrip / GRAVITY;
  const divisor = max(MIN_BANKING_DIVISOR, c - mu * params.bankingLoadFactor * s);
  return (params.lateralGrip * c + GRAVITY * s) / divisor;
}

/**
 * Grip available to a car (m/s²): `bankedGrip` scaled by how much the car turns into the
 * corner (`intoCorner`, 0..1: 0 = no banking help, as on flat ground), then by the grass.
 * The physics, the AI's turn-speed model and the tools all use this one function.
 */
export function availableGrip(
  params: CarParams,
  banking: number,
  intoCorner: number,
  onGrass: number,
): number {
  const banked = intoCorner > 0 ? bankedGrip(params, banking) : params.lateralGrip;
  const tyres = params.lateralGrip + (banked - params.lateralGrip) * intoCorner;
  return tyres * lerp(1, params.offTrackGripFactor, onGrass);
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
 * Highest speed (m/s) at which full steering lock (`fullLockYawRate`) still turns the car
 * round a circle of `radius` metres: v / radius = rate / (1 + v / falloff), solved for v.
 * On tight turns (a short oval) this, not the grip, sets how fast a car can go round: past
 * it the car runs wide however much grip is left. Not used by `stepCar` itself; the AI and
 * the tools plan with it. Ignores the fade below `steeringMinSpeed` (turns that tight are
 * not on any track).
 */
export function steeringLimitSpeed(params: CarParams, radius: number): number {
  const f = params.steeringFalloffSpeed;
  return (f / 2) * (sqrt(1 + (4 * radius * params.steeringRate) / f) - 1);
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
  const grip = availableGrip(params, banking, intoCorner, onGrass);

  const turnSpeed = max(speedAbs, MIN_TURN_SPEED);
  const maxYaw = (grip * params.slideYawFactor) / turnSpeed;
  const oldHeading = state.heading;
  let heading = wrapAngle(oldHeading + clamp(requestedYaw, -maxYaw, maxYaw) * dt);

  // 3. Grip and slide -------------------------------------------------------------------
  // Velocity from the old frame (updated forward speed, previous slide).
  const oldRightX = sin(oldHeading);
  const oldRightY = -cos(oldHeading);
  let vx = speed * cos(oldHeading) + state.lateralSpeed * oldRightX;
  let vy = speed * sin(oldHeading) + state.lateralSpeed * oldRightY;
  const pathSpeed = length2d(vx, vy);
  let forward = vx * cos(heading) + vy * sin(heading);
  // Grip turns the path towards the nose by at most grip × dt / speed this step (all the
  // sideways acceleration the tyres can give); it does not change the speed itself.
  let travel = atan2(vy, vx);
  // Reversing: the path points backwards, so compare it with the tail.
  const behind = forward < 0 ? PI : 0;
  const slipBefore = wrapAngle(heading - behind - travel);
  const maxPathTurn = (grip * dt) / max(pathSpeed, MIN_TURN_SPEED);
  travel = wrapAngle(travel + clamp(slipBefore, -maxPathTurn, maxPathTurn));
  vx = pathSpeed * cos(travel);
  vy = pathSpeed * sin(travel);
  // The nose may point at most maxSlipAngle away from the path: take back as much of this
  // step's rotation as needed (never more). Understeer, not pointing in.
  const slip = wrapAngle(heading - behind - travel);
  const turned = wrapAngle(heading - oldHeading);
  const over = slip - clamp(slip, -params.maxSlipAngle, params.maxSlipAngle);
  if (over !== 0 && sign(over) === sign(turned) && pathSpeed > STOP_SPEED) {
    heading = wrapAngle(heading - sign(over) * min(abs(over), abs(turned)));
  }
  forward = vx * cos(heading) + vy * sin(heading);
  let lateral = vx * sin(heading) - vy * cos(heading);
  // Scrub slows the car along its path (the slip angle stays as it is): turn asked for
  // beyond what the car actually turned (understeer), and the slide itself (tyre scrub).
  const yawRate = wrapAngle(heading - oldHeading) / dt;
  const excessLateral = max(0, (abs(requestedYaw) - abs(yawRate)) * speedAbs);
  const scrub = (params.understeerScrub * excessLateral + params.slideDrag * abs(lateral)) * dt;
  const moving = length2d(forward, lateral);
  if (moving > 0) {
    const kept = max(0, moving - scrub) / moving;
    forward *= kept;
    lateral *= kept;
  }
  // Anything still beyond the cap (a slide from a bump, not from steering) is cut off.
  const maxLateral = abs(forward) * tan(params.maxSlipAngle);
  lateral = clamp(lateral, -maxLateral, maxLateral);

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

/**
 * Arcade car physics (ADR 0003). Pure: the next state depends only on the arguments.
 * No clock, no randomness, no I/O, and no direct Math.* calls (use ../math).
 *
 * The car's velocity is kept in its own frame (forward `speed`, sideways `lateralSpeed`) and
 * it has a yaw rate (`yawRate`), all three carried from step to step. Per fixed step:
 * 1. Longitudinal: throttle drives forward; brake slows down, then reverses once stopped;
 *    lifting gives engine braking (in proportion to speed); rolling resistance, air drag and
 *    grass drag (scaled by how much of the car is on the grass) slow the car towards zero.
 * 2. Two-axle tyre model (ADR 0010), in `TYRE_SUBSTEPS` sub-steps: each axle's slip angle
 *    (between where its wheels point and where they travel) gives a sideways force from a
 *    grip curve that peaks at `tyrePeakSlip` and falls to `tyreSlideGrip` beyond it. Each
 *    axle's grip is the available grip (`availableGrip`: tyres, banking under the car,
 *    grass) times its share of the weight, which load transfer moves forward under braking
 *    or lifting and back under acceleration; drive force at low speed uses part of the rear
 *    grip. The forces move the car sideways and turn it (yaw). The front wheels point where
 *    the driver steers (speed-sensitive, `fullLockAngle`) and caster turns them with a
 *    slide, by the rear axle's slip past the tyres' peak, up to the mechanical lock (`maxSteerAngle`): a
 *    slide wider than the lock cannot be caught.
 *    Cornering drag (prompt 12): each axle loses forward speed in proportion to how hard it
 *    works sideways (`cornerDrag` × |force| × (slip / peak)²), and a sliding tyre scrubs on
 *    top of that. The axle grip is scaled by its tyres' wear (./tyres.ts), and the same
 *    tyre work (drag, scrub, braking and drive, × speed) wears the four tyres.
 * 3. Move (semi-implicit Euler).
 * 4. Outer wall: push back inside, remove the velocity into the wall, lose extra speed in
 *    proportion to how hard the hit was, scrape while touching, turn the car parallel to
 *    the wall over several steps and damp its yaw.
 */
import {
  abs,
  atan,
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
  wrapAngle,
} from "../math/index.js";
import { FIXED_DT } from "../sim/timestep.js";
import { onPitSurface, pitPavedBand, pitPavedShare } from "../track/pit.js";
import {
  elevationSlopeAt,
  halfWidthAt,
  type RoadSurface,
  roadContact,
  roadSurfaceAt,
} from "../track/road.js";
import { projectToTrack, surfaceBankAt } from "../track/track.js";
import type { Track } from "../track/types.js";
import { ROLLING } from "./state.js";
import { type CarInput, type CarParams, type CarState, Surface } from "./types.js";
import { addWear, axleWearGrip, rightShare } from "./tyres.js";
import { wallBounds } from "./walls.js";

/** Acceleration due to gravity, m/s². */
export const GRAVITY = 9.81;
/**
 * Smallest denominator of the banked-turn formula in `bankedGrip`: keeps the grip finite
 * on any banking (it reaches this only beyond ~40° with the stock car).
 */
const MIN_BANKING_DIVISOR = 0.2;

/** Forward speeds below this (m/s) count as not moving along the nose. */
const STOP_SPEED = 0.05;
/**
 * Reverse rule (prompt 16, D-A1): the car is at a standstill when its whole velocity,
 * forward and sideways, is below this (m/s). Until prompt 16 only the forward speed counted,
 * so the brake engaged reverse in the middle of a slide or a spin.
 */
export const STANDSTILL_SPEED = 0.5;
/**
 * Seconds the brake must be held (at least `REVERSE_BRAKE`) at a standstill before it drives
 * the car backwards. Chosen over "release and press again": it needs no memory of earlier
 * inputs, works the same for keys, triggers and the AI, and a driver who brakes to a stop
 * sits still for a moment instead of rolling straight back.
 */
export const REVERSE_DELAY = 0.25;
/** Brake input that counts as holding the brake for reverse. */
const REVERSE_BRAKE = 0.5;
/**
 * Brake pressure build-up (prompt 16, D-A3): full brake reaches full pressure this many
 * seconds after the pedal goes down (8 steps), and lets off over `BRAKE_RELEASE_TIME`.
 */
export const BRAKE_RAMP_TIME = 0.12;
export const BRAKE_RELEASE_TIME = 0.06;
/**
 * A locked axle (brake demand past what its tyres take): its brake force falls from the
 * peak to `tyreSlideGrip` of it by this much past the limit (as a share of the limit) ...
 */
const LOCK_FALLOFF = 0.25;
/** ... and it keeps at least this share of its sideways grip, times its brake use. */
const LOCKED_SIDE_GRIP = 0.15;
/** The wheels start to slow against the ground from this share of an axle's brake grip. */
const LOCK_SLIP_FROM = 0.5;
/** The rear wheels start to spin from this share of their grip used by the drive force. */
const WHEELSPIN_FROM = 0.6;
/** Avoids dividing by zero speed when computing turn limits, m/s. */
const MIN_TURN_SPEED = 0.1;
/**
 * Tyre sub-steps per physics step (240 Hz): the tyre forces change fast with the slip
 * angle, and a smaller step keeps them stable at every speed.
 */
export const TYRE_SUBSTEPS = 4;
/** Neither axle ever carries less than this share of the weight. */
const MIN_AXLE_LOAD = 0.2;
/** Avoids dividing by zero grip, m/s². */
const MIN_GRIP = 1e-6;
/**
 * Share of the force that would stop an axle sliding sideways within one sub-step that a
 * tyre may give: at low speed (where the slip angle changes fastest) the tyre then grips
 * like a rail instead of overshooting.
 */
const TYRE_STIFFNESS_LIMIT = 0.5;

/**
 * Tyre grip curve: share (0..1) of an axle's grip at slip angle `slip` (radians, either
 * sign). Rises smoothly to 1 at `tyrePeakSlip`, then falls in a straight line to
 * `tyreSlideGrip` over `tyreSlideFalloff` × the peak slip, and stays there.
 */
export function tyreGrip(params: CarParams, slip: number): number {
  const x = abs(slip) / params.tyrePeakSlip;
  if (x <= 1) return x * (2 - x);
  const fall = (x - 1) / params.tyreSlideFalloff;
  return max(params.tyreSlideGrip, 1 - (1 - params.tyreSlideGrip) * fall);
}

/**
 * Sideways force of one axle, as acceleration of the car (m/s², positive = to the car's
 * left): `capacity` × the grip curve, against the axle's sideways speed `lateral`, but never
 * more than would stop that sliding within one sub-step (`inverseMass`: the axle's
 * effective inverse mass per unit car mass, 1 + lever² / yaw inertia).
 */
function axleForce(
  params: CarParams,
  capacity: number,
  slip: number,
  lateral: number,
  h: number,
  inverseMass: number,
): number {
  const stop = (TYRE_STIFFNESS_LIMIT * abs(lateral)) / (h * inverseMass);
  return -sign(lateral) * min(capacity * tyreGrip(params, slip), stop);
}

/**
 * Share (0..1) of a tyre force's drag (its part against the axle's direction of travel)
 * that is applied: none within the grip (arcade: a tyre that grips turns the car's path
 * without slowing it), all of it once the tyre slides one peak slip past its peak.
 */
function slideDragShare(params: CarParams, slip: number): number {
  return clamp(abs(slip) / params.tyrePeakSlip - 1, 0, 1);
}

/**
 * Cornering drag of one axle (prompt 12), m/s² against its direction of travel:
 * `cornerDrag × |force| × (slip / peak slip)²`, the slip share capped at 1 (past the peak the
 * slide scrub of `slideDragShare` takes over). Quadratic in the slip, so a small correction
 * costs almost nothing, a turn at the limit a clear amount, and sawing at the wheel (the
 * same average turn with peaks of higher slip) more than one smooth input.
 */
export function cornerDrag(params: CarParams, force: number, slip: number): number {
  const x = min(1, abs(slip) / params.tyrePeakSlip);
  return params.cornerDrag * abs(force) * x * x;
}

/**
 * Removes the part of force (fx, fy) along the unit direction (dx, dy) that `slideDragShare`
 * does not keep, then adds `extraDrag` against that direction (cornering drag). Returns the
 * new force and the total drag it applies (slide scrub plus cornering drag, m/s²: the tyre
 * work that wears the tyres).
 */
function withTyreDrag(
  fx: number,
  fy: number,
  dx: number,
  dy: number,
  keep: number,
  extraDrag: number,
): { readonly x: number; readonly y: number; readonly drag: number } {
  const along = fx * dx + fy * dy;
  // Only drag (a force against the travel) is removed, never a push.
  const removed = min(0, along) * (1 - keep);
  const scrub = -min(0, along) * keep;
  return {
    x: fx - (removed + extraDrag) * dx,
    y: fy - (removed + extraDrag) * dy,
    drag: scrub + extraDrag,
  };
}

/**
 * How far caster turns the front wheels with a slide (radians): by as much as the rear
 * axle's slip angle `rearSlip` goes past the tyres' peak slip, in the same direction (the
 * wheels follow the car's travel as the tail steps out). Nothing while the rear grips.
 */
function casterAngle(params: CarParams, rearSlip: number): number {
  return sign(rearSlip) * max(0, abs(rearSlip) - params.tyrePeakSlip);
}

/**
 * Front-wheel angle of full steering lock at `speed` (radians): the angle a car following
 * its wheels needs for the turn rate full lock asks for (`fullLockYawRate`), but at least
 * the tyres' peak slip (so full lock can always use all the front grip) and at most the
 * mechanical lock.
 */
export function fullLockAngle(params: CarParams, speed: number): number {
  const s = abs(speed);
  const kinematic = atan((params.wheelbase * fullLockYawRate(params, s)) / max(s, MIN_TURN_SPEED));
  return min(params.maxSteerAngle, max(params.tyrePeakSlip, kinematic));
}

/**
 * Slip angles of the front and rear axles (radians, positive = the axle slides to the car's
 * left) for a car in `state` with steering `steer`: for the debug overlay and the tools.
 */
export function axleSlipAngles(
  state: CarState,
  params: CarParams,
  steer: number,
): { readonly front: number; readonly rear: number } {
  const L = params.wheelbase;
  const front = params.cgToFront * L;
  const u = state.speed;
  const v = -state.lateralSpeed;
  const vFront = v + front * state.yawRate;
  const vRear = v - (L - front) * state.yawRate;
  const steerAngle = fullLockAngle(params, u);
  const slide = u > STOP_SPEED ? casterAngle(params, atan2(vRear, u)) : 0;
  const delta = clamp(
    slide - sanitise(steer, -1, 1) * steerAngle,
    -params.maxSteerAngle,
    params.maxSteerAngle,
  );
  const latF = -u * sin(delta) + vFront * cos(delta);
  const lonF = u * cos(delta) + vFront * sin(delta);
  return { front: atan2(latF, abs(lonF)), rear: atan2(vRear, abs(u)) };
}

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

/** Surface under a car (`CarState.surface`) for each road surface. */
const ROAD_SURFACE: Readonly<Record<RoadSurface, Surface>> = {
  track: Surface.Track,
  kerb: Surface.Kerb,
  grass: Surface.Grass,
  gravel: Surface.Gravel,
  paved: Surface.Runoff,
};

/**
 * What the ground does to a car at (s, lateral), facing `towardsLow` (cos of its heading
 * against the track's): `grip` and `drag` are shares of its grass grip loss and drag (the
 * ovals: the share of the car on the grass, for both), `yaw` the share of that drag pulling
 * one side back (+ = the car's right side). On a road course they come from the kerbs and
 * run-off under the car (../track/road.ts).
 */
export function groundUnder(
  track: Track,
  s: number,
  lateral: number,
  towardsLow: number,
  params: CarParams,
): { readonly grip: number; readonly drag: number; readonly yaw: number } {
  if (!track.def.road) {
    let onGrass = grassFraction(lateral, track, params);
    // The paved pit lane and its entry and exit (prompt 15) drive like the track.
    if (onGrass > 0 && track.def.pit !== undefined) {
      const paved = pitPavedShare(track, s, lateral - params.halfWidth, lateral + params.halfWidth);
      if (paved > 0) onGrass = max(0, onGrass - paved);
    }
    const grassSide = sign(lateral) * sign(towardsLow); // +1 = the car's right side
    return { grip: onGrass, drag: onGrass, yaw: grassSide * min(onGrass, 1 - onGrass) };
  }
  const paved = track.def.pit !== undefined ? pitPavedBand(track, s) : undefined;
  const c = roadContact(track, s, lateral, params.halfWidth, paved);
  return { grip: c.grip, drag: c.drag, yaw: (sign(towardsLow) * (c.dragRight - c.dragLeft)) / 2 };
}

/** Surface under a point (for `CarState.surface`). */
export function surfaceUnder(track: Track, s: number, lateral: number): Surface {
  if (track.def.pit !== undefined && abs(lateral) > halfWidthAt(track, s)) {
    if (onPitSurface(track, s, lateral)) return Surface.Pit;
  }
  if (!track.def.road) return abs(lateral) <= track.halfWidth ? Surface.Track : Surface.Grass;
  return ROAD_SURFACE[roadSurfaceAt(track, s, lateral)];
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
 * Sideways grip (m/s², horizontal) of a car turning towards the HIGH side of ground banked at
 * `banking` radians (negative camber, prompt 14): the slope pulls the car out of the turn,
 * so the tyres hold G·cos θ − g·sin θ. Road courses only; the ovals give no penalty for
 * turning against their banking (their rules are unchanged).
 */
export function cambered(params: CarParams, banking: number): number {
  const a = abs(banking);
  return params.lateralGrip * cos(a) - GRAVITY * sin(a);
}

/**
 * Grip available to a car (m/s²): `bankedGrip` scaled by how much the car turns into the
 * corner (`intoCorner`, 0..1: 0 = no banking help, as on flat ground), then by the grass.
 * `againstCamber` (0..1, road courses only, prompt 14) is how much the car turns towards the
 * high side instead (a negative-cambered corner): the slope then pulls it outwards
 * (`cambered`). The physics, the AI's turn-speed model and the tools all use this one
 * function.
 */
export function availableGrip(
  params: CarParams,
  banking: number,
  intoCorner: number,
  onGrass: number,
  speed = 0,
  dragFactor = 1,
  againstCamber = 0,
): number {
  const banked = intoCorner > 0 ? bankedGrip(params, banking) : params.lateralGrip;
  let tyres = params.lateralGrip + (banked - params.lateralGrip) * intoCorner;
  if (againstCamber > 0) tyres -= (params.lateralGrip - cambered(params, banking)) * againstCamber;
  return (
    tyres * lerp(1, params.offTrackGripFactor, onGrass) +
    downforceGrip(params, speed, onGrass, dragFactor)
  );
}

/**
 * Grip from downforce at `speed` (m/s²): `downforce × speed²`, scaled like the tyres' grip
 * on grass, and by `dragFactor` in a draft (less air over the car, less downforce: the
 * open-wheel car loses some grip close behind another car). 0 for a car without downforce.
 */
export function downforceGrip(
  params: CarParams,
  speed: number,
  onGrass: number,
  dragFactor = 1,
): number {
  return (
    params.downforce * speed * speed * dragFactor * lerp(1, params.offTrackGripFactor, onGrass)
  );
}

/**
 * Fastest steady speed (m/s) through a turn of `radius` m with tyre grip `grip` (m/s², e.g.
 * `availableGrip` at speed 0, banking included): v² = grip / (1/radius − downforce). Without
 * downforce that is √(grip × radius); with it the grip grows with speed, and a turn wider
 * than 1 / downforce can be taken at any speed (Infinity).
 */
export function gripTurnSpeed(params: CarParams, grip: number, radius: number): number {
  const spare = 1 - params.downforce * radius;
  return spare > 0 ? sqrt((grip * radius) / spare) : Number.POSITIVE_INFINITY;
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
 * Most longitudinal deceleration (m/s², braking plus lifting plus drag) a car can take
 * while it uses `lateralShare` (0..1) of its available grip `grip` (m/s²) in a steady turn,
 * before the rear axle runs short of grip (lift-off or braking oversteer). In a steady turn
 * the rear axle carries `cgToFront` of the sideways force; braking moves `loadTransfer` of
 * the weight forward per m/s², and since prompt 16 the rear's share of the brakes
 * (`brakeBias`) uses part of what is left (friction circle). With `speed` the drag and
 * rolling resistance at that speed are not counted as brakes; without it all of the
 * deceleration is (the braking a plan asks for). The AI and the test drivers brake and lift
 * within it.
 */
export function maxTurnDecel(
  params: CarParams,
  lateralShare: number,
  speed?: number,
  grip?: number,
): number {
  const rearShare = params.cgToFront;
  const share = clamp(lateralShare, 0, 1);
  const spare = rearShare * (1 - share / params.rearGripBias);
  if (!(params.loadTransfer > 0)) return Number.POSITIVE_INFINITY;
  const loadLimit = spare / params.loadTransfer;
  // The rear's sideways need and brake use (shares of its grip) at deceleration d.
  const g = max(grip ?? params.lateralGrip, MIN_GRIP);
  const air =
    speed === undefined ? 0 : params.rollingResistance + params.dragCoefficient * speed * speed;
  const fits = (d: number) => {
    const load = max(rearShare - params.loadTransfer * d, MIN_AXLE_LOAD) * params.rearGripBias;
    const side = (rearShare * share) / load;
    const brakes = max(0, d - air);
    const brake = ((1 - params.brakeBias) * brakes) / (params.brakeGripRatio * g * load);
    return side * side + brake * brake <= 1;
  };
  if (fits(loadLimit)) return loadLimit;
  let lo = 0;
  let hi = loadLimit;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Most throttle (0..1) the rear tyres can put down at `speed` while the car uses
 * `lateralShare` of grip `grip` (m/s², e.g. `availableGrip` with grass) in a turn, before
 * the drive force takes the rear's grip (power oversteer), with a `margin` (0..1). 1 above
 * the speed where the engine can no longer spin the tyres. The AI keeps to it.
 */
export function tractionThrottle(
  params: CarParams,
  speed: number,
  grip: number,
  lateralShare: number,
  margin: number,
): number {
  const rearGrip = grip * params.cgToFront * params.rearGripBias;
  const spare = rearGrip * sqrt(max(0, 1 - clamp(lateralShare, 0, 1) ** 2)) * margin;
  const drivePerThrottle =
    (params.acceleration * params.tractionSpeed) / max(abs(speed), params.tractionSpeed);
  return clamp(spare / drivePerThrottle, 0, 1);
}

/**
 * Longitudinal deceleration (m/s², positive = slowing) that `throttle` and `brake` give a
 * car moving forward at `speed` on the racing surface (`dragFactor` as in `stepCar`).
 */
export function longitudinalDecel(
  params: CarParams,
  speed: number,
  throttle: number,
  brake: number,
  dragFactor = 1,
): number {
  const v = max(0, speed);
  // Engine braking fades out as the brake goes on (prompt 16), as in `stepCar`.
  const engineBraking = params.engineBraking * min(1, v / params.topSpeed) * (1 - brake);
  return (
    params.rollingResistance +
    params.dragCoefficient * dragFactor * v * v +
    brake * params.braking +
    (1 - throttle) * engineBraking -
    throttle * params.acceleration
  );
}

/**
 * Eases `throttle` and `brake` so that the deceleration stays within `maxDecel` (see
 * `maxTurnDecel`): first less brake, then more throttle. A driver's "friction circle".
 */
export function limitDecel(
  params: CarParams,
  speed: number,
  input: { readonly throttle: number; readonly brake: number },
  maxDecel: number,
  dragFactor = 1,
): { readonly throttle: number; readonly brake: number } {
  if (!(maxDecel < Number.POSITIVE_INFINITY) || speed <= 0) return input;
  let { throttle, brake } = input;
  const at = (t: number, b: number) => longitudinalDecel(params, speed, t, b, dragFactor);
  if (at(throttle, brake) <= maxDecel) return input;
  // Less brake: decel is linear in the brake (the brake also takes over the engine braking,
  // prompt 16, so its slope is less than `braking`).
  const perBrake = at(throttle, 1) - at(throttle, 0);
  brake = clamp(brake - (at(throttle, brake) - maxDecel) / max(perBrake, MIN_GRIP), 0, 1);
  if (at(throttle, brake) <= maxDecel) return { throttle, brake };
  // More throttle: decel is linear in the throttle too.
  const perThrottle = at(0, brake) - at(1, brake);
  throttle = clamp(throttle + (at(throttle, brake) - maxDecel) / max(perThrottle, MIN_GRIP), 0, 1);
  return { throttle, brake };
}

/**
 * Seconds the brake has been held at a standstill after this step (`CarState.reverseHold`):
 * reverse engages at `REVERSE_DELAY` and stays engaged until the car moves forward or the
 * throttle is pressed.
 */
function nextReverseHold(state: CarState, throttle: number, brake: number): number {
  const held = Number.isFinite(state.reverseHold) ? state.reverseHold : 0;
  if (held >= REVERSE_DELAY) return state.speed > STOP_SPEED || throttle > 0 ? 0 : REVERSE_DELAY;
  const still = length2d(state.speed, state.lateralSpeed) < STANDSTILL_SPEED;
  if (!still || brake < REVERSE_BRAKE || throttle > 0) return 0;
  const next = held + FIXED_DT;
  return next >= REVERSE_DELAY - 1e-9 ? REVERSE_DELAY : next;
}

/** The brakes' work in one step (`brakeForces`). */
export interface BrakeForces {
  /** Deceleration from each axle's brakes, m/s². */
  readonly front: number;
  readonly rear: number;
  /** Brake demand as a share of what each axle's tyres take (above 1: locked). */
  readonly frontUse: number;
  readonly rearUse: number;
  /** Share of the front axle's sideways grip left beside its braking (friction circle). */
  readonly frontSide: number;
}

const NO_BRAKES: BrakeForces = { front: 0, rear: 0, frontUse: 0, rearUse: 0, frontSide: 1 };

/**
 * Share of an axle's sideways grip left while `drive` and `brake` (shares of its grip, the
 * brake's may pass 1 when locked) use the rest: the friction circle. A locked axle keeps a
 * little (`LOCKED_SIDE_GRIP`), so locked fronts push the car wide instead of turning it.
 */
function sideShare(drive: number, brake: number): number {
  const b = min(1, brake);
  return max(LOCKED_SIDE_GRIP * b, sqrt(max(0, 1 - drive * drive - b * b)));
}

/** Rear axle's sideways share beside the drive force (`traction`) and its brake use. */
function rearSideShare(traction: number, brakeUse: number): number {
  return brakeUse > 0 ? sideShare(traction, brakeUse) : sqrt(1 - traction * traction);
}

/**
 * Brake force of each axle (prompt 16) at brake pressure `level` for a car moving at
 * `speed` (either direction) that already slows by `decel` m/s² from drag and the engine.
 * Each axle asks for its share (`brakeBias`) of `level × braking` and gets it up to its
 * tyres' lengthways grip: `brakeGripRatio` × its flat-ground grip (grass, kerbs and gravel
 * via `onGrass`, wear) on the weight the deceleration puts on it, plus its downforce. Past
 * that it locks and brakes less (`LOCK_FALLOFF`). The brakes only slow the wheels' rolling:
 * the caller takes the forces off the speed along the nose, towards zero.
 */
export function brakeForces(
  params: CarParams,
  level: number,
  speed: number,
  decel: number,
  onGrass: number,
  aero: number,
  wearGrip: { readonly front: number; readonly rear: number },
): BrakeForces {
  if (!(level > 0)) return NO_BRAKES;
  const demand = level * params.braking;
  // The weight on each axle for the deceleration to come (forwards: onto the front).
  const frontLoad = clamp(
    1 - params.cgToFront + params.loadTransfer * (decel + demand) * sign(speed),
    MIN_AXLE_LOAD,
    1 - MIN_AXLE_LOAD,
  );
  const flat = availableGrip(params, 0, 0, onGrass);
  const capF =
    params.brakeGripRatio * (flat * frontLoad + aero * params.downforceFront) * wearGrip.front;
  const capR =
    params.brakeGripRatio *
    (flat * (1 - frontLoad) + aero * (1 - params.downforceFront)) *
    params.rearGripBias *
    wearGrip.rear;
  const axle = (want: number, cap: number) => {
    const use = want / max(cap, MIN_GRIP);
    const slide = params.tyreSlideGrip;
    const force = use <= 1 ? want : cap * max(slide, 1 - ((1 - slide) * (use - 1)) / LOCK_FALLOFF);
    return { use, force };
  };
  const f = axle(demand * params.brakeBias, capF);
  const r = axle(demand * (1 - params.brakeBias), capR);
  return {
    front: f.force,
    rear: r.force,
    frontUse: f.use,
    rearUse: r.use,
    frontSide: sideShare(0, f.use),
  };
}

/** Wheel slip under braking (0 rolling .. 1 locked) for an axle's brake use. */
function lockSlip(use: number): number {
  return clamp((use - LOCK_SLIP_FROM) / (1 - LOCK_SLIP_FROM), 0, 1);
}

/** Rear wheelspin (0..1) for the share of the rear grip the drive force uses. */
function wheelspin(traction: number): number {
  return clamp((traction - WHEELSPIN_FROM) / (1 - WHEELSPIN_FROM), 0, 1);
}

/**
 * Tyre wear factor of a track's surface (`TrackDef.tyreWear`, prompt 13): 1 when the track
 * does not set one.
 */
export function trackTyreWear(track: Track): number {
  return track.def.tyreWear ?? 1;
}

/**
 * One physics step. `dragFactor` scales air drag (1 = alone; less than 1 in a draft, see
 * ./draft.ts). A car on its own always passes 1, so drafting cannot change solo driving.
 * `wearRate` scales how fast the tyres wear (the race's `tyreWear` setting; 1 = default,
 * 0 = no wear); the track's own wear factor (`TrackDef.tyreWear`, prompt 13) multiplies it.
 */
export function stepCar(
  state: CarState,
  rawInput: CarInput,
  params: CarParams,
  track: Track,
  dragFactor = 1,
  wearRate = 1,
): CarState {
  const dt = FIXED_DT;
  // Inputs may come from the network one day: never trust their range.
  const steer = sanitise(rawInput.steer, -1, 1);
  const throttle = sanitise(rawInput.throttle, 0, 1);
  const brake = sanitise(rawInput.brake, 0, 1);

  const here = projectToTrack(track, state.x, state.y);
  const road = track.def.road !== undefined;
  const towardsLow = cos(state.heading - here.heading); // car's left vs the track's left
  // The ground under the car: grass on an oval; kerbs, grass, gravel or paved run-off on a
  // road course (prompt 14). `onGrass` is its grip share, `groundDrag` its drag share.
  const ground = groundUnder(track, here.s, here.lateral, towardsLow, params);
  const onGrass = ground.grip;
  const groundDrag = ground.drag;
  // Sideways slope of the ground under the car: the banking on the racing surface, fading
  // to 0 across the curved apron, so the grip bonus has no step at the inner edge.
  const banking = surfaceBankAt(track, here.s, here.lateral);

  // 1. Longitudinal ---------------------------------------------------------------------
  let speed = state.speed;
  const movingForward = speed > STOP_SPEED;
  const movingBackward = speed < -STOP_SPEED;
  // Brake pressure builds up over BRAKE_RAMP_TIME and lets off over BRAKE_RELEASE_TIME
  // (prompt 16): a snapped key or trigger gives progressive braking, not a step.
  const brakeBefore = sanitise(state.brake, 0, 1);
  const brakeLevel =
    brake > brakeBefore
      ? min(brake, brakeBefore + dt / BRAKE_RAMP_TIME)
      : max(brake, brakeBefore - dt / BRAKE_RELEASE_TIME);
  // Reverse only from a real stop (prompt 16): the whole velocity, sideways included, below
  // STANDSTILL_SPEED with the brake held for REVERSE_DELAY. While the car moves in any
  // direction the brake brakes; a spin sliding backwards is braked, never driven.
  const reverseHold = nextReverseHold(state, throttle, brake);
  const reversing = reverseHold >= REVERSE_DELAY;

  let drive = 0; // pushes the speed in a direction
  let decel = params.rollingResistance + params.dragCoefficient * dragFactor * speed * speed;
  if (!movingBackward) drive += throttle * params.acceleration;
  else decel += throttle * params.braking; // throttle while rolling backwards acts as a brake
  // Engine braking grows with speed, so a part-throttle car can always pull away. It fades
  // out as the brake goes on (the brakes do the work; prompt 16: they no longer stack).
  const engineDecel = movingForward
    ? (1 - throttle) * params.engineBraking * min(1, speed / params.topSpeed) * (1 - brakeLevel)
    : 0;
  decel += engineDecel;
  if (reversing) {
    if (speed > -params.reverseTopSpeed) drive -= brake * params.reverseAcceleration;
  }
  decel += groundDrag * (params.offTrackDrag + params.offTrackSpeedDrag * abs(speed));
  if (road) {
    // Gravity along the slope (prompt 14): uphill slows the car, downhill speeds it up, by
    // the share of the slope along the car's heading.
    const slope = elevationSlopeAt(track, here.s);
    drive -= (GRAVITY * slope * towardsLow) / sqrt(1 + slope * slope);
  }
  // Worn tyres grip less (prompt 12): each axle's grip × the average of its two tyres.
  const wearGrip = axleWearGrip(params, state.tyreWear);
  // Downforce (prompt 10): grip that does not move with the load transfer; 0 for the stock car.
  const aero = downforceGrip(params, speed, onGrass, dragFactor);
  // The brakes (prompt 16) act on the wheels' rolling, so they slow the car along its nose
  // towards zero in either direction and never push it anywhere. Each axle brakes with its
  // share of the pressure, up to what its tyres take (`brakeForces`).
  const brakes = reversing
    ? NO_BRAKES
    : brakeForces(params, brakeLevel, speed, decel, onGrass, aero, wearGrip);
  decel += brakes.front + brakes.rear;

  speed = moveTowards(speed + drive * dt, 0, decel * dt);
  // Top speed is where drag balances the engine; less drag in a draft raises it (exactly
  // topSpeed when dragFactor is 1). A car already faster (it just left a draft, or was
  // bumped) is not cut back at once: drag slows it down over the next seconds.
  const draftTopSpeed = dragFactor === 1 ? params.topSpeed : params.topSpeed / sqrt(dragFactor);
  const topSpeed = max(draftTopSpeed, state.speed);
  // Likewise a car already going backwards faster than it can reverse (out of a spin).
  const reverseTopSpeed = max(params.reverseTopSpeed, -state.speed);
  speed = clamp(speed, -reverseTopSpeed, topSpeed);

  // 2. Two-axle tyre model ---------------------------------------------------------------
  const L = params.wheelbase;
  const front = params.cgToFront * L; // centre of mass to front axle
  const rear = L - front;
  const k2 = params.yawInertia;
  const h = dt / TYRE_SUBSTEPS;
  // Load transfer from this step's longitudinal acceleration (braking moves load forward).
  const accel = (speed - state.speed) / dt;
  const frontLoad = clamp(
    1 - params.cgToFront - params.loadTransfer * accel,
    MIN_AXLE_LOAD,
    1 - MIN_AXLE_LOAD,
  );
  const rearLoad = 1 - frontLoad;
  // Drive force at low speed shares the rear tyres' grip (friction circle).
  const driveForce =
    speed >= 0
      ? (throttle * params.acceleration * params.tractionSpeed) / max(speed, params.tractionSpeed)
      : 0;
  // Speed-sensitive steering (`fullLockAngle`).
  const steerAngle = fullLockAngle(params, speed);
  // Positive steer is right, which is clockwise (negative angle).
  const steerInput = -steer * steerAngle;
  // Banking helps a car turning towards its low side. On an oval the low side is always the
  // left (banking ≥ 0); a road course's right turns are banked the other way (negative
  // roll), and turning towards the high side there costs grip (negative camber).
  const lowSide = road ? sign(banking) : 1;
  const bankAngle = road ? abs(banking) : banking;
  const gripFor = road
    ? (forceLeft: number) => {
        const into = sign(forceLeft) * towardsLow * lowSide;
        return availableGrip(params, bankAngle, max(0, into), onGrass, 0, 1, max(0, -into));
      }
    : (forceLeft: number) =>
        availableGrip(params, banking, max(0, sign(forceLeft) * towardsLow), onGrass);
  // Two wheels on the grass drag one side of the car back: a yaw disturbance.
  const grassYaw =
    -ground.yaw * (params.offTrackDrag + params.offTrackSpeedDrag * abs(speed)) * params.halfWidth;

  let u = state.speed;
  let v = -state.lateralSpeed; // sideways speed, positive = to the car's left
  let r = Number.isFinite(state.yawRate) ? state.yawRate : 0;
  let heading = state.heading;
  const du = (speed - state.speed) / TYRE_SUBSTEPS;
  let frontSlip = 0;
  let rearSlip = 0;
  let traction = 0;
  // Tyre work this step (prompt 12): each axle's drag and scrub (m/s²), and the sideways
  // acceleration that sets the left/right split.
  let workF = 0;
  let workR = 0;
  let sideways = 0;
  for (let i = 0; i < TYRE_SUBSTEPS; i++) {
    u += du;
    const vFront = v + front * r;
    const vRear = v - rear * r;
    // Front wheels: the driver's steering, plus caster turning them with the slide (by the
    // rear axle's slip angle, forwards only), up to the mechanical lock.
    const slide = u > STOP_SPEED ? casterAngle(params, atan2(vRear, u)) : 0;
    const delta = clamp(steerInput + slide, -params.maxSteerAngle, params.maxSteerAngle);
    const cd = cos(delta);
    const sd = sin(delta);
    const latF = -u * sd + vFront * cd;
    const lonF = u * cd + vFront * sd;
    frontSlip = atan2(latF, abs(lonF));
    const capF =
      (gripFor(-latF) * frontLoad + aero * params.downforceFront) *
      wearGrip.front *
      brakes.frontSide;
    const forceF = axleForce(params, capF, frontSlip, latF, h, 1 + (front * front) / k2);
    rearSlip = atan2(vRear, abs(u));
    const gripR =
      (gripFor(-vRear) * rearLoad + aero * (1 - params.downforceFront)) *
      params.rearGripBias *
      wearGrip.rear;
    traction = clamp(driveForce / max(gripR, MIN_GRIP), 0, 1);
    // Drive and braking share the rear tyres' grip with cornering (friction circle).
    const capR = gripR * rearSideShare(traction, brakes.rearUse);
    const forceR = axleForce(params, capR, rearSlip, vRear, h, 1 + (rear * rear) / k2);
    // Forces in the car's frame: the geometric drag a gripping tyre would add is replaced
    // by the cornering drag (prompt 12); a sliding tyre scrubs on top of it.
    const speedF = max(length2d(lonF, latF), MIN_TURN_SPEED);
    const dirFx = (u / speedF) * 1;
    const dirFy = vFront / speedF;
    const f = withTyreDrag(
      -forceF * sd,
      forceF * cd,
      dirFx,
      dirFy,
      slideDragShare(params, frontSlip),
      cornerDrag(params, forceF, frontSlip),
    );
    const speedR = max(length2d(u, vRear), MIN_TURN_SPEED);
    const rf = withTyreDrag(
      0,
      forceR,
      u / speedR,
      vRear / speedR,
      slideDragShare(params, rearSlip),
      cornerDrag(params, forceR, rearSlip),
    );
    const fx = f.x + rf.x;
    const fy = f.y + rf.y;
    workF += f.drag / TYRE_SUBSTEPS;
    workR += rf.drag / TYRE_SUBSTEPS;
    sideways += fy / TYRE_SUBSTEPS;
    const yawAccel = (front * f.y - rear * rf.y + grassYaw) / k2;
    u += (fx + v * r) * h;
    v += (fy - u * r) * h;
    r += yawAccel * h;
    heading = wrapAngle(heading + r * h);
  }
  let forward = u;
  let lateral = -v;
  const yawRate = r;

  // Tyre wear (prompt 12, ./tyres.ts): tyre power (work × speed) over this step. Braking is
  // shared by load; engine braking and drive act on the rear. Like the cornering drag, a
  // lengthways force wears in proportion to the share of the axle's grip it uses (a tyre
  // cruising at top speed barely wears, a hard stop does).
  const travel = length2d(u, v);
  const capF = params.lateralGrip * frontLoad * wearGrip.front + aero * params.downforceFront;
  const capR =
    (params.lateralGrip * rearLoad + aero * (1 - params.downforceFront)) *
    params.rearGripBias *
    wearGrip.rear;
  const longWork = (force: number, cap: number) =>
    params.tyreWearLongitudinal * force * min(1, force / max(cap, MIN_GRIP));
  const longF = longWork(brakes.front, capF);
  const longR = longWork(brakes.rear + engineDecel + driveForce, capR);
  const perWork = params.tyreWearRate * max(0, wearRate) * trackTyreWear(track) * travel * dt;
  const tyreWear =
    perWork > 0
      ? addWear(
          state.tyreWear,
          (workF + longF) * perWork,
          (workR + longR) * perWork,
          rightShare(params, sideways),
        )
      : state.tyreWear;

  // 3. Move ------------------------------------------------------------------------------
  let vx = forward * cos(heading) + lateral * sin(heading);
  let vy = forward * sin(heading) - lateral * cos(heading);
  let x = state.x + vx * dt;
  let y = state.y + vy * dt;

  // 4. Outer wall (a road course: the barriers on both sides) -----------------------------
  let wallContact = false;
  let wallYawDamp = 1;
  const moved = projectToTrack(track, x, y);
  // Oval: one wall at the outer edge. Road course: a barrier each side (../track/road.ts).
  // A pit lane adds its pit wall and garage wall (prompt 15, ./walls.ts).
  const bounds = wallBounds(track, moved.s, here.lateral, params.halfWidth);
  const wallLimit = bounds.upper;
  const leftLimit = bounds.lower;
  // +1: through the right-hand wall, -1: through the left-hand barrier, 0: clear.
  const wallSide = moved.lateral > wallLimit ? 1 : moved.lateral < leftLimit ? -1 : 0;
  if (wallSide !== 0) {
    wallContact = true;
    // Outward normal = right of the track direction (left for the left-hand barrier).
    const nx = wallSide * sin(moved.heading);
    const ny = -wallSide * cos(moved.heading);
    const penetration = wallSide > 0 ? moved.lateral - wallLimit : leftLimit - moved.lateral;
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
    wallYawDamp = 1 - params.wallAlignFraction;
    forward = vx * cos(heading) + vy * sin(heading);
    lateral = vx * sin(heading) - vy * cos(heading);
  }

  const final = wallContact ? projectToTrack(track, x, y) : moved;
  const surface = surfaceUnder(track, final.s, final.lateral);

  return {
    x,
    y,
    heading,
    speed: clamp(forward, -reverseTopSpeed, topSpeed),
    lateralSpeed: lateral,
    vx,
    vy,
    yawRate: yawRate * wallYawDamp,
    surface,
    wallContact,
    tyreWear,
    brake: reversing ? 0 : brakeLevel,
    reverseHold,
    wheelSlip: reversing
      ? ROLLING
      : {
          front: -lockSlip(brakes.frontUse),
          rear: brakes.rearUse > 0 ? -lockSlip(brakes.rearUse) : wheelspin(traction),
        },
  };
}

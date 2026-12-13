import { degToRad } from "../math/index.js";
import type { CarParams } from "./types.js";

// Placeholder "stock" class (docs/game-design/cars.md). Tune here; the handling tests
// (src/testing/handling.test.ts, targets B1–B5 and H2–H8) and `pnpm bench:handling` measure the
// result. Units: metres, seconds, radians.

// --- Straight-line pace -------------------------------------------------------------
/** Top speed on the racing surface, m/s (≈ 270 km/h). Drag is derived from it. */
export const STOCK_TOP_SPEED = 75;
/** Full-throttle acceleration from standstill, m/s². */
export const STOCK_ACCELERATION = 12;
/**
 * Full-brake deceleration from the tyres, m/s² (drag and rolling resistance come on top).
 * 25 until prompt 16, when braking became grip-limited (`brakeGripRatio`): with the drag's
 * load transfer at top speed (≈ 11 m/s² of drag) 25 locked the light rear, so 22 is what the
 * tyres take with the rear the last to lock (D-A3, D-A4).
 */
export const STOCK_BRAKING = 22;
/**
 * Front share of the brake force (prompt 16). Under full braking the front carries 68%
 * (from rest) to 77% (top speed, where drag adds to the load transfer) of the weight; 0.74
 * keeps both axles short of locking at every speed on clean tarmac.
 */
export const STOCK_BRAKE_BIAS = 0.74;
/** Lengthways grip of the tyres as a multiple of their cornering grip (prompt 16). */
export const STOCK_BRAKE_GRIP_RATIO = 1;
/** Reverse acceleration and top speed (brake held while stopped). */
export const STOCK_REVERSE_ACCELERATION = 6;
export const STOCK_REVERSE_TOP_SPEED = 10;
/**
 * Engine braking per unit of throttle lifted at top speed, m/s² (it scales with speed, so
 * it fades out when slow and a part-throttle car can always pull away, even on grass).
 * Makes a partial lift slow the car noticeably, e.g. to hold the inside lane in a draft
 * (B4).
 */
export const STOCK_ENGINE_BRAKING = 8;
/** Constant rolling resistance, m/s². */
export const STOCK_ROLLING_RESISTANCE = 1;

// --- Cornering ----------------------------------------------------------------------
/**
 * Sideways grip on flat tarmac, m/s² (≈ 2.65 g). With the banking this sets the fastest
 * cornering speed: v = sqrt(grip × radius). On flat ground the proving oval's middle lane
 * (150 m) holds at about 62 m/s, 83% of top speed (B3): banking is what makes it fast.
 */
export const STOCK_LATERAL_GRIP = 26;
/**
 * Share of the extra tyre load in a banked turn that counts as grip (`bankedGrip` in
 * physics.ts; only when turning into the corner, H6). 0.375 gives 43.1 m/s² on 18°
 * banking: top speed (75 m/s) holds every lane of the proving oval flat out with ~10% to
 * spare on the inside (B1), while about 80 m/s in a draft runs wide on the inside lane
 * (needs 44.4) but holds the middle (42.7) and outside (41.0) lanes (B4).
 */
export const STOCK_BANKING_LOAD_FACTOR = 0.375;
/**
 * Cornering drag (prompt 12, targets C1–C5): each axle loses forward speed by this ×
 * |its sideways force| × (slip / peak slip)². Tuned so a turn at the limit at top speed
 * costs a few per cent of top speed by the apex (C2) while a keyboard tap on a straight
 * costs almost nothing (C1).
 */
export const STOCK_CORNER_DRAG = 0.15;
/** Turn rate with full steering at low speed, rad/s. */
export const STOCK_STEERING_RATE = 1.6;
/**
 * Speed at which the steering rate has halved, m/s. Makes full steering gentler at speed
 * for every input device, while keeping enough authority at top speed to reach the grip
 * limit (full lock at 75 m/s ≈ 0.6 rad/s). How fast keys reach full lock (H3) is
 * keyboard-specific and lives in the client.
 * TODO(open-question #37): full lock is only ~1.15× the inside lane's turn rate at top speed
 * since the banking holds 75 m/s (target K2); more lock at speed would change K3 (#34).
 */
export const STOCK_STEERING_FALLOFF_SPEED = 45;
/** Below this speed steering fades out (no turning on the spot), m/s. */
export const STOCK_STEERING_MIN_SPEED = 5;

// --- Two-axle tyre model (prompt 09, ADR 0010; targets S1–S8) -------------------------
/** Distance between the axles, m (the 4.6 m body overhangs both). */
export const STOCK_WHEELBASE = 2.8;
/** Centre of mass halfway between the axles (share of the wheelbase from the front). */
export const STOCK_CG_TO_FRONT = 0.5;
/**
 * Yaw inertia per unit mass, m² (radius of gyration ≈ 1.4 m, about a × b for a car of
 * this size). Sets how quickly a slide builds up and how lazily a spin turns.
 */
export const STOCK_YAW_INERTIA = 2;
/**
 * Slip angle at which a tyre's sideways grip peaks. Small (stiff racing tyres): within the
 * limit the car points along its path (S1, B1: nose within 0.5° of the path at top speed).
 */
export const STOCK_TYRE_PEAK_SLIP = degToRad(1.5);
/** Share of the peak grip a sliding tyre keeps: past the peak the grip falls, so slides grow. */
export const STOCK_TYRE_SLIDE_GRIP = 0.75;
/** The grip falls to the slide level 4 × the peak slip past the peak (7.5° in all). */
export const STOCK_TYRE_SLIDE_FALLOFF = 4;
/**
 * The rear tyres grip 6% more per unit of load than the fronts, so at a steady limit the
 * front runs out first and the car pushes wide (understeer); lifting or braking moves load
 * forward and makes the rear the weaker end (oversteer).
 */
export const STOCK_REAR_GRIP_BIAS = 1.06;
/**
 * Weight share moved to the front per m/s² of deceleration. Lifting at top speed
 * (≈ 20 m/s²) moves 16% of the weight forward: the rear loses a third of its grip.
 */
export const STOCK_LOAD_TRANSFER = 0.008;
/** Mechanical steering lock at the wheels: slides wider than about this cannot be caught. */
export const STOCK_MAX_STEER_ANGLE = degToRad(30);
/** Full rear drive force up to this speed, falling as 1/speed above it, m/s. */
export const STOCK_TRACTION_SPEED = 15;
/**
 * Multiplier on the rigid-body yaw kick an off-centre car contact gives (the point-mass
 * contact model has no tyre scrub or body deformation, so the bare kick is too gentle).
 * Chosen for S6: a hit on the rear quarter spins the car from about 20 m/s closing speed
 * (15 m/s gives a ~20° slide, bump-drafting speeds under 6 m/s a few degrees); a straight
 * push never spins it. 2 spun cars from 15 m/s but turned lap-1 bumps into pile-ups.
 */
export const STOCK_CONTACT_SPIN = 1;

// --- Tyre wear (prompt 12, ./tyres.ts; targets W1–W6) --------------------------------
/**
 * Wear per unit of tyre power (m²/s³ × s): chosen so a normal driver's tyres lose a few per
 * cent of grip over the longest race on offer (W3: 1–3% of lap time), never forcing a stop.
 */
export const STOCK_TYRE_WEAR_RATE = 5e-5;
/** Share of the braking and drive forces that counts as tyre work. */
export const STOCK_TYRE_WEAR_LONGITUDINAL = 0.1;
/**
 * Lateral load transfer: the outside tyre takes 0.5 + this × the sideways acceleration of
 * the work (a heavy car with a high centre of mass: 0.8 at about 37 m/s²).
 */
export const STOCK_TYRE_LATERAL_TRANSFER = 0.008;
/** Grip lost at full wear along the gentle part of the curve. */
export const STOCK_TYRE_WEAR_GRIP_LOSS = 0.4;
/** The cliff: past this wear the grip falls away faster ... */
export const STOCK_TYRE_WEAR_CLIFF = 0.7;
/** ... losing this much more by full wear (as the square of the wear past the cliff). */
export const STOCK_TYRE_WEAR_CLIFF_LOSS = 0.25;

// --- Grass (H7) ---------------------------------------------------------------------
/**
 * Flat-out top speed with the whole car on the grass, m/s (144 km/h, about half the
 * track top speed). Slow enough that cutting or running wide clearly costs time, fast
 * enough to rejoin without a long crawl. Partial grass scales the extra drag.
 */
export const STOCK_GRASS_TOP_SPEED = 40;
/** Constant part of the extra grass drag, m/s² (the speed part is derived). */
export const STOCK_OFF_TRACK_DRAG = 4;
/** Grip multiplier with the whole car on grass. */
export const STOCK_OFF_TRACK_GRIP_FACTOR = 0.5;

// --- Body and wall (H2, H5) ---------------------------------------------------------
/** Half the car's width, m. */
export const STOCK_HALF_WIDTH = 1;
/** Half the car's length, m (the placeholder mesh is 4.6 m long). */
export const STOCK_HALF_LENGTH = 2.3;
/**
 * Speed lost per m/s of speed into the wall, on the first step of a contact only. A 30°
 * hit at 70 m/s (35 m/s into the wall) costs ~35 m/s on top of the hit loss; a 2° brush
 * costs ~2.5 m/s. Hard hits cost far more than brushes (H5).
 */
export const STOCK_WALL_IMPACT_LOSS = 1;
/**
 * Fraction of the along-wall speed lost on the first step of each contact: ~15 m/s for a
 * brush at top speed. This makes "flat out and let the wall catch you" and rattling along
 * the wall slow (H2, H9). Was 0.1 until prompt 09: on the short oval, running into the wall
 * at the end of the straight instead of braking was then faster than a clean lap (#42).
 */
export const STOCK_WALL_HIT_LOSS = 0.2;
/**
 * Friction while leaning on the wall: speed lost per m/s the wall pushes the car back,
 * every contact step. Leaning on the wall through a turn costs ~0.15 × v²/r (≈ 5–6 m/s²
 * at racing speed), so riding the wall is a lot slower than driving the lane (H2).
 */
export const STOCK_WALL_FRICTION = 0.15;
/** Speed-proportional scrape drag along the wall, 1/s. Can never pin a slow car. */
export const STOCK_WALL_SCRAPE_DRAG = 0.03;
/**
 * Fraction of the car-to-wall angle removed per contact step: the car turns parallel to
 * the wall over a few steps (~94% after 4 steps) instead of snapping (H5).
 */
export const STOCK_WALL_ALIGN_FRACTION = 0.5;

// --- Drafting (D1–D4) ---------------------------------------------------------------
/**
 * Air drag removed for a car right behind another. At racing speed drag is ~9–11 m/s², so
 * a close draft frees ~3 m/s² of acceleration: enough to close a 1–2 car-length gap and
 * pull alongside on a 400 m straight (D1).
 */
export const STOCK_DRAFT_STRENGTH = 0.35;
/** The draft reaches this far behind the car's rear, m (about 6 car lengths). */
export const STOCK_DRAFT_LENGTH = 28;
/** Half-width of the draft zone, m: a car offset by a full lane (~6 m) gets nothing. */
export const STOCK_DRAFT_HALF_WIDTH = 2.5;
/** The lead car of a close pair gets this share of the trailing car's gain (D3). */
export const STOCK_DRAFT_LEAD_SHARE = 0.15;
/**
 * Pack draft (#44): every car of a close line of n cars gets this × (1 − 2 / n) less drag:
 * nothing for a pair, 0.02 for a line of 3, 0.03 for 4, approaching 0.06 for a long line.
 */
export const STOCK_DRAFT_PACK_STRENGTH = 0.06;

// --- Car contact (simple bump and push) ----------------------------------------------
/** Little bounce: cars mostly stay together after a nudge. */
export const STOCK_CONTACT_RESTITUTION = 0.2;
/** Speed lost by each car per m/s of closing speed (a hard hit costs both). */
export const STOCK_CONTACT_BUMP_LOSS = 0.15;
/** Two cars rubbing side by side both slow by this much, m/s². */
export const STOCK_CONTACT_RUB_DRAG = 4;

/**
 * Drag coefficient chosen so that, at full throttle on the racing surface, engine
 * acceleration equals rolling resistance plus drag exactly at the top speed.
 */
export function dragForTopSpeed(
  acceleration: number,
  rollingResistance: number,
  topSpeed: number,
): number {
  return (acceleration - rollingResistance) / (topSpeed * topSpeed);
}

/**
 * Speed-proportional grass drag (1/s) chosen so that, flat out with the whole car on the
 * grass, the car settles exactly at `grassTopSpeed`.
 */
export function grassSpeedDragFor(
  acceleration: number,
  rollingResistance: number,
  dragCoefficient: number,
  offTrackDrag: number,
  grassTopSpeed: number,
): number {
  const spare =
    acceleration -
    rollingResistance -
    dragCoefficient * grassTopSpeed * grassTopSpeed -
    offTrackDrag;
  return spare / grassTopSpeed;
}

const STOCK_DRAG = dragForTopSpeed(STOCK_ACCELERATION, STOCK_ROLLING_RESISTANCE, STOCK_TOP_SPEED);

export const STOCK_CAR: CarParams = {
  id: "stock",
  topSpeed: STOCK_TOP_SPEED,
  acceleration: STOCK_ACCELERATION,
  braking: STOCK_BRAKING,
  brakeBias: STOCK_BRAKE_BIAS,
  brakeGripRatio: STOCK_BRAKE_GRIP_RATIO,
  reverseAcceleration: STOCK_REVERSE_ACCELERATION,
  reverseTopSpeed: STOCK_REVERSE_TOP_SPEED,
  engineBraking: STOCK_ENGINE_BRAKING,
  rollingResistance: STOCK_ROLLING_RESISTANCE,
  dragCoefficient: STOCK_DRAG,
  lateralGrip: STOCK_LATERAL_GRIP,
  downforce: 0,
  downforceFront: 0.5,
  bankingLoadFactor: STOCK_BANKING_LOAD_FACTOR,
  cornerDrag: STOCK_CORNER_DRAG,
  tyreWearRate: STOCK_TYRE_WEAR_RATE,
  tyreWearLongitudinal: STOCK_TYRE_WEAR_LONGITUDINAL,
  tyreLateralTransfer: STOCK_TYRE_LATERAL_TRANSFER,
  tyreWearGripLoss: STOCK_TYRE_WEAR_GRIP_LOSS,
  tyreWearCliff: STOCK_TYRE_WEAR_CLIFF,
  tyreWearCliffLoss: STOCK_TYRE_WEAR_CLIFF_LOSS,
  steeringRate: STOCK_STEERING_RATE,
  steeringFalloffSpeed: STOCK_STEERING_FALLOFF_SPEED,
  steeringMinSpeed: STOCK_STEERING_MIN_SPEED,
  wheelbase: STOCK_WHEELBASE,
  cgToFront: STOCK_CG_TO_FRONT,
  yawInertia: STOCK_YAW_INERTIA,
  tyrePeakSlip: STOCK_TYRE_PEAK_SLIP,
  tyreSlideGrip: STOCK_TYRE_SLIDE_GRIP,
  tyreSlideFalloff: STOCK_TYRE_SLIDE_FALLOFF,
  rearGripBias: STOCK_REAR_GRIP_BIAS,
  loadTransfer: STOCK_LOAD_TRANSFER,
  maxSteerAngle: STOCK_MAX_STEER_ANGLE,
  tractionSpeed: STOCK_TRACTION_SPEED,
  contactSpin: STOCK_CONTACT_SPIN,
  offTrackDrag: STOCK_OFF_TRACK_DRAG,
  offTrackSpeedDrag: grassSpeedDragFor(
    STOCK_ACCELERATION,
    STOCK_ROLLING_RESISTANCE,
    STOCK_DRAG,
    STOCK_OFF_TRACK_DRAG,
    STOCK_GRASS_TOP_SPEED,
  ),
  offTrackGripFactor: STOCK_OFF_TRACK_GRIP_FACTOR,
  halfWidth: STOCK_HALF_WIDTH,
  wallImpactLoss: STOCK_WALL_IMPACT_LOSS,
  wallHitLoss: STOCK_WALL_HIT_LOSS,
  wallFriction: STOCK_WALL_FRICTION,
  wallScrapeDrag: STOCK_WALL_SCRAPE_DRAG,
  wallAlignFraction: STOCK_WALL_ALIGN_FRACTION,
  halfLength: STOCK_HALF_LENGTH,
  draftStrength: STOCK_DRAFT_STRENGTH,
  draftLength: STOCK_DRAFT_LENGTH,
  draftHalfWidth: STOCK_DRAFT_HALF_WIDTH,
  draftLeadShare: STOCK_DRAFT_LEAD_SHARE,
  draftPackStrength: STOCK_DRAFT_PACK_STRENGTH,
  contactRestitution: STOCK_CONTACT_RESTITUTION,
  contactBumpLoss: STOCK_CONTACT_BUMP_LOSS,
  contactRubDrag: STOCK_CONTACT_RUB_DRAG,
};

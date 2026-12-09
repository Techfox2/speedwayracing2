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
/** Full-brake deceleration, m/s². */
export const STOCK_BRAKING = 25;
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
/**
 * The car may rotate this much faster than its grip can turn its path; the rest slides
 * (H4). Was 1.25 until prompt 06: with the larger slip cap the nose ran far ahead of the
 * path. 1.1 keeps a small, readable slide past the grip limit (B5).
 */
export const STOCK_SLIDE_YAW_FACTOR = 1.1;
/**
 * Largest angle between the nose and the direction of travel (H4: small, readable slides).
 * B5: past the grip the car understeers with its nose within this of its path. Was 8°.
 */
export const STOCK_MAX_SLIP_ANGLE = degToRad(3);
/**
 * Tyre scrub: forward deceleration per m/s of slide, 1/s. A slide costs speed, so sawing
 * at the wheel is slow, but not so much that running out of grip becomes a sudden brake:
 * a car too fast for its line mostly runs wide (B4). Was 2.
 */
export const STOCK_SLIDE_DRAG = 0.5;
/** Speed lost per m/s² of turn asked for beyond the slide limit, 1/s (understeer). */
export const STOCK_UNDERSTEER_SCRUB = 0.5;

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
 * Fraction of the along-wall speed lost on the first step of each contact: ~7 m/s for a
 * brush at top speed. This makes "flat out and let the wall catch you" and rattling along
 * the wall slow (H2).
 */
export const STOCK_WALL_HIT_LOSS = 0.1;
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
  reverseAcceleration: STOCK_REVERSE_ACCELERATION,
  reverseTopSpeed: STOCK_REVERSE_TOP_SPEED,
  engineBraking: STOCK_ENGINE_BRAKING,
  rollingResistance: STOCK_ROLLING_RESISTANCE,
  dragCoefficient: STOCK_DRAG,
  lateralGrip: STOCK_LATERAL_GRIP,
  bankingLoadFactor: STOCK_BANKING_LOAD_FACTOR,
  steeringRate: STOCK_STEERING_RATE,
  steeringFalloffSpeed: STOCK_STEERING_FALLOFF_SPEED,
  steeringMinSpeed: STOCK_STEERING_MIN_SPEED,
  slideYawFactor: STOCK_SLIDE_YAW_FACTOR,
  maxSlipAngle: STOCK_MAX_SLIP_ANGLE,
  slideDrag: STOCK_SLIDE_DRAG,
  understeerScrub: STOCK_UNDERSTEER_SCRUB,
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
  contactRestitution: STOCK_CONTACT_RESTITUTION,
  contactBumpLoss: STOCK_CONTACT_BUMP_LOSS,
  contactRubDrag: STOCK_CONTACT_RUB_DRAG,
};

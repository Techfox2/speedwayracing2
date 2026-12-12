import { degToRad } from "../math/index.js";
import { dragForTopSpeed, grassSpeedDragFor, STOCK_CAR } from "./stock.js";
import type { CarParams } from "./types.js";

// The SRL Open open-wheel class (prompt 10, docs/game-design/cars.md, targets O1–O8). The
// same two-axle tyre model as the stock car (ADR 0010) plus downforce. Grip-focused: lighter
// and quicker, much harder braking, sharper steering, a smaller draft and costly contact.
// Units: metres, seconds, radians. Values not set here are the stock car's.

// --- Size (owner's decisions, assets/source/models/reference/open-wheel-proportions.md) ---
/** Overall length 5.0 m (half: 2.5), nose tip to rear wing. */
export const OPEN_LENGTH = 5;
/** Overall width 2.0 m across the outside of the front tyres. */
export const OPEN_WIDTH = 2;
/** Height to the top of the roll hoop, m. */
export const OPEN_HEIGHT = 0.97;
/** Distance between the axles, m. */
export const OPEN_WHEELBASE = 3;
/** Front overhang (front axle to nose tip) and rear overhang, m: 0.75 + 3.0 + 1.25 = 5.0. */
export const OPEN_FRONT_OVERHANG = 0.75;
export const OPEN_REAR_OVERHANG = 1.25;
/** Wheel centres from the centreline (front and rear track halves), m. */
export const OPEN_FRONT_TRACK_HALF = 0.82;
export const OPEN_REAR_TRACK_HALF = 0.78;
/** Tyres: diameter and width, m (front narrower than rear). */
export const OPEN_TYRE_DIAMETER = 0.7;
export const OPEN_FRONT_TYRE_WIDTH = 0.34;
export const OPEN_REAR_TYRE_WIDTH = 0.4;

// --- Straight-line pace ---------------------------------------------------------------
/** Top speed, m/s (≈ 310 km/h; the stock car: 75). */
export const OPEN_TOP_SPEED = 86;
/** Full-throttle acceleration from standstill, m/s² (stock: 12). */
export const OPEN_ACCELERATION = 16;
/** Full-brake deceleration, m/s² (stock: 25): carbon brakes and downforce. */
export const OPEN_BRAKING = 50;
/**
 * Prompt 16: the brakes are grip-limited. 50 m/s² is more than the tyres' cornering grip
 * (28 + downforce), so the open car's slicks, downforce and carbon brakes take 2.2 × their
 * cornering grip lengthways (`brakeGripRatio`). With 76% of the force on the front neither
 * axle locks on clean tarmac at any speed, and each keeps a little more than half its
 * sideways grip under full braking (at 0.72 / 2.0 the light rear was nearly locked at low
 * speed, so full brake with a little steering spun the car).
 */
export const OPEN_BRAKE_GRIP_RATIO = 2.2;
export const OPEN_BRAKE_BIAS = 0.76;
/** Engine braking at top speed, m/s² (stock: 8). */
export const OPEN_ENGINE_BRAKING = 10;

// --- Cornering --------------------------------------------------------------------------
/** Mechanical grip on flat tarmac, m/s² (stock: 26): wide slick tyres on a light car. */
export const OPEN_LATERAL_GRIP = 28;
/**
 * Downforce: grip per (m/s)², so `downforce × v²` m/s² at v. 0.0012 adds 8.9 m/s² at top
 * speed (+32% over the tyres alone) and 1.1 at 30 m/s: little help at low speed (O2).
 */
export const OPEN_DOWNFORCE = 0.0012;
/** Share of the downforce on the front axle: slightly rear-biased, stable at speed. */
export const OPEN_DOWNFORCE_FRONT = 0.45;
/**
 * Cornering drag (prompt 12, C5): two thirds of the stock car's (0.15). Downforce presses
 * the wide slicks into the track, so they hold the same turn with less scrub: the open car
 * loses a smaller share of its speed in the same corner and stays faster in the turns.
 */
export const OPEN_CORNER_DRAG = 0.1;
/**
 * Tyre wear (prompt 12): 60% of the stock car's rate per unit of tyre work. The open car
 * does more work per lap (it corners faster, and wear grows with speed), and its slicks are
 * built for the loads downforce puts on them; at 60% its tyres wear about as much as the
 * stock car's over the same race length. Less lateral load transfer (0.006 against 0.008:
 * a low centre of mass between wide-set wheels), so its left and right tyres wear more
 * evenly.
 */
export const OPEN_TYRE_WEAR_RATE = 3e-5;
export const OPEN_TYRE_LATERAL_TRANSFER = 0.006;
/** Sharper steering: more turn rate at low speed and it falls off later (stock 1.6 / 45). */
export const OPEN_STEERING_RATE = 1.8;
export const OPEN_STEERING_FALLOFF_SPEED = 52;
/** Centre of mass a little behind the middle (share of the wheelbase from the front). */
export const OPEN_CG_TO_FRONT = 0.54;
/** Lower centre of mass and a longer wheelbase: less load transfer (stock: 0.008). */
export const OPEN_LOAD_TRANSFER = 0.006;
/** Yaw inertia per mass, m² (stock 2): lighter ends, quicker to rotate. */
export const OPEN_YAW_INERTIA = 2.2;

// --- Draft and contact ------------------------------------------------------------------
/** Weaker and shorter draft (stock: 0.35 over 28 m). */
export const OPEN_DRAFT_STRENGTH = 0.18;
export const OPEN_DRAFT_LENGTH = 20;
/** Narrow car, narrow wake (stock: 2.5). */
export const OPEN_DRAFT_HALF_WIDTH = 2;
export const OPEN_DRAFT_PACK_STRENGTH = 0.03;
/** Costly contact: more speed lost per hit and rub, and easier to spin (stock 0.15 / 4 / 1). */
export const OPEN_CONTACT_BUMP_LOSS = 0.35;
export const OPEN_CONTACT_RUB_DRAG = 10;
export const OPEN_CONTACT_SPIN = 1.5;

const OPEN_DRAG = dragForTopSpeed(OPEN_ACCELERATION, STOCK_CAR.rollingResistance, OPEN_TOP_SPEED);

export const OPEN_CAR: CarParams = {
  ...STOCK_CAR,
  id: "open",
  topSpeed: OPEN_TOP_SPEED,
  acceleration: OPEN_ACCELERATION,
  braking: OPEN_BRAKING,
  brakeBias: OPEN_BRAKE_BIAS,
  brakeGripRatio: OPEN_BRAKE_GRIP_RATIO,
  engineBraking: OPEN_ENGINE_BRAKING,
  dragCoefficient: OPEN_DRAG,
  lateralGrip: OPEN_LATERAL_GRIP,
  downforce: OPEN_DOWNFORCE,
  downforceFront: OPEN_DOWNFORCE_FRONT,
  cornerDrag: OPEN_CORNER_DRAG,
  tyreWearRate: OPEN_TYRE_WEAR_RATE,
  tyreLateralTransfer: OPEN_TYRE_LATERAL_TRANSFER,
  steeringRate: OPEN_STEERING_RATE,
  steeringFalloffSpeed: OPEN_STEERING_FALLOFF_SPEED,
  wheelbase: OPEN_WHEELBASE,
  cgToFront: OPEN_CG_TO_FRONT,
  yawInertia: OPEN_YAW_INERTIA,
  loadTransfer: OPEN_LOAD_TRANSFER,
  maxSteerAngle: degToRad(30),
  contactSpin: OPEN_CONTACT_SPIN,
  offTrackSpeedDrag: grassSpeedDragFor(
    OPEN_ACCELERATION,
    STOCK_CAR.rollingResistance,
    OPEN_DRAG,
    STOCK_CAR.offTrackDrag,
    40,
  ),
  halfWidth: OPEN_WIDTH / 2,
  halfLength: OPEN_LENGTH / 2,
  draftStrength: OPEN_DRAFT_STRENGTH,
  draftLength: OPEN_DRAFT_LENGTH,
  draftHalfWidth: OPEN_DRAFT_HALF_WIDTH,
  draftPackStrength: OPEN_DRAFT_PACK_STRENGTH,
  contactBumpLoss: OPEN_CONTACT_BUMP_LOSS,
  contactRubDrag: OPEN_CONTACT_RUB_DRAG,
};

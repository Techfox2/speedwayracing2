import { degToRad } from "../math/index.js";
import { dragForTopSpeed, grassSpeedDragFor, STOCK_CAR } from "./stock.js";
import type { CarParams } from "./types.js";

// The SRL GT class (prompt 17, docs/game-design/cars.md, targets G1–G6): closed-roof GT race
// cars from four invented makes. The same two-axle tyre model as the other classes
// (ADR 0010) with some downforce. The class sits between the stock car and the open-wheel
// car: less downforce than the open car, strong and stable braking, a moderate draft, and
// contact that costs less than in the open car.
//
// Each make is a `CarParams` set built from its size (assets/source/models/reference/
// gt-proportions.md: the ONLY numbers taken from the reference models), its engine position
// and its own balance-of-performance numbers (`GT_BALANCE`, the one table of them). Values
// not set here are the stock car's. Units: metres, seconds, radians.

/** The four GT makes (one per proportion set A–D of gt-proportions.md). */
export type GtMakeId = "cft" | "brennvik" | "ostvald" | "ilvane";

/** The makes in menu and grid order (sets A, B, C, D). */
export const GT_MAKE_IDS: readonly GtMakeId[] = ["cft", "brennvik", "ostvald", "ilvane"];

/** A make's identity: what the menus, HUD and results show (prompt 17). */
export interface GtMakeInfo {
  readonly id: GtMakeId;
  /** The make's name (invented; checked against real car, motorsport and tuning brands). */
  readonly name: string;
  /** The model's short name. */
  readonly model: string;
  /** Short badge text (the decal atlas draws each make's own badge shape around it). */
  readonly badge: string;
  /** One short strengths line for the make choice. */
  readonly strengths: string;
}

/**
 * The four makes. This is the ONLY place their names appear in code: the menus, HUD, results
 * and decals read them from here, so a rename is one change. Set A's make is the owner's
 * (CFT Racing; open question #64 is its name check); the others were made up in prompt 17.
 * Never say which real car a set of proportions came from.
 */
export const GT_MAKES: Readonly<Record<GtMakeId, GtMakeInfo>> = {
  cft: {
    id: "cft",
    name: "CFT Racing",
    model: "Kelvane",
    badge: "CFT",
    strengths: "Stable at speed",
  },
  brennvik: {
    id: "brennvik",
    name: "Brennvik",
    model: "Fjell",
    badge: "BRV",
    strengths: "Best in medium corners",
  },
  ostvald: {
    id: "ostvald",
    name: "Ostvald",
    model: "Tarn",
    badge: "OST",
    strengths: "Best traction and braking",
  },
  ilvane: {
    id: "ilvane",
    name: "Ilvane",
    model: "Sorrel",
    badge: "ILV",
    strengths: "Agile, quick off the line",
  },
};

/** Where the engine sits: ahead of the cabin, between the axles, or behind the rear axle. */
export type EngineLayout = "front" | "mid" | "rear";

/** A make's size (gt-proportions.md, final dimensions), shared by the physics and the model. */
export interface GtDimensions {
  /** Overall length, nose to tail (the wing inside it), m. */
  readonly length: number;
  /** Overall width across the wheel arches, m. */
  readonly width: number;
  /** Height of the body (roof), m; the wing may stand a little higher (`wingHeight`). */
  readonly height: number;
  /** Height to the top of the rear wing, m. */
  readonly wingHeight: number;
  readonly wheelbase: number;
  /** Front axle to the nose, and rear axle to the tail, m. */
  readonly frontOverhang: number;
  readonly rearOverhang: number;
  /** Wheel centres from the centreline, front and rear, m (half the track). */
  readonly frontTrackHalf: number;
  readonly rearTrackHalf: number;
  /** Tyre diameters, front and rear, m. */
  readonly frontTyreDiameter: number;
  readonly rearTyreDiameter: number;
  /** Tyre widths, front and rear, m (GT race tyres; not in the reference). */
  readonly frontTyreWidth: number;
  readonly rearTyreWidth: number;
  readonly engine: EngineLayout;
}

/**
 * Final dimensions per make (prompt 17). From gt-proportions.md, rounded: length, width,
 * wheelbase, overhangs, track and tyre sizes as measured; set D's height is the class's
 * body height (its reference's 1.65 m included tall add-ons). Each length is exactly front
 * overhang + wheelbase + rear overhang. Tyre widths are ours (GT race tyres, wider at the
 * rear, widest on the rear-engined car).
 */
export const GT_DIMENSIONS: Readonly<Record<GtMakeId, GtDimensions>> = {
  cft: {
    length: 5.03,
    width: 2.06,
    height: 1.3,
    wingHeight: 1.39,
    wheelbase: 2.91,
    frontOverhang: 0.95,
    rearOverhang: 1.17,
    frontTrackHalf: 0.81,
    rearTrackHalf: 0.795,
    frontTyreDiameter: 0.68,
    rearTyreDiameter: 0.72,
    frontTyreWidth: 0.3,
    rearTyreWidth: 0.33,
    engine: "front",
  },
  brennvik: {
    length: 4.74,
    width: 2.08,
    height: 1.27,
    wingHeight: 1.33,
    wheelbase: 2.63,
    frontOverhang: 0.97,
    rearOverhang: 1.14,
    frontTrackHalf: 0.83,
    rearTrackHalf: 0.83,
    frontTyreDiameter: 0.68,
    rearTyreDiameter: 0.71,
    frontTyreWidth: 0.3,
    rearTyreWidth: 0.33,
    engine: "front",
  },
  ostvald: {
    length: 4.79,
    width: 2.06,
    height: 1.24,
    wingHeight: 1.3,
    wheelbase: 2.5,
    frontOverhang: 1.1,
    rearOverhang: 1.19,
    frontTrackHalf: 0.795,
    rearTrackHalf: 0.79,
    frontTyreDiameter: 0.7,
    rearTyreDiameter: 0.7,
    frontTyreWidth: 0.29,
    rearTyreWidth: 0.34,
    engine: "rear",
  },
  ilvane: {
    length: 4.51,
    width: 2.04,
    height: 1.25,
    wingHeight: 1.31,
    wheelbase: 2.67,
    frontOverhang: 1.01,
    rearOverhang: 0.83,
    frontTrackHalf: 0.84,
    rearTrackHalf: 0.85,
    frontTyreDiameter: 0.66,
    rearTyreDiameter: 0.71,
    frontTyreWidth: 0.3,
    rearTyreWidth: 0.33,
    engine: "mid",
  },
};

// --- How the engine position changes the car (prompt 17, "engine position matters") ------
/**
 * Share of the wheelbase from the front axle to the centre of mass (= the rear axle's share
 * of the weight), by engine position. Front-engined GT cars carry the engine behind the
 * front axle and the gearbox at the rear: about even. Mid-engined: 57% on the rear.
 * Rear-engined (behind the rear axle): 61% on the rear.
 */
export const GT_ENGINE_CG_TO_FRONT: Readonly<Record<EngineLayout, number>> = {
  front: 0.49,
  mid: 0.57,
  rear: 0.61,
};
/**
 * Yaw inertia per unit mass (radius of gyration squared) is a × b (the distances from the
 * centre of mass to the axles, as for the stock car) times this factor: weight hanging
 * beyond an axle (a rear engine) makes the car turn more lazily but keeps it turning once it
 * does; weight between the axles (a mid engine) turns quickest.
 */
export const GT_ENGINE_INERTIA_FACTOR: Readonly<Record<EngineLayout, number>> = {
  front: 1.05,
  mid: 0.85,
  rear: 1.2,
};
/**
 * Load transfer per m/s² is the height of the centre of mass over the wheelbase (h / L / g,
 * scaled to the arcade grip like the other classes): `GT_LOAD_TRANSFER_LENGTH` / wheelbase.
 * The short-wheelbase rear-engined car moves the most weight under braking and throttle
 * (lively), the long front-engined car the least (calm).
 */
export const GT_LOAD_TRANSFER_LENGTH = 0.019;

// --- The class's shared values -------------------------------------------------------------
/** Brake grip ratio: GT race tyres and brakes take 1.5× their cornering grip lengthways. */
export const GT_BRAKE_GRIP_RATIO = 1.5;
/** Engine braking at top speed, m/s² (stock 8, open 10). */
export const GT_ENGINE_BRAKING = 9;
/** Cornering drag (prompt 12): between the stock car's 0.15 and the open car's 0.1. */
export const GT_CORNER_DRAG = 0.12;
/** Steering: between the stock car (1.6 / 45) and the open car (1.8 / 52). */
export const GT_STEERING_RATE = 1.7;
export const GT_STEERING_FALLOFF_SPEED = 48;
/** Left/right split of the tyre work (stock 0.008, open 0.006): a low, wide car. */
export const GT_TYRE_LATERAL_TRANSFER = 0.007;
/**
 * Share of the braking and drive forces that counts as tyre work (stock and open 0.1): the
 * GT class's ABS-like, stable braking keeps the tyres from locking, so braking wears them
 * less. With 0.1 the long, calm CFT Racing car wore only 9.6% more sawing at the wheel than
 * driving smoothly on Fernhallow Park (W1 asks for 10%); 0.08 gives 11%.
 */
export const GT_TYRE_WEAR_LONGITUDINAL = 0.08;
/** Draft: moderate (stock 0.35 over 28 m, open 0.18 over 20 m). */
export const GT_DRAFT_STRENGTH = 0.26;
export const GT_DRAFT_LENGTH = 24;
export const GT_DRAFT_HALF_WIDTH = 2.3;
export const GT_DRAFT_PACK_STRENGTH = 0.045;
/** Contact: costs more than the stock car's, less than the open car's (0.15/4/1, 0.35/10/1.5). */
export const GT_CONTACT_BUMP_LOSS = 0.22;
export const GT_CONTACT_RUB_DRAG = 6;
export const GT_CONTACT_SPIN = 1.2;
/** Flat-out top speed on grass, m/s (as the other classes). */
export const GT_GRASS_TOP_SPEED = 40;

/**
 * Balance of performance (prompt 17): each make's own numbers, the ONE table of them. They
 * follow from each car's layout and size and are set so that on every SRL GT track the four
 * makes' best clean laps are within about 1% of each other while each make is best at
 * something (docs/game-design/cars.md, G2 and G3):
 * - CFT Racing (set A, front-engine, long): highest top speed and most downforce (fast
 *   corners), heaviest, so the slowest to accelerate and the longest to brake.
 * - Brennvik (set B, front-engine, compact): most mechanical grip (medium corners), even
 *   balance.
 * - Ostvald (set C, rear-engine): best braking and traction (the rear weight); a lively rear.
 * - Ilvane (set D, mid-engine): best acceleration, quickest to change direction.
 * TODO(open-question #63): balance of performance after playtests.
 */
export interface GtBalance {
  /** Top speed, m/s. */
  readonly topSpeed: number;
  /** Full-throttle acceleration from standstill, m/s². */
  readonly acceleration: number;
  /** Full-brake deceleration from the tyres, m/s². */
  readonly braking: number;
  /** Front share of the brake force. */
  readonly brakeBias: number;
  /** Mechanical grip on flat tarmac, m/s². */
  readonly lateralGrip: number;
  /** Downforce, grip per (m/s)², and its front share. */
  readonly downforce: number;
  readonly downforceFront: number;
  /** Rear grip per unit of load against the front's (> 1: understeer at the limit). */
  readonly rearGripBias: number;
  /** Tyre wear per unit of tyre power. */
  readonly tyreWearRate: number;
}

export const GT_BALANCE: Readonly<Record<GtMakeId, GtBalance>> = {
  cft: {
    topSpeed: 80.6,
    acceleration: 13.6,
    braking: 33,
    brakeBias: 0.76,
    lateralGrip: 27.2,
    downforce: 0.0009,
    downforceFront: 0.44,
    rearGripBias: 1.05,
    tyreWearRate: 4e-5,
  },
  brennvik: {
    topSpeed: 79.9,
    acceleration: 13.6,
    braking: 33,
    brakeBias: 0.78,
    lateralGrip: 28.2,
    downforce: 0.0006,
    downforceFront: 0.45,
    rearGripBias: 1.06,
    tyreWearRate: 4e-5,
  },
  ostvald: {
    topSpeed: 79.9,
    acceleration: 14,
    braking: 36,
    brakeBias: 0.7,
    lateralGrip: 27.9,
    downforce: 0.0007,
    downforceFront: 0.36,
    rearGripBias: 1.06,
    tyreWearRate: 4e-5,
  },
  ilvane: {
    topSpeed: 79.8,
    acceleration: 14.4,
    braking: 33.5,
    brakeBias: 0.71,
    lateralGrip: 28,
    downforce: 0.00062,
    downforceFront: 0.42,
    rearGripBias: 1.06,
    tyreWearRate: 4e-5,
  },
};

/** The car class id of SRL GT (the series id; every make shares it). */
export const GT_CLASS_ID = "gt";

/** A make's `CarParams`: the class values, its size, its engine position and its balance. */
export function gtMakeParams(make: GtMakeId, dim: GtDimensions, bop: GtBalance): CarParams {
  const cgToFront = GT_ENGINE_CG_TO_FRONT[dim.engine];
  const a = cgToFront * dim.wheelbase;
  const b = dim.wheelbase - a;
  const drag = dragForTopSpeed(bop.acceleration, STOCK_CAR.rollingResistance, bop.topSpeed);
  return {
    ...STOCK_CAR,
    id: GT_CLASS_ID,
    make,
    topSpeed: bop.topSpeed,
    acceleration: bop.acceleration,
    braking: bop.braking,
    brakeBias: bop.brakeBias,
    brakeGripRatio: GT_BRAKE_GRIP_RATIO,
    engineBraking: GT_ENGINE_BRAKING,
    dragCoefficient: drag,
    lateralGrip: bop.lateralGrip,
    downforce: bop.downforce,
    downforceFront: bop.downforceFront,
    cornerDrag: GT_CORNER_DRAG,
    tyreWearRate: bop.tyreWearRate,
    tyreWearLongitudinal: GT_TYRE_WEAR_LONGITUDINAL,
    tyreLateralTransfer: GT_TYRE_LATERAL_TRANSFER,
    steeringRate: GT_STEERING_RATE,
    steeringFalloffSpeed: GT_STEERING_FALLOFF_SPEED,
    wheelbase: dim.wheelbase,
    cgToFront,
    yawInertia: GT_ENGINE_INERTIA_FACTOR[dim.engine] * a * b,
    rearGripBias: bop.rearGripBias,
    loadTransfer: GT_LOAD_TRANSFER_LENGTH / dim.wheelbase,
    maxSteerAngle: degToRad(30),
    contactSpin: GT_CONTACT_SPIN,
    offTrackSpeedDrag: grassSpeedDragFor(
      bop.acceleration,
      STOCK_CAR.rollingResistance,
      drag,
      STOCK_CAR.offTrackDrag,
      GT_GRASS_TOP_SPEED,
    ),
    halfWidth: dim.width / 2,
    halfLength: dim.length / 2,
    draftStrength: GT_DRAFT_STRENGTH,
    draftLength: GT_DRAFT_LENGTH,
    draftHalfWidth: GT_DRAFT_HALF_WIDTH,
    draftPackStrength: GT_DRAFT_PACK_STRENGTH,
    contactBumpLoss: GT_CONTACT_BUMP_LOSS,
    contactRubDrag: GT_CONTACT_RUB_DRAG,
  };
}

/** Every make's physics, by make id. */
export const GT_MAKE_PARAMS: Readonly<Record<GtMakeId, CarParams>> = {
  cft: gtMakeParams("cft", GT_DIMENSIONS.cft, GT_BALANCE.cft),
  brennvik: gtMakeParams("brennvik", GT_DIMENSIONS.brennvik, GT_BALANCE.brennvik),
  ostvald: gtMakeParams("ostvald", GT_DIMENSIONS.ostvald, GT_BALANCE.ostvald),
  ilvane: gtMakeParams("ilvane", GT_DIMENSIONS.ilvane, GT_BALANCE.ilvane),
};

/**
 * The GT class's reference car (`CAR_CLASSES.gt`): a race's class parameters where one set
 * is needed for the whole field (the pit lane's timing, the track check's corner table). Each
 * car in a GT race drives its own make (`RaceConfig.makes`); without one it drives this
 * (CFT Racing, the owner's make).
 */
export const GT_CAR: CarParams = GT_MAKE_PARAMS.cft;

/** True if `id` is a GT make. */
export function isGtMake(id: unknown): id is GtMakeId {
  return (GT_MAKE_IDS as readonly unknown[]).includes(id);
}

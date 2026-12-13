/** Player (or AI, later) controls for one physics step. */
export interface CarInput {
  /** -1 = full left, +1 = full right. */
  readonly steer: number;
  /** 0..1 */
  readonly throttle: number;
  /**
   * 0..1. Brakes while the car moves in any direction; reverses only from a standstill, once
   * the brake has been held there for `REVERSE_DELAY` (prompt 16, ./physics.ts).
   */
  readonly brake: number;
  /**
   * The pit service the driver has chosen for its next stop (prompt 15, ../race/pit.ts):
   * four tyres (the default when left out) or the right-side tyres only (ovals).
   */
  readonly pitService?: PitService;
}

/** A pit stop's service: four new tyres, or the two right-side ones (ovals only). */
export type PitService = "four" | "right";

export const NEUTRAL_INPUT: CarInput = { steer: 0, throttle: 0, brake: 0 };

/** Surface under the car. */
export const Surface = {
  Track: 0,
  Grass: 1,
  /** A kerb beside a road course's racing surface (prompt 14). */
  Kerb: 2,
  /** Gravel run-off (prompt 14): slows a car hard. */
  Gravel: 3,
  /** Paved run-off (prompt 14): drives like the track, but is outside the track limits. */
  Runoff: 4,
  /** The paved pit lane, its entry and its exit (prompt 15): drives like the track. */
  Pit: 5,
} as const;
export type Surface = (typeof Surface)[keyof typeof Surface];

/**
 * Wear of the four tyres (prompt 12), each 0 (new) to 1 (worn out). Front-left, front-right,
 * rear-left, rear-right. Part of the car's state, so it is hashed, replayed and re-checked
 * by the server like every other field. Shaped for pit stops later: a stop replaces this
 * record (`fitFreshTyres` in ./tyres.ts), and a tyre choice would add a compound field
 * without changing how wear builds up.
 */
export interface TyreWear {
  readonly fl: number;
  readonly fr: number;
  readonly rl: number;
  readonly rr: number;
}

/** Full simulation state of one car. Plain data, so it can be copied, hashed and sent. */
export interface CarState {
  /** Position in metres (ground plane, x east, y north). */
  readonly x: number;
  readonly y: number;
  /** Radians, counter-clockwise from +x. Always in [-PI, PI). */
  readonly heading: number;
  /** Signed speed along the heading in m/s (negative = reversing). */
  readonly speed: number;
  /**
   * Sideways speed in m/s in the car's own frame (positive = sliding to the car's right).
   * Zero while the tyres grip; non-zero while the car slides (its travel lags its heading).
   */
  readonly lateralSpeed: number;
  /** World velocity in m/s (derived from speed, lateralSpeed and heading). */
  readonly vx: number;
  readonly vy: number;
  /** Turning rate in rad/s applied in the last step (positive = left). */
  readonly yawRate: number;
  readonly surface: Surface;
  /** True if the car touched the outer wall in the last step. */
  readonly wallContact: boolean;
  /** Wear of each tyre (prompt 12); grip falls with it (`wearGripFactor` in ./tyres.ts). */
  readonly tyreWear: TyreWear;
  /**
   * Brake pressure in the last step, 0..1 (prompt 16): the brake input, built up over
   * `BRAKE_RAMP_TIME` and let off over `BRAKE_RELEASE_TIME` (./physics.ts). The brake lights
   * show it.
   */
  readonly brake: number;
  /**
   * Seconds the brake has been held with the car at a standstill (prompt 16), up to
   * `REVERSE_DELAY`: at that value reverse is engaged, and it stays engaged until the car
   * moves forward or the throttle is pressed.
   */
  readonly reverseHold: number;
  /**
   * How each axle's wheels turn against the ground in the last step (prompt 16; visual and
   * tools): 0 = rolling with the ground, −1 = locked by the brakes, above 0 = wheelspin (the
   * rear under full throttle at low speed). See `wheelSlips` in ./physics.ts.
   */
  readonly wheelSlip: WheelSlip;
}

/** Longitudinal slip of the front and rear wheels (`CarState.wheelSlip`). */
export interface WheelSlip {
  readonly front: number;
  readonly rear: number;
}

/** Stats of a car class. All values are SI units (metres, seconds, radians). */
export interface CarParams {
  /** The car class (the series id: "stock", "open", "gt"). */
  readonly id: string;
  /**
   * The make within the class (SRL GT, prompt 17: "cft", "brennvik", "ostvald", "ilvane");
   * left out for a class with one car. Names and tools only: the physics never reads it.
   */
  readonly make?: string;
  /** Top speed on the racing surface, m/s. */
  readonly topSpeed: number;
  /** Full-throttle acceleration from standstill, m/s². */
  readonly acceleration: number;
  /**
   * Full-brake deceleration from the tyres on clean tarmac, m/s² (air drag and rolling
   * resistance come on top; engine braking fades out as the brake goes on). Since prompt 16
   * the tyres must be able to take it: each axle's brake force is capped by its grip
   * (`brakeGripRatio`), so it is less on grass, gravel, kerbs, worn tyres or a light axle.
   */
  readonly braking: number;
  /**
   * Share (0..1) of the brake force on the front axle (prompt 16): set so that under full
   * braking on a straight the rear, light from the load transfer, is the last to lock.
   */
  readonly brakeBias: number;
  /**
   * The tyres' grip lengthways (braking) as a multiple of their sideways grip on the same
   * load (prompt 16): each axle can brake with up to this × its cornering grip. 1 for the
   * stock car; more for the open car's slicks, downforce and carbon brakes.
   */
  readonly brakeGripRatio: number;
  readonly reverseAcceleration: number;
  readonly reverseTopSpeed: number;
  /** Extra deceleration per unit of throttle lifted while moving forward, m/s² (engine braking). */
  readonly engineBraking: number;
  /** Constant deceleration from rolling resistance, m/s². */
  readonly rollingResistance: number;
  /** Air drag: deceleration = dragCoefficient × speed², in 1/m. */
  readonly dragCoefficient: number;
  /** Maximum sideways acceleration on flat tarmac, m/s². */
  readonly lateralGrip: number;
  /**
   * Downforce (prompt 10, ADR 0010): extra grip, m/s² per (m/s)², that grows with the square
   * of speed: `downforce × speed²` is added to the tyres' grip (less on grass, and less in a
   * draft, in proportion to the air the car still gets). 0 for the stock car. Its drag is
   * part of `dragCoefficient`, which is derived from the top speed.
   */
  readonly downforce: number;
  /** Share (0..1) of the downforce on the front axle; the rest is on the rear. */
  readonly downforceFront: number;
  /**
   * Share (0..1) of the extra tyre load from a banked turn that the tyres turn into grip.
   * Banking grip follows the banked-turn formula (`bankedGrip` in physics.ts): the slope
   * carries part of the turn by itself, and the turn presses the car into the slope. With
   * an arcade tyre grip of ~2.6 g the full extra load would make steep banking bottomless,
   * so only this share counts. Only applies when turning towards the low side.
   */
  readonly bankingLoadFactor: number;
  /**
   * Cornering drag (prompt 12): a tyre working sideways drags. Each axle loses forward speed
   * by `cornerDrag × |its sideways force| × (slip / peak slip)²` (slip share capped at 1;
   * past the peak the slide scrub takes over). Small corrections cost almost nothing, a
   * steady turn at the limit costs a steady amount, sawing costs more than one smooth input.
   */
  readonly cornerDrag: number;
  // --- Tyre wear (prompt 12, ./tyres.ts) -------------------------------------------
  /**
   * Wear per unit of tyre work: each axle's tyre power (its drag and scrub forces plus its
   * lengthways work, see `tyreWearLongitudinal`, times the speed, m²/s³) adds
   * `tyreWearRate × power × dt` to the axle's average wear, split left/right by load.
   */
  readonly tyreWearRate: number;
  /**
   * Weight of the lengthways forces in the tyre work: an axle's braking or drive force F
   * counts as `tyreWearLongitudinal × F × (F / its grip)`, so it wears in proportion to the
   * share of the grip it uses, like the cornering drag (0 = braking and drive never wear).
   */
  readonly tyreWearLongitudinal: number;
  /**
   * Lateral load transfer: the outside tyre of an axle carries 0.5 + this × the sideways
   * acceleration (m/s²) of the work, up to `MAX_OUTSIDE_SHARE`. On left-turning ovals the
   * right-side tyres wear faster.
   */
  readonly tyreLateralTransfer: number;
  /** Grip lost at full wear along the gentle part of the curve (0..1). */
  readonly tyreWearGripLoss: number;
  /** Wear (0..1) at which the cliff starts: the grip loss steepens from here. */
  readonly tyreWearCliff: number;
  /** Extra grip lost between the cliff and full wear (0..1), growing as the square. */
  readonly tyreWearCliffLoss: number;
  /** Maximum turning rate at low speed with full steering, rad/s. */
  readonly steeringRate: number;
  /** Speed at which the steering rate has halved, m/s (keeps high-speed steering calm). */
  readonly steeringFalloffSpeed: number;
  /** Below this speed steering fades out (can't turn on the spot), m/s. */
  readonly steeringMinSpeed: number;
  // --- Two-axle tyre model (prompt 09, ADR 0010) -----------------------------------
  /** Distance between the front and rear axles, m. */
  readonly wheelbase: number;
  /** Share (0..1) of the wheelbase from the front axle to the centre of mass. */
  readonly cgToFront: number;
  /**
   * Yaw inertia per unit mass (radius of gyration squared), m². Larger = the car turns
   * and spins more lazily.
   */
  readonly yawInertia: number;
  /** Tyre slip angle (radians) at which an axle's sideways grip peaks. */
  readonly tyrePeakSlip: number;
  /** Share of the peak grip a tyre keeps when it slides far past the peak (0..1). */
  readonly tyreSlideGrip: number;
  /**
   * How far past the peak (in multiples of `tyrePeakSlip`) the grip takes to fall to
   * `tyreSlideGrip`.
   */
  readonly tyreSlideFalloff: number;
  /**
   * Rear grip relative to front grip per unit of load (1 = equal). Above 1 the front runs
   * out first in a steady turn (understeer at the limit); load transfer can still make the
   * rear run out first.
   */
  readonly rearGripBias: number;
  /**
   * Load transfer: share of the car's weight moved to the front per m/s² of deceleration
   * (to the rear per m/s² of acceleration).
   */
  readonly loadTransfer: number;
  /**
   * Largest angle (radians) between the front wheels and the chassis. Slides wider than
   * this cannot be caught (the point of no return).
   */
  readonly maxSteerAngle: number;
  /**
   * Speed (m/s) below which full throttle uses the rear tyres' full drive force; above it
   * the drive force falls as speed⁻¹ (constant power). Drive force shares the rear tyres'
   * grip with cornering (power oversteer at low speed).
   */
  readonly tractionSpeed: number;
  /**
   * Yaw response to car contact: share of the full rigid-body yaw kick an off-centre hit
   * gives (0 = contact never turns a car).
   */
  readonly contactSpin: number;
  /** Extra constant deceleration with the whole car on grass, m/s². */
  readonly offTrackDrag: number;
  /** Extra speed-proportional deceleration with the whole car on grass, 1/s. */
  readonly offTrackSpeedDrag: number;
  /** Grip multiplier with the whole car on grass (0..1). */
  readonly offTrackGripFactor: number;
  /** Half the car's width, m (used for wall contact, partial grass and car contact). */
  readonly halfWidth: number;
  /** Half the car's length, m (car contact and the draft zone). */
  readonly halfLength: number;
  /** Extra speed lost per m/s of speed into the wall on impact (0 = none). */
  readonly wallImpactLoss: number;
  /**
   * Fraction of the along-wall speed lost on the first step of each wall contact, so even
   * a brush costs something and rattling along the wall costs more than one clean touch.
   */
  readonly wallHitLoss: number;
  /**
   * Friction against the wall: speed lost per m/s the wall pushes the car back, on every
   * contact step. Leaning on the wall through a turn (letting it supply the cornering
   * force) therefore costs in proportion to how hard the car leans on it.
   */
  readonly wallFriction: number;
  /**
   * Speed-proportional deceleration while scraping along the wall, 1/s. Proportional so
   * it costs a lot at racing speed but can never pin a slow car against the wall.
   */
  readonly wallScrapeDrag: number;
  /**
   * Fraction of the angle between car and wall removed per step of wall contact
   * (1 = snap parallel at once; smaller = turns parallel over several steps).
   */
  readonly wallAlignFraction: number;
  // --- Several cars (prompt 03) ----------------------------------------------------
  /** Largest air-drag reduction for a car right behind another (0..1, e.g. 0.3 = 30% less drag). */
  readonly draftStrength: number;
  /** Length of the draft zone behind a car, measured from its rear, m. */
  readonly draftLength: number;
  /** Half-width of the draft zone at its widest, m; the effect fades to 0 at the edge. */
  readonly draftHalfWidth: number;
  /** Drag reduction for the LEAD car of a close pair, as a fraction of the trailing car's. */
  readonly draftLeadShare: number;
  /**
   * Extra drag reduction for every car of a long drafting line (pack draft, ./draft.ts):
   * this × (1 − 2 / cars in the line), so nothing for a pair and more, with diminishing
   * returns, for each extra car.
   */
  readonly draftPackStrength: number;
  /** Fraction of the closing speed bounced back when cars hit (0 = no bounce, 1 = elastic). */
  readonly contactRestitution: number;
  /** Extra speed each car loses per m/s of closing speed in a hit. */
  readonly contactBumpLoss: number;
  /** Deceleration of each of two cars rubbing side by side, m/s². */
  readonly contactRubDrag: number;
}

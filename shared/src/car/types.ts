/** Player (or AI, later) controls for one physics step. */
export interface CarInput {
  /** -1 = full left, +1 = full right. */
  readonly steer: number;
  /** 0..1 */
  readonly throttle: number;
  /** 0..1. When stopped, holding brake reverses. */
  readonly brake: number;
}

export const NEUTRAL_INPUT: CarInput = { steer: 0, throttle: 0, brake: 0 };

/** Surface under the car. */
export const Surface = {
  Track: 0,
  Grass: 1,
} as const;
export type Surface = (typeof Surface)[keyof typeof Surface];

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
}

/** Stats of a car class. All values are SI units (metres, seconds, radians). */
export interface CarParams {
  readonly id: string;
  /** Top speed on the racing surface, m/s. */
  readonly topSpeed: number;
  /** Full-throttle acceleration from standstill, m/s². */
  readonly acceleration: number;
  /** Full-brake deceleration, m/s². */
  readonly braking: number;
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
   * Share (0..1) of the extra tyre load from a banked turn that the tyres turn into grip.
   * Banking grip follows the banked-turn formula (`bankedGrip` in physics.ts): the slope
   * carries part of the turn by itself, and the turn presses the car into the slope. With
   * an arcade tyre grip of ~2.6 g the full extra load would make steep banking bottomless,
   * so only this share counts. Only applies when turning towards the low side.
   */
  readonly bankingLoadFactor: number;
  /** Maximum turning rate at low speed with full steering, rad/s. */
  readonly steeringRate: number;
  /** Speed at which the steering rate has halved, m/s (keeps high-speed steering calm). */
  readonly steeringFalloffSpeed: number;
  /** Below this speed steering fades out (can't turn on the spot), m/s. */
  readonly steeringMinSpeed: number;
  /**
   * How far the car may rotate beyond what the grip can follow, as a multiple of the grip
   * limit (1 = never slides, 1.3 = may rotate 30% faster than it can turn its path).
   * The difference builds up as a slide, up to `maxSlipAngle`.
   */
  readonly slideYawFactor: number;
  /**
   * Largest angle (radians) between the nose and the direction of travel. Once a slide
   * reaches it the nose cannot turn further in than the path does (understeer): asking
   * for more turn only scrubs speed.
   */
  readonly maxSlipAngle: number;
  /** Forward deceleration per m/s of sideways slide, 1/s (tyre scrub: sliding costs speed). */
  readonly slideDrag: number;
  /** Speed lost per m/s² of turn asked for beyond the slide limit, 1/s (understeer). */
  readonly understeerScrub: number;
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
  /** Fraction of the closing speed bounced back when cars hit (0 = no bounce, 1 = elastic). */
  readonly contactRestitution: number;
  /** Extra speed each car loses per m/s of closing speed in a hit. */
  readonly contactBumpLoss: number;
  /** Deceleration of each of two cars rubbing side by side, m/s². */
  readonly contactRubDrag: number;
}

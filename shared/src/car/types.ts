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
  /** World velocity in m/s. */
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
  /** Constant deceleration from rolling resistance, m/s². */
  readonly rollingResistance: number;
  /** Air drag: deceleration = dragCoefficient × speed², in 1/m. */
  readonly dragCoefficient: number;
  /** Maximum sideways acceleration on flat tarmac, m/s². */
  readonly lateralGrip: number;
  /** Extra sideways grip per unit of sin(banking angle), m/s². */
  readonly bankingGripGain: number;
  /** Maximum turning rate at low speed with full steering, rad/s. */
  readonly steeringRate: number;
  /** Speed at which the steering rate has halved, m/s (keeps high-speed steering calm). */
  readonly steeringFalloffSpeed: number;
  /** Below this speed steering fades out (can't turn on the spot), m/s. */
  readonly steeringMinSpeed: number;
  /** Speed lost per m/s² of sideways acceleration asked for beyond the grip limit, 1/s. */
  readonly understeerScrub: number;
  /** Extra constant deceleration on grass, m/s². */
  readonly offTrackDrag: number;
  /** Extra speed-proportional deceleration on grass, 1/s. */
  readonly offTrackSpeedDrag: number;
  /** Grip multiplier on grass (0..1). */
  readonly offTrackGripFactor: number;
  /** Half the car's width, m (used for wall contact). */
  readonly halfWidth: number;
  /** Extra slide speed lost per m/s of speed into the wall on impact (0 = none, 1 = all). */
  readonly wallImpactLoss: number;
  /** Deceleration while scraping along the wall, m/s². */
  readonly wallScrapeDeceleration: number;
}

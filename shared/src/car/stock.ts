import type { CarParams } from "./types.js";

// Placeholder "stock" class (docs/game-design/cars.md). Tune here; tests read these values.
export const STOCK_TOP_SPEED = 75; // m/s ≈ 270 km/h
export const STOCK_ACCELERATION = 12;
export const STOCK_BRAKING = 25;
export const STOCK_REVERSE_ACCELERATION = 6;
export const STOCK_REVERSE_TOP_SPEED = 10;
export const STOCK_ROLLING_RESISTANCE = 1;
export const STOCK_LATERAL_GRIP = 22;
export const STOCK_BANKING_GRIP_GAIN = 25;
export const STOCK_STEERING_RATE = 1.6;
export const STOCK_STEERING_FALLOFF_SPEED = 30;
export const STOCK_STEERING_MIN_SPEED = 5;
export const STOCK_UNDERSTEER_SCRUB = 0.5;
export const STOCK_OFF_TRACK_DRAG = 4;
export const STOCK_OFF_TRACK_SPEED_DRAG = 0.3;
export const STOCK_OFF_TRACK_GRIP_FACTOR = 0.5;
export const STOCK_HALF_WIDTH = 1;
export const STOCK_WALL_IMPACT_LOSS = 0.5;
export const STOCK_WALL_SCRAPE_DECELERATION = 6;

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

export const STOCK_CAR: CarParams = {
  id: "stock",
  topSpeed: STOCK_TOP_SPEED,
  acceleration: STOCK_ACCELERATION,
  braking: STOCK_BRAKING,
  reverseAcceleration: STOCK_REVERSE_ACCELERATION,
  reverseTopSpeed: STOCK_REVERSE_TOP_SPEED,
  rollingResistance: STOCK_ROLLING_RESISTANCE,
  dragCoefficient: dragForTopSpeed(STOCK_ACCELERATION, STOCK_ROLLING_RESISTANCE, STOCK_TOP_SPEED),
  lateralGrip: STOCK_LATERAL_GRIP,
  bankingGripGain: STOCK_BANKING_GRIP_GAIN,
  steeringRate: STOCK_STEERING_RATE,
  steeringFalloffSpeed: STOCK_STEERING_FALLOFF_SPEED,
  steeringMinSpeed: STOCK_STEERING_MIN_SPEED,
  understeerScrub: STOCK_UNDERSTEER_SCRUB,
  offTrackDrag: STOCK_OFF_TRACK_DRAG,
  offTrackSpeedDrag: STOCK_OFF_TRACK_SPEED_DRAG,
  offTrackGripFactor: STOCK_OFF_TRACK_GRIP_FACTOR,
  halfWidth: STOCK_HALF_WIDTH,
  wallImpactLoss: STOCK_WALL_IMPACT_LOSS,
  wallScrapeDeceleration: STOCK_WALL_SCRAPE_DECELERATION,
};

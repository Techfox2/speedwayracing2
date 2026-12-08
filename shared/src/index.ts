// Public API of @game/shared. Pure TypeScript: no DOM, no Node APIs, no I/O.

export { stepCar } from "./car/physics.js";
export { createCarState } from "./car/state.js";
export { dragForTopSpeed, STOCK_CAR } from "./car/stock.js";
export type { CarInput, CarParams, CarState } from "./car/types.js";
export { NEUTRAL_INPUT, Surface } from "./car/types.js";
export { GAME_NAME } from "./game-info.js";
export { hashCarState } from "./sim/hash.js";
export { simulate } from "./sim/simulate.js";
export { FIXED_DT, STEPS_PER_SECOND } from "./sim/timestep.js";
export { PROVING_OVAL } from "./track/proving-oval.js";
export {
  bankingAt,
  buildTrack,
  distanceAlongTrack,
  isOnTrack,
  poseAt,
  projectToTrack,
  startLineCrossing,
  surfaceHeight,
} from "./track/track.js";
export type {
  BuiltSegment,
  Pose,
  Track,
  TrackDef,
  TrackProjection,
  TrackSegmentDef,
} from "./track/types.js";

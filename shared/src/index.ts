// Public API of @game/shared. Pure TypeScript: no DOM, no Node APIs, no I/O.

export { grassFraction, stepCar } from "./car/physics.js";
export { createCarState } from "./car/state.js";
export { dragForTopSpeed, grassSpeedDragFor, STOCK_CAR } from "./car/stock.js";
export type { CarInput, CarParams, CarState } from "./car/types.js";
export { NEUTRAL_INPUT, Surface } from "./car/types.js";
export { GAME_NAME } from "./game-info.js";
export type { LapCount, RaceConfig } from "./race/config.js";
export {
  CAR_CLASSES,
  DEFAULT_LAP_COUNT,
  DEFAULT_RACE_CONFIG,
  isLapCount,
  LAP_COUNT_CHOICES,
  resolveRaceConfig,
  TRACKS,
} from "./race/config.js";
export type { LapProgress, LapRecord, TrackPoint } from "./race/laps.js";
export {
  CHECKPOINT_GATE_MARGIN,
  gateCrossing,
  isWrongWay,
  lapDistance,
  updateLapProgress,
  WRONG_WAY_SPEED,
  WRONG_WAY_STEPS,
} from "./race/laps.js";
export type {
  LapResult,
  PositionEntry,
  RaceCar,
  RacePhase,
  RaceResult,
  RaceState,
} from "./race/race.js";
export {
  COUNTDOWN_SECONDS,
  COUNTDOWN_STEPS,
  carWrongWay,
  countdownValue,
  createRace,
  currentLapSeconds,
  positionEntries,
  racePositions,
  raceResults,
  raceSeconds,
  stepRace,
} from "./race/race.js";
export { simulateRace } from "./race/simulate-race.js";
export { hashCarState } from "./sim/hash.js";
export { simulate } from "./sim/simulate.js";
export { FIXED_DT, STEPS_PER_SECOND } from "./sim/timestep.js";
export { PROVING_OVAL } from "./track/proving-oval.js";
export {
  bankingAt,
  buildTrack,
  curvatureAt,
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

// Public API of @game/shared. Pure TypeScript: no DOM, no Node APIs, no I/O.

export type { AiCarView, AiMemory, AiMistake, AiMode } from "./ai/driver.js";
export { aiStep, createAiMemory, laneOffsets } from "./ai/driver.js";
export { deriveSeed, nextRandom, Random } from "./ai/random.js";
export type { AiDifficulty, AiSkill } from "./ai/skill.js";
export { AI_DIFFICULTIES, AI_SKILLS } from "./ai/skill.js";
export type { Contact } from "./car/contact.js";
export { CONTACT_TOUCH_MARGIN, resolveContacts } from "./car/contact.js";
export type { DraftState } from "./car/draft.js";
export { computeDrafts, draftAmount } from "./car/draft.js";
export {
  availableGrip,
  bankedGrip,
  fullLockYawRate,
  GRAVITY,
  grassFraction,
  stepCar,
} from "./car/physics.js";
export { createCarState } from "./car/state.js";
export { dragForTopSpeed, grassSpeedDragFor, STOCK_CAR } from "./car/stock.js";
export type { CarInput, CarParams, CarState } from "./car/types.js";
export { NEUTRAL_INPUT, Surface } from "./car/types.js";
export { GAME_NAME } from "./game-info.js";
export type { SeriesId, SeriesInfo } from "./league.js";
export { LEAGUE, SERIES } from "./league.js";
export type { LapCount, OpponentCount, RaceConfig } from "./race/config.js";
export {
  CAR_CLASSES,
  carCount,
  DEFAULT_AI_DIFFICULTY,
  DEFAULT_LAP_COUNT,
  DEFAULT_OPPONENT_COUNT,
  DEFAULT_PLAYER_GRID_SLOT,
  DEFAULT_RACE_CONFIG,
  isLapCount,
  isOpponentCount,
  LAP_COUNT_CHOICES,
  OPPONENT_COUNT_CHOICES,
  playerSlot,
  resolveRaceConfig,
  SOLO_RACE_CONFIG,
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
  Driver,
  DriverSpec,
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
  defaultDrivers,
  positionEntries,
  racePositions,
  raceResults,
  raceSeconds,
  stepRace,
} from "./race/race.js";
export { simulateRace } from "./race/simulate-race.js";
export { hashCarState, hashCarStates } from "./sim/hash.js";
export { simulate } from "./sim/simulate.js";
export { FIXED_DT, STEPS_PER_SECOND } from "./sim/timestep.js";
export { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "./track/proving-oval.js";
export {
  bankingAt,
  bankingEase,
  buildTrack,
  curvatureAt,
  distanceAlongTrack,
  isOnTrack,
  poseAt,
  projectToTrack,
  type SurfacePose,
  startLineCrossing,
  surfaceBankAt,
  surfaceHeight,
  surfacePose,
} from "./track/track.js";
export type {
  BuiltSegment,
  Pose,
  Track,
  TrackDef,
  TrackProjection,
  TrackSegmentDef,
} from "./track/types.js";

// Public API of @game/shared. Pure TypeScript: no DOM, no Node APIs, no I/O.

export type { AiCarView, AiMemory, AiMistake, AiMode, AiPitOrder } from "./ai/driver.js";
export { aiStep, createAiMemory, laneOffsets } from "./ai/driver.js";
export type { PitCarView } from "./ai/pit-driver.js";
export {
  pitApproachLateral,
  pitDriveInput,
  pitTargetLateral,
  usesPitPlan,
} from "./ai/pit-driver.js";
export type { PitDecisionInput } from "./ai/pit-strategy.js";
export {
  aiPitDecision,
  type PitPlanCosts,
  pitPlanCosts,
  WEAR_LAP_COST,
} from "./ai/pit-strategy.js";
export {
  LINE_EDGE_MARGIN,
  lineCornerSpeed,
  lineCurvatureAt,
  lineLateral,
  lineOffsetAt,
  racingLine,
} from "./ai/racing-line.js";
export { deriveSeed, nextRandom, Random } from "./ai/random.js";
export type { AiDifficulty, AiSkill } from "./ai/skill.js";
export { AI_DIFFICULTIES, AI_SKILLS } from "./ai/skill.js";
export type { Contact } from "./car/contact.js";
export { CONTACT_TOUCH_MARGIN, paramsOf, resolveContacts } from "./car/contact.js";
export type { DraftState } from "./car/draft.js";
export { computeDrafts, draftAmount } from "./car/draft.js";
export * from "./car/gt.js";
export * from "./car/open.js";
export type { BrakeForces } from "./car/physics.js";
export {
  availableGrip,
  axleSlipAngles,
  BRAKE_RAMP_TIME,
  BRAKE_RELEASE_TIME,
  bankedGrip,
  brakeForces,
  cornerDrag,
  downforceGrip,
  fullLockAngle,
  fullLockYawRate,
  GRAVITY,
  grassFraction,
  gripTurnSpeed,
  limitDecel,
  longitudinalDecel,
  maxTurnDecel,
  REVERSE_DELAY,
  STANDSTILL_SPEED,
  steeringLimitSpeed,
  stepCar,
  trackTyreWear,
  tyreGrip,
} from "./car/physics.js";
export { plannedSpeed } from "./car/speed-plan.js";
export { createCarState } from "./car/state.js";
export { dragForTopSpeed, grassSpeedDragFor, STOCK_CAR } from "./car/stock.js";
export type {
  CarInput,
  CarParams,
  CarState,
  PitService,
  TyreWear,
  WheelSlip,
} from "./car/types.js";
export { NEUTRAL_INPUT, Surface } from "./car/types.js";
export {
  addWear,
  axleWearGrip,
  carWearGrip,
  FRESH_TYRES,
  fitFreshRightTyres,
  fitFreshTyres,
  MAX_OUTSIDE_SHARE,
  meanWear,
  rightShare,
  wearGripFactor,
} from "./car/tyres.js";
export type { RoundEntry, RoundResult, StandingsRow } from "./championship/points.js";
export {
  championshipStandings,
  FASTEST_LAP_BONUS,
  fastestLapEntrant,
  POINTS_BY_POSITION,
  positionPoints,
  roundPoints,
} from "./championship/points.js";
export type {
  Calendar,
  CalendarRound,
  ChampionshipEntrant,
  RoundSetup,
  Season,
  SlotResult,
} from "./championship/season.js";
export {
  CALENDARS,
  CHAMPIONSHIP_DRIVERS,
  calendarOf,
  calendarProblems,
  createSeason,
  DEFAULT_PLAYER_MAKE,
  gridOrder,
  isSeasonOver,
  makeStandings,
  nextRound,
  PLAYER_CAR_NUMBER,
  PLAYER_ENTRANT_ID,
  parseSeason,
  recordRound,
  resolveRound,
  roundSetup,
  seasonEntrants,
  seasonKey,
  seasonStandings,
  serializeSeason,
  slotResults,
} from "./championship/season.js";
export { GAME_NAME, GAME_VERSION } from "./game-info.js";
export type { SeriesId, SeriesInfo } from "./league.js";
export { LEAGUE, SERIES } from "./league.js";
export * from "./progress/award.js";
export * from "./progress/challenges.js";
export * from "./progress/cosmetics.js";
export * from "./progress/personal-bests.js";
export * from "./progress/profile.js";
export * from "./progress/race-tally.js";
export * from "./progress/xp.js";
export type { LapCount, OpponentCount, RaceConfig } from "./race/config.js";
export {
  CAR_CLASSES,
  carCount,
  carParamsFor,
  DEFAULT_AI_DIFFICULTY,
  DEFAULT_LAP_COUNT,
  DEFAULT_OPPONENT_COUNT,
  DEFAULT_PLAYER_GRID_SLOT,
  DEFAULT_RACE_CONFIG,
  DEFAULT_TYRE_WEAR,
  DEFAULT_TYRE_WEAR_CHOICE,
  defaultLapCount,
  gtGridMakes,
  hostsCarClass,
  isLapCount,
  isOpponentCount,
  lapChoices,
  lapsFor,
  MAX_TYRE_WEAR,
  OPPONENT_COUNT_CHOICES,
  playerSlot,
  resolveRaceConfig,
  SOLO_RACE_CONFIG,
  TRACK_DATA,
  TRACK_LIST,
  TRACKS,
  TYRE_WEAR_CHOICE_IDS,
  TYRE_WEAR_CHOICES,
  type TyreWearChoice,
  tyreWearFor,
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
export type { PitCarState, PitPhase } from "./race/pit.js";
export {
  applyPitService,
  assistDistance,
  assistInput,
  estimatedPitLoss,
  limitedInput,
  limiterActive,
  NO_PIT,
  PIT_SERVICE_SECONDS,
  pitInput,
  pitServiceFor,
  rightSideServiceAllowed,
  serviceSecondsLeft,
  updatePit,
} from "./race/pit.js";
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
  retireCar,
  stepRace,
} from "./race/race.js";
export { simulateRace } from "./race/simulate-race.js";
export * from "./race/time-trial.js";
export type { TrackLimitState } from "./race/track-limits.js";
export {
  beyondTrackLimits,
  NO_TRACK_LIMITS,
  TRACK_LIMIT_MIN_CUT,
  TRACK_LIMIT_PENALTY_SECONDS,
  TRACK_LIMIT_WARNINGS_PER_PENALTY,
  trackLimitPenaltySeconds,
  updateTrackLimits,
} from "./race/track-limits.js";
export { hashCarState, hashCarStates } from "./sim/hash.js";
export { simulate } from "./sim/simulate.js";
export { FIXED_DT, STEPS_PER_SECOND } from "./sim/timestep.js";
export {
  BRINECLIFF_SPEEDWAY,
  BRINECLIFF_SPEEDWAY_DATA,
  BRINECLIFF_SPEEDWAY_LAYOUT,
} from "./track/brinecliff-speedway.js";
export type {
  BuiltGeometry,
  BuiltTrackSpec,
  ClosingReport,
  PieceLayout,
  TrackGeometrySpec,
} from "./track/builder.js";
export {
  buildTrackDef,
  buildTrackSpec,
  CLOSE_TOLERANCE,
  TrackSpecError,
} from "./track/builder.js";
export {
  COPPERBECK_RIDGE,
  COPPERBECK_RIDGE_DATA,
  COPPERBECK_RIDGE_LAYOUT,
} from "./track/copperbeck-ridge.js";
export { DUSTVALE_BOWL, DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT } from "./track/dustvale-bowl.js";
export {
  FERNHALLOW_PARK,
  FERNHALLOW_PARK_DATA,
  FERNHALLOW_PARK_LAYOUT,
} from "./track/fernhallow-park.js";
export {
  LARKMOOR_SUPERSPEEDWAY,
  LARKMOOR_SUPERSPEEDWAY_DATA,
  LARKMOOR_SUPERSPEEDWAY_LAYOUT,
} from "./track/larkmoor-superspeedway.js";
export type { Bend, OvalKinkSpec, OvalLayout, OvalSpec, OvalTurnSpec } from "./track/oval.js";
export {
  bendsOf,
  layoutCheckpoints,
  MAJOR_TURN_ANGLE,
  ovalCheckpoints,
  ovalTrack,
} from "./track/oval.js";
export { ovalTemplatePieces } from "./track/oval-template.js";
export { expandPieces } from "./track/pieces.js";
export type { PitLayout, PitSection } from "./track/pit.js";
export {
  inPitLane,
  inSpeedLimitZone,
  OVAL_GANTRY_INFIELD,
  OVAL_GANTRY_OUTER,
  onPitSurface,
  ovalGantryLegs,
  PIT_BOX_LEAD,
  PIT_BOX_TRAIL,
  PIT_BOX_WALL_GAP,
  PIT_DEFAULTS,
  PIT_FAST_LANE_GAP,
  PIT_TURN_IN_CLEARANCE,
  pitBox,
  pitBoxRowLateral,
  pitD,
  pitFastLaneLateral,
  pitLayout,
  pitPavedBand,
  pitProblems,
  pitS,
  pitSection,
  pitTurnIn,
  pitU,
  pitWallBounds,
} from "./track/pit.js";
export { PORT_VELLAMY, PORT_VELLAMY_DATA, PORT_VELLAMY_LAYOUT } from "./track/port-vellamy.js";
export { PROVING_OVAL, PROVING_OVAL_DATA, PROVING_OVAL_LAYOUT } from "./track/proving-oval.js";
export type { RoadSurface, Side } from "./track/road.js";
export {
  barrierAt,
  barrierLateral,
  elevationAt,
  elevationSlopeAt,
  GRAVEL_DRAG_SHARE,
  GRAVEL_GRIP_SHARE,
  halfWidthAt,
  KERB_DRAG_SHARE,
  KERB_GRIP_SHARE,
  kerbAt,
  roadContact,
  roadProblems,
  roadSideAt,
  roadSurfaceAt,
  START_GANTRY_CLEARANCE,
  startGantrySpan,
  widthAt,
} from "./track/road.js";
export type {
  CheckpointSpec,
  LapChoices,
  OvalTemplateSpec,
  PieceSpec,
  PitLaneSpec,
  RoadPieceFields,
  RoadSpec,
  RunoffSpec,
  StraightPiece,
  TrackSpec,
  TurnPiece,
} from "./track/spec.js";
export {
  BRINECLIFF_SPEEDWAY_SPEC,
  COPPERBECK_RIDGE_SPEC,
  DUSTVALE_BOWL_SPEC,
  FERNHALLOW_PARK_SPEC,
  LARKMOOR_SUPERSPEEDWAY_SPEC,
  PORT_VELLAMY_SPEC,
  PROVING_OVAL_SPEC,
  TRACK_SPECS,
} from "./track/specs/index.js";
export type { TemplateKind } from "./track/templates.js";
export { TRACK_TEMPLATES } from "./track/templates.js";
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
  traceSegments,
} from "./track/track.js";
export type {
  BuiltSegment,
  PitLaneDef,
  Pose,
  RoadDef,
  RoadKnot,
  RoadSide,
  RoadSpan,
  RunoffSurface,
  SceneryKind,
  Track,
  TrackAiTuning,
  TrackData,
  TrackDef,
  TrackProjection,
  TrackSegmentDef,
  TrackType,
  VenueEnvironment,
  VenueTheme,
} from "./track/types.js";

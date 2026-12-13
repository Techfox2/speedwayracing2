/**
 * Test-only helpers (`@game/shared/testing`): the automatic test driver and the spin
 * scenarios, for the client's keyboard and gamepad handling tests (S4, S7, K1–K4), and the
 * track checks for the dev-only track editor (prompt 14 part 3). Never
 * import this from game code: it is not game AI and not part of the game's rules.
 */

export { benchDriverFor, benchTrafficInput } from "./ai-bench.js";
export * from "./driver.js";
// Braking and steering-response measurements (prompt 16), for the benches and traces.
export { brakingDistance, steerResponse } from "./driving-bench.js";
// The pit-stop test driver (prompt 15), for the e2e autopilot's pit stop.
export { PIT_DRIVER_APPROACH, pitStopDriverInput } from "./pit-bench.js";
export * from "./spin-bench.js";
// The track editor's live checks (prompt 14 part 3): dev tools only, like the rest.
export {
  checkShape,
  type PitSummary,
  pitIssues,
  pitSummary,
  type RoadSummary,
  roadSummary,
  type ShapeIssue,
} from "./track-check.js";

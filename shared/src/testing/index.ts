/**
 * Test-only helpers (`@game/shared/testing`): the automatic test driver and the spin
 * scenarios, for the client's keyboard and gamepad handling tests (S4, S7, K1–K4), and the
 * track checks for the dev-only track editor (prompt 14 part 3). Never
 * import this from game code: it is not game AI and not part of the game's rules.
 */
export * from "./driver.js";
export * from "./spin-bench.js";
// The track editor's live checks (prompt 14 part 3): dev tools only, like the rest.
export { checkShape, type RoadSummary, roadSummary, type ShapeIssue } from "./track-check.js";

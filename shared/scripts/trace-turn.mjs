// Prints a trace through turn 1 of the proving oval for a driver flat out on each lane
// (prompt 06): speed, banking, the grip the line needs against the grip available, the
// slip angle (nose against direction of travel) and the distance from the lane, every
// 10 m from 100 m before the turn (the start of the spiral) to the turn's apex. The car
// starts at the beginning of the front straight on its lane, at top speed by default.
// Run from the repo root with `pnpm trace:turn` (builds @game/shared first). Optional
// arguments: a start speed in m/s and a drag factor (`pnpm trace:turn 80 0.879`: a draft
// that holds 80 m/s).
import {
  availableGrip,
  buildTrack,
  createCarState,
  curvatureAt,
  PROVING_OVAL,
  PROVING_OVAL_LAYOUT,
  projectToTrack,
  STOCK_CAR,
  stepCar,
  surfaceBankAt,
} from "../dist/index.js";
import { driverInput, LANE_OFFSET, laneSetup } from "../dist/testing/driver.js";

const track = buildTrack(PROVING_OVAL);
const params = STOCK_CAR;
const DEG = 180 / Math.PI;
const { turn1Start, turn1ArcStart, turn1Apex } = PROVING_OVAL_LAYOUT;
const startSpeed = Number(process.argv[2] ?? params.topSpeed);
const dragFactor = Number(process.argv[3] ?? 1);
const FROM = turn1Start - 100;
/** The front straight starts this far before the line (it is split in two at the line). */
const START = track.length - turn1Start;

console.log(
  `Turn 1 trace: spiral ${turn1Start}–${turn1ArcStart} m, arc from ${turn1ArcStart} m, apex ${turn1Apex.toFixed(0)} m.`,
);
console.log(
  `Start: ${startSpeed} m/s at the beginning of the front straight, drag factor ${dragFactor}, full throttle, steering only.`,
);
for (const lane of ["inside", "centre", "outside"]) {
  const lateral = LANE_OFFSET[lane];
  const setup = laneSetup(lane, { kind: "flat" });
  let state = { ...createCarState(track, START, lateral), speed: startSpeed };
  let next = FROM;
  let prevTravel = Math.atan2(state.vy, state.vx);
  const rows = [];
  for (let i = 0; i < 60 * 30 && next <= turn1Apex + 1e-6; i++) {
    state = stepCar(state, driverInput(state, track, setup), params, track, dragFactor);
    const p = projectToTrack(track, state.x, state.y);
    const travel = Math.atan2(state.vy, state.vx);
    const v = Math.hypot(state.vx, state.vy);
    const turnRate = Math.atan2(Math.sin(travel - prevTravel), Math.cos(travel - prevTravel)) * 60;
    prevTravel = travel;
    if (p.s < next || p.s > START) continue;
    const k = curvatureAt(track, p.s);
    const laneCurvature = k / (1 + k * lateral);
    const bank = surfaceBankAt(track, p.s, p.lateral);
    const intoCorner = state.yawRate > 0 ? Math.max(0, Math.cos(state.heading - p.heading)) : 0;
    rows.push({
      "m from turn": Math.round(next - turn1Start),
      "km/h": (v * 3.6).toFixed(1),
      "bank°": (bank * DEG).toFixed(1),
      "need m/s²": (v * v * laneCurvature).toFixed(1),
      "grip m/s²": availableGrip(params, bank, intoCorner, 0).toFixed(1),
      "used m/s²": (v * turnRate).toFixed(1),
      "slip°": (Math.atan2(state.lateralSpeed, Math.abs(state.speed)) * DEG).toFixed(2),
      "off lane m": (p.lateral - lateral).toFixed(2),
      wall: state.wallContact ? "yes" : "",
    });
    next += 10;
  }
  console.log(`\n${lane} lane (lateral ${lateral} m):`);
  console.table(rows);
}

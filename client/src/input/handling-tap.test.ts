import {
  buildTrack,
  type CarState,
  createCarState,
  FIXED_DT,
  PROVING_OVAL,
  projectToTrack,
  STEPS_PER_SECOND,
  STOCK_CAR,
  stepCar,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { digitalToCarInput, KEYBOARD_STEERING, type SteeringSmoothing } from "./steering.js";

const track = buildTrack(PROVING_OVAL);

/** Distance before the start line where the tap starts (on the front straight). */
const TAP_START_BEFORE_LINE = 150;
const TAP_STEPS = STEPS_PER_SECOND / 2; // 0.5 s key press
const MEASURE_STEPS = STEPS_PER_SECOND; // measure 1.0 s after the key went down

function atTopSpeed(): CarState {
  const s = createCarState(track, track.length - TAP_START_BEFORE_LINE);
  const v = STOCK_CAR.topSpeed;
  return { ...s, speed: v, vx: v * Math.cos(s.heading), vy: v * Math.sin(s.heading) };
}

/**
 * H3 (docs/game-design/cars.md): a 0.5 s keyboard tap at top speed on a straight moves
 * the car sideways by about one lane (3–5 m), measured 1.0 s after the key goes down
 * (0.5 s after release), and the car stays on the track.
 */
function keyboardTapLateralShift(smoothing: SteeringSmoothing = KEYBOARD_STEERING): {
  shift: number;
  onTrack: boolean;
} {
  let state = atTopSpeed();
  const startLateral = projectToTrack(track, state.x, state.y).lateral;
  let steer = 0;
  let onTrack = true;
  for (let i = 0; i < MEASURE_STEPS; i++) {
    const controls = { left: false, right: i < TAP_STEPS, throttle: true, brake: false };
    const input = digitalToCarInput(controls, steer, FIXED_DT, state.speed, smoothing);
    steer = input.steer;
    state = stepCar(state, input, STOCK_CAR, track);
    onTrack &&= Math.abs(projectToTrack(track, state.x, state.y).lateral) <= track.halfWidth;
  }
  return { shift: projectToTrack(track, state.x, state.y).lateral - startLateral, onTrack };
}

describe("H3 – keyboard tap at top speed", () => {
  it("moves the car about one lane sideways and keeps it on the track", () => {
    const { shift, onTrack } = keyboardTapLateralShift();
    expect(onTrack).toBe(true);
    expect(shift).toBeGreaterThanOrEqual(3);
    expect(shift).toBeLessThanOrEqual(5);
  });
});

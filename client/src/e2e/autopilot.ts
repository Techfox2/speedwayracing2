/**
 * Scripted driver for end-to-end tests only. Loaded only in the e2e build
 * (`vite build --mode e2e`, see e2e/hooks.ts); the normal production build does not contain it.
 * Pure pursuit along the inside lane, flat out: since prompt 06 the banking holds top speed
 * on every lane (target B1), so it never lifts.
 */
import { type CarInput, type CarState, poseAt, projectToTrack, type Track } from "@game/shared";
import type { InputSource } from "../input/input-source.js";

/** Default lateral target: the inside lane. */
const LANE = -6;
const MIN_LOOKAHEAD = 12;
const LOOKAHEAD_SECONDS = 0.45;
const STEER_GAIN = 5;

export function autopilotInput(car: CarState, track: Track, lane = LANE): CarInput {
  const speed = Math.abs(car.speed);
  const here = projectToTrack(track, car.x, car.y);
  const ahead = poseAt(track, here.s + Math.max(MIN_LOOKAHEAD, speed * LOOKAHEAD_SECONDS));
  const tx = ahead.x + Math.sin(ahead.heading) * lane;
  const ty = ahead.y - Math.cos(ahead.heading) * lane;
  let error = Math.atan2(ty - car.y, tx - car.x) - car.heading;
  error = Math.atan2(Math.sin(error), Math.cos(error));
  return { steer: Math.max(-1, Math.min(1, -STEER_GAIN * error)), throttle: 1, brake: 0 };
}

/** An InputSource that drives the car while `enabled` is true. */
export function createAutopilot(
  car: () => CarState | undefined,
  track: Track,
): InputSource & { enabled: boolean; lane: number } {
  return {
    enabled: false,
    lane: LANE,
    sample() {
      const state = car();
      if (!this.enabled || state === undefined) return { steer: 0, throttle: 0, brake: 0 };
      return autopilotInput(state, track, this.lane);
    },
    consumeActions: () => new Set(),
    releaseAll() {},
    dispose() {},
  };
}

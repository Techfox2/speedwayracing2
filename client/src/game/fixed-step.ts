import { FIXED_DT } from "@game/shared";

/** Longest frame gap (seconds) the loop catches up on; anything longer is dropped. */
export const MAX_FRAME_SECONDS = 0.25;

export interface ClockAdvance {
  /** Physics steps to run this frame. */
  readonly steps: number;
  /** Time left over, carried to the next frame (always < FIXED_DT). */
  readonly accumulator: number;
  /** How far between the previous and current physics state to draw (0..1). */
  readonly alpha: number;
  /** Seconds that were thrown away because the frame gap was too long. */
  readonly dropped: number;
}

/**
 * Fixed-timestep accumulator: physics advances in whole FIXED_DT steps while rendering
 * runs at the display rate. Large gaps (tab switch, debugger) are clamped so the game
 * never runs hundreds of steps at once.
 */
export function advanceClock(
  accumulator: number,
  frameSeconds: number,
  dt: number = FIXED_DT,
  maxFrameSeconds: number = MAX_FRAME_SECONDS,
): ClockAdvance {
  const safeFrame = Number.isFinite(frameSeconds) ? Math.max(0, frameSeconds) : 0;
  const used = Math.min(safeFrame, maxFrameSeconds);
  let acc = accumulator + used;
  let steps = 0;
  while (acc >= dt) {
    acc -= dt;
    steps++;
  }
  return { steps, accumulator: acc, alpha: acc / dt, dropped: safeFrame - used };
}

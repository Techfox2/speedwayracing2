/**
 * The frame-rate cap (prompt 20 part B, the PC app's Display settings): draws at most so many
 * frames a second by skipping animation frames. The race runs on its fixed physics step
 * whatever the frame rate (./fixed-step.ts), so a cap changes only how often the picture is
 * drawn, never the handling.
 *
 * - A number (30, 60, 120, 144): at most that many frames a second.
 * - "display": as fast as the display refreshes. With vsync on (the default) that is every
 *   animation frame; with vsync off the browser engine draws as fast as it can, so the cap is
 *   the display's refresh rate.
 * - "unlimited": every animation frame (with vsync off in the PC app, as many as the PC can).
 */
export type FrameCap = 30 | 60 | 120 | 144 | "display" | "unlimited";

export const FRAME_CAPS: readonly FrameCap[] = [30, 60, 120, 144, "display", "unlimited"];

export const FRAME_CAP_LABELS: Readonly<Record<string, string>> = {
  "30": "30",
  "60": "60",
  "120": "120",
  "144": "144",
  display: "Display",
  unlimited: "No cap",
};

/**
 * Milliseconds between frames for a cap, or 0 for no limit. `displayHz` is the display's
 * refresh rate when the engine is not held to it already (vsync off in the PC app), else 0.
 */
export function frameInterval(cap: FrameCap, displayHz: number): number {
  if (cap === "unlimited") return 0;
  if (cap === "display") return displayHz > 0 ? 1000 / displayHz : 0;
  return 1000 / cap;
}

/**
 * Decides, for each animation frame, whether to draw it. A frame is drawn once at least the
 * interval has passed since the last one drawn, less a small slack (animation frames do not
 * arrive exactly on time: at 60 Hz a 30 fps cap must draw every second frame, not every third).
 * The schedule keeps its rhythm (the next frame is due an interval after the last one was due,
 * not after it was drawn), and starts afresh after a long gap (a hidden window, a hitch).
 */
export class FrameLimiter {
  private interval = 0;
  private due = Number.NEGATIVE_INFINITY;

  set(cap: FrameCap, displayHz: number): void {
    this.interval = frameInterval(cap, displayHz);
    this.due = Number.NEGATIVE_INFINITY;
  }

  /** True if the frame at `now` (ms) should be drawn. */
  shouldDraw(now: number): boolean {
    if (this.interval <= 0) return true;
    const slack = Math.min(2, this.interval * 0.15);
    if (now < this.due - slack) return false;
    // Behind by more than one interval: start the rhythm again from this frame.
    this.due = now - this.due > this.interval ? now + this.interval : this.due + this.interval;
    return true;
  }
}

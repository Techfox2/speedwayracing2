import { describe, expect, it } from "vitest";
import { FRAME_CAPS, FrameLimiter, frameInterval } from "./frame-cap.js";

/** Animation frames every `ms` for `seconds`, with a little jitter: how many are drawn. */
function drawn(limiter: FrameLimiter, ms: number, seconds = 2): number {
  let count = 0;
  const frames = Math.round((seconds * 1000) / ms);
  for (let i = 0; i < frames; i++) {
    const jitter = ((i * 7919) % 11) / 10 - 0.5; // ±0.5 ms
    if (limiter.shouldDraw(1000 + i * ms + jitter)) count++;
  }
  return count / seconds;
}

describe("frame-rate cap (prompt 20 part B)", () => {
  it("offers the caps the prompt asks for", () => {
    expect(FRAME_CAPS).toEqual([30, 60, 120, 144, "display", "unlimited"]);
  });

  it("gives the interval for each cap", () => {
    expect(frameInterval(30, 0)).toBeCloseTo(33.33, 1);
    expect(frameInterval(144, 60)).toBeCloseTo(6.94, 1);
    expect(frameInterval("unlimited", 144)).toBe(0);
    // "Display": every frame when the engine is held to the display (vsync on) ...
    expect(frameInterval("display", 0)).toBe(0);
    // ... the display's rate when it is not (vsync off in the PC app).
    expect(frameInterval("display", 120)).toBeCloseTo(8.33, 1);
  });

  it("draws every second frame for 30 on a 60 Hz display", () => {
    const limiter = new FrameLimiter();
    limiter.set(30, 0);
    expect(drawn(limiter, 1000 / 60)).toBeCloseTo(30, 0);
  });

  it("holds 60 on a 144 Hz display and 144 with frames as fast as possible", () => {
    const at60 = new FrameLimiter();
    at60.set(60, 0);
    const rate = drawn(at60, 1000 / 144);
    expect(rate).toBeGreaterThan(55);
    expect(rate).toBeLessThanOrEqual(61);
    const at144 = new FrameLimiter();
    at144.set(144, 0);
    const fast = drawn(at144, 1);
    expect(fast).toBeGreaterThan(138);
    expect(fast).toBeLessThanOrEqual(145);
  });

  it("draws every frame with no cap, or with a cap above the display's rate", () => {
    const none = new FrameLimiter();
    none.set("unlimited", 0);
    expect(drawn(none, 1000 / 60)).toBeCloseTo(60, 0);
    const above = new FrameLimiter();
    above.set(144, 0);
    expect(drawn(above, 1000 / 60)).toBeCloseTo(60, 0);
  });

  it("starts afresh after a long gap instead of drawing a burst", () => {
    const limiter = new FrameLimiter();
    limiter.set(30, 0);
    expect(limiter.shouldDraw(0)).toBe(true);
    expect(limiter.shouldDraw(5000)).toBe(true);
    expect(limiter.shouldDraw(5016)).toBe(false);
    expect(limiter.shouldDraw(5033)).toBe(true);
  });
});

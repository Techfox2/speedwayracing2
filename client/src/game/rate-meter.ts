/** Counts events per second over a sliding one-second window (FPS, physics steps/s). */
export class RateMeter {
  private count = 0;
  private windowStart: number | undefined;
  rate = 0;

  constructor(private readonly windowMs = 1000) {}

  /** Records `events` events at time `nowMs`. */
  tick(nowMs: number, events = 1): void {
    if (this.windowStart === undefined) this.windowStart = nowMs;
    this.count += events;
    const elapsed = nowMs - this.windowStart;
    if (elapsed >= this.windowMs) {
      this.rate = (this.count * 1000) / elapsed;
      this.count = 0;
      this.windowStart = nowMs;
    }
  }
}

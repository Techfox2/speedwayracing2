import type { StandingRow } from "../game/standings.js";

/** The gaps in the standings change at most this often, s: a tenth that jumps can't be read. */
export const GAP_REFRESH_SECONDS = 1;

/**
 * The live standings with gaps that hold still (prompt 22): every gap stands for a second,
 * then all change together. A new order shows at once, with its gaps.
 */
export class SteadyGaps {
  private shown: readonly StandingRow[] = [];
  private order = "";
  private at = 0;

  rows(live: readonly StandingRow[], now: number): readonly StandingRow[] {
    const order = live.map((r) => r.carId).join(" ");
    if (order === this.order && now >= this.at && now - this.at < GAP_REFRESH_SECONDS)
      return this.shown;
    this.order = order;
    this.at = now;
    this.shown = live;
    return live;
  }
}

/**
 * Drafting (slipstream), docs/game-design/cars.md. Pure. A car close behind another and
 * roughly in line with it gets less air drag. The zone is a box behind the lead car's rear:
 * the effect is strongest right behind it and fades smoothly to nothing at the far end and
 * at the sides. The lead car of a close pair gets a much smaller reduction too, so a line of
 * drafting cars is faster than a car alone (D3).
 */
import { abs, clamp, cos, max, sin } from "../math/index.js";
import { paramsOf } from "./contact.js";
import type { CarParams, CarState } from "./types.js";

/** Cars slower than this make no useful wake, m/s. */
const MIN_DRAFT_SPEED = 10;

function smooth(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * How much `behind` is in the draft of `ahead`, 0..1. `aheadParams` (prompt 17: SRL GT's makes
 * differ in length) is the lead car's: its length and its wake; by default the same as the
 * trailing car's.
 */
export function draftAmount(
  behind: CarState,
  ahead: CarState,
  params: CarParams,
  aheadParams: CarParams = params,
): number {
  if (ahead.speed < MIN_DRAFT_SPEED || behind.speed < MIN_DRAFT_SPEED) return 0;
  const fx = cos(ahead.heading);
  const fy = sin(ahead.heading);
  const dx = behind.x - ahead.x;
  const dy = behind.y - ahead.y;
  // Gap from the lead car's rear to the trailing car's front, and sideways offset.
  const gap = -(dx * fx + dy * fy) - (params.halfLength + aheadParams.halfLength);
  const side = dx * fy - dy * fx;
  const length = aheadParams.draftLength;
  if (gap < 0 || gap > length) return 0;
  const inLine = max(0, cos(behind.heading - ahead.heading));
  return smooth(1 - gap / length) * smooth(1 - abs(side) / aheadParams.draftHalfWidth) * inLine;
}

export interface DraftState {
  /** Per car: how much it is drafting another car, 0..1 (shown in the HUD). */
  readonly amount: readonly number[];
  /** Per car: drag multiplier for its next physics step (1 = no effect). */
  readonly dragFactor: readonly number[];
}

/**
 * Draft amounts and drag factors for every car. `active[i]` false = car i is ignored.
 *
 * Pack draft (open question #44): every car of a close line also gets
 * `draftPackStrength` × (1 − 2 / n) less drag, where n is the length of its line counted
 * through the draft links ahead of and behind it (each link weighted by its draft amount).
 * A line of 2 gets nothing extra (so D3 is unchanged), a line of 3 a third of it, a line of
 * 4 half of it: each extra car adds a little, with diminishing returns, and the leader gains
 * too, so a longer line laps faster.
 */
export function computeDrafts(
  cars: readonly CarState[],
  params: CarParams | readonly CarParams[],
  active: readonly boolean[] = cars.map(() => true),
): DraftState {
  const n = cars.length;
  const trailing = new Array<number>(n).fill(0);
  const leading = new Array<number>(n).fill(0);
  /** The car each car drafts (strongest), and the car drafting it most closely. */
  const ahead = new Array<number>(n).fill(-1);
  const behind = new Array<number>(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const back = cars[i] as CarState;
    if (!active[i]) continue;
    for (let j = 0; j < n; j++) {
      const front = cars[j] as CarState;
      if (i === j || !active[j]) continue;
      const a = draftAmount(back, front, paramsOf(params, i), paramsOf(params, j));
      if (a > (trailing[i] ?? 0)) {
        trailing[i] = a;
        ahead[i] = j;
      }
      if (a > (leading[j] ?? 0)) {
        leading[j] = a;
        behind[j] = i;
      }
    }
  }
  // Length of each car's line through the draft links (a link counts its draft amount).
  const chain = (start: number, next: readonly number[], amount: (from: number) => number) => {
    let total = 0;
    let weight = 1;
    let at = start;
    for (let k = 0; k < n; k++) {
      const to = next[at] ?? -1;
      if (to < 0 || to === start) break;
      weight *= amount(at);
      total += weight;
      at = to;
    }
    return total;
  };
  const dragFactor = trailing.map((t, i) => {
    const p = paramsOf(params, i);
    const lead = (leading[i] ?? 0) * p.draftLeadShare;
    const lineLength =
      1 +
      chain(i, ahead, (from) => trailing[from] ?? 0) +
      chain(i, behind, (from) => leading[from] ?? 0);
    const pack = p.draftPackStrength * max(0, 1 - 2 / lineLength);
    return 1 - p.draftStrength * clamp(t + lead, 0, 1) - pack;
  });
  return { amount: trailing, dragFactor };
}

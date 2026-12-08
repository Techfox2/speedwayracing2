/**
 * Drafting (slipstream), docs/game-design/cars.md. Pure. A car close behind another and
 * roughly in line with it gets less air drag. The zone is a box behind the lead car's rear:
 * the effect is strongest right behind it and fades smoothly to nothing at the far end and
 * at the sides. The lead car of a close pair gets a much smaller reduction too, so a line of
 * drafting cars is faster than a car alone (D3).
 */
import { abs, clamp, cos, max, sin } from "../math/index.js";
import type { CarParams, CarState } from "./types.js";

/** Cars slower than this make no useful wake, m/s. */
const MIN_DRAFT_SPEED = 10;

function smooth(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** How much `behind` is in the draft of `ahead`, 0..1. */
export function draftAmount(behind: CarState, ahead: CarState, params: CarParams): number {
  if (ahead.speed < MIN_DRAFT_SPEED || behind.speed < MIN_DRAFT_SPEED) return 0;
  const fx = cos(ahead.heading);
  const fy = sin(ahead.heading);
  const dx = behind.x - ahead.x;
  const dy = behind.y - ahead.y;
  // Gap from the lead car's rear to the trailing car's front, and sideways offset.
  const gap = -(dx * fx + dy * fy) - 2 * params.halfLength;
  const side = dx * fy - dy * fx;
  if (gap < 0 || gap > params.draftLength) return 0;
  const inLine = max(0, cos(behind.heading - ahead.heading));
  return (
    smooth(1 - gap / params.draftLength) * smooth(1 - abs(side) / params.draftHalfWidth) * inLine
  );
}

export interface DraftState {
  /** Per car: how much it is drafting another car, 0..1 (shown in the HUD). */
  readonly amount: readonly number[];
  /** Per car: drag multiplier for its next physics step (1 = no effect). */
  readonly dragFactor: readonly number[];
}

/** Draft amounts and drag factors for every car. `active[i]` false = car i is ignored. */
export function computeDrafts(
  cars: readonly CarState[],
  params: CarParams,
  active: readonly boolean[] = cars.map(() => true),
): DraftState {
  const n = cars.length;
  const trailing = new Array<number>(n).fill(0);
  const leading = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const behind = cars[i] as CarState;
    if (!active[i]) continue;
    for (let j = 0; j < n; j++) {
      const ahead = cars[j] as CarState;
      if (i === j || !active[j]) continue;
      const a = draftAmount(behind, ahead, params);
      if (a > (trailing[i] ?? 0)) trailing[i] = a;
      if (a > (leading[j] ?? 0)) leading[j] = a;
    }
  }
  const dragFactor = trailing.map((t, i) => {
    const lead = (leading[i] ?? 0) * params.draftLeadShare;
    return 1 - params.draftStrength * clamp(t + lead, 0, 1);
  });
  return { amount: trailing, dragFactor };
}

/**
 * Braking plan for drivers (the AI and the test drivers): the fastest speed at which a car
 * can be now and still slow to every corner speed ahead, braking at `decel` on the straights
 * but less where the line already turns, since braking in a turn shares the rear tyres'
 * grip with cornering (`maxTurnDecel`). Pure.
 */
import { max, min, sqrt } from "../math/index.js";
import { maxTurnDecel } from "./physics.js";
import type { CarParams } from "./types.js";

/**
 * Highest speed (m/s) a car may have now. `limitAt(d)` is the speed at which the line `d`
 * metres ahead uses all the grip (infinite on a straight), `use` the share of it the driver
 * takes in the turns, `decel` its braking on the straight (m/s²) and `margin` the share of
 * `maxTurnDecel` it uses while turning. Looks `distance` metres ahead in `step` m steps,
 * working backwards from the far end.
 */
export function plannedSpeed(
  params: CarParams,
  limitAt: (d: number) => number,
  use: number,
  decel: number,
  margin: number,
  distance: number,
  step: number,
): number {
  let allowed = Number.POSITIVE_INFINITY;
  for (let d = distance; d >= 0; d -= step) {
    const limit = limitAt(d);
    if (allowed !== Number.POSITIVE_INFINITY) {
      // Braking from here to the next point: less of it where this point already turns.
      const share = limit === Number.POSITIVE_INFINITY ? 0 : (min(allowed, limit) / limit) ** 2;
      const braking = max(0, min(decel, maxTurnDecel(params, share) * margin));
      allowed = sqrt(allowed * allowed + 2 * braking * step);
    }
    allowed = min(allowed, limit * use);
  }
  return allowed;
}

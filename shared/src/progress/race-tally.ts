/**
 * What a race adds up for XP and stats (prompt 21 part A): the player's overtakes, laps led
 * and distance driven. Counted from the race states alone, step by step, so a server that
 * re-runs the race from its inputs (`simulateRace`) counts the same. It reads the race and
 * never changes it: the physics and race rules are untouched.
 */
import { abs } from "../math/index.js";
import { positionEntries, type RaceState, racePositions } from "../race/race.js";
import { FIXED_DT } from "../sim/timestep.js";
import type { Track } from "../track/types.js";

export interface RaceTally {
  /** Cars the player has overtaken (each car counts once per race). */
  readonly overtakes: number;
  /** Grid slots of the cars counted in `overtakes`. */
  readonly passed: readonly number[];
  /** Laps the player completed while leading the race at the line. */
  readonly lapsLed: number;
  /** Metres the player's car drove while racing (until its flag). */
  readonly distance: number;
  /** Pit stops for right-side (two-tyre) service (prompt 21 part C, for a challenge). */
  readonly twoTyreStops: number;
}

export const EMPTY_TALLY: RaceTally = {
  overtakes: 0,
  passed: [],
  lapsLed: 0,
  distance: 0,
  twoTyreStops: 0,
};

/**
 * The tally after one race step, from the states before and after it. An overtake is the
 * player moving from behind a car to ahead of it in the race order while both still race;
 * each car counts once, so a pass, a re-pass and a pass again is one overtake. A lap led is a
 * lap the player completes in first place.
 */
export function updateRaceTally(
  tally: RaceTally,
  before: RaceState,
  after: RaceState,
  track: Track,
  slot: number,
): RaceTally {
  const was = before.cars[slot];
  const now = after.cars[slot];
  if (!was || !now || after.phase === "countdown" || was.finished) return tally;
  const distance = tally.distance + abs(now.car.speed) * FIXED_DT;
  let { overtakes, passed, lapsLed } = tally;
  const stopped = now.pit.stops > was.pit.stops && now.pit.service === "right";
  const twoTyreStops = tally.twoTyreStops + (stopped ? 1 : 0);
  if (after.cars.length > 1) {
    const prev = racePositions(positionEntries(before, track));
    const next = racePositions(positionEntries(after, track));
    const me0 = prev[slot] ?? 0;
    const me1 = next[slot] ?? 0;
    after.cars.forEach((other, i) => {
      if (i === slot || other.finished || passed.includes(i)) return;
      if ((prev[i] ?? 0) < me0 && (next[i] ?? 0) > me1) {
        passed = [...passed, i];
        overtakes++;
      }
    });
    const crossed = now.progress.lapsCompleted > was.progress.lapsCompleted;
    if (crossed && me1 === 1) lapsLed++;
  }
  return { overtakes, passed, lapsLed, distance, twoTyreStops };
}

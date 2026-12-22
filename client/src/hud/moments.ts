/**
 * The race's moments (prompt 22 part E): a gained place, the race's fastest lap, the last lap
 * and the finish each get a short callout. One at a time, in the order they happened; the
 * finish pushes everything else aside. Pure: no DOM (the HUD draws `current`).
 */
import { formatLapTime, ordinal } from "./format.js";

export interface Moment {
  readonly kind: "place" | "fastest" | "last-lap" | "finish";
  /** Large words. */
  readonly title: string;
  /** One short line under them. */
  readonly text: string;
}

/** What the moments look at each frame of a race. */
export interface MomentFrame {
  /** Seconds since the start (0 during the countdown). */
  readonly raceSeconds: number;
  readonly position: number;
  readonly cars: number;
  /** Lap being driven, 1..laps. */
  readonly lap: number;
  readonly laps: number;
  readonly lastLap: number | undefined;
  readonly lastLapValid: boolean;
  /** The player's best lap is the best of the race. */
  readonly holdsFastestLap: boolean;
  readonly finished: boolean;
  /** Name of the driver right behind the player: the one just passed. */
  readonly behind: string | undefined;
}

/** A callout stays this long, s (the finish until the results). */
export const MOMENT_SECONDS = 2.4;
/** A new place counts once it is held this long, s: side by side, it can change every frame. */
export const PLACE_HOLD_SECONDS = 1;
/** Places in the scramble off the grid are not called out before this race time, s. */
const PLACE_AFTER = 4;

export class RaceMoments {
  private queue: Moment[] = [];
  private left = 0;
  private place = 0;
  private candidate = 0;
  private held = 0;
  private lap = 1;
  private done = false;

  get current(): Moment | undefined {
    return this.queue[0];
  }

  /** A new race. */
  reset(): void {
    this.queue = [];
    this.left = 0;
    this.place = 0;
    this.candidate = 0;
    this.held = 0;
    this.lap = 1;
    this.done = false;
  }

  /** The player waves the callout away. */
  skip(): void {
    if (this.queue[0]?.kind !== "finish") this.next();
  }

  /** One frame of `dt` s. */
  update(f: MomentFrame, dt: number): Moment | undefined {
    if (this.queue.length > 0 && this.queue[0]?.kind !== "finish") {
      this.left -= dt;
      if (this.left <= 0) this.next();
    }
    if (this.done) return this.current;
    if (f.finished) {
      this.done = true;
      this.queue = [
        {
          kind: "finish",
          title: f.position === 1 ? "You win!" : "Finish",
          text: f.position === 1 ? "First across the line" : `${ordinal(f.position)} of ${f.cars}`,
        },
      ];
      return this.current;
    }
    if (f.lap !== this.lap) {
      this.lap = f.lap;
      if (f.lap === f.laps)
        this.add({ kind: "last-lap", title: "Last lap", text: `P${f.position}` });
      // Lap 1 is a standing start: whoever leads it has the "fastest" lap of the race.
      if (f.lap > 2 && f.holdsFastestLap && f.lastLapValid && f.lastLap !== undefined)
        this.add({ kind: "fastest", title: "Fastest lap", text: formatLapTime(f.lastLap) });
    }
    this.watchPlace(f, dt);
    return this.current;
  }

  private watchPlace(f: MomentFrame, dt: number): void {
    if (f.position !== this.candidate) {
      this.candidate = f.position;
      this.held = 0;
      return;
    }
    this.held += dt;
    if (this.held < PLACE_HOLD_SECONDS || f.position === this.place) return;
    const gained = this.place - f.position;
    const known = this.place > 0;
    this.place = f.position;
    if (!known || gained <= 0 || f.raceSeconds < PLACE_AFTER) return;
    // A newer place replaces one still waiting or showing: only the latest is true.
    if (this.queue[0]?.kind === "place") this.left = MOMENT_SECONDS;
    const moment: Moment = {
      kind: "place",
      title: `Up to ${ordinal(f.position)}`,
      text: gained === 1 && f.behind ? `Past ${f.behind}` : `${gained} places gained`,
    };
    const i = this.queue.findIndex((m) => m.kind === "place");
    if (i >= 0) this.queue[i] = moment;
    else this.add(moment);
  }

  private add(moment: Moment): void {
    if (this.queue.length === 0) this.left = MOMENT_SECONDS;
    this.queue.push(moment);
  }

  private next(): void {
    this.queue.shift();
    this.left = MOMENT_SECONDS;
  }
}

/**
 * The time trial on this computer (prompt 21 part D): the ghost of the best lap, kept in the
 * platform's storage (one key per track, series and make), and the personal bests, kept in
 * the profile. Every rule (quantised inputs, which laps count, the ghost's format and replay,
 * the bests and their XP) is in @game/shared; this file loads, saves and keeps the state of
 * one time-trial session.
 */
import {
  type CarParams,
  type CarState,
  type Ghost,
  ghostKey,
  parseGhost,
  replayGhost,
  STEPS_PER_SECOND,
  type TimeTrialKey,
  type TimeTrialLap,
  type Track,
  timeTrialId,
  type XpLine,
} from "@game/shared";
import type { KeyValueStore } from "../platform/platform.js";

/** The ghost of a session: shown, outdated (other physics: not shown) or none yet. */
export type GhostStatus = "shown" | "outdated" | "none";

/** What the HUD shows of the time trial. */
export interface TimeTrialHud {
  /** The personal best, s (the profile's, or this session's if faster). */
  readonly best: number | undefined;
  readonly ghost: GhostStatus;
  /** The latest split against the ghost: which gate (from 1) and the gap, s (negative: ahead). */
  readonly split: { readonly index: number; readonly delta: number } | undefined;
  /** A short message for a few seconds after a lap ("New personal best", "Lap not counted"). */
  readonly message: string | undefined;
}

/** How long a lap's message stays, s. */
const MESSAGE_SECONDS = 4;

export class TimeTrialRun {
  readonly id: string;
  ghostStatus: GhostStatus = "none";
  /** The ghost's car on each step of its lap (index 0: at the line). */
  private ghostCars: readonly CarState[] = [];
  private ghostSplits: readonly number[] = [];
  /** XP paid in this session (personal bests and the challenges they completed). */
  readonly lines: XpLine[] = [];
  private message: { text: string; step: number } | undefined;

  constructor(
    private readonly store: KeyValueStore,
    readonly key: TimeTrialKey,
    track: Track,
    params: CarParams,
    /** The profile's personal best, in steps. */
    private bestSteps: number | undefined,
  ) {
    this.id = timeTrialId(key);
    const saved = parseGhost(store.get(ghostKey(key)));
    if (saved) {
      // Replayed once at the start: a ghost that no longer ends its lap the same way was
      // driven with other physics (or on a changed track) and is not shown.
      const replay = replayGhost(saved, track, params);
      if (replay) this.useGhost(replay.cars, replay.splits);
      else this.ghostStatus = "outdated";
    }
  }

  private useGhost(cars: readonly CarState[], splits: readonly number[]): void {
    this.ghostCars = cars;
    this.ghostSplits = splits;
    this.ghostStatus = "shown";
  }

  /** The ghost's car `steps` steps into its lap (undefined once its lap is over). */
  ghostAt(steps: number): CarState | undefined {
    if (this.ghostStatus !== "shown" || steps < 0) return undefined;
    return this.ghostCars[steps];
  }

  /**
   * A lap is done. `newBest` (from the profile's records) says whether it is the new
   * personal best; the ghost is saved then, and also when there is no ghost to show (none
   * yet, or an outdated one) and the lap counted.
   */
  completeLap(
    lap: TimeTrialLap,
    cars: readonly CarState[],
    newBest: boolean,
    lines: readonly XpLine[],
    step: number,
  ): void {
    this.lines.push(...lines);
    if (newBest) this.bestSteps = lap.steps;
    if (lap.valid && (newBest || this.ghostStatus !== "shown")) {
      this.saveGhost(lap.ghost);
      this.useGhost(cars, lap.splits);
    }
    const text = !lap.valid
      ? "Lap not counted"
      : newBest
        ? "New personal best"
        : `+${((lap.steps - (this.bestSteps ?? lap.steps)) / STEPS_PER_SECOND).toFixed(3)} s`;
    this.message = { text, step };
  }

  private saveGhost(ghost: Ghost): void {
    this.store.set(ghostKey(this.key), JSON.stringify(ghost));
  }

  /** The HUD's time-trial line at race step `step` (`splits`: the current lap's so far). */
  hud(step: number, splits: readonly number[]): TimeTrialHud {
    const last = splits.length - 1;
    const mine = splits[last];
    const theirs = this.ghostSplits[last];
    const split =
      mine !== undefined && theirs !== undefined && this.ghostStatus === "shown"
        ? { index: last + 1, delta: (mine - theirs) / STEPS_PER_SECOND }
        : undefined;
    const message =
      this.message && step - this.message.step < MESSAGE_SECONDS * STEPS_PER_SECOND
        ? this.message.text
        : undefined;
    return {
      best: this.bestSteps === undefined ? undefined : this.bestSteps / STEPS_PER_SECOND,
      ghost: this.ghostStatus,
      split,
      message,
    };
  }

  /** The ghost's lap time, s (for tests and the e2e hooks). */
  get ghostLapSeconds(): number | undefined {
    return this.ghostStatus === "shown"
      ? (this.ghostCars.length - 1) / STEPS_PER_SECOND
      : undefined;
  }
}

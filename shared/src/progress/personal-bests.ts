/**
 * Time-trial personal bests (prompt 21 part D): the best valid lap of each time trial
 * (track, series and make), kept in the profile, and the XP a new best gives: once per track
 * per day (leveling.md), however many bests the player sets there that day. The days already
 * rewarded are kept (the latest `PB_DAYS_KEPT`), so setting the clock back never pays twice.
 */
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { XP_RULES, type XpLine } from "./xp.js";

/** A personal best: the lap in physics steps and the day it was set. */
export interface PersonalBest {
  readonly steps: number;
  readonly day: string;
}

export interface TimeTrialRecords {
  /** Best lap by time trial (`timeTrialId`: "track.class[.make]"). */
  readonly bests: Readonly<Record<string, PersonalBest>>;
  /** Tracks whose new best has paid its XP, as "day|trackId". */
  readonly rewarded: readonly string[];
}

/** Rewarded track-days kept: a month of every track. */
export const PB_DAYS_KEPT = 400;

export const EMPTY_TIME_TRIAL_RECORDS: TimeTrialRecords = { bests: {}, rewarded: [] };

/** Seconds of a best. */
export function bestSeconds(best: PersonalBest): number {
  return best.steps / STEPS_PER_SECOND;
}

/**
 * Records a lap of a time trial. A valid lap faster than the best (or the first) is the new
 * best; its XP is paid if this track has not paid one today.
 */
export function recordTimeTrialLap(
  records: TimeTrialRecords,
  id: string,
  trackId: string,
  lap: { readonly steps: number; readonly valid: boolean },
  day: string,
): { records: TimeTrialRecords; newBest: boolean; xp?: XpLine } {
  const best = records.bests[id];
  if (!lap.valid || lap.steps <= 0 || (best !== undefined && lap.steps >= best.steps)) {
    return { records, newBest: false };
  }
  const bests = { ...records.bests, [id]: { steps: lap.steps, day } };
  const paidKey = `${day}|${trackId}`;
  if (records.rewarded.includes(paidKey)) {
    return { records: { ...records, bests }, newBest: true };
  }
  const rewarded = [...records.rewarded, paidKey].slice(-PB_DAYS_KEPT);
  return {
    records: { bests, rewarded },
    newBest: true,
    xp: { source: "personalBest", label: "New personal best", xp: XP_RULES.personalBest },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads saved records, dropping anything broken. */
export function parseTimeTrialRecords(value: unknown): TimeTrialRecords {
  if (!isRecord(value)) return EMPTY_TIME_TRIAL_RECORDS;
  const bests: Record<string, PersonalBest> = {};
  if (isRecord(value.bests)) {
    for (const [id, best] of Object.entries(value.bests)) {
      if (!isRecord(best) || typeof best.day !== "string") continue;
      const steps = best.steps;
      if (typeof steps !== "number" || !Number.isInteger(steps) || steps <= 0) continue;
      bests[id] = { steps, day: best.day };
    }
  }
  const rewarded = Array.isArray(value.rewarded)
    ? value.rewarded.filter((r): r is string => typeof r === "string")
    : [];
  return { bests, rewarded: rewarded.slice(-PB_DAYS_KEPT) };
}

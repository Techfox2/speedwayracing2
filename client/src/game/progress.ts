/**
 * The player's progress on this computer (prompt 21): the local profile, loaded and saved
 * through the platform's storage (local storage on the web, a file in the PC app), and the
 * XP of each race. Every rule is in @game/shared (`raceXp`, `recordRace`, ...); this file only
 * reads the clock, keeps the profile and saves it.
 */
import {
  addXp,
  dailyState,
  dayKey,
  type LevelChange,
  levelInfo,
  PROFILE_BACKUP_KEY,
  PROFILE_KEY,
  type Profile,
  type ProfileLoad,
  parseProfile,
  playerRace,
  type RaceXp,
  raceXp,
  recordRace,
  seasonEndXp,
  serializeProfile,
  type XpLine,
} from "@game/shared";
import type { KeyValueStore } from "../platform/platform.js";
import type { RaceSession } from "./session.js";

/** Today in the local calendar, as the shared rules count days ("YYYY-MM-DD"). */
export function localDay(date: Date): string {
  return dayKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * Loads the profile: the main copy, or the backup copy if the main one is damaged or gone.
 * Never throws; with nothing readable it starts a new profile.
 */
export function loadProfile(store: KeyValueStore): { profile: Profile; load: ProfileLoad } {
  const main = parseProfile(store.get(PROFILE_KEY));
  if (main.load === "ok" || main.load === "repaired") return main;
  const backup = parseProfile(store.get(PROFILE_BACKUP_KEY));
  if (backup.load === "ok" || backup.load === "repaired") return { ...backup, load: "repaired" };
  return main;
}

/** Saves the profile and its backup copy (two keys: two files in the PC app). */
export function saveProfile(store: KeyValueStore, profile: Profile): void {
  const text = serializeProfile(profile);
  store.set(PROFILE_KEY, text);
  store.set(PROFILE_BACKUP_KEY, text);
}

/** What a race gave, for the results screen. */
export interface RaceAward {
  readonly lines: readonly XpLine[];
  readonly total: number;
  readonly change: LevelChange;
  /** Why the race gave nothing, if it did. */
  readonly none: RaceXp["none"];
}

export class Progress {
  profile: Profile;
  /** How the profile was read at start ("damaged": the save could not be read). */
  readonly load: ProfileLoad;

  constructor(
    private readonly store: KeyValueStore,
    private readonly now: () => Date = () => new Date(),
  ) {
    const loaded = loadProfile(store);
    this.profile = loaded.profile;
    this.load = loaded.load;
  }

  get level() {
    return levelInfo(this.profile.xp);
  }

  /** Replaces the profile (garage, challenges, prestige) and saves it. */
  update(profile: Profile): void {
    this.profile = profile;
    saveProfile(this.store, profile);
  }

  /**
   * Records the player's race (stats and XP) and saves the profile. `seasonEnd` is the player's
   * final position when this round ended a championship season (its bonus is added).
   */
  awardRace(
    session: RaceSession,
    options: { readonly championshipRound?: boolean; readonly seasonEnd?: number } = {},
  ): RaceAward {
    const day = localDay(this.now());
    const { input, summary } = playerRace(
      session.race,
      session.track,
      session.playerIndex,
      session.tally,
      options,
    );
    const xp = raceXp(input, dailyState(this.profile, day));
    const recorded = recordRace(this.profile, summary, xp, day);
    let profile = recorded.profile;
    const lines = [...xp.lines];
    let change = recorded.change;
    if (options.seasonEnd !== undefined) {
      const bonus = seasonEndXp(options.seasonEnd);
      lines.push(bonus);
      const added = addXp(profile, bonus.xp);
      profile = added.profile;
      change = { ...change, to: added.change.to, xpAfter: added.change.xpAfter };
    }
    this.update(profile);
    return {
      lines,
      total: lines.reduce((sum, l) => sum + l.xp, 0),
      change,
      none: lines.length === 0 ? xp.none : undefined,
    };
  }
}

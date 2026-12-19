import { describe, expect, it } from "vitest";
import {
  addXp,
  DAYS_KEPT,
  dailyState,
  dayKey,
  migrateProfile,
  newProfile,
  PROFILE_VERSION,
  parseProfile,
  prestige,
  type RaceSummary,
  recordRace,
  serializeProfile,
} from "./profile.js";
import { type RaceXp, raceXp, XP_TO_CAP } from "./xp.js";

const SUMMARY: RaceSummary = {
  series: "gt",
  position: 1,
  finished: true,
  lapsCompleted: 5,
  distance: 9000,
  seconds: 300,
};

function award(firstWinAvailable: boolean, shortRaceXp = 0, seconds = 300): RaceXp {
  return raceXp(
    {
      difficulty: "easy",
      cars: 8,
      position: 1,
      finished: true,
      lapsCompleted: 5,
      raceLaps: 5,
      raceSeconds: seconds,
      contacts: 0,
      trackLimitWarnings: 0,
      overtakes: 2,
      lapsLed: 1,
      fastestLap: false,
    },
    { firstWinAvailable, shortRaceXp },
  );
}

describe("the profile", () => {
  it("records a race: stats, XP, level and the day", () => {
    const day = dayKey(2026, 12, 19);
    expect(day).toBe("2026-12-19");
    const p0 = newProfile();
    const a = award(dailyState(p0, day).firstWinAvailable);
    expect(a.firstWin).toBe(true);
    const { profile, change } = recordRace(p0, SUMMARY, a, day);
    expect(profile.xp).toBe(a.total);
    expect(profile.lifetimeXp).toBe(a.total);
    expect(profile.stats.races).toBe(1);
    expect(profile.stats.wins).toBe(1);
    expect(profile.stats.podiums).toBe(1);
    expect(profile.stats.bySeries.gt.laps).toBe(5);
    expect(profile.stats.bySeries.stock.races).toBe(0);
    expect(change.from).toBe(1);
    expect(change.to).toBe(a.total >= 1000 ? 2 : 1);
    // The first win is spent for today, and a second win that day gets no bonus.
    expect(dailyState(profile, day).firstWinAvailable).toBe(false);
    expect(dailyState(profile, dayKey(2026, 12, 20)).firstWinAvailable).toBe(true);
  });

  it("never rewards the first win twice for a day, even with the clock set back", () => {
    let p = newProfile();
    for (const day of ["2026-12-19", "2026-12-20"]) {
      p = recordRace(p, SUMMARY, award(dailyState(p, day).firstWinAvailable), day).profile;
    }
    // Back to the 19th: already rewarded.
    expect(dailyState(p, "2026-12-19").firstWinAvailable).toBe(false);
  });

  it("keeps the day's short-race XP for the soft cap and resets it the next day", () => {
    const day = "2026-12-19";
    const short = award(false, 0, 60);
    expect(short.shortRace).toBe(true);
    const p = recordRace(newProfile(), { ...SUMMARY, seconds: 60 }, short, day).profile;
    expect(dailyState(p, day).shortRaceXp).toBe(short.shortRaceXp);
    expect(dailyState(p, "2026-12-20").shortRaceXp).toBe(0);
  });

  it("levels up across several levels and reports the change", () => {
    const { profile, change } = addXp(newProfile(), 5000);
    expect(change).toEqual({ from: 1, to: 5, xpBefore: 0, xpAfter: 5000 });
    expect(profile.lifetimeXp).toBe(5000);
  });

  it("prestiges at the cap: level 1 again, rank +1, lifetime XP kept, at most 10", () => {
    const capped = addXp(newProfile(), XP_TO_CAP).profile;
    const p1 = prestige(capped);
    expect(p1.prestige).toBe(1);
    expect(p1.xp).toBe(0);
    expect(p1.lifetimeXp).toBe(XP_TO_CAP);
    expect(prestige(p1)).toBe(p1); // not at the cap: unchanged
    let p = capped;
    for (let i = 0; i < 12; i++) p = prestige(addXp(p, XP_TO_CAP).profile);
    expect(p.prestige).toBe(10);
  });

  it("saves and loads", () => {
    const p = recordRace(newProfile(), SUMMARY, award(true), "2026-12-19").profile;
    const loaded = parseProfile(serializeProfile(p));
    expect(loaded.load).toBe("ok");
    expect(loaded.profile).toEqual(p);
  });

  it("starts fresh with no save", () => {
    expect(parseProfile(null)).toEqual({ profile: newProfile(), load: "new" });
  });

  it("falls back on a damaged save without losing the good fields", () => {
    const p = recordRace(newProfile(), SUMMARY, award(true), "2026-12-19").profile;
    const raw = JSON.parse(serializeProfile(p));
    raw.prestige = "lots";
    raw.stats.wins = -3;
    raw.daily.firstWinDays = ["2026-12-19", 42, "not a day"];
    const loaded = parseProfile(JSON.stringify(raw));
    expect(loaded.load).toBe("repaired");
    expect(loaded.profile.xp).toBe(p.xp);
    expect(loaded.profile.prestige).toBe(0);
    expect(loaded.profile.stats.wins).toBe(0);
    expect(loaded.profile.stats.races).toBe(1);
    expect(loaded.profile.daily.firstWinDays).toEqual(["2026-12-19"]);
  });

  it("reports text that is not a profile as damaged (the caller tries its backup)", () => {
    expect(parseProfile("{not json").load).toBe("damaged");
    expect(parseProfile("[1,2]").load).toBe("damaged");
    expect(parseProfile('"text"').profile).toEqual(newProfile());
  });

  it("clamps impossible values", () => {
    const loaded = parseProfile(JSON.stringify({ version: 1, xp: 1e30, prestige: 99 }));
    expect(loaded.profile.prestige).toBe(10);
    expect(Number.isSafeInteger(loaded.profile.xp)).toBe(true);
  });

  it("migrates older versions step by step to the current one", () => {
    expect(migrateProfile({ xp: 5 }).version).toBe(PROFILE_VERSION);
    expect(parseProfile(JSON.stringify({ xp: 1500 })).profile.xp).toBe(1500);
  });

  it("keeps at most a month of rewarded days", () => {
    let p = newProfile();
    for (let d = 1; d <= 40; d++) {
      const day = dayKey(2027, 1 + Math.floor((d - 1) / 28), 1 + ((d - 1) % 28));
      p = recordRace(p, SUMMARY, award(dailyState(p, day).firstWinAvailable), day).profile;
    }
    expect(p.daily.firstWinDays.length).toBe(DAYS_KEPT);
  });
});

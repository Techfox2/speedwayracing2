import { describe, expect, it } from "vitest";
import {
  AWARDS_KEPT,
  CHALLENGES,
  CHALLENGES_PER_PERIOD,
  type ChallengeRace,
  type ChallengeState,
  challengesFor,
  challengesToday,
  civilDate,
  dayNumber,
  EMPTY_CHALLENGES,
  parseChallenges,
  parseDayKey,
  recordChallenges,
  weekKey,
} from "./challenges.js";
import { XP_RULES } from "./xp.js";

/** A finished quick race at Easy that does everything a race can do. */
const BIG_RACE: ChallengeRace = {
  mode: "quick",
  series: "stock",
  road: false,
  difficulty: "easy",
  finished: true,
  position: 1,
  cars: 12,
  clean: true,
  overtakes: 11,
  lapsLed: 30,
  fastestLap: true,
  twoTyreStops: 1,
  distance: 200_000,
  personalBests: 0,
};

/** BIG_RACE in every mode, series and kind of track (what a player can race at Easy), and a time-trial best. */
const EVERY_RACE: ChallengeRace[] = [
  ...(["quick", "championship"] as const).flatMap((mode) =>
    (["stock", "open", "gt"] as const).flatMap((series) =>
      [false, true].map((road) => ({
        ...BIG_RACE,
        mode,
        series,
        road,
        twoTyreStops: road ? 0 : 1,
      })),
    ),
  ),
  // A time-trial personal best (part D).
  { ...BIG_RACE, mode: "timeTrial", cars: 1, personalBests: 1, distance: 0 },
];

const NOTHING: ChallengeRace = {
  ...BIG_RACE,
  finished: false,
  position: 12,
  clean: false,
  overtakes: 0,
  lapsLed: 0,
  fastestLap: false,
  twoTyreStops: 0,
  distance: 0,
};

describe("challenge dates", () => {
  it("counts days like the calendar, leap years included", () => {
    expect(dayNumber(1970, 1, 1)).toBe(0);
    expect(dayNumber(2000, 3, 1) - dayNumber(2000, 2, 28)).toBe(2);
    expect(dayNumber(2100, 3, 1) - dayNumber(2100, 2, 28)).toBe(1);
    for (const n of [-1000, 0, 11_000, 20_806, 60_000]) {
      const { year, month, day } = civilDate(n);
      expect(dayNumber(year, month, day)).toBe(n);
    }
    expect(parseDayKey("2026-02-31")).toBeUndefined();
    expect(parseDayKey("2026-13-01")).toBeUndefined();
    expect(parseDayKey("yesterday")).toBeUndefined();
    expect(parseDayKey("2028-02-29")).toBe(dayNumber(2028, 2, 29));
  });

  it("starts each week on Monday", () => {
    // 2026-12-14 is a Monday, 2026-12-20 a Sunday.
    expect(weekKey("2026-12-14")).toBe("2026-12-14");
    expect(weekKey("2026-12-19")).toBe("2026-12-14");
    expect(weekKey("2026-12-20")).toBe("2026-12-14");
    expect(weekKey("2026-12-21")).toBe("2026-12-21");
    // Across a year end: 2027-01-01 is a Friday.
    expect(weekKey("2027-01-01")).toBe("2026-12-28");
    expect(weekKey("not a day")).toBe("");
  });
});

describe("choosing challenges", () => {
  it("picks three of each period, the same for everyone on the same date", () => {
    const a = challengesFor("daily", "2026-12-19");
    expect(a).toHaveLength(CHALLENGES_PER_PERIOD);
    expect(new Set(a.map((c) => c.id)).size).toBe(CHALLENGES_PER_PERIOD);
    expect(challengesFor("daily", "2026-12-19")).toEqual(a);
    expect(challengesFor("weekly", "2026-12-14")).toHaveLength(CHALLENGES_PER_PERIOD);
    expect(a.every((c) => c.period === "daily")).toBe(true);
  });

  it("changes the dailies from day to day and uses every challenge over time", () => {
    const seen = new Set<string>();
    let changes = 0;
    let before = "";
    for (let n = dayNumber(2026, 1, 1); n < dayNumber(2027, 1, 1); n++) {
      const { year, month, day } = civilDate(n);
      const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const ids = challengesFor("daily", key).map((c) => c.id);
      for (const id of ids) seen.add(id);
      for (const id of challengesFor("weekly", weekKey(key)).map((c) => c.id)) seen.add(id);
      if (ids.join() !== before) changes++;
      before = ids.join();
    }
    expect(changes).toBeGreaterThan(300);
    expect(seen.size).toBe(CHALLENGES.length);
  });

  it("can complete every challenge against Easy AI", () => {
    // The best a player can do at Easy, in each mode, series and kind of track.
    const races: ChallengeRace[] = [];
    for (const mode of ["quick", "championship", "timeTrial"] as const)
      for (const series of ["stock", "open", "gt"] as const)
        for (const road of [false, true])
          races.push({
            ...BIG_RACE,
            mode,
            series,
            road,
            cars: mode === "timeTrial" ? 1 : BIG_RACE.cars,
            personalBests: mode === "timeTrial" ? 1 : 0,
            twoTyreStops: road ? 0 : 1,
          });
    for (const c of CHALLENGES) {
      let progress = 0;
      for (let i = 0; i < 20 && progress < c.target; i++)
        for (const race of races) progress += c.amount(race);
      expect(progress, c.id).toBeGreaterThanOrEqual(c.target);
    }
  });
});

describe("challenge progress", () => {
  const day = "2026-12-19";

  it("ticks a challenge off after the race that completes it, once", () => {
    const today = challengesToday(EMPTY_CHALLENGES, day);
    expect(today.daily).toHaveLength(3);
    expect(today.weekly).toHaveLength(3);
    const first = recordChallenges(today, day, BIG_RACE);
    expect(first.completed.length).toBeGreaterThan(0);
    for (const c of first.completed) {
      expect(c.xp).toBe(
        c.def.period === "daily" ? XP_RULES.dailyChallenge : XP_RULES.weeklyChallenge,
      );
    }
    // The same race again pays nothing more for the challenges already done.
    const again = recordChallenges(first.state, day, BIG_RACE);
    const paid = new Set(first.completed.map((c) => c.def.id));
    expect(again.completed.some((c) => paid.has(c.def.id))).toBe(false);
  });

  it("adds progress race by race and keeps it within the target", () => {
    let state: ChallengeState = challengesToday(EMPTY_CHALLENGES, day);
    for (let i = 0; i < 50; i++) state = recordChallenges(state, day, BIG_RACE).state;
    for (const p of [...state.daily, ...state.weekly]) {
      const def = CHALLENGES.find((c) => c.id === p.id);
      expect(p.progress).toBeLessThanOrEqual(def?.target ?? 0);
    }
    expect(recordChallenges(state, day, NOTHING).completed).toEqual([]);
  });

  it("resets the dailies at midnight and the weeklies on Monday", () => {
    const sat = recordChallenges(challengesToday(EMPTY_CHALLENGES, "2026-12-19"), "2026-12-19", {
      ...NOTHING,
      overtakes: 3,
      distance: 5_000,
      finished: true,
      cars: 12,
    }).state;
    const sun = challengesToday(sat, "2026-12-20");
    expect(sun.day).toBe("2026-12-20");
    expect(sun.daily.every((p) => p.progress === 0 && !p.done)).toBe(true);
    expect(sun.weekly).toBe(sat.weekly);
    const mon = challengesToday(sun, "2026-12-21");
    expect(mon.week).toBe("2026-12-21");
    expect(mon.weekly.every((p) => p.progress === 0 && !p.done)).toBe(true);
  });

  it("never pays the same challenge twice when the clock is set back", () => {
    const many = (state: ChallengeState, today: string) => {
      let s = state;
      const paid: string[] = [];
      for (let i = 0; i < 20; i++) {
        for (const race of EVERY_RACE) {
          const r = recordChallenges(s, today, race);
          s = r.state;
          paid.push(...r.completed.map((c) => c.def.id));
        }
      }
      return { state: s, paid };
    };
    const fri = many(challengesToday(EMPTY_CHALLENGES, "2026-12-18"), "2026-12-18");
    expect(fri.paid).toHaveLength(6);
    // A day later, then the clock set back to Friday: Friday's challenges show done and
    // pay nothing; the week's challenges are done too.
    const sat = recordChallenges(fri.state, "2026-12-19", NOTHING).state;
    const back = many(sat, "2026-12-18");
    expect(back.paid).toEqual([]);
    expect(back.state.daily.every((p) => p.done)).toBe(true);
    // Forwards again to Saturday: Saturday's own dailies can still be done, once.
    const fwd = many(back.state, "2026-12-19");
    expect(fwd.paid).toHaveLength(3);
    expect(fwd.paid.every((id) => id.startsWith("d-"))).toBe(true);
    expect(many(fwd.state, "2026-12-19").paid).toEqual([]);
  });

  it("forgets only the oldest payments, well after their week", () => {
    let state: ChallengeState = EMPTY_CHALLENGES;
    for (let n = dayNumber(2026, 1, 1); n < dayNumber(2026, 4, 1); n++) {
      const { year, month, day: d } = civilDate(n);
      const key = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      state = recordChallenges(state, key, BIG_RACE).state;
    }
    expect(state.awarded.length).toBeLessThanOrEqual(AWARDS_KEPT);
    expect(state.awarded.length).toBeGreaterThan(100);
  });

  it("reads saved progress back and repairs anything broken", () => {
    const state = recordChallenges(challengesToday(EMPTY_CHALLENGES, day), day, BIG_RACE).state;
    const json = JSON.parse(JSON.stringify(state)) as unknown;
    expect(parseChallenges(json)).toEqual(state);
    expect(parseChallenges(undefined)).toEqual(EMPTY_CHALLENGES);
    expect(parseChallenges({ day: "nonsense", daily: "x", awarded: [1, "a"] })).toEqual({
      ...EMPTY_CHALLENGES,
      awarded: ["a"],
    });
    // Unknown ids and progress past the target are dropped or capped.
    const odd = parseChallenges({
      ...state,
      daily: [
        { id: "gone", progress: 1, done: false },
        { ...state.daily[0], progress: 1e9 },
      ],
    });
    expect(odd.daily.map((p) => p.id)).toEqual([state.daily[0]?.id]);
  });
});

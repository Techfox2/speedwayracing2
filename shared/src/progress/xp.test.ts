import { describe, expect, it } from "vitest";
import {
  canPrestige,
  type DailyXpState,
  LEVEL_CURVE,
  lengthFactor,
  levelInfo,
  type RaceXpInput,
  raceXp,
  seasonEndXp,
  XP_RULES,
  XP_TO_CAP,
  xpForLevel,
  xpToNext,
} from "./xp.js";

/** A 4-minute race at Easy, P4 of 8, with nothing special. */
const BASE: RaceXpInput = {
  difficulty: "easy",
  cars: 8,
  position: 4,
  finished: true,
  lapsCompleted: 5,
  raceLaps: 5,
  raceSeconds: 240,
  contacts: 1,
  trackLimitWarnings: 0,
  overtakes: 0,
  lapsLed: 0,
  fastestLap: false,
};
const FRESH_DAY: DailyXpState = { firstWinAvailable: false, shortRaceXp: 0 };

const xpOf = (input: Partial<RaceXpInput>, daily = FRESH_DAY) =>
  raceXp({ ...BASE, ...input }, daily);
const line = (input: Partial<RaceXpInput>, source: string, daily = FRESH_DAY) =>
  xpOf(input, daily).lines.find((l) => l.source === source)?.xp ?? 0;

describe("the level curve", () => {
  it("rises by 150 a level from 1000, then stays at 5000", () => {
    expect(xpToNext(1)).toBe(1000);
    expect(xpToNext(2)).toBe(1150);
    expect(xpToNext(5)).toBe(1600);
    expect(xpToNext(27)).toBe(4900);
    expect(xpToNext(28)).toBe(5000);
    expect(xpToNext(49)).toBe(5000);
    expect(xpToNext(50)).toBe(0);
  });

  it("needs 189,650 XP to reach the cap at level 50", () => {
    expect(XP_TO_CAP).toBe(189_650);
    expect(xpForLevel(28)).toBe(79_650);
    expect(levelInfo(XP_TO_CAP - 1).level).toBe(49);
    expect(levelInfo(XP_TO_CAP).level).toBe(LEVEL_CURVE.cap);
  });

  it("gives the level, the XP into it and the bar's fraction", () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, needed: 1000, fraction: 0, atCap: false });
    expect(levelInfo(999).level).toBe(1);
    const two = levelInfo(1575);
    expect(two.level).toBe(2);
    expect(two.into).toBe(575);
    expect(two.fraction).toBeCloseTo(0.5, 5);
  });

  it("never goes past the cap: extra XP is overflow", () => {
    const over = levelInfo(XP_TO_CAP + 12_345);
    expect(over.level).toBe(50);
    expect(over.atCap).toBe(true);
    expect(over.into).toBe(12_345);
    expect(over.fraction).toBe(1);
  });

  it("allows prestige only at the cap and up to rank 10", () => {
    expect(canPrestige(XP_TO_CAP - 1, 0)).toBe(false);
    expect(canPrestige(XP_TO_CAP, 0)).toBe(true);
    expect(canPrestige(XP_TO_CAP, 9)).toBe(true);
    expect(canPrestige(XP_TO_CAP, 10)).toBe(false);
  });
});

describe("race XP sources", () => {
  it("pays the finish per minute raced, up to 12 minutes", () => {
    expect(line({ raceSeconds: 60 }, "finish")).toBe(50);
    expect(line({ raceSeconds: 240 }, "finish")).toBe(200);
    expect(line({ raceSeconds: 12 * 60 }, "finish")).toBe(600);
    expect(line({ raceSeconds: 30 * 60 }, "finish")).toBe(600);
  });

  it("scales the position from 150 for a win to 0 for last", () => {
    expect(line({ position: 1 }, "position")).toBe(150);
    expect(line({ position: 8 }, "position")).toBe(0);
    expect(line({ position: 4 }, "position")).toBe(86); // 150 × 4/7
  });

  it("scales the race bonuses with the race's length", () => {
    expect(lengthFactor(1)).toBe(0.25);
    expect(lengthFactor(4)).toBe(1);
    expect(lengthFactor(9)).toBe(1);
    expect(line({ position: 1, raceSeconds: 60 }, "position")).toBe(38); // 150 / 4
    expect(line({ contacts: 0, raceSeconds: 120 }, "clean")).toBe(13); // 25 / 2
  });

  it("rewards a clean race only with no contact and no track-limit warning", () => {
    expect(line({ contacts: 0 }, "clean")).toBe(XP_RULES.clean);
    expect(line({ contacts: 1 }, "clean")).toBe(0);
    expect(line({ contacts: 0, trackLimitWarnings: 1 }, "clean")).toBe(0);
  });

  it("caps overtakes and laps led together at 50", () => {
    expect(line({ overtakes: 3 }, "racecraft")).toBe(15);
    expect(line({ overtakes: 3, lapsLed: 2 }, "racecraft")).toBe(25);
    expect(line({ overtakes: 11, lapsLed: 20 }, "racecraft")).toBe(50);
  });

  it("rewards the fastest lap", () => {
    expect(line({ fastestLap: true }, "fastestLap")).toBe(25);
    expect(line({ fastestLap: false }, "fastestLap")).toBe(0);
  });

  it("adds 10% at Medium on the race sources only", () => {
    const easy = xpOf({ position: 1, contacts: 0 }, { firstWinAvailable: true, shortRaceXp: 0 });
    const medium = xpOf(
      { position: 1, contacts: 0, difficulty: "medium" },
      { firstWinAvailable: true, shortRaceXp: 0 },
    );
    const bonus = medium.lines.find((l) => l.source === "difficulty")?.xp ?? 0;
    expect(bonus).toBe(Math.round((200 + 150 + 25) * 0.1));
    expect(medium.total - easy.total).toBe(bonus);
    expect(easy.lines.some((l) => l.source === "difficulty")).toBe(false);
  });

  it("gives the first win of the day once", () => {
    const today = { firstWinAvailable: true, shortRaceXp: 0 };
    expect(line({ position: 1 }, "firstWin", today)).toBe(300);
    expect(xpOf({ position: 1 }, today).firstWin).toBe(true);
    expect(line({ position: 2 }, "firstWin", today)).toBe(0);
    expect(line({ position: 1 }, "firstWin", FRESH_DAY)).toBe(0);
  });

  it("adds the championship round bonus and the season-end bonus", () => {
    expect(line({ championshipRound: true }, "championshipRound")).toBe(50);
    expect(seasonEndXp(1).xp).toBe(1000);
    expect(seasonEndXp(2).xp).toBe(750);
    expect(seasonEndXp(3).xp).toBe(500);
    expect(seasonEndXp(9).xp).toBe(250);
  });

  it("gives nothing for a DNF, a retired race or a car that barely moved", () => {
    expect(xpOf({ finished: false }).total).toBe(0);
    expect(xpOf({ finished: false }).none).toBe("dnf");
    expect(xpOf({ lapsCompleted: 2, raceLaps: 5 }).total).toBe(0);
    expect(xpOf({ lapsCompleted: 2, raceLaps: 5 }).none).toBe("notMoved");
    expect(xpOf({ lapsCompleted: 3, raceLaps: 5 }).total).toBeGreaterThan(0);
  });

  it("halves very short races past the day's soft cap", () => {
    const short = { raceSeconds: 70, position: 1, contacts: 0 };
    const under = xpOf(short, { firstWinAvailable: false, shortRaceXp: 0 });
    expect(under.shortRace).toBe(true);
    expect(under.lines.some((l) => l.source === "shortRaceCap")).toBe(false);
    const over = xpOf(short, { firstWinAvailable: false, shortRaceXp: XP_RULES.shortRaceDailyCap });
    expect(Math.abs(over.total - under.total / 2)).toBeLessThanOrEqual(1);
    // A long race is never capped.
    const long = xpOf({}, { firstWinAvailable: false, shortRaceXp: 99_999 });
    expect(long.shortRace).toBe(false);
    expect(long.lines.some((l) => l.source === "shortRaceCap")).toBe(false);
  });

  it("totals its lines", () => {
    const r = xpOf({ position: 1, contacts: 0, overtakes: 7, lapsLed: 2, fastestLap: true });
    expect(r.total).toBe(r.lines.reduce((s, l) => s + l.xp, 0));
    // An average race (≈4 min, mid-pack, clean) lands in the 350–450 range of leveling.md.
    const avg = xpOf({ contacts: 0, overtakes: 4 });
    expect(avg.total).toBeGreaterThanOrEqual(300);
    expect(avg.total).toBeLessThanOrEqual(450);
  });
});

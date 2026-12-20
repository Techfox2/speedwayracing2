import { describe, expect, it } from "vitest";
import {
  EMPTY_TIME_TRIAL_RECORDS,
  PB_DAYS_KEPT,
  parseTimeTrialRecords,
  recordTimeTrialLap,
} from "./personal-bests.js";
import { newProfile, parseProfile, recordTimeTrial, serializeProfile } from "./profile.js";
import { XP_RULES } from "./xp.js";

const ID = "proving-oval.stock";
const lap = (steps: number, valid = true) => ({ steps, valid });

describe("time-trial personal bests (prompt 21 part D)", () => {
  it("keeps the fastest valid lap of each time trial", () => {
    let r = recordTimeTrialLap(
      EMPTY_TIME_TRIAL_RECORDS,
      ID,
      "proving-oval",
      lap(1500),
      "2026-12-19",
    );
    expect(r.newBest).toBe(true);
    expect(r.records.bests[ID]).toEqual({ steps: 1500, day: "2026-12-19" });
    // Slower, equal and cut laps are not bests.
    for (const l of [lap(1600), lap(1500), lap(1400, false)]) {
      const next = recordTimeTrialLap(r.records, ID, "proving-oval", l, "2026-12-19");
      expect(next.newBest).toBe(false);
      expect(next.records).toBe(r.records);
    }
    r = recordTimeTrialLap(r.records, ID, "proving-oval", lap(1450), "2026-12-19");
    expect(r.records.bests[ID]?.steps).toBe(1450);
    // Another series on the same track keeps its own best.
    const open = recordTimeTrialLap(
      r.records,
      "proving-oval.open",
      "proving-oval",
      lap(1300),
      "2026-12-19",
    );
    expect(open.records.bests[ID]?.steps).toBe(1450);
  });

  it("pays a new best's XP once per track per day, even with the clock set back", () => {
    const day = "2026-12-19";
    const first = recordTimeTrialLap(EMPTY_TIME_TRIAL_RECORDS, ID, "proving-oval", lap(1500), day);
    expect(first.xp?.xp).toBe(XP_RULES.personalBest);
    const second = recordTimeTrialLap(first.records, ID, "proving-oval", lap(1400), day);
    expect(second.newBest).toBe(true);
    expect(second.xp).toBeUndefined();
    // The same track in another series that day: still the same track, no XP.
    const other = recordTimeTrialLap(
      second.records,
      "proving-oval.gt.cft",
      "proving-oval",
      lap(1450),
      day,
    );
    expect(other.xp).toBeUndefined();
    // Another track pays; the next day pays again; back to the 19th pays nothing.
    expect(
      recordTimeTrialLap(other.records, "dustvale-bowl.stock", "dustvale-bowl", lap(900), day).xp,
    ).toBeDefined();
    const next = recordTimeTrialLap(other.records, ID, "proving-oval", lap(1300), "2026-12-20");
    expect(next.xp).toBeDefined();
    const back = recordTimeTrialLap(next.records, ID, "proving-oval", lap(1200), day);
    expect(back.newBest).toBe(true);
    expect(back.xp).toBeUndefined();
  });

  it("reads saved records back and drops anything broken", () => {
    const r = recordTimeTrialLap(
      EMPTY_TIME_TRIAL_RECORDS,
      ID,
      "proving-oval",
      lap(1500),
      "2026-12-19",
    );
    expect(parseTimeTrialRecords(JSON.parse(JSON.stringify(r.records)))).toEqual(r.records);
    expect(parseTimeTrialRecords("nonsense")).toEqual(EMPTY_TIME_TRIAL_RECORDS);
    expect(
      parseTimeTrialRecords({
        bests: { a: { steps: -1, day: "x" }, b: { steps: 1.5, day: "x" }, c: { steps: 10 } },
        rewarded: [1, "2026-12-19|proving-oval"],
      }),
    ).toEqual({ bests: {}, rewarded: ["2026-12-19|proving-oval"] });
    const many = Array.from({ length: PB_DAYS_KEPT + 20 }, (_, i) => `d${i}|t`);
    expect(parseTimeTrialRecords({ bests: {}, rewarded: many }).rewarded).toHaveLength(
      PB_DAYS_KEPT,
    );
  });

  it("records a best in the profile with its XP and the time-trial challenges", () => {
    const day = "2026-12-19";
    const recorded = recordTimeTrial(newProfile(), day, {
      id: ID,
      trackId: "proving-oval",
      series: "stock",
      road: false,
      steps: 1500,
      valid: true,
    });
    expect(recorded.newBest).toBe(true);
    expect(recorded.lines[0]).toMatchObject({ source: "personalBest", xp: XP_RULES.personalBest });
    expect(recorded.profile.xp).toBe(recorded.lines.reduce((s, l) => s + l.xp, 0));
    const loaded = parseProfile(serializeProfile(recorded.profile));
    expect(loaded.load).toBe("ok");
    expect(loaded.profile.timeTrial.bests[ID]?.steps).toBe(1500);
    // A slower lap changes nothing.
    const slower = recordTimeTrial(recorded.profile, day, {
      id: ID,
      trackId: "proving-oval",
      series: "stock",
      road: false,
      steps: 1600,
      valid: true,
    });
    expect(slower.newBest).toBe(false);
    expect(slower.profile).toBe(recorded.profile);
  });
});

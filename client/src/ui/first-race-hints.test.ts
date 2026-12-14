import { describe, expect, it } from "vitest";
import { memoryStore } from "../platform/platform.js";
import {
  FirstRaceHints,
  HINT_GAP_SECONDS,
  HINT_SECONDS,
  HINTS_KEY,
  type HintFrame,
  type HintId,
  loadSeenHints,
  saveSeenHints,
} from "./first-race-hints.js";

const DT = 1 / 60;
const RACING: HintFrame = {
  raceSeconds: 0,
  countdown: 0,
  finished: false,
  speed: 40,
  draft: 0,
  boxHint: false,
};

/** Runs `seconds` of frames; returns the hints that started, in order. */
function run(
  hints: FirstRaceHints,
  seconds: number,
  frame: (t: number) => Partial<HintFrame>,
  enabled = true,
): HintId[] {
  const started: HintId[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const id = hints.update({ ...RACING, raceSeconds: t, ...frame(t) }, DT, enabled);
    if (id) started.push(id);
  }
  return started;
}

describe("first-race hints (prompt 18 part C)", () => {
  it("'Tap to steer' shows once, a second after the start, for its time", () => {
    const hints = new FirstRaceHints(new Set());
    expect(run(hints, 0.9, () => ({}))).toEqual([]);
    expect(run(hints, 0.3, () => ({ raceSeconds: 1 }))).toEqual(["steer"]);
    expect(hints.current).toBe("steer");
    run(hints, HINT_SECONDS, () => ({ raceSeconds: 2 }));
    expect(hints.current).toBeUndefined();
    hints.reset();
    expect(run(hints, 20, (t) => ({ raceSeconds: t }))).toEqual([]);
  });

  it("nothing during the countdown, after the flag or when switched off", () => {
    const hints = new FirstRaceHints(new Set());
    expect(run(hints, 5, () => ({ countdown: 3, raceSeconds: 0 }))).toEqual([]);
    expect(run(hints, 5, () => ({ finished: true, raceSeconds: 30 }))).toEqual([]);
    expect(run(hints, 20, (t) => ({ raceSeconds: t, draft: 1, boxHint: true }), false)).toEqual([]);
    expect(hints.seen.size).toBe(0);
  });

  it("draft, tyres and reverse show when they first apply, one at a time with a gap", () => {
    const hints = new FirstRaceHints(new Set<HintId>(["steer"]));
    // Drafting from 10 s, worn tyres from 12 s: the tyre hint waits for the draft hint.
    const started = run(hints, 30, (t) => ({
      raceSeconds: 10 + t,
      draft: 0.5,
      boxHint: t > 2,
    }));
    expect(started).toEqual(["draft", "tyres"]);
    // Stopped for 3 s: the reverse hint.
    expect(run(hints, 2.5, (t) => ({ raceSeconds: 60 + t, speed: 0 }))).toEqual([]);
    expect(run(hints, 1, (t) => ({ raceSeconds: 63 + t, speed: 0 }))).toEqual(["reverse"]);
    expect(HINT_GAP_SECONDS).toBeGreaterThan(0);
  });

  it("the seen hints are saved and loaded (bad data ignored)", () => {
    const store = memoryStore();
    expect(loadSeenHints(store).size).toBe(0);
    saveSeenHints(store, new Set<HintId>(["tyres", "steer"]));
    expect([...loadSeenHints(store)].sort()).toEqual(["steer", "tyres"]);
    store.set(HINTS_KEY, "{oops");
    expect(loadSeenHints(store).size).toBe(0);
    store.set(HINTS_KEY, JSON.stringify(["steer", "nonsense", 3]));
    expect([...loadSeenHints(store)]).toEqual(["steer"]);
  });
});

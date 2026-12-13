// CH1 (prompt 16 part C): points, the fastest-lap rule and every tie-break.
import { describe, expect, it } from "vitest";
import {
  championshipStandings,
  FASTEST_LAP_BONUS,
  fastestLapEntrant,
  POINTS_BY_POSITION,
  positionPoints,
  type RoundEntry,
  type RoundResult,
  roundPoints,
} from "./points.js";

/** A round where `order` finished in that order (all finished, no laps). */
const round = (index: number, order: readonly string[], extra: Partial<RoundEntry>[] = []) =>
  ({
    round: index,
    trackId: "proving-oval",
    entries: order.map((entrant, i) => ({
      entrant,
      position: i + 1,
      finished: true,
      ...(extra[i] ?? {}),
    })),
  }) satisfies RoundResult;

describe("CH1: points", () => {
  it("scores 30, 24, 20, 17, 15, 13, 11, 9, 7, 5, 3, 1 down a 12-car field", () => {
    expect(POINTS_BY_POSITION).toEqual([30, 24, 20, 17, 15, 13, 11, 9, 7, 5, 3, 1]);
    expect(POINTS_BY_POSITION.map((_, i) => positionPoints(i + 1, true))).toEqual([
      ...POINTS_BY_POSITION,
    ]);
    // Each place is worth at least as much as the next; every place scores.
    for (let i = 1; i < POINTS_BY_POSITION.length; i++) {
      expect(POINTS_BY_POSITION[i - 1]).toBeGreaterThan(POINTS_BY_POSITION[i] as number);
    }
  });

  it("gives nothing for a DNF, a place outside the table or a nonsense position", () => {
    expect(positionPoints(1, false)).toBe(0);
    expect(positionPoints(13, true)).toBe(0);
    expect(positionPoints(0, true)).toBe(0);
    expect(positionPoints(1.5, true)).toBe(0);
  });

  it("adds the fastest-lap bonus to a finisher, once, and only with the rule on", () => {
    const r = round(0, ["a", "b", "c"], [{ bestLap: 30 }, { bestLap: 29.5 }, { bestLap: 31 }]);
    expect(fastestLapEntrant(r.entries)).toBe("b");
    expect(roundPoints(r).get("b")).toBe(24 + FASTEST_LAP_BONUS);
    expect(roundPoints(r).get("a")).toBe(30);
    expect(roundPoints(r, false).get("b")).toBe(24);
  });

  it("gives no fastest-lap bonus to a car that did not finish (the next fastest finisher gets it)", () => {
    const r: RoundResult = {
      round: 0,
      trackId: "proving-oval",
      entries: [
        { entrant: "a", position: 1, finished: true, bestLap: 30 },
        { entrant: "b", position: 2, finished: false, bestLap: 28 },
      ],
    };
    expect(fastestLapEntrant(r.entries)).toBe("a");
    expect(roundPoints(r).get("b")).toBe(0);
  });

  it("breaks equal fastest laps by who set it first, then by the better finish", () => {
    const first = round(
      0,
      ["a", "b"],
      [
        { bestLap: 30, bestLapAt: 90 },
        { bestLap: 30, bestLapAt: 60 },
      ],
    );
    expect(fastestLapEntrant(first.entries)).toBe("b");
    const same = round(
      0,
      ["a", "b"],
      [
        { bestLap: 30, bestLapAt: 60 },
        { bestLap: 30, bestLapAt: 60 },
      ],
    );
    expect(fastestLapEntrant(same.entries)).toBe("a");
    expect(fastestLapEntrant(round(0, ["a"]).entries)).toBeUndefined();
  });
});

describe("CH1: standings and tie-breaks", () => {
  const ids = ["p", "q", "r", "s"];

  it("adds up the points of every round", () => {
    const rows = championshipStandings(
      ids,
      [round(0, ["p", "q", "r", "s"]), round(1, ["q", "p", "s", "r"])],
      false,
    );
    // p and q each won once and were second once: the latest round (q won) decides; r and s
    // likewise (s was 3rd in the latest round).
    expect(rows.map((r) => [r.entrant, r.points])).toEqual([
      ["q", 54],
      ["p", 54],
      ["s", 37],
      ["r", 37],
    ]);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });

  /** A round from explicit positions (all finished). */
  const at = (index: number, places: Readonly<Record<string, number>>): RoundResult => ({
    round: index,
    trackId: "proving-oval",
    entries: Object.entries(places).map(([entrant, position]) => ({
      entrant,
      position,
      finished: true,
    })),
  });

  it("ties on points: more wins first", () => {
    // q: 1st + 12th = 31; p: 2nd + 9th = 31.
    const rows = championshipStandings(
      ["p", "q"],
      [at(0, { q: 1, p: 2 }), at(1, { p: 9, q: 12 })],
      false,
    );
    expect(rows.map((r) => [r.entrant, r.points, r.wins])).toEqual([
      ["q", 31, 1],
      ["p", 31, 0],
    ]);
  });

  it("ties on points and wins: more second places, and so on down (countback)", () => {
    // a: 2nd + 11th = 27; b: 3rd + 9th = 27; neither won. a has a 2nd place: a ahead,
    // although b beat a in the latest round.
    const rows = championshipStandings(
      ["b", "a"],
      [at(0, { a: 2, b: 3 }), at(1, { b: 9, a: 11 })],
      false,
    );
    expect(rows.map((r) => [r.entrant, r.points, r.wins])).toEqual([
      ["a", 27, 0],
      ["b", 27, 0],
    ]);
    // Deeper down: c 3rd + 12th = 21 and d 4th + 11th... 17 + 3 = 20; make d 5th + 10th = 20.
    // Equal: c 4th + 11th = 20, d 5th + 10th = 20: c has the better (4th) place.
    const deeper = championshipStandings(
      ["d", "c"],
      [at(0, { c: 4, d: 5 }), at(1, { d: 10, c: 11 })],
      false,
    );
    expect(deeper.map((r) => [r.entrant, r.points])).toEqual([
      ["c", 20],
      ["d", 20],
    ]);
  });

  it("ties on every count: the better result in the latest round", () => {
    // a and b swap places over two rounds: identical points and finishes.
    const rows = championshipStandings(
      ["a", "b"],
      [round(0, ["a", "b"]), round(1, ["b", "a"])],
      false,
    );
    expect(rows[0]?.points).toBe(rows[1]?.points);
    expect(rows.map((r) => r.entrant)).toEqual(["b", "a"]);
  });

  it("a DNF counts behind every finisher in the latest-round tie-break", () => {
    const r0 = round(0, ["a", "b"]);
    const r1: RoundResult = {
      round: 1,
      trackId: "proving-oval",
      entries: [
        { entrant: "b", position: 1, finished: false },
        { entrant: "a", position: 2, finished: false },
      ],
    };
    // Points: a 30, b 24 -> not tied; use 0-point rounds to tie: both DNF in both rounds.
    const dnf = (i: number, first: string, second: string): RoundResult => ({
      round: i,
      trackId: "proving-oval",
      entries: [
        { entrant: first, position: 1, finished: false },
        { entrant: second, position: 2, finished: false },
      ],
    });
    const rows = championshipStandings(["a", "b"], [dnf(0, "a", "b"), dnf(1, "b", "a")], false);
    expect(rows.map((r) => r.points)).toEqual([0, 0]);
    expect(rows.map((r) => r.entrant)).toEqual(["b", "a"]);
    expect(championshipStandings(["a", "b"], [r0, r1], false)[0]?.entrant).toBe("a");
  });

  it("ties on everything (no rounds yet): car-number order", () => {
    const rows = championshipStandings(["player", "ai-1", "ai-2"], []);
    expect(rows.map((r) => r.entrant)).toEqual(["player", "ai-1", "ai-2"]);
    expect(rows.every((r) => r.points === 0 && r.lastPosition === undefined)).toBe(true);
  });

  it("counts fastest laps per entrant", () => {
    const rows = championshipStandings(
      ["a", "b"],
      [
        round(0, ["a", "b"], [{ bestLap: 31 }, { bestLap: 30 }]),
        round(1, ["a", "b"], [{ bestLap: 29 }, { bestLap: 30 }]),
      ],
    );
    const byId = Object.fromEntries(rows.map((r) => [r.entrant, r]));
    expect(byId.a?.fastestLaps).toBe(1);
    expect(byId.b?.fastestLaps).toBe(1);
    expect(byId.a?.points).toBe(30 + 30 + FASTEST_LAP_BONUS);
  });
});

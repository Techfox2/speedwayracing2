/**
 * Championship points and standings (prompt 16 part C, docs/game-design/game-modes.md
 * "Championship"). Pure functions of the round results: the client shows them, and a server
 * can re-check them later from the same results.
 *
 * - Points by finishing position: `POINTS_BY_POSITION` (the game's own table, for a field of
 *   up to 12: steep at the front so a win matters, and a point for every place down to
 *   12th, so the back of the field still races for something).
 * - A car that does not finish (DNF) scores nothing.
 * - Fastest lap (optional per season, on by default): `FASTEST_LAP_BONUS` to the driver with
 *   the fastest valid lap of the round, if that driver finished. Equal fastest laps: the one
 *   set first (the lower lap-start time) wins; if still equal, the better finisher.
 * - Ties in the standings break by: more wins, then more second places, and so on down the
 *   positions (countback); then the better result in the latest round; then the lower car
 *   number. Every tie breaks, so the order is total.
 */

/** Points for 1st, 2nd, ... 12th. */
export const POINTS_BY_POSITION: readonly number[] = [30, 24, 20, 17, 15, 13, 11, 9, 7, 5, 3, 1];
/** Points for the fastest lap of a round (when the season uses the rule). */
export const FASTEST_LAP_BONUS = 2;

/** One car's result in a round. */
export interface RoundEntry {
  /** Who drove it (`ChampionshipEntrant.id`). */
  readonly entrant: string;
  /** Finishing position, 1 = winner (DNFs are classified behind every finisher). */
  readonly position: number;
  readonly finished: boolean;
  /** Fastest valid lap, s (undefined: none). */
  readonly bestLap?: number;
  /** Race time when that lap started, s, to break equal fastest laps (who set it first). */
  readonly bestLapAt?: number;
}

/** A finished round. */
export interface RoundResult {
  /** Index in the calendar (0-based). */
  readonly round: number;
  readonly trackId: string;
  readonly entries: readonly RoundEntry[];
}

/** Points for a finishing position (0 outside the table or for a DNF). */
export function positionPoints(position: number, finished: boolean): number {
  if (!finished || !Number.isInteger(position) || position < 1) return 0;
  return POINTS_BY_POSITION[position - 1] ?? 0;
}

/** Who gets the fastest-lap bonus in a round, if anyone (see the module comment). */
export function fastestLapEntrant(entries: readonly RoundEntry[]): string | undefined {
  let best: RoundEntry | undefined;
  for (const e of entries) {
    if (!e.finished || e.bestLap === undefined || !(e.bestLap > 0)) continue;
    if (best === undefined || isFaster(e, best)) best = e;
  }
  return best?.entrant;
}

function isFaster(a: RoundEntry, b: RoundEntry): boolean {
  const lapA = a.bestLap as number;
  const lapB = b.bestLap as number;
  if (lapA !== lapB) return lapA < lapB;
  const atA = a.bestLapAt ?? Number.POSITIVE_INFINITY;
  const atB = b.bestLapAt ?? Number.POSITIVE_INFINITY;
  if (atA !== atB) return atA < atB;
  return a.position < b.position;
}

/** Points each entrant scored in one round (every entrant of the round has a value). */
export function roundPoints(result: RoundResult, fastestLapRule = true): Map<string, number> {
  const points = new Map<string, number>();
  for (const e of result.entries) points.set(e.entrant, positionPoints(e.position, e.finished));
  if (fastestLapRule) {
    const fastest = fastestLapEntrant(result.entries);
    if (fastest !== undefined) points.set(fastest, (points.get(fastest) ?? 0) + FASTEST_LAP_BONUS);
  }
  return points;
}

/** One row of the championship standings. */
export interface StandingsRow {
  /** 1 = leader. */
  readonly rank: number;
  readonly entrant: string;
  readonly points: number;
  readonly wins: number;
  /** How many times it finished 1st, 2nd, ... (index 0 = wins); DNFs are not counted. */
  readonly finishes: readonly number[];
  /** Its position in the latest round it raced (undefined: none). */
  readonly lastPosition: number | undefined;
  readonly fastestLaps: number;
}

/**
 * The standings after `rounds`, for `entrants` (ids in car-number order: the last
 * tie-break), best first. Entrants with no results score 0.
 */
export function championshipStandings(
  entrants: readonly string[],
  rounds: readonly RoundResult[],
  fastestLapRule = true,
): StandingsRow[] {
  const size = POINTS_BY_POSITION.length;
  const rows = entrants.map((entrant) => ({
    entrant,
    points: 0,
    finishes: new Array<number>(size).fill(0),
    lastPosition: undefined as number | undefined,
    lastRound: -1,
    fastestLaps: 0,
  }));
  const byId = new Map(rows.map((r) => [r.entrant, r]));
  for (const round of rounds) {
    const points = roundPoints(round, fastestLapRule);
    const fastest = fastestLapRule ? fastestLapEntrant(round.entries) : undefined;
    for (const e of round.entries) {
      const row = byId.get(e.entrant);
      if (!row) continue;
      row.points += points.get(e.entrant) ?? 0;
      if (e.finished && e.position >= 1 && e.position <= size) {
        row.finishes[e.position - 1] = (row.finishes[e.position - 1] ?? 0) + 1;
      }
      if (round.round >= row.lastRound) {
        row.lastRound = round.round;
        // A DNF counts as behind every finisher in the latest-round tie-break.
        row.lastPosition = e.finished ? e.position : size + e.position;
      }
      if (fastest === e.entrant) row.fastestLaps++;
    }
  }
  const order = new Map(entrants.map((id, i) => [id, i]));
  const sorted = [...rows].sort((a, b) => compareRows(a, b, order));
  return sorted.map((r, i) => ({
    rank: i + 1,
    entrant: r.entrant,
    points: r.points,
    wins: r.finishes[0] ?? 0,
    finishes: r.finishes,
    lastPosition: r.lastPosition,
    fastestLaps: r.fastestLaps,
  }));
}

interface RowForSort {
  readonly entrant: string;
  readonly points: number;
  readonly finishes: readonly number[];
  readonly lastPosition: number | undefined;
}

/** Negative if `a` ranks ahead of `b` (see the module comment for the order of tie-breaks). */
function compareRows(a: RowForSort, b: RowForSort, order: ReadonlyMap<string, number>): number {
  if (a.points !== b.points) return b.points - a.points;
  for (let k = 0; k < a.finishes.length; k++) {
    const diff = (b.finishes[k] ?? 0) - (a.finishes[k] ?? 0);
    if (diff !== 0) return diff;
  }
  const lastA = a.lastPosition ?? Number.POSITIVE_INFINITY;
  const lastB = b.lastPosition ?? Number.POSITIVE_INFINITY;
  if (lastA !== lastB) return lastA - lastB;
  return (order.get(a.entrant) ?? 0) - (order.get(b.entrant) ?? 0);
}

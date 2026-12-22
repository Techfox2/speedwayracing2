import {
  CHAMPIONSHIP_DRIVERS,
  type GtMakeId,
  isGtMake,
  lapDistance,
  type RaceCar,
  type RaceConfig,
  type RaceResult,
  type RaceState,
  raceResults,
  type SeriesId,
  STEPS_PER_SECOND,
  type Track,
} from "@game/shared";

/** Below this speed, time gaps are estimated as if the car were doing it, m/s. */
const MIN_GAP_SPEED = 20;

/**
 * The drivers by grid slot (prompt 16; in quick races too since prompt 22): the car number,
 * a short label for the HUD (the family name) and the full name for the results.
 */
export interface CarName {
  readonly number: string;
  readonly short: string;
  readonly full: string;
}
export type CarNames = readonly (CarName | undefined)[];

/**
 * Names by grid slot of a championship round's entrants: number, surname (HUD) and full
 * name (results). The player's slot is labelled "You" by `carLabel` whatever it holds.
 */
export function entrantNames(
  grid: readonly { readonly name: string; readonly number: string }[],
): CarNames {
  return grid.map(nameOf);
}

/**
 * The drivers of a quick race (prompt 22): the series' championship drivers, each with their
 * own number. In grid order, so they wear the same livery as in a season; in SRL GT each
 * drives their own make as long as one of the make's drivers is left.
 */
export function quickRaceNames(config: RaceConfig, cars: number, player: number): CarNames {
  const free = [...(CHAMPIONSHIP_DRIVERS[config.carClass as SeriesId] ?? [])];
  return Array.from({ length: cars }, (_, slot) => {
    if (slot === player) return undefined;
    const make = config.makes?.[slot];
    const i = make === undefined ? 0 : free.findIndex((d) => d.make === make);
    const [driver] = free.splice(Math.max(0, i), 1);
    return driver && nameOf(driver);
  });
}

function nameOf(driver: { readonly name: string; readonly number: string }): CarName {
  return {
    number: driver.number,
    short: driver.name.split(" ").pop() ?? driver.name,
    full: driver.name,
  };
}

/** The player's name from the player card (prompt 21 part B), for the results. */
let playerName = "You";

export function setPlayerName(name: string): void {
  playerName = name;
}

/**
 * Label of a car in the HUD and results: the player is "You" in the HUD and their card's
 * name in the results, AI cars the driver's name (short in the HUD, full in the results), or
 * "Car N" without one.
 */
export function carLabel(
  car: Pick<RaceCar, "id" | "driver">,
  names?: CarNames,
  full = false,
): string {
  if (car.driver.kind === "human") return full ? playerName : "You";
  const name = names?.[car.id];
  if (name) return full ? `#${name.number} ${name.full}` : name.short;
  return `Car ${carNumber(car.id)}`;
}

/** Number shown on an AI car (its grid slot, counted from 1). */
export function carNumber(id: number): number {
  return id + 1;
}

export interface StandingRow {
  readonly position: number;
  readonly carId: number;
  readonly label: string;
  readonly isPlayer: boolean;
  /** Gap to the car one place ahead: "" for the leader, "+0.8", "+1 lap", "DNF". */
  readonly gap: string;
  /** SRL GT make of the car (prompt 17); undefined in single-make series. */
  readonly make?: GtMakeId | undefined;
}

/** The GT make a car races, from the race config (prompt 17). */
export function carMake(race: RaceState, carId: number): GtMakeId | undefined {
  const make = race.config.makes?.[carId];
  return make !== undefined && isGtMake(make) ? make : undefined;
}

export function lapsText(laps: number): string {
  return `+${laps} lap${laps === 1 ? "" : "s"}`;
}

function totalDistance(track: Track, car: RaceCar): number {
  return car.progress.lapsCompleted * track.length + lapDistance(track, car.progress, car.point);
}

/** Live standings, in race order, with the gap to the car ahead. */
export function standings(race: RaceState, track: Track, names?: CarNames): StandingRow[] {
  const results = raceResults(race, track);
  return results.map((r, i): StandingRow => {
    const car = race.cars[r.carId] as RaceCar;
    const ahead = i > 0 ? (race.cars[(results[i - 1] as RaceResult).carId] as RaceCar) : undefined;
    return {
      position: r.position,
      carId: r.carId,
      label: carLabel(car, names),
      isPlayer: car.driver.kind === "human",
      gap: ahead === undefined ? "" : gapText(track, car, ahead),
      make: carMake(race, r.carId),
    };
  });
}

function gapText(track: Track, car: RaceCar, ahead: RaceCar): string {
  if (car.dnf) return "DNF";
  if (car.finishStep !== undefined && ahead.finishStep !== undefined) {
    const laps = ahead.progress.lapsCompleted - car.progress.lapsCompleted;
    if (laps > 0) return lapsText(laps);
    return `+${((car.finishStep - ahead.finishStep) / STEPS_PER_SECOND).toFixed(1)}`;
  }
  const behind = totalDistance(track, ahead) - totalDistance(track, car);
  if (behind >= track.length) return lapsText(Math.floor(behind / track.length));
  const seconds = Math.max(0, behind) / Math.max(car.car.speed, MIN_GAP_SPEED);
  return `+${seconds.toFixed(1)}`;
}

export interface ClassificationRow {
  readonly position: number;
  readonly carId: number;
  readonly label: string;
  readonly isPlayer: boolean;
  /**
   * Total time for lead-lap finishers (a track-limit penalty included and shown, e.g.
   * "1:42.300 (+3 s)"), "+N laps" for lapped cars, "DNF", or "Running".
   */
  readonly time: string;
  readonly bestLap: number | undefined;
  readonly finished: boolean;
  /** Pit stops made (prompt 15). */
  readonly stops: number;
  /** SRL GT make of the car (prompt 17). */
  readonly make?: GtMakeId | undefined;
}

/** Full race classification for the results screen. */
export function classification(
  race: RaceState,
  track: Track,
  formatTime: (seconds: number | undefined) => string,
  names?: CarNames,
): ClassificationRow[] {
  return raceResults(race, track).map((r) => {
    const car = race.cars[r.carId] as RaceCar;
    let time: string;
    if (r.dnf) time = "DNF";
    else if (!r.finished) time = "Running";
    else if (r.lapsDown > 0) time = lapsText(r.lapsDown);
    else time = formatTime(r.totalSeconds);
    if (r.penaltySeconds > 0 && !r.dnf) time += ` (+${r.penaltySeconds} s)`;
    return {
      position: r.position,
      carId: r.carId,
      label: carLabel(car, names, true),
      isPlayer: car.driver.kind === "human",
      time,
      bestLap: r.bestLapSeconds,
      finished: r.finished || r.dnf,
      stops: r.pitStops,
      make: carMake(race, r.carId),
    };
  });
}

/** What the venue's timing tower shows: a heading and car numbers in race order. */
export interface TowerRows {
  readonly heading: string;
  readonly order: readonly string[];
  /** Each row's GT make, in the same order (prompt 17); absent in single-make series. */
  readonly makes?: readonly (GtMakeId | undefined)[];
}

/**
 * The timing tower's text for a race: "GRID" before the start, the leader's lap while
 * racing, "FINISH" once the flag is out; then every car's number from the leader down (the
 * player shows as `playerNumber`).
 */
export function towerRows(
  race: RaceState,
  track: Track,
  playerNumber: string,
  names?: CarNames,
): TowerRows {
  const rows = standings(race, track);
  const order = rows.map((r) =>
    r.isPlayer ? playerNumber : (names?.[r.carId]?.number ?? String(carNumber(r.carId))),
  );
  const makes = race.config.makes ? { makes: rows.map((r) => r.make) } : {};
  if (race.phase === "countdown") return { heading: "GRID", order, ...makes };
  if (race.flagStep !== undefined) return { heading: "FINISH", order, ...makes };
  const leader = rows[0] ? (race.cars[rows[0].carId] as RaceCar) : undefined;
  const lap = Math.min((leader?.progress.lapsCompleted ?? 0) + 1, race.config.laps);
  return { heading: `LAP ${lap}/${race.config.laps}`, order, ...makes };
}

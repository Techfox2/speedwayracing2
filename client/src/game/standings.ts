import {
  lapDistance,
  type RaceCar,
  type RaceResult,
  type RaceState,
  raceResults,
  STEPS_PER_SECOND,
  type Track,
} from "@game/shared";

/** Below this speed, time gaps are estimated as if the car were doing it, m/s. */
const MIN_GAP_SPEED = 20;

/** Label of a car in the HUD and results: the player is "You", AI cars "Car N". */
export function carLabel(car: Pick<RaceCar, "id" | "driver">): string {
  return car.driver.kind === "human" ? "You" : `Car ${carNumber(car.id)}`;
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
}

export function lapsText(laps: number): string {
  return `+${laps} lap${laps === 1 ? "" : "s"}`;
}

function totalDistance(track: Track, car: RaceCar): number {
  return car.progress.lapsCompleted * track.length + lapDistance(track, car.progress, car.point);
}

/** Live standings, in race order, with the gap to the car ahead. */
export function standings(race: RaceState, track: Track): StandingRow[] {
  const results = raceResults(race, track);
  return results.map((r, i): StandingRow => {
    const car = race.cars[r.carId] as RaceCar;
    const ahead = i > 0 ? (race.cars[(results[i - 1] as RaceResult).carId] as RaceCar) : undefined;
    return {
      position: r.position,
      carId: r.carId,
      label: carLabel(car),
      isPlayer: car.driver.kind === "human",
      gap: ahead === undefined ? "" : gapText(track, car, ahead),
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
  /** Total time for lead-lap finishers, "+N laps" for lapped cars, "DNF", or "Running". */
  readonly time: string;
  readonly bestLap: number | undefined;
  readonly finished: boolean;
}

/** Full race classification for the results screen. */
export function classification(
  race: RaceState,
  track: Track,
  formatTime: (seconds: number | undefined) => string,
): ClassificationRow[] {
  return raceResults(race, track).map((r) => {
    const car = race.cars[r.carId] as RaceCar;
    let time: string;
    if (r.dnf) time = "DNF";
    else if (!r.finished) time = "Running";
    else if (r.lapsDown > 0) time = lapsText(r.lapsDown);
    else time = formatTime(r.totalSeconds);
    return {
      position: r.position,
      carId: r.carId,
      label: carLabel(car),
      isPlayer: car.driver.kind === "human",
      time,
      bestLap: r.bestLapSeconds,
      finished: r.finished || r.dnf,
    };
  });
}

// Prints the AI benchmark. Run from the repo root with `pnpm bench:ai` (builds
// @game/shared first, then imports the compiled benchmark from dist/).
// Optional arguments: number of seeds per row (default 20) and one track id, e.g.
// `pnpm bench:ai 50` or `pnpm bench:ai 6 dustvale-bowl`. Every track by default: the Proving
// Oval at 10 laps (targets A1–A5), each SRL Stock track at its middle lap choice (T5).
// A car class first runs that class on the tracks that host it (prompt 10, target O8):
// `pnpm bench:ai open` or `pnpm bench:ai open 6 brinecliff-speedway`.

import {
  createRace,
  DEFAULT_RACE_CONFIG,
  resolveRaceConfig,
  stepRace,
  TRACK_LIST,
} from "../dist/index.js";
import {
  field,
  mixedField,
  positionOf,
  runRace,
  seeds,
  summarise,
} from "../dist/testing/ai-bench.js";

const args = process.argv.slice(2);
const CAR_CLASS = ["open", "stock", "gt"].includes(args[0]) ? args.shift() : "stock";
const SEED_COUNT = Number(args[0] ?? 20);
const ONLY = args[1];
const list = seeds(SEED_COUNT);
/** The Proving Oval's AI targets are measured over 10 laps; other tracks use the middle choice. */
const lapsFor = (data) => {
  if (CAR_CLASS === "open") return data.openLaps?.choices[1];
  if (CAR_CLASS === "gt") return data.gtLaps?.choices[1];
  // Open-only tracks (Port Vellamy) have no stock laps and are skipped.
  return data.def.id === "proving-oval" ? 10 : data.laps?.choices[1];
};

const row = (summary) => ({
  races: summary.races,
  "finish spread (s)": summary.spreadSeconds.toFixed(1),
  "overtakes/race": summary.overtakesPerRace.toFixed(1),
  "after lap 1": summary.lateOvertakesPerRace.toFixed(1),
  "contacts/car/lap": summary.contactsPerCarLap.toFixed(3),
  "after-flag contacts/race": summary.coolDownContactsPerRace.toFixed(1),
  "grass laps": `${(summary.grassLapShare * 100).toFixed(1)}%`,
  "wall laps": `${(summary.wallLapShare * 100).toFixed(1)}%`,
  DNFs: summary.dnfs,
  "invalid laps": summary.invalidLaps,
  "spins/car/race (A6)": Object.entries(summary.spinsPerCar)
    .map(([d, v]) => `${d} ${v.toFixed(2)}`)
    .join(", "),
});

function benchTrack(data) {
  const started = performance.now();
  const trackId = data.def.id;
  const LAPS = lapsFor(data);
  console.log(
    `\n== AI benchmark: ${data.def.name}, 12 cars, ${LAPS} laps, ${SEED_COUNT} seeds per row (${CAR_CLASS} car)\n`,
  );
  const table = {};
  for (const difficulty of ["easy", "medium"]) {
    const stats = list.map((seed) =>
      runRace({ seed, laps: LAPS, trackId, carClass: CAR_CLASS, drivers: field(difficulty, 12) }),
    );
    table[`${difficulty} (12 AI)`] = row(summarise(difficulty, stats));
  }
  const mixed = list.map((seed) =>
    runRace({ seed, laps: LAPS, trackId, carClass: CAR_CLASS, drivers: mixedField(12, seed) }),
  );
  table["mixed (6 easy + 6 medium)"] = row(summarise("mixed", mixed));
  console.table(table);

  const meanPosition = (stats, spec) => {
    let sum = 0;
    let count = 0;
    for (const s of stats) {
      for (const r of s.results) {
        if (s.drivers[r.carId] === spec) {
          sum += r.position;
          count++;
        }
      }
    }
    return (sum / count).toFixed(2);
  };
  console.log(
    `Mixed races: mean position Medium ${meanPosition(mixed, "medium")}, Easy ${meanPosition(mixed, "easy")}; Medium wins ${
      mixed.filter((s) => s.drivers[s.results[0].carId] === "medium").length
    }/${mixed.length}\n`,
  );

  const vsBench = {};
  for (const difficulty of ["easy", "medium"]) {
    const stats = list.map((seed) =>
      runRace({
        seed,
        laps: LAPS,
        trackId,
        carClass: CAR_CLASS,
        drivers: field(difficulty, 11, true),
      }),
    );
    const positions = stats.map((s) => positionOf(s, "human")).sort((a, b) => a - b);
    const median = (positions[(positions.length - 1) >> 1] + positions[positions.length >> 1]) / 2;
    vsBench[`bench driver vs 11 ${difficulty}`] = {
      wins: `${positions.filter((p) => p === 1).length}/${positions.length}`,
      "median position": median,
      best: positions[0],
      worst: positions[positions.length - 1],
      ...row(summarise(difficulty, stats)),
    };
  }
  console.log(
    trackId === "proving-oval" && CAR_CLASS === "stock"
      ? "Bench driver (centre lane, flat out, turn speed cap 78 m/s), starting last:"
      : "Bench driver (centre lane, grip plan at 97%), starting last:",
  );
  console.table(vsBench);
  console.log(`(${((performance.now() - started) / 1000).toFixed(1)} s)`);

  // Cost of one physics step of a 12-car race (11 Medium AI + an idle player), in Node.

  const perfConfig = {
    ...DEFAULT_RACE_CONFIG,
    trackId,
    carClass: CAR_CLASS,
    opponents: 11,
    aiDifficulty: "medium",
    laps: LAPS,
    seed: 1,
  };
  const { track, params } = resolveRaceConfig(perfConfig);
  let race = createRace(perfConfig, track);
  for (let i = 0; i < 600; i++) race = stepRace(race, [], track, params); // warm up
  const STEPS = 6000;
  const t0 = performance.now();
  for (let i = 0; i < STEPS; i++) race = stepRace(race, [], track, params);
  const perStep = (performance.now() - t0) / STEPS;
  console.log(
    `Step time, 12 cars (Node ${process.versions.node}): ${(perStep * 1000).toFixed(0)} µs per step (${((perStep / (1000 / 60)) * 100).toFixed(1)}% of a 60 Hz frame)`,
  );
}

for (const data of TRACK_LIST) {
  if (lapsFor(data) === undefined) continue; // the class does not race here
  if (ONLY === undefined || data.def.id === ONLY) benchTrack(data);
}

// Prints the handling benchmark table. Run from the repo root with `pnpm bench:handling`
// (builds @game/shared first, then imports the compiled benchmark from dist/).
import { runHandlingBenchmark } from "../dist/testing/handling-bench.js";

const KMH = 3.6;
const results = runHandlingBenchmark();
const best = Math.min(...results.map((r) => r.lapTime ?? Number.POSITIVE_INFINITY));
const rows = results.map((r) => ({
  run: r.name,
  "lap (s)": r.lapTime === undefined ? "DNF" : r.lapTime.toFixed(2),
  "vs best": r.lapTime === undefined ? "" : `+${(((r.lapTime - best) / best) * 100).toFixed(1)}%`,
  "wall steps/lap": Math.round(r.wallStepsPerLap),
  "grass steps/lap": Math.round(r.grassStepsPerLap),
  "min km/h": Math.round(r.minSpeed * KMH),
  "max wide (m)": r.maxWide.toFixed(1),
}));
console.table(rows);

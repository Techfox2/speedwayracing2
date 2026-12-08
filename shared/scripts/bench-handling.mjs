// Prints the handling benchmark table and the drafting table. Run from the repo root with `pnpm bench:handling`
// (builds @game/shared first, then imports the compiled benchmark from dist/).
import { STOCK_CAR } from "../dist/index.js";
import { BACK_STRAIGHT_END, runDraftBenchmark } from "../dist/testing/draft-bench.js";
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

// Drafting (targets D1–D3): two- and three-car runs on the back straight and whole laps.
const draft = runDraftBenchmark();
const length = 2 * STOCK_CAR.halfLength;
const gapCell = (gap) => `${gap.toFixed(1)} m (${(gap / length).toFixed(2)} cars)`;
const straightRow = (r) => ({
  start: `${r.startLengths} car lengths`,
  "pulled out at (m before turn)":
    r.pulledOutAt === undefined ? "-" : Math.round(BACK_STRAIGHT_END - r.pulledOutAt),
  "gap at turn": gapCell(r.gapAtTurn),
  "gap mid-turn": gapCell(r.gapAtApex),
  "top km/h": Math.round(r.topSpeed * KMH),
});
console.log(
  "\nDrafting: gap = lead car's tail to trailing car's nose (negative = alongside or ahead)",
);
const straights = {};
for (const { draft: d, noDraft } of draft.close) {
  straights[d.name] = straightRow(d);
  straights[noDraft.name] = straightRow(noDraft);
}
straights[draft.passWithRun.name] = straightRow(draft.passWithRun);
straights[draft.pullOutNoRun.name] = straightRow(draft.pullOutNoRun);
straights[draft.stayBehindNoRun.name] = straightRow(draft.stayBehindNoRun);
console.table(straights);
const soloLap = draft.lines[0].leadLapTime;
console.table(
  draft.lines.map((l) => ({
    line: `${l.cars} car${l.cars > 1 ? "s" : ""}`,
    "lap (s)": l.leadLapTime.toFixed(3),
    "vs alone": l.cars === 1 ? "" : `${(l.leadLapTime - soloLap).toFixed(3)} s`,
    contacts: l.contacts,
  })),
);

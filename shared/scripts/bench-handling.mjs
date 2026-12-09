// Prints the handling benchmark table and the drafting table. Run from the repo root with `pnpm bench:handling`
// (builds @game/shared first, then imports the compiled benchmark from dist/).
import { STOCK_CAR } from "../dist/index.js";
import { DRAFT_STRAIGHT_END, runDraftBenchmark } from "../dist/testing/draft-bench.js";
import {
  DRAFT_SPEED,
  LANES,
  runHandlingBenchmark,
  turnEntry,
} from "../dist/testing/handling-bench.js";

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
  "max slip (°)": ((r.maxSlip * 180) / Math.PI).toFixed(2),
}));
console.table(rows);

// Turn 1 from a given entry speed, flat out (targets B2, B4, B5): turn entry (the spiral)
// against the middle of the turn. "wide" = furthest outside the lane (negative = inside).
console.log("\nTurn 1, flat out from the entry speed: spiral entry vs constant-radius part");
const entryRows = {};
for (const speed of [STOCK_CAR.topSpeed, DRAFT_SPEED]) {
  for (const lane of LANES) {
    const t = turnEntry(lane, speed);
    const deg = (a) => ((a * 180) / Math.PI).toFixed(2);
    entryRows[`${lane} ${speed} m/s`] = {
      "entry slip (°)": deg(t.entry.maxSlip),
      "entry wide (m)": t.entry.maxWide.toFixed(2),
      "mid slip (°)": deg(t.middle.maxSlip),
      "mid wide (m)": t.middle.maxWide.toFixed(2),
      wall: t.wall ? "yes" : "",
    };
  }
}
console.table(entryRows);

// Drafting (targets D1–D3): two- and three-car runs on the back straight and whole laps.
const draft = runDraftBenchmark();
const length = 2 * STOCK_CAR.halfLength;
const gapCell = (gap) => `${gap.toFixed(1)} m (${(gap / length).toFixed(2)} cars)`;
const straightRow = (r) => ({
  start: `${r.startLengths} car lengths`,
  "pulled out at (m before turn)":
    r.pulledOutAt === undefined ? "-" : Math.round(DRAFT_STRAIGHT_END - r.pulledOutAt),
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

// Prints the handling benchmark table and the drafting table. Run from the repo root with `pnpm bench:handling`
// (builds @game/shared first, then imports the compiled benchmark from dist/).
// Proving Oval first (targets B1–B5, D1–D3), then every SRL Stock track (targets T1–T4).
// Optional argument: one track id, e.g. `pnpm bench:handling dustvale-bowl`.
import {
  BRINECLIFF_SPEEDWAY_DATA,
  BRINECLIFF_SPEEDWAY_LAYOUT,
  DUSTVALE_BOWL_DATA,
  DUSTVALE_BOWL_LAYOUT,
  LARKMOOR_SUPERSPEEDWAY_DATA,
  LARKMOOR_SUPERSPEEDWAY_LAYOUT,
  STOCK_CAR,
} from "../dist/index.js";
import { DRAFT_STRAIGHT_END, runDraftBenchmark } from "../dist/testing/draft-bench.js";
import {
  DRAFT_SPEED,
  LANES,
  runHandlingBenchmark,
  turnEntry,
} from "../dist/testing/handling-bench.js";
import { runTrackBenchmark } from "../dist/testing/track-bench.js";

const only = process.argv[2];
const SRL_TRACKS = [
  [DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT],
  [BRINECLIFF_SPEEDWAY_DATA, BRINECLIFF_SPEEDWAY_LAYOUT],
  [LARKMOOR_SUPERSPEEDWAY_DATA, LARKMOOR_SUPERSPEEDWAY_LAYOUT],
].filter(([data]) => only === undefined || data.def.id === only);

const KMH = 3.6;
const deg = (a) => ((a * 180) / Math.PI).toFixed(2);

if (only === undefined || only === "proving-oval") provingOval();
for (const [data, layout] of SRL_TRACKS) srlTrack(data, layout);

function provingOval() {
  console.log("== Proving Oval");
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
}

// One SRL Stock track: flat out alone (75 m/s), in a draft (80) and at pack speed (85) on
// each lane, a lift to 77 m/s on the inside in a draft, the best clean lap, turn 1 entry
// against mid-turn, and lines of 1–3 drafting cars.
function srlTrack(data, layout) {
  const started = performance.now();
  const bench = runTrackBenchmark(data, layout);
  const def = data.def;
  console.log(
    `\n== ${def.name} (${data.type}, ${Math.round(bench.track.length)} m, ${def.width} m wide)`,
  );
  const best = bench.best?.lapTime ?? Number.POSITIVE_INFINITY;
  console.table(
    bench.runs.map((r) => ({
      run: r.kind === "best" ? `best clean lap: ${r.name}` : r.name,
      "lap (s)": r.lapTime === undefined ? "DNF" : r.lapTime.toFixed(2),
      "vs best":
        r.lapTime === undefined ? "" : `${(((r.lapTime - best) / best) * 100).toFixed(1)}%`,
      "wall steps/lap": Math.round(r.wallStepsPerLap),
      "min km/h": Math.round(r.minSpeed * KMH),
      "min / top": `${Math.round((r.minSpeed / STOCK_CAR.topSpeed) * 100)}%`,
      "max wide (m)": r.maxWide.toFixed(1),
      "max slip (°)": deg(r.maxSlip),
    })),
  );
  console.log(
    "Turn 1 on lap 2: spiral entry vs constant-radius part (slip up to any wall contact)",
  );
  const zones = {};
  for (const z of bench.zones) {
    zones[z.name] = {
      "entry slip (°)": deg(z.entry.maxSlip),
      "entry wide (m)": z.entry.maxWide.toFixed(2),
      "mid slip (°)": deg(z.middle.maxSlip),
      "mid wide (m)": z.middle.maxWide.toFixed(2),
      wall: z.wall ? "yes" : "",
    };
  }
  console.table(zones);
  const solo = bench.lines[0]?.leadLapTime ?? 0;
  console.log(`Drafting lines (centre lane, ${bench.linePlan}):`);
  console.table(
    bench.lines.map((l) => ({
      line: `${l.cars} car${l.cars > 1 ? "s" : ""}`,
      "lap (s)": l.leadLapTime.toFixed(3),
      "vs alone":
        l.cars === 1
          ? ""
          : `${(l.leadLapTime - solo).toFixed(3)} s (${(((l.leadLapTime - solo) / solo) * 100).toFixed(1)}%)`,
      contacts: l.contacts,
    })),
  );
  console.log(`(${((performance.now() - started) / 1000).toFixed(1)} s)`);
}

// Prints the handling benchmark table and the drafting table. Run from the repo root with `pnpm bench:handling`
// (builds @game/shared first, then imports the compiled benchmark from dist/).
// Proving Oval first (targets B1–B5, D1–D3), then every SRL Stock track (targets T1–T4).
// Optional argument: one track id, e.g. `pnpm bench:handling dustvale-bowl`, or `open` for the
// SRL Open open-wheel class against the stock car (prompt 10, targets O1–O6), or `gt` for the
// SRL GT makes (prompt 17, targets G1–G4: balance of performance, categories, character).
import {
  availableGrip,
  BRINECLIFF_SPEEDWAY_DATA,
  BRINECLIFF_SPEEDWAY_LAYOUT,
  buildTrack,
  createCarState,
  DUSTVALE_BOWL_DATA,
  DUSTVALE_BOWL_LAYOUT,
  draftAmount,
  FERNHALLOW_PARK_DATA,
  GT_BALANCE,
  GT_DIMENSIONS,
  GT_MAKE_IDS,
  GT_MAKE_PARAMS,
  LARKMOOR_SUPERSPEEDWAY_DATA,
  LARKMOOR_SUPERSPEEDWAY_LAYOUT,
  OPEN_CAR,
  PORT_VELLAMY_DATA,
  PROVING_OVAL,
  PROVING_OVAL_DATA,
  STOCK_CAR,
  TRACK_LIST,
} from "../dist/index.js";
import { cornerLoss, sawing } from "../dist/testing/corner-bench.js";
import { DRAFT_STRAIGHT_END, runDraftBenchmark } from "../dist/testing/draft-bench.js";
import { driveLaps, laneSetup } from "../dist/testing/driver.js";
import { brakingDistance } from "../dist/testing/driving-bench.js";
import { bestIn, GT_CATEGORIES, gtMakeBench } from "../dist/testing/gt-bench.js";
import {
  DRAFT_SPEED,
  LANES,
  runHandlingBenchmark,
  turnEntry,
} from "../dist/testing/handling-bench.js";
import { contactScenario } from "../dist/testing/spin-bench.js";
import { runTrackBenchmark } from "../dist/testing/track-bench.js";
import { predictLap } from "../dist/testing/track-check.js";

const only = process.argv[2];
const PROVING_OVAL_DATA_DEF = PROVING_OVAL;
const SRL_TRACKS = [
  [DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT],
  [BRINECLIFF_SPEEDWAY_DATA, BRINECLIFF_SPEEDWAY_LAYOUT],
  [LARKMOOR_SUPERSPEEDWAY_DATA, LARKMOOR_SUPERSPEEDWAY_LAYOUT],
].filter(([data]) => only === undefined || data.def.id === only);

const KMH = 3.6;
const deg = (a) => ((a * 180) / Math.PI).toFixed(2);

if (only === "gt") gtMakes();
else if (only === "open") openWheel();
else {
  if (only === undefined || only === "proving-oval") provingOval();
  for (const [data, layout] of SRL_TRACKS) srlTrack(data, layout);
}
if (only === undefined || only === "open") cornerSpeedLoss();

/**
 * Cornering speed loss (prompt 12, targets C2–C5): flat out on each lane from top speed,
 * the lowest speed in the turns against top speed, and the flying-lap time; the centre lane
 * also with sawing at the wheel (C3). Dustvale's turns need the brake, so it is left out.
 */
function cornerSpeedLoss() {
  const started = performance.now();
  const tracks = [
    PROVING_OVAL_DATA_DEF,
    BRINECLIFF_SPEEDWAY_DATA.def,
    LARKMOOR_SUPERSPEEDWAY_DATA.def,
  ];
  for (const params of [STOCK_CAR, OPEN_CAR]) {
    console.log(`\n== Cornering speed loss, ${params.id} car (C2–C5), flat out from top speed`);
    const rows = [];
    for (const def of tracks) {
      const track = buildTrack(def);
      const runs = [
        ...LANES.map((lane) => [lane, cornerLoss(track, params, lane)]),
        ["centre, sawing", cornerLoss(track, params, "centre", sawing(track))],
      ];
      for (const [lane, r] of runs)
        rows.push({
          track: def.name,
          lane,
          "entry km/h": (r.entrySpeed * KMH).toFixed(1),
          "apex km/h": (r.apexSpeed * KMH).toFixed(1),
          "loss (% of top)": (r.lossShare * 100).toFixed(2),
          "lap (s)": r.lapTime?.toFixed(2) ?? "—",
          "wall steps": r.wallSteps,
        });
    }
    console.table(rows);
  }
  console.log(`(${((performance.now() - started) / 1000).toFixed(1)} s)`);
}

/** SRL Open against the stock car: laps (O1, O3), grip (O2), braking (O4), draft (O5), contact (O6). */
function openWheel() {
  const cars = [STOCK_CAR, OPEN_CAR];
  console.log("\n== SRL Open open-wheel class vs the stock car\n");
  const laps = [];
  for (const data of TRACK_LIST.filter((d) => d.openLaps !== undefined)) {
    const track = buildTrack(data.def);
    for (const lane of LANES) {
      const row = { track: data.def.name, lane };
      for (const car of cars) {
        const r = driveLaps(track, car, laneSetup(lane, { kind: "flat" }, track), 2);
        row[`${car.id} lap (s)`] = r.lapTime?.toFixed(2);
        row[`${car.id} wide / slip`] =
          `${r.maxWide.toFixed(1)} m / ${((r.maxSlip * 180) / Math.PI).toFixed(2)}°`;
        row[`${car.id} wall`] = r.wallStepsPerLap;
      }
      row.gain = `${((1 - row["open lap (s)"] / row["stock lap (s)"]) * 100).toFixed(1)}%`;
      laps.push(row);
    }
  }
  console.log("Flat-out laps (O1, O3):");
  console.table(laps);
  console.log("Grip on flat tarmac vs speed, m/s² (O2):");
  console.table(
    [10, 30, 50, 70, 86].map((v) => ({
      "speed (m/s)": v,
      stock: availableGrip(STOCK_CAR, 0, 0, 0, v).toFixed(1),
      open: availableGrip(OPEN_CAR, 0, 0, 0, v).toFixed(1),
      ratio: (availableGrip(OPEN_CAR, 0, 0, 0, v) / availableGrip(STOCK_CAR, 0, 0, 0, v)).toFixed(
        2,
      ),
    })),
  );
  const proving = buildTrack(PROVING_OVAL);
  const moving = (s, v) => {
    const c = createCarState(proving, s, 0);
    return { ...c, speed: v, vx: v * Math.cos(c.heading), vy: v * Math.sin(c.heading) };
  };
  // Prompt 16: on the front straight without the pit lane (driving-bench); the old start,
  // 400 m before turn 1, was still in turn 4's exit and the stock car hit the wall ~54 m in.
  const braking = (car) => brakingDistance(car, car.topSpeed, car.topSpeed / 2);
  const both = (r) => r.hit.endSpeed + r.hitterEndSpeed;
  const spinsAt = (car) => {
    for (let closing = 4; closing <= 30; closing++) {
      if (contactScenario(proving, 745, 50, closing, 1.2, 4, car).hit.spun) return closing;
    }
    return Infinity;
  };
  console.log("Braking, draft and contact (O4–O6):");
  console.table(
    cars.map((car) => ({
      car: car.id,
      "top → half speed (m)": braking(car).toFixed(1),
      "drag saved at 2 / 8 / 15 m": [2, 8, 15]
        .map(
          (gap) =>
            `${(draftAmount(moving(400 - 2 * car.halfLength - gap, 70), moving(400, 70), car) * car.draftStrength * 100).toFixed(1)}%`,
        )
        .join(" / "),
      "push at 10 m/s: speed lost (both cars)": (
        both(contactScenario(proving, 745, 50, 10, 4, 1, car)) -
        both(contactScenario(proving, 745, 50, 10, 0, 1, car))
      ).toFixed(2),
      "rear-quarter spin from (m/s closing)": spinsAt(car),
    })),
  );
}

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

/**
 * SRL GT (prompt 17): the balance-of-performance table, each make's measured categories (G3)
 * and character measures (G4), and the best clean lap of every make on every GT track with
 * the stock and open cars beside them (G1, G2).
 */
function gtMakes() {
  const started = performance.now();
  console.log("\n== SRL GT: the makes (GT_BALANCE and GT_DIMENSIONS in shared/src/car/gt.ts)");
  const cols = [
    "make",
    "engine",
    "length",
    "wheelbase",
    "top km/h",
    "accel",
    "brake",
    "bias",
    "grip",
    "downforce",
    "df front",
    "rear bias",
    "cg→front",
    "yaw inertia",
    "load transfer",
  ];
  console.log(cols.join(" | "));
  for (const m of GT_MAKE_IDS) {
    const d = GT_DIMENSIONS[m];
    const b = GT_BALANCE[m];
    const p = GT_MAKE_PARAMS[m];
    console.log(
      [
        m,
        d.engine,
        d.length,
        d.wheelbase,
        (b.topSpeed * KMH).toFixed(1),
        b.acceleration,
        b.braking,
        b.brakeBias,
        b.lateralGrip,
        b.downforce,
        b.downforceFront,
        b.rearGripBias,
        p.cgToFront,
        p.yawInertia.toFixed(3),
        p.loadTransfer.toFixed(5),
      ].join(" | "),
    );
  }
  const rows = GT_MAKE_IDS.map((m) => gtMakeBench(m));
  console.log("\n== G3: measured categories (best marked *)");
  console.log(["category", ...GT_MAKE_IDS].join(" | "));
  for (const c of GT_CATEGORIES) {
    const best = bestIn(rows, c);
    console.log(
      [c.label, ...rows.map((r) => `${c.value(r).toFixed(2)}${r.make === best ? "*" : ""}`)].join(
        " | ",
      ),
    );
  }
  console.log("\n== G4: character");
  const g4 = [
    ["traction at 15 m/s, 80% grip (throttle)", (r) => r.traction.toFixed(3)],
    ["lift at 90% grip, 40 m/s: yaw gained (°/s)", (r) => r.liftOffYaw.toFixed(1)],
    ["brake 40% at 70% grip, 40 m/s: rear slip gained (°)", (r) => r.brakingSlip.toFixed(1)],
    ["lock-to-lock at 25 m/s: s to half the yaw back", (r) => r.directionChange.toFixed(3)],
  ];
  console.log(["measure", ...GT_MAKE_IDS].join(" | "));
  for (const [label, f] of g4) console.log([label, ...rows.map(f)].join(" | "));
  console.log("\n== G1, G2: best clean lap (s) per GT track");
  console.log(["track", ...GT_MAKE_IDS, "spread", "best", "stock", "open"].join(" | "));
  for (const data of [
    PROVING_OVAL_DATA,
    BRINECLIFF_SPEEDWAY_DATA,
    FERNHALLOW_PARK_DATA,
    PORT_VELLAMY_DATA,
  ]) {
    const track = buildTrack(data.def);
    const laps = GT_MAKE_IDS.map((m) => predictLap(track, GT_MAKE_PARAMS[m]).lapTime ?? Number.NaN);
    const best = Math.min(...laps);
    const worst = Math.max(...laps);
    const stock = data.laps ? predictLap(track, STOCK_CAR).lapTime : undefined;
    const open = data.openLaps ? predictLap(track, OPEN_CAR).lapTime : undefined;
    console.log(
      [
        data.def.name,
        ...laps.map((t) => t.toFixed(2)),
        `${(((worst - best) / best) * 100).toFixed(2)}%`,
        GT_MAKE_IDS[laps.indexOf(best)],
        stock?.toFixed(2) ?? "–",
        open?.toFixed(2) ?? "–",
      ].join(" | "),
    );
  }
  console.log(`(${((performance.now() - started) / 1000).toFixed(1)} s)`);
}

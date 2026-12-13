// Prints the tyre wear bench (prompt 12, targets W1–W4). Run from the repo root with
// `pnpm bench:tyres` (builds @game/shared first, then imports the compiled bench from dist/).
// For every track and car class it hosts, a lone test driver runs the longest lap choice at
// the default wear rate (1×) and at 3×, driving smoothly and roughly (sawing in the turns),
// and the bench prints the lap time and the four tyres' wear after every lap, then a
// summary. The race's wear rate is multiplied by the track's own factor (prompt 13). The
// lap cost (W3) compares the last lap with the same lap on tyres that never wear. Optional arguments: a car class (`stock`, `open`, `gt`) or SRL GT make (`cft`, `brennvik`, `ostvald`, `ilvane`) and/or a track id, e.g.
// `pnpm bench:tyres open` or `pnpm bench:tyres stock dustvale-bowl`; `--laps` prints every
// lap (by default only the summary and a few laps).
import {
  buildTrack,
  CAR_CLASSES,
  carWearGrip,
  GT_MAKE_IDS,
  GT_MAKE_PARAMS,
  lapsFor,
  TRACK_LIST,
} from "../dist/index.js";
import { lapTwoCost, tyreRun, wearLapCost } from "../dist/testing/tyre-bench.js";

const args = process.argv.slice(2);
const allLaps = args.includes("--laps");
const rest = args.filter((a) => a !== "--laps");
// The car classes and, for SRL GT, each make by name (prompt 17).
const CARS = {
  ...CAR_CLASSES,
  ...Object.fromEntries(GT_MAKE_IDS.map((m) => [m, GT_MAKE_PARAMS[m]])),
};
const classes = rest.filter((a) => CARS[a] !== undefined);
const tracks = rest.filter((a) => CARS[a] === undefined);
const pct = (w) => `${(w * 100).toFixed(1)}%`;
const summary = [];

for (const id of classes.length > 0 ? classes : Object.keys(CAR_CLASSES)) {
  const params = CARS[id];
  for (const data of TRACK_LIST) {
    if (tracks.length > 0 && !tracks.includes(data.def.id)) continue;
    const laps = lapsFor(data, params.id);
    if (laps === undefined) continue;
    const track = buildTrack(data.def);
    const count = laps.choices[laps.choices.length - 1];
    for (const rate of [1, 3]) {
      for (const style of ["smooth", "rough"]) {
        const started = performance.now();
        const run = tyreRun(track, params, count, rate, style);
        const fresh = tyreRun(track, params, count, 0, style);
        const last = run.laps[run.laps.length - 1];
        const rows = run.laps
          .filter((_l, i) => allLaps || i < 2 || i === run.laps.length - 1 || (i + 1) % 5 === 0)
          .map((l) => ({
            lap: l.lap,
            "time (s)": l.seconds.toFixed(3),
            FL: pct(l.wear.fl),
            FR: pct(l.wear.fr),
            RL: pct(l.wear.rl),
            RR: pct(l.wear.rr),
            grip: pct(carWearGrip(params, l.wear)),
          }));
        console.log(
          `\n== ${data.def.name}, ${id} car, ${count} laps, wear ${rate}× (track factor ${data.def.tyreWear ?? 1}), ${style} (${((performance.now() - started) / 1000).toFixed(1)} s)`,
        );
        console.table(rows);
        summary.push({
          track: data.def.name,
          car: id,
          laps: count,
          wear: `${rate}× × ${data.def.tyreWear ?? 1}`,
          style,
          "lap 2 (s)": run.laps[1]?.seconds.toFixed(3),
          "last lap (s)": last?.seconds.toFixed(3),
          "fresh last (s)": fresh.laps[run.laps.length - 1]?.seconds.toFixed(3),
          "lap cost (W3)": pct(wearLapCost(run, fresh)),
          "vs lap 2": pct(lapTwoCost(run)),
          "FL / FR / RL / RR": last
            ? [last.wear.fl, last.wear.fr, last.wear.rl, last.wear.rr].map(pct).join(" / ")
            : "",
          "grip left": last ? pct(carWearGrip(params, last.wear)) : "",
          "max slip°": ((run.maxSlip * 180) / Math.PI).toFixed(2),
          wall: run.wallSteps,
        });
      }
    }
  }
}
console.log(
  "\n== Summary (lap cost = last lap against the same lap on tyres that never wear; vs lap 2 = the prompt 12 measure)",
);
console.table(summary);

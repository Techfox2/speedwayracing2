// The track builder's command line (ADR 0011, docs/game-design/tracks.md "How to add a track").
// Run from the repo root:
//   pnpm track check <id> [<id> ...]   check one or more tracks of the roster
//   pnpm track check --all             check every track
//   pnpm track check --template road-course[,street-circuit...]
//                                      check templates (no rendered views: they are not in
//                                      the game's track list)
// Options:
//   --no-render        skip the renderer (pictures and draw calls/triangles)
//   --no-ai            skip the AI races
//   --quality <q>      renderer quality for the pictures and numbers (default low)
//   --out <folder>     output folder (default tests/e2e/output/track-check, git-ignored)
// Prints a report per track (shape, corners, driving, AI, performance) and writes map.svg,
// report.json and the rendered views (grid, a corner, wide venue) to <out>/<id>/. Exits with
// code 1 if any track has a shape error or is over the Low budget.
// The renderer part needs an e2e build of the client (`pnpm --filter @game/client
// build:e2e`, made here if missing or older than the sources) and the Playwright library already on the machine.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  buildTrackSpec,
  lapsFor,
  poseAt,
  surfaceHeight,
  TRACK_SPECS,
  TRACK_TEMPLATES,
} from "../../shared/dist/index.js";
import {
  aiSummary,
  checkShape,
  classesFor,
  cornerList,
  generalTargets,
  pitSummary,
  predictLap,
  roadSummary,
  trackMapSvg,
} from "../../shared/dist/testing/track-check.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    all: { type: "boolean", default: false },
    template: { type: "string" },
    "no-render": { type: "boolean", default: false },
    "no-ai": { type: "boolean", default: false },
    quality: { type: "string", default: "low" },
    out: { type: "string", default: join(root, "tests", "e2e", "output", "track-check") },
  },
});

/**
 * The Low budget per view (docs/technical/platforms.md): no more than ~10% slower than the
 * Proving Oval on Low. In numbers: the venues accepted in prompt 08 by frame time draw at most
 * ~90 calls and ~640k triangles (Larkmoor's long two-tier stand), so a track may draw up to
 * 100 calls and 700k triangles in any view.
 */
export const LOW_BUDGET = { drawCalls: 100, triangles: 700_000 };

const [command, ...ids] = positionals;
if (command !== "check") {
  console.error("Usage: pnpm track check <id> [<id> ...] | --all  [--no-render] [--no-ai]");
  process.exit(2);
}
const templates = (args.template ?? "").split(",").filter((t) => t !== "");
const badTemplates = templates.filter((t) => !(t in TRACK_TEMPLATES));
if (badTemplates.length > 0) {
  console.error(`Unknown template(s): ${badTemplates.join(", ")}`);
  console.error(`Templates: ${Object.keys(TRACK_TEMPLATES).join(", ")}`);
  process.exit(2);
}
const templateSpecs = templates.map((t) => TRACK_TEMPLATES[t]());
const specs = [
  ...(args.all ? TRACK_SPECS : TRACK_SPECS.filter((s) => ids.includes(s.id))),
  ...templateSpecs,
];
const unknown = ids.filter((id) => !TRACK_SPECS.some((s) => s.id === id));
if (unknown.length > 0 || specs.length === 0) {
  console.error(`Unknown track(s): ${unknown.join(", ") || "(none given)"}`);
  console.error(`Tracks: ${TRACK_SPECS.map((s) => s.id).join(", ")}`);
  process.exit(2);
}

const kmh = (v) => (Number.isFinite(v) ? `${Math.round(v * 3.6)} km/h` : "flat");
const outDir = resolve(args.out);
let failed = false;
const reports = [];

for (const spec of specs) {
  const dir = join(outDir, spec.id);
  mkdirSync(dir, { recursive: true });
  const lines = [];
  const say = (line = "") => {
    lines.push(line);
    console.log(line);
  };
  let built;
  try {
    built = buildTrackSpec(spec);
  } catch (err) {
    say(`== ${spec.name} (${spec.id}) ==`);
    say(`  ERROR: ${err.message}`);
    failed = true;
    continue;
  }
  const { track, data } = built;
  const classes = classesFor(data);
  say(`== ${spec.name} (${spec.id}) · ${data.type} · ${(track.length / 1000).toFixed(3)} km ==`);

  // Shape.
  const shape = checkShape(track, built);
  say("Shape");
  say(
    `  closes: ${shape.closes ? "yes" : "NO"} (ends ${shape.gapBefore.toFixed(3)} m apart before closing, ${shape.gapAfter.toExponential(1)} m after)`,
  );
  for (const a of built.closing.adjusted) {
    say(`  closing: piece ${a.piece + 1} ${a.from.toFixed(1)} m → ${a.to.toFixed(3)} m`);
  }
  say(`  checkpoints: ${shape.checkpoints} gates`);
  if (shape.issues.length === 0)
    say("  no self-crossing, no jumps in curvature, banking or height; pit lane clear");
  for (const issue of shape.issues) {
    const at = issue.s === undefined ? "" : ` at ${issue.s.toFixed(0)} m`;
    say(`  ${issue.level.toUpperCase()}: ${issue.message}${at}`);
    if (issue.level === "error") failed = true;
  }

  // Road: widths, elevation, kerbs, run-off and barriers, and the AI line.
  const road = roadSummary(track);
  if (road) {
    const m = (v) => `${v.toFixed(0)} m`;
    say("Road");
    say(`  width ${road.width[0].toFixed(1)}–${road.width[1].toFixed(1)} m`);
    say(
      `  elevation ${road.elevation[0].toFixed(1)}–${road.elevation[1].toFixed(1)} m, steepest ${(road.maxGrade * 100).toFixed(1)}%`,
    );
    say(
      `  kerbs ${m(road.kerb)}; run-off grass ${m(road.runoff.grass)}, gravel ${m(road.runoff.gravel)}, paved ${m(road.runoff.paved)} (both sides)`,
    );
    say(`  barriers ${road.barrier[0].toFixed(1)}–${road.barrier[1].toFixed(1)} m from the edge`);
    if (road.lineOverrun > 0.05) {
      say(`  ERROR: the AI racing line runs ${road.lineOverrun.toFixed(2)} m beyond its edge`);
      failed = true;
    } else say("  AI racing line inside the track");
  }

  // Pit lane (its checks are part of the shape issues above).
  const pit = pitSummary(track);
  say("Pit lane");
  if (!pit) say("  none");
  else {
    const m = (v) => `${v.toFixed(0)} m`;
    say(
      `  ${pit.side} side, ${m(pit.length)} long: entry ${m(pit.entry)}, pit-in ${m(pit.pitIn)}, pit-out ${m(pit.pitOut)}, exit ${m(pit.exit)} (wall meets the edge at ${m(pit.merge)})`,
    );
    say(
      `  ${pit.boxes} boxes, speed limit ${pit.speedLimit.toFixed(1)} m/s (${kmh(pit.speedLimit)})`,
    );
  }

  // Corners.
  const corners = cornerList(built, classes);
  say("Corners (predicted speed on the centreline)");
  for (const c of corners) {
    const speeds = classes.map((k) => `${k.id} ${kmh(c.speeds[k.id])}`).join(", ");
    say(
      `  ${c.number.padStart(3)} ${c.label.padEnd(12)} ${c.direction.padEnd(5)} r ${c.radius.toFixed(0).padStart(4)} m  ${c.angleDeg.toFixed(0).padStart(3)}°  banked ${c.bankingDeg}°  ${speeds}`,
    );
  }

  // Driving.
  say("Driving (best clean lap of the handling bench)");
  const laps = classes.map((params) => predictLap(track, params));
  for (const lap of laps) {
    const choices = lapsFor(data, lap.carClass)?.choices ?? [];
    const race = choices
      .map((n) => (lap.lapTime ? `${n} laps ≈ ${((n * lap.lapTime) / 60).toFixed(1)} min` : ""))
      .join(", ");
    say(
      lap.lapTime === undefined
        ? `  ${lap.carClass}: no clean lap found`
        : `  ${lap.carClass}: ${lap.lapTime.toFixed(2)} s (${kmh(lap.averageSpeed)} average, ${lap.lane} lane, grip ${lap.use}); ${race}`,
    );
  }

  // AI.
  const ai = [];
  if (!args["no-ai"]) {
    say("AI (one race, 8 cars, Easy and Medium, shortest lap choice)");
    for (const params of classes) {
      const s = aiSummary(data, params, 1, track);
      ai.push(s);
      say(
        `  ${s.carClass}: ${s.finished}/${s.cars} finished, ${s.invalidLaps} invalid laps, ${s.overtakes} overtakes, ${s.contactsPerCarLap.toFixed(3)} contacts/car/lap, ${s.spins} spins, winner ${s.winnerSeconds?.toFixed(1) ?? "-"} s`,
      );
      if (s.finished < s.cars || s.invalidLaps > 0) {
        say("  WARNING: not every AI car finished with valid laps");
      }
    }
  }

  // Targets.
  const targets = generalTargets(data, laps, ai);
  say("Targets (general; the track's own targets are tests next to it)");
  for (const t of targets) say(`  ${t.ok ? "met " : "MISS"} ${t.id}: ${t.text}`);

  writeFileSync(join(dir, "map.svg"), trackMapSvg(track, corners, classes));
  const report = {
    id: spec.id,
    length: track.length,
    shape,
    road,
    corners,
    laps,
    ai,
    targets,
    closing: built.closing,
  };
  reports.push({ spec, track, report, lines, dir, corners });
  say(`  map: ${join(dir, "map.svg")}`);
  say();
}

// Renderer: pictures and draw calls / triangles from the real game renderer.
// Only tracks in the game's list can be rendered (templates are not).
const renderable = reports.filter((r) => TRACK_SPECS.some((s) => s.id === r.spec.id));
if (!args["no-render"] && renderable.length > 0) {
  await renderViews(renderable);
}
for (const r of reports) {
  writeFileSync(join(r.dir, "report.json"), `${JSON.stringify(r.report, null, 2)}\n`);
  writeFileSync(join(r.dir, "report.txt"), `${r.lines.join("\n")}\n`);
}
process.exit(failed ? 1 : 0);

/** Cameras (Three.js axes: sim (x, y) is (x, -y), height is y) placed from the track data. */
function cameras(track, corners) {
  const world = (x, y, h) => [x, h, -y];
  const beside = (s, lateral, up) => {
    const p = poseAt(track, s);
    const x = p.x + Math.sin(p.heading) * lateral;
    const y = p.y - Math.cos(p.heading) * lateral;
    return world(
      x,
      y,
      surfaceHeight(track, s, Math.max(-track.halfWidth, Math.min(track.halfWidth, lateral))) + up,
    );
  };
  const hw = track.halfWidth;
  // The slowest corner: the most interesting braking zone and turn-in.
  const real = corners.filter((c) => !c.number.startsWith("K"));
  const corner = [...(real.length > 0 ? real : corners)].sort(
    (a, b) =>
      (a.speeds.stock ?? Number.POSITIVE_INFINITY) - (b.speeds.stock ?? Number.POSITIVE_INFINITY),
  )[0];
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let s = 0; s < track.length; s += 10) {
    const p = poseAt(track, s);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const size = Math.max(x1 - x0, y1 - y0);
  const views = {
    grid: { position: beside(-40, 0, 9), target: beside(30, 0, 0) },
    wide: {
      position: world(cx - 0.55 * size, cy - 0.65 * size, 0.42 * size),
      target: world(cx, cy, 0),
    },
  };
  if (corner) {
    const out = corner.direction === "left" ? 1 : -1;
    views.corner = {
      position: beside(corner.arcStart - 60, out * (hw + 10), 12),
      target: beside(corner.apex, 0, 0),
    };
  }
  return views;
}

async function renderViews(list) {
  const require = createRequire(import.meta.url);
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch {
    console.error("Playwright is not installed; skipping the renderer (see tests/README.md).");
    return;
  }
  const built = join(root, "client", "dist-e2e", "index.html");
  if (!existsSync(built) || newestChange(root) > statSync(built).mtimeMs) {
    console.log("Building the e2e client for the renderer (missing or older than the sources)...");
    const b = spawnSync("pnpm", ["--filter", "@game/client", "build:e2e"], {
      cwd: root,
      stdio: "inherit",
    });
    if (b.status !== 0) {
      console.error("e2e build failed; skipping the renderer");
      failed = true;
      return;
    }
  }
  const PORT = 4173;
  const URL = `http://localhost:${PORT}/`;
  const server = spawn("pnpm", ["--filter", "@game/client", "preview:e2e"], {
    cwd: root,
    stdio: "ignore",
    detached: true,
  });
  let browser;
  try {
    const end = Date.now() + 30_000;
    for (;;) {
      try {
        if ((await fetch(URL)).ok) break;
      } catch {}
      if (Date.now() > end) throw new Error("preview server did not start");
      await new Promise((r) => setTimeout(r, 200));
    }
    browser = await chromium.launch({
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
    for (const r of list) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 2,
      });
      const errors = [];
      page.on("pageerror", (err) => errors.push(String(err)));
      await page.goto(URL);
      await page.waitForFunction(() => window.__gameE2E !== undefined);
      await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
      const series = r.spec.series === "stock" || r.spec.series === "practice" ? "stock" : "open";
      await page.click(`[data-option="series"] [data-value="${series}"]`);
      await page.click(`[data-option="track"] [data-value="${r.spec.id}"]`);
      await page.click('[data-option="opponents"] [data-value="11"]');
      // The graphics preset is on the settings screen since prompt 18 part C.
      await page.click('[data-screen="start"] [data-action="settings"]');
      await page.click(
        `[data-screen="settings"] [data-option="quality"] [data-value="${args.quality}"]`,
      );
      await page.click('[data-screen="settings"] [data-action="close"]');
      await page.evaluate(() => window.__gameE2E.setTimeScale(0));
      await page.click('[data-action="start"]');
      await page.locator('[data-screen="start"]').waitFor({ state: "hidden" });
      // The views show the track only: no HUD, and no tip block (first-race hints and the
      // "running slowly" tip, prompt 18 parts C and D).
      await page.addStyleTag({
        content: ".hud, .race-hud, .debug-hud, .first-race-hint { display: none !important; }",
      });
      const stats = {};
      for (const [name, camera] of Object.entries(cameras(r.track, r.corners))) {
        await page.evaluate((c) => window.__gameE2E.setCamera(c), camera);
        await page.waitForTimeout(800);
        await page.screenshot({ path: join(r.dir, `${name}.png`) });
        stats[name] = await page.evaluate(() => window.__gameE2E.renderStats());
      }
      await page.close();
      const worst = Object.values(stats).reduce(
        (w, s) => ({
          drawCalls: Math.max(w.drawCalls, s.drawCalls),
          triangles: Math.max(w.triangles, s.triangles),
        }),
        { drawCalls: 0, triangles: 0 },
      );
      const within =
        args.quality !== "low" ||
        (worst.drawCalls <= LOW_BUDGET.drawCalls && worst.triangles <= LOW_BUDGET.triangles);
      const line =
        `Performance (${args.quality}): worst view ${worst.drawCalls} draw calls, ${Math.round(worst.triangles / 1000)}k triangles` +
        (args.quality === "low"
          ? ` (Low budget ${LOW_BUDGET.drawCalls} / ${LOW_BUDGET.triangles / 1000}k): ${within ? "within" : "OVER"}`
          : "");
      console.log(`== ${r.spec.id} ==\n${line}`);
      for (const [name, s] of Object.entries(stats)) {
        console.log(
          `  ${name}.png: ${s.drawCalls} draw calls, ${Math.round(s.triangles / 1000)}k triangles`,
        );
      }
      if (errors.length > 0) {
        console.log(`  ERROR: page errors: ${errors.join("; ")}`);
        failed = true;
      }
      r.lines.push(line);
      r.report.performance = { quality: args.quality, views: stats, budget: LOW_BUDGET, within };
      if (!within) failed = true;
    }
  } finally {
    await browser?.close();
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {}
  }
}

/** Newest change to anything the e2e client is built from (sources and exported models), ms. */
function newestChange(root) {
  let newest = 0;
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else newest = Math.max(newest, statSync(path).mtimeMs);
    }
  };
  for (const dir of ["client/src", "client/public", "shared/src", "assets/export"])
    walk(join(root, dir));
  for (const file of ["client/index.html", "client/vite.config.ts"]) {
    const path = join(root, file);
    if (existsSync(path)) newest = Math.max(newest, statSync(path).mtimeMs);
  }
  return newest;
}

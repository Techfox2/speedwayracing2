// The layout test (prompt 22 part A): opens every screen and state of the game and fails if
// any text overlaps other text or is covered by a button, its hard shadow or its focus ring;
// if text or a control spills out of its block or off the screen; if two controls are closer
// than 8 px, shadows included; if text is cut off with "…" (except a player's own name); or if
// a number is separated from its unit by a line break. The measuring is in layout-measure.mjs.
//
// Run from the repo root as part of `pnpm e2e`, or alone after
// `pnpm --filter @game/client build:e2e`:
//   node tests/e2e/layout.e2e.mjs [--only <text>] [--sizes <text,..>] [--fonts real|blocked]
//                                 [--shots] [--report <file.json>] [--pages <n>]
//                                 [--dist <folder>] [--port <n>]
// --only runs the scenarios whose name contains the text; --shots saves a picture of every
// state that has findings (with the 3D scene) to tests/e2e/output/layout/; --report writes
// every finding as JSON.
//
// How it stays fast: a state takes seconds to reach (a race, a season), a window size takes
// milliseconds. So each scenario keeps one page, and at each state that page is measured at
// every size (Chromium's device-metrics override: window, browser zoom and device scale);
// scenarios run in parallel pages. The 3D drawing is off while measuring.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { LIMITS, measureLayout } from "./layout-measure.mjs";
import { scenarios } from "./layout-scenarios.mjs";
import { openMenu } from "./menu.mjs";
import { startServer } from "./serve.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine; see tests/README.md.");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({
  options: {
    only: { type: "string" },
    sizes: { type: "string" },
    fonts: { type: "string" },
    shots: { type: "boolean", default: false },
    report: { type: "string" },
    pages: { type: "string", default: "4" },
    // Another build (an absolute folder) and port, to compare two builds side by side.
    dist: { type: "string", default: "dist-e2e" },
    port: { type: "string", default: "4173" },
  },
});
const outDir = join(here, "output", "layout");
mkdirSync(outDir, { recursive: true });
const PORT = Number(args.port);
const URL = `http://localhost:${PORT}/`;

/**
 * Window sizes in CSS px. Browser zoom gives a page fewer CSS px and a larger device scale
 * (125% of a 1920 px window is 1536 CSS px at scale 1.25), which is how it is set here.
 */
const zoomed = (width, height, zoom) => ({
  name: `${width}×${height} zoom ${zoom * 100}%`,
  width: Math.floor(width / zoom),
  height: Math.floor(height / zoom),
  scale: zoom,
});
const plain = (width, height, scale = 1) => ({
  name: `${width}×${height}${scale === 1 ? "" : ` @${scale}`}`,
  width,
  height,
  scale,
});
const ALL_SIZES = [
  plain(800, 600),
  plain(1024, 600),
  plain(1280, 720),
  // A Surface with the browser's bars, two widths.
  plain(1368, 770),
  plain(1440, 820),
  plain(1920, 1080),
  plain(2560, 1080),
  plain(3840, 2160),
  zoomed(1440, 820, 1.25),
  zoomed(1440, 820, 1.5),
  zoomed(1920, 1080, 1.25),
  zoomed(1920, 1080, 1.5),
  plain(1280, 720, 1.5),
  plain(1280, 720, 2),
  // The setting "Text and buttons" at its ends (prompt 22 part B).
  { ...plain(1280, 720), name: "1280×720 UI 80%", ui: 0.8 },
  { ...plain(1280, 720), name: "1280×720 UI 130%", ui: 1.3 },
  { ...plain(800, 600), name: "800×600 UI 130%", ui: 1.3 },
  { ...plain(1920, 1080), name: "1920×1080 UI 130%", ui: 1.3 },
];
const SIZES = args.sizes
  ? ALL_SIZES.filter((s) => args.sizes.split(",").some((t) => s.name.includes(t)))
  : ALL_SIZES;
const FONTS = args.fonts ? [args.fonts] : ["real", "blocked"];
if (!FONTS.every((fonts) => fonts === "real" || fonts === "blocked")) {
  console.error(`--fonts is "real" or "blocked", not "${args.fonts}"`);
  process.exit(1);
}

function fail(message) {
  throw new Error(message);
}

async function waitForServer(url, timeoutMs = 30_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  fail(`preview server did not start at ${url}`);
}

/** Every finding: { scenario, state, size, fonts, rule, what, detail }. */
const findings = [];
const checked = { states: new Set(), measures: 0 };

/** Runs one scenario in its own page. */
async function runScenario(browser, scenario, fonts) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  // Fixed date: the day's challenges are always the same ones.
  await page.clock.setFixedTime(new Date(scenario.time ?? "2026-12-17T12:00:00"));
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  if (fonts === "blocked") await page.route(/\.(ttf|woff2?|otf)(\?|$)/, (route) => route.abort());
  const cdp = await context.newCDPSession(page);
  await page.addInitScript((values) => {
    if (sessionStorage.getItem("__seeded")) return;
    sessionStorage.setItem("__seeded", "1");
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, scenario.storage ?? {});
  if (scenario.init) await page.addInitScript(scenario.init);
  for (const [pattern, handler] of scenario.routes ?? []) await page.route(pattern, handler);
  await page.goto(URL);

  const frames = (n = 2) =>
    page.evaluate(
      (count) =>
        new Promise((done) => {
          let left = count;
          const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
          requestAnimationFrame(tick);
        }),
      n,
    );
  const setSize = async (size) => {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: size.width,
      height: size.height,
      deviceScaleFactor: size.scale,
      mobile: false,
    });
    await page.evaluate(
      (ui) => document.documentElement.style.setProperty("--ui-scale", String(ui)),
      size.ui ?? 1,
    );
  };
  /** Measures the screens `roots` in the state shown now, at every size. */
  const check = async (state, ...roots) => {
    checked.states.add(`${scenario.name}: ${state}`);
    for (const size of SIZES) {
      await setSize(size);
      await page.waitForFunction(
        ([w, h]) => innerWidth === w && innerHeight === h,
        [size.width, size.height],
      );
      await frames(3);
      // The key bar stands under every menu page.
      const list = await page.evaluate(measureLayout, {
        roots: [...roots, '[data-field="keybar"]'],
        limits: LIMITS,
      });
      checked.measures++;
      for (const f of list)
        findings.push({ scenario: scenario.name, state, size: size.name, fonts, ...f });
      if (args.shots && list.length > 0) {
        const file = `${scenario.name}-${state}-${size.name}-${fonts}`.replace(/[^\w.-]+/g, "_");
        await page.evaluate(() => window.__gameE2E?.setDrawing(true));
        await frames(3);
        await page.screenshot({ path: join(outDir, `${file}.png`) });
        await page.evaluate(() => window.__gameE2E?.setDrawing(false));
      }
    }
    await setSize({ width: 1280, height: 720, scale: 1 });
    await frames(2);
  };
  /** The game is loaded and held for measuring; past the title unless `title` is wanted. */
  const ready = async ({ title = false } = {}) => {
    await page.waitForFunction(() => window.__gameE2E !== undefined, null, { timeout: 90_000 });
    await page.evaluate(async () => {
      window.__gameE2E.setDrawing(false);
      await document.fonts.ready;
    });
    // Nothing takes the pointer less than it shows: the test asks what is on top.
    await page.addStyleTag({
      content:
        "*, *::before, *::after { pointer-events: auto !important; transition: none !important; }",
    });
    if (!title) await openMenu(page);
    await frames(3);
  };
  try {
    await scenario.run({ page, check, ready, frames, fail });
    if (errors.length > 0 && !scenario.pageErrors) fail(`page errors: ${errors.join(" | ")}`);
  } catch (err) {
    findings.push({
      scenario: scenario.name,
      state: "(the scenario itself)",
      size: "-",
      fonts,
      rule: "scenario-failed",
      what: String(err?.message ?? err)
        .split("\n")
        .slice(0, 4)
        .join(" "),
      detail: "",
    });
  } finally {
    await context.close();
  }
}

/** Prints the findings grouped by rule and by screen and size. */
function report() {
  const count = (key) => {
    const m = new Map();
    for (const f of findings) m.set(key(f), (m.get(key(f)) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  console.log(`\n${findings.length} findings. By rule:`);
  for (const [k, n] of count((f) => f.rule)) console.log(`  ${String(n).padStart(5)}  ${k}`);
  console.log("By screen:");
  for (const [k, n] of count((f) => f.scenario)) console.log(`  ${String(n).padStart(5)}  ${k}`);
  console.log("By size:");
  for (const [k, n] of count((f) => f.size)) console.log(`  ${String(n).padStart(5)}  ${k}`);
  // Each distinct problem once, with where it happens.
  const distinct = new Map();
  for (const f of findings) {
    const key = `${f.scenario} | ${f.rule} | ${f.what}`;
    const d = distinct.get(key) ?? { ...f, states: new Set(), sizes: new Set(), n: 0 };
    d.states.add(f.state);
    d.sizes.add(`${f.size}${f.fonts === "blocked" ? " (no fonts)" : ""}`);
    d.n++;
    distinct.set(key, d);
  }
  const list = [...distinct.values()].sort((a, b) => b.n - a.n);
  console.log(`${list.length} distinct problems (the ${Math.min(80, list.length)} most frequent):`);
  for (const d of list.slice(0, 80)) {
    const sizes = [...d.sizes];
    console.log(
      `  ${String(d.n).padStart(4)}× ${d.scenario} [${[...d.states].slice(0, 2).join("; ")}${d.states.size > 2 ? "; …" : ""}] ` +
        `${d.rule}: ${d.what}${d.detail ? ` (${d.detail})` : ""} at ${sizes.slice(0, 3).join(", ")}${sizes.length > 3 ? `, +${sizes.length - 3}` : ""}`,
    );
  }
}

const server = startServer({ dist: args.dist, port: PORT });
let browser;
const started = Date.now();
try {
  await waitForServer(URL);
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const chosen = scenarios.filter((s) => !args.only || s.name.includes(args.only));
  if (chosen.length === 0) fail(`no scenario matches "${args.only}"`);
  const jobs = FONTS.flatMap((fonts) => chosen.map((s) => [s, fonts]));
  const worker = async () => {
    for (;;) {
      const job = jobs.shift();
      if (!job) return;
      const t = Date.now();
      const before = findings.length;
      await runScenario(browser, job[0], job[1]);
      const mine = findings
        .slice(before)
        .filter((f) => f.scenario === job[0].name && f.fonts === job[1]).length;
      console.log(
        `${mine === 0 ? "ok" : "!!"}  ${job[0].name} (${job[1]} fonts): ${mine} findings, ${((Date.now() - t) / 1000).toFixed(0)} s`,
      );
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Number(args.pages)) }, worker));
} catch (err) {
  console.error(`e2e layout FAILED: ${err.stack ?? err}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}
if (args.report) writeFileSync(resolve(args.report), `${JSON.stringify(findings, null, 1)}\n`);
console.log(
  `layout: ${checked.states.size} states × ${SIZES.length} sizes × ${FONTS.length} font sets = ` +
    `${checked.measures} measurements in ${((Date.now() - started) / 1000).toFixed(0)} s`,
);
if (findings.length > 0) {
  report();
  process.exitCode = 1;
} else if (!process.exitCode) console.log("e2e layout: OK");

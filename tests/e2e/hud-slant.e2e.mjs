// Checks that the text of every slanted HUD block sits inside the block's slanted outline
// (docs/art-and-audio/design-language.md, "Slanted blocks"): the standings list with 6, 8
// and 12 cars, the position/lap panel, the speed, the draft meter, the tyre panel, the pit
// panel with its stop timer (prompt 15), the wrong-way warning and the debug overlay, at 1280×720, 1920×1080 and a narrow 800×600
// window, and that no two blocks come closer than MIN_GAP (prompt 12: the wrong-way warning
// at 800×600). Before the races it checks that the whole start screen fits each window with
// both series (prompt 12): nothing scrolls or is cut off, every choice stays inside the
// panel, every row label fits whole beside its choices, and no text is smaller than the
// design language's 14 px. Run from the repo root
// after `pnpm --filter @game/client build:e2e` (`pnpm e2e` does both):
//   node tests/e2e/hud-slant.e2e.mjs [--shots <folder>] [--results]
// --shots saves the race HUD at device scale factor 2 for each field size (the player's
// highlight moved to the middle of the list) and the start screen at 1280×720 for each
// series; --results also races to the results screen.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { startServer } from "./serve.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine; see tests/README.md.");
  process.exit(1);
}

const { values: args } = parseArgs({
  options: {
    shots: { type: "string" },
    results: { type: "boolean", default: false },
  },
});
const shotsDir = args.shots ? resolve(args.shots) : undefined;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
/** Opponent counts offered on the start screen: 6, 8 and 12 cars. */
const FIELDS = [5, 7, 11];
const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 800, height: 600 },
];
/** Least room between a block's text and the inner edge of its slanted outline, CSS px. */
const MIN_PADDING = 6;
/** Least room between two blocks' outlines, CSS px (prompt 12: blocks must not touch). */
const MIN_GAP = 12;
/** The design language's smallest text size, CSS px. */
const MIN_TEXT_PX = 14;
/** The two series on the start screen. */
const SERIES = ["stock", "open", "gt"];
/** The slanted HUD blocks and the text cells measured inside each. */
const BLOCKS = [
  { block: ".standings", cells: ".standings li > *" },
  { block: ".hud-panel", cells: ".hud-panel .position, .hud-panel .row > *" },
  { block: ".speedo", cells: ".speedo > *" },
  { block: ".draft-meter", cells: ".draft-meter > *" },
  { block: ".tyre-panel", cells: ".tyre-panel > span:not(.tyres), .tyre-panel > .tyre-life" },
  // Prompt 15: the pit panel, shown with its stop timer as during a stop.
  { block: ".pit-panel", cells: ".pit-panel > *:not(.pit-timer), .pit-panel .pit-timer-text" },
  { block: ".wrong-way", cells: ".wrong-way" },
  { block: ".debug-hud", cells: ".debug-hud .row > *" },
];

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

/**
 * In the page: for each block, the worst gap between a text cell's corners and the inner
 * edges of the block's slanted outline (negative = the text crosses the outline), and
 * whether the block stays in the window and clear of the other blocks.
 */
function measure({ blocks, minGap }) {
  const slantDeg = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--size-slant"),
  );
  const tan = Math.tan((slantDeg * Math.PI) / 180);
  const outline = Number.parseFloat(
    getComputedStyle(document.querySelector(".hud-panel"), "::before").borderLeftWidth,
  );
  /** Layout box (before transforms) in page coordinates. */
  const layoutBox = (el) => {
    let x = 0;
    let y = 0;
    for (let n = el; n; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  const out = [];
  const outlines = [];
  for (const { block, cells } of blocks) {
    const el = document.querySelector(block);
    if (!el || el.offsetParent === null) continue;
    const box = layoutBox(el);
    // A translation (e.g. of the centred column the warnings stand in) moves its outline too.
    const own = new DOMMatrix(getComputedStyle(el).transform);
    for (let n = el; n; n = n.offsetParent) {
      const moved = new DOMMatrix(getComputedStyle(n).transform);
      box.x += moved.e;
      box.y += moved.f;
    }
    // The slant is a skewX about the block's transform origin (on the block or, for short
    // blocks, on its ::before layer of the same size): it moves a point at height y
    // sideways by (y - oy)·tan.
    const skewed = getComputedStyle(el).transform !== "none" && own.c !== 0 ? el : null;
    const originY = Number.parseFloat(
      getComputedStyle(skewed ?? el, skewed ? null : "::before").transformOrigin.split(" ")[1],
    );
    const oy = box.y + originY;
    const left = (y) => box.x + outline + (y - oy) * tan;
    const right = (y) => box.x + box.w - outline + (y - oy) * tan;
    let worst = Number.POSITIVE_INFINITY;
    let where = "";
    for (const cell of el.matches(cells) ? [el] : el.querySelectorAll(cells)) {
      const r = cell.getBoundingClientRect();
      if (r.width === 0 || !cell.textContent.trim()) continue;
      // The text box of a cell that fills its row (e.g. the car name) is narrower than the
      // cell; measure the text itself.
      const range = document.createRange();
      range.selectNodeContents(cell);
      const t = range.getBoundingClientRect();
      for (const y of [t.top, t.bottom]) {
        const gapL = t.left - left(y);
        const gapR = right(y) - t.right;
        const g = Math.min(gapL, gapR);
        if (g < worst) {
          worst = g;
          where = `"${cell.textContent.trim()}" ${gapL < gapR ? "left" : "right"} edge`;
        }
      }
    }
    const shifts = [left(box.y) - box.x - outline, left(box.y + box.h) - box.x - outline];
    const hull = {
      x0: box.x + Math.min(...shifts),
      x1: box.x + box.w + Math.max(...shifts),
      y0: box.y,
      y1: box.y + box.h,
    };
    const inWindow =
      hull.x0 >= 0 && hull.y0 >= 0 && hull.x1 <= innerWidth && hull.y1 <= innerHeight;
    out.push({ block, worst, where, inWindow, rows: el.querySelectorAll("li").length });
    outlines.push({ block, hull, left, right });
  }
  // No two outlines may overlap (prompt 12: every pair, not only the standings list, so the
  // wrong-way warning in a narrow window is checked too). All outlines share the slant, so
  // where two blocks share rows the sideways gap between them is the same at every height.
  const overlaps = [];
  for (let i = 0; i < outlines.length; i++) {
    for (let j = i + 1; j < outlines.length; j++) {
      const p = outlines[i];
      const o = outlines[j];
      const a = p.hull;
      const b = o.hull;
      if (!(a.y0 < b.y1 && b.y0 < a.y1)) continue;
      const y = Math.max(a.y0, b.y0);
      const gap = Math.max(o.left(y) - p.right(y), p.left(y) - o.right(y)) - 2 * outline;
      if (gap < minGap) overlaps.push(`${p.block} / ${o.block} (${gap.toFixed(1)} px apart)`);
    }
  }
  return { blocks: out, overlaps };
}

/**
 * In the page: whether the start screen fits the window whole (prompt 12). Returns the
 * problems found: scrolling, the panel or a choice outside the window or panel, text under
 * the minimum size.
 */
function measureStart(minText) {
  const out = [];
  const screen = document.querySelector('[data-screen="start"]');
  const panel = screen.querySelector(".panel.start");
  const p = panel.getBoundingClientRect();
  // It may scroll since prompt 22, with a sign that there is more; never sideways.
  const scrolls = screen.scrollHeight > screen.clientHeight + 1;
  if (
    (scrolls && screen.nextElementSibling?.className !== "scroll-sign") ||
    screen.scrollWidth > screen.clientWidth + 1
  )
    out.push(
      `scrolls (${screen.scrollWidth}×${screen.scrollHeight} in ${screen.clientWidth}×${screen.clientHeight})`,
    );
  if (p.left < 0 || p.right > innerWidth || (!scrolls && (p.top < 0 || p.bottom > innerHeight)))
    out.push(
      `panel leaves the window (${p.left.toFixed(0)},${p.top.toFixed(0)}–${p.right.toFixed(0)},${p.bottom.toFixed(0)})`,
    );
  for (const el of panel.querySelectorAll(".choice, .primary, .hint, .label, .title")) {
    // Not drawn (a hidden row, such as SRL GT's make row in the other series).
    if (el.getClientRects().length === 0) continue;
    const r = el.getBoundingClientRect();
    if (
      r.left < p.left - 1 ||
      r.right > p.right + 1 ||
      r.top < p.top - 1 ||
      r.bottom > p.bottom + 1
    )
      out.push(`"${el.textContent.trim().slice(0, 24)}" outside the panel`);
  }
  // Labels beside their choices: the whole word fits, clear of the first choice.
  for (const row of panel.querySelectorAll(".option-row")) {
    const label = row.querySelector(".label");
    const first = row.querySelector(".choice");
    if (!label || !first || row.hidden) continue;
    const range = document.createRange();
    range.selectNodeContents(label);
    const text = range.getBoundingClientRect();
    const l = label.getBoundingClientRect();
    const c = first.getBoundingClientRect();
    const beside = c.top < l.bottom && c.bottom > l.top;
    if (text.width > l.width + 1 || (beside && text.right > c.left - 4))
      out.push(`label "${label.textContent.trim()}" runs into its choices`);
  }
  for (const el of panel.querySelectorAll("*")) {
    if (el.getClientRects().length === 0) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const size = Number.parseFloat(getComputedStyle(el).fontSize);
    if (own && size < minText) out.push(`"${el.textContent.trim().slice(0, 24)}" at ${size} px`);
  }
  return { problems: out, height: p.height };
}

const server = startServer();
let browser;
try {
  await waitForServer(URL);
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const problems = [];
  {
    // The start screen, whole, at every window size and with both series (prompt 12).
    const page = await browser.newPage({ viewport: VIEWPORTS[0], deviceScaleFactor: 2 });
    await page.goto(URL);
    await page.waitForFunction(() => window.__gameE2E !== undefined);
    await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      for (const series of SERIES) {
        await page.click(`[data-option="series"] [data-value="${series}"]`);
        await page.waitForTimeout(200);
        const m = await page.evaluate(measureStart, MIN_TEXT_PX);
        const label = `start screen, ${series}, ${vp.width}×${vp.height}`;
        for (const p of m.problems) problems.push(`${label}: ${p}`);
        console.log(
          `${label}: panel ${m.height.toFixed(0)} px tall, ${m.problems.length} problems`,
        );
        if (shotsDir && vp === VIEWPORTS[0]) {
          await page.screenshot({ path: join(shotsDir, `start-${series}.png`) });
          console.log(`  start-${series}.png`);
        }
      }
    }
    await page.close();
  }
  for (const opponents of FIELDS) {
    const cars = opponents + 1;
    const page = await browser.newPage({ viewport: VIEWPORTS[0], deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    await page.goto(URL);
    await page.waitForFunction(() => window.__gameE2E !== undefined);
    await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
    await page.click(`[data-option="opponents"] [data-value="${opponents}"]`);
    await page.locator('[data-option="laps"] button').first().click();
    // Frozen clock: the field stays on the grid and the standings stop changing.
    await page.evaluate(() => window.__gameE2E.setTimeScale(0));
    await page.click('[data-action="start"]');
    await page.locator('[data-screen="start"]').waitFor({ state: "hidden" });
    await page.waitForFunction(
      (n) => document.querySelectorAll('[data-field="standings"] li').length === n,
      cars,
    );
    // The player starts at the back; move the highlight to the middle of the list (the
    // list is only redrawn when the order changes, which it cannot with the clock frozen).
    await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-field="standings"] li')];
      for (const r of rows) r.classList.remove("player");
      rows[Math.floor(rows.length / 2) - 1].classList.add("player");
    });
    // Show the debug overlay (F3) and the wrong-way warning so they are measured too.
    await page.keyboard.press("F3");
    await page.evaluate(() => {
      document.querySelector('[data-field="wrong-way"]').hidden = false;
    });
    await page.addStyleTag({ content: '[data-field="wrong-way"] { display: block !important }' });
    // And the pit panel with the limiter, the service and the stop timer (prompt 15).
    await page.addStyleTag({
      content: '[data-field="pit"], [data-field="pit-timer"] { display: flex !important }',
    });
    await page.evaluate(() => {
      document.querySelector(".pit-panel .pit-timer-text").textContent = "10.0 s";
      document.querySelector('[data-field="pit-service"]').textContent = "4 tyres";
    });
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(300);
      const m = await page.evaluate(measure, { blocks: BLOCKS, minGap: MIN_GAP });
      const size = `${vp.width}×${vp.height}`;
      for (const b of m.blocks) {
        const label = `${cars} cars, ${size}, ${b.block}`;
        if (b.block === ".standings" && b.rows !== cars)
          problems.push(`${label}: ${b.rows} rows, expected ${cars}`);
        if (!(b.worst >= MIN_PADDING))
          problems.push(
            `${label}: ${b.where} is ${b.worst.toFixed(1)} px from the outline (min ${MIN_PADDING})`,
          );
        if (!b.inWindow) problems.push(`${label}: outline leaves the window`);
      }
      const known = m.blocks.map((b) => b.block);
      for (const { block } of BLOCKS)
        if (!known.includes(block)) problems.push(`${cars} cars, ${size}: ${block} not shown`);
      for (const o of m.overlaps)
        problems.push(`${cars} cars, ${size}: ${o}, less than ${MIN_GAP} px`);
      const standings = m.blocks.find((b) => b.block === ".standings");
      console.log(
        `${cars} cars, ${size}: standings text ≥ ${standings?.worst.toFixed(1)} px inside the ` +
          `outline; least room in any block ${Math.min(...m.blocks.map((b) => b.worst)).toFixed(1)} px`,
      );
    }
    if (shotsDir) {
      // The race HUD as a player sees it: no debug overlay or wrong-way warning.
      await page.setViewportSize(VIEWPORTS[0]);
      await page.keyboard.press("F3");
      await page.addStyleTag({ content: '[data-field="wrong-way"] { display: none !important }' });
      await page.addStyleTag({ content: '[data-field="pit"] { display: none !important }' });
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(shotsDir, `hud-${cars}-cars.png`) });
      console.log(`  hud-${cars}-cars.png`);
      if (args.results && opponents === FIELDS[FIELDS.length - 1]) {
        await page.evaluate(() => {
          window.__gameE2E.setAutopilot(true);
          window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] });
          window.__gameE2E.setTimeScale(4);
        });
        await page
          .locator('[data-screen="results"]')
          .waitFor({ state: "visible", timeout: 300_000 });
        await page.evaluate(() => window.__gameE2E.setCamera(null));
        await page.waitForTimeout(1500);
        await page.screenshot({ path: join(shotsDir, "results.png") });
        console.log("  results.png");
      }
    }
    if (errors.length > 0) problems.push(`${cars} cars: page errors:\n${errors.join("\n")}`);
    await page.close();
  }
  if (problems.length > 0) fail(`\n  ${problems.join("\n  ")}`);
  console.log("e2e HUD slant: OK");
} catch (err) {
  console.error(`e2e HUD slant FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}

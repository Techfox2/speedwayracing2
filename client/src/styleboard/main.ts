/**
 * Dev-only style board: the design language on one page (docs/art-and-audio/design-language.md).
 * The toon treatment on a car, a venue corner and the grid, the palette and its roles with
 * contrast numbers, the liveries, the type, UI mock-ups built from the real screens, the league
 * marks, decals and signs, and the live outline consistency check.
 * Run `pnpm dev` and open http://localhost:5173/styleboard.html (`?quality=low` for the Low
 * preset). Not part of the production build (vite.config.ts builds index.html only).
 */
import {
  DEFAULT_RACE_CONFIG,
  GT_MAKE_IDS,
  GT_MAKES,
  LEAGUE,
  loadoutOf,
  newProfile,
  OPPONENT_COUNT_CHOICES,
  type OpponentCount,
  type RaceResult,
  resolveRaceConfig,
  SERIES,
} from "@game/shared";
import { interpolateCar } from "../game/interpolate.js";
import { RaceSession } from "../game/session.js";
import { type ClassificationRow, carNumber, type StandingRow } from "../game/standings.js";
import { RaceHud } from "../hud/race-hud.js";
import {
  ATLAS_SIZE,
  decalAtlasTexture,
  drawAtlas,
  LEAGUE_ART_URLS,
  type LeagueArt,
  loadLeagueArt,
  SPONSORS,
} from "../render/decals.js";
import { loadGameModels } from "../render/models.js";
import type { Quality } from "../render/quality.js";
import { type CameraView, GameRenderer } from "../render/scene.js";
import { drawBillboardAtlas, drawGantrySign, drawTimingTower } from "../render/signage.js";
import { checkCategories } from "../render/toon.js";
import { contrast, css, deuteranopia, distance, type Hex } from "../theme/colour.js";
import { applyTheme } from "../theme/css.js";
import { loadFonts } from "../theme/fonts.js";
import {
  AI_LIVERIES,
  ENV,
  FONTS,
  GT_LIVERIES,
  GT_WORKS_LIVERIES,
  LIGHT,
  OPEN_LIVERIES,
  PLAYER_LIVERY,
  SWATCH,
  TOON,
  UI,
} from "../theme/tokens.js";
import { el } from "../ui/dom.js";
import type { Page } from "../ui/page.js";
import type { RaceChoices } from "../ui/race-choices.js";
import { SetupPage } from "../ui/race-pages.js";
import { ResultsScreen } from "../ui/results-screen.js";
import "../style.css";
import "./styleboard.css";

const params = new URLSearchParams(window.location.search);
const quality: Quality = params.get("quality") === "low" ? "low" : "high";

const board = document.querySelector<HTMLElement>("#board");
if (!board) throw new Error("#board missing");
document.title = "Style board";
applyTheme(document.documentElement);

const [, art, models] = await Promise.all([loadFonts(), loadLeagueArt(), loadGameModels()]);

// --- Helpers ------------------------------------------------------------------------------

function section(title: string, intro?: string): HTMLElement {
  const s = el("section", "board-section");
  s.append(el("h2", "board-h2", title));
  if (intro) s.append(el("p", "board-intro", intro));
  board?.append(s);
  return s;
}

function chip(colour: Hex, label?: string): HTMLElement {
  const c = el("span", "chip");
  c.style.background = css(colour);
  if (label) c.title = label;
  return c;
}

function hexText(c: Hex): string {
  return css(c).toUpperCase();
}

function canvas(w: number, h: number, cls = "shot"): HTMLCanvasElement {
  const c = el("canvas", cls);
  c.width = w;
  c.height = h;
  return c;
}

// --- Header ---------------------------------------------------------------------------------

const header = el("header", "board-header");
const wordmark = el("img", "board-wordmark");
wordmark.src = LEAGUE_ART_URLS.wordmark;
wordmark.alt = LEAGUE.name;
const headText = el("div");
headText.append(
  el("h1", "board-h1", "Style board"),
  el(
    "p",
    "board-intro",
    `${LEAGUE.name} · ${SERIES.stock.name} · the design language on one page ` +
      "(docs/art-and-audio/design-language.md).",
  ),
);
const controls = el("nav", "board-controls");
const link = (text: string, href: string, on = false) => {
  const a = el("a", on ? "board-link on" : "board-link", text);
  a.href = href;
  return a;
};
controls.append(el("span", "board-label", "3D quality:"));
controls.append(link("High", "?quality=high", quality === "high"));
controls.append(link("Low", "?quality=low", quality === "low"));
controls.append(link("Play the game →", "/"));
header.append(wordmark, headText, controls);
board.append(header);

// --- 3D shots: one renderer, each view rendered in turn and copied ----------------------------

const { track, params: simParams } = resolveRaceConfig(DEFAULT_RACE_CONFIG);
/** A full 12-car grid: the largest opponent choice. */
const opponents: OpponentCount = OPPONENT_COUNT_CHOICES[OPPONENT_COUNT_CHOICES.length - 1] ?? 11;
const session = new RaceSession({ ...DEFAULT_RACE_CONFIG, opponents, seed: 7 }, track, simParams);
const host = el("div", "board-offscreen");
document.body.append(host);
const atlas = decalAtlasTexture(art);
const renderer = new GameRenderer(track, host, models, quality, { atlas, signage: { art } });
const carLooks = session.race.cars.map((c) => ({
  number: c.driver.kind === "human" ? undefined : carNumber(c.id),
}));
renderer.setCars(carLooks);
const SHOT = { w: 720, h: 405 };
const ratio = Math.min(2, window.devicePixelRatio || 1);
renderer.resize({ width: SHOT.w, height: SHOT.h, pixelRatio: ratio });
const poses = session.cars.map((car, i) => interpolateCar(session.prevCars[i] ?? car, car, 1));
renderer.render(poses, session.playerIndex, 0.016);
const p = { ...renderer.followed };
const fwd = [Math.cos(p.heading), -Math.sin(p.heading)] as const;
const left = [-Math.sin(p.heading), -Math.cos(p.heading)] as const;
const at = (f: number, l: number, up: number) => [
  p.x + fwd[0] * f + left[0] * l,
  p.y + up,
  p.z + fwd[1] * f + left[1] * l,
];
const VIEWS: Readonly<Record<string, CameraView>> = {
  "Car, front 3/4": { position: at(5.2, 3.6, 1.4), target: at(0, 0, 0.55) },
  "Car, rear 3/4": { position: at(-5.2, 3.6, 1.4), target: at(0, 0, 0.6) },
  "Venue corner: gantry and grandstand": { position: [-45, 9, 118], target: [15, 5, 178] },
  "12-car grid": { position: at(-14, 0, 9), target: at(35, 0, 0) },
  Chase: { position: at(-7.5, 0, 2.7), target: at(12, 0, 0.9) },
};

/** Renders a view and copies it into a 2D canvas. */
function shot(view: string, w = SHOT.w, h = SHOT.h): HTMLCanvasElement {
  renderer.setCameraOverride(VIEWS[view]);
  renderer.render(poses, session.playerIndex, 0);
  const c = canvas(Math.round(w * ratio), Math.round(h * ratio));
  c.getContext("2d")?.drawImage(renderer.renderer.domElement, 0, 0, c.width, c.height);
  return c;
}

// --- Toon treatment -------------------------------------------------------------------------

const toon = section(
  "Toon treatment",
  `${TOON.bands.length} hard tone bands (${TOON.bands.map((x) => `${Math.round(x * 100)} %`).join(" / ")}) ` +
    `and a ${TOON.outlinePx} px ink outline on every object. Lit faces show the exact token colour; ` +
    `the shadow side shows it at ${Math.round(LIGHT.shadowLevel * 100)} % (the one shadow rule).`,
);
const toonGrid = el("div", "variant-grid two");
for (const view of [
  "Car, front 3/4",
  "Car, rear 3/4",
  "Venue corner: gantry and grandstand",
  "12-car grid",
]) {
  const figure = el("figure", "board-figure");
  figure.append(shot(view), el("figcaption", "board-small", view));
  toonGrid.append(figure);
}
toon.append(toonGrid);

// --- SRL Open car ---------------------------------------------------------------------------

const openSection = section(
  `${SERIES.open.name}: the open-wheel car`,
  "car_open_01: tub, sidepods and engine cover lofted from rounded sections; wings, endplates " +
    "and the roll hoop as bevelled plates; the helmet is the one round shape. Main colour on " +
    "the body, second colour on the wings, nose tip and helmet (prompt 10).",
);
renderer.setCars(carLooks, "open");
const openGrid = el("div", "variant-grid two");
for (const view of ["Car, front 3/4", "Car, rear 3/4"]) {
  const figure = el("figure", "board-figure");
  figure.append(shot(view), el("figcaption", "board-small", `Open car, ${view.slice(5)}`));
  openGrid.append(figure);
}
openSection.append(openGrid);

// --- SRL GT cars (prompt 17) ------------------------------------------------------------------

const gtSection = section(
  "SRL GT: the four makes",
  "car_gt_01.py builds one original body per make from its size (GT_DIMENSIONS): " +
    GT_MAKE_IDS.map((m) => `${GT_MAKES[m].name} ${GT_MAKES[m].model}`).join(", ") +
    ". Each has its own nose, mouth, lamps, roofline, vents, wing and tail lamps; shown in " +
    "the makes' works liveries (prompt 17).",
);
const gtGrid = el("div", "variant-grid two");
for (const make of GT_MAKE_IDS) {
  renderer.setCars(
    carLooks.map((l, i) => ({ ...l, make, works: i === 1 })),
    "gt",
  );
  for (const view of ["Car, front 3/4", "Car, rear 3/4"]) {
    const figure = el("figure", "board-figure");
    figure.append(
      shot(view),
      el("figcaption", "board-small", `${GT_MAKES[make].name}, ${view.slice(5)}`),
    );
    gtGrid.append(figure);
  }
}
renderer.setCars(
  carLooks.map((l, i) => ({
    ...l,
    make: GT_MAKE_IDS[i % GT_MAKE_IDS.length] ?? "cft",
    works: i > 0 && i <= 4,
  })),
  "gt",
);
{
  const figure = el("figure", "board-figure");
  figure.append(shot("12-car grid"), el("figcaption", "board-small", "A mixed SRL GT grid"));
  gtGrid.append(figure);
}
gtSection.append(gtGrid);
renderer.setCars(carLooks);

// --- Palette and roles ----------------------------------------------------------------------

const palette = section(
  "Palette",
  "The owner's nine colours. UI uses only these plus tints (mixed with white), shades " +
    "(mixed with ink) and blends of two swatches, all in sRGB (client/src/theme/tokens.ts).",
);
const swatches = el("div", "swatches");
const SWATCH_ROLES: Readonly<Record<keyof typeof SWATCH, string>> = {
  ink: "Panels, outlines (3D and UI), hard shadows",
  deepRed: "Loss, warnings (with ⚠ / ▼), tail lights",
  yellow: "Main accent, focus, the player (car, row, countdown)",
  teal: "Gain, best lap (with ★ / ▲); stock series",
  cyan: "Second accent: the draft",
  periwinkle: "Secondary buttons, hard shadow of panels; open-wheel series",
  pink: "Livery and signage accent",
  purple: "Livery and signage accent",
  warmGrey: "Text on dark, environment base (asphalt, concrete)",
};
for (const [name, hex] of Object.entries(SWATCH) as [keyof typeof SWATCH, Hex][]) {
  const s = el("div", "swatch");
  const block = el("div", "swatch-block");
  block.style.background = css(hex);
  s.append(
    block,
    el("b", "", name),
    el("code", "", hexText(hex)),
    el("p", "board-small", SWATCH_ROLES[name]),
  );
  swatches.append(s);
}
palette.append(swatches);

palette.append(
  el(
    "h3",
    "board-h3",
    "UI roles and contrast (WCAG ratio; target ≥ 4.5 for text, ≥ 7 for HUD numbers)",
  ),
);
const contrastTable = el("table", "board-table");
const pairs: [string, Hex, Hex][] = [
  ["Body text on panel", UI.text, UI.panel],
  ["Muted labels on panel", UI.textMuted, UI.panel],
  ["Accent (position, title) on panel", UI.accent, UI.panel],
  ["Draft (accent 2) on panel", UI.accent2, UI.panel],
  ["Text on raised block", UI.text, UI.panelRaised],
  ["Ink text on accent (player row, primary button)", UI.textOnLight, UI.accent],
  ["Ink text on gain (best lap)", UI.textOnLight, UI.gain],
  ["Light text on loss (warning, invalid lap)", UI.textOnDark, UI.loss],
  ["Ink text on secondary", UI.textOnLight, UI.secondary],
];
contrastTable.append(headRow(["Pair", "Sample", "Ratio", "Result"]));
for (const [name, fg, bg] of pairs) {
  const ratioValue = contrast(fg, bg);
  const tr = el("tr");
  const sample = el("td");
  const s = el("span", "sample", "Aa 12 0:41.208");
  s.style.color = css(fg);
  s.style.background = css(bg);
  sample.append(s);
  tr.append(
    el("td", "", name),
    sample,
    el("td", "", `${ratioValue.toFixed(1)} : 1`),
    el("td", "", ratioValue >= 7 ? "AAA" : ratioValue >= 4.5 ? "AA" : "✗ fails"),
  );
  contrastTable.append(tr);
}
palette.append(contrastTable);

function headRow(cells: readonly string[]): HTMLTableRowElement {
  const tr = el("tr");
  for (const c of cells) tr.append(el("th", "", c));
  return tr;
}

palette.append(el("h3", "board-h3", "Colour-blind check (deuteranopia simulation)"));
const cb = el("div", "cb-row");
for (const [name, hex] of [
  ["gain", UI.gain],
  ["loss", UI.loss],
  ["accent", UI.accent],
  ["accent 2", UI.accent2],
] as const) {
  const box = el("div", "cb");
  box.append(chip(hex), chip(deuteranopia(hex)), el("span", "board-small", name));
  cb.append(box);
}
palette.append(
  cb,
  el(
    "p",
    "board-small",
    `Gain vs loss after simulation: distance ${distance(deuteranopia(UI.gain), deuteranopia(UI.loss)).toFixed(0)} ` +
      "(sRGB units, > 60 reads as different). Gain and loss also always carry ★ ▲ / ⚠ ▼, never colour alone.",
  ),
);

palette.append(el("h3", "board-h3", "Environment tokens (natural colours tuned to the palette)"));
const env = el("div", "swatches small");
for (const [name, hex] of Object.entries(ENV)) {
  if (typeof hex !== "number") continue;
  const s = el("div", "swatch");
  const block = el("div", "swatch-block");
  block.style.background = css(hex);
  s.append(block, el("b", "", name), el("code", "", hexText(hex)));
  env.append(s);
}
palette.append(env);

// --- Liveries -------------------------------------------------------------------------------

const liveries = section(
  "Liveries: 12 schemes",
  "Main colour, second colour (swoosh, rocker band, spoiler) and number colour; numbers always " +
    "have an ink outline. The player is yellow with ink, the UI accent, and wears 00.",
);
const liveryList = el("div", "liveries");
const schemes = [PLAYER_LIVERY, ...AI_LIVERIES];
schemes.forEach((scheme, i) => {
  const row = el("div", "livery");
  row.append(
    chip(scheme.main, "main"),
    chip(scheme.second, "second"),
    chip(scheme.number, "number"),
    el("b", "", i === 0 ? "Player (00)" : `${scheme.name} (${i})`),
  );
  liveryList.append(row);
});
const minPair = (() => {
  let best = Number.POSITIVE_INFINITY;
  let label = "";
  for (let a = 0; a < schemes.length; a++) {
    for (let b = a + 1; b < schemes.length; b++) {
      const sa = schemes[a];
      const sb = schemes[b];
      if (!sa || !sb) continue;
      const d = distance(deuteranopia(sa.main), deuteranopia(sb.main));
      if (d < best) {
        best = d;
        label = `${sa.name} / ${sb.name}`;
      }
    }
  }
  return `${label}: ${best.toFixed(0)}`;
})();
const openList = el("div", "liveries");
[PLAYER_LIVERY, ...OPEN_LIVERIES].forEach((scheme, i) => {
  const row = el("div", "livery");
  row.append(
    chip(scheme.main, "main"),
    chip(scheme.second, "second"),
    chip(scheme.number, "number"),
    el("b", "", i === 0 ? "Player (00)" : `${scheme.name} (${i})`),
  );
  openList.append(row);
});
const gtList = el("div", "liveries");
[PLAYER_LIVERY, ...GT_LIVERIES, ...Object.values(GT_WORKS_LIVERIES)].forEach((scheme, i) => {
  const row = el("div", "livery");
  row.append(
    chip(scheme.main, "main"),
    chip(scheme.second, "second"),
    chip(scheme.number, "number"),
    el("b", "", i === 0 ? "Player (00)" : scheme.name),
  );
  gtList.append(row);
});
liveries.append(
  liveryList,
  el("p", "board-small", `${SERIES.open.name}: 12 schemes (second colour on the wings).`),
  openList,
  el("p", "board-small", "SRL GT: 12 schemes and each make's works scheme (prompt 17)."),
  gtList,
  el(
    "p",
    "board-small",
    `Closest pair of main colours under deuteranopia simulation: ${minPair}. Second colours and ` +
      "numbers separate them further.",
  ),
);

// --- Type -----------------------------------------------------------------------------------

const fontSection = section(
  "Type",
  `${FONTS.display} Black for display (headings, HUD numbers, decals) and ${FONTS.text} for ` +
    "text. Both SIL OFL 1.1, committed in assets/export/fonts/ and loaded locally.",
);
const fontSample = el("div", "font-sample");
fontSample.append(
  el("p", "display big", "P3 / 12"),
  el("p", "display mid", SERIES.stock.name.toUpperCase()),
  el("p", "display mid", "0:41.208  247 km/h  LAP 2/3"),
  el(
    "p",
    "text-sample",
    `${FONTS.text}: body text and labels. The ${LEAGUE.name} runs a stock-car series on ovals ` +
      "and, later, an open-wheel series. 1234567890 · Il1 O0 · Race again · Back to start",
  ),
);
fontSection.append(fontSample);

// --- UI mock-ups ----------------------------------------------------------------------------

const mock = section(
  "UI mock-ups (the real screens, restyled)",
  "Start screen, race HUD mid-race and results. The UI outline weight is the 3D outline's " +
    `(${TOON.outlinePx} px): one line weight across the game.`,
);
const standings: StandingRow[] = Array.from({ length: 12 }, (_, i) => ({
  position: i + 1,
  carId: i === 2 ? session.playerIndex : i + 20,
  label: i === 2 ? "You" : `Car ${i < 2 ? i + 1 : i}`,
  isPlayer: i === 2,
  gap: i === 0 ? "" : `+${(0.2 + ((i * 7) % 5) * 0.15).toFixed(1)}`,
}));
const classification: ClassificationRow[] = standings.map((s, i) => ({
  position: s.position,
  carId: s.carId,
  label: s.label,
  isPlayer: s.isPlayer,
  time: i === 0 ? "2:04.311" : i < 10 ? `+${(i * 0.7).toFixed(3)}` : "+1 lap",
  bestLap: 40.6 + i * 0.05,
  finished: true,
  stops: i % 3 === 0 ? 1 : 0,
}));
const result: RaceResult = {
  carId: session.playerIndex,
  position: 3,
  finished: true,
  dnf: false,
  lapsCompleted: 3,
  lapsDown: 0,
  totalSeconds: 125.7,
  penaltySeconds: 0,
  trackLimitWarnings: 0,
  pitStops: 1,
  laps: [
    { seconds: 42.31, valid: true },
    { seconds: 40.84, valid: true },
    { seconds: 43.95, valid: false },
    { seconds: 41.12, valid: true },
  ],
  bestLapSeconds: 40.84,
  bestLapIndex: 1,
};
const chase = shot("Chase", 1280, 720);
const gridShot = shot("12-car grid", 1280, 720);

function frame(title: string, background: HTMLCanvasElement): HTMLElement {
  const outer = el("figure", "mock");
  const inner = el("div", "mock-inner");
  const bg = canvas(background.width, background.height, "mock-bg");
  bg.getContext("2d")?.drawImage(background, 0, 0);
  inner.append(bg);
  outer.append(inner, el("figcaption", "board-small", title));
  return outer;
}

/** A menu page over a mock's picture. */
function showPage(inner: HTMLElement, page: Page): void {
  page.root.hidden = false;
  inner.append(page.root);
}

{
  const row = el("div", "mock-row");
  const start = frame("Race setup", gridShot);
  const startInner = start.querySelector<HTMLElement>(".mock-inner");
  if (startInner) {
    const choices: RaceChoices = {
      series: "stock",
      make: "cft",
      trackId: track.def.id,
      laps: 3,
      opponents,
      difficulty: "medium",
      tyreWear: "high",
      quality: "high",
    };
    const page = new SetupPage({ choices, mode: "race", change: () => {} }, () => {});
    page.shown();
    showPage(startInner, page);
  }
  const hud = frame("Race HUD", chase);
  const hudInner = hud.querySelector<HTMLElement>(".mock-inner");
  if (hudInner) {
    const h = new RaceHud(hudInner);
    h.show();
    h.update({
      race: {
        countdown: 0,
        lap: 2,
        laps: 3,
        currentLap: 23.405,
        lastLap: 40.84,
        lastLapValid: true,
        bestLap: 40.84,
        holdsFastestLap: true,
        wrongWay: false,
        finished: false,
        position: 3,
        cars: 12,
        draft: 0.65,
        tyres: { fl: 0.12, fr: 0.31, rl: 0.15, rr: 0.26 },
        tyreCliff: 0.7,
        // The track-limits banner and a penalty, so the style board shows them (prompt 14).
        limitsMessage: "⚠ TRACK LIMITS · WARNING 1/3",
        penaltySeconds: 3,
        // A pit stop under way, so the style board shows the pit panel (prompt 15).
        pit: {
          available: true,
          phase: "service",
          limiter: true,
          service: "right",
          rightAllowed: true,
          serviceLeft: 3.4,
          serviceTotal: 6,
          stops: 0,
          boxHint: false,
        },
      },
      speed: 68.6,
      topSpeed: 74,
      raceSeconds: 60,
      standings,
      moment: { kind: "place", title: "Up to 3rd", text: "Past Kettleby" },
    });
  }
  const res = frame("Results", gridShot);
  const resInner = res.querySelector<HTMLElement>(".mock-inner");
  if (resInner) {
    const nothing = () => {};
    const page = new ResultsScreen({
      onRaceAgain: nothing,
      onLeave: nothing,
      onSeason: nothing,
    });
    page.show({
      rows: classification,
      player: result,
      series: "stock",
      trackName: track.def.name,
      car: "stock",
      loadout: loadoutOf(newProfile(), "stock"),
      award: undefined,
      unlocks: [],
    });
    showPage(resInner, page);
  }
  row.append(start, hud, res);
  mock.append(row);
}

// --- League identity, decals and signage ----------------------------------------------------

const identity = section(
  `${LEAGUE.short} identity, decals and signage`,
  "Our own SVG marks (assets/source/ui/), and the decal atlas and signs drawn in code at load " +
    `time. All ${SPONSORS.length} sponsors are made up.`,
);
const marks = el("div", "marks");
for (const [name, src] of Object.entries(LEAGUE_ART_URLS)) {
  const img = el("img", "mark");
  img.src = src;
  img.alt = name;
  marks.append(img);
}
identity.append(marks);
const atlasCanvas = canvas(ATLAS_SIZE, ATLAS_SIZE, "atlas");
const actx = atlasCanvas.getContext("2d");
if (actx) drawAtlas(actx, art as LeagueArt);
const signs = el("div", "signs");
const gantry = canvas(1024, 128, "sign");
const tower = canvas(128, 512, "tower");
const boards = canvas(1024, 608, "sign");
const style = { art };
const gctx = gantry.getContext("2d");
if (gctx) drawGantrySign(gctx, track.def.name, style);
const tctx = tower.getContext("2d");
if (tctx) drawTimingTower(tctx, style);
const bctx = boards.getContext("2d");
if (bctx) drawBillboardAtlas(bctx, style);
signs.append(gantry, boards);
const atlasRow = el("div", "atlas-row");
atlasRow.append(atlasCanvas, tower, signs);
identity.append(atlasRow);
const sponsorList = el("p", "board-small");
sponsorList.textContent = `Sponsors: ${SPONSORS.map((s) => `${s.name} (${s.tag})`).join(" · ")}`;
identity.append(sponsorList);

// --- Consistency check ----------------------------------------------------------------------

const problems = checkCategories(renderer.root);
const check = section("Outline consistency check (live scene)");
check.append(
  el(
    "p",
    problems.length === 0 ? "board-ok" : "board-bad",
    problems.length === 0
      ? "Every mesh has a category, a toon or unlit material as its category needs, and the right outline."
      : `${problems.length} problems: ${problems
          .slice(0, 8)
          .map((x) => `${x.mesh}: ${x.problem}`)
          .join("; ")}`,
  ),
);

host.remove();
board.dataset.ready = "true";

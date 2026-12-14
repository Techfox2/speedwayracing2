// Builds the game's logo (prompt 18 part A): the wordmark and the app icon as SVG, drawn from
// the display font's own letter outlines (Saira Condensed Black, SIL OFL 1.1, already in the
// repo), and the PNG and ICO icons a web page and the later PC and iPhone builds need.
//
//   pnpm logo:build            write the SVGs and rasterise the icons
//   pnpm logo:build --check    fail if a committed SVG differs from a fresh build
//
// The SVGs are byte-identical on every run. The PNG/ICO files are rasterised by the Chromium
// that Playwright brings (ADR 0006); they are not part of --check because another Chromium
// may antialias a pixel differently. Colours are the palette's (client/src/theme/tokens.ts).
// The words come from GAME_NAME (shared/src/game-info.ts, the one place the name is written):
// its first word is set big, the rest on the plate, upper case.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GAME_NAME } from "../../shared/dist/index.js";
import { loadFont } from "./ttf.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const FONT = join(root, "assets/export/fonts/sairacondensed/SairaCondensed-Black.ttf");
const SOURCE = join(root, "assets/source/ui");
const EXPORT_UI = join(root, "assets/export/ui");
const WEB_ICONS = join(root, "assets/export/icons/web");
const APP_ICONS = join(root, "assets/export/icons/app");

/** The logo's two words: the big initials and the word on the plate, from GAME_NAME. */
const [first = "", ...others] = GAME_NAME.toUpperCase().split(/\s+/);
const LOGO_WORDS = { initials: first, plate: others.join(" ") };

/** Palette swatches (client/src/theme/tokens.ts, SWATCH). */
const C = {
  ink: "#272931",
  yellow: "#FCF551",
  cyan: "#75E8F1",
  periwinkle: "#9082F7",
};

/** The design language's 8° slant: x moves by −tan 8° × y (y down), so tops lean right. */
const SLANT = Math.tan((8 * Math.PI) / 180);

const font = loadFont(FONT);
const r = (v) => String(Math.round(v * 100) / 100);

/**
 * The lockup in local units (baseline of the initials at y = 0, y down, before the slant):
 * big yellow initials with an ink outline on a cyan plate that carries the plate word in ink,
 * and one periwinkle hard shadow behind both. `row` (the wordmark): the plate runs behind the
 * lower half of the initials and out to the right under the T, with the word beside the T's
 * stem. `stack` (the icon): the initials stand on the plate and the word sits under them.
 * `plateText` false leaves the plate blank (the small icon: letters that small are noise).
 */
function lockup({ capHeight, layout, plateText = true, outline, shadow }) {
  const capRatio = 0.696; // Saira Condensed Black: cap height / em (measured from "H")
  const initials = font.textPath(LOGO_WORDS.initials, capHeight / capRatio, 0.02);
  const blank = { d: "", width: 0, box: { minX: 0, maxX: 0, minY: 0, maxY: 0 } };
  let plateLeft;
  let plateRight;
  let plateTop;
  let plateBottom;
  let word = blank;
  let wordX = 0;
  let wordBaseline = 0;
  if (layout === "row") {
    const plateH = capHeight * 0.5;
    plateTop = -capHeight * 0.44;
    plateBottom = plateTop + plateH;
    const wordCap = plateH * 0.56;
    if (plateText) word = font.textPath(LOGO_WORDS.plate, wordCap / capRatio, 0.16);
    // The plate word starts just right of the T's stem (the initials' last letter), centred
    // vertically on the plate.
    const stemRight = initials.box.maxX - capHeight * 0.13;
    wordX = stemRight + plateH * 0.42;
    wordBaseline = plateTop + (plateH + wordCap) / 2;
    plateLeft = initials.box.minX - capHeight * 0.12;
    plateRight = plateText
      ? wordX + word.width + plateH * 0.5
      : initials.box.maxX + capHeight * 0.14;
  } else {
    const margin = capHeight * 0.1;
    plateLeft = initials.box.minX - margin;
    plateRight = initials.box.maxX + margin;
    plateTop = -capHeight * 0.14;
    const inner = plateRight - plateLeft - 2 * margin;
    if (plateText) {
      // The word fills the plate's width under the initials.
      const trial = font.textPath(LOGO_WORDS.plate, 100, 0.16);
      const size = (100 * inner) / trial.width;
      word = font.textPath(LOGO_WORDS.plate, size, 0.16);
      const wordCap = size * capRatio;
      const gap = wordCap * 0.42;
      wordX = plateLeft + margin + (inner - word.width) / 2;
      wordBaseline = gap + wordCap;
      plateBottom = wordBaseline + gap;
    } else {
      plateBottom = capHeight * 0.22;
    }
  }
  const plate = `M${r(plateLeft)} ${r(plateTop)}H${r(plateRight)}V${r(plateBottom)}H${r(plateLeft)}Z`;
  const box = {
    minX: Math.min(plateLeft, initials.box.minX),
    maxX: Math.max(plateRight, initials.box.maxX),
    minY: Math.min(initials.box.minY, plateTop),
    maxY: Math.max(initials.box.maxY, plateBottom),
  };
  const words = `<path d="${initials.d}"/>`;
  const plateWord = plateText
    ? `<path transform="translate(${r(wordX)} ${r(wordBaseline)})" fill="${C.ink}" d="${word.d}"/>`
    : "";
  const body = [
    `<g transform="translate(${r(shadow)} ${r(shadow)})" fill="${C.periwinkle}" stroke="${C.periwinkle}" stroke-width="${r(outline)}" stroke-linejoin="round">`,
    `<path d="${plate}"/>`,
    words,
    "</g>",
    `<path d="${plate}" fill="${C.cyan}" stroke="${C.ink}" stroke-width="${r(outline * 0.75)}" stroke-linejoin="round"/>`,
    plateWord,
    `<g fill="${C.yellow}" stroke="${C.ink}" stroke-width="${r(outline)}" stroke-linejoin="round" paint-order="stroke">${words}</g>`,
  ].join("\n    ");
  return { body, box };
}

/** The slanted lockup's extent, padded for the outline and the shadow. */
function slantedBox(box, pad, shadow) {
  return {
    minX: box.minX - SLANT * box.maxY - pad,
    maxX: box.maxX - SLANT * box.minY + pad + shadow,
    minY: box.minY - pad,
    maxY: box.maxY + pad + shadow,
  };
}

const HEADER = (what) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!-- ${what}. Generated by tools/logo/build-logo.mjs (pnpm logo:build): do not edit by hand.`,
    "     Letters: Saira Condensed Black outlines (SIL OFL 1.1, assets/CREDITS.md), set as paths.",
    "     Palette: yellow #FCF551, cyan #75E8F1, ink #272931, periwinkle #9082F7. -->",
  ].join("\n");

function wordmarkSvg() {
  const capHeight = 96;
  const outline = 6;
  const shadow = 6;
  const { body, box } = lockup({ capHeight, layout: "row", outline, shadow });
  const v = slantedBox(box, outline, shadow);
  const w = v.maxX - v.minX;
  const h = v.maxY - v.minY;
  return [
    HEADER("Game wordmark: the initials on a slanted plate with the plate word"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r(v.minX)} ${r(v.minY)} ${r(w)} ${r(h)}" width="${r(w)}" height="${r(h)}">`,
    "  <title>Game wordmark</title>",
    `  <g transform="skewX(-8)">`,
    `    ${body}`,
    "  </g>",
    "</svg>",
    "",
  ].join("\n");
}

/**
 * The square icon: the lockup on an ink tile. `rounded` gives the tile round corners and a
 * transparent outside (favicon, desktop icons); without it the ink fills the square (the App
 * Store icon, which may have no transparency: iOS rounds it itself). `small` drops the plate
 * word and sets the initials bigger, for 16–64 px.
 */
function iconSvg({ rounded, small }) {
  const size = 512;
  const capHeight = 240;
  const outline = small ? 22 : 14;
  const shadow = small ? 12 : 14;
  const { body, box } = lockup({ capHeight, layout: "stack", plateText: !small, outline, shadow });
  const v = slantedBox(box, outline, shadow);
  const fill = small ? 0.9 : 0.8;
  const scale = Math.min((size * fill) / (v.maxX - v.minX), (size * fill) / (v.maxY - v.minY));
  const cx = (v.minX + v.maxX) / 2;
  const cy = (v.minY + v.maxY) / 2;
  const tile = rounded
    ? `<rect width="${size}" height="${size}" rx="${size * 0.18}" fill="${C.ink}"/>`
    : `<rect width="${size}" height="${size}" fill="${C.ink}"/>`;
  const what = small
    ? "Small game icon (16–64 px)"
    : rounded
      ? "Game icon"
      : "Game icon, full square (App Store)";
  return [
    HEADER(what),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`,
    "  <title>Game icon</title>",
    `  ${tile}`,
    `  <g transform="translate(${r(size / 2)} ${r(size / 2)}) scale(${r(scale * 1000) / 1000}) translate(${r(-cx)} ${r(-cy)}) skewX(-8)">`,
    `    ${body}`,
    "  </g>",
    "</svg>",
    "",
  ].join("\n");
}

const SVGS = {
  "game-wordmark.svg": wordmarkSvg(),
  "game-icon.svg": iconSvg({ rounded: true, small: false }),
  "game-icon-small.svg": iconSvg({ rounded: true, small: true }),
  "game-icon-square.svg": iconSvg({ rounded: false, small: false }),
};

/** A .ico file holding PNG images (Windows Vista and later, every browser). */
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.data)]);
}

async function rasterise() {
  const require = createRequire(import.meta.url);
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const png = async (svg, size) => {
    await page.setViewportSize({ width: size, height: size });
    const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    await page.setContent(
      `<html><body style="margin:0;background:transparent"><img src="${src}" width="${size}" height="${size}" style="display:block"></body></html>`,
    );
    await page.waitForFunction(() => document.images[0]?.complete);
    return page.screenshot({
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
  };
  // Below 128 px the small icon (no plate word) reads better.
  const iconFor = (size) => (size < 128 ? SVGS["game-icon-small.svg"] : SVGS["game-icon.svg"]);
  mkdirSync(WEB_ICONS, { recursive: true });
  mkdirSync(APP_ICONS, { recursive: true });
  const written = [];
  const save = (path, data) => {
    writeFileSync(path, data);
    written.push(`${path.slice(root.length + 1)} (${data.length} B)`);
  };
  // Web page: favicon.ico (16, 32, 48), an SVG favicon, the Apple touch icon (180).
  const fav = [];
  for (const size of [16, 32, 48]) fav.push({ size, data: await png(iconFor(size), size) });
  save(join(WEB_ICONS, "favicon.ico"), ico(fav));
  save(join(WEB_ICONS, "favicon.svg"), Buffer.from(SVGS["game-icon-small.svg"]));
  save(join(WEB_ICONS, "apple-touch-icon.png"), await png(iconFor(180), 180));
  // PC (Windows .ico up to 256, macOS and Linux PNGs up to 1024) and iPhone (one 1024 px
  // App Store icon with no transparency; Xcode makes the other sizes from it).
  const appSizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
  const appPngs = [];
  for (const size of appSizes) {
    const data = await png(iconFor(size), size);
    appPngs.push({ size, data });
    save(join(APP_ICONS, `icon-${size}.png`), data);
  }
  save(join(APP_ICONS, "icon.ico"), ico(appPngs.filter((p) => p.size <= 256)));
  save(join(APP_ICONS, "icon-appstore-1024.png"), await png(SVGS["game-icon-square.svg"], 1024));
  // A look at the wordmark at 2× for review (not used by the game).
  await browser.close();
  return written;
}

const check = process.argv.includes("--check");
let failed = false;
for (const [name, svg] of Object.entries(SVGS)) {
  const paths = [join(SOURCE, name)];
  if (name === "game-wordmark.svg") paths.push(join(EXPORT_UI, name));
  for (const path of paths) {
    if (check) {
      let current = "";
      try {
        current = readFileSync(path, "utf8");
      } catch {}
      if (current !== svg) {
        console.error(`differs from a fresh build: ${path.slice(root.length + 1)}`);
        failed = true;
      }
    } else {
      writeFileSync(path, svg);
      console.log(`wrote ${path.slice(root.length + 1)} (${svg.length} B)`);
    }
  }
}
if (check) {
  if (failed) process.exit(1);
  console.log("logo SVGs match a fresh build");
} else if (!process.argv.includes("--no-raster")) {
  for (const line of await rasterise()) console.log(`wrote ${line}`);
}

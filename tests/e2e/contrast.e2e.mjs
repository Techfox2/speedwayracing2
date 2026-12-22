// Text contrast over the live 3D scene (prompt 22): every piece of text on every page and in
// the race stands at 4.5 : 1 or better against the darkest and the brightest pixel behind it.
// A picture is taken of each state with the text itself made invisible; under each line of text
// the pixels furthest from and nearest to the text's colour are found (1% at each end is left
// out: the soft edge of a slanted block).
//
// Run from the repo root as part of `pnpm e2e`, or alone after
// `pnpm --filter @game/client build:e2e`: node tests/e2e/contrast.e2e.mjs
import { createRequire } from "node:module";
import { contrastStates } from "./contrast-states.mjs";
import { startServer } from "./serve.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine; see tests/README.md.");
  process.exit(1);
}
const URL = `http://localhost:${process.env.E2E_PORT ?? 4173}/`;
const MIN_CONTRAST = 4.5;

const HIDE = `*, *::before, *::after { color: transparent !important; text-shadow: none !important;
  -webkit-text-stroke-color: transparent !important; animation-play-state: paused !important;
  transition: none !important; } svg, img { visibility: hidden !important; }`;

/** In the page: each line of visible text, with its colour and its box. */
function readTexts() {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim();
    const el = node.parentElement;
    if (!text || !el?.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      continue;
    if (el.closest(".leaving, [data-field='debug']")) continue;
    // Disabled controls and text that is fading in or out have no minimum (WCAG 1.4.3).
    if (el.closest(":disabled")) continue;
    let opacity = 1;
    for (let p = el; p; p = p.parentElement) opacity *= Number(getComputedStyle(p).opacity);
    if (opacity < 0.99) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      const left = Math.max(0, Math.floor(r.left));
      const top = Math.max(0, Math.floor(r.top + r.height * 0.2));
      const right = Math.min(innerWidth, Math.ceil(r.right));
      const bottom = Math.min(innerHeight, Math.ceil(r.bottom - r.height * 0.2));
      if (right - left < 2 || bottom - top < 2) continue;
      // Only text that is on top: a page may lie over another block.
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      if (hit && !(hit.contains(el) || el.contains(hit))) continue;
      out.push({
        text: text.slice(0, 40),
        color: getComputedStyle(el).color,
        left,
        top,
        right,
        bottom,
      });
    }
  }
  return out;
}

/** In the page of the measuring tab: the worst contrast of each text over the picture. */
async function measure({ png, texts }) {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const lum = (r, g, b) =>
    0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return texts.map((t) => {
    const [r, g, b] = t.color.match(/[\d.]+/g).map(Number);
    const ink = lum(r, g, b);
    const { data } = pen.getImageData(t.left, t.top, t.right - t.left, t.bottom - t.top);
    const back = [];
    for (let i = 0; i < data.length; i += 4) back.push(lum(data[i], data[i + 1], data[i + 2]));
    back.sort((x, y) => x - y);
    const cut = Math.floor(back.length * 0.01);
    const dark = ratio(ink, back[cut]);
    const bright = ratio(ink, back[back.length - 1 - cut]);
    return { ...t, dark, bright, worst: Math.min(dark, bright) };
  });
}

const server = startServer();
let browser;
const failures = new Map();
let worstOfAll = Number.POSITIVE_INFINITY;
let lines = 0;
try {
  for (let i = 0; i < 100 && !(await fetch(URL).catch(() => undefined)); i++)
    await new Promise((r) => setTimeout(r, 200));
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const lab = await browser.newPage();
  /** Measures what is on the screen now. */
  const check = async (page, name) => {
    // The HUD lets the pointer through; here everything takes it, to ask what is on top.
    const read = async () => {
      const solid = await page.addStyleTag({ content: "* { pointer-events: auto !important; }" });
      const list = await page.evaluate(readTexts);
      await solid.evaluate((s) => s.remove());
      return list;
    };
    const before = await read();
    const style = await page.addStyleTag({ content: HIDE });
    const png = (await page.screenshot({ scale: "css" })).toString("base64");
    await style.evaluate((s) => s.remove());
    // Only what stood there before and after the picture (a hint may end in between).
    const after = new Set((await read()).map((t) => JSON.stringify(t)));
    const texts = before.filter((t) => after.has(JSON.stringify(t)));
    const measured = await lab.evaluate(measure, { png, texts });
    if (measured.length === 0) throw new Error(`${name}: no text on the screen`);
    lines += measured.length;
    const worst = measured.reduce((a, b) => (b.worst < a.worst ? b : a));
    worstOfAll = Math.min(worstOfAll, worst.worst);
    console.log(
      `${worst.worst < MIN_CONTRAST ? "!!" : "ok"}  ${name}: ${measured.length} texts, lowest ` +
        `${worst.worst.toFixed(1)} : 1 ("${worst.text}")`,
    );
    for (const m of measured)
      if (m.worst < MIN_CONTRAST) failures.set(`${name}: "${m.text}"`, m.worst.toFixed(2));
  };
  await contrastStates({ browser, url: URL, check });
  for (const [what, worst] of failures) console.error(`  ${what} ${worst} : 1`);
  if (failures.size > 0) throw new Error(`${failures.size} texts under ${MIN_CONTRAST} : 1`);
  console.log(`e2e contrast: OK (${lines} texts, lowest ${worstOfAll.toFixed(1)} : 1)`);
} catch (err) {
  console.error(`e2e contrast FAILED: ${err.message ?? err}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}

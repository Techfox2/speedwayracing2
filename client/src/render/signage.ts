import { LEAGUE, SERIES } from "@game/shared";
import { CanvasTexture, ClampToEdgeWrapping, SRGBColorSpace } from "three";
import { css } from "../theme/colour.js";
import { type FontPairingId, SWATCH, shade, TINT_WHITE, tint } from "../theme/tokens.js";
import {
  type Cell,
  displayFontFor,
  drawImageIn,
  drawSponsor,
  fitText,
  type LeagueArt,
  SPONSORS,
  slantedPlate,
} from "./decals.js";
import { seededRandom } from "./textures.js";

/**
 * Track signage in the same flat decal style as the cars (design language, "Signage"): the
 * start/finish gantry sign, the timing tower and the billboards. Ink plates, palette colours,
 * the display font and the league marks; every sponsor is one of the made-up decal sponsors.
 */

export interface SignageStyle {
  readonly fonts: FontPairingId;
  readonly art: LeagueArt;
}

type Ctx = CanvasRenderingContext2D;
const INK = css(SWATCH.ink);
const LIGHT = css(tint(SWATCH.warmGrey, 0.6));

/** A canvas texture for a glTF part (UVs start at the top of the image: no flip). */
function modelTexture(width: number, height: number, draw: (ctx: Ctx) => void): CanvasTexture {
  const canvas =
    typeof document !== "undefined"
      ? document.createElement("canvas")
      : ({ width: 1, height: 1 } as HTMLCanvasElement);
  canvas.width = width;
  canvas.height = height;
  const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  if (ctx) draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.flipY = false;
  return texture;
}

function chequer(ctx: Ctx, x0: number, y0: number, cols: number, rows: number, cell: number) {
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? LIGHT : INK;
      ctx.fillRect(x0 + x * cell, y0 + y * cell, cell, cell);
    }
  }
}

/** Gantry sign: chequered ends, the league wordmark, the track name and the series badge. */
export function drawGantrySign(
  ctx: Ctx,
  trackName: string,
  style: SignageStyle,
  w = 1024,
  h = 128,
) {
  const font = displayFontFor(style.fonts);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);
  const cell = h / 4;
  chequer(ctx, 0, 0, 2, 4, cell);
  chequer(ctx, w - cell * 2, 0, 2, 4, cell);
  drawImageIn(ctx, style.art.wordmark, { x: cell * 2 + 10, y: 10, w: 190, h: h - 20 });
  drawImageIn(ctx, style.art.stock, { x: w - cell * 2 - 120, y: 8, w: 110, h: h - 16 });
  // Yellow underline bar, slanted, under the name.
  ctx.fillStyle = css(SWATCH.yellow);
  slantedPlate(ctx, 260, h - 26, w - 520, 10, 8);
  ctx.fill();
  ctx.fillStyle = LIGHT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, trackName.toUpperCase(), w / 2, h * 0.44, w - 540, h * 0.5, font);
}

export function gantrySignTexture(trackName: string, style: SignageStyle): CanvasTexture {
  return modelTexture(1024, 128, (ctx) => drawGantrySign(ctx, trackName, style));
}

/** The timing tower: league wordmark on top, then the running order in the display font. */
export function drawTimingTower(ctx: Ctx, style: SignageStyle, w = 128, h = 512) {
  const font = displayFontFor(style.fonts);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(SWATCH.periwinkle);
  ctx.fillRect(0, 0, w, 52);
  drawImageIn(ctx, style.art.wordmark, { x: 6, y: 4, w: w - 12, h: 44 });
  ctx.fillStyle = css(SWATCH.yellow);
  ctx.fillRect(0, 52, w, 30);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, "LAP 3", w / 2, 68, w - 16, 24, font);
  const rnd = seededRandom(5);
  const used = new Set<number>();
  for (let row = 0; row < 10; row++) {
    let n = 1 + Math.floor(rnd() * 12);
    while (used.has(n)) n = (n % 12) + 1;
    used.add(n);
    const y = 106 + row * 40;
    if (row % 2 === 1) {
      ctx.fillStyle = css(shade(SWATCH.warmGrey, 0.82));
      ctx.fillRect(0, y - 20, w, 40);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = css(SWATCH.yellow);
    fitText(ctx, String(row + 1), 10, y, 40, 30, font);
    ctx.textAlign = "right";
    ctx.fillStyle = LIGHT;
    fitText(ctx, n === 12 ? "00" : String(n), w - 12, y, 60, 30, font);
  }
}

export function timingTowerTexture(style: SignageStyle): CanvasTexture {
  return modelTexture(128, 512, (ctx) => drawTimingTower(ctx, style));
}

export const BILLBOARD_ATLAS_COLUMNS = 2;
export const BILLBOARD_ATLAS_ROWS = 4;
/** Cells of the billboard atlas: six sponsors, the league board and the series board. */
export const BILLBOARD_COUNT = BILLBOARD_ATLAS_COLUMNS * BILLBOARD_ATLAS_ROWS;
const BOARD_SPONSORS = [0, 4, 2, 10, 6, 14];

/** One billboard: a sponsor (index < 6) or a league board. */
function drawBoard(ctx: Ctx, i: number, cell: Cell, style: SignageStyle) {
  const font = displayFontFor(style.fonts);
  const { x, y, w, h } = cell;
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  const sponsor = SPONSORS[BOARD_SPONSORS[i] ?? -1];
  if (sponsor) {
    drawSponsor(ctx, sponsor, { x: x + 6, y: y + 6, w: w - 12, h: h - 12 }, font);
    return;
  }
  const league = i === 6;
  ctx.fillStyle = css(league ? SWATCH.teal : SWATCH.yellow);
  slantedPlate(ctx, x + 8, y + 8, w - 16, h - 16, 28);
  ctx.fill();
  drawImageIn(ctx, league ? style.art.wordmark : style.art.stock, {
    x: x + 30,
    y: y + 14,
    w: 150,
    h: h - 28,
  });
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const text = league ? LEAGUE.name.toUpperCase() : SERIES.stock.name.toUpperCase();
  fitText(ctx, text, x + 196, y + h / 2, w - 230, h * 0.3, font);
}

export function drawBillboardAtlas(ctx: Ctx, style: SignageStyle) {
  const cw = 512;
  const ch = 152;
  for (let i = 0; i < BILLBOARD_COUNT; i++) {
    const cell = {
      x: (i % BILLBOARD_ATLAS_COLUMNS) * cw,
      y: Math.floor(i / BILLBOARD_ATLAS_COLUMNS) * ch,
      w: cw,
      h: ch,
    };
    drawBoard(ctx, i, cell, style);
  }
}

/** All billboards in one atlas (2 × 4 cells of 512 × 152), so they draw in one call. */
export function billboardAtlasTexture(style: SignageStyle): CanvasTexture {
  return modelTexture(1024, 152 * 4, (ctx) => drawBillboardAtlas(ctx, style));
}

/** Plain white, for masks. */
export const SIGN_WHITE = css(TINT_WHITE);

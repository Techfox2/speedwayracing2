import { type GtMakeId, LEAGUE, SERIES, type SeriesId } from "@game/shared";
import { CanvasTexture, ClampToEdgeWrapping, SRGBColorSpace } from "three";
import { css } from "../theme/colour.js";
import { SWATCH, shade, tint } from "../theme/tokens.js";
import {
  type Cell,
  displayFont,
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
  const font = displayFont;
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

/** What the timing tower shows: the lap and the car numbers in race order. */
export interface TowerInfo {
  /** e.g. "LAP 3/6", "GRID" or "FINISH". */
  readonly heading: string;
  /** Car numbers ("00" = the player) from the leader down; the first 10 are shown. */
  readonly order: readonly string[];
  /** The race's series: its badge sits beside the league wordmark (SRL Stock if unset). */
  readonly series?: SeriesId;
  /** SRL GT: each row's make (prompt 17), its mark drawn between position and number. */
  readonly makes?: readonly (GtMakeId | undefined)[];
}

/** Rows the tower has room for. */
export const TOWER_ROWS = 10;

/** A placeholder order before a race starts (the grid). */
function gridOrder(): TowerInfo {
  const rnd = seededRandom(5);
  const used = new Set<number>();
  const order: string[] = [];
  for (let row = 0; row < TOWER_ROWS; row++) {
    let n = 1 + Math.floor(rnd() * 12);
    while (used.has(n)) n = (n % 12) + 1;
    used.add(n);
    order.push(n === 12 ? "00" : String(n));
  }
  return { heading: "LAP 3", order };
}

/** The timing tower: league wordmark on top, then the running order in the display font. */
export function drawTimingTower(
  ctx: Ctx,
  style: SignageStyle,
  w = 128,
  h = 512,
  info: TowerInfo = gridOrder(),
) {
  const font = displayFont;
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(SWATCH.periwinkle);
  ctx.fillRect(0, 0, w, 52);
  drawImageIn(ctx, style.art[info.series ?? "stock"], { x: 4, y: 4, w: 44, h: 44 });
  drawImageIn(ctx, style.art.wordmark, { x: 50, y: 4, w: w - 54, h: 44 });
  ctx.fillStyle = css(SWATCH.yellow);
  ctx.fillRect(0, 52, w, 30);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, info.heading, w / 2, 68, w - 16, 24, font);
  for (let row = 0; row < TOWER_ROWS; row++) {
    const number = info.order[row];
    if (number === undefined) break;
    const y = 106 + row * 40;
    if (row % 2 === 1) {
      ctx.fillStyle = css(shade(SWATCH.warmGrey, 0.82));
      ctx.fillRect(0, y - 20, w, 40);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = css(SWATCH.yellow);
    fitText(ctx, String(row + 1), 10, y, info.makes ? 30 : 40, 30, font);
    const make = info.makes?.[row];
    if (make !== undefined) {
      drawImageIn(ctx, style.art.makes?.[make], { x: 42, y: y - 13, w: 26, h: 26 });
    }
    ctx.textAlign = "right";
    // The player's number in the accent colour, everyone else in light text.
    ctx.fillStyle = number === "00" ? css(SWATCH.yellow) : LIGHT;
    fitText(ctx, number, w - 12, y, info.makes ? 44 : 60, 30, font);
  }
}

/** The timing tower texture and a way to redraw it with the live running order. */
export interface TimingTower {
  readonly texture: CanvasTexture;
  /** Redraws only when the text changed; returns whether it did. */
  update(info: TowerInfo): boolean;
}

export function timingTower(style: SignageStyle): TimingTower {
  let last = "";
  let ctxRef: Ctx | null = null;
  const texture = modelTexture(128, 512, (ctx) => {
    ctxRef = ctx;
    drawTimingTower(ctx, style);
  });
  return {
    texture,
    update(info) {
      const makes = info.makes?.slice(0, TOWER_ROWS).join(",") ?? "";
      const key = `${info.series ?? ""}|${info.heading}|${info.order.slice(0, TOWER_ROWS).join(",")}|${makes}`;
      if (key === last || ctxRef === null) return false;
      last = key;
      drawTimingTower(ctxRef, style, 128, 512, info);
      texture.needsUpdate = true;
      return true;
    },
  };
}

/** A static timing tower texture (style board). */
export function timingTowerTexture(style: SignageStyle): CanvasTexture {
  return timingTower(style).texture;
}

export const BILLBOARD_ATLAS_COLUMNS = 2;
export const BILLBOARD_ATLAS_ROWS = 4;
/** Cells of the billboard atlas: six sponsors, the league board and the series board. */
export const BILLBOARD_COUNT = BILLBOARD_ATLAS_COLUMNS * BILLBOARD_ATLAS_ROWS;
/** The Proving Oval's six board sponsors (the default when no venue theme is given). */
const DEFAULT_BOARD_SPONSORS = [
  "ZOOMBERRY",
  "MAPLEFLUX",
  "HALVIK",
  "KESTRAFIN",
  "TOVELLO",
  "COBALTINE",
];

/** One billboard: a sponsor (index < 6) or a league board. */
function drawBoard(
  ctx: Ctx,
  i: number,
  cell: Cell,
  style: SignageStyle,
  sponsors: readonly string[],
  series: SeriesId,
) {
  const font = displayFont;
  const { x, y, w, h } = cell;
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  const name = i < 6 ? sponsors[i] : undefined;
  const sponsor = SPONSORS.find((s) => s.name === name);
  if (sponsor) {
    drawSponsor(ctx, sponsor, { x: x + 6, y: y + 6, w: w - 12, h: h - 12 }, font);
    return;
  }
  const league = i === 6;
  ctx.fillStyle = css(league ? SWATCH.teal : SWATCH.yellow);
  slantedPlate(ctx, x + 8, y + 8, w - 16, h - 16, 28);
  ctx.fill();
  drawImageIn(ctx, league ? style.art.wordmark : style.art[series], {
    x: x + 30,
    y: y + 14,
    w: 150,
    h: h - 28,
  });
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const text = league ? LEAGUE.name.toUpperCase() : SERIES[series].name.toUpperCase();
  fitText(ctx, text, x + 196, y + h / 2, w - 230, h * 0.3, font);
}

export function drawBillboardAtlas(
  ctx: Ctx,
  style: SignageStyle,
  sponsors: readonly string[] = DEFAULT_BOARD_SPONSORS,
  series: SeriesId = "stock",
) {
  const cw = 512;
  const ch = 152;
  for (let i = 0; i < BILLBOARD_COUNT; i++) {
    const cell = {
      x: (i % BILLBOARD_ATLAS_COLUMNS) * cw,
      y: Math.floor(i / BILLBOARD_ATLAS_COLUMNS) * ch,
      w: cw,
      h: ch,
    };
    drawBoard(ctx, i, cell, style, sponsors, series);
  }
}

/**
 * All billboards in one atlas (2 × 4 cells of 512 × 152), so they draw in one call: the
 * venue's six sponsors (from its theme), the league board and the board of the venue's
 * series (SRL Stock unless it is an SRL Open venue).
 */
export function billboardAtlasTexture(
  style: SignageStyle,
  sponsors: readonly string[] = DEFAULT_BOARD_SPONSORS,
  series: SeriesId = "stock",
): CanvasTexture {
  return modelTexture(1024, 152 * 4, (ctx) => drawBillboardAtlas(ctx, style, sponsors, series));
}

/**
 * Shop names on a street circuit's city blocks: all made up (checked to be generic words,
 * not real chains). One cell each in the shop-sign atlas.
 */
export const SHOP_NAMES = [
  "MOLLO BAKERY",
  "PIER & PAGE BOOKS",
  "FENWICK CYCLES",
  "SALT ROW CAFE",
  "TALLOW LAMPS",
  "QUAYSIDE FLOWERS",
  "BRASSLING HATS",
  "OKRA & ONION",
  "NIMBLE NOODLE",
  "HARBOUR TAILOR",
  "VELLAMY GELATO",
  "TICKWELL REPAIRS",
  "LUMEN OPTICS",
  "TIDEMARK RECORDS",
  "PEBBLE PHARMACY",
  "KITEFOLD TOYS",
] as const;
/** Shop-sign atlas: one column of long cells (the sign band is 19 × 0.7 m). */
export const SHOP_ATLAS_COLUMNS = 1;
export const SHOP_ATLAS_ROWS = SHOP_NAMES.length;
const SHOP_PLATES = [
  SWATCH.teal,
  SWATCH.yellow,
  SWATCH.pink,
  SWATCH.periwinkle,
  SWATCH.cyan,
  SWATCH.warmGrey,
  SWATCH.deepRed,
  SWATCH.purple,
] as const;

/** Every shop sign: a palette plate with the shop's name in the display font. */
export function drawShopAtlas(ctx: Ctx): void {
  const w = 1024;
  const h = 40;
  SHOP_NAMES.forEach((name, i) => {
    const y = i * h;
    const plate = SHOP_PLATES[i % SHOP_PLATES.length] ?? SWATCH.teal;
    ctx.fillStyle = INK;
    ctx.fillRect(0, y, w, h);
    ctx.fillStyle = css(plate);
    ctx.fillRect(3, y + 3, w - 6, h - 6);
    const dark = plate === SWATCH.deepRed || plate === SWATCH.purple;
    ctx.fillStyle = dark ? LIGHT : INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, name, w / 2, y + h / 2 + 1, w * 0.6, h * 0.62, displayFont);
  });
}

export function shopAtlasTexture(): CanvasTexture {
  return modelTexture(1024, 40 * SHOP_ATLAS_ROWS, drawShopAtlas);
}

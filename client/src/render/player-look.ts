import type { Loadout } from "@game/shared";
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace, type Texture } from "three";
import { css, type Hex } from "../theme/colour.js";
import {
  FONTS,
  type LiveryScheme,
  PLAYER_HELMETS,
  PLAYER_LIVERY,
  PLAYER_NUMBER,
  PLAYER_PAINTS,
  SWATCH,
  TINT_WHITE,
} from "../theme/tokens.js";
import {
  ATLAS_SIZE,
  CELLS,
  type Cell,
  displayFont,
  drawNumber,
  drawSwoosh,
  numberCell,
  SPONSORS,
} from "./decals.js";

/**
 * The player's own look (prompt 21 part B): the garage loadout turned into what the car model
 * draws. The player's car samples its own copy of the decal atlas, where the livery pattern
 * (the swoosh cells), the style of the 00 and the yellow "this is you" plate are redrawn; AI
 * cars keep the shared atlas, so nothing the player picks can show on them.
 */
export interface PlayerStyle {
  readonly scheme: LiveryScheme;
  readonly pattern: string;
  readonly number: string;
  /** Helmet shell and trim, or undefined for the car's own helmet. */
  readonly helmet: { readonly shell: Hex; readonly trim: Hex } | undefined;
  /** Index into SPONSORS of the hood and side sponsor. */
  readonly sponsor: number;
}

/** The look before anything is changed (yellow 00, the sweep, the classic number). */
export const DEFAULT_PLAYER_STYLE: PlayerStyle = {
  scheme: PLAYER_LIVERY,
  pattern: "sweep",
  number: "classic",
  helmet: undefined,
  sponsor: 8,
};

/** The player's style from a garage loadout (unknown ids fall back to the default look). */
export function playerStyle(loadout: Loadout): PlayerStyle {
  const sponsor = SPONSORS.findIndex((s) => s.name.toLowerCase() === loadout.sponsor);
  return {
    scheme: PLAYER_PAINTS[loadout.paint] ?? PLAYER_LIVERY,
    pattern: loadout.pattern,
    number: loadout.number,
    helmet: PLAYER_HELMETS[loadout.helmet],
    sponsor: sponsor >= 0 ? sponsor : DEFAULT_PLAYER_STYLE.sponsor,
  };
}

/** The cell of the yellow 00 plate (in the shared atlas; only the player's car maps it). */
export const PLAYER_PLATE_CELL: Cell = CELLS.plate;

/** Atlas cells the player's copy redraws, for a key that says when a copy can be reused. */
export function playerAtlasKey(style: PlayerStyle): string {
  return `${style.pattern}|${style.number}`;
}

type Ctx = CanvasRenderingContext2D;

/** Livery patterns `drawPattern` draws (the garage catalogue's pattern ids). */
export const PATTERN_IDS = [
  "sweep",
  "twin",
  "blocks",
  "fade",
  "chevrons",
  "split",
  "checkers",
  "prestige-comet",
] as const;

/** Number styles `drawNumberStyle` draws (the garage catalogue's number ids). */
export const NUMBER_STYLE_IDS = [
  "classic",
  "block",
  "outline",
  "shadow",
  "stencil",
  "prestige-gilt",
] as const;

/**
 * A livery pattern in a swoosh cell (white, tinted with the second colour per car), drawn
 * from the nose (x = 0) to the tail (x = w); `rearOnRight` mirrors it for the other side.
 */
export function drawPattern(ctx: Ctx, cell: Cell, pattern: string, rearOnRight: boolean): void {
  if (pattern === "sweep") {
    drawSwoosh(ctx, cell, rearOnRight);
    return;
  }
  const { x, y, w, h } = cell;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(rearOnRight ? x : x + w, y);
  ctx.scale(rearOnRight ? 1 : -1, 1);
  ctx.fillStyle = css(TINT_WHITE);
  const poly = (pts: readonly number[]) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const px = (pts[i] ?? 0) * w;
      const py = (pts[i + 1] ?? 0) * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  switch (pattern) {
    case "twin":
      // Two bands nose to tail, the lower one wider.
      poly([0, 0.2, 1, 0.2, 1, 0.36, 0, 0.36]);
      poly([0, 0.5, 1, 0.5, 1, 0.78, 0, 0.78]);
      break;
    case "blocks":
      // Four blocks stepping up towards the tail, with slanted leading edges.
      for (let k = 0; k < 4; k++) {
        const x0 = 0.1 + k * 0.22;
        const top = 0.75 - k * 0.2;
        poly([x0 + 0.04, top, x0 + 0.2, top, x0 + 0.16, 1, x0, 1]);
      }
      break;
    case "fade": {
      // Halftone dots growing towards the tail (crisp dots, flat colour).
      const cols = 28;
      const rows = 4;
      for (let i = 0; i < cols; i++) {
        const t = i / (cols - 1);
        const r = (h / rows) * 0.5 * (0.15 + 0.85 * t);
        for (let j = 0; j < rows; j++) {
          ctx.beginPath();
          ctx.arc(((i + 0.5) / cols) * w, (j + 0.5) * (h / rows), r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "chevrons":
      // Five chevrons pointing forward, along the middle of the side.
      for (let k = 0; k < 5; k++) {
        const x0 = 0.2 + k * 0.14;
        poly([
          x0,
          0.5,
          x0 + 0.08,
          0.1,
          x0 + 0.13,
          0.1,
          x0 + 0.05,
          0.5,
          x0 + 0.13,
          0.9,
          x0 + 0.08,
          0.9,
        ]);
      }
      break;
    case "split":
      // Two-tone: the lower half of the side in the second colour.
      poly([0, 0.45, 1, 0.45, 1, 1, 0, 1]);
      break;
    case "checkers": {
      // A chequered band along the bottom (level 50).
      const n = 32;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 2; j++)
          if ((i + j) % 2 === 0) ctx.fillRect((i / n) * w, h * (0.5 + j * 0.25), w / n, h * 0.25);
      break;
    }
    case "prestige-comet":
      // A comet: a round head near the nose and a tail widening to the rear.
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.55, h * 0.3, 0, Math.PI * 2);
      ctx.fill();
      poly([0.16, 0.25, 1, 0.05, 1, 0.95, 0.16, 0.85]);
      break;
    default:
      drawSwoosh(ctx, cell, rearOnRight);
  }
  ctx.restore();
}

/**
 * The player's 00 in a number style (white fill tinted per car, ink lines), in `cell`.
 * "classic" is the shared atlas's own number.
 */
export function drawNumberStyle(ctx: Ctx, label: string, cell: Cell, style: string): void {
  const slant = FONTS.displaySlant;
  if (style === "classic") {
    drawNumber(ctx, label, cell, displayFont, slant);
    return;
  }
  const { x, y, w, h } = cell;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + w / 2, y + h * 0.54);
  const slanted = style !== "block";
  if (slanted) ctx.transform(1, 0, -Math.tan((slant * Math.PI) / 180), 1, 0, 0);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let px = h * (style === "block" ? 0.8 : 0.82);
  ctx.font = displayFont(px);
  while (ctx.measureText(label).width > w * 0.76 && px > 10) {
    px -= 2;
    ctx.font = displayFont(px);
  }
  ctx.lineJoin = "round";
  const ink = css(SWATCH.ink);
  const white = css(TINT_WHITE);
  const stroke = (colour: string, width: number, dx = 0, dy = 0) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = px * width;
    ctx.strokeText(label, dx, dy);
  };
  const fill = (colour: string, dx = 0, dy = 0) => {
    ctx.fillStyle = colour;
    ctx.fillText(label, dx, dy);
  };
  switch (style) {
    case "block":
      stroke(ink, 0.32);
      fill(white);
      break;
    case "outline":
      // Hollow figures: the number colour as a ring between two ink lines.
      stroke(ink, 0.34);
      stroke(white, 0.2);
      fill(ink);
      break;
    case "shadow": {
      const d = px * 0.08;
      stroke(ink, 0.2, d, d);
      fill(ink, d, d);
      stroke(ink, 0.2);
      fill(white);
      break;
    }
    case "stencil":
      stroke(ink, 0.2);
      fill(white);
      // Stencil bridges: two ink cuts across the figures.
      ctx.fillStyle = ink;
      ctx.fillRect(-w / 2, -px * 0.2, w, px * 0.06);
      ctx.fillRect(-w / 2, px * 0.14, w, px * 0.06);
      break;
    case "prestige-gilt":
      // A double ring: ink, number colour, ink, then the fill.
      stroke(ink, 0.42);
      stroke(white, 0.3);
      stroke(ink, 0.16);
      fill(white);
      break;
    default:
      stroke(ink, 0.2);
      fill(white);
  }
  ctx.restore();
}

/** True when the style needs its own atlas copy (another pattern or number style). */
export function needsOwnAtlas(style: PlayerStyle): boolean {
  return style.pattern !== "sweep" || style.number !== "classic";
}

/** Redraws the player's cells (pattern, number style) into a copy of the atlas. */
export function drawPlayerCells(ctx: Ctx, style: PlayerStyle): void {
  for (const side of ["l", "r"] as const) {
    const cell = CELLS.swoosh(side);
    ctx.clearRect(cell.x, cell.y, cell.w, cell.h);
    drawPattern(ctx, cell, style.pattern, side === "l");
  }
  const number = numberCell(PLAYER_NUMBER);
  ctx.clearRect(number.x, number.y, number.w, number.h);
  drawNumberStyle(ctx, PLAYER_NUMBER, number, style.number);
}

/**
 * The player's copy of the decal atlas: the shared atlas's picture with the player's cells
 * redrawn. Without a DOM (unit tests) it is an empty texture.
 */
export function playerAtlasTexture(base: Texture, style: PlayerStyle): CanvasTexture {
  const canvas =
    typeof document !== "undefined"
      ? document.createElement("canvas")
      : ({ width: 1, height: 1 } as HTMLCanvasElement);
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  const source = base.image as CanvasImageSource | undefined;
  if (ctx) {
    if (source && typeof document !== "undefined") ctx.drawImage(source, 0, 0);
    drawPlayerCells(ctx, style);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = base.anisotropy;
  return texture;
}

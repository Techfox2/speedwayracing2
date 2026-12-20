import { GT_MAKE_IDS, type GtMakeId, LEAGUE, SERIES } from "@game/shared";
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace, type Texture } from "three";
import makeBrennvikUrl from "../../../assets/export/ui/gt-make-brennvik.svg?url";
import makeCftUrl from "../../../assets/export/ui/gt-make-cft.svg?url";
import makeIlvaneUrl from "../../../assets/export/ui/gt-make-ilvane.svg?url";
import makeOstvaldUrl from "../../../assets/export/ui/gt-make-ostvald.svg?url";
import gtBadgeUrl from "../../../assets/export/ui/srl-gt-badge.svg?url";
import openBadgeUrl from "../../../assets/export/ui/srl-open-badge.svg?url";
import stockBadgeUrl from "../../../assets/export/ui/srl-stock-badge.svg?url";
import wordmarkUrl from "../../../assets/export/ui/srl-wordmark.svg?url";
import { css, type Hex } from "../theme/colour.js";
import {
  CAR_PARTS,
  FONT_FALLBACK,
  FONTS,
  PLAYER_NUMBER,
  PLAYER_PLATE,
  SWATCH,
  shade,
  TINT_WHITE,
  tint,
} from "../theme/tokens.js";

/**
 * The decal atlas: one 1024 × 1024 texture, drawn in code at load time (nothing downloaded),
 * holding every decal on the cars: race numbers, made-up sponsor logos, contingency sticker
 * rows, series badges and the league wordmark, windscreen banners, the nose and tail
 * stickers (headlights, grille) and the tyre sidewall lettering. Flat colours and crisp
 * edges only, never photographic. Decal quads on the models carry UVs 0..1 that the client
 * maps into a cell of this atlas (car-model.ts).
 */

export const ATLAS_SIZE = 1024;

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Made-up sponsors (original names; none is a real, well-known brand: see the design doc). */
export interface Sponsor {
  readonly name: string;
  readonly tag: string;
  readonly bg: Hex;
  readonly fg: Hex;
  readonly accent: Hex;
  readonly mark: MarkKind;
}

type MarkKind =
  | "berry"
  | "tread"
  | "spanner"
  | "drop"
  | "wave"
  | "column"
  | "slice"
  | "truck"
  | "bolt"
  | "arrow"
  | "shield"
  | "bubble"
  | "plug"
  | "star"
  | "flame"
  | "lens"
  | "dune"
  | "signal"
  | "bell"
  | "orbit";

const S = SWATCH;
const LIGHT_TEXT = tint(S.warmGrey, 0.6);

export const SPONSORS: readonly Sponsor[] = [
  { name: "ZOOMBERRY", tag: "soda", bg: S.pink, fg: LIGHT_TEXT, accent: S.yellow, mark: "berry" },
  { name: "GRITMORE", tag: "tyres", bg: S.ink, fg: S.yellow, accent: S.warmGrey, mark: "tread" },
  { name: "HALVIK", tag: "tools", bg: S.teal, fg: S.ink, accent: LIGHT_TEXT, mark: "spanner" },
  { name: "PELLARO", tag: "engine oil", bg: S.yellow, fg: S.ink, accent: S.deepRed, mark: "drop" },
  {
    name: "MAPLEFLUX",
    tag: "radio",
    bg: S.periwinkle,
    fg: LIGHT_TEXT,
    accent: S.ink,
    mark: "wave",
  },
  { name: "BRIGHTWICK", tag: "bank", bg: LIGHT_TEXT, fg: S.ink, accent: S.teal, mark: "column" },
  { name: "TOVELLO", tag: "pizza", bg: S.deepRed, fg: S.yellow, accent: LIGHT_TEXT, mark: "slice" },
  { name: "HAULVANE", tag: "trucks", bg: S.purple, fg: LIGHT_TEXT, accent: S.cyan, mark: "truck" },
  { name: "VOLTWREN", tag: "batteries", bg: S.ink, fg: S.cyan, accent: S.yellow, mark: "bolt" },
  { name: "QUILLFAST", tag: "shipping", bg: S.cyan, fg: S.ink, accent: S.purple, mark: "arrow" },
  {
    name: "KESTRAFIN",
    tag: "insurance",
    bg: shade(S.periwinkle, 0.55),
    fg: LIGHT_TEXT,
    accent: S.yellow,
    mark: "shield",
  },
  {
    name: "BUBBLECRATE",
    tag: "snacks",
    bg: S.yellow,
    fg: S.purple,
    accent: S.pink,
    mark: "bubble",
  },
  {
    name: "TORQMOSS",
    tag: "spark plugs",
    bg: S.warmGrey,
    fg: S.ink,
    accent: S.deepRed,
    mark: "plug",
  },
  { name: "GLIMMERJAR", tag: "candy", bg: S.purple, fg: S.yellow, accent: S.cyan, mark: "star" },
  {
    name: "COBALTINE",
    tag: "fuel",
    bg: shade(S.teal, 0.5),
    fg: S.yellow,
    accent: S.pink,
    mark: "flame",
  },
  { name: "SNAPRIDGE", tag: "cameras", bg: LIGHT_TEXT, fg: S.deepRed, accent: S.ink, mark: "lens" },
  {
    name: "DUNEHOLT",
    tag: "outdoor gear",
    bg: shade(S.warmGrey, 0.15),
    fg: S.ink,
    accent: S.teal,
    mark: "dune",
  },
  { name: "PLINKWAVE", tag: "internet", bg: S.teal, fg: LIGHT_TEXT, accent: S.ink, mark: "signal" },
  {
    name: "RUSTBELL",
    tag: "hardware",
    bg: S.deepRed,
    fg: LIGHT_TEXT,
    accent: S.yellow,
    mark: "bell",
  },
  {
    name: "ORBITOAST",
    tag: "cereal",
    bg: S.periwinkle,
    fg: S.yellow,
    accent: S.ink,
    mark: "orbit",
  },
];

/** Numbers pre-drawn in the atlas: the player's and 1–15 (grid slots). */
export const ATLAS_NUMBERS: readonly string[] = [
  PLAYER_NUMBER,
  ...Array.from({ length: 15 }, (_, i) => String(i + 1)),
];

const NUMBER_CELL = { w: 128, h: 96 };
const SPONSOR_CELL = { w: 204, h: 68 };

/** Where everything sits in the atlas (pixels, origin top-left). */
export const CELLS = {
  number: (i: number): Cell => ({
    x: (i % 8) * NUMBER_CELL.w,
    y: Math.floor(i / 8) * NUMBER_CELL.h,
    ...NUMBER_CELL,
  }),
  sponsor: (i: number): Cell => ({
    x: (i % 5) * SPONSOR_CELL.w,
    y: 192 + Math.floor(i / 5) * SPONSOR_CELL.h,
    ...SPONSOR_CELL,
  }),
  contingency: (i: number): Cell => ({ x: i * 512, y: 464, w: 512, h: 64 }),
  badgeStock: { x: 0, y: 528, w: 128, h: 128 } as Cell,
  wordmark: { x: 128, y: 528, w: 256, h: 96 } as Cell,
  badgeOpen: { x: 384, y: 528, w: 128, h: 128 } as Cell,
  banner: (i: number): Cell => ({ x: 512, y: 528 + i * 64, w: 512, h: 64 }),
  nose: { x: 0, y: 656, w: 256, h: 64 } as Cell,
  tail: { x: 512, y: 656, w: 512, h: 64 } as Cell,
  /** Livery sweep (tinted with the second colour), for the left and the right side. */
  swoosh: (side: "l" | "r"): Cell => ({ x: side === "l" ? 0 : 512, y: 816, w: 512, h: 64 }),
  /**
   * The player's yellow 00 plate (prompt 21 part B), in its own colours: only the player's
   * car maps it (roof, or the open car's rear wing). In the free space right of badgeGt.
   */
  plate: { x: 324, y: 657, w: 84, h: 63 } as Cell,
  /** Fully transparent: a number the atlas does not hold maps here (never "00"). */
  blank: { x: 0, y: 1008, w: 16, h: 16 } as Cell,
  /** Solid white: body faces sample this, so the body and its decals share one texture. */
  white: { x: 1008, y: 1008, w: 16, h: 16 } as Cell,
  tyre: { x: 0, y: 752, w: 1024, h: 48 } as Cell,
  // --- SRL GT (prompt 17) -------------------------------------------------------------
  /** The SRL GT series badge (small: it sits on the front wings). */
  badgeGt: { x: 256, y: 656, w: 64, h: 64 } as Cell,
  /** A make's headlamp (the left one; the right-hand quad mirrors it). */
  gtLamp: (make: GtMakeId): Cell => ({ x: makeIndex(make) * 128, y: 880, w: 128, h: 64 }),
  /** A make's mark (its badge, from the SVG in assets/export/ui/). */
  gtBadge: (make: GtMakeId): Cell => ({ x: 512 + makeIndex(make) * 64, y: 880, w: 64, h: 64 }),
  /** A make's mouth on the nose. */
  gtGrille: (make: GtMakeId): Cell => ({ x: makeIndex(make) * 192, y: 944, w: 192, h: 64 }),
  /** A make's side vent behind the front wheel. */
  gtVent: (make: GtMakeId): Cell => ({ x: 768 + makeIndex(make) * 64, y: 944, w: 64, h: 64 }),
} as const;

function makeIndex(make: GtMakeId): number {
  return Math.max(0, GT_MAKE_IDS.indexOf(make));
}

/** UV rectangle of a cell for model UVs (v counted from the top: glTF, flipY false). */
export function cellUv(cell: Cell): { u0: number; v0: number; u1: number; v1: number } {
  const inset = 1.5; // keep filtering inside the cell
  return {
    u0: (cell.x + inset) / ATLAS_SIZE,
    v0: (cell.y + inset) / ATLAS_SIZE,
    u1: (cell.x + cell.w - inset) / ATLAS_SIZE,
    v1: (cell.y + cell.h - inset) / ATLAS_SIZE,
  };
}

/**
 * The number each number cell holds now. Cells 1–15 start as 1–15; a race whose cars carry
 * other numbers (championship rivals: 42, 71…) has them drawn into cells no car of that race
 * uses (`prepareNumbers`). Cell 0 is always the player's 00.
 */
const cellLabels: string[] = [...ATLAS_NUMBERS];

export function numberCell(label: string): Cell {
  const i = cellLabels.indexOf(label);
  // A number the atlas does not hold shows nothing (before prompt 21 it showed "00", the
  // player's number, on championship rivals numbered above 15).
  return i < 0 ? CELLS.blank : CELLS.number(i);
}

/**
 * Makes sure the atlas holds every number in `labels` (the AI cars of a race): a missing one
 * is drawn into a cell whose number this race does not use. Returns the numbers that did not
 * fit (none while a race has at most 15 AI cars).
 */
export function prepareNumbers(atlas: Texture, labels: readonly string[]): string[] {
  const needed = new Set(labels.filter((l) => l !== PLAYER_NUMBER));
  const missing = [...needed].filter((l) => !cellLabels.includes(l));
  if (missing.length === 0) return [];
  const image = atlas.image as HTMLCanvasElement | undefined;
  const ctx = typeof image?.getContext === "function" ? image.getContext("2d") : null;
  const left: string[] = [];
  for (const label of missing) {
    const free = cellLabels.findIndex((l, i) => i > 0 && !needed.has(l));
    if (free < 0) {
      left.push(label);
      continue;
    }
    cellLabels[free] = label;
    if (ctx) {
      const cell = CELLS.number(free);
      ctx.clearRect(cell.x, cell.y, cell.w, cell.h);
      drawNumber(ctx, label, cell, displayFont, FONTS.displaySlant);
    }
  }
  atlas.needsUpdate = true;
  return left;
}

// --- Drawing -----------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;
/** A canvas font string for a pixel size. */
export type FontFn = (px: number) => string;

export function slantedPlate(ctx: Ctx, x: number, y: number, w: number, h: number, slant: number) {
  ctx.beginPath();
  ctx.moveTo(x + slant, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - slant, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

/** Text that fits a width: shrinks the font until it does. */
export function fitText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  font: (px: number) => string,
) {
  let px = size;
  ctx.font = font(px);
  while (ctx.measureText(text).width > maxW && px > 6) {
    px -= 1;
    ctx.font = font(px);
  }
  ctx.fillText(text, x, y);
}

/** A sponsor's mark: a simple flat shape in a square of side s centred on (cx, cy). */
export function drawMark(
  ctx: Ctx,
  kind: MarkKind,
  cx: number,
  cy: number,
  s: number,
  fg: string,
  accent: string,
): void {
  const r = s / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fg;
  ctx.strokeStyle = fg;
  ctx.lineWidth = s * 0.12;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const circle = (x: number, y: number, rad: number, colour = fg) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  };
  const poly = (pts: readonly number[], colour = fg) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const px = (pts[i] ?? 0) * r;
      const py = (pts[i + 1] ?? 0) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  switch (kind) {
    case "berry":
      circle(-0.3 * r, 0.2 * r, 0.45 * r);
      circle(0.3 * r, 0.2 * r, 0.45 * r);
      circle(0, -0.25 * r, 0.45 * r);
      poly([-0.2, -0.75, 0.35, -1, 0.15, -0.55], accent);
      break;
    case "tread":
      for (let k = -2; k <= 2; k++)
        poly([
          k * 0.4 - 0.15,
          -0.9,
          k * 0.4 + 0.15,
          -0.9,
          k * 0.4 - 0.05,
          0.9,
          k * 0.4 - 0.35,
          0.9,
        ]);
      break;
    case "spanner":
      ctx.rotate(-Math.PI / 4);
      ctx.fillRect(-0.15 * r, -0.6 * r, 0.3 * r, 1.5 * r);
      circle(0, -0.65 * r, 0.42 * r);
      ctx.fillStyle = accent;
      ctx.fillRect(-0.13 * r, -1.1 * r, 0.26 * r, 0.5 * r);
      break;
    case "drop":
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(0.8 * r, -0.1 * r, 0.7 * r, 0.9 * r, 0, 0.9 * r);
      ctx.bezierCurveTo(-0.7 * r, 0.9 * r, -0.8 * r, -0.1 * r, 0, -r);
      ctx.fill();
      circle(-0.2 * r, 0.3 * r, 0.16 * r, accent);
      break;
    case "wave":
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(-0.6 * r, 0.6 * r, (0.5 + k * 0.45) * r, -Math.PI / 2, 0);
        ctx.stroke();
      }
      circle(-0.6 * r, 0.6 * r, 0.2 * r);
      break;
    case "column":
      poly([-1, -0.35, 0, -1, 1, -0.35]);
      for (let k = -1; k <= 1; k++)
        ctx.fillRect((k * 0.55 - 0.13) * r, -0.25 * r, 0.26 * r, 0.9 * r);
      ctx.fillRect(-r, 0.72 * r, 2 * r, 0.22 * r);
      break;
    case "slice":
      poly([-0.9, -0.8, 0.9, -0.8, 0, 1]);
      circle(-0.25 * r, -0.35 * r, 0.16 * r, accent);
      circle(0.25 * r, -0.2 * r, 0.14 * r, accent);
      circle(0, 0.3 * r, 0.12 * r, accent);
      break;
    case "truck":
      ctx.fillRect(-r, -0.6 * r, 1.25 * r, 1.0 * r);
      poly([0.35, -0.2, 0.75, -0.2, 1, 0.15, 1, 0.4, 0.35, 0.4]);
      circle(-0.55 * r, 0.55 * r, 0.25 * r, accent);
      circle(0.6 * r, 0.55 * r, 0.25 * r, accent);
      break;
    case "bolt":
      poly([0.2, -1, -0.6, 0.15, -0.05, 0.15, -0.25, 1, 0.6, -0.2, 0.05, -0.2]);
      break;
    case "arrow":
      poly([-1, -0.25, 0.2, -0.25, 0.2, -0.75, 1, 0, 0.2, 0.75, 0.2, 0.25, -1, 0.25]);
      poly([-1, -0.7, -0.6, -0.7, -0.6, -0.45, -1, -0.45], accent);
      break;
    case "shield":
      poly([-0.8, -0.9, 0.8, -0.9, 0.8, 0.1, 0, 1, -0.8, 0.1]);
      poly([-0.35, -0.5, 0.35, -0.5, 0.35, 0.05, 0, 0.45, -0.35, 0.05], accent);
      break;
    case "bubble":
      circle(-0.35 * r, 0.25 * r, 0.6 * r);
      circle(0.45 * r, -0.35 * r, 0.42 * r, accent);
      circle(0.55 * r, 0.6 * r, 0.22 * r);
      break;
    case "plug":
      ctx.fillRect(-0.18 * r, -r, 0.36 * r, 0.5 * r);
      poly([-0.45, -0.45, 0.45, -0.45, 0.35, 0.35, -0.35, 0.35]);
      ctx.fillStyle = accent;
      ctx.fillRect(-0.08 * r, 0.35 * r, 0.16 * r, 0.6 * r);
      break;
    case "star": {
      const pts: number[] = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rad = k % 2 === 0 ? 1 : 0.42;
        pts.push(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      poly(pts);
      break;
    }
    case "flame":
      poly([
        0, -1, 0.55, -0.1, 0.7, 0.45, 0.35, 0.95, -0.35, 0.95, -0.7, 0.45, -0.45, -0.25, -0.2, 0.05,
      ]);
      poly([0, -0.2, 0.3, 0.4, 0.15, 0.8, -0.15, 0.8, -0.3, 0.4], accent);
      break;
    case "lens":
      circle(0, 0, 0.9 * r);
      circle(0, 0, 0.55 * r, accent);
      circle(0, 0, 0.28 * r);
      break;
    case "dune":
      poly([-1, 0.7, -0.35, -0.3, 0.1, 0.25, 0.45, -0.1, 1, 0.7]);
      circle(0.45 * r, -0.65 * r, 0.25 * r, accent);
      break;
    case "signal":
      for (let k = 0; k < 4; k++)
        ctx.fillRect(
          (-0.9 + k * 0.5) * r,
          (0.8 - (k + 1) * 0.42) * r,
          0.32 * r,
          (k + 1) * 0.42 * r,
        );
      break;
    case "bell":
      ctx.beginPath();
      ctx.moveTo(-0.75 * r, 0.6 * r);
      ctx.quadraticCurveTo(-0.6 * r, -0.9 * r, 0, -0.9 * r);
      ctx.quadraticCurveTo(0.6 * r, -0.9 * r, 0.75 * r, 0.6 * r);
      ctx.closePath();
      ctx.fill();
      circle(0, 0.75 * r, 0.2 * r, accent);
      break;
    case "orbit":
      circle(0, 0, 0.45 * r);
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.95 * r, 0.38 * r, -0.4, 0, Math.PI * 2);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** A sponsor logo in a cell: slanted plate, ink edge, mark and wordmark. */
export function drawSponsor(
  ctx: Ctx,
  sponsor: Sponsor,
  cell: Cell,
  displayFont: FontFn,
  withTag = true,
): void {
  const { x, y, w, h } = cell;
  const pad = Math.max(2, h * 0.06);
  const slant = h * 0.22;
  slantedPlate(ctx, x + pad, y + pad, w - 2 * pad, h - 2 * pad, slant);
  ctx.fillStyle = css(sponsor.bg);
  ctx.fill();
  ctx.lineWidth = Math.max(2, h * 0.06);
  ctx.strokeStyle = css(SWATCH.ink);
  ctx.stroke();
  const markSize = h * 0.52;
  drawMark(
    ctx,
    sponsor.mark,
    x + pad + slant + markSize * 0.55,
    y + h * 0.5,
    markSize,
    css(sponsor.fg),
    css(sponsor.accent),
  );
  ctx.fillStyle = css(sponsor.fg);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const textX = x + pad + slant + markSize * 1.25;
  const maxW = x + w - pad - slant * 0.6 - textX;
  fitText(ctx, sponsor.name, textX, y + h * (withTag ? 0.42 : 0.52), maxW, h * 0.42, displayFont);
  if (withTag) {
    ctx.globalAlpha = 0.85;
    fitText(
      ctx,
      sponsor.tag.toUpperCase(),
      textX,
      y + h * 0.75,
      maxW,
      h * 0.17,
      (px) => `600 ${px}px ${FONT_FALLBACK}`,
    );
    ctx.globalAlpha = 1;
  }
}

/**
 * A race number: bold slanted display figures, white fill (tinted per car by the vertex
 * colour) inside a thick ink outline, so it reads at speed on any paint.
 */
export function drawNumber(
  ctx: Ctx,
  label: string,
  cell: Cell,
  displayFont: FontFn,
  slant: number,
) {
  const { x, y, w, h } = cell;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + w / 2, y + h * 0.54);
  ctx.transform(1, 0, -Math.tan((slant * Math.PI) / 180), 1, 0, 0);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let px = h * 0.86;
  ctx.font = displayFont(px);
  while (ctx.measureText(label).width > w * 0.82 && px > 10) {
    px -= 2;
    ctx.font = displayFont(px);
  }
  ctx.lineJoin = "round";
  ctx.strokeStyle = css(SWATCH.ink);
  ctx.lineWidth = px * 0.2;
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = css(TINT_WHITE);
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

function drawContingency(ctx: Ctx, cell: Cell, first: number, displayFont: FontFn) {
  const n = 6;
  const gap = 6;
  const w = (cell.w - gap * (n - 1)) / n;
  for (let k = 0; k < n; k++) {
    const sponsor = SPONSORS[(first + k * 3) % SPONSORS.length];
    if (!sponsor) continue;
    const c = { x: cell.x + k * (w + gap), y: cell.y + 6, w, h: cell.h - 12 };
    ctx.fillStyle = css(sponsor.bg);
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.lineWidth = 3;
    ctx.strokeStyle = css(SWATCH.ink);
    ctx.strokeRect(c.x + 1.5, c.y + 1.5, c.w - 3, c.h - 3);
    drawMark(
      ctx,
      sponsor.mark,
      c.x + c.h * 0.42,
      c.y + c.h / 2,
      c.h * 0.48,
      css(sponsor.fg),
      css(sponsor.accent),
    );
    ctx.fillStyle = css(sponsor.fg);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    fitText(
      ctx,
      sponsor.name,
      c.x + c.h * 0.8,
      c.y + c.h / 2,
      c.w - c.h * 0.9,
      c.h * 0.32,
      displayFont,
    );
  }
}

function drawBanner(ctx: Ctx, cell: Cell, text: string, displayFont: FontFn, accent: Hex) {
  ctx.fillStyle = css(SWATCH.ink);
  ctx.fillRect(cell.x, cell.y + 8, cell.w, cell.h - 16);
  ctx.fillStyle = css(accent);
  ctx.fillRect(cell.x, cell.y + 8, cell.w, 5);
  ctx.fillRect(cell.x, cell.y + cell.h - 13, cell.w, 5);
  ctx.fillStyle = css(tint(SWATCH.warmGrey, 0.6));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(
    ctx,
    text,
    cell.x + cell.w / 2,
    cell.y + cell.h / 2 + 1,
    cell.w - 40,
    cell.h * 0.5,
    displayFont,
  );
}

/** Headlight and grille stickers across the nose (stock cars wear printed headlights). */
function drawNose(ctx: Ctx, cell: Cell) {
  const { x, y, w, h } = cell;
  const ink = css(SWATCH.ink);
  for (const side of [0, 1]) {
    const lw = w * 0.27;
    const lx = side === 0 ? x + 6 : x + w - 6 - lw;
    slantedPlate(ctx, lx, y + h * 0.12, lw, h * 0.5, side === 0 ? h * 0.18 : -h * 0.18);
    ctx.fillStyle = css(CAR_PARTS.headlight);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.fillStyle = css(tint(SWATCH.yellow, 0.9));
    ctx.fillRect(lx + lw * 0.3, y + h * 0.24, lw * 0.32, h * 0.18);
  }
  // Grille: an ink slot with slats, and a lower intake across the bumper.
  ctx.fillStyle = ink;
  ctx.fillRect(x + w * 0.35, y + h * 0.14, w * 0.3, h * 0.42);
  ctx.fillStyle = css(shade(SWATCH.warmGrey, 0.45));
  for (let k = 0; k < 3; k++)
    ctx.fillRect(x + w * 0.37, y + h * (0.22 + k * 0.11), w * 0.26, h * 0.04);
  ctx.fillStyle = ink;
  ctx.fillRect(x + w * 0.16, y + h * 0.72, w * 0.68, h * 0.2);
}

/** Tail panel sticker: bumper line with tow marks and the league initials. */
function drawTail(ctx: Ctx, cell: Cell, displayFont: FontFn) {
  const { x, y, w, h } = cell;
  ctx.fillStyle = css(SWATCH.ink);
  ctx.fillRect(x + w * 0.02, y + h * 0.55, w * 0.96, h * 0.32);
  ctx.fillStyle = css(SWATCH.yellow);
  ctx.fillRect(x + w * 0.1, y + h * 0.63, w * 0.06, h * 0.16);
  ctx.fillRect(x + w * 0.84, y + h * 0.63, w * 0.06, h * 0.16);
  ctx.fillStyle = css(SWATCH.ink);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, LEAGUE.name.toUpperCase(), x + w / 2, y + h * 0.27, w * 0.7, h * 0.36, displayFont);
}

/** The "this is you" plate: a yellow slanted plate, ink edge, ink 00 (its own colours). */
export function drawPlayerPlate(ctx: Ctx, cell: Cell): void {
  const { x, y, w, h } = cell;
  ctx.save();
  ctx.clearRect(x, y, w, h);
  const pad = 3;
  slantedPlate(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, h * 0.16);
  ctx.fillStyle = css(PLAYER_PLATE.plate);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = css(PLAYER_PLATE.edge);
  ctx.stroke();
  ctx.translate(x + w / 2, y + h * 0.54);
  ctx.transform(1, 0, -Math.tan((FONTS.displaySlant * Math.PI) / 180), 1, 0, 0);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = displayFont(h * 0.66);
  ctx.fillStyle = css(PLAYER_PLATE.number);
  ctx.fillText(PLAYER_NUMBER, 0, 0);
  ctx.restore();
}

/** The livery sweep: a band that rises towards the rear (white, tinted per car). */
export function drawSwoosh(ctx: Ctx, cell: Cell, rearOnRight: boolean) {
  const { x, y, w, h } = cell;
  ctx.save();
  ctx.translate(rearOnRight ? x : x + w, y);
  ctx.scale(rearOnRight ? 1 : -1, 1);
  ctx.fillStyle = css(TINT_WHITE);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.78);
  ctx.lineTo(w * 0.45, h * 0.6);
  ctx.lineTo(w * 0.86, h * 0.06);
  ctx.lineTo(w, h * 0.06);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  // A thin pinstripe above the sweep (also tinted).
  ctx.beginPath();
  ctx.moveTo(w * 0.05, h * 0.62);
  ctx.lineTo(w * 0.43, h * 0.47);
  ctx.lineTo(w * 0.78, h * 0.02);
  ctx.lineTo(w * 0.82, h * 0.02);
  ctx.lineTo(w * 0.45, h * 0.52);
  ctx.lineTo(w * 0.05, h * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Tyre sidewall lettering: wraps once around the tyre (two brand names and two marks). */
function drawTyre(ctx: Ctx, cell: Cell, displayFont: FontFn) {
  const { x, y, w, h } = cell;
  ctx.fillStyle = css(CAR_PARTS.tyre);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = css(tint(SWATCH.warmGrey, 0.4));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let k = 0; k < 2; k++) {
    const cx = x + w * (0.25 + k * 0.5);
    ctx.font = displayFont(Math.round(h * 0.62));
    ctx.fillText("GRITMORE", cx, y + h * 0.55);
    ctx.fillStyle = css(SWATCH.yellow);
    ctx.fillRect(cx + w * 0.17, y + h * 0.3, w * 0.03, h * 0.4);
    ctx.fillStyle = css(tint(SWATCH.warmGrey, 0.4));
  }
}

// --- SRL GT makes (prompt 17): each make's own lamp, mouth and vent shapes ---------------

/** A filled polygon from points in the unit square of `cell` (0..1 across and down). */
function unitPoly(ctx: Ctx, cell: Cell, pts: readonly number[], fill: string, stroke?: string) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const px = cell.x + (pts[i] ?? 0) * cell.w;
    const py = cell.y + (pts[i + 1] ?? 0) * cell.h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

/**
 * A make's headlamp, seen from above on the front wing (u across the car from the middle
 * outwards, v from the nose back). Each make has its own signature, none of them a real
 * make's: CFT three slanted dashes, Brennvik a hooded slit, Ostvald two stacked squares,
 * Ilvane an arrowhead.
 */
function drawGtLamp(ctx: Ctx, cell: Cell, make: GtMakeId) {
  const lamp = css(CAR_PARTS.headlight);
  const ink = css(SWATCH.ink);
  const lens = css(tint(SWATCH.yellow, 0.9));
  if (make === "cft") {
    for (let k = 0; k < 3; k++) {
      const o = k * 0.27;
      unitPoly(
        ctx,
        cell,
        [0.12 + o, 0.15, 0.3 + o, 0.15, 0.22 + o, 0.85, 0.04 + o, 0.85],
        lamp,
        ink,
      );
    }
  } else if (make === "brennvik") {
    unitPoly(ctx, cell, [0.05, 0.62, 0.9, 0.3, 0.95, 0.48, 0.1, 0.8], lamp, ink);
    unitPoly(ctx, cell, [0.04, 0.5, 0.92, 0.12, 0.96, 0.26, 0.08, 0.6], ink);
  } else if (make === "ostvald") {
    unitPoly(ctx, cell, [0.2, 0.1, 0.48, 0.1, 0.48, 0.45, 0.2, 0.45], lamp, ink);
    unitPoly(ctx, cell, [0.2, 0.55, 0.48, 0.55, 0.48, 0.9, 0.2, 0.9], lamp, ink);
    unitPoly(ctx, cell, [0.27, 0.2, 0.4, 0.2, 0.4, 0.33, 0.27, 0.33], lens);
  } else {
    unitPoly(
      ctx,
      cell,
      [0.06, 0.2, 0.62, 0.2, 0.95, 0.5, 0.62, 0.8, 0.06, 0.8, 0.36, 0.5],
      lamp,
      ink,
    );
    unitPoly(ctx, cell, [0.5, 0.4, 0.7, 0.5, 0.5, 0.6], lens);
  }
}

/**
 * A make's mouth on the nose (u across the car, v down). No slats and no split grilles:
 * CFT a low letterbox with one light blade, Brennvik a wide rounded mouth with two ducts,
 * Ostvald three small intakes, Ilvane a pointed duct.
 */
function drawGtGrille(ctx: Ctx, cell: Cell, make: GtMakeId) {
  const ink = css(SWATCH.ink);
  const dark = css(shade(SWATCH.ink, 0.4));
  const blade = css(shade(SWATCH.warmGrey, 0.35));
  if (make === "cft") {
    unitPoly(ctx, cell, [0.04, 0.35, 0.96, 0.35, 0.92, 0.85, 0.08, 0.85], ink);
    unitPoly(ctx, cell, [0.08, 0.55, 0.92, 0.55, 0.92, 0.63, 0.08, 0.63], blade);
  } else if (make === "brennvik") {
    ctx.beginPath();
    ctx.ellipse(
      cell.x + cell.w / 2,
      cell.y + cell.h * 0.58,
      cell.w * 0.46,
      cell.h * 0.34,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = ink;
    ctx.fill();
    unitPoly(ctx, cell, [0.16, 0.5, 0.3, 0.5, 0.3, 0.72, 0.16, 0.72], dark);
    unitPoly(ctx, cell, [0.7, 0.5, 0.84, 0.5, 0.84, 0.72, 0.7, 0.72], dark);
  } else if (make === "ostvald") {
    for (const [a, b] of [
      [0.04, 0.3],
      [0.37, 0.63],
      [0.7, 0.96],
    ] as const) {
      unitPoly(ctx, cell, [a, 0.4, b, 0.4, b - 0.02, 0.85, a + 0.02, 0.85], ink);
    }
  } else {
    unitPoly(ctx, cell, [0.08, 0.3, 0.92, 0.3, 0.6, 0.9, 0.4, 0.9], ink);
    unitPoly(ctx, cell, [0.3, 0.42, 0.7, 0.42, 0.56, 0.7, 0.44, 0.7], dark);
  }
}

/**
 * A make's side vent behind the front wheel (u along the side, v down): CFT three diagonal
 * gills, Brennvik one rounded vent with a strake, Ostvald a single slot, Ilvane a deep
 * door scoop. All body-coloured surrounds: no contrasting side blades.
 */
function drawGtVent(ctx: Ctx, cell: Cell, make: GtMakeId) {
  const ink = css(SWATCH.ink);
  const strake = css(shade(SWATCH.warmGrey, 0.35));
  if (make === "cft") {
    for (let k = 0; k < 3; k++) {
      const o = k * 0.28;
      unitPoly(ctx, cell, [0.1 + o, 0.85, 0.24 + o, 0.85, 0.42 + o, 0.15, 0.3 + o, 0.15], ink);
    }
  } else if (make === "brennvik") {
    unitPoly(
      ctx,
      cell,
      [0.12, 0.25, 0.88, 0.25, 0.94, 0.5, 0.88, 0.75, 0.12, 0.75, 0.06, 0.5],
      ink,
    );
    unitPoly(ctx, cell, [0.1, 0.46, 0.9, 0.46, 0.9, 0.56, 0.1, 0.56], strake);
  } else if (make === "ostvald") {
    unitPoly(ctx, cell, [0.1, 0.4, 0.9, 0.3, 0.9, 0.5, 0.1, 0.6], ink);
  } else {
    unitPoly(ctx, cell, [0.04, 0.2, 0.96, 0.6, 0.96, 0.9, 0.3, 0.9], ink);
    unitPoly(ctx, cell, [0.3, 0.55, 0.9, 0.72, 0.9, 0.84, 0.5, 0.84], css(shade(SWATCH.ink, 0.5)));
  }
}

function loadImage(url: string): Promise<HTMLImageElement | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(undefined);
    img.src = url;
  });
}

/** The league marks (SVG files in assets/export/ui/) as images, for drawing into canvases. */
export async function loadLeagueArt(): Promise<LeagueArt> {
  if (typeof Image === "undefined") return {};
  const [wordmark, stock, open, gt, ...makes] = await Promise.all([
    loadImage(wordmarkUrl),
    loadImage(stockBadgeUrl),
    loadImage(openBadgeUrl),
    loadImage(gtBadgeUrl),
    ...GT_MAKE_IDS.map((m) => loadImage(MAKE_MARK_URLS[m])),
  ]);
  return {
    wordmark,
    stock,
    open,
    gt,
    makes: Object.fromEntries(GT_MAKE_IDS.map((m, i) => [m, makes[i]])),
  };
}

export interface LeagueArt {
  readonly wordmark?: HTMLImageElement | undefined;
  readonly stock?: HTMLImageElement | undefined;
  readonly open?: HTMLImageElement | undefined;
  /** The SRL GT series badge (prompt 17). */
  readonly gt?: HTMLImageElement | undefined;
  /** Each GT make's mark (prompt 17). */
  readonly makes?: Partial<Record<GtMakeId, HTMLImageElement | undefined>>;
}

export const LEAGUE_ART_URLS = {
  wordmark: wordmarkUrl,
  stock: stockBadgeUrl,
  open: openBadgeUrl,
  gt: gtBadgeUrl,
};

/** Each GT make's mark, an SVG in assets/export/ui/ (prompt 17). */
export const MAKE_MARK_URLS: Readonly<Record<GtMakeId, string>> = {
  cft: makeCftUrl,
  brennvik: makeBrennvikUrl,
  ostvald: makeOstvaldUrl,
  ilvane: makeIlvaneUrl,
};

export function drawImageIn(ctx: Ctx, img: HTMLImageElement | undefined, cell: Cell) {
  if (!img) return;
  const scale = Math.min(cell.w / img.width, cell.h / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, cell.x + (cell.w - w) / 2, cell.y + (cell.h - h) / 2, w, h);
}

/** The display font as a canvas font for a pixel size. */
export const displayFont: FontFn = (px) =>
  `${FONTS.displayWeight} ${px}px "${FONTS.display}", ${FONT_FALLBACK}`;

/** Draws the whole atlas into a 2D context (the style board shows it as is). */
export function drawAtlas(ctx: Ctx, art: LeagueArt): void {
  const font = displayFont;
  const slant = FONTS.displaySlant;
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  cellLabels.forEach((label, i) => {
    drawNumber(ctx, label, CELLS.number(i), font, slant);
  });
  drawPlayerPlate(ctx, CELLS.plate);
  SPONSORS.forEach((s, i) => {
    drawSponsor(ctx, s, CELLS.sponsor(i), font);
  });
  drawContingency(ctx, CELLS.contingency(0), 1, font);
  drawContingency(ctx, CELLS.contingency(1), 2, font);
  drawImageIn(ctx, art.stock, CELLS.badgeStock);
  drawImageIn(ctx, art.wordmark, CELLS.wordmark);
  drawImageIn(ctx, art.open, CELLS.badgeOpen);
  drawBanner(ctx, CELLS.banner(0), SERIES.stock.name.toUpperCase(), font, SWATCH.yellow);
  drawBanner(ctx, CELLS.banner(1), LEAGUE.name.toUpperCase(), font, SWATCH.teal);
  drawNose(ctx, CELLS.nose);
  drawTail(ctx, CELLS.tail, font);
  drawSwoosh(ctx, CELLS.swoosh("l"), true);
  drawSwoosh(ctx, CELLS.swoosh("r"), false);
  drawTyre(ctx, CELLS.tyre, font);
  // SRL GT (prompt 17): the series badge, and each make's mark, lamp, mouth and vent.
  drawImageIn(ctx, art.gt, CELLS.badgeGt);
  for (const make of GT_MAKE_IDS) {
    drawImageIn(ctx, art.makes?.[make], CELLS.gtBadge(make));
    drawGtLamp(ctx, CELLS.gtLamp(make), make);
    drawGtGrille(ctx, CELLS.gtGrille(make), make);
    drawGtVent(ctx, CELLS.gtVent(make), make);
  }
  ctx.fillStyle = css(TINT_WHITE);
  const white = CELLS.white;
  ctx.fillRect(white.x, white.y, white.w, white.h);
}

/** The atlas as a texture for model UVs. Without a DOM (unit tests) it is an empty texture. */
export function decalAtlasTexture(art: LeagueArt): CanvasTexture {
  const canvas =
    typeof document !== "undefined"
      ? document.createElement("canvas")
      : ({ width: 1, height: 1 } as HTMLCanvasElement);
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  if (ctx) drawAtlas(ctx, art);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

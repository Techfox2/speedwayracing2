/**
 * The pictures on the garage's tiles (prompt 22): the paint, the pattern, the race number, the
 * helmet and the sponsor's decal themselves, drawn with the same code that dresses the car, so
 * a tile shows what the car will wear and never a word for it.
 */
import type { Cosmetic, GarageKey, Loadout } from "@game/shared";
import { displayFont, drawSponsor, SPONSORS } from "../render/decals.js";
import { drawNumberStyle, drawPattern } from "../render/player-look.js";
import { css, type Hex } from "../theme/colour.js";
import {
  CAR_PARTS,
  type LiveryScheme,
  PLAYER_HELMETS,
  PLAYER_LIVERY,
  PLAYER_NUMBER,
  PLAYER_PAINTS,
  STAGE,
  SWATCH,
  TINT_WHITE,
} from "../theme/tokens.js";
import { badgeIcon } from "./badges.js";
import { el, makeMark, seriesTag } from "./dom.js";

/** The picture's own pixels (drawn at twice the tile's size, so it stays sharp). */
const W = 240;
const H = 144;

type Ctx = CanvasRenderingContext2D;

function picture(draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const canvas = el("canvas", "tile-picture");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  return canvas;
}

/** A white-on-nothing drawing (as in the decal atlas) in a colour. */
function tinted(ctx: Ctx, colour: Hex, draw: (layer: Ctx) => void): void {
  const layer = document.createElement("canvas");
  layer.width = W;
  layer.height = H;
  const lc = layer.getContext("2d");
  if (!lc) return;
  draw(lc);
  lc.globalCompositeOperation = "source-in";
  lc.fillStyle = css(colour);
  lc.fillRect(0, 0, W, H);
  ctx.drawImage(layer, 0, 0);
}

const paintOf = (id: string): LiveryScheme => PLAYER_PAINTS[id] ?? PLAYER_LIVERY;

function fill(ctx: Ctx, colour: Hex): void {
  ctx.fillStyle = css(colour);
  ctx.fillRect(0, 0, W, H);
}

/** The side of the car: its main colour with the pattern in the second one. */
function side(ctx: Ctx, scheme: LiveryScheme, pattern: string): void {
  fill(ctx, scheme.main);
  tinted(ctx, scheme.second, (layer) =>
    drawPattern(layer, { x: 0, y: H * 0.18, w: W, h: H * 0.72 }, pattern, true),
  );
}

/** The race number in a style, on the car's main colour. */
function number(ctx: Ctx, scheme: LiveryScheme, style: string): void {
  fill(ctx, scheme.main);
  const cell = { x: W * 0.06, y: H * 0.05, w: W * 0.88, h: H * 0.9 };
  // White figures with ink lines, as in the decal atlas: the white takes the number's colour.
  const [figures, tint] = [document.createElement("canvas"), document.createElement("canvas")];
  for (const c of [figures, tint]) {
    c.width = W;
    c.height = H;
  }
  const [fc, tc] = [figures.getContext("2d"), tint.getContext("2d")];
  if (!fc || !tc) return;
  drawNumberStyle(fc, PLAYER_NUMBER, cell, style);
  tc.fillStyle = css(scheme.number);
  tc.fillRect(0, 0, W, H);
  tc.globalCompositeOperation = "multiply";
  tc.drawImage(figures, 0, 0);
  // Only the figures: the ground is the car's colour.
  tc.globalCompositeOperation = "destination-in";
  tc.drawImage(figures, 0, 0);
  ctx.drawImage(tint, 0, 0);
}

/** A helmet from the side: shell, trim over the top, dark visor, ink lines. */
function helmet(ctx: Ctx, shell: Hex, trim: Hex): void {
  fill(ctx, SWATCH.warmGrey);
  const ink = css(SWATCH.ink);
  ctx.lineWidth = 7;
  ctx.lineJoin = "round";
  ctx.strokeStyle = ink;
  const body = new Path2D(
    "M68 116 C48 92 50 40 96 24 C142 8 190 34 194 74 L196 92 C197 104 190 118 176 120 L92 126 Z",
  );
  ctx.fillStyle = css(shell);
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = css(trim);
  ctx.beginPath();
  ctx.moveTo(96, 14);
  ctx.quadraticCurveTo(66, 60, 82, 134);
  ctx.lineTo(114, 134);
  ctx.quadraticCurveTo(96, 62, 130, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.stroke(body);
  ctx.beginPath();
  ctx.roundRect(134, 50, 70, 34, [14, 6, 6, 14]);
  ctx.fillStyle = css(STAGE.visor);
  ctx.fill();
  ctx.stroke();
}

function sponsorDecal(ctx: Ctx, scheme: LiveryScheme, id: string): void {
  fill(ctx, scheme.main);
  const sponsor = SPONSORS.find((s) => s.name.toLowerCase() === id);
  const w = W * 0.94;
  const h = w / 3;
  if (sponsor)
    drawSponsor(ctx, sponsor, { x: (W - w) / 2, y: (H - h) / 2, w, h }, displayFont, false);
}

/** What a cosmetic looks like, on the car as it is dressed in `loadout`. */
export function cosmeticPicture(item: Cosmetic, loadout: Loadout): HTMLElement {
  const scheme = paintOf(loadout.paint);
  switch (item.kind) {
    case "paint":
      return picture((ctx) => side(ctx, paintOf(item.id), loadout.pattern));
    case "pattern":
      return picture((ctx) => side(ctx, scheme, item.id));
    case "number":
      return picture((ctx) => number(ctx, scheme, item.id));
    case "helmet": {
      const h = PLAYER_HELMETS[item.id];
      return picture((ctx) => helmet(ctx, h?.shell ?? CAR_PARTS.helmet, h?.trim ?? TINT_WHITE));
    }
    case "sponsor":
      return picture((ctx) => sponsorDecal(ctx, scheme, item.id));
    case "badge": {
      const box = el("span", "tile-picture tile-badge");
      const icon = badgeIcon(item.id);
      if (icon) box.append(icon);
      else box.append(el("span", "tile-none", "None"));
      return box;
    }
    case "title":
      return el("span", "tile-picture tile-title", item.name);
  }
}

/** A garage slot: the series' badge, or the make's mark, large. */
export function slotPicture(key: GarageKey): HTMLElement {
  const box = el("span", "tile-picture tile-slot");
  const mark = key.startsWith("gt:") ? makeMark(key.slice(3)) : undefined;
  if (mark) box.append(mark);
  else if (key === "stock" || key === "open") {
    const badge = seriesTag(key).querySelector("img");
    if (badge) box.append(badge);
  }
  return box;
}

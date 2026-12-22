/**
 * The posters of a championship's rounds (prompt 22): each venue's own sky, hills and scenery
 * in flat colours from the theme's environments, the road running out of the picture and the
 * track's map over it. Drawn in code; every poster is ours.
 */
import { buildTrack, TRACK_DATA } from "@game/shared";
import { css, type Hex } from "../theme/colour.js";
import { ENV, ENVIRONMENTS, type EnvironmentColours, SWATCH } from "../theme/tokens.js";
import { el } from "./dom.js";
import { trackMapSvg } from "./track-info.js";

const W = 300;
const H = 400;
type Ctx = CanvasRenderingContext2D;

function shape(ctx: Ctx, colour: Hex, points: readonly number[]): void {
  ctx.fillStyle = css(colour);
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2)
    ctx.lineTo((points[i] ?? 0) * W, (points[i + 1] ?? 0) * H);
  ctx.closePath();
  ctx.fill();
}

function conifer(ctx: Ctx, e: EnvironmentColours, x: number, y: number, s: number): void {
  shape(ctx, e.trunk, [
    x - 0.012 * s,
    y,
    x + 0.012 * s,
    y,
    x + 0.012 * s,
    y - 0.05,
    x - 0.012 * s,
    y - 0.05,
  ]);
  for (const [i, colour] of [e.leaves, e.leaves, e.leavesLight].entries()) {
    const top = y - (0.1 + i * 0.05) * s;
    const w = (0.08 - i * 0.02) * s;
    shape(ctx, colour, [x - w, top + 0.075 * s, x + w, top + 0.075 * s, x, top - 0.03 * s]);
  }
}

function broadleaf(ctx: Ctx, e: EnvironmentColours, x: number, y: number, s: number): void {
  shape(ctx, e.trunk, [
    x - 0.012 * s,
    y,
    x + 0.012 * s,
    y,
    x + 0.01 * s,
    y - 0.08 * s,
    x - 0.01 * s,
    y - 0.08 * s,
  ]);
  for (const [dx, dy, r, colour] of [
    [0, 0.12, 0.075, e.leaves],
    [0.02, 0.145, 0.05, e.leavesLight],
  ] as const) {
    ctx.fillStyle = css(colour);
    ctx.beginPath();
    ctx.arc((x + dx * s) * W, (y - dy * s) * H, r * s * W, 0, 7);
    ctx.fill();
  }
}

function palm(ctx: Ctx, e: EnvironmentColours, x: number, y: number, s: number): void {
  const top = y - 0.24 * s;
  shape(ctx, e.palmTrunk, [
    x - 0.012,
    y,
    x + 0.012,
    y,
    x + 0.03 * s + 0.008,
    top,
    x + 0.03 * s - 0.006,
    top,
  ]);
  for (const a of [-2.9, -2.3, -1.6, -0.8, -0.2, 0.25]) {
    const [dx, dy] = [Math.cos(a) * 0.15 * s, Math.sin(a) * 0.075 * s];
    const cx = x + 0.03 * s;
    shape(ctx, e.palmLeaves, [
      cx,
      top - 0.012,
      cx + dx,
      top + dy + 0.035 * s,
      cx + dx * 0.45,
      top + dy * 0.8 + 0.022,
    ]);
  }
}

function cactus(ctx: Ctx, e: EnvironmentColours, x: number, y: number, s: number): void {
  const bar = (x0: number, y0: number, w: number, h: number, colour: Hex) => {
    ctx.fillStyle = css(colour);
    ctx.beginPath();
    ctx.roundRect((x + x0 * s) * W, (y + y0 * s) * H, w * s * W, h * s * H, w * s * W * 0.5);
    ctx.fill();
  };
  bar(-0.022, -0.2, 0.044, 0.2, e.cactus);
  bar(-0.08, -0.15, 0.032, 0.075, e.cactus);
  bar(-0.08, -0.095, 0.075, 0.024, e.cactus);
  bar(0.048, -0.17, 0.032, 0.08, e.cactusDark);
  bar(0.004, -0.11, 0.076, 0.024, e.cactusDark);
}

/** The far hills, then what stands in front of them, by kind of venue. */
function scenery(ctx: Ctx, kind: keyof typeof ENVIRONMENTS, e: EnvironmentColours): void {
  if (kind === "coastal") {
    shape(ctx, e.water, [0, 0.44, 1, 0.44, 1, 0.6, 0, 0.6]);
    shape(ctx, e.waterLight, [0.1, 0.47, 0.6, 0.47, 0.55, 0.48, 0.12, 0.48]);
    shape(ctx, e.waterLight, [0.4, 0.51, 0.95, 0.51, 0.9, 0.52, 0.44, 0.52]);
    shape(ctx, e.hillsFar, [0.55, 0.44, 0.72, 0.37, 0.86, 0.4, 1, 0.35, 1, 0.44]);
    shape(ctx, e.sand, [0, 0.57, 1, 0.53, 1, 0.64, 0, 0.66]);
    palm(ctx, e, 0.14, 0.62, 1.15);
    palm(ctx, e, 0.84, 0.58, 0.9);
    return;
  }
  if (kind === "city") {
    const towers = [0.3, 0.2, 0.33, 0.14, 0.26, 0.36, 0.22, 0.3];
    towers.forEach((top, i) => {
      const x = i / towers.length;
      const w = 1 / towers.length + 0.004;
      shape(ctx, i % 2 ? e.hills : e.hillsFar, [x, top, x + w, top, x + w, 0.6, x, 0.6]);
      ctx.fillStyle = css(SWATCH.yellow);
      for (let r = 0; r < 5; r++)
        for (let c = 0; c < 2; c++)
          if ((i * 3 + r * 5 + c * 2) % 4 !== 0)
            ctx.fillRect((x + 0.025 + c * 0.045) * W, (top + 0.03 + r * 0.045) * H, 7, 8);
    });
    return;
  }
  if (kind === "desert") {
    shape(
      ctx,
      e.hillsFar,
      [
        0, 0.42, 0.12, 0.33, 0.34, 0.33, 0.4, 0.44, 0.62, 0.45, 0.7, 0.3, 0.92, 0.3, 1, 0.38, 1,
        0.6, 0, 0.6,
      ],
    );
    shape(ctx, e.hills, [0, 0.5, 0.2, 0.46, 0.42, 0.52, 0.66, 0.47, 1, 0.53, 1, 0.62, 0, 0.62]);
    cactus(ctx, e, 0.15, 0.68, 1.15);
    cactus(ctx, e, 0.87, 0.62, 0.8);
    return;
  }
  const flat = kind === "plains" ? 0.5 : 1;
  const hill = (x: number, rise: number) => [x, 0.52 - rise * flat];
  shape(ctx, e.hillsFar, [
    0,
    0.6,
    ...hill(0, 0.08),
    ...hill(0.2, 0.16),
    ...hill(0.44, 0.08),
    ...hill(0.7, 0.19),
    ...hill(1, 0.09),
    1,
    0.6,
  ]);
  shape(ctx, e.hills, [
    0,
    0.62,
    ...hill(0, 0.03),
    ...hill(0.3, 0.07),
    ...hill(0.6, 0.02),
    ...hill(0.85, 0.08),
    ...hill(1, 0.05),
    1,
    0.62,
  ]);
  if (kind === "plains") {
    shape(ctx, e.groundDry, [0, 0.62, 0.4, 0.57, 1, 0.6, 1, 0.66, 0, 0.68]);
    for (const [x, s] of [
      [0.1, 0.8],
      [0.2, 0.7],
      [0.78, 0.7],
      [0.88, 0.85],
    ] as const)
      broadleaf(ctx, e, x, 0.63, s);
    return;
  }
  const tree = kind === "woodland" ? conifer : broadleaf;
  const trees = kind === "woodland" ? [0.03, 0.14, 0.27, 0.74, 0.86, 0.97] : [0.1, 0.24, 0.9];
  trees.forEach((x, i) => {
    tree(ctx, e, x, 0.63 + (i % 2) * 0.03, 1 + (i % 3) * 0.25);
  });
}

function drawVenue(ctx: Ctx, kind: keyof typeof ENVIRONMENTS): void {
  const e = ENVIRONMENTS[kind];
  shape(ctx, e.skyTop, [0, 0, 1, 0, 1, 1, 0, 1]);
  shape(ctx, e.skyMid, [0, 0.16, 1, 0.1, 1, 1, 0, 1]);
  shape(ctx, e.skyLow, [0, 0.33, 1, 0.28, 1, 1, 0, 1]);
  scenery(ctx, kind, e);
  shape(ctx, e.ground, [0, 0.62, 1, 0.6, 1, 1, 0, 1]);
  shape(ctx, e.groundLight, [0, 0.7, 1, 0.65, 1, 0.71, 0, 0.78]);
  // The road, out of the picture towards the player, a kerb along each side.
  shape(ctx, SWATCH.yellow, [0.4, 0.64, 0.6, 0.64, 1.14, 1, -0.14, 1]);
  shape(ctx, ENV.asphalt, [0.42, 0.64, 0.58, 0.64, 1.02, 1, -0.02, 1]);
}

/** The pictures drawn so far, by venue (each is drawn once). */
const drawn = new Map<string, string>();

function venuePicture(kind: keyof typeof ENVIRONMENTS): string {
  const known = drawn.get(kind);
  if (known !== undefined) return known;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) drawVenue(ctx, kind);
  const url = canvas.toDataURL();
  drawn.set(kind, url);
  return url;
}

/** A poster's picture: the venue, and the track's map over it. */
export function posterArt(trackId: string): HTMLElement {
  const box = el("div", "poster-art");
  const data = TRACK_DATA[trackId];
  if (!data) return box;
  const venue = el("img", "poster-venue");
  venue.alt = "";
  venue.src = venuePicture(data.venue.environment);
  box.append(venue, trackMapSvg(buildTrack(data.def), 260, 170));
  return box;
}

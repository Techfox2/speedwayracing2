import {
  CanvasTexture,
  ClampToEdgeWrapping,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import { css } from "../theme/colour.js";
import { ENV, SWATCH } from "../theme/tokens.js";

/**
 * Small tiling textures drawn in code on canvases (no image files, nothing downloaded): the
 * chequered line, the wall padding and the fence mesh. Flat palette colours with hard edges
 * (design language). Signs and boards are in signage.ts, car decals in decals.ts.
 */

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

/**
 * `forModel`: the texture goes on a part of a glTF model, whose UVs start at the top of
 * the image (so it is not flipped on upload).
 */
function canvasTexture(
  width: number,
  height: number,
  draw: Draw,
  repeat = false,
  forModel = false,
): CanvasTexture {
  // Without a DOM (unit tests) the texture is empty.
  const canvas =
    typeof document !== "undefined"
      ? document.createElement("canvas")
      : ({ width: 1, height: 1 } as HTMLCanvasElement);
  canvas.width = width;
  canvas.height = height;
  const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  if (ctx) draw(ctx, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  texture.flipY = !forModel;
  return texture;
}

/** Small seeded random generator (mulberry32), for repeatable patterns. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Two rows of black and white squares for the start/finish line. */
export function checkerTexture(): CanvasTexture {
  const texture = canvasTexture(
    64,
    16,
    (ctx, w, h) => {
      const cell = h / 2;
      for (let x = 0; x < w / cell; x++) {
        for (let y = 0; y < 2; y++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? css(ENV.paint) : css(SWATCH.ink);
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    },
    true,
  );
  texture.magFilter = NearestFilter;
  return texture;
}

/**
 * Kerb stripes (prompt 19): one red and one white block side by side, tiling along the kerb
 * (u = distance / two stripe lengths), hard-edged up close.
 */
export function kerbTexture(): CanvasTexture {
  const texture = canvasTexture(
    16,
    4,
    (ctx, w, h) => {
      ctx.fillStyle = css(ENV.kerbRed);
      ctx.fillRect(0, 0, w / 2, h);
      ctx.fillStyle = css(ENV.kerbWhite);
      ctx.fillRect(w / 2, 0, w / 2, h);
    },
    true,
  );
  texture.magFilter = NearestFilter;
  return texture;
}

/** Padded barrier: light panels with ink seams and a periwinkle band, tiling every 4 m. */
export function paddingTexture(): CanvasTexture {
  return canvasTexture(
    128,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = css(ENV.concreteLight);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = css(ENV.concrete);
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = css(SWATCH.ink);
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(w / 2, 0, 3, h);
      ctx.fillStyle = css(SWATCH.periwinkle);
      ctx.fillRect(0, h * 0.08, w, h * 0.12);
    },
    true,
  );
}

/** Diamond wire mesh with transparent holes (alpha-tested), 1 m square per tile. */
export function fenceTexture(): CanvasTexture {
  return canvasTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = css(ENV.concreteLight);
      ctx.lineWidth = 2;
      const step = 16;
      for (let i = -h; i < w + h; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.moveTo(i + h, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
      }
      ctx.fillStyle = css(SWATCH.ink);
      ctx.fillRect(0, 0, w, 3);
    },
    true,
  );
}

export function setAnisotropy(textures: readonly Texture[], value: number): void {
  for (const t of textures) t.anisotropy = value;
}

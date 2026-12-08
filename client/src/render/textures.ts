import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

/**
 * Textures drawn in code on canvases (no image files, nothing downloaded): asphalt
 * grain, track markings, wall padding, fence mesh, car numbers, signs and boards.
 * Every name on a sign is made up. Random patterns use a fixed seed, so the venue looks
 * the same every time.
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
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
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

function speckle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  seed: number,
  colours: readonly string[],
  size: number,
): void {
  const rnd = seededRandom(seed);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colours[Math.floor(rnd() * colours.length)] ?? "#000";
    const s = size * (0.5 + rnd());
    ctx.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

/** Light grey grain multiplied over the asphalt's vertex colour. Tiles every 8 m. */
export function asphaltTexture(): CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#d8d8d8";
      ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 9000, 1, ["#bdbdbd", "#c9c9c9", "#e9e9e9", "#f4f4f4", "#a9a9a9"], 1.4);
    },
    true,
  );
}

/** Grass grain for the ground (multiplied over the vertex colours). */
export function grassTexture(): CanvasTexture {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#e0e0e0";
      ctx.fillRect(0, 0, w, h);
      speckle(ctx, w, h, 2600, 2, ["#c8d2c0", "#f2f6ec", "#d4dccb", "#b9c4b0"], 2);
    },
    true,
  );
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
          ctx.fillStyle = (x + y) % 2 === 0 ? "#f4f4f4" : "#16181b";
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    },
    true,
  );
  texture.magFilter = LinearFilter;
  return texture;
}

/** Padded barrier: light panels with dark seams, tiling every 4 m along the wall. */
export function paddingTexture(): CanvasTexture {
  return canvasTexture(
    128,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = "#e7e5df";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#c9c6bf";
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = "#5d636b";
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(w / 2, 0, 3, h);
      ctx.fillStyle = "#3c7fd0";
      ctx.fillRect(0, h * 0.08, w, h * 0.1);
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
      ctx.strokeStyle = "rgba(196,202,210,1)";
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
      ctx.fillStyle = "rgba(120,128,138,1)";
      ctx.fillRect(0, 0, w, 3);
    },
    true,
  );
}

/** Soft dark ellipse for the cheap car shadow (Low preset). */
export function blobShadowTexture(): CanvasTexture {
  return canvasTexture(64, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(0.7, "rgba(0,0,0,0.35)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.setTransform(1, 0, 0, h / w, 0, 0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

/** The car number: a white roundel with a dark number, drawn per car. */
export function numberTexture(number: number, ring: string): CanvasTexture {
  return canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f7f4ec";
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#141a22";
      ctx.font = `bold ${Math.round(h * 0.6)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(number), w / 2, h * 0.54);
    },
    false,
    true,
  );
}

/** Sign over the start/finish line: the track's name between chequered ends. */
export function gantrySignTexture(trackName: string): CanvasTexture {
  return canvasTexture(
    1024,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#16202b";
      ctx.fillRect(0, 0, w, h);
      const cell = h / 4;
      for (const x0 of [0, w - cell * 3]) {
        for (let x = 0; x < 3; x++) {
          for (let y = 0; y < 4; y++) {
            ctx.fillStyle = (x + y) % 2 === 0 ? "#f4f4f4" : "#16181b";
            ctx.fillRect(x0 + x * cell, y * cell, cell, cell);
          }
        }
      }
      ctx.fillStyle = "#f4f1e8";
      ctx.font = `bold ${Math.round(h * 0.5)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(trackName.toUpperCase(), w / 2, h * 0.54);
    },
    false,
    true,
  );
}

/** The timing pylon's running order: placeholder position numbers on a dark board. */
export function pylonTexture(): CanvasTexture {
  return canvasTexture(
    128,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#0f151c";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1f8a8a";
      ctx.fillRect(0, 0, w, 44);
      ctx.fillStyle = "#f4f1e8";
      ctx.font = "bold 30px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("LAP", w / 2, 23);
      const rnd = seededRandom(5);
      const used = new Set<number>();
      ctx.font = "bold 34px system-ui, sans-serif";
      for (let row = 0; row < 11; row++) {
        let n = 1 + Math.floor(rnd() * 12);
        while (used.has(n)) n = (n % 12) + 1;
        used.add(n);
        const y = 70 + row * 40;
        ctx.fillStyle = "#e3b43c";
        ctx.textAlign = "left";
        ctx.fillText(String(row + 1), 10, y);
        ctx.fillStyle = "#f4f1e8";
        ctx.textAlign = "right";
        ctx.fillText(String(n), w - 12, y);
      }
    },
    false,
    true,
  );
}

/** Made-up sponsors for the billboards (original names, no real brands). */
export const BILLBOARD_BRANDS: readonly {
  readonly name: string;
  readonly tag: string;
  readonly bg: string;
  readonly fg: string;
}[] = [
  { name: "ZOOMBERRY", tag: "soda", bg: "#d6463c", fg: "#fff6e6" },
  { name: "Gritmore", tag: "tyres", bg: "#1b2430", fg: "#e3b43c" },
  { name: "HALVIK", tag: "tools", bg: "#1f8a8a", fg: "#f4f1e8" },
  { name: "Pellaro", tag: "engine oil", bg: "#f2cf3a", fg: "#1b2430" },
  { name: "Mapleflux", tag: "radio", bg: "#2d6cdf", fg: "#ffffff" },
  { name: "Brightwick", tag: "bank", bg: "#f4f1e8", fg: "#2f3b4c" },
  { name: "Tovello", tag: "pizza", bg: "#2fa84f", fg: "#ffffff" },
  { name: "OKAPI", tag: "trucks", bg: "#8e44ad", fg: "#f4f1e8" },
];

export const BILLBOARD_ATLAS_COLUMNS = 2;
export const BILLBOARD_ATLAS_ROWS = 4;

/** All billboards in one atlas (2 × 4 cells, each 512 × 152), so they draw in one call. */
export function billboardAtlasTexture(): CanvasTexture {
  const cw = 512;
  const ch = 152;
  return canvasTexture(
    cw * BILLBOARD_ATLAS_COLUMNS,
    ch * BILLBOARD_ATLAS_ROWS,
    (ctx) => {
      BILLBOARD_BRANDS.forEach((brand, i) => {
        const x = (i % BILLBOARD_ATLAS_COLUMNS) * cw;
        // glTF UVs start at the top of the image: cell i spans v = row / rows from the top.
        const y = Math.floor(i / BILLBOARD_ATLAS_COLUMNS) * ch;
        ctx.fillStyle = brand.bg;
        ctx.fillRect(x, y, cw, ch);
        ctx.fillStyle = brand.fg;
        ctx.fillRect(x + 14, y + ch - 22, cw - 28, 6);
        ctx.font = `bold 78px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(brand.name, x + cw / 2, y + ch * 0.42);
        ctx.font = `600 28px system-ui, sans-serif`;
        ctx.fillText(brand.tag.toUpperCase(), x + cw / 2, y + ch * 0.76);
      });
    },
    false,
    true,
  );
}

export function setAnisotropy(textures: readonly Texture[], value: number): void {
  for (const t of textures) t.anisotropy = value;
}

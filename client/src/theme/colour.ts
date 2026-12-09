/**
 * Colour maths for the theme: derived tints and shades, contrast ratios and a colour-blind
 * simulation. Pure functions on 0xRRGGBB numbers in sRGB (as in the design language doc).
 */

export type Hex = number;

function channels(c: Hex): [number, number, number] {
  return [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];
}

function pack(r: number, g: number, b: number): Hex {
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (k(r) << 16) | (k(g) << 8) | k(b);
}

/** Straight mix in sRGB: t = 0 gives a, t = 1 gives b. */
export function mix(a: Hex, b: Hex, t: number): Hex {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  return pack(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/** "#rrggbb" for CSS and canvas. */
export function css(c: Hex): string {
  return `#${c.toString(16).padStart(6, "0")}`;
}

/** "#rrggbb" with an alpha (0..1) as "rgb(r g b / a)". */
export function cssAlpha(c: Hex, alpha: number): string {
  const [r, g, b] = channels(c);
  return `rgb(${r} ${g} ${b} / ${Math.round(alpha * 100)}%)`;
}

function linear(v: number): number {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2 relative luminance. */
export function luminance(c: Hex): number {
  const [r, g, b] = channels(c).map(linear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio, 1..21. */
export function contrast(a: Hex, b: Hex): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * The colour as seen with deuteranopia (red-green colour blindness, the most common kind),
 * using the Viénot 1999 projection in linear RGB. For checking that pairs stay apart.
 */
export function deuteranopia(c: Hex): Hex {
  const [r, g, b] = channels(c).map(linear) as [number, number, number];
  const rr = 0.29275 * r + 0.70725 * g;
  const gg = 0.29275 * r + 0.70725 * g;
  const bb = -0.02234 * r + 0.02234 * g + b;
  const enc = (v: number) => {
    const x = Math.max(0, Math.min(1, v));
    return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
  };
  return pack(enc(rr), enc(gg), enc(bb));
}

/** Distance between two colours in sRGB (0..441), a rough "can you tell them apart". */
export function distance(a: Hex, b: Hex): number {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  return Math.hypot(ar - br, ag - bg, ab - bb);
}

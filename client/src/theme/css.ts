/**
 * Writes the design tokens into CSS custom properties on the document root, so style.css
 * never holds a colour or size of its own. Called once at start-up.
 */
import { css, cssAlpha } from "./colour.js";
import { FONT_FALLBACK, FONTS, MOTION, SIZE, SWATCH, TOON, UI } from "./tokens.js";

/** Space between a control and its focus ring, units. */
const FOCUS_RING_GAP = 2;
/** How far a focused button lifts (its shadow grows by as much), units. */
const FOCUS_LIFT = 2;
/** Clear space between two controls, shadows included, px (tests/e2e/layout.e2e.mjs). */
const CONTROL_CLEARANCE = 8;

/**
 * The UI unit (prompt 22): 1 px in a 1280 × 720 window, and larger or smaller with the window
 * (its height, limited by its width), times the player's UI size (Settings, 80–130%). Every
 * size of the interface is a number of units, so a page keeps its proportions on any screen.
 * Only text has a floor: the smallest type stays at 14 px in windows under 720 px tall.
 */
export const UI_UNIT = "calc(min(100vh / 720, 100vw / 1280) * var(--ui-scale))";
/** The smallest text anywhere, px (and in units: it grows with the window). */
export const SMALLEST_TEXT = 14;

const units = (n: number) => `calc(${n} * var(--u))`;
/** A type size: units, never under the smallest text. */
const type = (n: number) => `max(${SMALLEST_TEXT}px, ${units(n)})`;
const TYPE_SIZES = new Set(["textSmall", "text", "textLarge", "heading", "hudBig", "countdown"]);

/** Every custom property and its value. */
export function themeProperties(): Record<string, string> {
  const props: Record<string, string> = {};
  for (const [name, value] of Object.entries(SWATCH)) props[`--swatch-${kebab(name)}`] = css(value);
  for (const [name, value] of Object.entries(UI)) props[`--ui-${kebab(name)}`] = css(value);
  props["--ui-scrim-alpha"] = cssAlpha(UI.scrim, 0.55);
  props["--ui-panel-alpha"] = cssAlpha(UI.panel, 0.94);
  props["--ui-hud-alpha"] = cssAlpha(UI.panel, 0.86);
  const pairing = FONTS;
  props["--font-display"] = `"${pairing.display}", ${FONT_FALLBACK}`;
  props["--font-text"] = `"${pairing.text}", ${FONT_FALLBACK}`;
  props["--font-display-weight"] = String(pairing.displayWeight);
  props["--font-display-tracking"] = `${pairing.displayTracking}em`;
  props["--font-display-slant"] = `${-pairing.displaySlant}deg`;
  for (const [name, value] of Object.entries(SIZE)) {
    props[`--size-${kebab(name)}`] =
      name === "slant" ? `${-value}deg` : TYPE_SIZES.has(name) ? type(value) : units(value);
  }
  props["--ui-scale"] = "1";
  props["--u"] = UI_UNIT;
  // The UI outline is the 3D outline's width: one weight across the game.
  props["--outline"] = `max(1px, ${units(TOON.outlinePx)})`;
  // How far a control reaches past its box: the focus ring, and the hard shadow (2 px longer
  // while focused). Spacing counts them, so neighbours keep 8 px clear (prompt 22).
  props["--focus-reach"] = units(SIZE.focusRing + FOCUS_RING_GAP);
  props["--control-gap"] =
    `calc(max(${CONTROL_CLEARANCE}px, ${units(CONTROL_CLEARANCE)}) + ${units(SIZE.shadowOffset + 2 * FOCUS_LIFT)})`;
  for (const [name, value] of Object.entries(MOTION))
    props[`--motion-${kebab(name)}`] = `${value}s`;
  return props;
}

export function applyTheme(root: HTMLElement): void {
  for (const [name, value] of Object.entries(themeProperties())) {
    root.style.setProperty(name, value);
  }
}

/** The player's UI size (Settings), 0.8–1.3: every unit grows by it. */
export function setUiScale(root: HTMLElement, scale: number): void {
  root.style.setProperty("--ui-scale", String(scale));
}

/**
 * Has every size worked out again after the window changed. Chromium can keep a stale value of
 * a size made from units (`--u` holds vh and vw) on a page that nothing else redraws; a changed
 * custom property on the root reaches them all.
 */
export function refreshUnits(root: HTMLElement, width: number, height: number): void {
  root.style.setProperty("--window", `${width} ${height}`);
}

function kebab(name: string): string {
  return name.replace(/[A-Z0-9]+/g, (m) => `-${m.toLowerCase()}`);
}

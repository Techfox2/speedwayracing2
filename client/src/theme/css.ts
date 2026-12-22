/**
 * Writes the design tokens into CSS custom properties on the document root, so style.css
 * never holds a colour or size of its own. Called once at start-up.
 */
import { css, cssAlpha } from "./colour.js";
import { FONT_FALLBACK, FONTS, MOTION, SIZE, SWATCH, TOON, UI } from "./tokens.js";

/** Space between a control and its focus ring, px. */
const FOCUS_RING_GAP = 2;
/** How far a focused button lifts (its shadow grows by as much), px. */
const FOCUS_LIFT = 2;
/** Clear space between two controls, shadows included, px (tests/e2e/layout.e2e.mjs). */
const CONTROL_CLEARANCE = 8;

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
    props[`--size-${kebab(name)}`] = name === "slant" ? `${-value}deg` : `${value}px`;
  }
  // The UI outline is the 3D outline's width: one weight across the game.
  props["--outline"] = `${TOON.outlinePx}px`;
  // How far a control reaches past its box: the focus ring, and the hard shadow (2 px longer
  // while focused). Spacing counts them, so neighbours keep 8 px clear (prompt 22).
  props["--focus-reach"] = `${SIZE.focusRing + FOCUS_RING_GAP}px`;
  props["--control-gap"] = `${CONTROL_CLEARANCE + SIZE.shadowOffset + 2 * FOCUS_LIFT}px`;
  for (const [name, value] of Object.entries(MOTION))
    props[`--motion-${kebab(name)}`] = `${value}s`;
  return props;
}

export function applyTheme(root: HTMLElement): void {
  for (const [name, value] of Object.entries(themeProperties())) {
    root.style.setProperty(name, value);
  }
}

function kebab(name: string): string {
  return name.replace(/[A-Z0-9]+/g, (m) => `-${m.toLowerCase()}`);
}

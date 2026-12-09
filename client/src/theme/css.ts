/**
 * Writes the design tokens into CSS custom properties on the document root, so style.css
 * never holds a colour or size of its own. Called once at start-up.
 */
import { css, cssAlpha } from "./colour.js";
import { FONT_FALLBACK, FONTS, MOTION, SIZE, SWATCH, TOON, UI } from "./tokens.js";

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

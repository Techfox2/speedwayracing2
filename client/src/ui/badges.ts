import { cosmetic } from "@game/shared";

/**
 * Player-card badges (prompt 21 part B): flat two-tone marks drawn in code as small SVGs, ink
 * outline, colours from the theme's custom properties (style.css `.badge-icon`). Level badges
 * are yellow, the level 50 laurel teal, prestige badges a purple hexagon with one to three
 * chevrons (the rank itself is on the prestige plate beside it).
 */
const SVG = "http://www.w3.org/2000/svg";

const SHAPES: Readonly<Record<string, string>> = {
  chevron: "M3 5 L12 13 L21 5 L21 11 L12 19 L3 11 Z",
  star: "M12 2 L14.6 9 L22 9.2 L16.2 13.8 L18.3 21 L12 16.8 L5.7 21 L7.8 13.8 L2 9.2 L9.4 9 Z",
  shield: "M4 3 L20 3 L20 12 C20 17 16 20 12 22 C8 20 4 17 4 12 Z",
  bolt: "M14 1 L4 14 L11 14 L9 23 L20 9 L13 9 Z",
  wing: "M2 8 L14 8 L22 4 L18 12 L22 12 L12 20 L10 14 L2 14 Z",
  laurel:
    "M12 21 C6 19 3 14 4 7 C6 10 7 12 8 13 C7 10 7 8 8 5 C9 9 10 11 12 13 C14 11 15 9 16 5 C17 8 17 10 16 13 C17 12 18 10 20 7 C21 14 18 19 12 21 Z",
};

const HEXAGON = "M12 1.5 L21.5 7 L21.5 17 L12 22.5 L2.5 17 L2.5 7 Z";
/** Inside a prestige hexagon: a chevron per three ranks begun, at most three (no tiny text). */
const PRESTIGE_CHEVRON = (y: number) =>
  `M7 ${y} L12 ${y + 3} L17 ${y} L17 ${y + 2.5} L12 ${y + 5.5} L7 ${y + 2.5} Z`;

/** The badge's icon, or undefined for "none" and unknown ids. */
export function badgeIcon(id: string): SVGSVGElement | undefined {
  const item = cosmetic("badge", id);
  if (!item || id === "none") return undefined;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("badge-icon");
  svg.dataset.badge = id;
  const path = document.createElementNS(SVG, "path");
  path.classList.add("badge-shape");
  if (item.prestige > 0) {
    svg.classList.add("badge-prestige");
    path.setAttribute("d", HEXAGON);
    svg.append(path);
    const chevrons = Math.min(3, Math.ceil(item.prestige / 3));
    for (let k = 0; k < chevrons; k++) {
      const mark = document.createElementNS(SVG, "path");
      mark.setAttribute("d", PRESTIGE_CHEVRON(12 - chevrons * 2.5 + k * 4.5));
      mark.classList.add("badge-mark");
      svg.append(mark);
    }
    return svg;
  }
  if (item.level >= 50) svg.classList.add("badge-cap");
  path.setAttribute("d", SHAPES[id] ?? HEXAGON);
  svg.append(path);
  return svg;
}

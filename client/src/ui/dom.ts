import { GT_MAKES, type GtMakeId, isGtMake, SERIES, type SeriesId } from "@game/shared";
import { LEAGUE_ART_URLS, MAKE_MARK_URLS } from "../render/decals.js";
/** Tiny DOM helpers for the plain HTML/CSS overlays. Text is always set as text, never HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The league wordmark (our own SVG) as an image, named from the shared league constant. */
export function leagueMark(src: string, alt: string): HTMLImageElement {
  const img = el("img", "league");
  img.src = src;
  img.alt = alt;
  return img;
}

/** A small series tag: the series badge and its short name (HUD, results). */
export function seriesTag(series: SeriesId): HTMLElement {
  const tag = el("span", "series-tag");
  tag.dataset.series = series;
  const badge = el("img", "series-badge");
  badge.src = LEAGUE_ART_URLS[series];
  badge.alt = "";
  tag.append(badge, el("span", "series-short", SERIES[series].short));
  tag.setAttribute("aria-label", SERIES[series].name);
  return tag;
}

/**
 * SRL GT (prompt 17): a make's mark (our own SVG) as a small image, named for screen
 * readers; undefined for a car with no make.
 */
export function makeMark(make: string | undefined): HTMLImageElement | undefined {
  if (!isGtMake(make)) return undefined;
  const img = el("img", "make-mark");
  img.src = MAKE_MARK_URLS[make as GtMakeId];
  img.alt = GT_MAKES[make].name;
  img.title = GT_MAKES[make].name;
  img.dataset.make = make;
  return img;
}

export function setVisible(node: HTMLElement, visible: boolean): void {
  node.hidden = !visible;
}

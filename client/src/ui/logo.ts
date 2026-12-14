import { GAME_NAME, LEAGUE } from "@game/shared";
import wordmarkUrl from "../../../assets/export/ui/game-wordmark.svg?url";
import { el } from "./dom.js";

/** The game's wordmark (our own SVG, prompt 18; built by tools/logo/build-logo.mjs). */
export const WORDMARK_URL = wordmarkUrl;

/**
 * The game's wordmark as the screen's heading: an image named GAME_NAME for screen readers
 * and the e2e tests (the letters in the SVG are paths, not text).
 */
export function gameLogo(name: string = GAME_NAME): HTMLHeadingElement {
  const heading = el("h1", "title logo");
  const img = el("img", "wordmark");
  img.src = WORDMARK_URL;
  img.alt = name;
  heading.append(img);
  return heading;
}

/**
 * The game's world in one line (prompt 18): the player is a driver from the academy, racing
 * in the league's series. The names come from their constants.
 */
export function framingLine(name: string = GAME_NAME): string {
  return `You're a driver from the ${name}, racing in the ${LEAGUE.short}'s series.`;
}

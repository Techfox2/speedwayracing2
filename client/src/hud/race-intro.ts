/**
 * The way into a race (prompt 22): a short shot of the grid with the track's name, the series
 * and the distance over it, like a broadcast's title. Then the start lights. Any key skips it.
 */
import type { SeriesId } from "@game/shared";
import { el, seriesTag, setVisible } from "../ui/dom.js";

/** How long the title stays, s. */
export const INTRO_SECONDS = 3.2;

export class RaceIntro {
  private readonly root = el("div", "race-intro");
  private left = 0;

  constructor(container: HTMLElement) {
    this.root.dataset.screen = "intro";
    container.append(this.root);
    setVisible(this.root, false);
  }

  get running(): boolean {
    return this.left > 0;
  }

  /** Seconds since it began. */
  get seconds(): number {
    return INTRO_SECONDS - this.left;
  }

  /** `line`: what is driven, e.g. "3 laps" or "Round 2 of 5 · 20 laps". */
  start(track: string, series: SeriesId, line: string): void {
    this.left = INTRO_SECONDS;
    const name = el("p", "intro-track", track);
    name.dataset.field = "intro-track";
    const about = el("p", "intro-line");
    about.append(seriesTag(series), el("span", "", line));
    about.dataset.field = "intro-line";
    this.root.replaceChildren(name, about);
    setVisible(this.root, true);
  }

  /** One frame; true while the title still holds the race. */
  update(seconds: number, skip: boolean): boolean {
    if (!this.running) return false;
    this.left = skip ? 0 : Math.max(0, this.left - seconds);
    if (this.left === 0) setVisible(this.root, false);
    return this.running;
  }

  stop(): void {
    this.left = 0;
    setVisible(this.root, false);
  }
}

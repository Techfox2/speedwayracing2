/**
 * About (prompt 18 part C): the game's name and version, the credits with their licences,
 * the note that the league and everything in it is made up, and the privacy note. Opened from
 * the start screen. Enter, Esc, Ⓐ or Ⓑ close it.
 */
import { GAME_NAME, GAME_VERSION, LEAGUE } from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import { el } from "./dom.js";
import { gameLogo } from "./logo.js";
import { Page } from "./page.js";
import { watchScroll } from "./scroll-more.js";

/** Third-party work in the game, with its licence (assets/CREDITS.md). */
export const ABOUT_CREDITS: readonly { readonly what: string; readonly credit: string }[] = [
  {
    what: "Saira Condensed (display font)",
    credit: "The Saira Project Authors · SIL Open Font License 1.1",
  },
  {
    what: "Atkinson Hyperlegible (text font)",
    credit: "Braille Institute of America · SIL Open Font License 1.1",
  },
  { what: "three.js (3D rendering)", credit: "three.js authors · MIT License" },
  {
    what: "Sounds and music",
    credit: "Made by the game's own code at runtime: no recordings",
  },
];

/** The about screen's notes, as text (the e2e and unit tests read them). */
export function aboutNotes(name: string): { readonly madeUp: string; readonly privacy: string } {
  return {
    madeUp: `The ${LEAGUE.name} (${LEAGUE.short}), its series, car makes, drivers, sponsors and tracks are made up. Any likeness to real ones is unintended.`,
    privacy: `${name} keeps your settings, championships and progress (level, XP and stats) only on this computer. It sends nothing anywhere: no accounts, no ads, no analytics, no cookies.`,
  };
}

export class AboutScreen extends Page {
  constructor() {
    super("about");
    this.root.classList.add("sheet");
    const panel = el("div", "panel wide menu about");
    const version = el("p", "subtitle version", `Version ${GAME_VERSION}`);
    version.dataset.field = "version";
    const credits = el("dl", "credits");
    for (const c of ABOUT_CREDITS) credits.append(el("dt", "", c.what), el("dd", "", c.credit));
    const notes = aboutNotes(GAME_NAME);
    const madeUp = el("p", "note", notes.madeUp);
    const privacy = el("p", "note", notes.privacy);
    privacy.dataset.field = "privacy";
    const close = el("button", "primary focused", "Close");
    close.type = "button";
    close.dataset.action = "close";
    close.addEventListener("click", () => this.host?.back());
    const row = el("div", "buttons");
    row.append(close);
    panel.append(
      gameLogo(GAME_NAME),
      version,
      el("p", "label", "Credits"),
      credits,
      madeUp,
      privacy,
      row,
    );
    this.root.append(panel);
    watchScroll(panel);
  }

  override handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("confirm") || actions.has("back")) this.host?.back();
  }
}

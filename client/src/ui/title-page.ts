/**
 * The title (prompt 22): the wordmark over a race under way, and "Press any key". It opens
 * once per visit; coming back from a race lands on the main menu.
 */
import { GAME_NAME } from "@game/shared";
import { el } from "./dom.js";
import { framingLine, gameLogo } from "./logo.js";
import { type Backdrop, type KeyHint, Page } from "./page.js";

export class TitlePage extends Page {
  constructor(onEnter: () => void) {
    super("title");
    const enter = el("button", "title-enter", "Press any key");
    enter.type = "button";
    enter.dataset.action = "enter";
    this.root.append(gameLogo(GAME_NAME), el("p", "title-line", framingLine(GAME_NAME)), enter);
    // A click anywhere counts, as any key does (main.ts passes keys and gamepad buttons on).
    this.root.addEventListener("click", onEnter);
  }

  override backdrop(): Backdrop {
    return { kind: "attract" };
  }

  override backText(): undefined {
    return undefined;
  }

  override hints(): readonly KeyHint[] {
    return [];
  }

  /** The keys are main.ts's: whatever is pressed opens the main menu. */
  override handle(): void {}
}

import { LAP_COUNT_CHOICES, type LapCount } from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import { el, setVisible } from "./dom.js";

/** Title screen: pick the lap count and start. Mouse, keyboard or gamepad. */
export class StartScreen {
  private readonly root: HTMLElement;
  private readonly lapButtons: HTMLButtonElement[];
  private laps: LapCount;

  constructor(
    container: HTMLElement,
    gameName: string,
    trackName: string,
    initialLaps: LapCount,
    private readonly onStart: (laps: LapCount) => void,
  ) {
    this.laps = initialLaps;
    this.root = el("div", "screen start-screen");
    this.root.dataset.screen = "start";
    const panel = el("div", "panel");
    panel.append(el("h1", "title", gameName), el("p", "subtitle", trackName));
    const lapLabel = el("p", "label", "Laps");
    const choices = el("div", "choices");
    choices.setAttribute("role", "radiogroup");
    choices.setAttribute("aria-label", "Laps");
    this.lapButtons = LAP_COUNT_CHOICES.map((count) => {
      const b = el("button", "choice", String(count));
      b.type = "button";
      b.setAttribute("role", "radio");
      b.dataset.laps = String(count);
      b.addEventListener("click", () => this.select(count));
      choices.append(b);
      return b;
    });
    const start = el("button", "primary", "Start race");
    start.type = "button";
    start.dataset.action = "start";
    start.addEventListener("click", () => this.onStart(this.laps));
    const hint = el(
      "p",
      "hint",
      "← → choose laps · Enter / Ⓐ / Start to race · W A S D or arrows to drive",
    );
    panel.append(lapLabel, choices, start, hint);
    this.root.append(panel);
    container.append(this.root);
    this.select(initialLaps);
    setVisible(this.root, false);
  }

  private select(laps: LapCount): void {
    this.laps = laps;
    for (const b of this.lapButtons) {
      const on = b.dataset.laps === String(laps);
      b.classList.toggle("selected", on);
      b.setAttribute("aria-checked", String(on));
    }
  }

  show(): void {
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  handle(actions: ReadonlySet<InputAction>): void {
    const i = LAP_COUNT_CHOICES.indexOf(this.laps);
    if (actions.has("left")) this.select(LAP_COUNT_CHOICES[Math.max(0, i - 1)] ?? this.laps);
    if (actions.has("right")) {
      this.select(LAP_COUNT_CHOICES[Math.min(LAP_COUNT_CHOICES.length - 1, i + 1)] ?? this.laps);
    }
    if (actions.has("confirm")) this.onStart(this.laps);
  }
}

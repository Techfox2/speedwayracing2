import type { RaceResult } from "@game/shared";
import { formatLapTime } from "../hud/format.js";
import type { InputAction } from "../input/input-source.js";
import { el, setVisible } from "./dom.js";

/** After the race: total time, every lap (best highlighted), race again or back to start. */
export class ResultsScreen {
  private readonly root: HTMLElement;
  private readonly total: HTMLElement;
  private readonly best: HTMLElement;
  private readonly list: HTMLOListElement;
  private readonly buttons: HTMLButtonElement[];
  private selected = 0;

  constructor(
    container: HTMLElement,
    private readonly onRaceAgain: () => void,
    private readonly onBack: () => void,
  ) {
    this.root = el("div", "screen results-screen");
    this.root.dataset.screen = "results";
    const panel = el("div", "panel");
    panel.append(el("h2", "title", "Race complete"));
    const summary = el("div", "summary");
    this.total = el("b", "total");
    this.total.dataset.field = "total";
    this.best = el("b", "best");
    this.best.dataset.field = "best";
    summary.append(el("span", "", "Total"), this.total, el("span", "", "Best lap"), this.best);
    this.list = el("ol", "laps");
    this.list.dataset.field = "laps";
    const again = el("button", "primary", "Race again");
    again.dataset.action = "again";
    again.addEventListener("click", () => this.onRaceAgain());
    const back = el("button", "secondary", "Back to start");
    back.dataset.action = "back";
    back.addEventListener("click", () => this.onBack());
    this.buttons = [again, back];
    for (const b of this.buttons) b.type = "button";
    const row = el("div", "buttons");
    row.append(again, back);
    const hint = el("p", "hint", "Enter / Ⓐ race again · Esc / Ⓑ back to start");
    panel.append(summary, this.list, row, hint);
    this.root.append(panel);
    container.append(this.root);
    setVisible(this.root, false);
  }

  show(result: RaceResult): void {
    this.total.textContent = formatLapTime(result.totalSeconds);
    this.best.textContent = formatLapTime(result.bestLapSeconds);
    this.list.replaceChildren(
      ...result.laps.map((lap, i) => {
        const item = el("li", "lap");
        item.append(el("span", "lap-name", `Lap ${i + 1}`));
        item.append(el("span", "lap-time", formatLapTime(lap.seconds)));
        if (!lap.valid) {
          item.classList.add("invalid");
          item.append(el("span", "tag", "not counted"));
        }
        if (i === result.bestLapIndex) {
          item.classList.add("best");
          item.append(el("span", "tag", "best"));
        }
        return item;
      }),
    );
    this.focus(0);
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  private focus(index: number): void {
    this.selected = index;
    this.buttons.forEach((b, i) => {
      b.classList.toggle("focused", i === index);
    });
  }

  handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("left")) this.focus(0);
    if (actions.has("right")) this.focus(1);
    if (actions.has("back")) this.onBack();
    else if (actions.has("confirm")) (this.selected === 0 ? this.onRaceAgain : this.onBack)();
  }
}

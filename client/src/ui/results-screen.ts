import type { RaceResult, SeriesId } from "@game/shared";
import type { RaceAward } from "../game/progress.js";
import type { ClassificationRow } from "../game/standings.js";
import { formatLapTime, ordinal } from "../hud/format.js";
import type { InputAction } from "../input/input-source.js";
import { el, makeMark, seriesTag, setVisible } from "./dom.js";
import { type Backdrop, Page } from "./page.js";
import { watchScroll } from "./scroll-more.js";
import { xpBreakdown } from "./xp-panel.js";

/**
 * After the race: the full classification (the player's row highlighted, each car's pit
 * stops counted, prompt 15), the player's laps, race again (same settings, new seed) or back to start. Cars still on track when
 * the player finishes show "Running" until they take the flag.
 */
export class ResultsScreen extends Page {
  private readonly heading: HTMLElement;
  private series: HTMLElement | undefined;
  private readonly table: HTMLTableSectionElement;
  private readonly list: HTMLOListElement;
  /** The race's XP (prompt 21), beside the player's laps. */
  private readonly xpSlot: HTMLElement;
  private readonly buttons: HTMLButtonElement[];
  private selected = 0;
  private drawn = "";
  /** A time trial (prompt 21 part D): its heading, in place of the finishing place. */
  private timeTrial: { readonly best: number | undefined } | undefined;

  constructor(
    private readonly onRaceAgain: () => void,
    private readonly onLeave: () => void,
  ) {
    super("results");
    this.root.classList.add("sheet");
    const panel = el("div", "panel wide");
    this.heading = el("h2", "title", "Race complete");
    this.heading.dataset.field = "heading";
    const table = el("table", "classification");
    table.dataset.field = "classification";
    const head = el("thead");
    const headRow = el("tr");
    for (const text of ["Pos", "Car", "Time", "Best lap", "Stops"]) {
      headRow.append(el("th", "", text));
    }
    head.append(headRow);
    this.table = el("tbody");
    table.append(head, this.table);
    const lapsLabel = el("p", "label laps-label", "Your laps");
    this.list = el("ol", "laps");
    this.list.dataset.field = "laps";
    const again = el("button", "primary", "Race again");
    again.dataset.action = "again";
    again.addEventListener("click", () => this.onRaceAgain());
    const back = el("button", "secondary", "Back to start");
    back.dataset.action = "back";
    back.addEventListener("click", () => this.onLeave());
    this.buttons = [again, back];
    for (const b of this.buttons) b.type = "button";
    const row = el("div", "buttons");
    row.append(again, back);
    const lapsColumn = el("div", "results-laps");
    lapsColumn.append(lapsLabel, this.list);
    this.xpSlot = el("div", "results-xp");
    const columns = el("div", "results-columns");
    columns.append(lapsColumn, this.xpSlot);
    panel.append(this.heading, table, columns, row);
    this.root.append(panel);
    watchScroll(panel);
  }

  override backdrop(): Backdrop {
    return { kind: "race" };
  }

  override onBack(): boolean {
    this.onLeave();
    return true;
  }

  show(
    rows: readonly ClassificationRow[],
    player: RaceResult,
    series?: SeriesId,
    award?: RaceAward,
    options: { timeTrial?: { best: number | undefined } } = {},
  ): void {
    this.drawn = "";
    this.timeTrial = options.timeTrial;
    this.xpSlot.replaceChildren(
      ...(award ? [el("p", "label laps-label", "XP"), xpBreakdown(award)] : []),
    );
    setVisible(this.xpSlot, award !== undefined);
    if (series && this.series?.dataset.series !== series) {
      const tag = seriesTag(series);
      tag.dataset.field = "series";
      if (this.series) this.series.replaceWith(tag);
      else this.heading.before(tag);
      this.series = tag;
    }
    this.update(rows, player);
    this.select(0);
  }

  /** Refreshes the tables (cheap when nothing changed). */
  update(rows: readonly ClassificationRow[], player: RaceResult): void {
    const key = JSON.stringify(rows);
    if (key === this.drawn) return;
    this.drawn = key;
    this.heading.textContent = this.timeTrial
      ? `Time trial · best ${this.timeTrial.best === undefined ? "—" : formatLapTime(this.timeTrial.best)}`
      : player.dnf
        ? "Race over"
        : `You finished ${ordinal(player.position)} of ${rows.length}`;
    this.table.replaceChildren(
      ...rows.map((r) => {
        const tr = el("tr", r.isPlayer ? "player" : "");
        tr.dataset.car = String(r.carId);
        tr.dataset.finished = String(r.finished);
        const car = el("td", "car", r.label);
        const mark = makeMark(r.make);
        if (mark) car.prepend(mark);
        tr.append(
          el("td", "pos", String(r.position)),
          car,
          el("td", "time", r.time),
          el("td", "best", formatLapTime(r.bestLap)),
          el("td", "stops", String(r.stops)),
        );
        return tr;
      }),
    );
    const limits =
      player.trackLimitWarnings > 0
        ? [
            el(
              "li",
              "lap limits",
              `Track limits: ${player.trackLimitWarnings} warning${player.trackLimitWarnings === 1 ? "" : "s"}${player.penaltySeconds > 0 ? `, +${player.penaltySeconds} s penalty` : ""}`,
            ),
          ]
        : [];
    for (const item of limits) item.dataset.field = "track-limits";
    this.list.replaceChildren(
      ...limits,
      ...player.laps.map((lap, i) => {
        const item = el("li", "lap");
        item.append(el("span", "lap-name", `Lap ${i + 1}`));
        item.append(el("span", "lap-time", formatLapTime(lap.seconds)));
        if (!lap.valid) {
          item.classList.add("invalid");
          item.append(el("span", "tag", "⚠ not counted"));
        }
        if (i === player.bestLapIndex) {
          item.classList.add("best");
          item.append(el("span", "tag", "★ best"));
        }
        return item;
      }),
    );
  }

  private select(index: number): void {
    this.selected = index;
    this.buttons.forEach((b, i) => {
      b.classList.toggle("focused", i === index);
    });
  }

  override handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("left")) this.select(0);
    if (actions.has("right")) this.select(1);
    if (actions.has("back")) this.onLeave();
    else if (actions.has("confirm")) this.buttons[this.selected]?.click();
  }
}

/**
 * The way into a race (prompt 22): one decision per page, each with a big picture from the 3D
 * world. Race again or new, the series, the make (SRL GT), the track, the race's settings.
 * The time trial uses the series, make and track pages too. The pages only show and change a
 * draft of the choices; main.ts opens the next page and starts the race.
 */
import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  buildTrack,
  GT_BALANCE,
  GT_MAKE_IDS,
  GT_MAKES,
  type GtBalance,
  type GtMakeId,
  garageKey,
  lapChoices,
  OPPONENT_COUNT_CHOICES,
  SERIES,
  type SeriesId,
  TRACK_DATA,
  TYRE_WEAR_CHOICE_IDS,
  type TyreWearChoice,
  tyreWearFor,
} from "@game/shared";
import { formatLapTime } from "../hud/format.js";
import { MAKE_MARK_URLS } from "../render/decals.js";
import { el, seriesTag, setVisible } from "./dom.js";
import { type Backdrop, HINTS, type KeyHint, Page } from "./page.js";
import {
  type RaceChoices,
  SERIES_CHOICES,
  tracksFor,
  withSeries,
  withTrack,
} from "./race-choices.js";
import { trackFacts, trackMapSvg } from "./track-info.js";

export type RaceMode = "race" | "timeTrial" | "championship";

/** What the pages read and change: the choices for the race being set up. */
export interface RaceDraft {
  readonly choices: RaceChoices;
  /**
   * Which way in this is: the time trial has no opponents and no setup page; the championship
   * only picks its series here.
   */
  readonly mode: RaceMode;
  change(choices: RaceChoices): void;
}

export const DIFFICULTY_LABELS: Readonly<Record<AiDifficulty, string>> = {
  easy: "Easy",
  medium: "Medium",
};

export const TYRE_WEAR_LABELS: Readonly<Record<TyreWearChoice, string>> = {
  normal: "Normal",
  high: "High",
};

export const lapsText = (laps: number) => `${laps}\u00a0lap${laps === 1 ? "" : "s"}`;
export const trackName = (id: string) => TRACK_DATA[id]?.def.name ?? id;

/** "SRL Stock · Proving Oval · 3 laps": a race in one line. */
export function raceSummary(c: RaceChoices): string {
  const make = c.series === "gt" ? ` · ${GT_MAKES[c.make].name}` : "";
  return `${SERIES[c.series].short}${make} · ${trackName(c.trackId)} · ${lapsText(c.laps)}`;
}

/** A big slanted item: its text, and a smaller line under it. */
export function bigItem(nav: string, text: string, sub?: string): HTMLButtonElement {
  const b = el("button", "item");
  b.type = "button";
  b.dataset.nav = nav;
  b.dataset.action = nav;
  const label = el("span", "item-text", text);
  b.append(label);
  if (sub !== undefined) b.append(el("span", "item-sub", sub));
  return b;
}

/**
 * A large value between two arrows: `◀ Easy ▶`. The arrows call `step` with −1 or +1; a click
 * on the value (or Enter) asks for the next one, from the last round to the first. The page
 * registers the row with `stepper` for left and right.
 */
export function stepperRow(
  key: string,
  label: string,
  step: (by: number, round: boolean) => void,
): { readonly row: HTMLElement; readonly value: HTMLElement } {
  const row = el("div", "stepper");
  row.dataset.nav = key;
  row.dataset.option = key;
  row.dataset.sound = "none";
  row.setAttribute("role", "spinbutton");
  row.setAttribute("aria-label", label);
  const value = el("span", "stepper-value");
  const arrow = (by: number, text: string) => {
    const b = el("button", "stepper-arrow", text);
    b.type = "button";
    b.tabIndex = -1;
    b.dataset.step = String(by);
    // The step itself makes the sound.
    b.dataset.sound = "none";
    b.setAttribute("aria-label", `${label} ${by < 0 ? "down" : "up"}`);
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      step(by, false);
    });
    return b;
  };
  const text = el("span", "stepper-text");
  text.append(el("span", "stepper-label", label), value);
  row.append(arrow(-1, "◀"), text, arrow(1, "▶"));
  row.addEventListener("click", () => step(1, true));
  return { row, value };
}

/** Shows the value `index` of a stepper with `count` of them. */
export function showStep(row: HTMLElement, value: string, index: number, count: number): void {
  const text = row.querySelector(".stepper-value");
  if (text) text.textContent = value;
  row.setAttribute("aria-valuetext", value);
  row.classList.toggle("at-first", index <= 0);
  row.classList.toggle("at-last", index >= count - 1);
}

/** Race again as last time, or a new race. Only a player who has raced sees this page. */
export class RaceEntryPage extends Page {
  private readonly sub: HTMLElement;

  constructor(options: { onAgain: () => void; onNew: () => void }) {
    super("race-entry");
    const again = bigItem("again", "Race again", "");
    this.sub = again.querySelector<HTMLElement>(".item-sub") ?? again;
    this.sub.dataset.field = "last-race";
    again.addEventListener("click", options.onAgain);
    const fresh = bigItem("new-race", "New race", "Pick the series, the track and the rules");
    fresh.addEventListener("click", options.onNew);
    const column = el("nav", "menu-column entry-column");
    [again, fresh].forEach((b, i) => {
      b.style.setProperty("--i", String(i + 1));
      column.append(b);
    });
    this.root.append(column);
  }

  /** The race on offer. */
  prepare(last: RaceChoices): void {
    this.sub.textContent = raceSummary(last);
    this.focus("again");
  }

  override backdrop(): Backdrop {
    return { kind: "grid" };
  }
}

/** One line for each series' card. */
const SERIES_LINES: Readonly<Record<SeriesId, string>> = {
  stock: "Heavy stock cars, nose to tail in the draft",
  open: "Light open-wheelers with wings and huge grip",
  gt: "Four makes, each quick in its own way",
};

/** Cars side by side, one per column; the page's columns match the stage's line-up. */
abstract class ColumnsPage extends Page {
  protected readonly columns: HTMLElement;

  constructor(name: string, title: string) {
    super(name);
    this.columns = el("div", "car-columns");
    this.root.append(el("h2", "page-heading", title), this.columns);
  }

  /** A car's column: its plate is the control, and the car above it answers the mouse too. */
  protected column(nav: string, parts: readonly HTMLElement[], choose: () => void): void {
    const column = el("div", "car-column");
    const plate = el("button", "car-plate");
    plate.type = "button";
    plate.dataset.nav = nav;
    plate.dataset.value = nav;
    plate.append(...parts);
    plate.addEventListener("click", choose);
    column.append(plate);
    column.addEventListener("pointermove", () => {
      if (this.focusedKey !== nav) this.focus(nav, false);
    });
    column.addEventListener("click", (event) => {
      if (event.target === column) plate.click();
    });
    this.columns.append(column);
  }

  override hints(): readonly KeyHint[] {
    return [{ ...HINTS.change, text: "Look at another" }, HINTS.choose];
  }

  protected index(): number {
    return Math.max(
      0,
      this.controls().findIndex((c) => c.dataset.nav === this.focusedKey),
    );
  }
}

export class SeriesPage extends ColumnsPage {
  constructor(
    private readonly draft: RaceDraft,
    onChoose: () => void,
    /** Where a series' championship stands, for the way into the championship. */
    private readonly seasonLine: (series: SeriesId) => string,
  ) {
    super("series", "Choose your series");
    this.columns.dataset.option = "series";
    for (const id of SERIES_CHOICES) {
      this.column(
        id,
        [el("span", "car-name", SERIES[id].short), el("span", "car-line", SERIES_LINES[id])],
        () => {
          this.draft.change(withSeries(this.draft.choices, id));
          onChoose();
        },
      );
    }
  }

  override shown(): void {
    const { choices, mode } = this.draft;
    for (const plate of this.columns.querySelectorAll<HTMLElement>(".car-plate")) {
      const id = plate.dataset.nav as SeriesId;
      const line = plate.querySelector(".car-line");
      if (line) line.textContent = mode === "championship" ? this.seasonLine(id) : SERIES_LINES[id];
    }
    this.focus(choices.series);
  }

  override backdrop(): Backdrop {
    const { make } = this.draft.choices;
    return {
      kind: "lineUp",
      cars: SERIES_CHOICES.map((id) => garageKey(id, make)),
      focused: this.index(),
    };
  }
}

/** The four numbers a make's bars show, straight from its physics (shared/src/car/gt.ts). */
export const MAKE_STATS: readonly {
  readonly label: string;
  readonly of: (b: GtBalance) => number;
  readonly text: (value: number) => string;
}[] = [
  { label: "Top speed", of: (b) => b.topSpeed, text: (v) => `${Math.round(v * 3.6)}\u00a0km/h` },
  { label: "Acceleration", of: (b) => b.acceleration, text: (v) => `${v.toFixed(1)}\u00a0m/s²` },
  { label: "Braking", of: (b) => b.braking, text: (v) => `${v.toFixed(1)}\u00a0m/s²` },
  { label: "Cornering", of: (b) => b.lateralGrip, text: (v) => `${v.toFixed(1)}\u00a0m/s²` },
];

/**
 * A stat's bar length, 0..1: the four makes are close (a balanced class), so the bars run
 * from the weakest make (0.35) to the strongest (1), and the numbers beside them are exact.
 */
export function statShare(stat: (b: GtBalance) => number, make: GtMakeId): number {
  const all = GT_MAKE_IDS.map((id) => stat(GT_BALANCE[id]));
  const low = Math.min(...all);
  const high = Math.max(...all);
  return high === low ? 1 : 0.35 + (0.65 * (stat(GT_BALANCE[make]) - low)) / (high - low);
}

/** SRL GT: the four makes side by side, the focused one with its four bars. */
export class CarPage extends ColumnsPage {
  constructor(
    private readonly draft: RaceDraft,
    onChoose: () => void,
  ) {
    super("car", "Choose your car");
    this.columns.dataset.option = "make";
    for (const id of GT_MAKE_IDS) {
      const make = GT_MAKES[id];
      const mark = el("img", "car-mark");
      mark.src = MAKE_MARK_URLS[id];
      mark.alt = "";
      const name = el("span", "car-name");
      name.append(mark, make.name);
      const bars = el("span", "car-stats");
      for (const stat of MAKE_STATS) {
        const row = el("span", "car-stat");
        row.dataset.stat = stat.label;
        const bar = el("span", "stat-bar");
        const fill = el("span", "stat-fill");
        fill.style.width = `${Math.round(statShare(stat.of, id) * 100)}%`;
        bar.append(fill);
        row.append(
          el("span", "stat-label", stat.label),
          el("span", "stat-value", stat.text(stat.of(GT_BALANCE[id]))),
          bar,
        );
        bars.append(row);
      }
      this.column(id, [name, el("span", "car-line", make.strengths), bars], () => {
        this.draft.change({ ...this.draft.choices, make: id });
        onChoose();
      });
    }
  }

  override shown(): void {
    this.focus(this.draft.choices.make);
  }

  override backdrop(): Backdrop {
    return {
      kind: "lineUp",
      cars: GT_MAKE_IDS.map((id) => garageKey("gt", id)),
      focused: this.index(),
    };
  }
}

/** The track: the real venue full screen, its name very large, its map and three facts. */
export class TrackPage extends Page {
  private readonly heading: HTMLElement;
  private readonly bigName: HTMLElement;
  private readonly facts: HTMLElement;
  private readonly best: HTMLElement;
  private readonly map: HTMLElement;
  private readonly dots: HTMLElement;
  private readonly choose: HTMLButtonElement;

  constructor(
    private readonly draft: RaceDraft,
    onChoose: () => void,
    /** The personal best of a track for these choices, s (time trial). */
    private readonly bestOf: (choices: RaceChoices) => number | undefined,
  ) {
    super("track");
    this.heading = el("h2", "page-heading");
    this.choose = el("button", "track-choice");
    this.choose.type = "button";
    this.choose.dataset.nav = "track";
    this.choose.dataset.option = "track";
    this.bigName = el("span", "track-big-name");
    this.bigName.dataset.field = "track-name";
    this.choose.append(this.bigName);
    this.choose.addEventListener("click", onChoose);
    this.stepper(this.choose, (by) => this.step(by));
    this.facts = el("p", "track-facts");
    this.best = el("p", "track-best");
    this.best.dataset.field = "track-pb";
    this.map = el("div", "track-big-map");
    this.dots = el("p", "track-dots");
    const arrow = (by: number, text: string, label: string) => {
      const b = el("button", `track-arrow ${by < 0 ? "previous" : "next"}`, text);
      b.type = "button";
      b.dataset.sound = "move";
      b.dataset.action = by < 0 ? "previous" : "next";
      b.setAttribute("aria-label", label);
      b.addEventListener("click", () => this.step(by));
      return b;
    };
    const foot = el("div", "track-foot");
    foot.append(this.best, this.choose, this.facts, this.dots);
    this.root.append(
      this.heading,
      this.map,
      foot,
      arrow(-1, "◀", "Previous track"),
      arrow(1, "▶", "Next track"),
    );
  }

  override shown(): void {
    this.render();
  }

  override backdrop(): Backdrop {
    return { kind: "venue" };
  }

  override hints(): readonly KeyHint[] {
    return [{ ...HINTS.change, text: "Another track" }, HINTS.choose];
  }

  private step(by: number): boolean {
    const { choices } = this.draft;
    const tracks = tracksFor(choices.series);
    const next = tracks[(tracks.indexOf(choices.trackId) + by + tracks.length) % tracks.length];
    if (next === undefined) return false;
    this.draft.change(withTrack(choices, next));
    this.render();
    return true;
  }

  private render(): void {
    const { choices, mode } = this.draft;
    const data = TRACK_DATA[choices.trackId];
    if (!data) return;
    const track = buildTrack(data.def);
    const { type, length, banking } = trackFacts(data, track);
    const tracks = tracksFor(choices.series);
    this.heading.replaceChildren(
      seriesTag(choices.series),
      el("span", "", mode === "timeTrial" ? "Time trial" : "Choose the track"),
    );
    this.choose.dataset.value = choices.trackId;
    this.bigName.textContent = data.def.name;
    this.facts.replaceChildren(...[type, length, banking].map((f) => el("span", "fact", f)));
    this.map.replaceChildren(trackMapSvg(track, 360, 230));
    this.dots.textContent = `${tracks.indexOf(choices.trackId) + 1} / ${tracks.length}`;
    const best = mode === "timeTrial" ? this.bestOf(choices) : undefined;
    this.best.textContent = best === undefined ? "" : `Your best ${formatLapTime(best)}`;
    setVisible(this.best, best !== undefined);
  }
}

interface Stepper {
  readonly key: "laps" | "opponents" | "difficulty" | "tyreWear";
  readonly label: string;
  readonly values: (c: RaceChoices) => readonly (string | number)[];
  readonly text: (value: string | number, c: RaceChoices) => string;
}

const STEPPERS: readonly Stepper[] = [
  { key: "laps", label: "Laps", values: (c) => lapChoices(c.trackId, c.series), text: String },
  { key: "opponents", label: "Opponents", values: () => OPPONENT_COUNT_CHOICES, text: String },
  {
    key: "difficulty",
    label: "Difficulty",
    values: () => AI_DIFFICULTIES,
    text: (v) => DIFFICULTY_LABELS[v as AiDifficulty],
  },
  {
    key: "tyreWear",
    label: "Tyre wear",
    values: () => TYRE_WEAR_CHOICE_IDS,
    text: (v, c) =>
      `${TYRE_WEAR_LABELS[v as TyreWearChoice]}\u00a0${tyreWearFor(v as TyreWearChoice, c.trackId)}×`,
  },
];

/** The race's settings: four large steppers beside the grid, and Start race. */
export class SetupPage extends Page {
  private readonly heading = el("h2", "page-heading");
  private readonly values = new Map<Stepper["key"], HTMLElement>();

  constructor(
    private readonly draft: RaceDraft,
    onStart: () => void,
  ) {
    super("setup");
    const column = el("div", "setup-column");
    STEPPERS.forEach((s, i) => {
      const { row, value } = stepperRow(s.key, s.label, (by, round) => {
        const changed = this.step(s, by, round);
        if (changed) this.host?.sound("move");
      });
      row.style.setProperty("--i", String(i));
      this.values.set(s.key, value);
      this.stepper(row, (by) => this.step(s, by));
      column.append(row);
    });
    const start = bigItem("start", "Start race");
    start.classList.add("start-item");
    start.style.setProperty("--i", String(STEPPERS.length));
    start.addEventListener("click", onStart);
    column.append(start);
    this.root.append(this.heading, column);
  }

  override shown(): void {
    this.focus("start");
    this.render();
  }

  override backdrop(): Backdrop {
    return { kind: "grid" };
  }

  override hints(): readonly KeyHint[] {
    return this.focusedKey === "start"
      ? [HINTS.move, { ...HINTS.choose, text: "Start" }]
      : [HINTS.move, HINTS.change];
  }

  private step(s: Stepper, by: number, round = false): boolean {
    const { choices } = this.draft;
    const values = s.values(choices);
    const i = values.indexOf(choices[s.key]) + by;
    const next = round ? values[i % values.length] : values[i];
    if (next === undefined || next === choices[s.key]) return false;
    this.draft.change({ ...choices, [s.key]: next });
    this.render();
    return true;
  }

  private render(): void {
    const { choices } = this.draft;
    this.heading.replaceChildren(
      seriesTag(choices.series),
      el("span", "", trackName(choices.trackId)),
    );
    for (const s of STEPPERS) {
      const value = this.values.get(s.key);
      if (!value) continue;
      const now = choices[s.key];
      const values = s.values(choices);
      const row = value.closest<HTMLElement>(".stepper");
      if (!row) continue;
      row.dataset.value = String(now);
      showStep(row, s.text(now, choices), values.indexOf(now), values.length);
    }
  }
}

import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  buildTrack,
  LEAGUE,
  lapChoices,
  OPPONENT_COUNT_CHOICES,
  SERIES,
  TRACK_DATA,
  TRACK_LIST,
  type TrackData,
} from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import { LEAGUE_ART_URLS } from "../render/decals.js";
import { QUALITY_CHOICES, QUALITY_LABELS, type Quality } from "../render/quality.js";
import { el, leagueMark, setVisible } from "./dom.js";
import { type RaceChoices, withTrack } from "./race-choices.js";
import { trackFacts, trackMap } from "./track-info.js";

export type { RaceChoices } from "./race-choices.js";

const DIFFICULTY_LABELS: Readonly<Record<AiDifficulty, string>> = {
  easy: "Easy",
  medium: "Medium",
};

type Value = RaceChoices[keyof RaceChoices];

interface OptionRow {
  readonly key: keyof RaceChoices;
  readonly label: string;
  /** The values on offer, which may depend on the other choices (laps follow the track). */
  readonly values: (choices: RaceChoices) => readonly Value[];
  /** Fills a choice button for one value. */
  readonly fill: (button: HTMLButtonElement, value: Value) => void;
  readonly wide?: boolean;
}

const text = (format: (value: Value) => string) => (button: HTMLButtonElement, value: Value) => {
  button.textContent = format(value);
};

/** SRL Stock tracks first, then the practice track. */
const TRACK_ORDER: readonly TrackData[] = [
  ...TRACK_LIST.filter((d) => d.series === "stock"),
  ...TRACK_LIST.filter((d) => d.series !== "stock"),
];

const MAP_WIDTH = 120;
const MAP_HEIGHT = 64;
const SVG_NS = "http://www.w3.org/2000/svg";

/** A track card: small map drawn from the track data, name, type, length and banking. */
function fillTrackCard(button: HTMLButtonElement, value: Value): void {
  const data = TRACK_DATA[String(value)];
  if (!data) return;
  const track = buildTrack(data.def);
  const facts = trackFacts(data, track);
  const map = trackMap(track, MAP_WIDTH, MAP_HEIGHT);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "track-map");
  svg.setAttribute("viewBox", `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", map.d);
  const line = document.createElementNS(SVG_NS, "line");
  line.setAttribute("x1", map.start.x1.toFixed(1));
  line.setAttribute("y1", map.start.y1.toFixed(1));
  line.setAttribute("x2", map.start.x2.toFixed(1));
  line.setAttribute("y2", map.start.y2.toFixed(1));
  svg.append(path, line);
  button.replaceChildren(
    svg,
    el("span", "track-name", data.def.name),
    el("span", "track-fact", data.series === "stock" ? facts.type : `${facts.type} · practice`),
    el("span", "track-fact", facts.length),
    el("span", "track-fact", facts.banking),
  );
  button.setAttribute(
    "aria-label",
    `${data.def.name}: ${facts.type}, ${facts.length}, ${facts.banking}`,
  );
}

const ROWS: readonly OptionRow[] = [
  {
    key: "trackId",
    label: `${SERIES.stock.name} · track`,
    values: () => TRACK_ORDER.map((d) => d.def.id),
    fill: fillTrackCard,
    wide: true,
  },
  { key: "laps", label: "Laps", values: (c) => lapChoices(c.trackId), fill: text(String) },
  {
    key: "opponents",
    label: "Opponents",
    values: () => OPPONENT_COUNT_CHOICES,
    fill: text(String),
  },
  {
    key: "difficulty",
    label: "Difficulty",
    values: () => AI_DIFFICULTIES,
    fill: text((v) => DIFFICULTY_LABELS[v as AiDifficulty]),
  },
  {
    key: "quality",
    label: "Graphics",
    values: () => QUALITY_CHOICES,
    fill: text((v) => QUALITY_LABELS[v as Quality]),
  },
];

interface RowView {
  readonly row: HTMLElement;
  readonly group: HTMLElement;
  buttons: HTMLButtonElement[];
  /** The values the buttons were built for (rebuilt when they change). */
  built: string;
}

/**
 * Title screen: the track (SRL Stock first), laps (the selected track's choices), number of
 * AI opponents, their difficulty and the graphics preset, then start. Mouse, keyboard
 * (↑/↓ row, ←/→ value) or gamepad (D-pad).
 */
export class StartScreen {
  private readonly root: HTMLElement;
  private readonly rows: RowView[];
  private choices: RaceChoices;
  private focusedRow = 0;

  constructor(
    container: HTMLElement,
    gameName: string,
    initial: RaceChoices,
    private readonly onStart: (choices: RaceChoices) => void,
    /** Called whenever a choice changes (track and graphics preset apply at once). */
    private readonly onChange: (choices: RaceChoices) => void = () => {},
  ) {
    this.choices = initial;
    this.root = el("div", "screen start-screen");
    this.root.dataset.screen = "start";
    const panel = el("div", "panel start");
    panel.append(leagueMark(LEAGUE_ART_URLS.wordmark, LEAGUE.name), el("h1", "title", gameName));
    this.rows = ROWS.map((option, rowIndex) => {
      const row = el("div", "option-row");
      row.dataset.option = option.key === "trackId" ? "track" : option.key;
      const group = el("div", option.wide ? "choices tracks" : "choices");
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-label", option.label);
      row.addEventListener("pointerdown", () => this.focus(rowIndex));
      row.append(el("p", "label", option.label), group);
      panel.append(row);
      return { row, group, buttons: [], built: "" };
    });
    const start = el("button", "primary", "Start race");
    start.type = "button";
    start.dataset.action = "start";
    start.addEventListener("click", () => this.onStart(this.choices));
    const hint = el(
      "p",
      "hint",
      "↑ ↓ ← → choose · Enter / Ⓐ / Start to race · W A S D or arrows to drive",
    );
    panel.append(start, hint);
    this.root.append(panel);
    container.append(this.root);
    this.render();
    setVisible(this.root, false);
  }

  /** The current choices (they may have been changed on this screen). */
  get current(): RaceChoices {
    return this.choices;
  }

  private select(key: keyof RaceChoices, value: Value): void {
    this.choices =
      key === "trackId"
        ? withTrack(this.choices, String(value))
        : { ...this.choices, [key]: value };
    this.render();
    this.onChange(this.choices);
  }

  private focus(row: number): void {
    this.focusedRow = Math.max(0, Math.min(ROWS.length - 1, row));
    this.render();
  }

  private build(option: OptionRow, view: RowView, values: readonly Value[]): void {
    view.buttons = values.map((value) => {
      const b = el("button", option.wide ? "choice track-card" : "choice");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.dataset.value = String(value);
      option.fill(b, value);
      b.addEventListener("click", () => this.select(option.key, value));
      return b;
    });
    view.group.replaceChildren(...view.buttons);
    view.built = values.join("|");
  }

  private render(): void {
    ROWS.forEach((option, i) => {
      const view = this.rows[i];
      if (!view) return;
      const values = option.values(this.choices);
      if (values.join("|") !== view.built) this.build(option, view, values);
      view.row.classList.toggle("focused", i === this.focusedRow);
      for (const b of view.buttons) {
        const on = b.dataset.value === String(this.choices[option.key]);
        b.classList.toggle("selected", on);
        b.setAttribute("aria-checked", String(on));
      }
    });
  }

  show(): void {
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("up")) this.focus(this.focusedRow - 1);
    if (actions.has("down")) this.focus(this.focusedRow + 1);
    const option = ROWS[this.focusedRow];
    if (option) {
      const values = option.values(this.choices);
      const i = values.indexOf(this.choices[option.key]);
      const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
      const next = values[Math.max(0, Math.min(values.length - 1, i + step))];
      if (step !== 0 && next !== undefined && next !== this.choices[option.key]) {
        this.select(option.key, next);
      }
    }
    if (actions.has("confirm")) this.onStart(this.choices);
  }
}

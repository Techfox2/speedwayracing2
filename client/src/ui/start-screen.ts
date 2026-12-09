import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  LAP_COUNT_CHOICES,
  type LapCount,
  LEAGUE,
  OPPONENT_COUNT_CHOICES,
  type OpponentCount,
  SERIES,
} from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import { LEAGUE_ART_URLS } from "../render/decals.js";
import { QUALITY_CHOICES, QUALITY_LABELS, type Quality } from "../render/quality.js";
import { el, leagueMark, setVisible } from "./dom.js";

/** What the player picks on the start screen. */
export interface RaceChoices {
  readonly laps: LapCount;
  readonly opponents: OpponentCount;
  readonly difficulty: AiDifficulty;
  /** Graphics preset (visual only). */
  readonly quality: Quality;
}

const DIFFICULTY_LABELS: Readonly<Record<AiDifficulty, string>> = {
  easy: "Easy",
  medium: "Medium",
};

interface OptionRow<T> {
  readonly key: keyof RaceChoices;
  readonly label: string;
  readonly values: readonly T[];
  readonly text: (value: T) => string;
}

const ROWS: readonly OptionRow<RaceChoices[keyof RaceChoices]>[] = [
  { key: "laps", label: "Laps", values: LAP_COUNT_CHOICES, text: String },
  { key: "opponents", label: "Opponents", values: OPPONENT_COUNT_CHOICES, text: String },
  {
    key: "difficulty",
    label: "Difficulty",
    values: AI_DIFFICULTIES,
    text: (v) => DIFFICULTY_LABELS[v as AiDifficulty],
  },
  {
    key: "quality",
    label: "Graphics",
    values: QUALITY_CHOICES,
    text: (v) => QUALITY_LABELS[v as Quality],
  },
];

/**
 * Title screen: laps, number of AI opponents, their difficulty and the graphics preset,
 * then start. Mouse, keyboard (↑/↓ row, ←/→ value) or gamepad (D-pad).
 */
export class StartScreen {
  private readonly root: HTMLElement;
  private readonly rows: { readonly row: HTMLElement; readonly buttons: HTMLButtonElement[] }[];
  private choices: RaceChoices;
  private focusedRow = 0;

  constructor(
    container: HTMLElement,
    gameName: string,
    trackName: string,
    initial: RaceChoices,
    private readonly onStart: (choices: RaceChoices) => void,
    /** Called whenever a choice changes (the graphics preset applies at once). */
    private readonly onChange: (choices: RaceChoices) => void = () => {},
  ) {
    this.choices = initial;
    this.root = el("div", "screen start-screen");
    this.root.dataset.screen = "start";
    const panel = el("div", "panel");
    panel.append(
      leagueMark(LEAGUE_ART_URLS.wordmark, LEAGUE.name),
      el("h1", "title", gameName),
      el("p", "subtitle", `${SERIES.stock.name} · ${trackName}`),
    );
    this.rows = ROWS.map((option, rowIndex) => {
      const row = el("div", "option-row");
      row.dataset.option = option.key;
      const choices = el("div", "choices");
      choices.setAttribute("role", "radiogroup");
      choices.setAttribute("aria-label", option.label);
      const buttons = option.values.map((value) => {
        const b = el("button", "choice", option.text(value));
        b.type = "button";
        b.setAttribute("role", "radio");
        b.dataset.value = String(value);
        b.addEventListener("click", () => {
          this.focus(rowIndex);
          this.select(option.key, value);
        });
        choices.append(b);
        return b;
      });
      row.append(el("p", "label", option.label), choices);
      panel.append(row);
      return { row, buttons };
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

  private select(key: keyof RaceChoices, value: RaceChoices[keyof RaceChoices]): void {
    this.choices = { ...this.choices, [key]: value };
    this.render();
    this.onChange(this.choices);
  }

  private focus(row: number): void {
    this.focusedRow = Math.max(0, Math.min(ROWS.length - 1, row));
    this.render();
  }

  private render(): void {
    ROWS.forEach((option, i) => {
      const entry = this.rows[i];
      if (!entry) return;
      entry.row.classList.toggle("focused", i === this.focusedRow);
      for (const b of entry.buttons) {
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
      const i = option.values.indexOf(this.choices[option.key]);
      const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
      const next = option.values[Math.max(0, Math.min(option.values.length - 1, i + step))];
      if (step !== 0 && next !== undefined) this.select(option.key, next);
    }
    if (actions.has("confirm")) this.onStart(this.choices);
  }
}

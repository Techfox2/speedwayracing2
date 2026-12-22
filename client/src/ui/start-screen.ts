import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  buildTrack,
  GT_MAKE_IDS,
  GT_MAKES,
  type GtMakeId,
  hostsCarClass,
  LEAGUE,
  lapChoices,
  OPPONENT_COUNT_CHOICES,
  SERIES,
  type SeriesId,
  TRACK_DATA,
  TRACK_LIST,
  type TrackData,
  TYRE_WEAR_CHOICE_IDS,
  type TyreWearChoice,
  tyreWearFor,
} from "@game/shared";
import { formatLapTime } from "../hud/format.js";
import type { InputAction } from "../input/input-source.js";
import { LEAGUE_ART_URLS, MAKE_MARK_URLS } from "../render/decals.js";
import { el, leagueMark, setVisible } from "./dom.js";
import { framingLine, gameLogo } from "./logo.js";
import { type RaceChoices, SERIES_CHOICES, withSeries, withTrack } from "./race-choices.js";
import { watchScroll } from "./scroll-more.js";
import { trackFacts, trackMap } from "./track-info.js";

export type { RaceChoices } from "./race-choices.js";

const DIFFICULTY_LABELS: Readonly<Record<AiDifficulty, string>> = {
  easy: "Easy",
  medium: "Medium",
};

/** The tyre-wear settings' names; the multiplier comes from the shared table. */
const TYRE_WEAR_NAMES: Readonly<Record<TyreWearChoice, string>> = {
  normal: "Normal",
  high: "High",
};

/**
 * A tyre-wear button: the setting's name and its wear multiplier on the chosen track in small
 * type, one line (High differs per track since prompt 16).
 */
function fillTyreWear(button: HTMLButtonElement, value: Value, choices: RaceChoices): void {
  const choice = value as TyreWearChoice;
  const factor = document.createElement("small");
  factor.className = "wear-factor";
  factor.textContent = `${tyreWearFor(choice, choices.trackId)}×`;
  button.replaceChildren(`${TYRE_WEAR_NAMES[choice]} `, factor);
}

type Value = RaceChoices[keyof RaceChoices];

/** What a row's buttons were built from: its values, and the track for a per-track row. */
function builtKey(option: OptionRow, values: readonly Value[], choices: RaceChoices): string {
  return values.join("|") + (option.perTrack ? `@${choices.trackId}` : "");
}

interface OptionRow {
  readonly key: keyof RaceChoices;
  /** Row label, which may depend on the choices (the track row names the series). */
  readonly label: (choices: RaceChoices) => string;
  /** The values on offer, which may depend on the other choices (laps follow the track). */
  readonly values: (choices: RaceChoices) => readonly Value[];
  /** Fills a choice button for one value. */
  readonly fill: (button: HTMLButtonElement, value: Value, choices: RaceChoices) => void;
  /** Rebuild the buttons when the track changes (their text depends on it). */
  readonly perTrack?: boolean;
  /** Card style: "tracks" (map cards) or "series" (badge cards). */
  readonly wide?: "tracks" | "series";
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
const MAP_HEIGHT = 48;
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
  // The time trial's personal best (prompt 21 part D), filled in by `render`.
  const best = el("span", "track-pb");
  best.dataset.field = "track-pb";
  setVisible(best, false);
  button.replaceChildren(
    best,
    svg,
    el("span", "track-name", data.def.name),
    el("span", "track-fact", facts.type),
    el("span", "track-fact", facts.length),
    el("span", "track-fact", facts.banking),
  );
  button.setAttribute(
    "aria-label",
    `${data.def.name}: ${facts.type}, ${facts.length}, ${facts.banking}`,
  );
}

/** A series card: the series badge and its short name (the full name is the label). */
function fillSeriesCard(button: HTMLButtonElement, value: Value): void {
  const series = SERIES[value as SeriesId];
  const badge = el("img", "series-badge");
  badge.src = LEAGUE_ART_URLS[value as SeriesId];
  badge.alt = "";
  button.replaceChildren(badge, el("span", "series-name", series.short));
  button.setAttribute("aria-label", series.name);
}

/**
 * A make card (SRL GT, prompt 17): the make's mark, its name and model, and one short line
 * on its strengths.
 */
function fillMakeCard(button: HTMLButtonElement, value: Value): void {
  const make = GT_MAKES[value as GtMakeId];
  const mark = el("img", "series-badge make-badge");
  mark.src = MAKE_MARK_URLS[make.id];
  mark.alt = "";
  const text = el("span", "make-text");
  text.append(el("span", "series-name", make.name), el("span", "make-strengths", make.strengths));
  button.replaceChildren(mark, text);
  button.setAttribute("aria-label", `${make.name} ${make.model}: ${make.strengths}`);
}

const label = (name: string) => () => name;

const ROWS: readonly OptionRow[] = [
  {
    key: "series",
    label: label("Series"),
    values: () => SERIES_CHOICES,
    fill: fillSeriesCard,
    wide: "series",
  },
  {
    // SRL GT only (prompt 17): the player's make; the row is hidden for the other series.
    key: "make",
    label: label("Make"),
    values: (c) => (c.series === "gt" ? GT_MAKE_IDS : []),
    fill: fillMakeCard,
    wide: "series",
  },
  {
    key: "trackId",
    label: (c) => `${SERIES[c.series].name} · track`,
    values: (c) =>
      TRACK_ORDER.filter((d) => hostsCarClass(d.def.id, c.series)).map((d) => d.def.id),
    fill: fillTrackCard,
    wide: "tracks",
  },
  {
    key: "laps",
    label: label("Laps"),
    values: (c) => lapChoices(c.trackId, c.series),
    fill: text(String),
  },
  {
    key: "opponents",
    label: label("Opponents"),
    values: () => OPPONENT_COUNT_CHOICES,
    fill: text(String),
  },
  {
    key: "difficulty",
    label: label("Difficulty"),
    values: () => AI_DIFFICULTIES,
    fill: text((v) => DIFFICULTY_LABELS[v as AiDifficulty]),
  },
  {
    key: "tyreWear",
    label: label("Tyre wear"),
    values: () => TYRE_WEAR_CHOICE_IDS,
    fill: fillTyreWear,
    perTrack: true,
  },
  // The graphics preset moved to the settings screen in prompt 18 part C.
];

interface RowView {
  readonly row: HTMLElement;
  readonly group: HTMLElement;
  readonly label: HTMLElement;
  buttons: HTMLButtonElement[];
  /** The values the buttons were built for (rebuilt when they change). */
  built: string;
}

/** The small buttons under the modes (prompt 18 part C). */
export type StartLink = "garage" | "challenges" | "howToPlay" | "settings" | "about";

const LINKS: readonly (readonly [StartLink, string])[] = [
  ["garage", "Garage"],
  ["challenges", "Challenges"],
  ["howToPlay", "How to play"],
  ["settings", "Settings"],
  ["about", "About"],
];

/**
 * Title screen: the series (SRL Stock, SRL Open or SRL GT; it picks the car), the make (SRL
 * GT only, prompt 17), the track (only that series' tracks, SRL Stock tracks first), laps
 * (the selected track's choices), number of AI opponents, their difficulty and tyre wear
 * (prompt 15), then a quick race or the championship; under them how to play, settings (the
 * graphics preset lives there since prompt 18), about and, in the PC app only, Quit. Mouse,
 * keyboard (↑/↓ row, ←/→ value) or gamepad (D-pad).
 */
export class StartScreen {
  private readonly root: HTMLElement;
  private readonly rows: RowView[];
  private choices: RaceChoices;
  private focusedRow = 0;
  private modeButtons: HTMLButtonElement[] = [];
  private modeRow: HTMLElement | undefined;
  /** The focused button of the mode row (0 = quick race, 1 = championship). */
  private focusedMode = 0;
  private linkButtons: HTMLButtonElement[] = [];
  private linkRow: HTMLElement | undefined;
  private readonly hint: HTMLElement;
  private focusedLink = 0;
  /** The head line (wordmark, framing line, league mark, and the player card since prompt 21). */
  private readonly head: HTMLElement;

  constructor(
    container: HTMLElement,
    gameName: string,
    initial: RaceChoices,
    private readonly onStart: (choices: RaceChoices) => void,
    /** Called whenever a choice changes (track and graphics preset apply at once). */
    private readonly onChange: (choices: RaceChoices) => void = () => {},
    /** Opens the championship of the chosen series (prompt 16 part C). */
    private readonly onChampionship?: (choices: RaceChoices) => void,
    /** Opens how to play, settings or about (prompt 18 part C). */
    private readonly onLink?: (link: StartLink) => void,
    /** Quits the game: the PC app only (prompt 20), so a browser shows no Quit button. */
    private readonly onQuit?: () => void,
    /** Starts a time trial with the chosen track, series and make (prompt 21 part D). */
    private readonly onTimeTrial?: (choices: RaceChoices) => void,
  ) {
    this.choices = initial;
    this.root = el("div", "screen start-screen");
    this.root.dataset.screen = "start";
    const panel = el("div", "panel start");
    // The game's wordmark, the one-line framing and the league mark share one line, so the
    // whole screen fits a 720 px (and a 600 px) tall window (prompts 12 and 18).
    const head = el("div", "start-head");
    this.head = head;
    head.append(
      gameLogo(gameName),
      el("p", "intro", framingLine(gameName)),
      leagueMark(LEAGUE_ART_URLS.wordmark, LEAGUE.name),
    );
    panel.append(head);
    this.rows = ROWS.map((option, rowIndex) => {
      const row = el("div", "option-row");
      row.dataset.option = option.key === "trackId" ? "track" : option.key;
      const group = el("div", option.wide ? `choices ${option.wide}` : "choices");
      group.setAttribute("role", "radiogroup");
      const label = el("p", "label", option.label(this.choices));
      row.addEventListener("pointerdown", () => this.focus(rowIndex));
      row.append(label, group);
      panel.append(row);
      return { row, group, label, buttons: [], built: "" };
    });
    // The two modes (prompt 16 part C): a quick race with the choices above, or the
    // championship of the chosen series. The buttons form the last focusable row.
    const start = el("button", "primary", "Quick race");
    start.type = "button";
    start.dataset.action = "start";
    start.addEventListener("click", () => this.onStart(this.choices));
    this.modeButtons = [start];
    const modes = el("div", "mode-row");
    modes.append(start);
    if (this.onChampionship) {
      const champ = el("button", "primary champ", "Championship");
      champ.type = "button";
      champ.dataset.action = "championship";
      champ.addEventListener("click", () => this.onChampionship?.(this.choices));
      this.modeButtons.push(champ);
      modes.append(champ);
    }
    if (this.onTimeTrial) {
      const trial = el("button", "primary trial", "Time trial");
      trial.type = "button";
      trial.dataset.action = "time-trial";
      trial.addEventListener("click", () => this.onTimeTrial?.(this.choices));
      this.modeButtons.push(trial);
      modes.append(trial);
    }
    modes.addEventListener("pointerdown", () => this.focus(ROWS.length));
    this.modeRow = modes;
    // How to play, settings and about: the last focusable row.
    const links = el("div", "link-row");
    this.linkButtons = LINKS.map(([link, text]) => {
      const b = el("button", "secondary small", text);
      b.type = "button";
      b.dataset.action = link;
      b.addEventListener("click", () => this.onLink?.(link));
      return b;
    });
    if (this.onQuit) {
      const quit = el("button", "secondary small", "Quit");
      quit.type = "button";
      quit.dataset.action = "quit";
      quit.addEventListener("click", () => this.onQuit?.());
      this.linkButtons.push(quit);
    }
    links.append(...this.linkButtons);
    links.addEventListener("pointerdown", () => this.focus(ROWS.length + 1));
    this.linkRow = links;
    this.hint = el("p", "hint");
    this.setDriveKeys("W A S D or arrows");
    panel.append(modes, links, this.hint);
    this.root.append(panel);
    container.append(this.root);
    watchScroll(this.root);
    this.render();
    setVisible(this.root, false);
  }

  /**
   * The time trial's personal best of a track for the chosen series and make, s (prompt 21
   * part D), shown on the track cards.
   */
  private bestOf: (trackId: string, choices: RaceChoices) => number | undefined = () => undefined;

  setPersonalBests(bestOf: (trackId: string, choices: RaceChoices) => number | undefined): void {
    this.bestOf = bestOf;
    this.render();
  }

  /** Changes a link's text (the Challenges button shows how many are done, prompt 21). */
  setLinkText(link: StartLink, text: string): void {
    const button = this.linkButtons.find((b) => b.dataset.action === link);
    if (button) button.textContent = text;
  }

  /** Adds an element to the head line, after the league mark (the player card, prompt 21). */
  addToHead(node: HTMLElement): void {
    this.head.append(node);
  }

  /** The driving keys named in the hint line (the player's own, prompt 20 part B). */
  setDriveKeys(keys: string): void {
    this.hint.textContent = `↑ ↓ ← → choose · Enter / Ⓐ / Start to race · ${keys} to drive`;
  }

  /** The current choices (they may have been changed on this screen). */
  get current(): RaceChoices {
    return this.choices;
  }

  private select(key: keyof RaceChoices, value: Value): void {
    this.choices =
      key === "trackId"
        ? withTrack(this.choices, String(value))
        : key === "series"
          ? withSeries(this.choices, value as SeriesId)
          : { ...this.choices, [key]: value };
    this.render();
    this.onChange(this.choices);
  }

  private focus(row: number): void {
    // ROWS.length is the mode row (quick race / championship), ROWS.length + 1 the links
    // (how to play, settings, about). A row with no choices (the make row outside SRL GT) is
    // hidden and skipped, in the direction of travel.
    const last = this.onLink ? ROWS.length + 1 : ROWS.length;
    let next = Math.max(0, Math.min(last, row));
    const step = next >= this.focusedRow ? 1 : -1;
    while (next < ROWS.length && (ROWS[next]?.values(this.choices).length ?? 1) === 0) {
      next += step;
      if (next < 0) next = 0;
    }
    this.focusedRow = Math.max(0, Math.min(last, next));
    this.render();
  }

  private build(option: OptionRow, view: RowView, values: readonly Value[]): void {
    view.buttons = values.map((value) => {
      const card = option.wide === "tracks" ? " track-card" : option.wide ? " series-card" : "";
      const b = el("button", `choice${card}`);
      b.type = "button";
      b.setAttribute("role", "radio");
      b.dataset.value = String(value);
      option.fill(b, value, this.choices);
      b.addEventListener("click", () => this.select(option.key, value));
      return b;
    });
    view.group.replaceChildren(...view.buttons);
    view.built = builtKey(option, values, this.choices);
  }

  private showBest(card: HTMLButtonElement): void {
    const chip = card.querySelector<HTMLElement>(".track-pb");
    if (!chip) return;
    const best = this.bestOf(card.dataset.value ?? "", this.choices);
    const text = best === undefined ? "" : `PB ${formatLapTime(best)}`;
    if (chip.textContent !== text) chip.textContent = text;
    setVisible(chip, best !== undefined);
  }

  private render(): void {
    ROWS.forEach((option, i) => {
      const view = this.rows[i];
      if (!view) return;
      const values = option.values(this.choices);
      if (builtKey(option, values, this.choices) !== view.built) this.build(option, view, values);
      const name = option.label(this.choices);
      if (view.label.textContent !== name) view.label.textContent = name;
      view.group.setAttribute("aria-label", name);
      setVisible(view.row, values.length > 0);
      view.row.classList.toggle("focused", i === this.focusedRow);
      for (const b of view.buttons) {
        if (option.wide === "tracks") this.showBest(b);
        const on = b.dataset.value === String(this.choices[option.key]);
        b.classList.toggle("selected", on);
        b.setAttribute("aria-checked", String(on));
      }
    });
    const onModes = this.focusedRow === ROWS.length;
    this.modeRow?.classList.toggle("focused", onModes);
    this.modeButtons.forEach((b, i) => {
      b.classList.toggle("focused", onModes && i === this.focusedMode);
    });
    const onLinks = this.focusedRow === ROWS.length + 1;
    this.linkRow?.classList.toggle("focused", onLinks);
    this.linkButtons.forEach((b, i) => {
      b.classList.toggle("focused", onLinks && i === this.focusedLink);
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
    if (this.focusedRow === ROWS.length + 1) {
      const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
      if (step !== 0) {
        this.focusedLink = Math.max(
          0,
          Math.min(this.linkButtons.length - 1, this.focusedLink + step),
        );
        this.render();
      }
      if (actions.has("confirm")) this.linkButtons[this.focusedLink]?.click();
      return;
    }
    if (this.focusedRow === ROWS.length) {
      const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
      if (step !== 0) {
        this.focusedMode = Math.max(
          0,
          Math.min(this.modeButtons.length - 1, this.focusedMode + step),
        );
        this.render();
      }
      if (actions.has("confirm")) this.modeButtons[this.focusedMode]?.click();
      return;
    }
    if (actions.has("confirm")) this.onStart(this.choices);
  }
}

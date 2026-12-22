/**
 * The championship's pages (prompt 16 part C, redesigned in prompt 22;
 * docs/game-design/game-modes.md "Championship"): the season as a row of round posters with the
 * next round biggest, a short table of the top and the drivers around the player, the full
 * standings one press away, the question before a new season replaces a saved one, and the
 * final standings. A round's own result is the results screen's (results-screen.ts).
 *
 * The season is saved through the platform's storage (it may forget it, never throws): one
 * season per series.
 */
import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  CALENDARS,
  createSeason,
  DEFAULT_PLAYER_MAKE,
  type GarageKey,
  type GtMakeId,
  garageKey,
  isSeasonOver,
  nextRound,
  PLAYER_ENTRANT_ID,
  parseSeason,
  SERIES,
  type Season,
  type SeriesId,
  type StandingsRow,
  seasonKey,
  seasonStandings,
  serializeSeason,
} from "@game/shared";
import { ordinal } from "../hud/format.js";
import type { InputAction } from "../input/input-source.js";
import type { KeyValueStore } from "../platform/platform.js";
import { entrantName, makesTable, standingsTable } from "./championship-tables.js";
import { el, seriesTag } from "./dom.js";
import { type Backdrop, HINTS, type KeyHint, Page } from "./page.js";
import {
  bigItem,
  DIFFICULTY_LABELS,
  lapsText,
  showStep,
  stepperRow,
  trackName,
} from "./race-pages.js";
import { watchScroll } from "./scroll-more.js";
import { posterArt } from "./track-poster.js";

type View = "hub" | "confirm" | "table" | "final";

/** The saved season of a series, if any (a broken save counts as none). */
export function loadSeason(store: KeyValueStore, series: SeriesId): Season | undefined {
  return parseSeason(store.get(seasonKey(series)), series);
}

export function saveSeason(store: KeyValueStore, season: Season): void {
  store.set(seasonKey(season.series), serializeSeason(season));
}

export interface ChampionshipHooks {
  /** A fresh seed for a new season (the client's one random value, ADR 0007). */
  readonly newSeed: () => number;
  /** Race the season's next round. */
  readonly race: (season: Season) => void;
  /** SRL GT: the player picks a make for the season, then `begin` starts it. */
  readonly pickMake: (begin: (make: GtMakeId) => void) => void;
}

export class ChampionshipScreen extends Page {
  private view: View = "hub";
  private series: SeriesId = "stock";
  private difficulty: AiDifficulty = "easy";
  /** SRL GT (prompt 17): the make on the stand before a season. */
  private make: GtMakeId = DEFAULT_PLAYER_MAKE;
  /** The player's name from the player card (prompt 21 part B). */
  private playerName = "You";

  constructor(
    private readonly store: KeyValueStore,
    private readonly hooks: ChampionshipHooks,
  ) {
    super("championship");
  }

  /** Sets the name the standings show for the player. */
  setPlayerName(name: string): void {
    this.playerName = name;
  }

  /** The season of a series. */
  showHub(series: SeriesId = this.series, make?: GtMakeId): void {
    this.series = series;
    if (make !== undefined) this.make = make;
    this.go("hub");
  }

  /** A season that is over: its champion and the final standings. */
  showFinal(series: SeriesId): void {
    this.series = series;
    this.go("final");
  }

  private get season(): Season | undefined {
    return loadSeason(this.store, this.series);
  }

  override backdrop(): Backdrop {
    const make = this.season?.playerMake ?? this.make;
    const car: GarageKey = garageKey(this.series, make);
    return { kind: "stage", shot: this.view === "hub" ? "season" : "aside", car };
  }

  override hints(): readonly KeyHint[] {
    if (this.view === "table") return [];
    return this.focusedKey === "difficulty"
      ? [HINTS.move, HINTS.change]
      : [HINTS.move, HINTS.choose];
  }

  override onBack(): boolean {
    if (this.view === "hub") return false;
    this.go("hub");
    return true;
  }

  private go(view: View): void {
    this.view = view;
    const { season } = this;
    this.root.dataset.view = view;
    this.root.classList.toggle("sheet", view === "table" || view === "final");
    this.root.replaceChildren(
      ...(view === "hub"
        ? this.hub(season)
        : view === "confirm"
          ? this.confirm(season)
          : this.tables(season)),
    );
    const main = this.root.querySelector<HTMLElement>("[data-main]")?.dataset.nav;
    this.focus(main);
    this.host?.changed(this);
  }

  // --- Parts ------------------------------------------------------------------------------

  private heading(text: string): HTMLElement {
    const h = el("h2", "page-heading");
    const tag = seriesTag(this.series);
    tag.dataset.field = "series";
    const title = el("span", "", text);
    title.dataset.field = "heading";
    h.append(tag, title);
    return h;
  }

  private action(name: string, text: string, onClick: () => void, main = false): HTMLElement {
    const b = bigItem(name, text);
    if (main) b.dataset.main = "true";
    else b.classList.add("lesser");
    b.addEventListener("click", onClick);
    return b;
  }

  private difficultyStepper(): HTMLElement {
    const { row } = stepperRow("difficulty", "Difficulty", (by, round) => {
      if (change(by, round)) this.host?.sound("move");
    });
    const show = () => {
      row.dataset.value = this.difficulty;
      const i = AI_DIFFICULTIES.indexOf(this.difficulty);
      showStep(row, DIFFICULTY_LABELS[this.difficulty], i, AI_DIFFICULTIES.length);
    };
    const change = (by: number, round = false): boolean => {
      const n = AI_DIFFICULTIES.length;
      const i = AI_DIFFICULTIES.indexOf(this.difficulty) + by;
      const next = AI_DIFFICULTIES[round ? i % n : i];
      if (next === undefined || next === this.difficulty) return false;
      this.difficulty = next;
      show();
      return true;
    };
    this.stepper(row, change);
    show();
    return row;
  }

  // --- The season -------------------------------------------------------------------------

  private hub(season: Season | undefined): HTMLElement[] {
    const { rounds } = CALENDARS[this.series];
    const over = season !== undefined && isSeasonOver(season);
    const next = season === undefined ? 0 : nextRound(season);
    const status = el("p", "champ-status");
    status.dataset.field = "status";
    status.textContent =
      season === undefined
        ? `${rounds.length} rounds, the same eleven rivals all season, points for every place`
        : over
          ? `Season complete · ${DIFFICULTY_LABELS[season.difficulty]}`
          : `Round ${next + 1} of ${rounds.length} · ${DIFFICULTY_LABELS[season.difficulty]}`;
    const actions = el("nav", "champ-actions");
    if (season === undefined)
      actions.append(
        this.difficultyStepper(),
        this.action("start-season", "Start season", () => this.begin(), true),
      );
    else if (over)
      actions.append(
        this.action("new-season", "New season", () => this.go("confirm"), true),
        this.action("final", "Final standings", () => this.go("final")),
      );
    else
      actions.append(
        this.action("race-round", `Race round ${next + 1}`, () => this.hooks.race(season), true),
        this.action("standings", "Full standings", () => this.go("table")),
        this.action("new-season", "New season", () => this.go("confirm")),
      );
    const parts = [this.heading("Championship"), status, this.posters(season), actions];
    if (season !== undefined && season.results.length > 0) {
      const box = el("div", "champ-short");
      box.append(standingsTable(season, { playerName: this.playerName, short: true }));
      parts.push(box);
    }
    return parts;
  }

  /** The rounds as posters: raced (with the winner), the next one biggest, and to come. */
  private posters(season: Season | undefined): HTMLElement {
    const list = el("ol", "posters");
    list.dataset.field = "calendar";
    const next = season === undefined ? 0 : nextRound(season);
    CALENDARS[this.series].rounds.forEach((r, i) => {
      const item = el("li", "round");
      const result = season?.results[i];
      item.dataset.state = result ? "done" : i === next ? "next" : "later";
      const text = el("div", "poster-text");
      text.append(
        el("span", "round-track", trackName(r.trackId)),
        el("span", "round-laps", lapsText(r.laps)),
      );
      item.append(posterArt(r.trackId), el("span", "round-no", `R${i + 1}`), text);
      const winner = result?.entries.find((e) => e.position === 1);
      if (season && winner) {
        const name = entrantName(season, winner.entrant, this.playerName);
        const line = el("span", "round-winner", `Won by ${name}`);
        line.dataset.field = "winner";
        text.append(line);
      }
      list.append(item);
    });
    return list;
  }

  /** A new season: at once, or in SRL GT once the player has picked a make. */
  private begin(): void {
    const start = (make: GtMakeId) => {
      this.make = make;
      const seed = this.hooks.newSeed();
      saveSeason(this.store, createSeason(this.series, this.difficulty, seed, true, make));
      this.go("hub");
    };
    if (this.series === "gt") this.hooks.pickMake(start);
    else start(this.make);
  }

  private confirm(season: Season | undefined): HTMLElement[] {
    const done = season?.results.length ?? 0;
    const total = CALENDARS[this.series].rounds.length;
    const { short } = SERIES[this.series];
    const question = el(
      "p",
      "champ-status",
      season && !isSeasonOver(season)
        ? `Your ${short} season (${done} of ${total} rounds raced) will be lost.`
        : `Your finished ${short} season will be cleared.`,
    );
    question.dataset.field = "confirm";
    const column = el("nav", "setup-column champ-confirm");
    [
      this.action("keep", "Keep my season", () => this.go("hub"), true),
      this.difficultyStepper(),
      this.action("confirm-new", "Start new season", () => this.begin()),
    ].forEach((part, i) => {
      part.style.setProperty("--i", String(i));
      column.append(part);
    });
    return [this.heading("Start a new season?"), question, column];
  }

  // --- The full standings, and the end of the season ------------------------------------------

  private tables(season: Season | undefined): HTMLElement[] {
    if (!season) return [];
    const panel = el("div", "panel wide championship");
    const rows = seasonStandings(season);
    const champion = rows[0];
    const final = this.view === "final";
    const title = !final
      ? "Standings"
      : champion?.entrant === PLAYER_ENTRANT_ID
        ? "You are the champion!"
        : `Champion: ${champion ? entrantName(season, champion.entrant, this.playerName) : ""}`;
    const head = el("div", "champ-head");
    const heading = el("h2", "title", title);
    heading.dataset.field = "heading";
    head.append(seriesTag(this.series), heading);
    panel.append(head);
    const me = rows.find((r) => r.entrant === PLAYER_ENTRANT_ID);
    if (final && me) panel.append(this.summary(me, season));
    panel.append(standingsTable(season, { playerName: this.playerName }));
    if (this.series === "gt") panel.append(el("h3", "champ-label", "Makes"), makesTable(season));
    // The panel's sign stands beside it, so it needs a parent before it is watched.
    const holder = document.createDocumentFragment();
    holder.append(panel);
    watchScroll(panel);
    return [...holder.children] as HTMLElement[];
  }

  /** The player's season in a few numbers. */
  private summary(me: StandingsRow, season: Season): HTMLElement {
    const box = el("div", "champ-summary");
    box.dataset.field = "season-summary";
    const finishes = season.results
      .map((r) => r.entries.find((e) => e.entrant === PLAYER_ENTRANT_ID))
      .filter((e) => e?.finished)
      .map((e) => e?.position ?? 99);
    const best = finishes.length > 0 ? Math.min(...finishes) : undefined;
    const pairs: [string, string][] = [
      ["You", ordinal(me.rank)],
      ["Points", String(me.points)],
      ["Wins", String(me.wins)],
      ["Podiums", String(finishes.filter((p) => p <= 3).length)],
      ["Best finish", best === undefined ? "–" : ordinal(best)],
      ["Fastest laps", String(me.fastestLaps)],
    ];
    for (const [k, v] of pairs) {
      const cell = el("span", "summary-cell");
      cell.append(el("b", "", v), el("span", "", k));
      box.append(cell);
    }
    return box;
  }

  /** Up and down scroll the full table (it has nothing to choose). */
  protected override act(actions: ReadonlySet<InputAction>) {
    if (this.view !== "table" && this.view !== "final") return false;
    const panel = this.root.querySelector<HTMLElement>(".panel");
    const by = (actions.has("down") ? 1 : 0) - (actions.has("up") ? 1 : 0);
    if (panel && by !== 0) panel.scrollBy({ top: by * 60 });
    if (actions.has("confirm")) {
      this.host?.sound("back");
      this.go("hub");
      return true;
    }
    return by !== 0;
  }
}

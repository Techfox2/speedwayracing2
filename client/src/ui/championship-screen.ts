/**
 * Championship screens (prompt 16 part C, docs/game-design/game-modes.md "Championship" and
 * docs/art-and-audio/design-language.md "Championship screens"): the season hub (series,
 * calendar, standings; start, continue or start over), the confirmation before a new season
 * replaces a saved one, the round result (race result, points gained, updated standings) and
 * the final standings with the champion and the player's season. Mouse, keyboard (arrows,
 * Enter, Esc) or gamepad (D-pad, Ⓐ, Ⓑ).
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
  fastestLapEntrant,
  GT_MAKE_IDS,
  GT_MAKES,
  type GtMakeId,
  isSeasonOver,
  makeStandings,
  nextRound,
  PLAYER_ENTRANT_ID,
  parseSeason,
  type RoundResult,
  roundPoints,
  SERIES,
  type Season,
  type SeriesId,
  type StandingsRow,
  seasonEntrants,
  seasonKey,
  seasonStandings,
  serializeSeason,
  TRACK_DATA,
} from "@game/shared";
import type { RaceAward } from "../game/progress.js";
import { formatLapTime, ordinal } from "../hud/format.js";
import type { InputAction } from "../input/input-source.js";
import type { KeyValueStore } from "../platform/platform.js";
import { el, makeMark, seriesTag, setVisible } from "./dom.js";
import { SERIES_CHOICES } from "./race-choices.js";
import { watchScroll } from "./scroll-more.js";
import { xpBreakdown } from "./xp-panel.js";

type View = "hub" | "confirm" | "round" | "final";

const DIFFICULTY_NAMES: Readonly<Record<AiDifficulty, string>> = { easy: "Easy", medium: "Medium" };

const trackName = (id: string) => TRACK_DATA[id]?.def.name ?? id;

/** The saved season of a series, if any (a broken save counts as none). */
export function loadSeason(store: KeyValueStore, series: SeriesId): Season | undefined {
  return parseSeason(store.get(seasonKey(series)), series);
}

export function saveSeason(store: KeyValueStore, season: Season): void {
  store.set(seasonKey(season.series), serializeSeason(season));
}

export class ChampionshipScreen {
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private view: View = "hub";
  private series: SeriesId = "stock";
  private difficulty: AiDifficulty = "easy";
  /** SRL GT (prompt 17): the make the player races a new season in. */
  private make: GtMakeId = DEFAULT_PLAYER_MAKE;
  private buttons: HTMLButtonElement[] = [];
  private focused = 0;
  /** The round just raced, for the round-result view. */
  private lastRound: { season: Season; round: RoundResult } | undefined;
  /** The player's name from the player card (prompt 21 part B). */
  private playerName = "You";
  /** Sets the name the standings and results show for the player. */
  setPlayerName(name: string): void {
    this.playerName = name;
  }

  /** An entrant's name: the player's card name, or the rival's own. */
  private nameOf(entrant: string, name: string | undefined): string {
    return entrant === PLAYER_ENTRANT_ID ? this.playerName : (name ?? entrant);
  }

  /** The XP of the round just raced (prompt 21), shown under its result. */
  private award: RaceAward | undefined;

  constructor(
    container: HTMLElement,
    private readonly store: KeyValueStore,
    /** A fresh seed for a new season (the client's one random value, ADR 0007). */
    private readonly newSeed: () => number,
    /** Race the season's next round. */
    private readonly onRace: (season: Season) => void,
    private readonly onBack: () => void,
  ) {
    this.root = el("div", "screen championship-screen");
    this.root.dataset.screen = "championship";
    this.panel = el("div", "panel wide championship");
    this.root.append(this.panel);
    container.append(this.root);
    watchScroll(this.root);
    setVisible(this.root, false);
  }

  /** The season hub of a series. */
  showHub(series: SeriesId = this.series, make?: GtMakeId): void {
    this.series = series;
    if (make !== undefined) this.make = make;
    this.view = "hub";
    this.render();
    setVisible(this.root, true);
  }

  /** After a round: its result and the standings (or the final standings after the last). */
  showRound(season: Season, award?: RaceAward): void {
    this.series = season.series;
    this.award = award;
    const round = season.results[season.results.length - 1];
    if (!round) {
      this.showHub(season.series);
      return;
    }
    this.lastRound = { season, round };
    this.view = "round";
    this.render();
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  get currentView(): View {
    return this.view;
  }

  handle(actions: ReadonlySet<InputAction>): void {
    const step =
      (actions.has("right") || actions.has("down") ? 1 : 0) -
      (actions.has("left") || actions.has("up") ? 1 : 0);
    if (step !== 0) this.focus(this.focused + step);
    if (actions.has("back")) this.back();
    else if (actions.has("confirm")) this.buttons[this.focused]?.click();
  }

  private back(): void {
    if (this.view === "confirm") this.showHub();
    else if (this.view === "round" || this.view === "final") this.showHub();
    else this.onBack();
  }

  private focus(index: number): void {
    const n = this.buttons.length;
    if (n === 0) return;
    this.focused = Math.max(0, Math.min(n - 1, index));
    this.buttons.forEach((b, i) => {
      b.classList.toggle("focused", i === this.focused);
    });
  }

  private button(text: string, action: string, onClick: () => void, primary = false) {
    const b = el("button", primary ? "primary" : "secondary", text);
    b.type = "button";
    b.dataset.action = action;
    b.addEventListener("click", onClick);
    this.buttons.push(b);
    return b;
  }

  private render(): void {
    this.buttons = [];
    this.panel.replaceChildren();
    this.panel.dataset.view = this.view;
    if (this.view === "hub") this.renderHub();
    else if (this.view === "confirm") this.renderConfirm();
    else if (this.view === "round") this.renderRound();
    else this.renderFinal();
    // Focus the first primary action.
    const first = this.buttons.findIndex((b) => b.classList.contains("primary"));
    this.focus(Math.max(0, first));
  }

  private head(title: string, series: SeriesId): void {
    const head = el("div", "champ-head");
    const tag = seriesTag(series);
    tag.dataset.field = "series";
    const h = el("h2", "title", title);
    h.dataset.field = "heading";
    head.append(tag, h);
    this.panel.append(head);
  }

  private renderHub(): void {
    const season = loadSeason(this.store, this.series);
    this.head("Championship", this.series);
    // Series tabs.
    const tabs = el("div", "champ-tabs");
    tabs.setAttribute("role", "tablist");
    for (const id of SERIES_CHOICES) {
      const b = this.button(SERIES[id].short, `series-${id}`, () => this.showHub(id));
      b.classList.add("tab");
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(id === this.series));
      if (id === this.series) b.classList.add("selected");
      tabs.append(b);
    }
    this.panel.append(tabs);

    const over = season !== undefined && isSeasonOver(season);
    const sub = el(
      "p",
      "subtitle",
      season === undefined
        ? `${CALENDARS[this.series].rounds.length} rounds, the same eleven rivals all season. Points for every place.`
        : over
          ? `Season complete · ${DIFFICULTY_NAMES[season.difficulty]}`
          : `Round ${nextRound(season) + 1} of ${CALENDARS[this.series].rounds.length} · ${DIFFICULTY_NAMES[season.difficulty]}`,
    );
    sub.dataset.field = "status";
    this.panel.append(sub);

    const columns = el("div", "champ-columns");
    const shown = season ?? createSeason(this.series, this.difficulty, 0, true, this.make);
    // SRL GT: under the calendar, beside the (taller) drivers' standings, the make choice
    // before a season and the makes' table once it runs.
    const left = this.calendar(season);
    if (this.series === "gt") {
      const column = el("div", "champ-left");
      column.append(left, season === undefined ? this.makeChoice() : this.makesTable(shown));
      columns.append(column, this.standingsTable(shown));
    } else columns.append(left, this.standingsTable(shown));
    this.panel.append(columns);

    const row = el("div", "buttons");
    if (season === undefined) {
      const diff = el("div", "champ-difficulty");
      diff.append(el("span", "label champ-label", "AI"));
      for (const d of AI_DIFFICULTIES) {
        const b = this.button(DIFFICULTY_NAMES[d], `difficulty-${d}`, () => {
          this.difficulty = d;
          this.render();
          this.focus(this.buttons.findIndex((x) => x.dataset.action === `difficulty-${d}`));
        });
        b.classList.add("choice");
        if (d === this.difficulty) b.classList.add("selected");
        b.setAttribute("aria-pressed", String(d === this.difficulty));
        diff.append(b);
      }
      row.append(
        diff,
        this.button("Start season", "start-season", () => this.startNew(), true),
      );
    } else if (over) {
      row.append(
        this.button("Final standings", "final", () => {
          this.view = "final";
          this.render();
        }),
        this.button("New season", "new-season", () => this.askNew(), true),
      );
    } else {
      const next = CALENDARS[this.series].rounds[nextRound(season)];
      row.append(
        this.button(
          `Race round ${nextRound(season) + 1}: ${trackName(next?.trackId ?? "")}`,
          "race-round",
          () => this.onRace(season),
          true,
        ),
        this.button("New season", "new-season", () => this.askNew()),
      );
    }
    row.append(this.button("Back", "back", () => this.onBack()));
    this.panel.append(row);
    this.panel.append(el("p", "hint", "← → choose · Enter / Ⓐ select · Esc / Ⓑ back"));
  }

  /** The calendar: each round's track and laps, done (with the winner) or next. */
  private calendar(season: Season | undefined): HTMLElement {
    const box = el("div", "champ-calendar");
    box.append(el("p", "label champ-label", "Calendar"));
    const list = el("ol", "calendar");
    list.dataset.field = "calendar";
    const entrants = season ? new Map(seasonEntrants(season).map((e) => [e.id, e])) : undefined;
    CALENDARS[this.series].rounds.forEach((r, i) => {
      const item = el("li", "round");
      const result = season?.results[i];
      const next = season !== undefined && !result && i === nextRound(season);
      item.dataset.state = result ? "done" : next ? "next" : "later";
      item.append(el("span", "round-no", `R${i + 1}`));
      item.append(el("span", "round-track", trackName(r.trackId)));
      item.append(el("span", "round-laps", `${r.laps} laps`));
      let status = "";
      if (result) {
        const winner = result.entries.find((e) => e.position === 1);
        status = `✓ ${winner ? this.nameOf(winner.entrant, entrants?.get(winner.entrant)?.name) : ""}`;
      } else if (next) status = "▶ Next";
      item.append(el("span", "round-status", status));
      list.append(item);
    });
    box.append(list);
    return box;
  }

  /** The standings table (with the points just gained, when `gained` is given). */
  private standingsTable(season: Season, gained?: ReadonlyMap<string, number>): HTMLElement {
    const box = el("div", "champ-standings");
    box.append(el("p", "label champ-label", "Standings"));
    const table = el("table", "classification standings-table");
    table.dataset.field = "standings";
    const head = el("tr");
    for (const t of ["Pos", "Driver", "No.", "Pts", "Wins"]) head.append(el("th", "", t));
    const thead = el("thead");
    thead.append(head);
    const body = el("tbody");
    const entrants = new Map(seasonEntrants(season).map((e) => [e.id, e]));
    for (const row of seasonStandings(season)) {
      const e = entrants.get(row.entrant);
      const tr = el("tr", row.entrant === PLAYER_ENTRANT_ID ? "player" : "");
      tr.dataset.entrant = row.entrant;
      const pts = el("td", "pts", String(row.points));
      const add = gained?.get(row.entrant);
      if (add !== undefined && add > 0) pts.append(el("span", "gain", ` +${add}`));
      const driver = el("td", "car", this.nameOf(row.entrant, e?.name));
      const mark = makeMark(e?.make);
      if (mark) driver.prepend(mark);
      tr.append(
        el("td", "pos", String(row.rank)),
        driver,
        el("td", "num", e?.number ?? ""),
        pts,
        el("td", "wins", String(row.wins)),
      );
      body.append(tr);
    }
    table.append(thead, body);
    box.append(table);
    return box;
  }

  private askNew(): void {
    this.view = "confirm";
    this.render();
  }

  private renderConfirm(): void {
    const season = loadSeason(this.store, this.series);
    this.head("Start a new season?", this.series);
    const done = season ? season.results.length : 0;
    const total = CALENDARS[this.series].rounds.length;
    const text =
      season && !isSeasonOver(season)
        ? `Your ${SERIES[this.series].short} season (${done} of ${total} rounds raced) will be lost.`
        : `Your finished ${SERIES[this.series].short} season will be cleared.`;
    const p = el("p", "reason", text);
    p.dataset.field = "confirm";
    this.panel.append(p);
    const diff = el("div", "champ-difficulty");
    diff.append(el("span", "label champ-label", "AI"));
    for (const d of AI_DIFFICULTIES) {
      const b = this.button(DIFFICULTY_NAMES[d], `difficulty-${d}`, () => {
        this.difficulty = d;
        this.render();
        this.focus(this.buttons.findIndex((x) => x.dataset.action === `difficulty-${d}`));
      });
      b.classList.add("choice");
      if (d === this.difficulty) b.classList.add("selected");
      b.setAttribute("aria-pressed", String(d === this.difficulty));
      diff.append(b);
    }
    this.panel.append(diff);
    if (this.series === "gt") this.panel.append(this.makeChoice());
    const row = el("div", "buttons");
    row.append(
      this.button("Keep my season", "keep", () => this.showHub()),
      this.button("Start new season", "confirm-new", () => this.startNew()),
    );
    this.panel.append(row);
    this.panel.append(el("p", "hint", "Esc / Ⓑ keep my season"));
  }

  /** SRL GT (prompt 17): the player's make for a new season, each with its mark. */
  private makeChoice(): HTMLElement {
    const row = el("div", "champ-make");
    row.append(el("p", "label champ-label", "Your make"));
    for (const m of GT_MAKE_IDS) {
      const b = this.button(GT_MAKES[m].name, `make-${m}`, () => {
        this.make = m;
        this.render();
        this.focus(this.buttons.findIndex((x) => x.dataset.action === `make-${m}`));
      });
      b.classList.add("choice");
      const mark = makeMark(m);
      if (mark) b.prepend(mark);
      if (m === this.make) b.classList.add("selected");
      b.setAttribute("aria-pressed", String(m === this.make));
      row.append(b);
    }
    return row;
  }

  /** SRL GT (prompt 17): the makes' table, points per make. */
  private makesTable(season: Season): HTMLElement {
    const box = el("div", "champ-standings champ-makes");
    box.append(el("p", "label champ-label", "Makes"));
    const table = el("table", "classification standings-table");
    table.dataset.field = "makes";
    const head = el("tr");
    for (const t of ["Pos", "Make", "Pts"]) head.append(el("th", "", t));
    const thead = el("thead");
    thead.append(head);
    const body = el("tbody");
    makeStandings(season).forEach((row, i) => {
      const tr = el("tr");
      tr.dataset.make = row.make;
      const name = el("td", "car", GT_MAKES[row.make].name);
      const mark = makeMark(row.make);
      if (mark) name.prepend(mark);
      tr.append(el("td", "pos", String(i + 1)), name, el("td", "pts", String(row.points)));
      body.append(tr);
    });
    table.append(thead, body);
    box.append(table);
    return box;
  }

  private startNew(): void {
    const season = createSeason(this.series, this.difficulty, this.newSeed(), true, this.make);
    saveSeason(this.store, season);
    this.showHub(this.series);
  }

  private renderRound(): void {
    const last = this.lastRound;
    if (!last) return;
    const { season, round } = last;
    const total = CALENDARS[season.series].rounds.length;
    this.head(`Round ${round.round + 1} of ${total}: ${trackName(round.trackId)}`, season.series);
    const entrants = new Map(seasonEntrants(season).map((e) => [e.id, e]));
    const points = roundPoints(round, season.fastestLapRule);
    const me = round.entries.find((e) => e.entrant === PLAYER_ENTRANT_ID);
    const sub = el(
      "p",
      "subtitle",
      me
        ? `You finished ${me.finished ? ordinal(me.position) : "DNF"} · +${points.get(PLAYER_ENTRANT_ID) ?? 0} points`
        : "",
    );
    sub.dataset.field = "status";
    this.panel.append(sub);

    const result = el("div", "champ-result");
    result.append(el("p", "label champ-label", "Race result"));
    const table = el("table", "classification round-table");
    table.dataset.field = "round-result";
    const head = el("tr");
    for (const t of ["Pos", "Driver", "Best lap", "Pts"]) head.append(el("th", "", t));
    const thead = el("thead");
    thead.append(head);
    const body = el("tbody");
    const fastest = season.fastestLapRule ? fastestLapEntrant(round.entries) : undefined;
    for (const e of [...round.entries].sort((a, b) => a.position - b.position)) {
      const tr = el("tr", e.entrant === PLAYER_ENTRANT_ID ? "player" : "");
      tr.dataset.entrant = e.entrant;
      const best = el("td", "best", formatLapTime(e.bestLap));
      if (e.entrant === fastest) {
        best.classList.add("fastest");
        best.title = "Fastest lap: bonus points";
      }
      tr.append(
        el("td", "pos", e.finished ? String(e.position) : "DNF"),
        el("td", "car", this.nameOf(e.entrant, entrants.get(e.entrant)?.name)),
        best,
        el("td", "pts", `+${points.get(e.entrant) ?? 0}`),
      );
      body.append(tr);
    }
    table.append(thead, body);
    result.append(table);
    const columns = el("div", "champ-columns");
    columns.append(result, this.standingsTable(season, points));
    this.panel.append(columns);
    if (this.award) this.panel.append(xpBreakdown(this.award, true));
    const row = el("div", "buttons");
    row.append(
      isSeasonOver(season)
        ? this.button(
            "Final standings",
            "final",
            () => {
              this.view = "final";
              this.render();
            },
            true,
          )
        : this.button("Continue", "continue", () => this.showHub(season.series), true),
    );
    this.panel.append(row);
    this.panel.append(el("p", "hint", "Enter / Ⓐ continue"));
  }

  private renderFinal(): void {
    const season =
      this.lastRound?.season.series === this.series
        ? this.lastRound.season
        : loadSeason(this.store, this.series);
    if (!season) {
      this.showHub();
      return;
    }
    const rows = seasonStandings(season);
    const entrants = new Map(seasonEntrants(season).map((e) => [e.id, e]));
    const champion = rows[0];
    const name = champion
      ? this.nameOf(champion.entrant, entrants.get(champion.entrant)?.name)
      : "";
    this.head(
      champion?.entrant === PLAYER_ENTRANT_ID ? "You are the champion!" : `Champion: ${name}`,
      season.series,
    );
    const me = rows.find((r) => r.entrant === PLAYER_ENTRANT_ID);
    if (me) this.panel.append(this.summary(me, season));
    const columns = el("div", "champ-columns single");
    columns.append(this.standingsTable(season));
    this.panel.append(columns);
    const row = el("div", "buttons");
    row.append(this.button("Back to championship", "hub", () => this.showHub(season.series), true));
    this.panel.append(row);
  }

  /** The player's season in a few numbers. */
  private summary(me: StandingsRow, season: Season): HTMLElement {
    const box = el("div", "summary");
    box.dataset.field = "season-summary";
    const finishes = season.results
      .map((r) => r.entries.find((e) => e.entrant === PLAYER_ENTRANT_ID))
      .filter((e) => e?.finished)
      .map((e) => e?.position ?? 99);
    const best = finishes.length > 0 ? Math.min(...finishes) : undefined;
    const podiums = finishes.filter((p) => p <= 3).length;
    const pairs: [string, string][] = [
      ["Your position", ordinal(me.rank)],
      ["Points", String(me.points)],
      ["Wins", String(me.wins)],
      ["Podiums", String(podiums)],
      ["Best finish", best === undefined ? "–" : ordinal(best)],
      ["Fastest laps", String(me.fastestLaps)],
    ];
    for (const [k, v] of pairs) box.append(el("span", "", k), el("b", "", v));
    return box;
  }
}

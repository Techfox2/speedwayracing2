/**
 * After the race (prompt 22), in stages the player can skip: the finishing place in huge type
 * over their car, the finishing order with their laps, in a championship round the points and
 * the standings, the XP counting up with its bar filling, and a level-up with what it unlocked
 * on the car. The last stage holds the ways on. Cars still on track when the player finishes
 * show "Running" until they take the flag.
 */
import {
  type Cosmetic,
  type GarageKey,
  isSeasonOver,
  type Loadout,
  levelInfo,
  PLAYER_ENTRANT_ID,
  type RaceResult,
  type RoundResult,
  roundPoints,
  type Season,
  type SeriesId,
  seasonStandings,
} from "@game/shared";
import type { RaceAward } from "../game/progress.js";
import type { ClassificationRow } from "../game/standings.js";
import { formatLapTime, ordinal } from "../hud/format.js";
import type { InputAction } from "../input/input-source.js";
import type { ShotName } from "../render/stage-shots.js";
import { standingsTable } from "./championship-tables.js";
import { el, makeMark, seriesTag, setVisible } from "./dom.js";
import { type Backdrop, HINTS, type KeyHint, Page } from "./page.js";
import { bigItem } from "./race-pages.js";
import { watchScroll } from "./scroll-more.js";
import { cosmeticPicture } from "./tile-art.js";
import { formatXp, levelPlate, unlockLabel, xpBar } from "./xp-panel.js";

export type ResultStage = "place" | "order" | "points" | "xp" | "level";

const HEADINGS: Readonly<Record<ResultStage, string>> = {
  place: "",
  order: "Finishing order",
  points: "Championship",
  xp: "Experience",
  level: "",
};

/** The finishing place stands this long before the finishing order follows by itself, s. */
const PLACE_SECONDS = 3.2;
/** The XP counts up over this long, s. */
const COUNT_SECONDS = 1.6;

export interface ResultsData {
  readonly rows: readonly ClassificationRow[];
  readonly player: RaceResult;
  readonly series: SeriesId;
  readonly trackName: string;
  /** The player's car, for the stages in the garage, and what it wears. */
  readonly car: GarageKey;
  readonly loadout: Loadout;
  readonly award: RaceAward | undefined;
  /** What a level-up on this race unlocked. */
  readonly unlocks: readonly Cosmetic[];
  /** A time trial (prompt 21 part D): its best lap, s, in place of the finishing place. */
  readonly timeTrial?: { readonly best: number | undefined };
  /** A championship round: the season with this round in it. */
  readonly round?: {
    readonly season: Season;
    readonly result: RoundResult;
    readonly playerName: string;
  };
}

/** The stages a result goes through. */
export function resultStages(data: Pick<ResultsData, "award" | "round">): ResultStage[] {
  const stages: ResultStage[] = ["place", "order"];
  if (data.round) stages.push("points");
  if (data.award) {
    stages.push("xp");
    if (data.award.change.to > data.award.change.from) stages.push("level");
  }
  return stages;
}

/** What an unlocked item changes on the car, and the camera that shows it. */
export function unlockedLook(items: readonly Cosmetic[]): {
  readonly wear: Partial<Loadout>;
  readonly shot: ShotName;
} {
  const wear: { -readonly [K in keyof Loadout]?: string } = {};
  let shot: ShotName | undefined;
  for (const { kind, id } of items) {
    if (kind === "title" || kind === "badge") continue;
    wear[kind] ??= id;
    shot ??= kind;
  }
  return { wear, shot: shot ?? "driver" };
}

export interface ResultsHooks {
  readonly onRaceAgain: () => void;
  readonly onLeave: () => void;
  /** After a championship round: on to the season. */
  readonly onSeason: () => void;
}

export class ResultsScreen extends Page {
  private readonly heading = el("h2", "page-heading");
  private readonly headingText = el("span");
  private readonly panes: Readonly<Record<ResultStage, HTMLElement>>;
  private readonly place = el("h2", "place-title");
  private readonly placeLine = el("p", "place-line");
  private readonly table = el("tbody");
  private readonly orderBox = el("div", "order-box");
  private readonly laps = el("ol", "laps");
  private readonly actions = el("nav", "result-actions");
  private data: ResultsData | undefined;
  private stages: readonly ResultStage[] = ["place"];
  private at = 0;
  /** Seconds in this stage. */
  private time = 0;
  private drawn = "";
  /** The parts of the XP stage that count. */
  private counter:
    | {
        total: HTMLElement;
        plate: HTMLElement;
        bar: HTMLElement;
        fill: HTMLElement;
        left: HTMLElement;
      }
    | undefined;

  constructor(private readonly hooks: ResultsHooks) {
    super("results");
    this.place.dataset.field = "heading";
    const pane = (stage: ResultStage, ...parts: HTMLElement[]) => {
      const box = el("div", `result-pane pane-${stage}`);
      box.append(...parts);
      return box;
    };
    const table = el("table", "classification");
    table.dataset.field = "classification";
    const head = el("thead");
    const headRow = el("tr");
    for (const text of ["Pos", "Driver", "Time", "Best lap", "Stops"])
      headRow.append(el("th", "", text));
    head.append(headRow);
    table.append(head, this.table);
    this.orderBox.append(table);
    this.laps.dataset.field = "laps";
    const lapsBox = el("div", "laps-box");
    lapsBox.append(el("p", "label laps-label", "Your laps"), this.laps);
    watchScroll(this.laps);
    this.panes = {
      place: pane("place", this.place, this.placeLine),
      order: pane("order", lapsBox, this.orderBox),
      points: pane("points"),
      xp: pane("xp"),
      level: pane("level"),
    };
    this.panes.level.dataset.screen = "level-up";
    this.panes.level.setAttribute("role", "status");
    this.root.append(this.heading, ...Object.values(this.panes), this.actions);
    // A click anywhere on the first stage goes on, as any confirm does.
    this.panes.place.addEventListener("click", () => this.next());
  }

  get stage(): ResultStage {
    return this.stages[this.at] ?? "place";
  }

  private get last(): boolean {
    return this.at >= this.stages.length - 1;
  }

  override backdrop(): Backdrop {
    const { stage, data } = this;
    if (!data || stage === "place" || stage === "order" || stage === "points")
      return { kind: "race" };
    if (stage === "xp") return { kind: "stage", shot: "results", car: data.car };
    return { kind: "stage", car: data.car, ...unlockedLook(data.unlocks) };
  }

  override hints(): readonly KeyHint[] {
    return this.last ? [HINTS.move, HINTS.choose] : [{ ...HINTS.choose, text: "Continue" }];
  }

  override backText(): string {
    return this.data?.round ? "Championship" : "Main menu";
  }

  override onBack(): boolean {
    this.leave();
    return true;
  }

  private leave(): void {
    if (this.data?.round) this.hooks.onSeason();
    else this.hooks.onLeave();
  }

  show(data: ResultsData): void {
    this.data = data;
    this.stages = resultStages(data);
    this.drawn = "";
    const tag = seriesTag(data.series);
    tag.dataset.field = "series";
    this.heading.replaceChildren(tag, this.headingText);
    setVisible(this.orderBox, data.timeTrial === undefined);
    this.panes.points.replaceChildren(...this.points(data));
    this.panes.xp.replaceChildren(...this.xp(data));
    this.panes.level.replaceChildren(...this.level(data));
    this.update(data.rows, data.player);
    this.go(0);
  }

  // --- Going through the stages -------------------------------------------------------------

  private go(at: number): void {
    this.at = at;
    this.time = 0;
    const { stage } = this;
    this.root.dataset.stage = stage;
    this.root.dataset.last = String(this.last);
    for (const [name, pane] of Object.entries(this.panes)) setVisible(pane, name === stage);
    this.headingText.textContent =
      stage === "order" && this.data?.timeTrial ? "Time trial" : HEADINGS[stage];
    setVisible(this.heading, HEADINGS[stage] !== "");
    this.actions.replaceChildren(...this.actionItems());
    this.count(0);
    this.focus(this.controls()[0]?.dataset.nav);
    this.refresh();
    this.host?.changed(this);
  }

  /** On to the next stage; a count still running is finished first. */
  private next(): void {
    if (this.counting) {
      this.finishCount();
      return;
    }
    if (!this.last) this.go(this.at + 1);
  }

  private actionItems(): HTMLElement[] {
    const item = (name: string, text: string, onClick: () => void, lesser = false) => {
      const b = bigItem(name, text);
      if (lesser) b.classList.add("lesser");
      // While the XP still counts up, a press shows the whole of it first.
      b.addEventListener("click", () => (this.counting ? this.finishCount() : onClick()));
      return b;
    };
    if (!this.last) return [item("continue", "Continue", () => this.next())];
    const { round } = this.data ?? {};
    if (round)
      return [
        item(
          "season",
          isSeasonOver(round.season) ? "Final standings" : "On to the next round",
          () => this.hooks.onSeason(),
        ),
      ];
    return [
      item("again", "Race again", () => this.hooks.onRaceAgain()),
      item("back", "Main menu", () => this.hooks.onLeave(), true),
    ];
  }

  protected override act(actions: ReadonlySet<InputAction>): boolean {
    if (!actions.has("confirm") || this.last || actions.has("back")) return false;
    this.next();
    this.host?.sound("confirm");
    return true;
  }

  override tick(seconds: number): void {
    this.time += seconds;
    if (this.stage === "place" && this.time >= PLACE_SECONDS) this.next();
    else if (this.stage === "xp") this.count(this.time);
  }

  // --- The stages ---------------------------------------------------------------------------

  /** The finishing order and the laps again (cheap when nothing changed). */
  update(rows: readonly ClassificationRow[], player: RaceResult): void {
    const { data } = this;
    const key = JSON.stringify(rows);
    if (!data || key === this.drawn) return;
    this.drawn = key;
    const { timeTrial } = data;
    const [before, big, after] = timeTrial
      ? ["Time trial best", timeTrial.best === undefined ? "—" : formatLapTime(timeTrial.best), ""]
      : player.dnf
        ? ["Did not finish", "DNF", ""]
        : ["You finished", ordinal(player.position), `of ${rows.length}`];
    this.place.replaceChildren(
      el("span", "place-kicker", before),
      " ",
      el("strong", "place-big", big),
      " ",
      el("span", "place-kicker place-of", after),
    );
    this.place.dataset.podium = String(!player.dnf && !timeTrial && player.position <= 3);
    const me = rows.find((r) => r.isPlayer);
    this.placeLine.replaceChildren(
      seriesTag(data.series),
      el("span", "", data.trackName),
      ...(player.dnf || timeTrial || !me ? [] : [el("span", "", me.time)]),
    );
    const bests = rows.flatMap((r) => (r.bestLap === undefined ? [] : [r.bestLap]));
    const fastest = Math.min(...bests);
    this.table.replaceChildren(
      ...rows.map((r) => {
        const tr = el("tr", r.isPlayer ? "player" : "");
        tr.dataset.car = String(r.carId);
        tr.dataset.finished = String(r.finished);
        const car = el("td", "car", r.label);
        const mark = makeMark(r.make);
        if (mark) car.prepend(mark);
        const best = el("td", "best", formatLapTime(r.bestLap));
        if (r.bestLap === fastest) {
          best.classList.add("fastest");
          best.title = "Fastest lap";
        }
        tr.append(
          el("td", "pos", String(r.position)),
          car,
          el("td", "time", r.time),
          best,
          el("td", "stops", String(r.stops)),
        );
        return tr;
      }),
    );
    const { trackLimitWarnings: warnings, penaltySeconds: penalty } = player;
    const limits = el(
      "li",
      "lap limits",
      `Track limits: ${warnings} warning${warnings === 1 ? "" : "s"}${penalty > 0 ? `, +${penalty} s penalty` : ""}`,
    );
    limits.dataset.field = "track-limits";
    this.laps.replaceChildren(
      ...(warnings > 0 ? [limits] : []),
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

  /** A championship round: the points gained, and the standings with everyone's. */
  private points({ round }: ResultsData): HTMLElement[] {
    if (!round) return [];
    const { season, result, playerName } = round;
    const gained = roundPoints(result, season.fastestLapRule);
    const mine = gained.get(PLAYER_ENTRANT_ID) ?? 0;
    const rank = seasonStandings(season).find((r) => r.entrant === PLAYER_ENTRANT_ID)?.rank;
    const big = el("p", "result-big");
    big.dataset.field = "round-points";
    big.append(el("strong", "", `+${mine}`), " ", el("span", "", mine === 1 ? "point" : "points"));
    const line = el(
      "p",
      "result-line",
      `Round ${result.round + 1} · you are ${ordinal(rank ?? 0)} in the championship`,
    );
    line.dataset.field = "status";
    const box = el("div", "order-box");
    box.append(standingsTable(season, { playerName, gained }));
    return [big, line, box];
  }

  /** The XP of the race: its sources, the total counting up, and the level bar filling. */
  private xp({ award, timeTrial }: ResultsData): HTMLElement[] {
    this.counter = undefined;
    if (!award) return [];
    const box = el("div", "xp-breakdown");
    box.dataset.field = "xp";
    if (award.lines.length === 0) {
      const why = timeTrial
        ? "No XP: no best beaten this time"
        : award.none === "notMoved"
          ? "No XP: less than half the race driven"
          : "No XP for a race not finished";
      box.append(el("p", "result-line xp-none", why));
      return [box];
    }
    const list = el("ul", "xp-lines");
    award.lines.forEach((line, i) => {
      const item = el("li", line.xp < 0 ? "xp-line minus" : "xp-line");
      item.dataset.source = line.source;
      item.style.setProperty("--i", String(i));
      item.append(el("span", "xp-label", line.label), el("b", "xp-value", formatXp(line.xp)));
      list.append(item);
    });
    const total = el("p", "result-big xp-total");
    total.dataset.field = "xp-total";
    const foot = el("div", "xp-foot");
    const plate = levelPlate(levelInfo(award.change.xpBefore).level);
    const bar = xpBar(0);
    const fill = bar.querySelector<HTMLElement>(".xp-fill") ?? bar;
    const left = el("span", "xp-left");
    foot.append(plate, bar, left);
    box.append(total, list, foot);
    this.counter = { total, plate, bar, fill, left };
    return [box];
  }

  private get counting(): boolean {
    return this.stage === "xp" && this.counter !== undefined && this.time < COUNT_SECONDS;
  }

  private finishCount(): void {
    this.time = COUNT_SECONDS;
    this.count(COUNT_SECONDS);
  }

  /** The count as it stands `seconds` in: quick at first, slower to the end. */
  private count(seconds: number): void {
    const { counter } = this;
    const award = this.data?.award;
    if (!counter || !award) return;
    const share = 1 - (1 - Math.min(1, seconds / COUNT_SECONDS)) ** 2;
    if (share === 1 && this.root.dataset.counted === "true") return;
    counter.total.textContent = `${formatXp(Math.round(award.total * share))} XP`;
    const { xpBefore, xpAfter } = award.change;
    const now = levelInfo(share === 1 ? xpAfter : xpBefore + (xpAfter - xpBefore) * share);
    counter.plate.textContent = String(now.level);
    counter.plate.setAttribute("aria-label", `Level ${now.level}`);
    counter.fill.style.width = `${(now.fraction * 100).toFixed(1)}%`;
    counter.bar.setAttribute("aria-valuenow", String(Math.round(now.fraction * 100)));
    counter.left.textContent = now.atCap
      ? "Level cap"
      : `${formatXp(Math.ceil(now.needed - now.into), false)} XP to level ${now.level + 1}`;
    this.root.dataset.counted = String(share === 1);
  }

  /** The level-up: the new level, and what it unlocked, which the car behind wears. */
  private level({ award, unlocks, loadout }: ResultsData): HTMLElement[] {
    if (!award || award.change.to <= award.change.from) return [];
    const number = el("strong", "level-up-number", String(award.change.to));
    number.setAttribute("aria-label", `Level ${award.change.to}`);
    const title = el("p", "level-up-title");
    title.append(el("span", "", "Level up"), " ", number);
    const parts = [title];
    if (unlocks.length > 0) {
      const extra = el("div", "level-up-extra");
      extra.append(el("p", "result-line", "Unlocked, waiting in the garage"));
      const row = el("ul", "unlock-row");
      for (const item of unlocks.slice(0, 4)) {
        const li = el("li", "unlock");
        const tile = el("span", "tile unlock-tile");
        tile.append(cosmeticPicture(item, { ...loadout, ...unlockedLook(unlocks).wear }));
        li.append(tile, el("span", "unlock-name", unlockLabel(item)));
        row.append(li);
      }
      extra.append(row);
      if (unlocks.length > 4)
        extra.append(el("p", "result-line", `and ${unlocks.length - 4} more`));
      parts.push(extra);
    }
    return parts;
  }
}

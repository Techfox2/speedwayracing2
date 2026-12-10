import type { SeriesId } from "@game/shared";
import type { RaceHudData } from "../game/session.js";
import type { StandingRow } from "../game/standings.js";
import { el, seriesTag, setVisible } from "../ui/dom.js";
import { formatLapTime, speedKmh } from "./format.js";

/** "GO!" stays on screen this long after the countdown, s. */
const GO_SECONDS = 1;

/**
 * Race HUD (plain HTML): position, lap counter, lap times, speed, draft meter, countdown,
 * wrong-way warning, and a compact standings list (L / gamepad Y hides it).
 */
export class RaceHud {
  private readonly root: HTMLElement;
  private readonly position: HTMLElement;
  private readonly lap: HTMLElement;
  private readonly current: HTMLElement;
  private readonly last: HTMLElement;
  private readonly best: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly speedValue: HTMLElement;
  private readonly draft: HTMLElement;
  private readonly draftFill: HTMLElement;
  private readonly countdown: HTMLElement;
  private readonly wrongWay: HTMLElement;
  private readonly standings: HTMLOListElement;
  private readonly panel: HTMLElement;
  private series: HTMLElement | undefined;
  private standingsKey = "";
  standingsVisible = true;

  constructor(container: HTMLElement) {
    this.root = el("div", "race-hud");
    const panel = el("div", "hud-panel");
    this.panel = panel;
    this.position = el("div", "position");
    this.position.dataset.field = "position";
    panel.append(this.position);
    const row = (label: string, field: string) => {
      const r = el("div", "row");
      const value = el("b");
      value.dataset.field = field;
      r.append(el("span", "", label), value);
      panel.append(r);
      return value;
    };
    this.lap = row("Lap", "lap");
    this.current = row("Time", "current");
    this.last = row("Last", "last");
    this.best = row("Best", "best");
    this.speed = el("div", "speedo");
    this.speed.dataset.field = "speed";
    this.speedValue = el("span", "value");
    this.speed.append(this.speedValue, el("span", "unit", "km/h"));
    this.draft = el("div", "draft-meter");
    this.draft.dataset.field = "draft";
    const bar = el("div", "bar");
    this.draftFill = el("div", "fill");
    bar.append(this.draftFill);
    this.draft.append(el("span", "", "Draft"), bar);
    this.countdown = el("div", "countdown");
    this.countdown.dataset.field = "countdown";
    this.wrongWay = el("div", "wrong-way", "⚠ WRONG WAY");
    this.wrongWay.dataset.field = "wrong-way";
    this.standings = el("ol", "standings");
    this.standings.dataset.field = "standings";
    this.root.append(this.standings, panel, this.draft, this.speed, this.countdown, this.wrongWay);
    container.append(this.root);
    setVisible(this.root, false);
  }

  /** Shows the race's series badge at the top of the panel. */
  setSeries(series: SeriesId): void {
    if (this.series?.dataset.series === series) return;
    const tag = seriesTag(series);
    tag.dataset.field = "series";
    if (this.series) this.series.replaceWith(tag);
    else this.panel.prepend(tag);
    this.series = tag;
  }

  show(): void {
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  toggleStandings(): void {
    this.standingsVisible = !this.standingsVisible;
  }

  update(
    data: RaceHudData,
    speed: number,
    raceSeconds: number,
    standings: readonly StandingRow[],
  ): void {
    this.position.textContent = `P${data.position} / ${data.cars}`;
    this.lap.textContent = `${data.lap}/${data.laps}`;
    this.current.textContent = formatLapTime(data.currentLap);
    this.last.textContent = formatLapTime(data.lastLap);
    this.last.classList.toggle("invalid", !data.lastLapValid);
    this.best.textContent = formatLapTime(data.bestLap);
    this.speedValue.textContent = String(speedKmh(speed));
    this.draftFill.style.width = `${Math.round(data.draft * 100)}%`;
    this.draft.classList.toggle("active", data.draft > 0.05);
    const go = data.countdown === 0 && raceSeconds < GO_SECONDS;
    const text = data.countdown > 0 ? String(data.countdown) : go ? "GO!" : "";
    if (text !== this.countdown.textContent) {
      this.countdown.textContent = text;
      // Restart the pop-in for each new digit (skipped with reduced motion, see style.css).
      this.countdown.style.animation = "none";
      void this.countdown.offsetWidth;
      this.countdown.style.animation = "";
    }
    setVisible(this.countdown, data.countdown > 0 || go);
    setVisible(this.wrongWay, data.wrongWay);
    setVisible(this.standings, this.standingsVisible && data.cars > 1);
    if (this.standingsVisible) this.renderStandings(standings);
  }

  private renderStandings(rows: readonly StandingRow[]): void {
    const key = rows.map((r) => `${r.carId}:${r.gap}`).join("|");
    if (key === this.standingsKey) return;
    this.standingsKey = key;
    this.standings.replaceChildren(
      ...rows.map((r) => {
        const li = el("li", r.isPlayer ? "player" : "");
        li.append(
          el("span", "pos", String(r.position)),
          el("span", "car", r.label),
          el("span", "gap", r.gap),
        );
        return li;
      }),
    );
  }
}

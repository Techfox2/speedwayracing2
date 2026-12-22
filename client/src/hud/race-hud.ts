import type { SeriesId, TyreWear } from "@game/shared";
import type { PitHudData, RaceHudData } from "../game/session.js";
import type { StandingRow } from "../game/standings.js";
import type { TimeTrialHud } from "../game/time-trial.js";
import { el, makeMark, seriesTag, setVisible } from "../ui/dom.js";
import { formatLapTime, speedKmh } from "./format.js";

/** "GO!" stays on screen this long after the countdown, s. */
const GO_SECONDS = 1;

/** The four tyres in the order the panel draws them (as seen from above, nose up). */
const TYRES = [
  ["fl", "Front left"],
  ["fr", "Front right"],
  ["rl", "Rear left"],
  ["rr", "Rear right"],
] as const;

/** The pit service as the HUD names it. */
export const PIT_SERVICE_LABELS = { four: "4 tyres", right: "Right side" } as const;

/**
 * Race HUD (plain HTML): position, lap counter, lap times, speed, draft meter, countdown,
 * wrong-way warning, the track-limits banner and penalty (road courses), a compact standings
 * list (L / gamepad Y hides it), the tyre panel (T / gamepad X hides it, prompt 12) and the
 * pit panel (prompt 15): "PIT" with the limiter and the service (R / gamepad RB switches it
 * on ovals), the stop timer, and a gentle "box this lap?" hint near the tyres' cliff.
 */
export class RaceHud {
  private readonly root: HTMLElement;
  /**
   * The messages in the middle (warnings, tips): one column between the side blocks, so two
   * at once stand under each other and never on each other (prompt 22).
   */
  readonly messages: HTMLElement;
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
  private readonly limits: HTMLElement;
  private readonly penalty: HTMLElement;
  private readonly standings: HTMLOListElement;
  private readonly panel: HTMLElement;
  private readonly tyrePanel: HTMLElement;
  private readonly tyreLife: HTMLElement;
  private readonly tyreShapes: Record<keyof TyreWear, HTMLElement>;
  private readonly pitPanel: HTMLElement;
  private readonly pitLimiter: HTMLElement;
  private readonly pitService: HTMLElement;
  private readonly pitTimer: HTMLElement;
  private readonly pitTimerFill: HTMLElement;
  private readonly pitTimerText: HTMLElement;
  private readonly boxHint: HTMLElement;
  /** Time trial (prompt 21 part D): the split against the ghost, and a lap's message. */
  private readonly split: HTMLElement;
  private readonly ttMessage: HTMLElement;
  private series: HTMLElement | undefined;
  private standingsKey = "";
  private tyreKey = "";
  standingsVisible = true;
  tyresVisible = true;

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
    // Shown once the player has a track-limit penalty (road courses).
    this.penalty = row("Penalty", "penalty");
    if (this.penalty.parentElement) setVisible(this.penalty.parentElement, false);
    // Time trial: the gap to the ghost at the latest checkpoint gate.
    this.split = row("Ghost", "split");
    if (this.split.parentElement) setVisible(this.split.parentElement, false);
    this.ttMessage = el("div", "limits-warning tt-message");
    this.ttMessage.dataset.field = "tt-message";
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
    this.limits = el("div", "limits-warning");
    this.limits.dataset.field = "limits";
    this.standings = el("ol", "standings");
    this.standings.dataset.field = "standings";
    // Tyre panel: the four tyres as seen from above, each filled to its remaining life and
    // coloured from gain (fresh) to loss (worn), and the most worn tyre's life in figures.
    this.tyrePanel = el("div", "tyre-panel");
    this.tyrePanel.dataset.field = "tyres";
    const grid = el("div", "tyres");
    grid.setAttribute("aria-hidden", "true");
    const shapes: Partial<Record<keyof TyreWear, HTMLElement>> = {};
    for (const [key, name] of TYRES) {
      const tyre = el("span", `tyre ${key}`);
      tyre.title = name;
      tyre.append(el("span", "life"));
      grid.append(tyre);
      shapes[key] = tyre;
    }
    this.tyreShapes = shapes as Record<keyof TyreWear, HTMLElement>;
    this.tyreLife = el("b", "tyre-life");
    this.tyreLife.dataset.field = "tyre-life";
    this.tyrePanel.append(grid, el("span", "", "Tyres"), this.tyreLife);
    // Pit panel: shown in the pit lane (and with the hint before it).
    this.pitPanel = el("div", "pit-panel");
    this.pitPanel.dataset.field = "pit";
    this.pitLimiter = el("span", "pit-limiter", "Limiter");
    this.pitService = el("span", "pit-service");
    this.pitService.dataset.field = "pit-service";
    this.pitTimer = el("div", "pit-timer");
    this.pitTimer.dataset.field = "pit-timer";
    const timerBar = el("div", "bar");
    this.pitTimerFill = el("div", "fill");
    timerBar.append(this.pitTimerFill);
    this.pitTimerText = el("b", "pit-timer-text");
    this.pitTimer.append(timerBar, this.pitTimerText);
    this.pitPanel.append(
      el("b", "pit-tag", "PIT"),
      this.pitLimiter,
      this.pitService,
      this.pitTimer,
    );
    this.boxHint = el("div", "box-hint");
    this.boxHint.dataset.field = "box-hint";
    this.messages = el("div", "hud-messages");
    this.messages.append(this.wrongWay, this.limits, this.ttMessage);
    this.root.append(
      this.pitPanel,
      this.boxHint,
      this.standings,
      panel,
      this.tyrePanel,
      this.draft,
      this.speed,
      this.countdown,
      this.messages,
    );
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

  toggleTyres(): void {
    this.tyresVisible = !this.tyresVisible;
  }

  update(
    data: RaceHudData,
    speed: number,
    raceSeconds: number,
    standings: readonly StandingRow[],
    /** In a time trial (part D): its line; the position and lap count then read differently. */
    timeTrial?: TimeTrialHud,
  ): void {
    this.position.textContent = timeTrial ? "Time trial" : `P${data.position} / ${data.cars}`;
    this.lap.textContent = timeTrial ? String(data.lap) : `${data.lap}/${data.laps}`;
    this.current.textContent = formatLapTime(data.currentLap);
    this.last.textContent = formatLapTime(data.lastLap);
    this.last.classList.toggle("invalid", !data.lastLapValid);
    this.best.textContent = formatLapTime(timeTrial ? timeTrial.best : data.bestLap);
    this.renderTimeTrial(timeTrial);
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
    // The wrong-way warning matters more: the limits banner waits while it shows.
    const limits = data.wrongWay ? undefined : data.limitsMessage;
    if (limits !== undefined && limits !== this.limits.textContent)
      this.limits.textContent = limits;
    setVisible(this.limits, limits !== undefined);
    if (this.penalty.parentElement) setVisible(this.penalty.parentElement, data.penaltySeconds > 0);
    if (data.penaltySeconds > 0) this.penalty.textContent = `+${data.penaltySeconds} s`;
    setVisible(this.standings, this.standingsVisible && data.cars > 1);
    if (this.standingsVisible) this.renderStandings(standings);
    setVisible(this.tyrePanel, this.tyresVisible);
    if (this.tyresVisible) this.renderTyres(data.tyres, data.tyreCliff);
    this.renderPit(data.pit);
  }

  /** The time trial's split against the ghost and its lap message (hidden in a race). */
  private renderTimeTrial(tt: TimeTrialHud | undefined): void {
    const row = this.split.parentElement;
    const split = tt?.split;
    if (row) setVisible(row, tt !== undefined && tt.ghost !== "none");
    if (tt && tt.ghost === "outdated") {
      this.split.textContent = "Outdated";
      this.split.className = "";
    } else if (split) {
      const sign = split.delta < 0 ? "−" : "+";
      this.split.textContent = `${sign}${Math.abs(split.delta).toFixed(2)}`;
      this.split.className = split.delta < 0 ? "gain" : "loss";
    } else if (tt) {
      this.split.textContent = "—";
      this.split.className = "";
    }
    const message = tt?.message;
    if (message !== undefined && message !== this.ttMessage.textContent)
      this.ttMessage.textContent = message;
    setVisible(this.ttMessage, message !== undefined);
  }

  /** Pit panel and the "box this lap?" hint. */
  private renderPit(pit: PitHudData): void {
    const inLane = pit.available && pit.phase !== "out";
    setVisible(this.pitPanel, inLane);
    const switchable = pit.rightAllowed && pit.phase !== "service" && pit.phase !== "leaving";
    const service = `${PIT_SERVICE_LABELS[pit.service]}${switchable ? " · R" : ""}`;
    if (inLane) {
      setVisible(this.pitLimiter, pit.limiter);
      if (this.pitService.textContent !== service) this.pitService.textContent = service;
      const serving = pit.phase === "service";
      setVisible(this.pitTimer, serving);
      if (serving) {
        const done = pit.serviceTotal > 0 ? 1 - pit.serviceLeft / pit.serviceTotal : 1;
        this.pitTimerFill.style.width = `${Math.round(done * 100)}%`;
        this.pitTimerText.textContent = `${pit.serviceLeft.toFixed(1)} s`;
      }
    }
    setVisible(this.boxHint, pit.boxHint && !inLane);
    if (pit.boxHint) {
      const hint = `Box this lap? Tyres near the cliff · ${PIT_SERVICE_LABELS[pit.service]}${pit.rightAllowed ? " (R)" : ""}`;
      if (this.boxHint.textContent !== hint) this.boxHint.textContent = hint;
    }
  }

  /** Tyre panel: redrawn only when a tyre's whole-per-cent life or the cliff state changes. */
  private renderTyres(wear: TyreWear, cliff: number): void {
    const life = (w: number) => Math.round((1 - w) * 100);
    const worst = Math.max(wear.fl, wear.fr, wear.rl, wear.rr);
    const pastCliff = worst >= cliff;
    const key = `${TYRES.map(([k]) => life(wear[k])).join("|")}|${pastCliff}`;
    if (key === this.tyreKey) return;
    this.tyreKey = key;
    for (const [k, name] of TYRES) {
      const shape = this.tyreShapes[k];
      const percent = life(wear[k]);
      shape.style.setProperty("--life", `${percent}%`);
      shape.title = `${name} ${percent}%`;
    }
    // Never colour alone: past the cliff the figure carries a warning sign.
    this.tyreLife.textContent = `${pastCliff ? "⚠ " : ""}${life(worst)}%`;
    this.tyrePanel.classList.toggle("worn", pastCliff);
  }

  private renderStandings(rows: readonly StandingRow[]): void {
    const key = rows.map((r) => `${r.carId}:${r.gap}`).join("|");
    if (key === this.standingsKey) return;
    this.standingsKey = key;
    this.standings.replaceChildren(
      ...rows.map((r) => {
        const li = el("li", r.isPlayer ? "player" : "");
        const car = el("span", "car", r.label);
        const mark = makeMark(r.make);
        if (mark) car.prepend(mark);
        li.append(el("span", "pos", String(r.position)), car, el("span", "gap", r.gap));
        return li;
      }),
    );
  }
}

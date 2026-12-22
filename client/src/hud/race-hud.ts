import type { SeriesId, TyreWear } from "@game/shared";
import type { PitHudData, RaceHudData } from "../game/session.js";
import type { StandingRow } from "../game/standings.js";
import type { TimeTrialHud } from "../game/time-trial.js";
import { el, makeMark, seriesTag, setVisible } from "../ui/dom.js";
import { formatLapTime, speedKmh } from "./format.js";
import type { Moment } from "./moments.js";

const SVG = "http://www.w3.org/2000/svg";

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

/** Tyre wear matters from this share of the wear at the cliff on; below it only the icon shows. */
const WEAR_MATTERS = 0.55;
/** The last and best lap stay up this long after the line, s. */
const LAP_TIMES_SECONDS = 6;
/** The dial ends a little past the car's own top speed: a draft goes further. */
const DIAL_HEADROOM = 1.1;
/** The dial's arcs: 270° of a circle, open at the bottom; `pathLength` 100 makes them per cent. */
const DIAL_SIZE = 200;

/** Everything the HUD draws in a frame. */
export interface HudFrame {
  readonly race: RaceHudData;
  /** Speed and the car's own top speed, m/s. */
  readonly speed: number;
  readonly topSpeed: number;
  readonly raceSeconds: number;
  readonly standings: readonly StandingRow[];
  /** The callout showing, if any. */
  readonly moment?: Moment | undefined;
  /** In a time trial (prompt 21 part D): its line; position and laps then read differently. */
  readonly timeTrial?: TimeTrialHud | undefined;
}

/** Values the end-to-end tests put over the race's own. */
export type HudOverride = Partial<RaceHudData> & {
  readonly moment?: Moment;
  /** Shows the last and best lap whenever, not only after the line. */
  readonly lapTimes?: boolean;
};

/** An arc of the dial: 270°, from the lower left over the top to the lower right. */
function dialArc(className: string, radius: number): SVGPathElement {
  const at = (degrees: number) => {
    const a = (degrees * Math.PI) / 180;
    const c = DIAL_SIZE / 2;
    return `${(c + radius * Math.cos(a)).toFixed(2)} ${(c + radius * Math.sin(a)).toFixed(2)}`;
  };
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("class", className);
  path.setAttribute("d", `M${at(135)}A${radius} ${radius} 0 1 1 ${at(45)}`);
  path.setAttribute("pathLength", "100");
  return path;
}

/**
 * Race HUD (plain HTML, prompt 22 part E). The two largest things are at the lower corners,
 * next to the car: the **position** plate at the left and the **speed** dial at the right, with
 * the draft as a thin arc around it. Lap and time stand top right, the standings (L / gamepad Y
 * hides them) top left. The rest shows when it matters: last and best lap for a few seconds
 * after the line, the tyres as a small icon until they are worn (T / gamepad X hides them), the
 * pit panel in the pit lane or before it, and one callout at a time for the race's moments.
 * Warnings and tips stand in a column at the top, above the road.
 */
export class RaceHud {
  private readonly root: HTMLElement;
  /**
   * The messages at the top (warnings, tips): one column between the side blocks, so two at
   * once stand under each other and never on each other.
   */
  readonly messages: HTMLElement;
  private readonly position: HTMLElement;
  private readonly lapLabel: HTMLElement;
  private readonly lap: HTMLElement;
  private readonly current: HTMLElement;
  private readonly lapTimes: HTMLElement;
  private readonly last: HTMLElement;
  private readonly best: HTMLElement;
  private readonly dial: HTMLElement;
  private readonly dialFill: SVGPathElement;
  private readonly draftFill: SVGPathElement;
  private readonly speedValue: HTMLElement;
  private readonly draft: HTMLElement;
  private readonly moment: HTMLElement;
  private readonly countdown: HTMLElement;
  private readonly wrongWay: HTMLElement;
  private readonly limits: HTMLElement;
  private readonly penalty: HTMLElement;
  private readonly standings: HTMLOListElement;
  private readonly panel: HTMLElement;
  private readonly tyrePanel: HTMLElement;
  private readonly tyreLabel: HTMLElement;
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
  private shownMoment: Moment | undefined;
  standingsVisible = true;
  tyresVisible = true;

  constructor(container: HTMLElement) {
    this.root = el("div", "race-hud");
    // Lower left: the position, the largest thing on the screen with the speed.
    this.position = el("div", "position-plate");
    this.position.dataset.field = "position";

    // Top right: the lap and its time, then what shows for a while under them.
    const panel = el("div", "hud-panel");
    this.panel = panel;
    const lapRow = el("div", "lap-row");
    this.lapLabel = el("span", "", "Lap");
    this.lap = el("b");
    this.lap.dataset.field = "lap";
    this.current = el("b", "current");
    this.current.dataset.field = "current";
    lapRow.append(this.lapLabel, this.lap);
    panel.append(lapRow, this.current);
    const row = (label: string, field: string, into: HTMLElement) => {
      const r = el("div", "row");
      const value = el("b");
      value.dataset.field = field;
      r.append(el("span", "", label), value);
      into.append(r);
      return value;
    };
    // Shown once the player has a track-limit penalty (road courses).
    this.penalty = row("Penalty", "penalty", panel);
    // Time trial: the gap to the ghost at the latest checkpoint gate.
    this.split = row("Ghost", "split", panel);
    for (const value of [this.penalty, this.split])
      if (value.parentElement) setVisible(value.parentElement, false);
    this.lapTimes = el("div", "hud-panel lap-times");
    this.lapTimes.dataset.field = "lap-times";
    this.last = row("Last", "last", this.lapTimes);
    this.best = row("Best", "best", this.lapTimes);
    this.moment = el("div", "moment");
    this.moment.dataset.field = "moment";
    this.moment.setAttribute("role", "status");
    setVisible(this.moment, false);
    const right = el("div", "hud-right");
    right.append(panel, this.lapTimes, this.moment);

    this.ttMessage = el("div", "limits-warning tt-message");
    this.ttMessage.dataset.field = "tt-message";

    // Lower right: the dial. The speed fills the wide arc, a draft the thin one around it.
    this.dial = el("div", "dial");
    this.dial.dataset.field = "speed";
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${DIAL_SIZE} ${DIAL_SIZE}`);
    svg.setAttribute("aria-hidden", "true");
    this.dialFill = dialArc("dial-fill", 79);
    this.draftFill = dialArc("dial-draft", 92);
    svg.append(dialArc("dial-track", 79), this.dialFill, dialArc("dial-ticks", 79), this.draftFill);
    this.speedValue = el("span", "value");
    this.draft = el("span", "draft-tag", "Draft");
    this.draft.dataset.field = "draft";
    this.dial.append(svg, this.speedValue, el("span", "unit", "km/h"), this.draft);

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
    this.tyreLabel = el("span", "", "Tyres");
    this.tyrePanel.append(grid, this.tyreLabel, this.tyreLife);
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
      this.position,
      right,
      this.tyrePanel,
      this.dial,
      this.countdown,
      this.messages,
    );
    container.append(this.root);
    setVisible(this.root, false);
  }

  /** Shows the race's series badge beside the lap. */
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

  update(frame: HudFrame): void {
    const { race: data, raceSeconds, timeTrial } = frame;
    this.renderPosition(data, timeTrial !== undefined);
    this.lap.textContent = timeTrial ? String(data.lap) : `${data.lap}/${data.laps}`;
    this.current.textContent = formatLapTime(data.currentLap);
    this.renderLapTimes(data, timeTrial);
    this.renderTimeTrial(timeTrial);
    this.renderDial(frame.speed, frame.topSpeed, data.draft);
    this.renderMoment(frame.moment);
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
    if (this.standingsVisible) this.renderStandings(frame.standings);
    setVisible(this.tyrePanel, this.tyresVisible);
    if (this.tyresVisible) this.renderTyres(data.tyres, data.tyreCliff);
    this.renderPit(data.pit);
  }

  private renderPosition(data: RaceHudData, timeTrial: boolean): void {
    const key = timeTrial ? "" : `${data.position}/${data.cars}`;
    if (this.position.dataset.key === key) return;
    this.position.dataset.key = key;
    this.position.classList.toggle("words", timeTrial);
    if (timeTrial) this.position.replaceChildren(el("span", "", "Time trial"));
    else
      this.position.replaceChildren(
        el("b", "place", `P${data.position}`),
        el("span", "of", ` / ${data.cars}`),
      );
  }

  /** Last and best lap: for a few seconds after the line, in a time trial all the time. */
  private renderLapTimes(data: RaceHudData & HudOverride, tt: TimeTrialHud | undefined): void {
    const fresh = data.lastLap !== undefined && data.currentLap < LAP_TIMES_SECONDS;
    setVisible(this.lapTimes, data.lapTimes ?? (tt !== undefined || fresh || data.finished));
    this.last.textContent = formatLapTime(data.lastLap);
    this.last.classList.toggle("invalid", !data.lastLapValid);
    this.best.textContent = formatLapTime(tt ? tt.best : data.bestLap);
  }

  private renderDial(speed: number, topSpeed: number, draft: number): void {
    const kmh = String(speedKmh(speed));
    if (this.speedValue.textContent !== kmh) {
      this.speedValue.textContent = kmh;
      const share = Math.min(1, Math.abs(speed) / (topSpeed * DIAL_HEADROOM));
      this.dialFill.style.strokeDasharray = `${(share * 100).toFixed(1)} 200`;
    }
    const drafting = draft > 0.05;
    this.dial.classList.toggle("drafting", drafting);
    setVisible(this.draft, drafting);
    if (drafting) this.draftFill.style.strokeDasharray = `${Math.round(draft * 100)} 200`;
  }

  private renderMoment(moment: Moment | undefined): void {
    if (moment === this.shownMoment) return;
    this.shownMoment = moment;
    setVisible(this.moment, moment !== undefined);
    if (!moment) return;
    this.moment.dataset.kind = moment.kind;
    // New elements, so each callout plays its way in.
    this.moment.replaceChildren(el("b", "moment-title", moment.title), el("span", "", moment.text));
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
    const matters = worst >= cliff * WEAR_MATTERS;
    const key = `${matters}|${TYRES.map(([k]) => life(wear[k])).join("|")}|${pastCliff}`;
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
    setVisible(this.tyreLabel, matters);
    setVisible(this.tyreLife, matters);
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

import type { RaceHudData } from "../game/session.js";
import { el, setVisible } from "../ui/dom.js";
import { formatLapTime, formatSpeed } from "./format.js";

/** "GO!" stays on screen this long after the countdown, s. */
const GO_SECONDS = 1;

/** Race HUD (plain HTML): lap counter, lap times, speed, countdown and wrong-way warning. */
export class RaceHud {
  private readonly root: HTMLElement;
  private readonly lap: HTMLElement;
  private readonly current: HTMLElement;
  private readonly last: HTMLElement;
  private readonly best: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly countdown: HTMLElement;
  private readonly wrongWay: HTMLElement;

  constructor(container: HTMLElement) {
    this.root = el("div", "race-hud");
    const panel = el("div", "hud-panel");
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
    this.countdown = el("div", "countdown");
    this.countdown.dataset.field = "countdown";
    this.wrongWay = el("div", "wrong-way", "WRONG WAY");
    this.wrongWay.dataset.field = "wrong-way";
    this.root.append(panel, this.speed, this.countdown, this.wrongWay);
    container.append(this.root);
    setVisible(this.root, false);
  }

  show(): void {
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  update(data: RaceHudData, speed: number, raceSeconds: number): void {
    this.lap.textContent = `${data.lap}/${data.laps}`;
    this.current.textContent = formatLapTime(data.currentLap);
    this.last.textContent = formatLapTime(data.lastLap);
    this.last.classList.toggle("invalid", !data.lastLapValid);
    this.best.textContent = formatLapTime(data.bestLap);
    this.speed.textContent = formatSpeed(speed);
    const go = data.countdown === 0 && raceSeconds < GO_SECONDS;
    this.countdown.textContent = data.countdown > 0 ? String(data.countdown) : go ? "GO!" : "";
    setVisible(this.countdown, data.countdown > 0 || go);
    setVisible(this.wrongWay, data.wrongWay);
  }
}

import { formatLapTime, formatSpeed } from "./format.js";

export interface HudData {
  readonly speed: number;
  readonly stepsPerSecond: number;
  readonly framesPerSecond: number;
  readonly lapSeconds: number | undefined;
  readonly lastLapSeconds: number | undefined;
  readonly offTrack: boolean;
  readonly paused: boolean;
}

/** Plain HTML overlay for development: speed, rates and a lap timer. */
export class DebugHud {
  private readonly el: HTMLElement;
  private readonly fields: Record<
    "speed" | "steps" | "fps" | "lap" | "last" | "surface",
    HTMLElement
  >;
  private readonly pauseEl: HTMLElement;

  constructor(container: HTMLElement) {
    this.el = document.createElement("div");
    this.el.className = "debug-hud";
    this.el.innerHTML = `
      <div class="row"><span>Speed</span><b data-field="speed"></b></div>
      <div class="row"><span>Lap</span><b data-field="lap"></b></div>
      <div class="row"><span>Last lap</span><b data-field="last"></b></div>
      <div class="row small"><span>Steps/s</span><b data-field="steps"></b></div>
      <div class="row small"><span>FPS</span><b data-field="fps"></b></div>
      <div class="row small"><span>Surface</span><b data-field="surface"></b></div>
      <div class="hint">W/↑ throttle · S/↓ brake/reverse · A D/← → steer · Esc/P pause</div>`;
    container.appendChild(this.el);
    const field = (name: string) => {
      const found = this.el.querySelector<HTMLElement>(`[data-field="${name}"]`);
      if (!found) throw new Error(`HUD field ${name} missing`);
      return found;
    };
    this.fields = {
      speed: field("speed"),
      steps: field("steps"),
      fps: field("fps"),
      lap: field("lap"),
      last: field("last"),
      surface: field("surface"),
    };
    this.pauseEl = document.createElement("div");
    this.pauseEl.className = "pause-overlay";
    this.pauseEl.textContent = "Paused – press Esc or P to continue";
    container.appendChild(this.pauseEl);
  }

  update(data: HudData): void {
    this.fields.speed.textContent = formatSpeed(data.speed);
    this.fields.steps.textContent = data.stepsPerSecond.toFixed(0);
    this.fields.fps.textContent = data.framesPerSecond.toFixed(0);
    this.fields.lap.textContent = formatLapTime(data.lapSeconds);
    this.fields.last.textContent = formatLapTime(data.lastLapSeconds);
    this.fields.surface.textContent = data.offTrack ? "Grass" : "Track";
    this.pauseEl.style.display = data.paused ? "flex" : "none";
  }
}

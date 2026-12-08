import { el, setVisible } from "../ui/dom.js";
import { formatSpeed } from "./format.js";

export interface DebugData {
  readonly speed: number;
  readonly lateralSpeed: number;
  readonly stepsPerSecond: number;
  readonly framesPerSecond: number;
  readonly offTrack: boolean;
  readonly wallContact: boolean;
  readonly nextCheckpoint: number;
  readonly checkpoints: number;
  /** Seed of the current race (AI behaviour), and the average cost of one race step. */
  readonly seed: number;
  readonly stepMicroseconds: number;
  readonly cars: number;
}

/**
 * Developer overlay, hidden by default; F3 or the gamepad Back/Select button toggles it.
 * Shows the race seed, so a race can be reproduced.
 */
export class DebugHud {
  private readonly root: HTMLElement;
  private readonly fields = new Map<string, HTMLElement>();
  visible = false;

  constructor(container: HTMLElement) {
    this.root = el("div", "debug-hud");
    for (const [name, label] of [
      ["speed", "Speed"],
      ["slide", "Slide"],
      ["steps", "Steps/s"],
      ["fps", "FPS"],
      ["surface", "Surface"],
      ["checkpoint", "Next gate"],
      ["seed", "Seed"],
      ["step", "Step"],
    ] as const) {
      const row = el("div", "row");
      const value = el("b");
      row.append(el("span", "", label), value);
      this.root.append(row);
      value.dataset.debug = name;
      this.fields.set(name, value);
    }
    container.append(this.root);
    setVisible(this.root, false);
  }

  toggle(): void {
    this.visible = !this.visible;
    setVisible(this.root, this.visible);
  }

  update(data: DebugData): void {
    if (!this.visible) return;
    const set = (name: string, text: string) => {
      const f = this.fields.get(name);
      if (f) f.textContent = text;
    };
    set("speed", formatSpeed(data.speed));
    set("slide", `${data.lateralSpeed.toFixed(1)} m/s`);
    set("steps", data.stepsPerSecond.toFixed(0));
    set("fps", data.framesPerSecond.toFixed(0));
    set("surface", data.wallContact ? "Wall" : data.offTrack ? "Grass" : "Track");
    set(
      "checkpoint",
      data.nextCheckpoint >= data.checkpoints
        ? "Line"
        : `${data.nextCheckpoint}/${data.checkpoints - 1}`,
    );
    set("seed", String(data.seed));
    set("step", `${data.stepMicroseconds.toFixed(0)} µs (${data.cars} cars)`);
  }
}

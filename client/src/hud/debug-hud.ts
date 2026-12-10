import type { TyreWear } from "@game/shared";
import { el, setVisible } from "../ui/dom.js";
import { formatSpeed } from "./format.js";

export interface DebugData {
  readonly speed: number;
  readonly lateralSpeed: number;
  /** Front and rear axle slip angles, rad (positive: the axle slides to the car's left). */
  readonly slip: { readonly front: number; readonly rear: number };
  readonly stepsPerSecond: number;
  readonly framesPerSecond: number;
  readonly offTrack: boolean;
  readonly wallContact: boolean;
  /** Wear of each tyre, 0..1, and the grip each axle keeps because of it (prompt 12). */
  readonly tyres: TyreWear;
  readonly tyreGrip: { readonly front: number; readonly rear: number };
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
      ["slip", "Slip F / R"],
      ["wear", "Wear FL FR RL RR"],
      ["tyreGrip", "Tyre grip F / R"],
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
    const deg = (rad: number) => `${((rad * 180) / Math.PI).toFixed(1)}°`;
    set("slip", `${deg(data.slip.front)} / ${deg(data.slip.rear)}`);
    const pct = (share: number) => (share * 100).toFixed(1);
    const t = data.tyres;
    set("wear", `${pct(t.fl)} ${pct(t.fr)} ${pct(t.rl)} ${pct(t.rr)} %`);
    set("tyreGrip", `${pct(data.tyreGrip.front)} / ${pct(data.tyreGrip.rear)} %`);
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

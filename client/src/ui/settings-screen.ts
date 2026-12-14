/**
 * Settings (prompt 18 part C): the four volumes, mute, the graphics preset (moved here from
 * the start screen) and the first-race hints. Every change applies at once and is saved
 * through the platform's storage (./settings.ts; the graphics preset with the race choices).
 * Opened from the start screen and the pause menu. ↑/↓ choose a row, ←/→ change it; Esc or Ⓑ
 * (or Done) close it.
 */
import type { InputAction } from "../input/input-source.js";
import { QUALITY_CHOICES, QUALITY_LABELS, type Quality } from "../render/quality.js";
import { el, setVisible } from "./dom.js";
import type { GameSettings } from "./settings.js";

/** A volume moves in steps of 10%. */
const VOLUME_STEPS = 10;

type VolumeKey = "masterVolume" | "engineVolume" | "effectsVolume" | "musicVolume";

const VOLUME_ROWS: readonly { readonly key: VolumeKey; readonly label: string }[] = [
  { key: "masterVolume", label: "Master volume" },
  { key: "engineVolume", label: "Engines" },
  { key: "effectsVolume", label: "Effects" },
  { key: "musicVolume", label: "Menu music" },
];

/** What the settings screen changes: the settings, and the graphics preset. */
export interface SettingsValues {
  readonly settings: GameSettings;
  readonly quality: Quality;
}

interface Row {
  readonly row: HTMLElement;
  /** ←/→ on this row: −1 or +1. */
  step(direction: number): void;
  /** Enter / Ⓐ on this row: the next choice, round again after the last (volumes: none). */
  cycle(): void;
  render(): void;
}

/** Rounds to the 10% steps (a saved value may sit between them). */
const toStep = (v: number) => Math.round(v * VOLUME_STEPS);

export class SettingsScreen {
  private readonly root: HTMLElement;
  private readonly rows: Row[] = [];
  private readonly done: HTMLButtonElement;
  private values: SettingsValues;
  private focused = 0;
  private onClose: () => void = () => {};

  constructor(
    container: HTMLElement,
    initial: SettingsValues,
    /** Called on every change (apply and save it). */
    private readonly onChange: (values: SettingsValues) => void,
  ) {
    this.values = initial;
    this.root = el("div", "screen menu-screen");
    this.root.dataset.screen = "settings";
    const panel = el("div", "panel wide menu settings");
    panel.append(el("h2", "title", "Settings"));
    for (const { key, label } of VOLUME_ROWS) this.rows.push(this.volumeRow(key, label));
    this.rows.push(
      this.choiceRow(
        "muted",
        "Sound",
        [false, true],
        (v) => (v ? "Muted" : "On"),
        () => this.values.settings.muted,
        (v) => this.change({ settings: { ...this.values.settings, muted: v } }),
      ),
      this.choiceRow(
        "quality",
        "Graphics",
        QUALITY_CHOICES,
        (q) => QUALITY_LABELS[q],
        () => this.values.quality,
        (q) => this.change({ quality: q }),
      ),
      this.choiceRow(
        "hints",
        "First-race hints",
        [true, false],
        (v) => (v ? "Show" : "Off"),
        () => this.values.settings.hints,
        (v) => this.change({ settings: { ...this.values.settings, hints: v } }),
      ),
    );
    for (const [i, r] of this.rows.entries()) {
      r.row.addEventListener("pointerdown", () => this.focus(i));
      panel.append(r.row);
    }
    this.done = el("button", "primary", "Done");
    this.done.type = "button";
    this.done.dataset.action = "close";
    this.done.addEventListener("click", () => this.hide());
    const buttons = el("div", "buttons");
    buttons.append(this.done);
    panel.append(
      buttons,
      el("p", "hint", "↑ ↓ choose · ← → change · Esc / Ⓑ done · M mutes anywhere"),
    );
    this.root.append(panel);
    container.append(this.root);
    this.render();
    setVisible(this.root, false);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** Shows the screen with the current values; `onClose` runs when it closes. */
  openScreen(values: SettingsValues, onClose: () => void): void {
    this.values = values;
    this.onClose = onClose;
    this.focused = 0;
    this.render();
    setVisible(this.root, true);
  }

  /** The values changed elsewhere (the M key while the screen is open). */
  update(values: SettingsValues): void {
    this.values = values;
    this.render();
  }

  hide(): void {
    if (this.root.hidden) return;
    setVisible(this.root, false);
    this.onClose();
  }

  private change(patch: Partial<SettingsValues>): void {
    this.values = { ...this.values, ...patch };
    this.render();
    this.onChange(this.values);
  }

  private volumeRow(key: VolumeKey, label: string): Row {
    const row = el("div", "option-row setting");
    row.dataset.option = key;
    const bar = el("div", "volume-bar");
    bar.setAttribute("role", "slider");
    bar.setAttribute("aria-label", label);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    const value = el("span", "volume-value");
    const set = (steps: number) => {
      const v = Math.max(0, Math.min(VOLUME_STEPS, steps)) / VOLUME_STEPS;
      this.change({ settings: { ...this.values.settings, [key]: v } });
    };
    // Ten blocks: clicking block k sets (k + 1) × 10%; clicking the lit first block alone
    // turns the volume off.
    const blocks = Array.from({ length: VOLUME_STEPS }, (_, k) => {
      const b = el("button", "volume-step");
      b.type = "button";
      b.tabIndex = -1;
      b.setAttribute("aria-hidden", "true");
      b.addEventListener("click", () => {
        const now = toStep(this.values.settings[key]);
        set(k === 0 && now === 1 ? 0 : k + 1);
      });
      return b;
    });
    bar.append(...blocks);
    row.append(el("p", "label setting-label", label), bar, value);
    return {
      row,
      step: (d) => set(toStep(this.values.settings[key]) + d),
      cycle: () => {},
      render: () => {
        const steps = toStep(this.values.settings[key]);
        blocks.forEach((b, k) => {
          b.classList.toggle("on", k < steps);
        });
        value.textContent = `${steps * VOLUME_STEPS}%`;
        bar.setAttribute("aria-valuenow", String(steps * VOLUME_STEPS));
      },
    };
  }

  private choiceRow<T extends string | boolean>(
    name: string,
    label: string,
    values: readonly T[],
    text: (v: T) => string,
    get: () => T,
    set: (v: T) => void,
  ): Row {
    const row = el("div", "option-row setting");
    row.dataset.option = name;
    const group = el("div", "choices setting-choices");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", label);
    const buttons = values.map((v) => {
      const b = el("button", "choice setting-choice", text(v));
      b.type = "button";
      b.setAttribute("role", "radio");
      b.dataset.value = String(v);
      b.addEventListener("click", () => set(v));
      return b;
    });
    group.append(...buttons);
    row.append(el("p", "label setting-label", label), group);
    return {
      row,
      step: (d) => {
        const i = values.indexOf(get());
        const next = values[Math.max(0, Math.min(values.length - 1, i + d))];
        if (next !== undefined && next !== get()) set(next);
      },
      cycle: () => {
        const next = values[(values.indexOf(get()) + 1) % values.length];
        if (next !== undefined) set(next);
      },
      render: () => {
        buttons.forEach((b, i) => {
          const on = values[i] === get();
          b.classList.toggle("selected", on);
          b.setAttribute("aria-checked", String(on));
        });
      },
    };
  }

  private focus(row: number): void {
    // rows.length is the Done button.
    this.focused = Math.max(0, Math.min(this.rows.length, row));
    this.render();
  }

  private render(): void {
    this.rows.forEach((r, i) => {
      r.render();
      r.row.classList.toggle("focused", i === this.focused);
    });
    this.done.classList.toggle("focused", this.focused === this.rows.length);
  }

  handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("back")) {
      this.hide();
      return;
    }
    if (actions.has("up")) this.focus(this.focused - 1);
    if (actions.has("down")) this.focus(this.focused + 1);
    const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
    const row = this.rows[this.focused];
    if (row && step !== 0) row.step(step);
    if (actions.has("confirm")) {
      if (row) row.cycle();
      else this.hide();
    }
  }
}

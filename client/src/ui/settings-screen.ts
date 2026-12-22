/**
 * Settings (prompt 18 part C; tabs since prompt 20 part B). Opened from the start screen and
 * the pause menu. Three tabs:
 *
 * - **General**: the four volumes, mute, the graphics preset (Low, High, Ultra) and the
 *   first-race hints, as before.
 * - **Display** (the PC app only): fullscreen or windowed, the render scale, the frame-rate
 *   cap and vsync (vsync applies at the next launch).
 * - **Controls**: controller vibration, then every keyboard action's two keys and its gamepad
 *   button. Choose a cell and press Enter / Ⓐ (or click it), then press the new key or button;
 *   Esc (or Start) cancels. Conflicts swap (./input/bindings.ts says when a change is refused
 *   instead); the line under the table says what happened. Reset to defaults.
 *
 * Every change applies at once and is saved through the platform's storage (./settings.ts;
 * the graphics preset with the race choices). ↑/↓ choose a row (↑ from the first row reaches
 * the tabs, where ←/→ switch them); ←/→ change a value (or choose a cell on the Controls tab);
 * Esc or Ⓑ (or Done) close the screen.
 */
import { FRAME_CAP_LABELS, FRAME_CAPS } from "../game/frame-cap.js";
import {
  ACTION_LABELS,
  BINDABLE_ACTIONS,
  type BindableAction,
  type Bindings,
  buttonLabel,
  keyLabel,
  keysText,
  type RebindResult,
  rebindButton,
  rebindKey,
  resetBindings,
} from "../input/bindings.js";
import type { InputAction } from "../input/input-source.js";
import type { CapturedPress, RebindCapture } from "../input/rebind-capture.js";
import { QUALITY_CHOICES, QUALITY_LABELS, type Quality } from "../render/quality.js";
import { el, setVisible } from "./dom.js";
import { watchScroll } from "./scroll-more.js";
import { type GameSettings, RENDER_SCALES } from "./settings.js";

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

/** The PC app's window (the Display tab); undefined in a browser, which has no Display tab. */
export interface DisplayControls {
  isFullscreen(): boolean;
  setFullscreen(on: boolean): void;
  vsync(): { readonly now: boolean; readonly next: boolean };
  setVsync(on: boolean): void;
}

export type SettingsTab = "general" | "display" | "controls";

const TAB_LABELS: Readonly<Record<SettingsTab, string>> = {
  general: "General",
  display: "Display",
  controls: "Controls",
};

interface Row {
  readonly row: HTMLElement;
  /** ←/→ on this row: −1 or +1. */
  step(direction: number): void;
  /** Enter / Ⓐ on this row: the next choice, round again after the last (volumes: none). */
  cycle(): void;
  render(focused: boolean): void;
}

/** Rounds to the 10% steps (a saved value may sit between them). */
const toStep = (v: number) => Math.round(v * VOLUME_STEPS);

/** A binding cell: a key slot or the gamepad button. */
type Cell = 0 | 1 | "pad";
const CELLS: readonly Cell[] = [0, 1, "pad"];

/** What the key or button is kept for, when a rebind is refused for it. */
function reservedFor(name: string): string {
  if (name === "Esc" || name === "Start") return "pause";
  return "fullscreen";
}

export class SettingsScreen {
  private readonly root: HTMLElement;
  private readonly tabs: SettingsTab[];
  private readonly tabButtons: HTMLButtonElement[];
  private readonly tabBar: HTMLElement;
  private readonly pages = new Map<SettingsTab, { page: HTMLElement; rows: Row[] }>();
  private readonly done: HTMLButtonElement;
  /** Reset to defaults: shown beside Done on the Controls tab. */
  private resetButton: HTMLButtonElement | undefined;
  private readonly status: HTMLElement;
  private readonly hint: HTMLElement;
  private values: SettingsValues;
  private tab: SettingsTab = "general";
  /** The focused row of the open tab: -1 is the tab bar, rows.length the Done button. */
  private focused = 0;
  private onClose: () => void = () => {};
  /** The binding being changed, while the screen waits for a key or button. */
  private listening: { action: BindableAction; cell: Cell } | undefined;

  constructor(
    container: HTMLElement,
    initial: SettingsValues,
    /** Called on every change (apply and save it). */
    private readonly onChange: (values: SettingsValues) => void,
    private readonly options: {
      /** The PC app's window: shows the Display tab. */
      readonly display?: DisplayControls | undefined;
      /** Where the input sources hand the next press while rebinding. */
      readonly capture?: RebindCapture | undefined;
    } = {},
  ) {
    this.values = initial;
    this.tabs = options.display ? ["general", "display", "controls"] : ["general", "controls"];
    this.root = el("div", "screen menu-screen");
    this.root.dataset.screen = "settings";
    const panel = el("div", "panel wide menu settings");
    panel.append(el("h2", "title", "Settings"));
    this.tabBar = el("div", "tabs");
    this.tabBar.setAttribute("role", "tablist");
    this.tabButtons = this.tabs.map((tab) => {
      const b = el("button", "choice tab", TAB_LABELS[tab]);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.dataset.tab = tab;
      b.addEventListener("click", () => this.showTab(tab));
      return b;
    });
    this.tabBar.append(...this.tabButtons);
    panel.append(this.tabBar);

    this.addPage("general", this.generalRows());
    if (options.display) this.addPage("display", this.displayRows(options.display));
    this.addPage("controls", this.controlRows());
    // The binding table's heading (not a focusable row), under the vibration row.
    const head = el("div", "binding-row binding-head");
    head.setAttribute("aria-hidden", "true");
    for (const text of ["", "Key", "Second key", "Gamepad"])
      head.append(el("span", "binding-cell", text));
    this.pages.get("controls")?.rows[0]?.row.after(head);
    for (const { page } of this.pages.values()) panel.append(page);

    this.status = el("p", "setting-status");
    this.status.setAttribute("role", "status");
    this.done = el("button", "primary", "Done");
    this.done.type = "button";
    this.done.dataset.action = "close";
    this.done.addEventListener("click", () => this.hide());
    const buttons = el("div", "buttons");
    if (this.resetButton) buttons.append(this.resetButton);
    buttons.append(this.done);
    this.hint = el("p", "hint");
    panel.append(this.status, buttons, this.hint);
    this.root.append(panel);
    container.append(this.root);
    watchScroll(this.root);
    this.showTab("general");
    setVisible(this.root, false);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** The tab shown (for tests). */
  get currentTab(): SettingsTab {
    return this.tab;
  }

  /** Shows the screen with the current values on its General tab; `onClose` runs on close. */
  openScreen(values: SettingsValues, onClose: () => void): void {
    this.values = values;
    this.onClose = onClose;
    this.showTab("general");
    setVisible(this.root, true);
  }

  /** The values changed elsewhere (the mute key, fullscreen keys while the screen is open). */
  update(values: SettingsValues): void {
    this.values = values;
    this.render();
  }

  hide(): void {
    if (this.root.hidden) return;
    this.stopListening();
    setVisible(this.root, false);
    this.onClose();
  }

  private get rows(): Row[] {
    return this.pages.get(this.tab)?.rows ?? [];
  }

  private addPage(tab: SettingsTab, rows: Row[]): void {
    const page = el("div", `settings-page settings-${tab}`);
    page.dataset.tab = tab;
    for (const [i, r] of rows.entries()) {
      r.row.addEventListener("pointerdown", () => this.focus(i));
      // Reset to defaults lives in the button row.
      if (r.row !== this.resetButton) page.append(r.row);
    }
    this.pages.set(tab, { page, rows });
  }

  private showTab(tab: SettingsTab): void {
    this.stopListening();
    this.tab = tab;
    this.focused = 0;
    this.status.textContent = "";
    for (const [t, { page }] of this.pages) setVisible(page, t === tab);
    if (this.resetButton) setVisible(this.resetButton, tab === "controls");
    this.tabButtons.forEach((b, i) => {
      const on = this.tabs[i] === tab;
      b.classList.toggle("selected", on);
      b.setAttribute("aria-selected", String(on));
    });
    const mute = keysText(this.values.settings.bindings, "toggleMute");
    this.hint.textContent =
      tab === "controls"
        ? "↑ ↓ ← → choose · Enter / Ⓐ rebind (Esc / Start cancels) · Esc / Ⓑ done"
        : `↑ ↓ choose · ← → change · Esc / Ⓑ done${mute === "—" ? "" : ` · ${mute} mutes anywhere`}`;
    this.render();
  }

  private change(patch: Partial<SettingsValues>): void {
    this.values = { ...this.values, ...patch };
    this.render();
    this.onChange(this.values);
  }

  private changeSettings(patch: Partial<GameSettings>): void {
    this.change({ settings: { ...this.values.settings, ...patch } });
  }

  // --- General ---------------------------------------------------------------------------

  private generalRows(): Row[] {
    return [
      ...VOLUME_ROWS.map(({ key, label }) => this.volumeRow(key, label)),
      this.choiceRow(
        "muted",
        "Sound",
        [false, true],
        (v) => (v ? "Muted" : "On"),
        () => this.values.settings.muted,
        (v) => this.changeSettings({ muted: v }),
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
        (v) => this.changeSettings({ hints: v }),
      ),
    ];
  }

  // --- Display (the PC app) --------------------------------------------------------------

  private displayRows(display: DisplayControls): Row[] {
    const vsync = this.choiceRow(
      "vsync",
      "Vsync",
      [true, false],
      (v) => (v ? "On" : "Off"),
      () => display.vsync().next,
      (v) => {
        display.setVsync(v);
        this.render();
      },
    );
    const note = el("span", "setting-note", "");
    vsync.row.append(note);
    return [
      this.choiceRow(
        "window",
        "Window",
        [true, false],
        (v) => (v ? "Fullscreen" : "Windowed"),
        () => display.isFullscreen(),
        (v) => {
          display.setFullscreen(v);
          this.render();
        },
      ),
      this.choiceRow(
        "renderScale",
        "Render scale",
        RENDER_SCALES,
        (v) => `${Math.round(v * 100)}%`,
        () => this.values.settings.renderScale,
        (v) => this.changeSettings({ renderScale: v }),
      ),
      this.choiceRow(
        "frameCap",
        "Frame rate",
        FRAME_CAPS,
        (v) => FRAME_CAP_LABELS[String(v)] ?? String(v),
        () => this.values.settings.frameCap,
        (v) => this.changeSettings({ frameCap: v }),
      ),
      {
        ...vsync,
        render: (focused) => {
          vsync.render(focused);
          const { now, next } = display.vsync();
          note.textContent = now === next ? "" : "after a restart";
        },
      },
    ];
  }

  // --- Controls --------------------------------------------------------------------------

  private controlRows(): Row[] {
    const rows: Row[] = [
      this.choiceRow(
        "vibration",
        "Vibration",
        [true, false],
        (v) => (v ? "On" : "Off"),
        () => this.values.settings.vibration,
        (v) => this.changeSettings({ vibration: v }),
      ),
    ];
    for (const action of BINDABLE_ACTIONS) rows.push(this.bindingRow(action));
    // Beside Done (the Controls tab only), so the whole tab fits an 800 × 600 window; still
    // the tab's last row for ↑/↓.
    const reset = el("button", "secondary reset-controls", "Reset to defaults");
    reset.type = "button";
    reset.dataset.action = "reset-controls";
    this.resetButton = reset;
    const doReset = () => {
      this.stopListening();
      this.changeSettings({ bindings: resetBindings() });
      this.status.textContent = "Controls reset to the defaults";
    };
    reset.addEventListener("click", doReset);
    rows.push({
      row: reset,
      step: () => {},
      cycle: doReset,
      render: (focused) => reset.classList.toggle("focused", focused),
    });
    return rows;
  }

  private bindingRow(action: BindableAction): Row {
    const row = el("div", "option-row binding-row");
    row.dataset.binding = action;
    row.append(el("span", "binding-cell binding-action", ACTION_LABELS[action]));
    let cell: Cell = 0;
    const buttons = CELLS.map((c) => {
      const b = el("button", "binding-cell binding-key");
      b.type = "button";
      b.dataset.cell = String(c);
      b.addEventListener("click", () => {
        cell = c;
        this.listen(action, c);
      });
      return b;
    });
    row.append(...buttons);
    return {
      row,
      step: (d) => {
        const i = CELLS.indexOf(cell);
        cell = CELLS[Math.max(0, Math.min(CELLS.length - 1, i + d))] ?? cell;
        this.render();
      },
      cycle: () => this.listen(action, cell),
      render: (focused) => {
        const b = this.values.settings.bindings;
        buttons.forEach((btn, i) => {
          const c = CELLS[i] ?? 0;
          const waiting = this.listening?.action === action && this.listening.cell === c;
          btn.textContent = waiting
            ? "…"
            : c === "pad"
              ? buttonLabel(b.buttons[action])
              : keyLabel(b.keys[action][c]);
          btn.classList.toggle("focused", focused && c === cell);
          btn.classList.toggle("listening", waiting);
        });
      },
    };
  }

  private listen(action: BindableAction, cell: Cell): void {
    const capture = this.options.capture;
    if (!capture) return;
    const index = BINDABLE_ACTIONS.indexOf(action);
    // The binding rows follow the vibration row.
    this.focused = index + 1;
    this.listening = { action, cell };
    const label = ACTION_LABELS[action];
    this.status.textContent =
      cell === "pad"
        ? `Press a gamepad button for ${label} · Start or Esc cancels`
        : `Press a key for ${label}${cell === 1 ? " (second key)" : ""} · Esc cancels`;
    capture.listen(cell === "pad" ? "button" : "key", (press) => this.captured(press));
    this.render();
  }

  private stopListening(): void {
    if (!this.listening) return;
    this.listening = undefined;
    this.options.capture?.stop();
  }

  private captured(press: CapturedPress): void {
    const target = this.listening;
    this.listening = undefined;
    if (!target) return;
    if (press.kind === "cancel") {
      this.status.textContent = "";
      this.render();
      return;
    }
    const before = this.values.settings.bindings;
    const { bindings, result } =
      press.kind === "key"
        ? rebindKey(before, target.action, target.cell === "pad" ? 0 : target.cell, press.code)
        : rebindButton(before, target.action, press.button);
    const name = press.kind === "key" ? keyLabel(press.code) : buttonLabel(press.button);
    this.status.textContent = this.describe(result, target.action, name, before, target.cell);
    if (bindings !== before) this.changeSettings({ bindings });
    else this.render();
  }

  /** The line under the table after a rebind. */
  private describe(
    result: RebindResult,
    action: BindableAction,
    name: string,
    before: Bindings,
    cell: Cell,
  ): string {
    const label = ACTION_LABELS[action];
    const old =
      cell === "pad" ? buttonLabel(before.buttons[action]) : keyLabel(before.keys[action][cell]);
    switch (result.kind) {
      case "set":
        return `${label}: ${name}`;
      case "unchanged":
        return `${label}: ${name} (no change)`;
      case "swapped":
        return `${name} was ${ACTION_LABELS[result.other]}'s: swapped, ${ACTION_LABELS[result.other]} now has ${old}`;
      case "moved":
        return `${name} moved from ${ACTION_LABELS[result.other]} to ${label}`;
      case "refused":
        return result.reason === "reserved"
          ? `${name} is kept for ${reservedFor(name)}: choose another`
          : `${name} is the only ${cell === "pad" ? "button" : "key"} for ${ACTION_LABELS[result.other ?? action]}: not changed`;
    }
  }

  // --- Rows ------------------------------------------------------------------------------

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
      this.changeSettings({ [key]: v });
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
      render: (focused) => {
        row.classList.toggle("focused", focused);
        const steps = toStep(this.values.settings[key]);
        blocks.forEach((b, k) => {
          b.classList.toggle("on", k < steps);
        });
        value.textContent = `${steps * VOLUME_STEPS}%`;
        bar.setAttribute("aria-valuenow", String(steps * VOLUME_STEPS));
      },
    };
  }

  private choiceRow<T extends string | boolean | number>(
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
      render: (focused) => {
        row.classList.toggle("focused", focused);
        buttons.forEach((b, i) => {
          const on = values[i] === get();
          b.classList.toggle("selected", on);
          b.setAttribute("aria-checked", String(on));
        });
      },
    };
  }

  private focus(row: number): void {
    // -1 is the tab bar, rows.length the Done button.
    this.focused = Math.max(-1, Math.min(this.rows.length, row));
    this.render();
  }

  private render(): void {
    this.rows.forEach((r, i) => {
      r.render(i === this.focused);
    });
    this.tabBar.classList.toggle("focused", this.focused === -1);
    this.tabButtons.forEach((b, i) => {
      b.classList.toggle("focused", this.focused === -1 && this.tabs[i] === this.tab);
    });
    this.done.classList.toggle("focused", this.focused === this.rows.length);
  }

  handle(actions: ReadonlySet<InputAction>): void {
    // While a rebind waits, the press goes to the capture, never to the menu.
    if (this.listening) return;
    if (actions.has("back")) {
      this.hide();
      return;
    }
    if (actions.has("up")) this.focus(this.focused - 1);
    if (actions.has("down")) this.focus(this.focused + 1);
    const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
    if (this.focused === -1) {
      if (step !== 0) {
        const i = this.tabs.indexOf(this.tab);
        const next = this.tabs[Math.max(0, Math.min(this.tabs.length - 1, i + step))];
        if (next !== undefined && next !== this.tab) {
          this.showTab(next);
          this.focus(-1);
        }
      }
      return;
    }
    const row = this.rows[this.focused];
    if (row && step !== 0) row.step(step);
    if (actions.has("confirm")) {
      if (row) row.cycle();
      else this.hide();
    }
  }
}

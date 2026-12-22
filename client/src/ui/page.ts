/**
 * The page system (prompt 22, docs/art-and-audio/design-language.md "Pages"). Every menu
 * screen is a `Page`: a full-window layer over the live 3D world with its controls marked
 * `data-nav="key"`. The `PageStack` opens pages on top of each other and takes them away
 * again: one way in (`open`), one way back (Esc, Ⓑ or the key bar's Back), a short slanted
 * wipe between two pages, and each page's focus remembered. The page is live from its first
 * frame: no animation ever blocks an input.
 */
import type { GarageKey, Loadout } from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import type { InputDevice } from "../input/last-device.js";
import type { ShotName } from "../render/stage-shots.js";
import { el, setVisible } from "./dom.js";
import { type Box, type Direction, nextInDirection } from "./nav.js";

/** The sounds a page makes (the synthesised menu set, audio.ts). */
export type PageSound = "move" | "confirm" | "back" | "toggle";

/** One prompt of the key bar: what the arrows, confirm or another key do here. */
export interface KeyHint {
  /** Keys on a keyboard, e.g. "Enter". */
  readonly key: string;
  /** Buttons on a gamepad, e.g. "Ⓐ". */
  readonly pad: string;
  /** With a mouse, or undefined to leave the prompt out. */
  readonly mouse?: string;
  readonly text: string;
}

export const HINTS = {
  move: { key: "↑ ↓ ← →", pad: "D-pad", text: "Move" },
  change: { key: "← →", pad: "D-pad", text: "Change" },
  choose: { key: "Enter", pad: "Ⓐ", mouse: "Click", text: "Choose" },
} as const satisfies Record<string, KeyHint>;

export interface PageHost {
  /** Goes back one page. */
  back(): void;
  /** Plays a menu sound. */
  sound(sound: PageSound): void;
  /** The page's focus or prompts changed: the key bar and the stage follow. */
  changed(page: Page): void;
}

/** What the 3D world shows behind a page. */
export type Backdrop =
  /**
   * The player's car in the pit garage, from one of the stage's shots: the car of the last
   * race or `car`, as it is dressed in the garage or with `wear` on top.
   */
  | {
      readonly kind: "stage";
      readonly shot: ShotName;
      readonly car?: GarageKey;
      readonly wear?: Partial<Loadout>;
    }
  /** Cars side by side in the pit garage, one per column of the page. */
  | { readonly kind: "lineUp"; readonly cars: readonly GarageKey[]; readonly focused: number }
  /** The venue of the chosen track, seen by a slow camera. */
  | { readonly kind: "venue" }
  /** The cars on the grid of the chosen track. */
  | { readonly kind: "grid" }
  /** The title's race, from television cameras. */
  | { readonly kind: "attract" }
  /** The race as it stands (paused, or running on behind the results). */
  | { readonly kind: "race" };

const DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"];
const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

export abstract class Page {
  readonly root: HTMLElement;
  /** Set while the page is in a stack. */
  protected host: PageHost | undefined;
  private focusKey: string | undefined;
  /** The last step of the focus: pressing the other way straight after goes back along it. */
  private lastStep: { from: string; to: string; direction: Direction } | undefined;
  private readonly steppers = new WeakMap<HTMLElement, (by: number) => boolean>();

  constructor(readonly name: string) {
    this.root = el("section", `page page-${name}`);
    this.root.dataset.screen = name;
    setVisible(this.root, false);
  }

  /** Called whenever the page comes on top (opened, or returned to). */
  shown(): void {}
  /** Called when the page leaves the top or the stack. */
  gone(): void {}
  /** The key bar's prompts, without Back (always there while there is a way back). */
  hints(): readonly KeyHint[] {
    return [HINTS.move, HINTS.choose];
  }
  /** The 3D picture behind the page; undefined keeps the one that is there. */
  backdrop(): Backdrop | undefined {
    return { kind: "stage", shot: "aside" };
  }
  /** What Back is called here; undefined where there is no way back. */
  backText(): string | undefined {
    return "Back";
  }
  /** Back was pressed. Return true to stay (the page closed something of its own). */
  onBack(): boolean {
    return false;
  }

  /** The page's own actions before the shared ones; return true when one was used. */
  protected act(_actions: ReadonlySet<InputAction>): boolean {
    return false;
  }

  /** The focus moved to `control`. */
  protected onFocus(_control: HTMLElement): void {}

  attach(host: PageHost): void {
    this.host = host;
  }

  /** Every control that can take the focus now, in document order. */
  controls(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>("[data-nav]")].filter(
      (c) => !(c as HTMLButtonElement).disabled && c.getClientRects().length > 0,
    );
  }

  get focused(): HTMLElement | undefined {
    const controls = this.controls();
    return controls.find((c) => c.dataset.nav === this.focusKey) ?? controls[0];
  }

  /** The key (`data-nav`) of the focused control. */
  get focusedKey(): string | undefined {
    return this.focused?.dataset.nav;
  }

  /** Puts the focus on the control `key`, now or once it is on the page. */
  focus(key: string | undefined, quiet = true): void {
    const before = this.focusKey;
    this.focusKey = key;
    this.refresh();
    const now = this.focused;
    if (now && now.dataset.nav !== before) {
      this.onFocus(now);
      if (!quiet) this.host?.sound("move");
      this.host?.changed(this);
    }
  }

  /** Marks the focused control after the page changed its elements. */
  refresh(): void {
    const now = this.focused;
    for (const c of this.root.querySelectorAll<HTMLElement>("[data-nav]"))
      c.classList.toggle("focused", c === now);
  }

  /** Left and right on `control` call `step` (−1, +1); it returns true if anything changed. */
  protected stepper(control: HTMLElement, step: (by: number) => boolean): void {
    this.steppers.set(control, step);
  }

  /** One frame's actions. */
  handle(actions: ReadonlySet<InputAction>): void {
    if (this.act(actions)) return;
    if (actions.has("back")) {
      if (this.onBack()) this.host?.sound("back");
      else if (this.backText() !== undefined) this.host?.back();
      return;
    }
    for (const direction of DIRECTIONS) if (actions.has(direction)) this.move(direction);
    if (actions.has("confirm")) this.focused?.click();
  }

  private move(direction: Direction): void {
    const from = this.focused;
    if (!from) return;
    const step = this.steppers.get(from);
    if (step && (direction === "left" || direction === "right")) {
      if (step(direction === "left" ? -1 : 1)) this.host?.sound("move");
      return;
    }
    const controls = this.controls();
    const last = this.lastStep;
    let next: string | undefined;
    if (
      last?.to === from.dataset.nav &&
      last?.direction === OPPOSITE[direction] &&
      controls.some((c) => c.dataset.nav === last?.from)
    )
      next = last?.from;
    else {
      const boxes: Box[] = controls.map((c) => c.getBoundingClientRect());
      const i = nextInDirection(boxes, controls.indexOf(from), direction);
      next = i === undefined ? undefined : controls[i]?.dataset.nav;
    }
    if (next === undefined) return;
    this.lastStep = { from: from.dataset.nav ?? "", to: next, direction };
    this.focus(next, false);
  }

  /** Each frame while the page is on top (`seconds` since the last). */
  tick(_seconds: number): void {}
}

/** The strip along the bottom: the prompts of the device last used, and Back as a button. */
export class KeyBar {
  readonly root = el("footer", "keybar");
  private device: InputDevice = "keyboard";
  private page: Page | undefined;
  private shown = "";

  constructor(private readonly onBack: () => void) {
    this.root.dataset.field = "keybar";
    setVisible(this.root, false);
  }

  setDevice(device: InputDevice): void {
    this.device = device;
    this.show(this.page);
  }

  show(page: Page | undefined): void {
    this.page = page;
    setVisible(this.root, page !== undefined);
    if (!page) return;
    const { device } = this;
    this.root.dataset.device = device;
    const entries = page.hints().flatMap((h) => {
      const keys = device === "keyboard" ? h.key : device === "gamepad" ? h.pad : h.mouse;
      return keys === undefined ? [] : [{ keys, text: h.text }];
    });
    const back = page.backText();
    const key = `${device}|${entries.map((e) => `${e.keys}:${e.text}`).join("|")}|${back}`;
    if (key === this.shown) return;
    this.shown = key;
    const nodes: HTMLElement[] = entries.map(({ keys, text }) => {
      const item = el("span", "key-hint");
      item.append(...keyCaps(keys), el("span", "key-text", text));
      return item;
    });
    if (back !== undefined) {
      const button = el("button", "key-hint key-back");
      button.type = "button";
      button.dataset.action = "back";
      button.dataset.sound = "none";
      const keys = device === "gamepad" ? "Ⓑ" : device === "mouse" ? "◀" : "Esc";
      button.append(...keyCaps(keys), el("span", "key-text", back));
      button.addEventListener("click", this.onBack);
      nodes.unshift(button);
    }
    this.root.replaceChildren(...nodes);
  }
}

/** "↑ ↓" as two key caps; one word stays one cap. */
function keyCaps(keys: string): HTMLElement[] {
  return keys.split(" ").map((k) => el("kbd", k.length > 1 ? "key-cap word" : "key-cap", k));
}

/** How long a page's wipe lasts, ms (the page itself is live at once). */
const WIPE_MS = 240;

export class PageStack {
  private readonly pages: Page[] = [];
  private readonly known = new Set<Page>();
  readonly keyBar: KeyBar;
  private readonly host: PageHost;
  /** The page on its way out, still drawn behind the wipe. */
  private leaving: { page: Page; timer: ReturnType<typeof setTimeout> } | undefined;

  constructor(
    private readonly container: HTMLElement,
    private readonly options: {
      readonly reducedMotion: () => boolean;
      readonly sound: (sound: PageSound) => void;
      /** The page on top, its focus or its prompts changed. */
      readonly onChange: (page: Page | undefined) => void;
    },
  ) {
    this.keyBar = new KeyBar(() => {
      const page = this.top;
      if (page && !page.onBack()) this.back();
      else options.sound("back");
    });
    this.host = {
      back: () => this.back(),
      sound: options.sound,
      changed: (page) => {
        if (page !== this.top) return;
        this.keyBar.show(page);
        options.onChange(page);
      },
    };
    container.append(this.keyBar.root);
    // The mouse focuses what it moves over, and a click is a press of that control.
    container.addEventListener("pointermove", (e) => this.point(e.target, false));
    container.addEventListener("pointerdown", (e) => this.point(e.target, true));
    // The Tab key and assistive technology move the browser's own focus: the page's follows.
    container.addEventListener("focusin", (e) => this.point(e.target, true));
    container.addEventListener("click", (e) => {
      const control = (e.target as Element | null)?.closest?.<HTMLElement>("button, [data-nav]");
      const sound = control?.dataset.sound ?? "confirm";
      if (control && sound !== "none") options.sound(sound as PageSound);
    });
  }

  private point(target: EventTarget | null, quiet: boolean): void {
    const control = (target as Element | null)?.closest?.<HTMLElement>("[data-nav]");
    const page = this.top;
    if (!control || !page?.root.contains(control)) return;
    if ((control as HTMLButtonElement).disabled || control.classList.contains("focused")) return;
    // A control that opens something as it takes the focus waits for the press.
    if (control.dataset.focus === "press" && !quiet) return;
    page.focus(control.dataset.nav, quiet);
  }

  /** The page on top, which has the input; undefined during a race. */
  get top(): Page | undefined {
    return this.pages[this.pages.length - 1];
  }

  get depth(): number {
    return this.pages.length;
  }

  has(page: Page): boolean {
    return this.pages.includes(page);
  }

  /** Opens a page on top of the others. */
  open(page: Page): void {
    if (this.top === page) return;
    const before = this.top;
    this.pages.push(page);
    this.swap(before, page, "forward");
  }

  /** Opens a page in place of the one on top. */
  replace(page: Page): void {
    const before = this.pages.pop();
    this.pages.push(page);
    this.swap(before, page, "forward");
  }

  /** Back one page; the first page stays. */
  back(): void {
    if (this.pages.length < 2) return;
    const before = this.pages.pop();
    this.options.sound("back");
    this.swap(before, this.top, "back");
  }

  /** The whole stack anew, from the bottom up (none: every page goes). */
  reset(...pages: Page[]): void {
    const before = this.top;
    this.pages.splice(0, this.pages.length, ...pages);
    this.swap(before, this.top, "forward");
  }

  handle(actions: ReadonlySet<InputAction>): void {
    const page = this.top;
    if (!page) return;
    // A page that keeps its own list (Settings) has no controls of ours to sound for it.
    if (!page.root.querySelector("[data-nav]")) {
      if (DIRECTIONS.some((d) => actions.has(d))) this.options.sound("move");
      else if (actions.has("confirm")) this.options.sound("confirm");
    }
    page.handle(actions);
  }

  private swap(before: Page | undefined, after: Page | undefined, way: "forward" | "back"): void {
    this.endWipe();
    if (before !== after) before?.gone();
    if (after) {
      if (!this.known.has(after)) {
        this.known.add(after);
        after.attach(this.host);
      }
      if (after.root.parentElement !== this.container) this.keyBar.root.before(after.root);
      after.root.classList.remove("leaving");
      after.root.inert = false;
      setVisible(after.root, true);
      after.shown();
      after.refresh();
    }
    if (before && before !== after) {
      if (after && !this.options.reducedMotion()) {
        // Both pages are cut along the same slanted edge, which runs across the window.
        this.container.dataset.wipe = way;
        before.root.classList.add("leaving");
        before.root.inert = true;
        after.root.classList.add("entering");
        this.leaving = { page: before, timer: setTimeout(() => this.endWipe(), WIPE_MS) };
      } else setVisible(before.root, false);
    }
    this.keyBar.show(after);
    this.options.onChange(after);
  }

  private endWipe(): void {
    if (!this.leaving) return;
    clearTimeout(this.leaving.timer);
    const { page } = this.leaving;
    this.leaving = undefined;
    page.root.classList.remove("leaving");
    page.root.inert = false;
    if (page !== this.top) setVisible(page.root, false);
    this.top?.root.classList.remove("entering");
    for (const p of this.known) p.root.classList.remove("entering");
    delete this.container.dataset.wipe;
  }
}

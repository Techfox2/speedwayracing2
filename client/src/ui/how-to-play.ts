/**
 * How to play (prompt 18 part C): the controls on keyboard and gamepad, then the race craft
 * (tap steering, drafting, tyre wear, pit stops, track limits) and the championship's points,
 * on four short pages so each fits a 1280 × 720 and an 800 × 600 window without scrolling.
 * Opened from the start screen and the pause menu. ←/→ (or the D-pad) turn the pages; Enter,
 * Esc, Ⓐ or Ⓑ close it.
 */
import {
  FASTEST_LAP_BONUS,
  PIT_SERVICE_SECONDS,
  POINTS_BY_POSITION,
  TRACK_LIMIT_PENALTY_SECONDS,
  TRACK_LIMIT_WARNINGS_PER_PENALTY,
} from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import { el, setVisible } from "./dom.js";

/** One control: what it does, its keys and its gamepad button. */
export interface ControlRow {
  readonly action: string;
  readonly keys: string;
  readonly pad: string;
}

/** The controls page (docs/game-design/controls.md, "Implemented"). */
export const CONTROL_ROWS: readonly ControlRow[] = [
  { action: "Steer (tap to steer)", keys: "A / D or ← / →", pad: "Left stick or D-pad" },
  { action: "Throttle", keys: "W or ↑", pad: "Right trigger" },
  { action: "Brake · reverse", keys: "S or ↓ (hold at a stop)", pad: "Left trigger" },
  { action: "Pit service (ovals)", keys: "R", pad: "RB" },
  { action: "Tyre panel", keys: "T", pad: "Ⓧ" },
  { action: "Standings", keys: "L", pad: "Ⓨ" },
  { action: "Mute", keys: "M", pad: "In Settings" },
  { action: "Pause · menu", keys: "Esc or P", pad: "Start" },
  { action: "Menus", keys: "Arrows · Enter · Esc", pad: "D-pad · Ⓐ · Ⓑ" },
];

/** A text page: a few short sections. */
interface TextPage {
  readonly title: string;
  readonly sections: readonly { readonly heading: string; readonly text: string }[];
}

const points = POINTS_BY_POSITION.join(", ");

/** The race-craft and championship pages; numbers come from the shared rules. */
export const TEXT_PAGES: readonly TextPage[] = [
  {
    title: "Driving",
    sections: [
      {
        heading: "Tap to steer",
        text: "A steering key turns the wheels fully at once. Short taps make small corrections; quick taps hold a line through a turn. Holding a key tightens the line.",
      },
      {
        heading: "Brake and reverse",
        text: "Brake before the turn, not in it. Once stopped, keep holding brake for a moment to reverse (to get off a wall).",
      },
      {
        heading: "Drafting",
        text: "Tuck in close behind a car on a straight: the draft meter fills and you gain speed on it. Pull out to pass.",
      },
      {
        heading: "Track limits",
        text: `On road courses, cutting a corner (the whole car past the kerb on the inside) is a warning. Every ${TRACK_LIMIT_WARNINGS_PER_PENALTY} warnings add ${TRACK_LIMIT_PENALTY_SECONDS} s to your race time.`,
      },
    ],
  },
  {
    title: "Tyres & pits",
    sections: [
      {
        heading: "Tyre wear",
        text: "Tyres wear as you race, more when you slide. The tyre panel (T / Ⓧ) shows each tyre. Past the cliff, grip falls away fast.",
      },
      {
        heading: "Pit stops",
        text: "Drive into the pit lane: the speed limiter and the stop in your box are automatic. When the tyres are nearly worn, the HUD asks “Box this lap?”.",
      },
      {
        heading: "Four tyres or right side",
        text: `A stop changes all four tyres (${PIT_SERVICE_SECONDS.four} s). On ovals R / RB switches to the right side only (${PIT_SERVICE_SECONDS.right} s): the right tyres wear fastest there.`,
      },
    ],
  },
  {
    title: "Championship",
    sections: [
      {
        heading: "The season",
        text: "Five rounds against the same eleven drivers. The standings set the grid after round 1, leader on pole.",
      },
      {
        heading: "Points",
        text: `1st to 12th: ${points}. A did-not-finish scores nothing. Fastest lap: +${FASTEST_LAP_BONUS} if that car finished.`,
      },
      {
        heading: "Retire",
        text: "Pause in a round to retire: you are classified as not finished (no points) and the field races on to the flag.",
      },
    ],
  },
];

const PAGE_TITLES = ["Controls", ...TEXT_PAGES.map((p) => p.title)];

function controlsPage(): HTMLElement {
  const table = el("table", "controls-table");
  const head = el("tr");
  for (const text of ["", "Keyboard", "Gamepad"]) head.append(el("th", "ct-head", text));
  const thead = el("thead");
  thead.append(head);
  const body = el("tbody");
  for (const row of CONTROL_ROWS) {
    const tr = el("tr");
    tr.append(
      el("td", "ct-cell action", row.action),
      el("td", "ct-cell", row.keys),
      el("td", "ct-cell", row.pad),
    );
    body.append(tr);
  }
  table.append(thead, body);
  return table;
}

function textPage(page: TextPage): HTMLElement {
  const box = el("div", "help-text");
  for (const section of page.sections) {
    box.append(el("h3", "help-heading", section.heading), el("p", "", section.text));
  }
  return box;
}

export class HowToPlayScreen {
  private readonly root: HTMLElement;
  private readonly tabs: HTMLButtonElement[];
  private readonly pages: HTMLElement[];
  private readonly close: HTMLButtonElement;
  private page = 0;
  private onClose: () => void = () => {};

  constructor(container: HTMLElement) {
    this.root = el("div", "screen menu-screen");
    this.root.dataset.screen = "how-to-play";
    const panel = el("div", "panel wide menu help");
    const tabs = el("div", "tabs");
    tabs.setAttribute("role", "tablist");
    this.tabs = PAGE_TITLES.map((title, i) => {
      const b = el("button", "choice tab", title);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.dataset.page = String(i);
      b.addEventListener("click", () => this.show(i));
      return b;
    });
    tabs.append(...this.tabs);
    this.pages = [controlsPage(), ...TEXT_PAGES.map(textPage)];
    const body = el("div", "help-page");
    body.append(...this.pages);
    this.close = el("button", "primary focused", "Close");
    this.close.type = "button";
    this.close.dataset.action = "close";
    this.close.addEventListener("click", () => this.hide());
    const row = el("div", "buttons");
    row.append(this.close);
    panel.append(
      el("h2", "title", "How to play"),
      tabs,
      body,
      row,
      el("p", "hint", "← → page · Enter / Esc / Ⓐ / Ⓑ close"),
    );
    this.root.append(panel);
    container.append(this.root);
    this.show(0);
    setVisible(this.root, false);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** Shows the screen on its first page; `onClose` runs when it closes. */
  openScreen(onClose: () => void): void {
    this.onClose = onClose;
    this.show(0);
    setVisible(this.root, true);
  }

  private show(page: number): void {
    this.page = Math.max(0, Math.min(this.pages.length - 1, page));
    this.pages.forEach((p, i) => {
      setVisible(p, i === this.page);
    });
    this.tabs.forEach((t, i) => {
      t.classList.toggle("selected", i === this.page);
      t.setAttribute("aria-selected", String(i === this.page));
    });
  }

  hide(): void {
    if (this.root.hidden) return;
    setVisible(this.root, false);
    this.onClose();
  }

  handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("left")) this.show(this.page - 1);
    if (actions.has("right")) this.show(this.page + 1);
    if (actions.has("confirm") || actions.has("back")) this.hide();
  }
}

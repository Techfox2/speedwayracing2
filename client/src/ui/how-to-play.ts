/**
 * How to play (prompt 18 part C): the controls on keyboard and gamepad, then the race craft
 * (tap steering, drafting, tyre wear, pit stops, track limits) and the championship's points,
 * on four short pages so each fits a 1280 × 720 and an 800 × 600 window without scrolling.
 * Opened from the start screen and the pause menu. ←/→ (or the D-pad) turn the pages; Enter,
 * Esc, Ⓐ or Ⓑ close it. The keys and buttons shown are the player's own (rebinding, prompt 20
 * part B): the pages are rebuilt each time the screen opens.
 */
import {
  FASTEST_LAP_BONUS,
  PIT_SERVICE_SECONDS,
  POINTS_BY_POSITION,
  TRACK_LIMIT_PENALTY_SECONDS,
  TRACK_LIMIT_WARNINGS_PER_PENALTY,
} from "@game/shared";
import {
  type BindableAction,
  type Bindings,
  buttonLabel,
  DEFAULT_BINDINGS,
  keysText,
  steerKeysText,
} from "../input/bindings.js";
import type { InputAction } from "../input/input-source.js";
import { el, setVisible } from "./dom.js";
import { watchScroll } from "./scroll-more.js";

/** One control: what it does, its keys and its gamepad button. */
export interface ControlRow {
  readonly action: string;
  readonly keys: string;
  readonly pad: string;
}

/** A button for the controls page, or where to find the action if it has none. */
function padText(b: Bindings, action: BindableAction, none: string): string {
  const button = b.buttons[action];
  return button === null ? none : buttonLabel(button);
}

/** The steering buttons: the stick always steers, plus the bound D-pad or buttons. */
function steerPadText(b: Bindings): string {
  const { steerLeft: l, steerRight: r } = b.buttons;
  if (l === 14 && r === 15) return "Left stick or D-pad";
  const pair = [l, r]
    .filter((x) => x !== null)
    .map(buttonLabel)
    .join(" / ");
  return pair === "" ? "Left stick" : `Left stick or ${pair}`;
}

/** The controls page under these bindings (docs/game-design/controls.md, "Implemented"). */
export function controlRows(b: Bindings): readonly ControlRow[] {
  const pause = keysText(b, "pause");
  return [
    { action: "Steer (tap to steer)", keys: steerKeysText(b), pad: steerPadText(b) },
    { action: "Throttle", keys: keysText(b, "throttle"), pad: padText(b, "throttle", "—") },
    {
      action: "Brake · reverse",
      keys: `${keysText(b, "brake")} (hold at a stop)`,
      pad: padText(b, "brake", "—"),
    },
    {
      action: "Pit service (ovals)",
      keys: keysText(b, "pitService"),
      pad: padText(b, "pitService", "—"),
    },
    { action: "Tyre panel", keys: keysText(b, "toggleTyres"), pad: padText(b, "toggleTyres", "—") },
    {
      action: "Standings",
      keys: keysText(b, "toggleStandings"),
      pad: padText(b, "toggleStandings", "—"),
    },
    {
      action: "Mute",
      keys: keysText(b, "toggleMute"),
      pad: padText(b, "toggleMute", "In Settings"),
    },
    {
      action: "Pause · menu",
      keys: pause === "—" ? "Esc" : `Esc or ${pause}`,
      pad: b.buttons.pause === null ? "Start" : `Start or ${buttonLabel(b.buttons.pause)}`,
    },
    { action: "Menus", keys: "Arrows · Enter · Esc", pad: "D-pad · Ⓐ · Ⓑ" },
  ];
}

/** The controls page with the default bindings. */
export const CONTROL_ROWS: readonly ControlRow[] = controlRows(DEFAULT_BINDINGS);

/** A text page: a few short sections. */
interface TextPage {
  readonly title: string;
  readonly sections: readonly { readonly heading: string; readonly text: string }[];
}

const points = POINTS_BY_POSITION.join(", ");

/** The race-craft and championship pages; numbers come from the shared rules, keys from `b`. */
export function textPages(b: Bindings): readonly TextPage[] {
  const tyres = [keysText(b, "toggleTyres"), padText(b, "toggleTyres", "")]
    .filter((t) => t !== "" && t !== "—")
    .join(" / ");
  const pit = [keysText(b, "pitService"), padText(b, "pitService", "")]
    .filter((t) => t !== "" && t !== "—")
    .join(" / ");
  return [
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
          text: `Tyres wear as you race, more when you slide. The tyre panel${tyres === "" ? "" : ` (${tyres})`} shows each tyre. Past the cliff, grip falls away fast.`,
        },
        {
          heading: "Pit stops",
          text: "Drive into the pit lane: the speed limiter and the stop in your box are automatic. When the tyres are nearly worn, the HUD asks “Box this lap?”.",
        },
        {
          heading: "Four tyres or right side",
          text: `A stop changes all four tyres (${PIT_SERVICE_SECONDS.four} s). On ovals ${pit === "" ? "pit service (Controls)" : pit} switches to the right side only (${PIT_SERVICE_SECONDS.right} s): the right tyres wear fastest there.`,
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
}

/** The text pages with the default bindings. */
export const TEXT_PAGES: readonly TextPage[] = textPages(DEFAULT_BINDINGS);

const PAGE_TITLES = ["Controls", ...TEXT_PAGES.map((p) => p.title)];

function controlsPage(rows: readonly ControlRow[]): HTMLElement {
  const table = el("table", "controls-table");
  const head = el("tr");
  for (const text of ["", "Keyboard", "Gamepad"]) head.append(el("th", "ct-head", text));
  const thead = el("thead");
  thead.append(head);
  const body = el("tbody");
  for (const row of rows) {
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
  private readonly body: HTMLElement;
  private pages: HTMLElement[] = [];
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
    this.body = el("div", "help-page");
    this.fill(DEFAULT_BINDINGS);
    this.close = el("button", "primary focused", "Close");
    this.close.type = "button";
    this.close.dataset.action = "close";
    this.close.addEventListener("click", () => this.hide());
    const row = el("div", "buttons");
    row.append(this.close);
    panel.append(
      el("h2", "title", "How to play"),
      tabs,
      this.body,
      row,
      el("p", "hint", "← → page · Enter / Esc / Ⓐ / Ⓑ close"),
    );
    this.root.append(panel);
    container.append(this.root);
    watchScroll(this.root);
    this.show(0);
    setVisible(this.root, false);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** Shows the screen on its first page with these bindings; `onClose` runs when it closes. */
  openScreen(onClose: () => void, bindings: Bindings = DEFAULT_BINDINGS): void {
    this.onClose = onClose;
    this.fill(bindings);
    this.show(0);
    setVisible(this.root, true);
  }

  private fill(bindings: Bindings): void {
    this.pages = [controlsPage(controlRows(bindings)), ...textPages(bindings).map(textPage)];
    this.body.replaceChildren(...this.pages);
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

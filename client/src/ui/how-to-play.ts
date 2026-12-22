/**
 * How to play (prompt 18 part C, prompt 22): the controls as key caps, then the race craft (tap
 * steering, drafting, tyre wear, pit stops, track limits) and the championship's points, each
 * with a small picture that tells it at a glance and a line or two under it. Four short pages.
 * Opened from the main menu and the pause menu. ←/→ (or the D-pad) turn the pages; Enter,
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
import { type HelpPicture, helpPicture } from "./help-art.js";
import { HINTS, type KeyHint, Page } from "./page.js";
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
  readonly sections: readonly {
    readonly heading: string;
    readonly picture: HelpPicture;
    readonly text: string;
  }[];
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
          picture: "steer",
          text: "A steering key turns the wheels fully at once. Short taps make small corrections; quick taps hold a line through a turn. Holding a key tightens the line.",
        },
        {
          heading: "Brake and reverse",
          picture: "brake",
          text: "Brake before the turn, not in it. Once stopped, keep holding brake for a moment to reverse (to get off a wall).",
        },
        {
          heading: "Drafting",
          picture: "draft",
          text: "Tuck in close behind a car on a straight: the draft lights up on your speed dial and you gain speed on it. Pull out to pass.",
        },
        {
          heading: "Track limits",
          picture: "limits",
          text: `On road courses, cutting a corner (the whole car past the kerb on the inside) is a warning. Every ${TRACK_LIMIT_WARNINGS_PER_PENALTY} warnings add ${TRACK_LIMIT_PENALTY_SECONDS} s to your race time.`,
        },
      ],
    },
    {
      title: "Tyres & pits",
      sections: [
        {
          heading: "Tyre wear",
          picture: "wear",
          text: `Tyres wear as you race, more when you slide. The tyre panel${tyres === "" ? "" : ` (${tyres})`} shows each tyre. Past the cliff, grip falls away fast.`,
        },
        {
          heading: "Pit stops",
          picture: "pit",
          text: "Drive into the pit lane: the speed limiter and the stop in your box are automatic. When the tyres are nearly worn, the HUD asks “Box this lap?”.",
        },
        {
          heading: "Four tyres or right side",
          picture: "service",
          text: `A stop changes all four tyres (${PIT_SERVICE_SECONDS.four} s). On ovals ${pit === "" ? "pit service (Controls)" : pit} switches to the right side only (${PIT_SERVICE_SECONDS.right} s): the right tyres wear fastest there.`,
        },
      ],
    },
    {
      title: "Championship",
      sections: [
        {
          heading: "The season",
          picture: "season",
          text: "Five rounds against the same eleven drivers. The standings set the grid after round 1, leader on pole.",
        },
        {
          heading: "Points",
          picture: "points",
          text: `1st to 12th: ${points}. A did-not-finish scores nothing. Fastest lap: +${FASTEST_LAP_BONUS} if that car finished.`,
        },
        {
          heading: "Retire",
          picture: "retire",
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
    tr.append(el("td", "ct-cell action", row.action), keyCell(row.keys), keyCell(row.pad));
    body.append(tr);
  }
  table.append(thead, body);
  return table;
}

function textPage(page: TextPage): HTMLElement {
  const box = el("div", "help-cards");
  for (const section of page.sections) {
    const card = el("section", "help-card");
    const text = el("div", "help-text");
    text.append(el("h3", "help-heading", section.heading), el("p", "", section.text));
    card.append(helpPicture(section.picture), text);
    box.append(card);
  }
  return box;
}

/** "A or ←" as key caps; words between keys stay words. */
function keyCell(keys: string): HTMLElement {
  const cell = el("td", "ct-cell");
  for (const part of keys.split(/( or | \/ | · |, | \(.*\)$)/)) {
    if (part === "") continue;
    const isKey = !/^( or | \/ | · |, | \(.*\)|—|In Settings)$/.test(part);
    cell.append(el("span", isKey ? "help-key" : "help-word", part));
  }
  return cell;
}

export class HowToPlayScreen extends Page {
  private readonly tabs: HTMLButtonElement[];
  private readonly body: HTMLElement;
  private pages: HTMLElement[] = [];
  private page = 0;

  constructor() {
    super("how-to-play");
    this.root.classList.add("sheet", "sheet-wide");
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
    panel.append(el("h2", "title", "How to play"), tabs, this.body);
    this.root.append(panel);
    watchScroll(panel);
    this.show(0);
  }

  /** Rebuilds the pages for these bindings and turns to the first. */
  prepare(bindings: Bindings = DEFAULT_BINDINGS): void {
    this.fill(bindings);
    this.show(0);
  }

  override hints(): readonly KeyHint[] {
    return [{ ...HINTS.change, text: "Turn the page" }];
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

  override handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("left")) this.show(this.page - 1);
    if (actions.has("right")) this.show(this.page + 1);
    if (actions.has("confirm") || actions.has("back")) this.host?.back();
  }
}

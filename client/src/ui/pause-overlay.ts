import type { InputAction } from "../input/input-source.js";
import { el, setVisible } from "./dom.js";
import { watchScroll } from "./scroll-more.js";

/** What the pause menu can do (main.ts carries them out). */
export interface PauseActions {
  resume(): void;
  howToPlay(): void;
  settings(): void;
  /** Retire from the championship round (prompt 18 part C, #61): a DNF. */
  retire(): void;
  /** End the time trial (prompt 21 part D): its results; nothing is lost, so no question. */
  endSession(): void;
}

type Item = "resume" | "howToPlay" | "settings" | "retire" | "endSession";

const LABELS: Readonly<Record<Item, string>> = {
  resume: "Resume",
  howToPlay: "How to play",
  settings: "Settings",
  retire: "Retire",
  endSession: "End time trial",
};

/**
 * The pause menu (prompt 18 part C; before, a plain "Paused" panel): resume, how to play,
 * settings and, in a championship round, retire, which asks once more before it counts.
 * ↑/↓ choose, Enter / Ⓐ select, Ⓑ resumes (or backs out of the retire question); Esc, P and
 * Start resume (main.ts).
 */
export class PauseOverlay {
  private readonly root: HTMLElement;
  private readonly reason: HTMLElement;
  private readonly menu: HTMLElement;
  private readonly buttons: ReadonlyMap<Item, HTMLButtonElement>;
  private readonly question: HTMLElement;
  private readonly answers: readonly HTMLButtonElement[];
  private items: Item[] = [];
  private focused = 0;
  private asking = false;
  /** In the retire question: 0 = keep racing, 1 = retire. */
  private answer = 0;

  constructor(
    container: HTMLElement,
    private readonly actions: PauseActions,
  ) {
    this.root = el("div", "pause-overlay");
    this.root.dataset.screen = "pause";
    const box = el("div", "panel pause");
    this.reason = el("p", "reason");
    this.menu = el("div", "menu-list");
    const buttons = new Map<Item, HTMLButtonElement>();
    for (const item of Object.keys(LABELS) as Item[]) {
      const b = el("button", item === "resume" ? "primary" : "secondary", LABELS[item]);
      b.type = "button";
      b.dataset.action = item;
      b.addEventListener("click", () => this.select(item));
      buttons.set(item, b);
      this.menu.append(b);
    }
    this.buttons = buttons;
    // The retire question (#61): a second step, so a stray Enter never ends a round.
    this.question = el("div", "retire-question");
    this.question.dataset.field = "retire-question";
    const keep = el("button", "secondary", "Keep racing");
    keep.type = "button";
    keep.dataset.action = "keep-racing";
    keep.addEventListener("click", () => this.ask(false));
    const retire = el("button", "primary", "Retire");
    retire.type = "button";
    retire.dataset.action = "confirm-retire";
    retire.addEventListener("click", () => this.actions.retire());
    this.answers = [keep, retire];
    const answers = el("div", "buttons");
    answers.append(keep, retire);
    this.question.append(
      el(
        "p",
        "",
        "Retire from this round? You are classified as not finished (no points) and the field races on to the flag.",
      ),
      answers,
    );
    box.append(
      el("h2", "title", "Paused"),
      this.reason,
      this.menu,
      this.question,
      el("p", "hint", "↑ ↓ choose · Enter / Ⓐ select · Esc / P / Start to continue"),
    );
    this.root.append(box);
    container.append(this.root);
    watchScroll(this.root);
    setVisible(this.root, false);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  /**
   * Opens the menu on "Resume". `retire`: a championship round (the retire item shows);
   * `endSession`: a time trial (its end item shows).
   */
  show(reason?: string, options: { retire?: boolean; endSession?: boolean } = {}): void {
    this.reason.textContent = reason ?? "";
    setVisible(this.reason, reason !== undefined);
    this.items = [
      "resume",
      "howToPlay",
      "settings",
      ...(options.retire ? ["retire" as const] : []),
      ...(options.endSession ? ["endSession" as const] : []),
    ];
    for (const [item, b] of this.buttons) setVisible(b, this.items.includes(item));
    this.focused = 0;
    this.ask(false);
    setVisible(this.root, true);
  }

  /** Shows the menu again as it was (after how to play or settings closed). */
  reveal(): void {
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  private select(item: Item): void {
    if (item === "retire") this.ask(true);
    else this.actions[item]();
  }

  private ask(on: boolean): void {
    this.asking = on;
    this.answer = 0;
    setVisible(this.question, on);
    setVisible(this.menu, !on);
    this.render();
  }

  private render(): void {
    this.items.forEach((item, i) => {
      this.buttons.get(item)?.classList.toggle("focused", !this.asking && i === this.focused);
    });
    this.answers.forEach((b, i) => {
      b.classList.toggle("focused", this.asking && i === this.answer);
    });
  }

  /** Menu input while paused (main.ts handles pause / resume itself). */
  handle(actions: ReadonlySet<InputAction>): void {
    if (this.asking) {
      if (actions.has("back")) {
        this.ask(false);
        return;
      }
      const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
      if (step !== 0) {
        this.answer = Math.max(0, Math.min(1, this.answer + step));
        this.render();
      }
      if (actions.has("confirm")) this.answers[this.answer]?.click();
      return;
    }
    if (actions.has("back")) {
      this.actions.resume();
      return;
    }
    const step = (actions.has("down") ? 1 : 0) - (actions.has("up") ? 1 : 0);
    if (step !== 0) {
      this.focused = Math.max(0, Math.min(this.items.length - 1, this.focused + step));
      this.render();
    }
    const item = this.items[this.focused];
    if (actions.has("confirm") && item) this.select(item);
  }
}

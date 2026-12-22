/**
 * The pause menu (prompt 22; before, a panel over the race): the frozen race fills the screen
 * and the items stand in a slanted column at the left. Resume, how to play, settings and, in a
 * championship round, retire, which asks once more before it counts; in a time trial, its end.
 * Esc and Ⓑ resume (or back out of the retire question); P and Start resume too (main.ts).
 */
import { el, setVisible } from "./dom.js";
import { type Backdrop, Page } from "./page.js";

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

function item(action: string, text: string, i: number, onClick: () => void): HTMLButtonElement {
  const b = el("button", "item");
  b.type = "button";
  b.dataset.nav = action;
  b.dataset.action = action;
  b.style.setProperty("--i", String(i));
  b.append(el("span", "item-text", text));
  b.addEventListener("click", onClick);
  return b;
}

export class PauseOverlay extends Page {
  private readonly state = el("p", "pause-state");
  private readonly reason = el("p", "pause-state reason");
  private readonly menu = el("nav", "menu-column pause-column");
  private readonly buttons = new Map<Item, HTMLButtonElement>();
  private readonly question = el("div", "menu-column pause-column retire-question");
  private asking = false;

  constructor(private readonly actions: PauseActions) {
    super("pause");
    for (const name of Object.keys(LABELS) as Item[]) {
      const b = item(name, LABELS[name], this.buttons.size, () => {
        if (name === "retire") this.ask(true);
        else this.actions[name]();
      });
      this.buttons.set(name, b);
      this.menu.append(b);
    }
    // The retire question (#61): a second step, so a stray Enter never ends a round.
    this.question.dataset.field = "retire-question";
    this.question.append(
      el(
        "p",
        "pause-state",
        "Retire from this round? You are classified as not finished (no points) and the field races on to the flag.",
      ),
      item("keep-racing", "Keep racing", 1, () => this.ask(false)),
      item("confirm-retire", "Retire", 2, () => this.actions.retire()),
    );
    const head = el("div", "pause-head");
    this.state.dataset.field = "pause-state";
    head.append(el("h2", "pause-title", "Paused"), this.reason, this.state);
    this.root.append(head, this.menu, this.question);
  }

  override backdrop(): Backdrop {
    return { kind: "race" };
  }

  override backText(): string {
    return "Resume";
  }

  override onBack(): boolean {
    if (this.asking) this.ask(false);
    else this.actions.resume();
    return true;
  }

  /**
   * Sets the menu to "Resume". `state`: where the race stands, in one line; `reason`: why it
   * paused by itself; `retire`: a championship round; `endSession`: a time trial.
   */
  prepare(
    state: string,
    reason?: string,
    options: { retire?: boolean; endSession?: boolean } = {},
  ): void {
    this.state.textContent = state;
    this.reason.textContent = reason ?? "";
    setVisible(this.reason, reason !== undefined);
    for (const [name, b] of this.buttons) {
      setVisible(
        b,
        name === "retire"
          ? options.retire === true
          : name === "endSession"
            ? options.endSession === true
            : true,
      );
    }
    this.ask(false);
    this.focus("resume");
  }

  private ask(on: boolean): void {
    const was = this.asking;
    this.asking = on;
    setVisible(this.question, on);
    setVisible(this.menu, !on);
    if (on) this.focus("keep-racing");
    else if (was) this.focus("retire");
  }
}

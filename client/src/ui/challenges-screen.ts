/**
 * Challenges (prompt 21 part C): today's three daily and this week's three weekly
 * challenges, with the progress made and a tick on each one done. Opened from the start
 * screen's Challenges button (which shows how many are done). The rules, the pool and the
 * picking by date are in @game/shared (`challenges.ts`). Enter, Esc, Ⓐ or Ⓑ close it.
 */
import {
  type ChallengeProgress,
  type ChallengeState,
  challengeDef,
  challengeXp,
} from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import { el } from "./dom.js";
import { Page } from "./page.js";
import { watchScroll } from "./scroll-more.js";

/** "12 / 20 km", "2 / 3", or "Done". */
export function progressText(p: ChallengeProgress): string {
  const def = challengeDef(p.id);
  if (def === undefined) return "";
  if (p.done) return "Done";
  const unit = def.unit === undefined ? "" : ` ${def.unit}`;
  return `${Math.floor(p.progress * 10) / 10} / ${def.target}${unit}`;
}

/** Challenges done of the six (for the start screen's button). */
export function challengesDone(state: ChallengeState): number {
  return [...state.daily, ...state.weekly].filter((p) => p.done).length;
}

export class ChallengesScreen extends Page {
  private readonly lists: { daily: HTMLElement; weekly: HTMLElement };

  constructor() {
    super("challenges");
    this.root.classList.add("sheet");
    const panel = el("div", "panel wide menu challenges");
    const daily = el("ul", "challenge-list");
    daily.dataset.field = "daily";
    const weekly = el("ul", "challenge-list");
    weekly.dataset.field = "weekly";
    this.lists = { daily, weekly };
    const close = el("button", "primary focused", "Close");
    close.type = "button";
    close.dataset.action = "close";
    close.addEventListener("click", () => this.host?.back());
    const row = el("div", "buttons");
    row.append(close);
    panel.append(
      el("h2", "", "Challenges"),
      el("p", "label", "Today · new at midnight"),
      daily,
      el("p", "label", "This week · new on Monday"),
      weekly,
      row,
    );
    this.root.append(panel);
    watchScroll(panel);
  }

  /** Shows the challenges of `state` (already brought to today). */
  update(state: ChallengeState): void {
    const fill = (list: HTMLElement, items: readonly ChallengeProgress[]) => {
      list.replaceChildren(
        ...items.map((p) => {
          const def = challengeDef(p.id);
          const li = el("li", p.done ? "challenge done" : "challenge");
          li.dataset.challenge = p.id;
          const tick = el("span", "challenge-tick", p.done ? "✓" : "");
          tick.setAttribute("aria-hidden", "true");
          const text = el("span", "challenge-text", def?.text ?? p.id);
          const xp = def ? `+${challengeXp(def.period)} XP` : "";
          const status = el("span", "challenge-progress", `${progressText(p)} · ${xp}`);
          status.dataset.field = "challenge-progress";
          li.append(tick, text, status);
          li.setAttribute("aria-label", `${def?.text ?? p.id}: ${progressText(p)}`);
          return li;
        }),
      );
    };
    fill(this.lists.daily, state.daily);
    fill(this.lists.weekly, state.weekly);
  }

  override handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("confirm") || actions.has("back")) this.host?.back();
  }
}

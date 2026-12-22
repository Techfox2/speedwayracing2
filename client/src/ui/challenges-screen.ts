/**
 * Challenges (prompt 21 part C, redesigned in prompt 22): today's three daily and this week's
 * three weekly challenges as six cards over the player's car, each with its bar, its reward and
 * a clear "done". The rules, the pool and the picking by date are in @game/shared
 * (`challenges.ts`).
 */
import {
  type ChallengeProgress,
  type ChallengeState,
  challengeDef,
  challengeXp,
} from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import { el } from "./dom.js";
import { type Backdrop, type KeyHint, Page } from "./page.js";
import { formatXp } from "./xp-panel.js";

/** "12 / 20 km", "2 / 3", or "Done". */
export function progressText(p: ChallengeProgress): string {
  const def = challengeDef(p.id);
  if (def === undefined) return "";
  if (p.done) return "Done";
  const unit = def.unit === undefined ? "" : ` ${def.unit}`;
  return `${Math.floor(p.progress * 10) / 10} / ${def.target}${unit}`;
}

/** Challenges done of the six (for the main menu's line). */
export function challengesDone(state: ChallengeState): number {
  return [...state.daily, ...state.weekly].filter((p) => p.done).length;
}

function card(p: ChallengeProgress): HTMLElement {
  const def = challengeDef(p.id);
  const li = el("li", p.done ? "challenge done" : "challenge");
  li.dataset.challenge = p.id;
  const share = p.done ? 1 : Math.min(1, p.progress / (def?.target ?? 1));
  const bar = el("span", "challenge-bar");
  const fill = el("span", "challenge-fill");
  fill.style.width = `${Math.round(share * 100)}%`;
  bar.append(fill);
  const status = el("span", "challenge-progress", p.done ? "✓ Done" : progressText(p));
  status.dataset.field = "challenge-progress";
  const foot = el("span", "challenge-foot");
  foot.append(status);
  if (def) foot.append(el("b", "challenge-reward", `${formatXp(challengeXp(def.period))}\u00a0XP`));
  li.append(el("span", "challenge-text", def?.text ?? p.id), bar, foot);
  return li;
}

export class ChallengesScreen extends Page {
  private readonly lists: { daily: HTMLElement; weekly: HTMLElement };

  constructor() {
    super("challenges");
    const row = (field: "daily" | "weekly", title: string, note: string) => {
      const box = el("section", "challenge-row");
      const heading = el("h3", "challenge-heading", title);
      heading.append(" ", el("span", "challenge-note", note));
      const list = el("ul", "challenge-list");
      list.dataset.field = field;
      box.append(heading, list);
      return { box, list };
    };
    const daily = row("daily", "Today", "new at midnight");
    const weekly = row("weekly", "This week", "new on Monday");
    this.lists = { daily: daily.list, weekly: weekly.list };
    const board = el("div", "challenge-board");
    board.append(daily.box, weekly.box);
    this.root.append(el("h2", "page-heading", "Challenges"), board);
  }

  override backdrop(): Backdrop {
    return { kind: "stage", shot: "season" };
  }

  override hints(): readonly KeyHint[] {
    return [];
  }

  /** Shows the challenges of `state` (already brought to today). */
  update(state: ChallengeState): void {
    this.lists.daily.replaceChildren(...state.daily.map(card));
    this.lists.weekly.replaceChildren(...state.weekly.map(card));
  }

  override handle(actions: ReadonlySet<InputAction>): void {
    if (actions.has("confirm") || actions.has("back")) this.host?.back();
  }
}

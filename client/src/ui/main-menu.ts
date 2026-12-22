/**
 * The main menu (prompt 22): the player's car is the picture; five large items stand in a
 * slanted column at the left, the small links and the player card in two other corners. The
 * focused item picks the camera's angle and shows one line about itself.
 */
import { GAME_NAME } from "@game/shared";
import type { ShotName } from "../render/stage-shots.js";
import { el, setVisible } from "./dom.js";
import { gameLogo } from "./logo.js";
import { type Backdrop, Page } from "./page.js";

export type MenuItem = "race" | "championship" | "timeTrial" | "garage" | "challenges";
export type MenuLink = "settings" | "howToPlay" | "about" | "quit";

const ITEMS: readonly (readonly [MenuItem, string])[] = [
  ["race", "Race"],
  ["championship", "Championship"],
  ["timeTrial", "Time trial"],
  ["garage", "Garage"],
  ["challenges", "Challenges"],
];

const LINKS: readonly (readonly [MenuLink, string])[] = [
  ["settings", "Settings"],
  ["howToPlay", "How to play"],
  ["about", "About"],
  ["quit", "Quit"],
];

export interface MainMenuOptions {
  readonly onItem: (item: MenuItem) => void;
  readonly onLink: (link: MenuLink) => void;
  /** The one line under the column for an item, as things stand now. */
  readonly line: (item: MenuItem) => string;
  /** The PC app only (prompt 20): a browser shows no Quit. */
  readonly quit: boolean;
  /** The player card (prompt 21), in the top right corner. */
  readonly card: HTMLElement;
}

export class MainMenu extends Page {
  private readonly line: HTMLElement;

  constructor(private readonly options: MainMenuOptions) {
    super("menu");
    const column = el("nav", "menu-column");
    ITEMS.forEach(([item, text], i) => {
      const b = el("button", "item");
      b.type = "button";
      b.dataset.nav = item;
      b.dataset.action = item;
      b.style.setProperty("--i", String(i));
      b.append(el("span", "item-text", text));
      b.addEventListener("click", () => options.onItem(item));
      column.append(b);
    });
    this.line = el("p", "menu-line");
    this.line.dataset.field = "menu-line";
    this.line.setAttribute("role", "status");
    this.line.style.setProperty("--i", String(ITEMS.length));
    column.append(this.line);
    const links = el("nav", "menu-links");
    for (const [link, text] of LINKS) {
      if (link === "quit" && !options.quit) continue;
      const b = el("button", "small-item");
      b.type = "button";
      b.dataset.nav = link;
      b.dataset.action = link;
      b.append(el("span", "item-text", text));
      b.addEventListener("click", () => options.onLink(link));
      links.append(b);
    }
    const card = el("div", "menu-card");
    card.append(options.card);
    this.root.append(gameLogo(GAME_NAME), column, links, card);
  }

  override shown(): void {
    this.showLine();
  }

  /** The line again, after something it tells changed. */
  showLine(): void {
    const key = this.focusedKey;
    const item = ITEMS.find(([id]) => id === key)?.[0];
    const text = item ? this.options.line(item) : "";
    if (this.line.textContent !== text) this.line.textContent = text;
    setVisible(this.line, text !== "");
  }

  protected override onFocus(): void {
    this.showLine();
  }

  override backText(): undefined {
    return undefined;
  }

  override backdrop(): Backdrop {
    const key = this.focusedKey ?? "race";
    const shot = ITEMS.some(([id]) => id === key) ? (key as ShotName) : "corner";
    return { kind: "stage", shot };
  }
}

/**
 * Leveling on screen (prompt 21 part A, design-language.md "Leveling"): the XP breakdown
 * after a race with its bar filling, the short level-up moment, and the player card on the
 * start screen. Text only through `el` (never HTML); every colour from the theme's CSS
 * variables.
 */
import { type Cosmetic, cosmetic, LEVEL_CURVE, levelInfo, type Profile } from "@game/shared";
import type { RaceAward } from "../game/progress.js";
import type { InputAction } from "../input/input-source.js";
import { badgeIcon } from "./badges.js";
import { el, setVisible } from "./dom.js";

/** What an unlock is, after its name ("Teal paint", "Ace title"). */
const KIND_WORD: Readonly<Record<Cosmetic["kind"], string>> = {
  paint: "paint",
  pattern: "pattern",
  number: "number style",
  helmet: "helmet",
  sponsor: "sponsor decal",
  title: "title",
  badge: "badge",
};

/** "Teal paint" for the level-up banner. */
export function unlockLabel(item: Cosmetic): string {
  return `${item.name} ${KIND_WORD[item.kind]}`;
}

/** "+1,250" style numbers. */
export function formatXp(xp: number, sign = true): string {
  const text = Math.abs(xp).toLocaleString("en-GB");
  if (!sign) return text;
  return xp < 0 ? `−${text}` : `+${text}`;
}

/** A level bar: an ink track with a yellow fill, slanted like the HUD blocks. */
export function xpBar(fraction: number): HTMLElement {
  const bar = el("div", "xp-bar");
  const fill = el("div", "xp-fill");
  fill.style.width = `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`;
  bar.append(fill);
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", "100");
  bar.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
  return bar;
}

/** The prestige badge: a small periwinkle plate with the rank ("P3"), none before prestige. */
export function prestigeBadge(rank: number): HTMLElement | undefined {
  if (rank <= 0) return undefined;
  const badge = el("span", "prestige-badge", `P${rank}`);
  badge.title = `Prestige ${rank} of ${LEVEL_CURVE.maxPrestige}`;
  badge.dataset.field = "prestige";
  return badge;
}

/** The level as a slanted yellow plate ("12"), labelled for screen readers. */
export function levelPlate(level: number): HTMLElement {
  const plate = el("span", "level-plate", String(level));
  plate.setAttribute("aria-label", `Level ${level}`);
  plate.dataset.field = "level";
  return plate;
}

/**
 * The XP a race gave: one line per source, the total, and the level bar filling from where it
 * was to where it is (from empty on a level-up). `compact` lays the lines out in a row (the
 * championship round result has little room).
 */
export function xpBreakdown(award: RaceAward, compact = false): HTMLElement {
  const box = el("div", compact ? "xp-breakdown compact" : "xp-breakdown");
  box.dataset.field = "xp";
  if (award.lines.length === 0) {
    const why =
      award.none === "notMoved"
        ? "No XP: less than half the race driven"
        : "No XP for a race not finished";
    box.append(el("p", "xp-none", why));
    return box;
  }
  const list = el("ul", "xp-lines");
  for (const line of award.lines) {
    const item = el("li", line.xp < 0 ? "xp-line minus" : "xp-line");
    item.dataset.source = line.source;
    item.append(el("span", "xp-label", line.label), el("b", "xp-value", formatXp(line.xp)));
    list.append(item);
  }
  const after = levelInfo(award.change.xpAfter);
  const before = levelInfo(award.change.xpBefore);
  const levelled = award.change.to > award.change.from;
  const foot = el("div", "xp-foot");
  const total = el("b", "xp-total", `${formatXp(award.total)} XP`);
  total.dataset.field = "xp-total";
  const level = el("span", "xp-level");
  level.append(levelPlate(after.level));
  const bar = xpBar(levelled ? 0 : before.fraction);
  bar.classList.add("filling");
  const left = after.atCap
    ? "Level cap"
    : `${formatXp(after.needed - after.into, false)} XP to level ${after.level + 1}`;
  foot.append(total, level, bar, el("span", "xp-left", left));
  box.append(list, foot);
  // The fill grows to its new width on the next frame (a CSS transition; none with reduced
  // motion).
  const fill = bar.querySelector<HTMLElement>(".xp-fill");
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (fill) fill.style.width = `${Math.round(after.fraction * 100)}%`;
      bar.setAttribute("aria-valuenow", String(Math.round(after.fraction * 100)));
    });
  });
  return box;
}

/** How long the level-up banner stays, s (any key, button or click skips it). */
export const LEVEL_UP_SECONDS = 2.6;

/**
 * The level-up moment: a short banner over the screen ("LEVEL UP", the new level on a yellow
 * plate, what it unlocked), in the design language: ink plate, hard periwinkle shadow,
 * slanted display type. Short and skippable: it closes by itself, or on any confirm, back or
 * click.
 */
export class LevelUpBanner {
  private readonly root: HTMLElement;
  private readonly level: HTMLElement;
  private readonly extra: HTMLElement;
  private left = 0;

  constructor(container: HTMLElement) {
    this.root = el("div", "level-up");
    this.root.dataset.screen = "level-up";
    this.root.setAttribute("role", "status");
    const plate = el("div", "level-up-plate");
    this.level = el("span", "level-up-number");
    this.extra = el("p", "level-up-extra");
    plate.append(el("p", "level-up-title", "Level up"), this.level, this.extra);
    plate.append(el("p", "level-up-hint", "Enter / Ⓐ / click to continue"));
    this.root.append(plate);
    this.root.addEventListener("click", () => this.close());
    container.append(this.root);
    setVisible(this.root, false);
  }

  get open(): boolean {
    return this.left > 0;
  }

  /** Shows the banner for level `level`; `unlocks` lists what it unlocked (may be empty). */
  show(level: number, unlocks: readonly string[] = []): void {
    this.level.textContent = String(level);
    this.level.setAttribute("aria-label", `Level ${level}`);
    this.extra.textContent = unlocks.length > 0 ? `Unlocked: ${unlocks.join(", ")}` : "";
    setVisible(this.extra, unlocks.length > 0);
    // A little longer when there is something to read.
    this.left = LEVEL_UP_SECONDS + (unlocks.length > 0 ? 1 : 0);
    this.root.classList.remove("pop");
    void this.root.offsetWidth;
    this.root.classList.add("pop");
    setVisible(this.root, true);
  }

  close(): void {
    this.left = 0;
    setVisible(this.root, false);
  }

  /** Counts down; any confirm or back skips. Returns true while the banner takes the input. */
  update(actions: ReadonlySet<InputAction>, seconds: number): boolean {
    if (!this.open) return false;
    if (actions.has("confirm") || actions.has("back") || actions.has("pause")) {
      this.close();
      return true;
    }
    this.left -= seconds;
    if (this.left <= 0) this.close();
    return true;
  }
}

/**
 * The player card on the start screen: the level plate, the bar to the next level, the
 * prestige badge and the player's name and title.
 */
export class PlayerCard {
  readonly root: HTMLElement;

  constructor() {
    this.root = el("div", "player-card");
    this.root.dataset.field = "player-card";
  }

  /** Shows the profile's level, prestige rank and card (name, title and badge). */
  update(profile: Profile): void {
    const info = levelInfo(profile.xp);
    const name = profile.card.name;
    const title = cosmetic("title", profile.card.title)?.name ?? "";
    const top = el("div", "player-card-top");
    const who = el("span", "player-name", name);
    who.dataset.field = "player-name";
    top.append(levelPlate(info.level), who);
    const icon = badgeIcon(profile.card.badge);
    if (icon) top.append(icon);
    const badge = prestigeBadge(profile.prestige);
    if (badge) top.append(badge);
    const level = info.atCap ? "Level cap" : `Level ${info.level}`;
    const sub = el("span", "player-title", title ? `${title} · ${level}` : level);
    sub.dataset.field = "player-title";
    this.root.replaceChildren(top, xpBar(info.fraction), sub);
    this.root.setAttribute(
      "aria-label",
      `${name}, ${title ? `${title}, ` : ""}level ${info.level}${profile.prestige > 0 ? `, prestige ${profile.prestige}` : ""}`,
    );
  }
}

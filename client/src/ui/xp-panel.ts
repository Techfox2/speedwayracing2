/**
 * Leveling on screen (prompt 21 part A, design-language.md "Leveling"): the level's plate and
 * bar, the prestige badge and the player card on the main menu. The XP of a race and a level-up
 * are stages of the results (results-screen.ts). Text only through `el` (never HTML); every
 * colour from the theme's CSS variables.
 */
import { type Cosmetic, cosmetic, LEVEL_CURVE, levelInfo, type Profile } from "@game/shared";
import { badgeIcon } from "./badges.js";
import { el } from "./dom.js";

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

/** "Teal paint" for the level-up. */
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
 * The player card on the main menu: the level plate, the bar to the next level, the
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

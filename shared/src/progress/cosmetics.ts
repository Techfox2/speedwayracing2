/**
 * Cosmetic unlocks (prompt 21 part B, docs/systems/leveling.md "Unlocks per level"): the
 * catalogue of garage items, titles and badges, the level or prestige rank that unlocks each,
 * and the rules for equipping them. Everything here is cosmetic: no item changes physics, AI,
 * matchmaking or rating, and nothing playable is ever locked. The client draws the items
 * (colours in its theme tokens); this file only knows their ids, names and unlock rules, so
 * a future server can check them too.
 */
import { GT_MAKE_IDS, type GtMakeId } from "../car/gt.js";
import type { SeriesId } from "../league.js";
import { LEVEL_CURVE } from "./xp.js";

/** What an item is: a garage choice, or a player-card title or badge. */
export type CosmeticKind =
  | "paint"
  | "pattern"
  | "number"
  | "helmet"
  | "sponsor"
  | "title"
  | "badge";

export const GARAGE_KINDS = ["paint", "pattern", "number", "helmet", "sponsor"] as const;
export type GarageKind = (typeof GARAGE_KINDS)[number];

export interface Cosmetic {
  readonly id: string;
  readonly kind: CosmeticKind;
  /** Shown in the garage and on the level-up banner. */
  readonly name: string;
  /** Level that unlocks it (1: from the start). Ignored when `prestige` is set. */
  readonly level: number;
  /** Prestige rank that unlocks it (exclusive items); 0 for level items. */
  readonly prestige: number;
}

function item(kind: CosmeticKind, id: string, name: string, level: number, prestige = 0): Cosmetic {
  return { id, kind, name, level, prestige };
}

/**
 * The whole catalogue. Level 1 items are there from the start; every level from 2 to 50
 * unlocks exactly one item; level 50 and each prestige rank unlock exclusive items. The ids
 * are stable (saves keep them); names can change.
 */
export const COSMETICS: readonly Cosmetic[] = [
  // From the start.
  item("paint", "academy", "Academy yellow", 1),
  item("pattern", "sweep", "Sweep", 1),
  item("number", "classic", "Classic", 1),
  item("helmet", "standard", "Standard", 1),
  item("sponsor", "voltwren", "Voltwren", 1),
  item("sponsor", "pellaro", "Pellaro", 1),
  item("sponsor", "halvik", "Halvik", 1),
  item("title", "rookie", "Rookie", 1),
  item("badge", "none", "No badge", 1),
  // One unlock per level, 2..50.
  item("paint", "teal", "Teal", 2),
  item("pattern", "twin", "Twin stripes", 3),
  item("helmet", "sunrise", "Sunrise", 4),
  item("number", "block", "Block", 5),
  item("sponsor", "gritmore", "Gritmore", 6),
  item("paint", "periwinkle", "Periwinkle", 7),
  item("title", "regular", "Regular", 8),
  item("badge", "chevron", "Chevron", 9),
  item("paint", "pink", "Pink", 10),
  item("pattern", "blocks", "Blocks", 11),
  item("helmet", "split", "Split", 12),
  item("sponsor", "zoomberry", "Zoomberry", 13),
  item("number", "outline", "Outline", 14),
  item("paint", "ink", "Ink and yellow", 15),
  item("title", "contender", "Contender", 16),
  item("sponsor", "mapleflux", "Mapleflux", 17),
  item("helmet", "visor", "Visor band", 18),
  item("badge", "star", "Star", 19),
  item("paint", "cyan", "Cyan", 20),
  item("pattern", "fade", "Fade", 21),
  item("sponsor", "brightwick", "Brightwick", 22),
  item("number", "shadow", "Shadow", 23),
  item("title", "racer", "Racer", 24),
  item("paint", "purple", "Purple", 25),
  item("helmet", "ink", "Night", 26),
  item("sponsor", "tovello", "Tovello", 27),
  item("badge", "shield", "Shield", 28),
  item("pattern", "chevrons", "Chevrons", 29),
  item("paint", "red", "Deep red", 30),
  item("sponsor", "haulvane", "Haulvane", 31),
  item("title", "pacesetter", "Pacesetter", 32),
  item("helmet", "teal", "Lagoon", 33),
  item("number", "stencil", "Stencil", 34),
  item("paint", "light", "Light", 35),
  item("sponsor", "quillfast", "Quillfast", 36),
  item("badge", "bolt", "Bolt", 37),
  item("pattern", "split", "Split", 38),
  item("paint", "navy", "Navy", 39),
  item("title", "veteran", "Veteran", 40),
  item("sponsor", "kestrafin", "Kestrafin", 41),
  item("helmet", "pink", "Bloom", 42),
  item("paint", "coral", "Coral", 43),
  item("sponsor", "bubblecrate", "Bubblecrate", 44),
  item("badge", "wing", "Wing", 45),
  item("paint", "deepteal", "Deep teal", 46),
  item("title", "ace", "Ace", 47),
  item("sponsor", "glimmerjar", "Glimmerjar", 48),
  item("helmet", "purple", "Dusk", 49),
  // Level 50 exclusives.
  item("paint", "fifty", "Fifty", 50),
  item("pattern", "checkers", "Checkers", 50),
  item("title", "academy-graduate", "Academy graduate", 50),
  item("badge", "laurel", "Laurel", 50),
  // Prestige exclusives (a badge for every rank, and more on some).
  item("badge", "prestige-1", "Prestige I", 50, 1),
  item("paint", "prestige-aurora", "Aurora", 50, 1),
  item("badge", "prestige-2", "Prestige II", 50, 2),
  item("number", "prestige-gilt", "Gilt", 50, 2),
  item("badge", "prestige-3", "Prestige III", 50, 3),
  item("title", "prestige-instructor", "Instructor", 50, 3),
  item("badge", "prestige-4", "Prestige IV", 50, 4),
  item("helmet", "prestige-crown", "Crown", 50, 4),
  item("badge", "prestige-5", "Prestige V", 50, 5),
  item("paint", "prestige-ember", "Ember", 50, 5),
  item("badge", "prestige-6", "Prestige VI", 50, 6),
  item("pattern", "prestige-comet", "Comet", 50, 6),
  item("badge", "prestige-7", "Prestige VII", 50, 7),
  item("title", "prestige-legend", "Legend", 50, 7),
  item("badge", "prestige-8", "Prestige VIII", 50, 8),
  item("helmet", "prestige-halo", "Halo", 50, 8),
  item("badge", "prestige-9", "Prestige IX", 50, 9),
  item("sponsor", "orbitoast", "Orbitoast", 50, 9),
  item("badge", "prestige-10", "Prestige X", 50, 10),
  item("paint", "prestige-nova", "Nova", 50, 10),
  item("title", "prestige-headmaster", "Head of the Academy", 50, 10),
];

const BY_KEY = new Map(COSMETICS.map((c) => [`${c.kind}:${c.id}`, c]));

/** The item of a kind with an id, if the catalogue has it. */
export function cosmetic(kind: CosmeticKind, id: string): Cosmetic | undefined {
  return BY_KEY.get(`${kind}:${id}`);
}

export function cosmeticsOf(kind: CosmeticKind): readonly Cosmetic[] {
  return COSMETICS.filter((c) => c.kind === kind);
}

/** Where a player stands for unlocks: the run's level and the prestige rank. */
export interface UnlockState {
  readonly level: number;
  readonly prestige: number;
}

/**
 * True when the item is unlocked. A prestige item needs that rank; a level item needs the
 * level, or any prestige rank (a prestiged player has reached level 50, and unlocks stay
 * after prestige).
 */
export function isUnlocked(c: Cosmetic, state: UnlockState): boolean {
  if (c.prestige > 0) return state.prestige >= c.prestige;
  return state.prestige > 0 || state.level >= c.level;
}

/** Items that reaching `level` unlocks (none for a prestiged player: they already have them). */
export function unlocksAtLevel(level: number): readonly Cosmetic[] {
  return COSMETICS.filter((c) => c.prestige === 0 && c.level === level);
}

/** Items that reaching prestige rank `rank` unlocks. */
export function unlocksAtPrestige(rank: number): readonly Cosmetic[] {
  return COSMETICS.filter((c) => c.prestige === rank);
}

/** Items newly unlocked going from one state to the next (the level-up banner lists them). */
export function newUnlocks(before: UnlockState, after: UnlockState): readonly Cosmetic[] {
  return COSMETICS.filter((c) => !isUnlocked(c, before) && isUnlocked(c, after));
}

// --- The garage ------------------------------------------------------------------------

/** What the player's car wears in one series (or one SRL GT make). */
export interface Loadout {
  readonly paint: string;
  readonly pattern: string;
  readonly number: string;
  readonly helmet: string;
  readonly sponsor: string;
}

/** The look before anything is changed: the player's yellow car as it has always been. */
export const DEFAULT_LOADOUT: Loadout = {
  paint: "academy",
  pattern: "sweep",
  number: "classic",
  helmet: "standard",
  sponsor: "voltwren",
};

/** A garage slot: a series, or in SRL GT a make ("gt:cft"). */
export type GarageKey = "stock" | "open" | `gt:${GtMakeId}`;

export const GARAGE_KEYS: readonly GarageKey[] = [
  "stock",
  "open",
  ...GT_MAKE_IDS.map((m) => `gt:${m}` as const),
];

export function garageKey(series: SeriesId, make?: GtMakeId): GarageKey {
  if (series !== "gt") return series;
  return `gt:${make ?? GT_MAKE_IDS[0] ?? "cft"}`;
}

export function isGarageKey(value: string): value is GarageKey {
  return (GARAGE_KEYS as readonly string[]).includes(value);
}

/**
 * The loadout to draw: each choice as saved if it exists and is unlocked, else the default
 * (a hand-edited or damaged save can never wear a locked item).
 */
export function resolveLoadout(saved: Partial<Loadout> | undefined, state: UnlockState): Loadout {
  const out: Record<GarageKind, string> = { ...DEFAULT_LOADOUT };
  for (const kind of GARAGE_KINDS) {
    const id = saved?.[kind];
    const c = id === undefined ? undefined : cosmetic(kind, id);
    if (c && isUnlocked(c, state)) out[kind] = c.id;
  }
  return out;
}

/**
 * Equips an item: the new loadout, or undefined when the item is unknown, of another kind or
 * still locked.
 */
export function equip(
  loadout: Loadout,
  kind: GarageKind,
  id: string,
  state: UnlockState,
): Loadout | undefined {
  const c = cosmetic(kind, id);
  if (!c || !isUnlocked(c, state)) return undefined;
  return { ...loadout, [kind]: id };
}

/** Takes an item off: back to the default of its kind. */
export function unequip(loadout: Loadout, kind: GarageKind): Loadout {
  return { ...loadout, [kind]: DEFAULT_LOADOUT[kind] };
}

// --- The player card -------------------------------------------------------------------

export interface PlayerCardChoice {
  /** The name shown on results and standings (local only). */
  readonly name: string;
  readonly title: string;
  readonly badge: string;
}

export const DEFAULT_PLAYER_NAME = "You";

export const DEFAULT_CARD: PlayerCardChoice = {
  name: DEFAULT_PLAYER_NAME,
  title: "rookie",
  badge: "none",
};

/** Name length in characters, after trimming. */
export const NAME_LIMITS = { min: 2, max: 16 } as const;

/**
 * Letters (any script), digits, spaces and . - _ ' only: no symbols, no markup, no control
 * characters. Spaces inside are collapsed to one.
 */
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._'-]*$/u;

export type NameCheck =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly reason: "short" | "long" | "characters" };

/**
 * Checks a typed name. The name stays on this device (no account, nothing sent); a word
 * filter waits for online play. TODO(open-question #74): names shown to other players
 * (online) need a filter and reporting; decide with accounts (M4).
 */
export function checkName(text: string): NameCheck {
  const name = text.trim().replace(/\s+/g, " ");
  const length = [...name].length;
  if (length < NAME_LIMITS.min) return { ok: false, reason: "short" };
  if (length > NAME_LIMITS.max) return { ok: false, reason: "long" };
  if (!NAME_PATTERN.test(name)) return { ok: false, reason: "characters" };
  return { ok: true, name };
}

/** The card to show: a valid saved name, and an unlocked title and badge (else defaults). */
export function resolveCard(
  saved: Partial<PlayerCardChoice> | undefined,
  state: UnlockState,
): PlayerCardChoice {
  const name = typeof saved?.name === "string" ? checkName(saved.name) : undefined;
  const pick = (kind: "title" | "badge", id: unknown, fallback: string) => {
    const c = typeof id === "string" ? cosmetic(kind, id) : undefined;
    return c && isUnlocked(c, state) ? c.id : fallback;
  };
  return {
    name: name?.ok ? name.name : DEFAULT_CARD.name,
    title: pick("title", saved?.title, DEFAULT_CARD.title),
    badge: pick("badge", saved?.badge, DEFAULT_CARD.badge),
  };
}

/** Every level from 2 to the cap unlocks at least one item (checked by the tests). */
export function levelsWithoutUnlock(): readonly number[] {
  const out: number[] = [];
  for (let level = 2; level <= LEVEL_CURVE.cap; level++)
    if (unlocksAtLevel(level).length === 0) out.push(level);
  return out;
}

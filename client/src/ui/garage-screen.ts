/**
 * The garage (prompt 21 part B, redesigned in prompt 22; docs/systems/leveling.md "Unlocks per
 * level"): the player's car per series and SRL GT make fills the screen. Categories stand along
 * the left; the open one shows a row of tiles with the paints, patterns, numbers and helmets
 * themselves. Moving over a tile tries it on the car, locked or not; Enter (Ⓐ, a click) wears
 * an unlocked one. Rules (what is unlocked, what may be worn, names) are in @game/shared.
 */
import {
  type Cosmetic,
  canPrestige,
  checkName,
  cosmetic,
  cosmeticsOf,
  equip,
  GARAGE_KEYS,
  type GarageKey,
  type GarageKind,
  GT_MAKES,
  type GtMakeId,
  isUnlocked,
  LEVEL_CURVE,
  type Loadout,
  loadoutOf,
  NAME_LIMITS,
  type Profile,
  prestige,
  SERIES,
  type UnlockState,
  unlockState,
  withCard,
  withLoadout,
} from "@game/shared";
import type { InputAction } from "../input/input-source.js";
import type { ShotName } from "../render/stage-shots.js";
import { el, setVisible } from "./dom.js";
import { type Backdrop, HINTS, type KeyHint, Page } from "./page.js";
import { cosmeticPicture, slotPicture } from "./tile-art.js";
import { PlayerCard, prestigeBadge } from "./xp-panel.js";

type CategoryId = "slot" | GarageKind | "driver";
/** What the driver's own tiles open. */
type CardKind = "title" | "badge";

const CATEGORIES: readonly { id: CategoryId; name: string; shot: ShotName }[] = [
  { id: "slot", name: "Car", shot: "garage" },
  { id: "paint", name: "Paint", shot: "paint" },
  { id: "pattern", name: "Livery", shot: "pattern" },
  { id: "number", name: "Number", shot: "number" },
  { id: "helmet", name: "Helmet", shot: "helmet" },
  { id: "sponsor", name: "Decals", shot: "sponsor" },
  { id: "driver", name: "Driver", shot: "driver" },
];

/** A garage slot's name: the series, or in SRL GT the make. */
export function slotName(key: GarageKey): string {
  if (key === "stock" || key === "open") return SERIES[key].name;
  const make = key.slice(3) as GtMakeId;
  return `${SERIES.gt.name} · ${GT_MAKES[make].name}`;
}

/** The slot's car class and make, for the stand. */
export function slotCar(key: GarageKey): { carClass: string; make: GtMakeId | undefined } {
  if (key === "stock" || key === "open") return { carClass: key, make: undefined };
  return { carClass: "gt", make: key.slice(3) as GtMakeId };
}

/** The part of a list of `count` tiles that is on show, `size` at a time, with `at` in it. */
export function tilePage(count: number, size: number, at: number): { from: number; to: number } {
  if (count <= size) return { from: 0, to: count };
  const from = Math.floor(Math.max(0, at) / size) * size;
  return { from, to: Math.min(count, from + size) };
}

/** A wide tile's width over a narrow one's (garage.css, `.tile.wide`). */
const WIDE_TILE = 1.7;

/**
 * How many tiles a page takes: all of them where they fit, else as many of the widest as do.
 * It depends on the whole list, not on the page shown, so every page is the same size.
 */
export function tilesThatFit(widths: readonly number[], room: number): number {
  if (widths.reduce((sum, w) => sum + w, 0) <= room) return Math.max(1, widths.length);
  return Math.max(1, Math.floor(room / Math.max(...widths)));
}

export interface GarageHooks {
  /** The profile changed (save it, redraw the card). */
  readonly save: (profile: Profile) => void;
  /** Show the slot's car on the stand, dressed like this. */
  readonly preview: (key: GarageKey, loadout: Loadout) => void;
}

interface Tile {
  /** The item's id: its `data-nav` is "tile:" and this. */
  readonly id: string;
  readonly name: string;
  readonly picture: () => HTMLElement;
  /** What unlocks it, while it is locked. */
  readonly lock: string | undefined;
  readonly on: boolean;
  /** What the tile is, where its picture alone does not say (the driver's card). */
  readonly tag?: string;
  readonly wide?: boolean;
  readonly choose: () => void;
}

const lockText = (c: Cosmetic) => (c.prestige > 0 ? `Prestige ${c.prestige}` : `Level ${c.level}`);

export class GarageScreen extends Page {
  private readonly categories = el("nav", "menu-column garage-categories");
  private readonly info = el("p", "garage-info");
  private readonly infoName = el("strong", "garage-info-name");
  private readonly infoNote = el("span", "garage-info-note");
  private readonly strip = el("div", "tile-strip");
  private readonly less = el("button", "tile-more", "◀");
  private readonly more = el("button", "tile-more", "▶");
  private readonly row = el("div", "tile-row");
  private readonly nameInput: HTMLInputElement;
  private readonly card = new PlayerCard();
  private readonly cardBox = el("div", "menu-card garage-card");
  private profile: Profile | undefined;
  private key: GarageKey = "stock";
  private category: CategoryId = "paint";
  /** In the driver's category: the titles or the badges, once opened. */
  private cardKind: CardKind | undefined;
  private tiles: readonly Tile[] = [];
  /** How many tiles fit beside each other. */
  private size = 6;
  /** The first tile on show. */
  private from = 0;
  private nameProblem = "";
  private prestigeArmed = false;

  constructor(private readonly hooks: GarageHooks) {
    super("garage");
    CATEGORIES.forEach(({ id, name }, i) => {
      const b = el("button", "item garage-category");
      b.type = "button";
      b.dataset.nav = `cat:${id}`;
      b.dataset.category = id;
      // Passing over a category on the way to the tiles must not open it.
      b.dataset.focus = "press";
      b.style.setProperty("--i", String(i));
      b.append(el("span", "item-text", name));
      b.addEventListener("click", () => this.enterTiles());
      this.categories.append(b);
    });
    this.nameInput = el("input", "name-input");
    this.nameInput.type = "text";
    this.nameInput.maxLength = NAME_LIMITS.max + 4;
    this.nameInput.autocomplete = "off";
    this.nameInput.spellcheck = false;
    this.nameInput.dataset.field = "name-input";
    this.nameInput.setAttribute("aria-label", "Your name");
    this.nameInput.addEventListener("change", () => this.commitName());
    this.nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === "Escape") {
        if (e.key === "Escape") this.nameInput.value = this.profile?.card.name ?? "";
        this.nameInput.blur();
      }
      // Typing a name never drives the menu behind it.
      e.stopPropagation();
    });
    this.info.dataset.field = "garage-info";
    this.info.setAttribute("role", "status");
    this.info.append(this.infoName, this.infoNote);
    for (const [b, by] of [
      [this.less, -1],
      [this.more, 1],
    ] as const) {
      b.type = "button";
      b.dataset.action = by < 0 ? "tiles-back" : "tiles-on";
      b.dataset.sound = "move";
      b.addEventListener("click", () => this.turn(by));
    }
    this.strip.append(this.less, this.row, this.more);
    this.cardBox.append(this.card.root);
    const heading = el("h2", "page-heading", "Garage");
    this.root.append(heading, this.categories, this.cardBox, this.info, this.strip);
    new ResizeObserver(() => this.fit()).observe(this.strip);
  }

  override hints(): readonly KeyHint[] {
    return [HINTS.move, { ...HINTS.choose, text: "Wear" }];
  }

  override backdrop(): Backdrop {
    const shot = CATEGORIES.find((c) => c.id === this.category)?.shot ?? "garage";
    // The helmet of a closed car: the pedestal's; everything else is on the car.
    return { kind: "stage", shot };
  }

  /** Opens on the slot of the series (and make) of the last race. */
  show(profile: Profile, key: GarageKey): void {
    this.profile = profile;
    this.key = key;
    this.prestigeArmed = false;
    this.nameProblem = "";
    this.cardKind = undefined;
    this.nameInput.value = profile.card.name;
    this.category = "paint";
    this.from = 0;
    this.render();
    this.focus("cat:paint");
    this.hooks.preview(key, loadoutOf(profile, key));
  }

  override shown(): void {
    this.fit();
  }

  override gone(): void {
    this.nameInput.blur();
  }

  private get state(): UnlockState {
    return this.profile ? unlockState(this.profile) : { level: 1, prestige: 0 };
  }

  // --- What is on show --------------------------------------------------------------------

  private open(category: CategoryId): void {
    if (category === this.category && this.cardKind === undefined) return;
    this.category = category;
    this.cardKind = undefined;
    this.prestigeArmed = false;
    this.from = 0;
    this.render();
  }

  private cosmeticTiles(kind: Cosmetic["kind"]): Tile[] {
    const p = this.profile;
    if (!p) return [];
    const { state } = this;
    const loadout = loadoutOf(p, this.key);
    const worn = kind === "title" || kind === "badge" ? p.card[kind] : loadout[kind];
    return cosmeticsOf(kind).map((c) => ({
      id: c.id,
      name: c.name,
      picture: () => cosmeticPicture(c, loadout),
      lock: isUnlocked(c, state) ? undefined : lockText(c),
      on: c.id === worn,
      wide: kind === "title",
      choose: () => this.wear(c),
    }));
  }

  private listTiles(): readonly Tile[] {
    const p = this.profile;
    if (!p) return [];
    const { category, state } = this;
    if (category === "slot")
      return GARAGE_KEYS.map((key) => ({
        id: key,
        name: slotName(key),
        picture: () => slotPicture(key),
        lock: undefined,
        on: key === this.key,
        choose: () => {
          this.key = key;
          this.render();
        },
      }));
    if (category !== "driver") return this.cosmeticTiles(category);
    if (this.cardKind) return this.cosmeticTiles(this.cardKind);
    const badge = cosmetic("badge", p.card.badge);
    const title = cosmetic("title", p.card.title);
    const openKind = (kind: CardKind) => () => {
      this.cardKind = kind;
      this.from = 0;
      this.tiles = this.listTiles();
      this.enterTiles();
    };
    const picture = (c: Cosmetic | undefined) => () =>
      c ? cosmeticPicture(c, loadoutOf(p, this.key)) : el("span", "tile-picture");
    const tiles: Tile[] = [
      {
        id: "name",
        name: "Name",
        tag: "Name",
        picture: () => {
          const box = el("span", "tile-picture tile-name");
          box.append(this.nameInput);
          return box;
        },
        lock: undefined,
        on: false,
        wide: true,
        choose: () => this.nameInput.focus(),
      },
      {
        id: "title",
        name: "Title",
        tag: "Title",
        picture: picture(title),
        lock: undefined,
        on: false,
        wide: true,
        choose: openKind("title"),
      },
      {
        id: "badge",
        name: "Badge",
        tag: "Badge",
        picture: picture(badge),
        lock: undefined,
        on: false,
        choose: openKind("badge"),
      },
    ];
    if (canPrestige(p.xp, p.prestige) || state.prestige > 0)
      tiles.push({
        id: "prestige",
        name: "Prestige",
        tag: "Prestige",
        picture: () => {
          const box = el("span", "tile-picture tile-badge");
          box.append(prestigeBadge(Math.min(p.prestige + 1, LEVEL_CURVE.maxPrestige)) ?? "");
          return box;
        },
        lock: undefined,
        on: false,
        choose: () => this.doPrestige(),
      });
    return tiles;
  }

  /** The tiles that fit the window. */
  private fit(): void {
    const probe = this.row.querySelector<HTMLElement>(".tile");
    if (!probe || probe.offsetWidth === 0) return;
    const gap = Number.parseFloat(getComputedStyle(this.row).columnGap) || 0;
    const narrow = probe.offsetWidth / (probe.classList.contains("wide") ? WIDE_TILE : 1);
    const widths = this.tiles.map((t) => narrow * (t.wide ? WIDE_TILE : 1) + gap);
    const size = tilesThatFit(widths, this.row.clientWidth + gap);
    if (size === this.size) return;
    this.size = size;
    this.from = tilePage(this.tiles.length, size, Math.max(this.focusedTile(), this.from)).from;
    this.render();
  }

  private turn(by: number): void {
    const { from, to } = tilePage(this.tiles.length, this.size, this.from);
    const next = tilePage(this.tiles.length, this.size, by < 0 ? from - this.size : to).from;
    this.from = Math.max(0, next);
    const first = this.tiles[this.from];
    this.render();
    if (first) this.focus(`tile:${first.id}`);
  }

  private render(): void {
    const p = this.profile;
    if (!p) return;
    this.tiles = this.listTiles();
    for (const b of this.categories.children) {
      const open = (b as HTMLElement).dataset.category === this.category;
      b.classList.toggle("open", open);
      b.setAttribute("aria-expanded", String(open));
    }
    this.root.dataset.category = this.cardKind ?? this.category;
    const { from, to } = tilePage(this.tiles.length, this.size, this.from);
    this.row.replaceChildren(
      ...this.tiles.slice(from, to).map((t) => {
        const tile = el("button", t.wide ? "tile wide" : "tile");
        tile.type = "button";
        tile.dataset.nav = `tile:${t.id}`;
        tile.dataset.value = t.id;
        tile.setAttribute("aria-label", t.lock ? `${t.name}, locked: ${t.lock}` : t.name);
        tile.setAttribute("aria-pressed", String(t.on));
        tile.classList.toggle("on", t.on);
        tile.classList.toggle("locked", t.lock !== undefined);
        tile.append(t.picture());
        if (t.lock) tile.append(el("span", "tile-tag", t.lock));
        else if (t.on) tile.append(el("span", "tile-tag", "✓ On"));
        else if (t.tag) tile.append(el("span", "tile-tag", t.tag));
        tile.addEventListener("click", () => t.choose());
        return tile;
      }),
    );
    this.less.textContent = `◀ ${from}`;
    this.more.textContent = `${this.tiles.length - to} ▶`;
    this.less.setAttribute("aria-label", `${from} more before`);
    this.more.setAttribute("aria-label", `${this.tiles.length - to} more after`);
    this.less.classList.toggle("none", from === 0);
    this.more.classList.toggle("none", to === this.tiles.length);
    this.less.disabled = from === 0;
    this.more.disabled = to === this.tiles.length;
    setVisible(this.cardBox, this.category === "driver");
    this.refresh();
    this.describe();
    this.fit();
  }

  /** The name of what is focused, and whether it is on, free to wear or locked. */
  private describe(): void {
    const p = this.profile;
    if (!p) return;
    const { state } = this;
    const at = this.focusedTile();
    const tile = this.tiles[at];
    const unlocked = this.tiles.filter((t) => t.lock === undefined).length;
    const count = `${unlocked} of ${this.tiles.length} unlocked`;
    let name = CATEGORIES.find((c) => c.id === this.category)?.name ?? "";
    let note = "";
    const listed = this.cardKind !== undefined || this.category !== "driver";
    if (!tile) {
      const on = this.tiles.find((t) => t.on);
      name = this.category === "driver" ? p.card.name : (on?.name ?? name);
      note =
        this.category === "slot"
          ? "Each series and each SRL GT make has its own look"
          : this.category === "driver"
            ? "Shown on your results and standings · kept on this computer"
            : count;
    } else if (listed) {
      name = tile.name;
      note = tile.lock
        ? `${tile.lock} unlocks it · ${count}`
        : tile.on
          ? this.category === "slot"
            ? "The car on the stand"
            : `On · ${count}`
          : this.category === "slot"
            ? "Dress this car"
            : `Yours to wear · ${count}`;
      if (this.category === "helmet" && this.key === "stock")
        note += " · shows on SRL Open and SRL GT cars";
    } else if (tile.id === "name") {
      name = "Name";
      note = this.nameProblem || `${NAME_LIMITS.min} to ${NAME_LIMITS.max} characters`;
    } else if (tile.id === "prestige") {
      const can = canPrestige(p.xp, p.prestige);
      name = this.prestigeArmed ? "Prestige: press again" : "Prestige";
      note = can
        ? `Level ${LEVEL_CURVE.cap}: starts you at level 1 again, keeps every unlock and adds a prestige badge`
        : p.prestige >= LEVEL_CURVE.maxPrestige
          ? `Prestige ${p.prestige}: the highest rank`
          : `Prestige ${state.prestige} · the next one at level ${LEVEL_CURVE.cap}`;
    } else {
      name = tile.name;
      const kind = tile.id as CardKind;
      const all = cosmeticsOf(kind);
      note = `${cosmetic(kind, p.card[kind])?.name ?? ""} · ${all.filter((c) => isUnlocked(c, state)).length} of ${all.length} unlocked`;
    }
    this.infoName.textContent = name;
    this.infoNote.textContent = note;
    this.info.classList.toggle("warn", this.nameProblem !== "" && tile?.id === "name");
    this.info.dataset.locked = String(tile?.lock !== undefined);
  }

  // --- Trying on, and wearing --------------------------------------------------------------

  /** The car as it stands: as it is worn, with the focused tile tried on. */
  private preview(): void {
    const p = this.profile;
    if (!p) return;
    const tile = this.tiles[this.focusedTile()];
    const { category } = this;
    if (category === "slot") {
      const key = (tile?.id as GarageKey | undefined) ?? this.key;
      this.hooks.preview(key, loadoutOf(p, key));
      return;
    }
    const loadout = loadoutOf(p, this.key);
    const tried = tile && category !== "driver" ? { ...loadout, [category]: tile.id } : loadout;
    this.hooks.preview(this.key, tried);
    const { cardKind } = this;
    this.card.update(cardKind && tile ? { ...p, card: { ...p.card, [cardKind]: tile.id } } : p);
  }

  /** Puts an unlocked item on the car or on the card, and saves. */
  private wear(item: Cosmetic): void {
    const p = this.profile;
    if (!p) return;
    let next: Profile | undefined;
    if (isUnlocked(item, unlockState(p))) {
      const { kind } = item;
      if (kind === "title" || kind === "badge") next = withCard(p, { [kind]: item.id });
      else {
        const loadout = equip(loadoutOf(p, this.key), kind, item.id, unlockState(p));
        if (loadout) next = withLoadout(p, this.key, loadout);
      }
    }
    if (!next) {
      // Still locked: the note says what unlocks it, with a shake.
      this.info.classList.remove("nudge");
      void this.info.offsetWidth;
      this.info.classList.add("nudge");
      return;
    }
    this.save(next);
  }

  private save(next: Profile): void {
    this.profile = next;
    this.hooks.save(next);
    this.render();
    this.preview();
  }

  private commitName(): void {
    const p = this.profile;
    if (!p) return;
    const check = checkName(this.nameInput.value);
    if (!check.ok) {
      this.nameProblem =
        check.reason === "short"
          ? `At least ${NAME_LIMITS.min} characters`
          : check.reason === "long"
            ? `At most ${NAME_LIMITS.max} characters`
            : "Letters, digits, spaces and . - _ ' only";
      this.describe();
      return;
    }
    this.nameProblem = "";
    const next = withCard(p, { name: check.name });
    this.nameInput.value = next.card.name;
    this.profile = next;
    this.hooks.save(next);
    this.describe();
    this.preview();
  }

  private doPrestige(): void {
    const p = this.profile;
    if (!p || !canPrestige(p.xp, p.prestige)) return;
    // Two presses: the first asks, the second does it.
    this.prestigeArmed = !this.prestigeArmed;
    if (this.prestigeArmed) this.describe();
    else this.save(prestige(p));
  }

  // --- Moving about -------------------------------------------------------------------------

  private focusedTile(): number {
    const key = this.focusedKey;
    return key?.startsWith("tile:") ? this.tiles.findIndex((t) => t.id === key.slice(5)) : -1;
  }

  protected override onFocus(control: HTMLElement): void {
    const { category } = control.dataset;
    if (category) this.open(category as CategoryId);
    if (control.dataset.value !== "prestige") this.prestigeArmed = false;
    this.describe();
    this.preview();
  }

  /** From the category into its tiles, onto the one that is worn. */
  private enterTiles(): void {
    this.toTile(
      Math.max(
        0,
        this.tiles.findIndex((t) => t.on),
      ),
    );
  }

  private toTile(index: number): void {
    const tile = this.tiles[index];
    if (!tile) return;
    const page = () => tilePage(this.tiles.length, this.size, index).from;
    this.from = page();
    this.render();
    // A list of wider tiles has shorter pages, known only once it is drawn.
    if (this.from !== page()) {
      this.from = page();
      this.render();
    }
    this.focus(`tile:${tile.id}`, false);
  }

  private toCategory(by = 0): void {
    const i = CATEGORIES.findIndex((c) => c.id === this.category);
    const next = CATEGORIES[i + by];
    if (!next) return;
    this.nameInput.blur();
    this.focus(`cat:${next.id}`, false);
  }

  override onBack(): boolean {
    if (this.cardKind === undefined) return false;
    // Titles and badges: back to the driver's tiles.
    const { cardKind } = this;
    this.cardKind = undefined;
    this.from = 0;
    this.render();
    this.focus(`tile:${cardKind}`);
    return true;
  }

  protected override act(actions: ReadonlySet<InputAction>): boolean {
    // While the name is being typed, the keys belong to the name box.
    if (document.activeElement === this.nameInput) return true;
    const at = this.focusedTile();
    const x = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
    const y = (actions.has("down") ? 1 : 0) - (actions.has("up") ? 1 : 0);
    if (actions.has("back") || actions.has("confirm") || (x === 0 && y === 0)) return false;
    if (at < 0) {
      if (y !== 0) this.toCategory(y);
      else if (x > 0) this.enterTiles();
    } else if (x !== 0) {
      if (at + x < 0) this.toCategory();
      else this.toTile(at + x);
    } else if (y < 0) this.toCategory();
    return true;
  }
}

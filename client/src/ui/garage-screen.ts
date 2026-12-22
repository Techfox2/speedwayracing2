/**
 * The garage (prompt 21 part B, docs/systems/leveling.md "Unlocks per level"): the player's
 * car per series and SRL GT make, on a turning stand behind the panel, and the player card.
 * Every row is a cycler (◀ item ▶): left and right step through the whole list, locked items
 * included (shown with the level that unlocks them); an unlocked item is worn at once. Rules
 * (what is unlocked, what may be equipped, names) are in @game/shared; this file draws them.
 */
import {
  type Cosmetic,
  canPrestige,
  checkName,
  cosmeticsOf,
  equip,
  GARAGE_KEYS,
  type GarageKey,
  type GarageKind,
  GT_MAKES,
  type GtMakeId,
  isUnlocked,
  LEVEL_CURVE,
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
import { SPONSORS } from "../render/decals.js";
import { css } from "../theme/colour.js";
import { PLAYER_HELMETS, PLAYER_PAINTS } from "../theme/tokens.js";
import { badgeIcon } from "./badges.js";
import { el, setVisible } from "./dom.js";
import { watchScroll } from "./scroll-more.js";

/** The rows of the garage, top to bottom. */
type RowId = "slot" | GarageKind | "name" | "title" | "badge" | "actions";

const ROW_LABELS: Readonly<Record<RowId, string>> = {
  slot: "Car",
  paint: "Paint",
  pattern: "Livery pattern",
  number: "Number style",
  helmet: "Helmet",
  sponsor: "Sponsor decals",
  name: "Name",
  title: "Title",
  badge: "Badge",
  actions: "",
};

const ROWS: readonly RowId[] = [
  "slot",
  "paint",
  "pattern",
  "number",
  "helmet",
  "sponsor",
  "name",
  "title",
  "badge",
  "actions",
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

export interface GarageHooks {
  /** The profile changed (save it, redraw the card). */
  readonly save: (profile: Profile) => void;
  /** Show the slot's car on the stand in its current loadout. */
  readonly preview: (key: GarageKey, profile: Profile) => void;
  /** Leave the garage. */
  readonly close: () => void;
}

interface RowView {
  readonly row: HTMLElement;
  readonly value: HTMLElement;
  readonly note: HTMLElement;
}

export class GarageScreen {
  private readonly root: HTMLElement;
  private readonly views = new Map<RowId, RowView>();
  private readonly nameInput: HTMLInputElement;
  private readonly prestigeButton: HTMLButtonElement;
  private readonly backButton: HTMLButtonElement;
  private profile: Profile | undefined;
  private key: GarageKey = "stock";
  /** The item each cosmetic row shows (may be a locked one being looked at). */
  private readonly shown = new Map<RowId, string>();
  private focusedRow = 1;
  /** In the actions row: 0 = prestige, 1 = back. */
  private focusedAction = 1;
  private prestigeArmed = false;

  constructor(
    container: HTMLElement,
    private readonly hooks: GarageHooks,
  ) {
    this.root = el("div", "screen garage-screen");
    this.root.dataset.screen = "garage";
    const panel = el("div", "panel garage");
    panel.append(el("h2", "garage-title", "Garage"));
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
    this.prestigeButton = el("button", "secondary small", "Prestige");
    this.prestigeButton.type = "button";
    this.prestigeButton.dataset.action = "prestige";
    this.prestigeButton.addEventListener("click", () => this.doPrestige());
    this.backButton = el("button", "primary small", "Back");
    this.backButton.type = "button";
    this.backButton.dataset.action = "back";
    this.backButton.addEventListener("click", () => this.hooks.close());
    for (const [index, id] of ROWS.entries()) {
      const row = el("div", "garage-row");
      row.dataset.row = id;
      row.addEventListener("pointerdown", () => this.focus(index));
      const value = el("div", "garage-value");
      const note = el("p", "garage-note");
      if (id === "actions") {
        row.append(this.prestigeButton, this.backButton, note);
      } else if (id === "name") {
        row.append(el("p", "label garage-label", ROW_LABELS[id]), this.nameInput, note);
      } else {
        const prev = el("button", "secondary small cycle", "◀");
        prev.type = "button";
        prev.dataset.action = "prev";
        prev.setAttribute("aria-label", `Previous ${ROW_LABELS[id].toLowerCase()}`);
        prev.addEventListener("click", () => this.step(id, -1));
        const next = el("button", "secondary small cycle", "▶");
        next.type = "button";
        next.dataset.action = "next";
        next.setAttribute("aria-label", `Next ${ROW_LABELS[id].toLowerCase()}`);
        next.addEventListener("click", () => this.step(id, 1));
        const cycler = el("div", "cycler");
        cycler.append(prev, value, next);
        row.append(el("p", "label garage-label", ROW_LABELS[id]), cycler, note);
      }
      panel.append(row);
      this.views.set(id, { row, value, note });
    }
    panel.append(el("p", "hint", "↑ ↓ choose · ← → change · Esc / Ⓑ back"));
    this.root.append(panel);
    container.append(this.root);
    watchScroll(this.root);
    setVisible(this.root, false);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** Opens on the slot of the series (and make) chosen on the start screen. */
  show(profile: Profile, key: GarageKey): void {
    this.profile = profile;
    this.key = key;
    this.shown.clear();
    this.prestigeArmed = false;
    this.focusedRow = 1;
    this.nameInput.value = profile.card.name;
    setVisible(this.root, true);
    this.render();
    this.hooks.preview(key, profile);
  }

  hide(): void {
    this.nameInput.blur();
    setVisible(this.root, false);
  }

  private get state(): UnlockState {
    return this.profile ? unlockState(this.profile) : { level: 1, prestige: 0 };
  }

  /** The items a row cycles through. */
  private items(id: RowId): readonly Cosmetic[] {
    if (id === "title" || id === "badge" || isGarageKind(id)) return cosmeticsOf(id);
    return [];
  }

  /** The id a row has on (worn or chosen). */
  private current(id: RowId): string {
    const p = this.profile;
    if (!p) return "";
    if (id === "title") return p.card.title;
    if (id === "badge") return p.card.badge;
    if (isGarageKind(id)) return loadoutOf(p, this.key)[id];
    return "";
  }

  private step(id: RowId, by: number): void {
    const p = this.profile;
    if (!p) return;
    if (id === "slot") {
      const i = GARAGE_KEYS.indexOf(this.key);
      const next = GARAGE_KEYS[(i + by + GARAGE_KEYS.length) % GARAGE_KEYS.length];
      if (next) {
        this.key = next;
        this.shown.clear();
        this.hooks.preview(next, p);
      }
      this.render();
      return;
    }
    const items = this.items(id);
    if (items.length === 0) return;
    const at = this.shown.get(id) ?? this.current(id);
    const i = Math.max(
      0,
      items.findIndex((c) => c.id === at),
    );
    const next = items[(i + by + items.length) % items.length];
    if (!next) return;
    this.shown.set(id, next.id);
    if (isUnlocked(next, this.state)) this.wear(id, next.id);
    this.render();
  }

  /** Puts an unlocked item on (garage) or on the card (title, badge), and saves. */
  private wear(id: RowId, itemId: string): void {
    const p = this.profile;
    if (!p) return;
    let next: Profile | undefined;
    if (id === "title") next = withCard(p, { title: itemId });
    else if (id === "badge") next = withCard(p, { badge: itemId });
    else if (isGarageKind(id)) {
      const loadout = equip(loadoutOf(p, this.key), id, itemId, unlockState(p));
      if (loadout) next = withLoadout(p, this.key, loadout);
    }
    if (!next) return;
    this.profile = next;
    this.hooks.save(next);
    if (isGarageKind(id)) this.hooks.preview(this.key, next);
  }

  private commitName(): void {
    const p = this.profile;
    if (!p) return;
    const check = checkName(this.nameInput.value);
    const note = this.views.get("name")?.note;
    if (!check.ok) {
      if (note) {
        note.textContent =
          check.reason === "short"
            ? `At least ${NAME_LIMITS.min} characters`
            : check.reason === "long"
              ? `At most ${NAME_LIMITS.max} characters`
              : "Letters, digits, spaces and . - _ ' only";
        note.classList.add("warn");
      }
      return;
    }
    const next = withCard(p, { name: check.name });
    this.profile = next;
    this.nameInput.value = next.card.name;
    this.hooks.save(next);
    this.render();
  }

  private doPrestige(): void {
    const p = this.profile;
    if (!p || !canPrestige(p.xp, p.prestige)) return;
    // Two presses: the first asks, the second does it.
    if (!this.prestigeArmed) {
      this.prestigeArmed = true;
      this.render();
      return;
    }
    const next = prestige(p);
    this.prestigeArmed = false;
    this.profile = next;
    this.hooks.save(next);
    this.render();
  }

  private focus(row: number): void {
    this.focusedRow = Math.max(0, Math.min(ROWS.length - 1, row));
    // The name box takes the keys only once chosen (Enter or a click), never on the way past.
    if (ROWS[this.focusedRow] !== "name") this.nameInput.blur();
    this.render();
  }

  private render(): void {
    const p = this.profile;
    if (!p) return;
    const state = this.state;
    ROWS.forEach((id, index) => {
      const view = this.views.get(id);
      if (!view) return;
      view.row.classList.toggle("focused", index === this.focusedRow);
      if (id === "slot") {
        view.value.replaceChildren(el("span", "item-name", slotName(this.key)));
        view.value.dataset.value = this.key;
        view.note.textContent = "Each series and each SRL GT make has its own look";
        return;
      }
      if (id === "name") {
        if (!view.note.classList.contains("warn") || document.activeElement !== this.nameInput) {
          view.note.classList.remove("warn");
          view.note.textContent = `Shown on your results and standings · kept on this computer`;
        }
        return;
      }
      if (id === "actions") {
        const can = canPrestige(p.xp, p.prestige);
        setVisible(this.prestigeButton, can || p.prestige > 0);
        this.prestigeButton.disabled = !can;
        this.prestigeButton.textContent = this.prestigeArmed ? "Prestige: press again" : "Prestige";
        this.prestigeButton.classList.toggle(
          "focused",
          index === this.focusedRow && this.focusedAction === 0,
        );
        this.backButton.classList.toggle(
          "focused",
          index === this.focusedRow && this.focusedAction === 1,
        );
        view.note.textContent = can
          ? `Level ${LEVEL_CURVE.cap}: prestige starts you at level 1 again, keeps every unlock and adds a prestige badge`
          : p.prestige >= LEVEL_CURVE.maxPrestige
            ? `Prestige ${p.prestige}: the highest rank`
            : "";
        setVisible(view.note, view.note.textContent !== "");
        return;
      }
      const items = this.items(id);
      const shownId = this.shown.get(id) ?? this.current(id);
      const item = items.find((c) => c.id === shownId) ?? items[0];
      if (!item) return;
      const unlocked = isUnlocked(item, state);
      const worn = item.id === this.current(id);
      view.value.replaceChildren(...this.swatch(id, item), el("span", "item-name", item.name));
      view.value.dataset.value = item.id;
      view.value.classList.toggle("locked", !unlocked);
      const count = items.filter((c) => isUnlocked(c, state)).length;
      view.note.textContent = unlocked
        ? `${worn ? "On" : "Unlocked"} · ${count} of ${items.length} unlocked${id === "helmet" && this.key === "stock" ? " · shows on SRL Open and SRL GT cars" : ""}`
        : `🔒 ${item.prestige > 0 ? `Prestige ${item.prestige}` : `Level ${item.level}`} · ${count} of ${items.length} unlocked`;
    });
  }

  /** A small picture of an item: paint and helmet colours, a sponsor's colours, a badge. */
  private swatch(id: RowId, item: Cosmetic): Node[] {
    const chip = (colours: readonly number[]) => {
      const span = el("span", "swatch");
      for (const c of colours) {
        const part = el("span", "swatch-part");
        part.style.background = css(c);
        span.append(part);
      }
      return [span];
    };
    if (id === "paint") {
      const s = PLAYER_PAINTS[item.id];
      return s ? chip([s.main, s.second]) : [];
    }
    if (id === "helmet") {
      const h = PLAYER_HELMETS[item.id];
      return h ? chip([h.shell, h.trim]) : [];
    }
    if (id === "sponsor") {
      const s = SPONSORS.find((x) => x.name.toLowerCase() === item.id);
      return s ? chip([s.bg, s.fg]) : [];
    }
    if (id === "badge") {
      const icon = badgeIcon(item.id);
      return icon ? [icon] : [];
    }
    return [];
  }

  handle(actions: ReadonlySet<InputAction>): void {
    // While the name is being typed, the keys belong to the name box.
    if (document.activeElement === this.nameInput) return;
    if (actions.has("back")) {
      this.hooks.close();
      return;
    }
    if (actions.has("up")) this.focus(this.focusedRow - 1);
    if (actions.has("down")) this.focus(this.focusedRow + 1);
    const id = ROWS[this.focusedRow];
    const step = (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
    if (id === "actions") {
      if (step !== 0) {
        this.focusedAction = Math.max(0, Math.min(1, this.focusedAction + step));
        if (this.focusedAction === 0 && this.prestigeButton.hidden) this.focusedAction = 1;
        this.render();
      }
      if (actions.has("confirm"))
        (this.focusedAction === 0 ? this.prestigeButton : this.backButton).click();
      return;
    }
    if (id === "name") {
      if (actions.has("confirm")) this.nameInput.focus();
      return;
    }
    if (id && step !== 0) this.step(id, step);
  }
}

function isGarageKind(id: RowId): id is GarageKind {
  return (
    id === "paint" || id === "pattern" || id === "number" || id === "helmet" || id === "sponsor"
  );
}

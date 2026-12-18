/**
 * Key and button bindings (prompt 20 part B): every keyboard action and every gamepad button
 * can be rebound on the settings screen's Controls tab, in the web version and the PC app.
 * Pure data and rules (no DOM): the keyboard and gamepad sources read the bindings in force,
 * the settings screen changes them, and they are saved with the other settings.
 *
 * Rules:
 * - Each keyboard action has two keys (a main and a second key, either may be empty); each
 *   action has one gamepad button (or none). A key or a button does one action only.
 * - **Conflicts swap.** Binding a key that another action uses gives that action this slot's
 *   old key (both keep working, and the screen says what moved). If this slot was empty, the
 *   other action loses the key, **unless** that would leave a driving control (throttle, brake,
 *   steer left, steer right) with no key at all: then the change is **refused** and nothing
 *   moves. The same for buttons (refused if the throttle or brake would lose its only button;
 *   the stick always steers).
 * - **Reserved:** Escape always pauses and backs out of menus, so no player can lock themselves
 *   out; F11 is fullscreen (and the browser's); the Start button always pauses. They can't be
 *   bound to anything else.
 * - Menus keep working with any binding: the arrows, Enter, Space, Escape and Backspace always
 *   navigate (and the D-pad, Ⓐ, Ⓑ and Start on a pad); the steer and throttle/brake keys also
 *   move through menus, as W A S D do by default.
 */
import type { InputAction } from "./input-source.js";

/** The actions a player can rebind. */
export type BindableAction =
  | "throttle"
  | "brake"
  | "steerLeft"
  | "steerRight"
  | "pause"
  | "pitService"
  | "toggleTyres"
  | "toggleStandings"
  | "toggleMute"
  | "toggleDebug";

/** In the order of the Controls tab. */
export const BINDABLE_ACTIONS: readonly BindableAction[] = [
  "throttle",
  "brake",
  "steerLeft",
  "steerRight",
  "pause",
  "pitService",
  "toggleTyres",
  "toggleStandings",
  "toggleMute",
  "toggleDebug",
];

export const ACTION_LABELS: Readonly<Record<BindableAction, string>> = {
  throttle: "Throttle",
  brake: "Brake · reverse",
  steerLeft: "Steer left",
  steerRight: "Steer right",
  pause: "Pause",
  pitService: "Pit service",
  toggleTyres: "Tyre panel",
  toggleStandings: "Standings",
  toggleMute: "Mute",
  toggleDebug: "Debug overlay",
};

/** The driving controls: each must keep at least one key (and throttle/brake one button). */
const DRIVING: ReadonlySet<BindableAction> = new Set([
  "throttle",
  "brake",
  "steerLeft",
  "steerRight",
]);
const PAD_REQUIRED: ReadonlySet<BindableAction> = new Set(["throttle", "brake"]);

/** Two keys per action (`KeyboardEvent.code` values, or null for none). */
export type KeyPair = readonly [string | null, string | null];

export interface Bindings {
  readonly keys: Readonly<Record<BindableAction, KeyPair>>;
  /** Standard-mapping button index per action, or null. */
  readonly buttons: Readonly<Record<BindableAction, number | null>>;
}

/** Standard-mapping buttons (https://w3c.github.io/gamepad/#remapping). */
export const PAD = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  leftBumper: 4,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  back: 8,
  start: 9,
  leftStick: 10,
  rightStick: 11,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
  home: 16,
} as const;

/** The defaults: exactly the controls before rebinding (docs/game-design/controls.md). */
export const DEFAULT_BINDINGS: Bindings = {
  keys: {
    throttle: ["KeyW", "ArrowUp"],
    brake: ["KeyS", "ArrowDown"],
    steerLeft: ["KeyA", "ArrowLeft"],
    steerRight: ["KeyD", "ArrowRight"],
    pause: ["KeyP", null],
    pitService: ["KeyR", null],
    toggleTyres: ["KeyT", null],
    toggleStandings: ["KeyL", null],
    toggleMute: ["KeyM", null],
    toggleDebug: ["F3", null],
  },
  buttons: {
    throttle: PAD.rightTrigger,
    brake: PAD.leftTrigger,
    steerLeft: PAD.dpadLeft,
    steerRight: PAD.dpadRight,
    pause: null,
    pitService: PAD.rightBumper,
    toggleTyres: PAD.x,
    toggleStandings: PAD.y,
    toggleMute: null,
    toggleDebug: PAD.back,
  },
};

/** Keys that can't be bound: Escape (always pause and back) and F11 (fullscreen). */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(["Escape", "F11"]);
/** Buttons that can't be bound: Start (always pause); Home belongs to the system. */
export const RESERVED_BUTTONS: ReadonlySet<number> = new Set([PAD.start, PAD.home]);
/** Buttons on a standard pad. */
export const BUTTON_COUNT = 17;

/** Menu keys that always work, whatever the bindings. */
export const MENU_KEYS: Readonly<Record<string, readonly InputAction[]>> = {
  Escape: ["pause", "back"],
  Enter: ["confirm"],
  NumpadEnter: ["confirm"],
  Space: ["confirm"],
  Backspace: ["back"],
  ArrowLeft: ["left"],
  ArrowRight: ["right"],
  ArrowUp: ["up"],
  ArrowDown: ["down"],
};

/** Menu buttons that always work: the D-pad, Ⓐ, Ⓑ and Start. */
export const MENU_BUTTONS: readonly (readonly [number, readonly InputAction[]])[] = [
  [PAD.start, ["pause", "confirm"]],
  [PAD.a, ["confirm"]],
  [PAD.b, ["back"]],
  [PAD.dpadLeft, ["left"]],
  [PAD.dpadRight, ["right"]],
  [PAD.dpadUp, ["up"]],
  [PAD.dpadDown, ["down"]],
];

/** What each bound key or button does besides driving: its one-shot action. */
const ACTION_OF: Readonly<Partial<Record<BindableAction, InputAction>>> = {
  pause: "pause",
  pitService: "pitService",
  toggleTyres: "toggleTyres",
  toggleStandings: "toggleStandings",
  toggleMute: "toggleMute",
  toggleDebug: "toggleDebug",
};
/** The menu direction a driving key also gives (W A S D move through menus by default). */
const MENU_OF: Readonly<Partial<Record<BindableAction, InputAction>>> = {
  throttle: "up",
  brake: "down",
  steerLeft: "left",
  steerRight: "right",
};

/**
 * The one-shot actions of every key under these bindings: the menu keys, plus each bound
 * key's action (and a driving key's menu direction, unless the key is a menu key already).
 */
export function keyActions(bindings: Bindings): ReadonlyMap<string, readonly InputAction[]> {
  const out = new Map<string, InputAction[]>();
  for (const [code, actions] of Object.entries(MENU_KEYS)) out.set(code, [...actions]);
  for (const action of BINDABLE_ACTIONS) {
    for (const code of bindings.keys[action]) {
      if (code === null) continue;
      const extra = ACTION_OF[action] ?? (code in MENU_KEYS ? undefined : MENU_OF[action]);
      if (extra === undefined) continue;
      const list = out.get(code) ?? [];
      if (!list.includes(extra)) list.push(extra);
      out.set(code, list);
    }
  }
  return out;
}

/** The one-shot actions of every button: the menu buttons, plus each bound button's action. */
export function buttonActions(bindings: Bindings): ReadonlyMap<number, readonly InputAction[]> {
  const out = new Map<number, InputAction[]>();
  for (const [button, actions] of MENU_BUTTONS) out.set(button, [...actions]);
  for (const action of BINDABLE_ACTIONS) {
    const button = bindings.buttons[action];
    const extra = ACTION_OF[action];
    if (button === null || extra === undefined) continue;
    const list = out.get(button) ?? [];
    if (!list.includes(extra)) list.push(extra);
    out.set(button, list);
  }
  return out;
}

/** What a rebind did, for the screen's message. */
export type RebindResult =
  | { readonly kind: "set" }
  | { readonly kind: "unchanged" }
  | { readonly kind: "swapped"; readonly other: BindableAction }
  | { readonly kind: "moved"; readonly other: BindableAction }
  | {
      readonly kind: "refused";
      readonly reason: "reserved" | "lastKey";
      readonly other?: BindableAction;
    };

export interface Rebound {
  readonly bindings: Bindings;
  readonly result: RebindResult;
}

function withKeys(b: Bindings, patch: Partial<Record<BindableAction, KeyPair>>): Bindings {
  return { ...b, keys: { ...b.keys, ...patch } };
}

function setSlot(pair: KeyPair, slot: 0 | 1, code: string | null): KeyPair {
  return slot === 0 ? [code, pair[1]] : [pair[0], code];
}

/** Binds `code` to `action`'s key `slot` (0 main, 1 second), by the rules above. */
export function rebindKey(b: Bindings, action: BindableAction, slot: 0 | 1, code: string): Rebound {
  if (RESERVED_KEYS.has(code))
    return { bindings: b, result: { kind: "refused", reason: "reserved" } };
  const mine = b.keys[action];
  const old = mine[slot];
  if (old === code) return { bindings: b, result: { kind: "unchanged" } };
  // The same action's other slot: swap the two slots.
  const otherSlot: 0 | 1 = slot === 0 ? 1 : 0;
  if (mine[otherSlot] === code) {
    const swapped = setSlot(setSlot(mine, slot, code), otherSlot, old);
    return { bindings: withKeys(b, { [action]: swapped }), result: { kind: "set" } };
  }
  const owner = BINDABLE_ACTIONS.find((a) => a !== action && b.keys[a].includes(code));
  if (owner === undefined) {
    return {
      bindings: withKeys(b, { [action]: setSlot(mine, slot, code) }),
      result: { kind: "set" },
    };
  }
  const theirs = b.keys[owner];
  const theirSlot: 0 | 1 = theirs[0] === code ? 0 : 1;
  const theirsNext = setSlot(theirs, theirSlot, old);
  if (old === null && DRIVING.has(owner) && theirsNext.every((k) => k === null)) {
    return { bindings: b, result: { kind: "refused", reason: "lastKey", other: owner } };
  }
  return {
    bindings: withKeys(b, { [action]: setSlot(mine, slot, code), [owner]: theirsNext }),
    result: old === null ? { kind: "moved", other: owner } : { kind: "swapped", other: owner },
  };
}

/** Binds gamepad `button` to `action`, by the rules above. */
export function rebindButton(b: Bindings, action: BindableAction, button: number): Rebound {
  if (
    RESERVED_BUTTONS.has(button) ||
    !Number.isInteger(button) ||
    button < 0 ||
    button >= BUTTON_COUNT
  ) {
    return { bindings: b, result: { kind: "refused", reason: "reserved" } };
  }
  const old = b.buttons[action];
  if (old === button) return { bindings: b, result: { kind: "unchanged" } };
  const owner = BINDABLE_ACTIONS.find((a) => a !== action && b.buttons[a] === button);
  if (owner === undefined) {
    return {
      bindings: { ...b, buttons: { ...b.buttons, [action]: button } },
      result: { kind: "set" },
    };
  }
  if (old === null && PAD_REQUIRED.has(owner)) {
    return { bindings: b, result: { kind: "refused", reason: "lastKey", other: owner } };
  }
  return {
    bindings: { ...b, buttons: { ...b.buttons, [action]: button, [owner]: old } },
    result: old === null ? { kind: "moved", other: owner } : { kind: "swapped", other: owner },
  };
}

/** Back to the defaults. */
export function resetBindings(): Bindings {
  return DEFAULT_BINDINGS;
}

const CODE = /^[A-Za-z0-9]{1,32}$/;

/**
 * Bindings from saved settings: every slot is checked on its own (a valid code or null; a
 * button index on a standard pad or null), and the result must hold no key or button twice,
 * no reserved one, and a key for every driving control (and a button for throttle and brake);
 * otherwise the defaults are used whole, so a damaged save can never lock a player out.
 */
export function parseBindings(raw: unknown): Bindings {
  if (!raw || typeof raw !== "object") return DEFAULT_BINDINGS;
  const r = raw as { keys?: Record<string, unknown>; buttons?: Record<string, unknown> };
  const keys = {} as Record<BindableAction, KeyPair>;
  const buttons = {} as Record<BindableAction, number | null>;
  const code = (v: unknown) => (typeof v === "string" && CODE.test(v) ? v : null);
  for (const action of BINDABLE_ACTIONS) {
    const pair = r.keys?.[action];
    keys[action] = Array.isArray(pair)
      ? [code(pair[0]), code(pair[1])]
      : DEFAULT_BINDINGS.keys[action];
    const button = r.buttons?.[action];
    buttons[action] =
      button === null
        ? null
        : typeof button === "number" &&
            Number.isInteger(button) &&
            button >= 0 &&
            button < BUTTON_COUNT
          ? button
          : DEFAULT_BINDINGS.buttons[action];
  }
  const allKeys = BINDABLE_ACTIONS.flatMap((a) => keys[a].filter((k): k is string => k !== null));
  const allButtons = BINDABLE_ACTIONS.map((a) => buttons[a]).filter((v): v is number => v !== null);
  const valid =
    new Set(allKeys).size === allKeys.length &&
    new Set(allButtons).size === allButtons.length &&
    !allKeys.some((k) => RESERVED_KEYS.has(k)) &&
    !allButtons.some((v) => RESERVED_BUTTONS.has(v)) &&
    [...DRIVING].every((a) => keys[a].some((k) => k !== null)) &&
    [...PAD_REQUIRED].every((a) => buttons[a] !== null);
  return valid ? { keys, buttons } : DEFAULT_BINDINGS;
}

/** True if the bindings are the defaults. */
export function isDefault(b: Bindings): boolean {
  return JSON.stringify(b) === JSON.stringify(DEFAULT_BINDINGS);
}

const KEY_NAMES: Readonly<Record<string, string>> = {
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Space: "Space",
  Enter: "Enter",
  NumpadEnter: "Num Enter",
  Backspace: "Backspace",
  Tab: "Tab",
  ShiftLeft: "Left Shift",
  ShiftRight: "Right Shift",
  ControlLeft: "Left Ctrl",
  ControlRight: "Right Ctrl",
  AltLeft: "Left Alt",
  AltRight: "Right Alt",
  MetaLeft: "Left ⊞",
  MetaRight: "Right ⊞",
  CapsLock: "Caps Lock",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  Backslash: "\\",
  Comma: ",",
  Period: ".",
  Slash: "/",
  IntlBackslash: "\\",
  PageUp: "Page Up",
  PageDown: "Page Down",
  Insert: "Insert",
  Delete: "Delete",
  Home: "Home",
  End: "End",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadDecimal: "Num .",
};

/**
 * A key's name for the screens. `KeyboardEvent.code` names the key's place on a US layout, so
 * on another layout (AZERTY) the letter shown can differ from the printed one.
 * TODO: show the player's layout's letter (`navigator.keyboard.getLayoutMap()`, Chromium only).
 */
export function keyLabel(code: string | null): string {
  if (code === null) return "—";
  const named = KEY_NAMES[code];
  if (named !== undefined) return named;
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1] ?? code;
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) return digit[1] ?? code;
  const numpad = /^Numpad([0-9])$/.exec(code);
  if (numpad) return `Num ${numpad[1]}`;
  return code;
}

const BUTTON_NAMES: readonly string[] = [
  "Ⓐ",
  "Ⓑ",
  "Ⓧ",
  "Ⓨ",
  "LB",
  "RB",
  "LT",
  "RT",
  "Back",
  "Start",
  "L-stick press",
  "R-stick press",
  "D-pad ↑",
  "D-pad ↓",
  "D-pad ←",
  "D-pad →",
  "Home",
];

/** A button's name for the screens (Xbox names, as the standard mapping lays them out). */
export function buttonLabel(button: number | null): string {
  if (button === null) return "—";
  return BUTTON_NAMES[button] ?? `Button ${button}`;
}

/** An action's keys for the screens: "W or ↑", "P", or "—". */
export function keysText(b: Bindings, action: BindableAction): string {
  const names = b.keys[action].filter((k): k is string => k !== null).map(keyLabel);
  return names.length === 0 ? "—" : names.join(" or ");
}

/** The two steering keys as a pair: "A / D or ← / →". */
export function steerKeysText(b: Bindings): string {
  const pairs = [0, 1]
    .map((i) => [b.keys.steerLeft[i] ?? null, b.keys.steerRight[i] ?? null] as const)
    .filter(([l, r]) => l !== null || r !== null)
    .map(([l, r]) => `${keyLabel(l)} / ${keyLabel(r)}`);
  return pairs.length === 0 ? "—" : pairs.join(" or ");
}

/** The driving keys for a one-line hint: "W A S D or arrows", or the player's own keys. */
export function driveKeysText(b: Bindings): string {
  const order = ["throttle", "steerLeft", "brake", "steerRight"] as const;
  const slot = (i: 0 | 1) => order.map((a) => b.keys[a][i] ?? null);
  const words = (keys: readonly (string | null)[]) =>
    keys.every((k) => k === null) ? undefined : keys.map(keyLabel).join(" ");
  const arrows = ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"];
  const second = slot(1);
  const secondText = second.every((k, i) => k === arrows[i]) ? "arrows" : words(second);
  return [words(slot(0)), secondText].filter((t) => t !== undefined).join(" or ");
}

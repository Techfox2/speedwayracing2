/**
 * First-race hints (prompt 18 part C): short tips that show once each, the first time they
 * apply ("Tap to steer" at the start, "Tuck in behind a car to draft" in the first draft, "Tyres
 * worn: box this lap?" when the HUD first suggests a stop, and how to reverse when the car is
 * stuck). Each hint is remembered in the platform's storage once shown, so it never shows
 * again; the settings screen can switch them off. One hint at a time.
 */
import { type Bindings, buttonLabel, DEFAULT_BINDINGS, keyLabel } from "../input/bindings.js";
import type { KeyValueStore } from "../platform/platform.js";
import { el, setVisible } from "./dom.js";

export type HintId = "steer" | "draft" | "tyres" | "reverse";

/** A hint's text; the reverse hint names the player's own brake keys and button. */
export function hintText(id: HintId, b: Bindings = DEFAULT_BINDINGS): string {
  switch (id) {
    case "steer":
      return "Tap to steer: short taps for small corrections, quick taps through the turns";
    case "draft":
      return "Tuck in behind a car to draft: you gain speed on it, then pull out to pass";
    case "tyres":
      return "Tyres worn: box this lap? Drive into the pit lane, the stop is automatic";
    case "reverse": {
      const brake = [
        ...b.keys.brake.filter((k) => k !== null).map((k) => keyLabel(k)),
        ...(b.buttons.brake === null ? [] : [buttonLabel(b.buttons.brake)]),
      ].join(" / ");
      return `Stuck? Stop, then keep holding brake (${brake}) to reverse`;
    }
  }
}

/** Storage key: the hints already shown. Neutral on purpose: never the game's name. */
export const HINTS_KEY = "hints.v1";
/** A hint shows this long, s. */
export const HINT_SECONDS = 6;
/** At least this long between two hints, s. */
export const HINT_GAP_SECONDS = 3;
/** "Tap to steer" shows this long after the start, s. */
const STEER_AFTER = 1;
/** The draft hint needs this much draft, 0..1, and this much race time, s. */
const DRAFT_LEVEL = 0.25;
const DRAFT_AFTER = 8;
/** The reverse hint: stopped (under this speed, m/s) this long, s, after this race time, s. */
const STUCK_SPEED = 0.5;
const STUCK_SECONDS = 3;
const STUCK_AFTER = 5;

/** What the hints look at each frame of a race. */
export interface HintFrame {
  /** Seconds since the start (0 during the countdown). */
  readonly raceSeconds: number;
  readonly countdown: number;
  readonly finished: boolean;
  readonly speed: number;
  readonly draft: number;
  /** The HUD's "Box this lap?" hint shows. */
  readonly boxHint: boolean;
}

const ALL: readonly HintId[] = ["steer", "draft", "tyres", "reverse"];

export function loadSeenHints(store: KeyValueStore): Set<HintId> {
  try {
    const raw = store.get(HINTS_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(ALL.filter((id) => parsed.includes(id)));
  } catch {
    return new Set();
  }
}

export function saveSeenHints(store: KeyValueStore, seen: ReadonlySet<HintId>): void {
  store.set(HINTS_KEY, JSON.stringify(ALL.filter((id) => seen.has(id))));
}

/** Decides which hint shows when (pure: no DOM, no storage; see `HintToast`). */
export class FirstRaceHints {
  private showing: HintId | undefined;
  private left = 0;
  private gap = 0;
  private stuck = 0;

  constructor(
    /** Hints already shown (this set is updated as hints show). */
    readonly seen: Set<HintId>,
  ) {}

  /** The hint showing now, if any. */
  get current(): HintId | undefined {
    return this.showing;
  }

  /** A new race: nothing showing (the seen hints stay seen). */
  reset(): void {
    this.showing = undefined;
    this.left = 0;
    this.gap = 0;
    this.stuck = 0;
  }

  /**
   * One frame of `dt` s. Returns the hint that starts showing this frame (to show and to
   * save as seen), if one does.
   */
  update(frame: HintFrame, dt: number, enabled: boolean): HintId | undefined {
    const racing = frame.countdown === 0 && !frame.finished;
    this.stuck = racing && Math.abs(frame.speed) < STUCK_SPEED ? this.stuck + dt : 0;
    if (this.showing) {
      this.left -= dt;
      if (this.left > 0 && racing && enabled) return undefined;
      this.showing = undefined;
      this.gap = HINT_GAP_SECONDS;
    }
    this.gap = Math.max(0, this.gap - dt);
    if (!enabled || !racing || this.gap > 0) return undefined;
    const due = (id: HintId, when: boolean) => when && !this.seen.has(id);
    const next = ALL.find((id) =>
      due(
        id,
        id === "steer"
          ? frame.raceSeconds >= STEER_AFTER
          : id === "draft"
            ? frame.draft >= DRAFT_LEVEL && frame.raceSeconds >= DRAFT_AFTER
            : id === "tyres"
              ? frame.boxHint
              : this.stuck >= STUCK_SECONDS && frame.raceSeconds >= STUCK_AFTER,
      ),
    );
    if (next === undefined) return undefined;
    this.showing = next;
    this.left = HINT_SECONDS;
    this.seen.add(next);
    return next;
  }
}

/**
 * The hint on screen: a slanted tip block near the top of the race view. Also used for the
 * "running slowly" suggestion (prompt 18 part D) with its own `field`.
 */
export class HintToast {
  private readonly root: HTMLElement;
  private readonly text: HTMLElement;

  constructor(container: HTMLElement, field = "first-race-hint") {
    this.root = el("div", "first-race-hint");
    this.root.dataset.field = field;
    this.root.setAttribute("role", "status");
    this.text = el("span", "hint-text");
    this.root.append(el("span", "hint-tag", "Tip"), this.text);
    container.append(this.root);
    setVisible(this.root, false);
  }

  /** Shows a hint (its text under these bindings), or hides the block (undefined). */
  show(hint: HintId | undefined, bindings: Bindings = DEFAULT_BINDINGS): void {
    this.message(hint, hint && hintText(hint, bindings));
  }

  /** Shows a message under a key, or hides the block (undefined). */
  message(key: string | undefined, text = ""): void {
    if (key === undefined) {
      setVisible(this.root, false);
      delete this.root.dataset.hint;
      return;
    }
    this.text.textContent = text;
    this.root.dataset.hint = key;
    setVisible(this.root, true);
  }
}

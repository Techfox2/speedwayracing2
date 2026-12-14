/**
 * The game's audio (prompt 18 part B): one AudioContext, made on the player's first key press
 * or click (browsers only let a page start audio after a gesture), with a bus per volume
 * setting. Mute and a hidden tab suspend the context (no audio work at all); a paused race
 * silences the race sounds but keeps the menu sounds. Every sound is synthesised (./synth.ts),
 * so there are no audio files to load.
 *
 *   master ─┬─ game ─┬─ engines   (engine volume)
 *           │        └─ effects   (effects volume: tyres, wind, crowd, impacts, pit, beeps)
 *           ├─ ui                 (effects volume: menu clicks)
 *           └─ music              (music volume: the menu loop)
 */
import type { GameSettings } from "../ui/settings.js";
import { MenuMusic } from "./music.js";
import { type RaceAudioFrame, RaceSounds } from "./race-sounds.js";
import { glide, makeNoise, type UiSound, uiSound } from "./synth.js";

export type AudioMode = "menu" | "race" | "paused";

/** What the e2e tests read: the audio graph's state (never the sound itself). */
export interface AudioState {
  /** "none" until the first key press or click. */
  readonly context: AudioContextState | "none";
  readonly muted: boolean;
  readonly mode: AudioMode;
  /** The master gain's target (0 when muted). */
  readonly master: number;
  /** The race sounds exist (a race is on), and how many engine voices sound. */
  readonly race: boolean;
  readonly voices: number;
  readonly music: boolean;
}

/** Volume slider (0..1) to gain: squared, so the slider feels even to the ear. */
const gainOf = (volume: number) => volume * volume;
/** The music sits under the game. */
const MUSIC_LEVEL = 0.6;

interface Graph {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly game: GainNode;
  readonly engines: GainNode;
  readonly effects: GainNode;
  readonly ui: GainNode;
  readonly music: GainNode;
  readonly noise: { white: AudioBuffer; crackle: AudioBuffer };
  readonly menuMusic: MenuMusic;
}

export class GameAudio {
  private graph: Graph | undefined;
  private race: RaceSounds | undefined;
  private mode: AudioMode = "menu";
  private hidden = false;

  constructor(
    /** Makes the AudioContext (the platform layer's); undefined if the browser has none. */
    private readonly createContext: () => AudioContext | undefined,
    private settings: GameSettings,
  ) {}

  get muted(): boolean {
    return this.settings.muted;
  }

  /**
   * Call on every key press, click or tap: the first makes the AudioContext (within the
   * gesture, as browsers ask); later ones resume it if the browser suspended it.
   */
  unlock(): void {
    if (!this.graph) {
      let ctx: AudioContext | undefined;
      try {
        ctx = this.createContext();
      } catch {
        ctx = undefined;
      }
      if (!ctx) return;
      this.graph = this.build(ctx);
      this.applySettings();
      this.applyMode();
    }
    this.syncRunning();
  }

  private build(ctx: AudioContext): Graph {
    const gain = (to: AudioNode, value = 1) => {
      const g = ctx.createGain();
      g.gain.value = value;
      g.connect(to);
      return g;
    };
    // A gentle limiter on the master, so many sounds at once never clip.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    const master = gain(limiter, 0);
    const game = gain(master);
    const noise = makeNoise(ctx);
    const music = gain(master, 0);
    return {
      ctx,
      master,
      game,
      engines: gain(game),
      effects: gain(game),
      ui: gain(master),
      music,
      noise,
      menuMusic: new MenuMusic(ctx, music, noise.white),
    };
  }

  /** New volumes or mute (from the settings screen or the mute key). */
  setSettings(settings: GameSettings): void {
    this.settings = settings;
    this.applySettings();
    this.syncRunning();
  }

  private applySettings(): void {
    const g = this.graph;
    if (!g) return;
    const s = this.settings;
    // Muting sets the master at once (the context is suspended right after).
    if (s.muted) g.master.gain.setValueAtTime(0, g.ctx.currentTime);
    else glide(g.master.gain, gainOf(s.masterVolume), g.ctx, 0.03);
    glide(g.engines.gain, gainOf(s.engineVolume), g.ctx);
    glide(g.effects.gain, gainOf(s.effectsVolume), g.ctx);
    glide(g.ui.gain, gainOf(s.effectsVolume), g.ctx);
    this.applyMusic();
  }

  private applyMusic(): void {
    const g = this.graph;
    if (!g) return;
    const on = this.mode === "menu" && this.settings.musicVolume > 0;
    glide(g.music.gain, on ? gainOf(this.settings.musicVolume) * MUSIC_LEVEL : 0, g.ctx, 0.3);
    if (on) g.menuMusic.start();
    else g.menuMusic.stop();
  }

  /** The tab was hidden or shown again: a hidden tab makes no sound and no audio work. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.syncRunning();
  }

  private syncRunning(): void {
    const ctx = this.graph?.ctx;
    if (!ctx) return;
    const run = !this.hidden && !this.settings.muted;
    // Either call can be refused by the browser (no gesture yet): the next gesture retries.
    if (run && ctx.state === "suspended") ctx.resume().catch(() => {});
    if (!run && ctx.state === "running") ctx.suspend().catch(() => {});
  }

  /**
   * Menus (music, no race sounds), a race (race sounds, no music) or a paused race (race
   * sounds silenced, menu sounds on). Cheap to call every frame: only a change does work.
   */
  setMode(mode: AudioMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.applyMode();
  }

  private applyMode(): void {
    const mode = this.mode;
    const g = this.graph;
    if (!g) return;
    if (mode === "menu") {
      this.race?.dispose();
      this.race = undefined;
    } else if (!this.race) {
      this.race = new RaceSounds(g.ctx, g.engines, g.effects, g.noise);
    }
    glide(g.game.gain, mode === "race" ? 1 : 0, g.ctx, 0.05);
    this.applyMusic();
  }

  /** The race sounds want a frame now (a race runs and the audio plays). */
  get racing(): boolean {
    return this.mode === "race" && this.race !== undefined && this.graph?.ctx.state === "running";
  }

  /** Once per frame in a race: engines, tyres, wind, crowd, pit and the race beeps. */
  updateRace(frame: RaceAudioFrame, dt: number): void {
    if (this.racing) this.race?.update(frame, dt);
  }

  /** A new race: the race sounds start again from the grid (no left-over gears or cheers). */
  newRace(): void {
    this.race?.dispose();
    this.race = undefined;
    this.applyMode();
  }

  /** Once per frame: keeps the menu music scheduled. */
  tick(): void {
    if (this.graph?.ctx.state === "running") this.graph.menuMusic.update();
  }

  /** A menu click, confirm or back. */
  ui(kind: UiSound): void {
    const g = this.graph;
    if (g && g.ctx.state === "running") uiSound(g.ctx, g.ui, kind);
  }

  state(): AudioState {
    const g = this.graph;
    return {
      context: g ? g.ctx.state : "none",
      muted: this.settings.muted,
      mode: this.mode,
      master: g ? (this.settings.muted ? 0 : gainOf(this.settings.masterVolume)) : 0,
      race: this.race !== undefined,
      voices: this.race?.voices ?? 0,
      music: g?.menuMusic.playing ?? false,
    };
  }
}

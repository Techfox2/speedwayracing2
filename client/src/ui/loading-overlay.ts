import { LEAGUE } from "@game/shared";
import { LEAGUE_ART_URLS } from "../render/decals.js";
import { el, leagueMark, setVisible } from "./dom.js";

/**
 * Shown while the 3D models load. If a model is missing or broken it turns into an error
 * message with a reload button, instead of leaving a blank screen.
 */
export class LoadingOverlay {
  private readonly root: HTMLElement;
  private readonly status: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly panel: HTMLElement;

  constructor(container: HTMLElement, gameName: string) {
    this.root = el("div", "screen loading-screen");
    this.root.dataset.screen = "loading";
    this.panel = el("div", "panel");
    this.status = el("p", "subtitle", "Loading 3D models…");
    const track = el("div", "loading-bar");
    this.bar = el("div", "loading-fill");
    track.append(this.bar);
    this.panel.append(
      leagueMark(LEAGUE_ART_URLS.wordmark, LEAGUE.name),
      el("h1", "title", gameName),
      this.status,
      track,
    );
    this.root.append(this.panel);
    container.append(this.root);
  }

  progress(fraction: number): void {
    const percent = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
    this.bar.style.width = `${percent}%`;
    this.status.textContent = `Loading 3D models… ${percent}%`;
  }

  /** Replaces the progress bar with an error message and a reload button. */
  fail(message: string, onReload: () => void): void {
    this.root.dataset.screen = "error";
    this.panel.replaceChildren(
      el("h2", "title", "Couldn't load the game"),
      el("p", "reason", message),
      el("p", "hint", "Check your connection and try again."),
    );
    const reload = el("button", "primary", "Reload");
    reload.type = "button";
    reload.addEventListener("click", onReload);
    this.panel.append(reload);
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }
}

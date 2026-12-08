import { el, setVisible } from "./dom.js";

export class PauseOverlay {
  private readonly root: HTMLElement;
  private readonly reason: HTMLElement;

  constructor(container: HTMLElement) {
    this.root = el("div", "pause-overlay");
    this.root.dataset.screen = "pause";
    const box = el("div", "panel");
    this.reason = el("p", "reason");
    box.append(
      el("h2", "title", "Paused"),
      this.reason,
      el("p", "hint", "Esc / P / Start to continue"),
    );
    this.root.append(box);
    container.append(this.root);
    setVisible(this.root, false);
  }

  show(reason?: string): void {
    this.reason.textContent = reason ?? "";
    setVisible(this.reason, reason !== undefined);
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }
}

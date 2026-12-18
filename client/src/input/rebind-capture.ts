/**
 * Rebinding (prompt 20 part B): while the Controls tab waits for "press the new key" or "press
 * the new button", the keyboard and gamepad sources hand the next press here instead of
 * turning it into game actions. Escape (or Start on a pad) cancels.
 */
export type CapturedPress =
  | { readonly kind: "key"; readonly code: string }
  | { readonly kind: "button"; readonly button: number }
  | { readonly kind: "cancel" };

export class RebindCapture {
  /** What the screen waits for, or undefined when no rebind is going on. */
  private waiting: "key" | "button" | undefined;
  private handler: ((press: CapturedPress) => void) | undefined;

  get listening(): "key" | "button" | undefined {
    return this.waiting;
  }

  /** Waits for the next key or button; `onPress` gets it (or a cancel) once. */
  listen(kind: "key" | "button", onPress: (press: CapturedPress) => void): void {
    this.waiting = kind;
    this.handler = onPress;
  }

  /** Stops waiting without a press (the screen closed, another row was clicked). */
  stop(): void {
    this.waiting = undefined;
    this.handler = undefined;
  }

  /** Called by the input sources with the press they captured. */
  take(press: CapturedPress): void {
    const handler = this.handler;
    this.stop();
    handler?.(press);
  }
}

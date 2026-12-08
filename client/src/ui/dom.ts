/** Tiny DOM helpers for the plain HTML/CSS overlays. Text is always set as text, never HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function setVisible(node: HTMLElement, visible: boolean): void {
  node.hidden = !visible;
}

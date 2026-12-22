/**
 * Scrolling areas (prompt 22): a page too long for its window scrolls inside its own area, and
 * a sign under (or over) the area says that there is more. `watchScroll` puts the sign beside
 * the area, keeps it true while the page changes, and keeps the focused item in view, so
 * keyboard and gamepad players never lose it.
 */
import { el } from "./dom.js";

/** How far from an edge still counts as at the edge, px. */
const EDGE = 2;
/** Heights are whole pixels: one more than the room may only be rounding. */
const ROUNDING = 1;

export function watchScroll(area: HTMLElement): void {
  const sign = el("div", "scroll-sign");
  sign.setAttribute("aria-hidden", "true");
  sign.hidden = true;
  area.after(sign);

  let queued = false;
  const update = () => {
    queued = false;
    // Measured without the sign's own room, so the sign can't be the reason it is needed.
    const top = area.scrollTop;
    area.classList.remove("scrolls");
    const scrolls = area.clientHeight > 0 && area.scrollHeight > area.clientHeight + ROUNDING;
    area.classList.toggle("scrolls", scrolls);
    if (scrolls) area.scrollTop = top;
    sign.hidden = !scrolls;
    if (!scrolls) return;
    const atTop = area.scrollTop <= EDGE;
    const atEnd = area.scrollTop + area.clientHeight >= area.scrollHeight - EDGE;
    const text = atEnd ? "▲ More above" : atTop ? "▼ More below" : "▲ ▼ More";
    if (sign.textContent !== text) sign.textContent = text;
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  area.addEventListener("scroll", queue, { passive: true });
  new ResizeObserver(queue).observe(area);
  new MutationObserver((changes) => {
    queue();
    // The item that has just taken the focus comes into view.
    for (const { type, target } of changes) {
      if (type !== "attributes" || !(target instanceof HTMLElement)) continue;
      if (target.classList.contains("focused")) target.scrollIntoView({ block: "nearest" });
    }
  }).observe(area, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "hidden"],
  });
}

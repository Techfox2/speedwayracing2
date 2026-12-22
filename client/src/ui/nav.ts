/**
 * Moving the focus between a page's controls (prompt 22): the arrow keys and the D-pad go to
 * the nearest control in that direction, judged by where the controls are drawn. One rule for
 * every page, so a page never keeps its own table of what is next to what.
 */
export type Direction = "up" | "down" | "left" | "right";

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A control off to the side costs this many times its sideways distance. */
const SIDE_COST = 3;
/** Controls this close to overlapping still count as beside each other, px. */
const SLACK = 2;

/** The gap between two ranges on one axis (0 when they overlap). */
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1);

/** The index of the box to go to from `from`, or undefined if there is none that way. */
export function nextInDirection(
  boxes: readonly Box[],
  from: number,
  direction: Direction,
): number | undefined {
  const a = boxes[from];
  if (!a) return undefined;
  const vertical = direction === "up" || direction === "down";
  const ahead = direction === "down" || direction === "right" ? 1 : -1;
  const middle = (b: Box) => (vertical ? (b.top + b.bottom) / 2 : (b.left + b.right) / 2);
  let best: number | undefined;
  let bestCost = Number.POSITIVE_INFINITY;
  boxes.forEach((b, i) => {
    if (i === from) return;
    // Ahead: its middle is past this one's, and it starts past this one's far half.
    const along = (middle(b) - middle(a)) * ahead;
    if (along <= SLACK) return;
    const clear = vertical
      ? gap(a.top, a.bottom, b.top, b.bottom)
      : gap(a.left, a.right, b.left, b.right);
    const side = vertical
      ? gap(a.left, a.right, b.left, b.right)
      : gap(a.top, a.bottom, b.top, b.bottom);
    // Overlapping both ways only happens to neighbours drawn at a slant.
    if (clear === 0 && side > SLACK) return;
    const offset = vertical
      ? Math.abs((b.left + b.right) / 2 - (a.left + a.right) / 2)
      : Math.abs((b.top + b.bottom) / 2 - (a.top + a.bottom) / 2);
    const cost = along + side * SIDE_COST + offset * 0.1;
    if (cost < bestCost) {
      best = i;
      bestCost = cost;
    }
  });
  return best;
}

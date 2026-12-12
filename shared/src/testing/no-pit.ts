import type { TrackDef } from "../track/types.js";

/**
 * The same track without its pit lane (prompt 15). Tests that drive across an oval's
 * infield (handling on the grass, cutting a lap, the apron) were written before the
 * infield held a pit lane; its walls would now stop those cars, so they use this.
 */
export function withoutPitLane(def: TrackDef): TrackDef {
  const { pit: _pit, ...rest } = def;
  return rest;
}

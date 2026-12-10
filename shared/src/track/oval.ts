/**
 * The oval helper (prompt 08), now one way of producing a track spec (ADR 0011): an oval's
 * few numbers go through the oval template (./oval-template.ts) and the track builder
 * (./builder.ts) like every other track. Kept for code and tests that build an oval from
 * numbers alone; the roster's ovals are specs in ./specs/.
 */
import { buildTrackDef } from "./builder.js";
import { type OvalLayout, ovalTemplatePieces } from "./oval-template.js";
import type { OvalTemplateSpec } from "./spec.js";
import type { TrackAiTuning, TrackDef } from "./types.js";

export type { Bend } from "./layout.js";
export { bendsOf, layoutCheckpoints, MAJOR_TURN_ANGLE, ovalCheckpoints } from "./layout.js";
export type { OvalLayout } from "./oval-template.js";

/** A turn: spiral in, constant-radius arc, spiral out. */
export type OvalTurnSpec = OvalTemplateSpec["turn"];
/** A tri-oval kink: a gentle left bend in the middle of the front straight. */
export type OvalKinkSpec = NonNullable<OvalTemplateSpec["kink"]>;

export interface OvalSpec extends OvalTemplateSpec {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly apronWidth: number;
  readonly wallHeight: number;
  /** The last gate this far before the line, m (so the last turn cannot be skipped). */
  readonly finalGateBeforeLine: number;
  readonly ai?: TrackAiTuning;
  /** Tyre wear factor of the surface (`TrackDef.tyreWear`; default 1). */
  readonly tyreWear?: number;
}

/** The definition and layout of an oval from its numbers (through the template and builder). */
export function ovalTrack(spec: OvalSpec): { readonly def: TrackDef; readonly layout: OvalLayout } {
  const { def } = buildTrackDef({
    id: spec.id,
    name: spec.name,
    width: spec.width,
    apronWidth: spec.apronWidth,
    wallHeight: spec.wallHeight,
    oval: spec,
    checkpoints: { auto: { finalGateBeforeLine: spec.finalGateBeforeLine } },
    ...(spec.ai ? { ai: spec.ai } : {}),
    ...(spec.tyreWear !== undefined ? { tyreWear: spec.tyreWear } : {}),
  });
  return { def, layout: ovalTemplatePieces(spec.id, spec).layout };
}

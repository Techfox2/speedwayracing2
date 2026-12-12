/**
 * Pure helpers for the dev-only track editor (prompt 14 part 3): small, immutable edits of
 * a `TrackSpec` (insert, delete, move and change pieces, close the loop) and the source text
 * of a spec file. No DOM, so they are unit tested.
 */
import type {
  PieceSpec,
  PitLaneSpec,
  RunoffSpec,
  StraightPiece,
  TrackSpec,
  TurnPiece,
} from "@game/shared";

/** The pieces of a spec (an oval template has none until converted). */
export function piecesOf(spec: TrackSpec): readonly PieceSpec[] {
  return spec.pieces ?? [];
}

function withPieces(spec: TrackSpec, pieces: readonly PieceSpec[]): TrackSpec {
  return { ...spec, pieces };
}

/** A new straight or turn to insert, sized to fit most layouts. */
export function newPiece(
  kind: "straight" | "turn",
  direction: "left" | "right" = "left",
): PieceSpec {
  if (kind === "straight") return { kind: "straight", length: 200 };
  return {
    kind: "turn",
    direction,
    radius: 80,
    angleDeg: 90,
    bankingDeg: 0,
    spiralIn: 20,
    spiralOut: 20,
  };
}

/** Inserts `piece` after index `after` (-1 = at the start). */
export function insertPiece(spec: TrackSpec, after: number, piece: PieceSpec): TrackSpec {
  const list = [...piecesOf(spec)];
  list.splice(after + 1, 0, piece);
  return withPieces(spec, list);
}

export function deletePiece(spec: TrackSpec, index: number): TrackSpec {
  return withPieces(
    spec,
    piecesOf(spec).filter((_, i) => i !== index),
  );
}

/** Moves piece `index` one place earlier (-1) or later (+1); out of range does nothing. */
export function movePiece(spec: TrackSpec, index: number, by: -1 | 1): TrackSpec {
  const list = [...piecesOf(spec)];
  const to = index + by;
  const a = list[index];
  const b = list[to];
  if (a === undefined || b === undefined) return spec;
  list[index] = b;
  list[to] = a;
  return withPieces(spec, list);
}

/**
 * Sets or clears (`undefined`) one field of piece `index`. Turning a straight into a turn
 * or back keeps the shared road fields and starts the rest from `newPiece`.
 */
export function setPieceField(
  spec: TrackSpec,
  index: number,
  field: string,
  value: unknown,
): TrackSpec {
  const list = [...piecesOf(spec)];
  const piece = list[index];
  if (piece === undefined) return spec;
  if (field === "kind") {
    list[index] = changeKind(piece, value as PieceSpec["kind"]);
    return withPieces(spec, list);
  }
  const next: Record<string, unknown> = { ...piece };
  if (value === undefined || value === "") delete next[field];
  else next[field] = value;
  list[index] = next as unknown as PieceSpec;
  return withPieces(spec, list);
}

function changeKind(piece: PieceSpec, kind: PieceSpec["kind"]): PieceSpec {
  if (piece.kind === kind) return piece;
  const road = {
    ...(piece.width !== undefined ? { width: piece.width } : {}),
    ...(piece.elevation !== undefined ? { elevation: piece.elevation } : {}),
    ...(piece.kerbs !== undefined ? { kerbs: piece.kerbs } : {}),
    ...(piece.runoff !== undefined ? { runoff: piece.runoff } : {}),
    ...(piece.label !== undefined ? { label: piece.label } : {}),
  };
  if (kind === "straight") return { ...(newPiece("straight") as StraightPiece), ...road };
  const base = piece.kind === "straight" ? (newPiece("turn") as TurnPiece) : piece;
  return { ...base, ...road, kind };
}

export type RunoffKey = "left" | "right" | "inside" | "outside";

/** Sets or clears one run-off override of piece `index` (surface or width). */
export function setRunoff(
  spec: TrackSpec,
  index: number,
  key: RunoffKey,
  field: keyof RunoffSpec,
  value: string | number | undefined,
): TrackSpec {
  const piece = piecesOf(spec)[index];
  if (piece === undefined) return spec;
  const runoff: Record<string, Partial<RunoffSpec>> = { ...(piece.runoff ?? {}) };
  const side: Record<string, unknown> = { ...(runoff[key] ?? {}) };
  if (value === undefined || value === "") delete side[field];
  else side[field] = value;
  if (Object.keys(side).length === 0) delete runoff[key];
  else runoff[key] = side as Partial<RunoffSpec>;
  return setPieceField(spec, index, "runoff", Object.keys(runoff).length > 0 ? runoff : undefined);
}

/**
 * The side a new pit lane goes on: the inside of the lap (an oval's infield; a road course
 * that runs clockwise has it on the right). An oval template always runs anticlockwise.
 */
export function insideSide(spec: TrackSpec): "left" | "right" {
  if (spec.oval) return "left";
  let turned = 0;
  for (const p of piecesOf(spec)) {
    if (p.kind === "straight") continue;
    const angle = Math.abs(p.angleDeg ?? 90);
    turned += p.direction === "left" ? angle : -angle;
  }
  return turned >= 0 ? "left" : "right";
}

/** Defaults for a new pit lane (prompt 15): long enough for 12 boxes, entry and exit. */
export const NEW_PIT_LANE: Omit<PitLaneSpec, "side"> = {
  entry: 220,
  exit: 160,
  speedLimitKmh: 80,
  boxes: 12,
};

/**
 * Adds a pit lane (on the inside), removes it (`patch` undefined), or changes its fields.
 * An empty optional field goes back to its default.
 */
export function setPitLane(
  spec: TrackSpec,
  patch: Partial<Record<keyof PitLaneSpec, string | number | undefined>> | undefined,
): TrackSpec {
  if (patch === undefined) {
    const { pit: _pit, ...rest } = spec;
    return rest;
  }
  const base: Record<string, unknown> = {
    ...(spec.pit ?? { side: insideSide(spec), ...NEW_PIT_LANE }),
  };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === "") {
      if (key === "taper" || key === "wallGap" || key === "laneWidth" || key === "boxSpacing")
        delete base[key];
    } else base[key] = value;
  }
  return { ...spec, pit: base as unknown as PitLaneSpec };
}

/**
 * Marks what the builder needs to close the loop, where the spec does not say: the longest
 * straight closes "along", the straight most nearly at right angles to it "across", and the
 * last turn closes the heading. Keeps every mark the spec already has.
 */
export function autoClose(spec: TrackSpec): TrackSpec {
  const list = [...piecesOf(spec)];
  const headings = pieceHeadings(spec);
  const straights = list
    .map((p, i) => ({ p, i }))
    .filter((x): x is { p: StraightPiece; i: number } => x.p.kind === "straight");
  const has = (mark: "along" | "across") => straights.some((x) => x.p.close === mark);
  const along =
    straights.find((x) => x.p.close === "along") ??
    [...straights].sort((a, b) => b.p.length - a.p.length)[0];
  if (along && !has("along")) list[along.i] = { ...along.p, close: "along" };
  if (along && !has("across")) {
    const h0 = headings[along.i] ?? 0;
    let best: { i: number; score: number } | undefined;
    for (const x of straights) {
      if (x.i === along.i) continue;
      const score = Math.abs(Math.sin((headings[x.i] ?? 0) - h0));
      if (score > 0.5 && (!best || score > best.score)) best = { i: x.i, score };
    }
    const target = best ? list[best.i] : undefined;
    if (best && target?.kind === "straight") list[best.i] = { ...target, close: "across" };
  }
  const turns = list.map((p, i) => ({ p, i })).filter((x) => x.p.kind !== "straight");
  if (!turns.some((x) => (x.p as TurnPiece).closesHeading)) {
    const last = turns[turns.length - 1];
    if (last) list[last.i] = { ...(last.p as TurnPiece), closesHeading: true };
  }
  return withPieces(spec, list);
}

/**
 * Heading at the start of each piece, radians, from the turn angles alone (a turn whose
 * angle the builder chooses counts as 90°): enough to tell which straights are parallel.
 */
export function pieceHeadings(spec: TrackSpec): number[] {
  let h = spec.start?.heading ?? 0;
  return piecesOf(spec).map((p) => {
    const at = h;
    if (p.kind !== "straight") {
      const deg = p.angleDeg ?? 90;
      h += ((p.direction === "left" ? 1 : -1) * deg * Math.PI) / 180;
    }
    return at;
  });
}

/** A valid spec id: lowercase letters, digits and dashes (also the file name). */
export function isSpecId(id: string): boolean {
  return /^[a-z][a-z0-9-]{1,48}$/.test(id) && !id.endsWith("-");
}

/** The constant a spec file exports: `dustvale-bowl` → `DUSTVALE_BOWL_SPEC`. */
export function specConstName(id: string): string {
  return `${id.toUpperCase().replace(/-/g, "_")}_SPEC`;
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** A value as a TypeScript literal (object keys unquoted where they can be). */
function literal(value: unknown, indent: string): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const inner = `${indent}  `;
    return `[\n${value.map((v) => `${inner}${literal(v, inner)},`).join("\n")}\n${indent}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return "{}";
    const inner = `${indent}  `;
    const lines = entries.map(
      ([k, v]) => `${inner}${IDENT.test(k) ? k : JSON.stringify(k)}: ${literal(v, inner)},`,
    );
    return `{\n${lines.join("\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
}

/** The whole spec file for `spec` (formatted by Biome after saving). */
export function specSource(spec: TrackSpec): string {
  return `import type { TrackSpec } from "../spec.js";

/** Spec of ${spec.name} (ADR 0011), saved by the track editor (prompt 14). */
export const ${specConstName(spec.id)}: TrackSpec = ${literal(spec, "")};
`;
}

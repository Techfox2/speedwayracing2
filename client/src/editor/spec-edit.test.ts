import {
  buildTrackSpec,
  pitLayout,
  TRACK_SPECS,
  TRACK_TEMPLATES,
  type TrackSpec,
} from "@game/shared";
import { pitIssues } from "@game/shared/testing";
import { describe, expect, it } from "vitest";
import { dragStartFor, handleValue } from "./plan-view.js";
import {
  autoClose,
  deletePiece,
  insertPiece,
  insideSide,
  isSpecId,
  movePiece,
  newPiece,
  piecesOf,
  setPieceField,
  setPitLane,
  setRunoff,
  specConstName,
  specSource,
} from "./spec-edit.js";

const road = () => TRACK_TEMPLATES["road-course"]();

describe("track editor spec edits (prompt 14 part 3)", () => {
  it("inserts, moves and deletes pieces without touching the original", () => {
    const spec = road();
    const n = piecesOf(spec).length;
    const added = insertPiece(spec, 0, newPiece("turn", "right"));
    expect(piecesOf(added)).toHaveLength(n + 1);
    expect(piecesOf(added)[1]).toMatchObject({ kind: "turn", direction: "right" });
    expect(piecesOf(spec)).toHaveLength(n);
    const moved = movePiece(added, 1, 1);
    expect(piecesOf(moved)[2]).toEqual(piecesOf(added)[1]);
    expect(movePiece(added, 0, -1)).toBe(added);
    expect(piecesOf(deletePiece(added, 1))).toEqual(piecesOf(spec));
  });

  it("sets and clears fields; changing the kind keeps the road fields", () => {
    const spec = road();
    const longer = setPieceField(spec, 2, "length", 180);
    expect(piecesOf(longer)[2]).toMatchObject({ kind: "straight", length: 180, width: 12 });
    const cleared = setPieceField(longer, 2, "width", undefined);
    expect("width" in (piecesOf(cleared)[2] ?? {})).toBe(false);
    const turned = setPieceField(spec, 2, "kind", "turn");
    expect(piecesOf(turned)[2]).toMatchObject({ kind: "turn", width: 12, radius: 80 });
    const back = setPieceField(turned, 2, "kind", "straight");
    expect(piecesOf(back)[2]).toMatchObject({ kind: "straight", width: 12 });
  });

  it("edits run-off overrides side by side, dropping empty ones", () => {
    const spec = road();
    const gravel = setRunoff(spec, 2, "left", "surface", "gravel");
    expect(piecesOf(gravel)[2]?.runoff).toEqual({ left: { surface: "gravel" } });
    const wide = setRunoff(gravel, 2, "left", "width", 40);
    expect(piecesOf(wide)[2]?.runoff).toEqual({ left: { surface: "gravel", width: 40 } });
    const none = setRunoff(
      setRunoff(wide, 2, "left", "surface", undefined),
      2,
      "left",
      "width",
      "",
    );
    expect(piecesOf(none)[2]?.runoff).toBeUndefined();
  });

  it("auto close marks straights and a turn so an unmarked layout closes", () => {
    const spec = road();
    // Remove every closing mark, then let the editor add them back.
    let bare: TrackSpec = spec;
    piecesOf(spec).forEach((_, i) => {
      bare = setPieceField(bare, i, "close", undefined);
      bare = setPieceField(bare, i, "closesHeading", undefined);
    });
    const closed = autoClose(bare);
    const marks = piecesOf(closed).map((p) =>
      p.kind === "straight" ? (p.close ?? "") : p.closesHeading ? "heading" : "",
    );
    expect(marks.filter((m) => m === "along")).toHaveLength(1);
    expect(marks.filter((m) => m === "across")).toHaveLength(1);
    expect(marks.filter((m) => m === "heading")).toHaveLength(1);
    expect(buildTrackSpec(closed).closing.gapAfter).toBeLessThan(0.01);
    // A spec that already closes keeps its own marks.
    expect(piecesOf(autoClose(spec))).toEqual(piecesOf(spec));
  });

  it("writes a spec file the builder reads back to the same spec", () => {
    for (const spec of [...TRACK_SPECS, road()]) {
      const source = specSource(spec);
      expect(source).toContain(`export const ${specConstName(spec.id)}: TrackSpec = {`);
      const literal = source.slice(source.indexOf("= ") + 2).replace(/;\s*$/, "");
      // The literal is plain data: evaluate it and compare.
      const back = new Function(`return (${literal});`)() as TrackSpec;
      expect(back).toEqual(JSON.parse(JSON.stringify(spec)));
    }
  });

  it("accepts only file-safe ids", () => {
    expect(isSpecId("harbour-loop")).toBe(true);
    expect(isSpecId("../evil")).toBe(false);
    expect(isSpecId("Upper")).toBe(false);
    expect(isSpecId("x")).toBe(false);
    expect(isSpecId("trailing-")).toBe(false);
  });
});

describe("track editor drag handles", () => {
  const built = buildTrackSpec(road());
  const straight = built.layout[2];
  const turn = built.layout[1];

  it("a straight's end handle sets its length along its direction", () => {
    if (!straight) throw new Error("no straight");
    const d = dragStartFor(built.track, straight, "length");
    const x = d.x + Math.cos(d.heading) * 230 - Math.sin(d.heading) * 15;
    const y = d.y + Math.sin(d.heading) * 230 + Math.cos(d.heading) * 15;
    expect(handleValue(d, x, y)).toBe(230);
  });

  it("a turn's radius handle measures from the arc's centre; the angle handle turns about it", () => {
    if (!turn || turn.piece.kind === "straight") throw new Error("no turn");
    const r = dragStartFor(built.track, turn, "radius");
    // At the apex itself the value is the turn's own radius.
    const apex = built.track;
    expect(apex).toBeDefined();
    expect(handleValue(r, r.cx + turn.piece.radius, r.cy)).toBe(turn.piece.radius);
    expect(handleValue(r, r.cx, r.cy + 120)).toBe(120);
    const a = dragStartFor(built.track, turn, "angle");
    const ex = a.cx + Math.cos(a.startAngle) * 50;
    const ey = a.cy + Math.sin(a.startAngle) * 50;
    expect(handleValue(a, ex, ey)).toBe(Math.round(a.angleDeg));
    // Ten degrees further round in the turn's direction.
    const t = a.startAngle + (a.dir * 10 * Math.PI) / 180;
    expect(handleValue(a, a.cx + Math.cos(t) * 50, a.cy + Math.sin(t) * 50)).toBe(
      Math.round(a.angleDeg + 10),
    );
  });
});

describe("track editor pit lane (prompt 15)", () => {
  it("adds a pit lane on the inside, edits it and removes it", () => {
    const spec = road();
    expect(spec.pit).toBeUndefined();
    const added = setPitLane(spec, {});
    expect(added.pit).toMatchObject({ side: insideSide(spec), boxes: 12 });
    const built = buildTrackSpec(added);
    expect(pitLayout(built.track)?.def.boxes).toBe(12);
    const edited = setPitLane(added, { speedLimitKmh: 70, entry: 260, taper: 50 });
    expect(edited.pit).toMatchObject({ speedLimitKmh: 70, entry: 260, taper: 50, boxes: 12 });
    // An empty optional field goes back to its default.
    expect(setPitLane(edited, { taper: "" }).pit?.taper).toBeUndefined();
    expect(setPitLane(edited, undefined).pit).toBeUndefined();
  });

  it("an oval's pit lane goes in the infield", () => {
    expect(insideSide(TRACK_TEMPLATES["short-oval"]())).toBe("left");
  });

  it("warns live when the boxes do not fit or the limit is missing", () => {
    const spec = setPitLane(road(), {});
    expect(() => buildTrackSpec(setPitLane(spec, { exit: 0, entry: 100 }))).toThrow(/boxes/);
    expect(() => buildTrackSpec(setPitLane(spec, { speedLimitKmh: 0 }))).toThrow(/speed limit/);
  });

  it("every game track's pit lane passes the pit checks", () => {
    for (const s of TRACK_SPECS) {
      const errors = pitIssues(buildTrackSpec(s).track).filter((i) => i.level === "error");
      expect(errors, s.id).toEqual([]);
    }
  });
});

/**
 * The track editor's top-down view (prompt 14 part 3): the built track drawn from the shared
 * data (racing surface, kerbs, run-off by surface, barriers, the AI racing line, the start
 * line and the gates, the pit lane with its wall, boxes and pit-in/out lines), the selected
 * piece highlighted, and drag handles that change it:
 * a straight's length, a turn's radius and its angle. Wheel zooms, dragging the background
 * pans, a click selects the piece under the pointer.
 */
import {
  type BuiltTrackSpec,
  barrierAt,
  halfWidthAt,
  kerbAt,
  lineLateral,
  type PieceLayout,
  pitBox,
  pitLayout,
  pitS,
  pitSection,
  poseAt,
  projectToTrack,
  roadSurfaceAt,
  type Track,
} from "@game/shared";
import { EDITOR_PLAN, ENV } from "../theme/tokens.js";

/** What a drag handle changes. */
export type HandleKind = "length" | "radius" | "angle";

export interface PlanViewEvents {
  readonly select: (index: number) => void;
  /** A handle moved: the new value of its field (m or degrees). */
  readonly drag: (index: number, kind: HandleKind, value: number) => void;
  readonly dragEnd: () => void;
}

interface Handle {
  readonly kind: HandleKind;
  readonly x: number;
  readonly y: number;
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;
const SAMPLE = 2;
const HANDLE_RADIUS = 7;

export class PlanView {
  private built: BuiltTrackSpec | undefined;
  private selected = -1;
  private scale = 0.3;
  private cx = 0;
  private cy = 0;
  private fitted = "";
  private drag:
    | { kind: "pan"; x: number; y: number }
    | { kind: "handle"; handle: Handle; start: DragStart }
    | undefined;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: PlanViewEvents,
  ) {
    canvas.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    canvas.addEventListener("pointerdown", (e) => this.onDown(e));
    canvas.addEventListener("pointermove", (e) => this.onMove(e));
    canvas.addEventListener("pointerup", (e) => this.onUp(e));
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  /** Shows a newly built track (undefined: it did not build) with piece `selected` lit. */
  set(built: BuiltTrackSpec | undefined, selected: number): void {
    this.built = built;
    this.selected = selected;
    if (built && this.fitted !== built.spec.id) {
      this.fit(built.track);
      this.fitted = built.spec.id;
    }
    this.draw();
  }

  /** Zooms to show the whole track. */
  fit(track: Track): void {
    let x0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (let s = 0; s < track.length; s += 10) {
      const p = poseAt(track, s);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
    const w = this.canvas.clientWidth || 800;
    const h = this.canvas.clientHeight || 600;
    this.cx = (x0 + x1) / 2;
    this.cy = (y0 + y1) / 2;
    this.scale = 0.85 * Math.min(w / Math.max(50, x1 - x0 + 80), h / Math.max(50, y1 - y0 + 80));
  }

  private toScreen(x: number, y: number): [number, number] {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    return [(x - this.cx) * this.scale + w / 2, h / 2 - (y - this.cy) * this.scale];
  }

  private toWorld(sx: number, sy: number): [number, number] {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    return [(sx - w / 2) / this.scale + this.cx, (h / 2 - sy) / this.scale + this.cy];
  }

  draw(): void {
    const canvas = this.canvas;
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = css(ENV.grassLight);
    g.fillRect(0, 0, w, h);
    const built = this.built;
    if (!built) return;
    const track = built.track;
    const road = track.def.road !== undefined;
    const point = (s: number, lateral: number): [number, number] => {
      const p = poseAt(track, s);
      return this.toScreen(
        p.x + Math.sin(p.heading) * lateral,
        p.y - Math.cos(p.heading) * lateral,
      );
    };
    /** Fills the band between two laterals (functions of s) in `colour(s)`. */
    const band = (
      a: (s: number) => number,
      b: (s: number) => number,
      colour: (s: number) => string | undefined,
    ) => {
      for (let s = 0; s < track.length; s += SAMPLE) {
        const s1 = Math.min(track.length, s + SAMPLE + 0.3);
        const fill = colour(s + SAMPLE / 2);
        if (!fill) continue;
        const pts = [point(s, a(s)), point(s1, a(s1)), point(s1, b(s1)), point(s, b(s))];
        g.beginPath();
        pts.forEach(([x, y], i) => {
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        });
        g.closePath();
        g.fillStyle = fill;
        g.fill();
      }
    };
    const hw = (s: number) => halfWidthAt(track, s);
    if (road) {
      const surfaceColour = (s: number, lateral: number) => {
        const surface = roadSurfaceAt(track, s, lateral);
        if (surface === "gravel") return css(ENV.gravel);
        if (surface === "paved") return css(ENV.runoffPaved);
        if (surface === "grass") return css(ENV.grass);
        return undefined;
      };
      for (const side of ["left", "right"] as const) {
        const sign = side === "left" ? -1 : 1;
        const kerbEdge = (s: number) => sign * (hw(s) + kerbAt(track, s, side));
        const barrier = (s: number) => sign * (hw(s) + barrierAt(track, s, side));
        band(kerbEdge, barrier, (s) => surfaceColour(s, (kerbEdge(s) + barrier(s)) / 2));
        band(
          (s) => sign * hw(s),
          kerbEdge,
          (s) => (kerbAt(track, s, side) > 0 ? css(ENV.kerbRed) : undefined),
        );
        // The barrier face.
        g.strokeStyle = css(ENV.concreteDark);
        g.lineWidth = 2;
        g.beginPath();
        for (let s = 0; s <= track.length; s += SAMPLE) {
          const [x, y] = point(s, barrier(s));
          if (s === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    } else {
      band(
        (s) => -hw(s) - track.def.apronWidth,
        (s) => -hw(s),
        () => css(ENV.apron),
      );
    }
    band(
      (s) => -hw(s),
      hw,
      () => css(ENV.asphalt),
    );
    this.drawPit(g, track, point);
    // Selected piece: a yellow band along its centre.
    const piece = built.layout[this.selected];
    if (piece) {
      g.strokeStyle = css(EDITOR_PLAN.selected);
      g.lineWidth = Math.max(3, 2 * hw(piece.s0) * this.scale * 0.5);
      g.globalAlpha = 0.45;
      g.beginPath();
      for (let s = piece.s0; s <= piece.s1; s += SAMPLE) {
        const [x, y] = point(s, 0);
        if (s === piece.s0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      g.globalAlpha = 1;
    }
    // The AI racing line (road courses).
    if (road) {
      g.strokeStyle = css(EDITOR_PLAN.racingLine);
      g.lineWidth = 1.5;
      g.beginPath();
      for (let s = 0; s <= track.length; s += SAMPLE) {
        const [x, y] = point(s, lineLateral(track, s, 0));
        if (s === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    // Gates and the start line.
    track.checkpoints.forEach((s, i) => {
      const [ax, ay] = point(s, -hw(s));
      const [bx, by] = point(s, hw(s));
      g.strokeStyle = css(i === 0 ? EDITOR_PLAN.startLine : EDITOR_PLAN.gate);
      g.lineWidth = i === 0 ? 3 : 1.5;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
    });
    // Piece numbers (and labels) beside each piece.
    g.font = "12px sans-serif";
    g.textAlign = "center";
    built.layout.forEach((l) => {
      const mid = l.apex ?? (l.s0 + l.s1) / 2;
      const outside = l.angle > 0 ? 1 : -1;
      const [x, y] = point(mid, outside * (hw(mid) + 14));
      g.fillStyle = css(l.index === this.selected ? EDITOR_PLAN.label : EDITOR_PLAN.labelMuted);
      g.fillText(`${l.index + 1}${l.piece.label ? ` ${l.piece.label}` : ""}`, x, y);
    });
    for (const handle of this.handles()) {
      const [x, y] = this.toScreen(handle.x, handle.y);
      g.beginPath();
      g.arc(x, y, HANDLE_RADIUS, 0, Math.PI * 2);
      g.fillStyle = css(
        handle.kind === "length"
          ? EDITOR_PLAN.handleLength
          : handle.kind === "radius"
            ? EDITOR_PLAN.handleRadius
            : EDITOR_PLAN.handleAngle,
      );
      g.fill();
      g.strokeStyle = css(EDITOR_PLAN.handleOutline);
      g.lineWidth = 2;
      g.stroke();
    }
  }

  /** The pit lane (prompt 15), from the same shared data as the physics. */
  private drawPit(
    g: CanvasRenderingContext2D,
    track: Track,
    point: (s: number, lateral: number) => [number, number],
  ): void {
    const layout = pitLayout(track);
    if (!layout) return;
    const at = (u: number, d: number) => point(pitS(layout, track, u), layout.sign * d);
    const sections: { u: number; pavedIn: number; laneOut: number; wall: boolean; mid: number }[] =
      [];
    for (let u = 0; u <= layout.length; u += SAMPLE) {
      const sec = pitSection(track, pitS(layout, track, u));
      if (sec) {
        sections.push({
          u,
          pavedIn: sec.pavedIn,
          laneOut: sec.laneOut,
          wall: sec.wall,
          mid: (sec.wallIn + sec.laneIn) / 2,
        });
      }
    }
    g.fillStyle = css(EDITOR_PLAN.pitLane);
    g.beginPath();
    sections.forEach((sec, i) => {
      const [x, y] = at(sec.u, sec.pavedIn);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    for (const sec of [...sections].reverse()) g.lineTo(...at(sec.u, sec.laneOut));
    g.closePath();
    g.fill();
    g.strokeStyle = css(EDITOR_PLAN.pitWall);
    g.lineWidth = 2;
    g.beginPath();
    let open = false;
    for (const sec of sections) {
      if (!sec.wall) {
        open = false;
        continue;
      }
      const [x, y] = at(sec.u, sec.mid);
      if (open) g.lineTo(x, y);
      else g.moveTo(x, y);
      open = true;
    }
    g.stroke();
    const across = (u: number, colour: number) => {
      const sec = pitSection(track, pitS(layout, track, u));
      if (!sec) return;
      g.strokeStyle = css(colour);
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(...at(u, sec.laneIn));
      g.lineTo(...at(u, sec.laneOut));
      g.stroke();
    };
    across(layout.pitIn, EDITOR_PLAN.pitIn);
    across(layout.pitOut, EDITOR_PLAN.pitOut);
    g.fillStyle = css(EDITOR_PLAN.pitBox);
    for (let i = 0; i < layout.boxes.length; i++) {
      const box = pitBox(track, i);
      if (!box) continue;
      const [x, y] = point(box.s, box.lateral);
      g.beginPath();
      g.arc(x, y, Math.max(1.5, 2 * this.scale), 0, Math.PI * 2);
      g.fill();
    }
  }

  /** Drag handles of the selected piece, in sim coordinates. */
  private handles(): Handle[] {
    const built = this.built;
    const l = built?.layout[this.selected];
    if (!built || !l) return [];
    const end = poseAt(built.track, l.s1);
    if (l.piece.kind === "straight") return [{ kind: "length", x: end.x, y: end.y }];
    const apex = poseAt(built.track, l.apex ?? (l.s0 + l.s1) / 2);
    return [
      { kind: "radius", x: apex.x, y: apex.y },
      { kind: "angle", x: end.x, y: end.y },
    ];
  }

  private local(e: PointerEvent | WheelEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const [sx, sy] = this.local(e);
    const [wx, wy] = this.toWorld(sx, sy);
    this.scale *= Math.exp(-e.deltaY * 0.0015);
    this.scale = Math.min(20, Math.max(0.02, this.scale));
    const [ax, ay] = this.toWorld(sx, sy);
    this.cx += wx - ax;
    this.cy += wy - ay;
    this.draw();
  }

  private onDown(e: PointerEvent): void {
    const [sx, sy] = this.local(e);
    this.canvas.setPointerCapture(e.pointerId);
    for (const handle of this.handles()) {
      const [hx, hy] = this.toScreen(handle.x, handle.y);
      if (Math.hypot(hx - sx, hy - sy) <= HANDLE_RADIUS + 3) {
        const start = this.dragStart(handle);
        if (start) this.drag = { kind: "handle", handle, start };
        return;
      }
    }
    // A click on the track selects the piece there; anywhere else starts a pan.
    const built = this.built;
    if (built) {
      const [wx, wy] = this.toWorld(sx, sy);
      const q = projectToTrack(built.track, wx, wy);
      if (Math.abs(q.lateral) <= halfWidthAt(built.track, q.s) + 4) {
        const hit = built.layout.find((l) => q.s >= l.s0 && q.s < l.s1);
        if (hit) {
          this.events.select(hit.index);
          return;
        }
      }
    }
    this.drag = { kind: "pan", x: sx, y: sy };
  }

  private onMove(e: PointerEvent): void {
    const drag = this.drag;
    if (!drag) return;
    const [sx, sy] = this.local(e);
    if (drag.kind === "pan") {
      this.cx -= (sx - drag.x) / this.scale;
      this.cy += (sy - drag.y) / this.scale;
      this.drag = { kind: "pan", x: sx, y: sy };
      this.draw();
      return;
    }
    const [wx, wy] = this.toWorld(sx, sy);
    const value = handleValue(drag.start, wx, wy);
    this.events.drag(drag.start.index, drag.handle.kind, value);
  }

  private onUp(e: PointerEvent): void {
    if (this.drag?.kind === "handle") this.events.dragEnd();
    this.drag = undefined;
    this.canvas.releasePointerCapture(e.pointerId);
  }

  private dragStart(handle: Handle): DragStart | undefined {
    const built = this.built;
    const l = built?.layout[this.selected];
    if (!built || !l) return undefined;
    return dragStartFor(built.track, l, handle.kind);
  }
}

/** Where a handle drag started: what the handle's value is measured from. */
export interface DragStart {
  readonly index: number;
  readonly kind: HandleKind;
  /** Length: the straight's start and heading. */
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  /** Radius and angle: the arc's centre, the turn's direction (+1 left) and its angle. */
  readonly cx: number;
  readonly cy: number;
  readonly dir: number;
  readonly angleDeg: number;
  readonly startAngle: number;
}

/** The fixed points a drag of `kind` on piece `l` measures from. */
export function dragStartFor(track: Track, l: PieceLayout, kind: HandleKind): DragStart {
  const start = poseAt(track, l.s0);
  const apex = poseAt(track, l.apex ?? (l.s0 + l.s1) / 2);
  const dir = l.angle >= 0 ? 1 : -1;
  const radius = l.piece.kind === "straight" ? 0 : l.piece.radius;
  // The arc's centre: `radius` to the inside of the apex.
  const cx = apex.x - dir * Math.sin(apex.heading) * radius;
  const cy = apex.y + dir * Math.cos(apex.heading) * radius;
  const end = poseAt(track, l.s1);
  return {
    index: l.index,
    kind,
    x: start.x,
    y: start.y,
    heading: start.heading,
    cx,
    cy,
    dir,
    angleDeg: (Math.abs(l.angle) * 180) / Math.PI,
    startAngle: Math.atan2(end.y - cy, end.x - cx),
  };
}

/** The value a handle drag sets with the pointer at (x, y): m or degrees, rounded. */
export function handleValue(d: DragStart, x: number, y: number): number {
  if (d.kind === "length") {
    const along = (x - d.x) * Math.cos(d.heading) + (y - d.y) * Math.sin(d.heading);
    return Math.max(5, Math.round(along));
  }
  if (d.kind === "radius") return Math.max(10, Math.round(Math.hypot(x - d.cx, y - d.cy)));
  let turn = Math.atan2(y - d.cy, x - d.cx) - d.startAngle;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  const deg = d.angleDeg + (d.dir * turn * 180) / Math.PI;
  return Math.min(270, Math.max(5, Math.round(deg)));
}

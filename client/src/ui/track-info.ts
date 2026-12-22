/**
 * What the start screen shows about a track, all derived from its data (prompt 08): type,
 * length, turn banking (a road course: its corners and climb, prompt 14) and a small map.
 * Pure but for `trackMapSvg`, which draws the map.
 */
import {
  MAJOR_TURN_ANGLE,
  poseAt,
  surfaceHeight,
  type Track,
  type TrackData,
  type TrackType,
} from "@game/shared";
import { roadCorners } from "../render/road-venue-layout.js";

export const TRACK_TYPE_LABELS: Readonly<Record<TrackType, string>> = {
  "practice-oval": "Practice oval",
  "short-oval": "Short oval",
  "tri-oval": "Tri-oval",
  superspeedway: "Superspeedway",
  "flat-oval": "Flat oval",
  "egg-oval": "Egg-shaped oval",
  roval: "Roval",
  "road-course": "Road course",
  "street-circuit": "Street circuit",
};

const METRES_PER_MILE = 1609.344;
const DEG = 180 / Math.PI;

export interface TrackFacts {
  readonly type: string;
  /** e.g. "0.50 mi · 805 m". */
  readonly length: string;
  /** e.g. "26° turns" or "22° turns · 8° kink"; a road course "11 corners · 9 m climb". */
  readonly banking: string;
}

/** A number and its unit, which a line break never separates (prompt 22). */
export const withUnit = (value: string | number, unit: string) => `${value}\u00a0${unit}`;

export function trackFacts(data: TrackData, track: Track): TrackFacts {
  const miles = track.length / METRES_PER_MILE;
  const metres =
    track.length >= 1000
      ? withUnit((track.length / 1000).toFixed(2), "km")
      : withUnit(Math.round(track.length), "m");
  if (track.def.road) {
    let low = Number.POSITIVE_INFINITY;
    let high = Number.NEGATIVE_INFINITY;
    for (let s = 0; s < track.length; s += 10) {
      const h = surfaceHeight(track, s, 0);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
    const climb = Math.round(high - low);
    return {
      type: TRACK_TYPE_LABELS[data.type],
      length: `${withUnit(miles.toFixed(2), "mi")} · ${metres}`,
      banking: `${withUnit(roadCorners(track).length, "corners")} · ${climb > 0 ? withUnit(withUnit(climb, "m"), "climb") : "flat"}`,
    };
  }
  let turns = 0;
  let kink = 0;
  for (const seg of data.def.segments) {
    if (seg.kind !== "arc") continue;
    if (Math.abs(seg.angle) >= MAJOR_TURN_ANGLE) turns = Math.max(turns, seg.banking);
    else kink = Math.max(kink, seg.banking);
  }
  const deg = (a: number) => `${Math.round(a * DEG)}°`;
  return {
    type: TRACK_TYPE_LABELS[data.type],
    length: `${withUnit(miles.toFixed(2), "mi")} · ${metres}`,
    banking: withUnit(deg(turns), "turns") + (kink > 0 ? ` · ${withUnit(deg(kink), "kink")}` : ""),
  };
}

export interface TrackMap {
  /** SVG path of the centreline in a `width` × `height` box (y down, north up). */
  readonly d: string;
  /** The start/finish line: a short tick across the track at distance 0. */
  readonly start: {
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
  };
}

/** Points sampled along the centreline for the map. */
const MAP_SAMPLES = 160;

/**
 * The centreline fitted into `width` × `height` with `pad` all round, keeping its
 * proportions, so a short oval and a superspeedway each fill the box.
 */
export function trackMap(track: Track, width: number, height: number, pad = 6): TrackMap {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < MAP_SAMPLES; i++) {
    const p = poseAt(track, (i / MAP_SAMPLES) * track.length);
    pts.push({ x: p.x, y: p.y });
  }
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.min((width - 2 * pad) / (maxX - minX), (height - 2 * pad) / (maxY - minY));
  const ox = (width - (maxX - minX) * scale) / 2;
  const oy = (height - (maxY - minY) * scale) / 2;
  const tx = (x: number) => ox + (x - minX) * scale;
  const ty = (y: number) => oy + (maxY - y) * scale;
  const f = (n: number) => n.toFixed(1);
  const d = `${pts.map((p, i) => `${i === 0 ? "M" : "L"}${f(tx(p.x))} ${f(ty(p.y))}`).join(" ")} Z`;
  const s = poseAt(track, 0);
  // Across the track (the lateral direction, to the right of travel), at least 6 px long.
  const half = Math.max(track.halfWidth + 4, 3 / scale);
  const rx = Math.sin(s.heading);
  const ry = -Math.cos(s.heading);
  const start = {
    x1: tx(s.x - rx * half),
    y1: ty(s.y - ry * half),
    x2: tx(s.x + rx * half),
    y2: ty(s.y + ry * half),
  };
  return { d, start };
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** The map as a picture: the centreline and the start/finish line (coloured in the CSS). */
export function trackMapSvg(track: Track, width: number, height: number): SVGSVGElement {
  const map = trackMap(track, width, height, 14);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "track-map");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", map.d);
  const line = document.createElementNS(SVG_NS, "line");
  for (const [k, v] of Object.entries(map.start)) line.setAttribute(k, v.toFixed(1));
  svg.append(path, line);
  return svg;
}

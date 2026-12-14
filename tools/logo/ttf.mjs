// A tiny TrueType reader: just enough to turn a static font's glyph outlines into SVG path
// data for the game's logo (tools/logo/build-logo.mjs). It reads `head`, `maxp`, `hhea`,
// `hmtx`, `loca`, `glyf` and a format-4 `cmap`, and handles simple and composite glyphs
// (offsets and scales). No hinting, no kerning: the logo sets its own letter spacing.
import { readFileSync } from "node:fs";

function tables(buf) {
  const count = buf.readUInt16BE(4);
  const out = {};
  for (let i = 0; i < count; i++) {
    const o = 12 + i * 16;
    out[buf.toString("ascii", o, o + 4)] = { offset: buf.readUInt32BE(o + 8) };
  }
  return out;
}

function readCmap(buf, base) {
  const count = buf.readUInt16BE(base + 2);
  for (let i = 0; i < count; i++) {
    const rec = base + 4 + i * 8;
    const platform = buf.readUInt16BE(rec);
    const encoding = buf.readUInt16BE(rec + 2);
    const sub = base + buf.readUInt32BE(rec + 4);
    if (platform !== 3 || encoding !== 1 || buf.readUInt16BE(sub) !== 4) continue;
    const segX2 = buf.readUInt16BE(sub + 6);
    const ends = sub + 14;
    const starts = ends + segX2 + 2;
    const deltas = starts + segX2;
    const ranges = deltas + segX2;
    return (code) => {
      for (let s = 0; s < segX2 / 2; s++) {
        const end = buf.readUInt16BE(ends + s * 2);
        if (code > end) continue;
        const start = buf.readUInt16BE(starts + s * 2);
        if (code < start) return 0;
        const delta = buf.readInt16BE(deltas + s * 2);
        const rangeAt = ranges + s * 2;
        const range = buf.readUInt16BE(rangeAt);
        if (range === 0) return (code + delta) & 0xffff;
        const g = buf.readUInt16BE(rangeAt + range + (code - start) * 2);
        return g === 0 ? 0 : (g + delta) & 0xffff;
      }
      return 0;
    };
  }
  throw new Error("no Windows Unicode BMP (3,1,4) cmap");
}

/** Contours of one glyph: arrays of { x, y, on } in font units (y up). */
function readGlyph(buf, t, loca, index, depth = 0) {
  const start = loca(index);
  const end = loca(index + 1);
  if (end <= start) return [];
  const g = t.glyf.offset + start;
  const contours = buf.readInt16BE(g);
  if (contours >= 0) {
    let p = g + 10;
    const endPts = [];
    for (let i = 0; i < contours; i++, p += 2) endPts.push(buf.readUInt16BE(p));
    const points = (endPts.at(-1) ?? -1) + 1;
    p += 2 + buf.readUInt16BE(p);
    const flags = [];
    while (flags.length < points) {
      const f = buf[p++];
      flags.push(f);
      if (f & 8) {
        const n = buf[p++];
        for (let i = 0; i < n; i++) flags.push(f);
      }
    }
    const coords = (shortBit, sameBit) => {
      const out = [];
      let v = 0;
      for (const f of flags) {
        if (f & shortBit) {
          const d = buf[p++];
          v += f & sameBit ? d : -d;
        } else if (!(f & sameBit)) {
          v += buf.readInt16BE(p);
          p += 2;
        }
        out.push(v);
      }
      return out;
    };
    const xs = coords(2, 16);
    const ys = coords(4, 32);
    const result = [];
    let first = 0;
    for (const last of endPts) {
      const contour = [];
      for (let i = first; i <= last; i++)
        contour.push({ x: xs[i], y: ys[i], on: (flags[i] & 1) === 1 });
      result.push(contour);
      first = last + 1;
    }
    return result;
  }
  if (depth > 4) throw new Error("composite glyph nests too deep");
  // Composite glyph: components placed by x/y offsets (and an optional scale).
  const result = [];
  let p = g + 10;
  for (;;) {
    const flags = buf.readUInt16BE(p);
    const component = buf.readUInt16BE(p + 2);
    p += 4;
    let dx;
    let dy;
    if (flags & 1) {
      dx = buf.readInt16BE(p);
      dy = buf.readInt16BE(p + 2);
      p += 4;
    } else {
      dx = buf.readInt8(p);
      dy = buf.readInt8(p + 1);
      p += 2;
    }
    if (!(flags & 2)) throw new Error("composite glyphs placed by points are not supported");
    let a = 1;
    let b = 0;
    let c = 0;
    let d = 1;
    const f2dot14 = (at) => buf.readInt16BE(at) / 16384;
    if (flags & 8) {
      a = d = f2dot14(p);
      p += 2;
    } else if (flags & 0x40) {
      a = f2dot14(p);
      d = f2dot14(p + 2);
      p += 4;
    } else if (flags & 0x80) {
      a = f2dot14(p);
      b = f2dot14(p + 2);
      c = f2dot14(p + 4);
      d = f2dot14(p + 6);
      p += 8;
    }
    for (const contour of readGlyph(buf, t, loca, component, depth + 1)) {
      result.push(
        contour.map((pt) => ({
          x: a * pt.x + c * pt.y + dx,
          y: b * pt.x + d * pt.y + dy,
          on: pt.on,
        })),
      );
    }
    if (!(flags & 0x20)) break;
  }
  return result;
}

const fmt = (v) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};

/** SVG path data for quadratic TrueType contours, mapped by `map(x, y) → [x, y]`. */
function contoursToPath(contours, map) {
  const pt = (q) => map(q.x, q.y).map(fmt).join(" ");
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });
  let d = "";
  for (const contour of contours) {
    const n = contour.length;
    if (n === 0) continue;
    // Start on an on-curve point (or, if there is none, between the last and first points)
    // and walk the rest of the contour from there; implied on-curve points sit midway
    // between two off-curve points.
    const firstOn = contour.findIndex((q) => q.on);
    const start = firstOn >= 0 ? contour[firstOn] : mid(contour[n - 1], contour[0]);
    const rest =
      firstOn >= 0 ? [...contour.slice(firstOn + 1), ...contour.slice(0, firstOn)] : contour;
    d += `M${pt(start)}`;
    let control;
    for (const q of rest) {
      if (q.on) {
        d += control ? `Q${pt(control)} ${pt(q)}` : `L${pt(q)}`;
        control = undefined;
      } else {
        if (control) d += `Q${pt(control)} ${pt(mid(control, q))}`;
        control = q;
      }
    }
    if (control) d += `Q${pt(control)} ${pt(start)}`;
    d += "Z";
  }
  return d;
}

/** Loads a TrueType font file. */
export function loadFont(path) {
  const buf = readFileSync(path);
  const t = tables(buf);
  for (const name of ["head", "maxp", "hhea", "hmtx", "loca", "glyf", "cmap"]) {
    if (!t[name]) throw new Error(`${path}: no ${name} table`);
  }
  const unitsPerEm = buf.readUInt16BE(t.head.offset + 18);
  const longLoca = buf.readInt16BE(t.head.offset + 50) === 1;
  const metrics = buf.readUInt16BE(t.hhea.offset + 34);
  const loca = (i) =>
    longLoca
      ? buf.readUInt32BE(t.loca.offset + i * 4)
      : buf.readUInt16BE(t.loca.offset + i * 2) * 2;
  const glyphOf = readCmap(buf, t.cmap.offset);
  const advance = (g) => buf.readUInt16BE(t.hmtx.offset + Math.min(g, metrics - 1) * 4);
  return {
    unitsPerEm,
    /**
     * A line of text as one SVG path: `size` px per em, baseline at y = 0 (y down), starting
     * at x = 0, with `tracking` em added after each letter. Returns the path, its advance width and
     * the box around its outline points.
     */
    textPath(text, size, tracking = 0) {
      const scale = size / unitsPerEm;
      let x = 0;
      let d = "";
      const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      const chars = [...text];
      chars.forEach((ch, i) => {
        const g = glyphOf(ch.codePointAt(0));
        if (g === 0) throw new Error(`no glyph for ${JSON.stringify(ch)}`);
        const at = x;
        d += contoursToPath(readGlyph(buf, t, loca, g), (gx, gy) => {
          const px = at + gx * scale;
          const py = -gy * scale;
          box.minX = Math.min(box.minX, px);
          box.maxX = Math.max(box.maxX, px);
          box.minY = Math.min(box.minY, py);
          box.maxY = Math.max(box.maxY, py);
          return [px, py];
        });
        x += advance(g) * scale + (i < chars.length - 1 ? tracking * size : 0);
      });
      // The box holds every outline and control point (a curve never leaves its control
      // points), so it is the ink's extent or a little more.
      return { d, width: x, box };
    },
  };
}

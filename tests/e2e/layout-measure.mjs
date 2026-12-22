// The measuring half of the layout test (layout.e2e.mjs): `measureLayout` runs inside the page
// and returns everything on the visible screens that overlaps, spills out, sits too close, is
// cut off, or separates a number from its unit. It measures what is drawn, not bounding boxes:
//
// - text: the ink of each line of each text node (from the font's own metrics), as a
//   parallelogram when its block is slanted;
// - blocks: the painted shape of an element or of its `::before` / `::after` layer, slant
//   included, plus its hard offset shadow and, for a control, its focus ring;
// - what is on top: `elementFromPoint` over a grid of points in each piece of text.
//
// It has no imports, because Playwright sends its source text to the page.

/** Limits, CSS px. Loosening one of these hides a bug from the owner: fix the layout instead. */
export const LIMITS = {
  /** Two controls, their hard shadows included, are at least this far apart. */
  controlGap: 8,
  /** Text is at least this far from a control that is not its own, shadow included. */
  textToControl: 3,
  /** Text keeps this distance from the edge of the block it stands on. */
  textInset: 2,
  /** Two slanted blocks (HUD) are at least this far apart. */
  blockGap: 6,
  /** Two small slanted marks (a level plate, a bar) are at least this far apart. */
  markGap: 3,
  /** Measuring error allowed everywhere. */
  tolerance: 0.75,
};

/**
 * In the page. `roots`: selectors of the screens to measure (only the visible ones count);
 * elements outside them are ignored, except that they may cover text. Returns a list of
 * `{ rule, what, detail }`.
 */
export function measureLayout({ roots, limits }) {
  const T = limits.tolerance;
  const findings = [];
  const add = (rule, what, detail = "") => findings.push({ rule, what, detail });

  // --- Geometry ------------------------------------------------------------------------
  const linear = new WeakMap();
  /** The linear part of all transforms on `el` and its ancestors. */
  function matrixOf(el) {
    if (!el || el === document.documentElement) return [1, 0, 0, 1];
    const known = linear.get(el);
    if (known) return known;
    const up = matrixOf(el.parentElement);
    const own = parse(getComputedStyle(el).transform);
    const m = multiply(up, own);
    linear.set(el, m);
    return m;
  }
  function parse(transform) {
    const m = /^matrix\(([^)]+)\)$/.exec(transform);
    if (!m) return [1, 0, 0, 1, 0, 0];
    return m[1].split(",").map(Number);
  }
  function multiply(p, q) {
    return [
      p[0] * q[0] + p[2] * q[1],
      p[1] * q[0] + p[3] * q[1],
      p[0] * q[2] + p[2] * q[3],
      p[1] * q[2] + p[3] * q[3],
    ];
  }
  const apply = (m, x, y) => [m[0] * x + m[2] * y, m[1] * x + m[3] * y];
  /** The local width and height of a box from its bounding rect and transform (no rotation). */
  function localSize(rect, m) {
    const h = rect.height / Math.abs(m[3] || 1);
    return { w: (rect.width - Math.abs(m[2]) * h) / Math.abs(m[0] || 1), h };
  }
  /** Corner points of a local box (centre offset `cx, cy`) round the point `at`. */
  function quad(at, m, w, h, cx = 0, cy = 0) {
    return [
      [cx - w / 2, cy - h / 2],
      [cx + w / 2, cy - h / 2],
      [cx + w / 2, cy + h / 2],
      [cx - w / 2, cy + h / 2],
    ].map(([x, y]) => {
      const p = apply(m, x, y);
      return [at[0] + p[0], at[1] + p[1]];
    });
  }
  const middle = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const shift = (poly, dx, dy) => poly.map(([x, y]) => [x + dx, y + dy]);
  function bounds(poly) {
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  /** How far convex polygons overlap (positive) or are apart (negative), px. */
  function overlap(a, b) {
    let least = Number.POSITIVE_INFINITY;
    for (const [p, q] of [
      [a, b],
      [b, a],
    ]) {
      for (let i = 0; i < p.length; i++) {
        const [x0, y0] = p[i];
        const [x1, y1] = p[(i + 1) % p.length];
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 1e-6) continue;
        const n = [(y1 - y0) / len, -(x1 - x0) / len];
        const da = p.map((v) => v[0] * n[0] + v[1] * n[1]);
        const db = q.map((v) => v[0] * n[0] + v[1] * n[1]);
        const depth = Math.min(
          Math.max(...da) - Math.min(...db),
          Math.max(...db) - Math.min(...da),
        );
        if (depth < least) least = depth;
      }
    }
    return least;
  }
  /** Distance between two convex polygons that do not overlap, px (0 when they do). */
  function distance(a, b) {
    if (overlap(a, b) > 0) return 0;
    let best = Number.POSITIVE_INFINITY;
    for (const [p, q] of [
      [a, b],
      [b, a],
    ]) {
      for (const v of p) {
        for (let i = 0; i < q.length; i++) {
          const [x0, y0] = q[i];
          const [x1, y1] = q[(i + 1) % q.length];
          const dx = x1 - x0;
          const dy = y1 - y0;
          const t = Math.max(
            0,
            Math.min(1, ((v[0] - x0) * dx + (v[1] - y0) * dy) / (dx * dx + dy * dy || 1)),
          );
          best = Math.min(best, Math.hypot(v[0] - x0 - t * dx, v[1] - y0 - t * dy));
        }
      }
    }
    return best;
  }
  /** How far a point is inside a convex polygon (negative: outside), px. */
  function inside(point, poly) {
    let least = Number.POSITIVE_INFINITY;
    const [cx, cy] = [
      poly.reduce((s, p) => s + p[0], 0) / poly.length,
      poly.reduce((s, p) => s + p[1], 0) / poly.length,
    ];
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i];
      const [x1, y1] = poly[(i + 1) % poly.length];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 1e-6) continue;
      const side = (x, y) => ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / len;
      least = Math.min(least, side(point[0], point[1]) * Math.sign(side(cx, cy) || 1));
    }
    return least;
  }
  const depthInside = (poly, outer) => Math.min(...poly.map((p) => inside(p, outer)));

  // --- What is drawn -------------------------------------------------------------------
  const alphaOf = (colour) => {
    const m = /rgba?\(([^)]+)\)/.exec(colour);
    if (!m) return colour === "transparent" ? 0 : 1;
    const parts = m[1].split(/[,/ ]+/).filter(Boolean);
    return parts.length > 3 ? Number(parts[3]) : 1;
  };
  const visible = (el) =>
    el.checkVisibility({
      checkOpacity: true,
      checkVisibilityCSS: true,
      contentVisibilityAuto: true,
    });
  /** Hard (unblurred) outer shadows of a computed box-shadow: offsets, px. */
  function shadows(value) {
    if (!value || value === "none") return [];
    return value
      .split(/,(?![^(]*\))/)
      .filter((s) => !s.includes("inset"))
      .map((s) =>
        (s.replace(/rgba?\([^)]*\)/, "").match(/-?[\d.]+px/g) ?? []).map(Number.parseFloat),
      )
      .filter((n) => n.length >= 3 && n[2] <= 2 && (n[0] !== 0 || n[1] !== 0))
      .map((n) => [n[0], n[1]]);
  }
  const shapeCache = new WeakMap();
  /**
   * The painted shape of an element: its own box if it has a fill or a border, or its
   * `::before` / `::after` layer if that covers it (the slanted blocks), with the hard shadows.
   */
  function shapeOf(el) {
    const known = shapeCache.get(el);
    if (known !== undefined) return known;
    let shape = null;
    const rect = el.getBoundingClientRect();
    if (rect.width > 1 && rect.height > 1) {
      const m = matrixOf(el);
      const size = localSize(rect, m);
      const at = middle(rect);
      const painted = (cs) =>
        alphaOf(cs.backgroundColor) > 0.2 ||
        cs.backgroundImage.includes("url(") ||
        ["Top", "Right", "Bottom", "Left"].every(
          (s) =>
            Number.parseFloat(cs[`border${s}Width`]) > 0 && alphaOf(cs[`border${s}Color`]) > 0.2,
        );
      const cs = getComputedStyle(el);
      if (painted(cs) || /^(INPUT|BUTTON)$/.test(el.tagName)) {
        const poly = quad(at, m, size.w, size.h);
        shape = {
          poly,
          slanted: Math.abs(m[2]) > 0.02,
          shadows: shadows(cs.boxShadow),
          layer: "own",
        };
      }
      for (const pseudo of ["::before", "::after"]) {
        const ps = getComputedStyle(el, pseudo);
        if (ps.content === "none" || ps.content === "normal" || ps.position !== "absolute")
          continue;
        if (!painted(ps)) continue;
        const [w, h, left, top] = [ps.width, ps.height, ps.left, ps.top].map(Number.parseFloat);
        const bl = Number.parseFloat(cs.borderLeftWidth) || 0;
        const bt = Number.parseFloat(cs.borderTopWidth) || 0;
        const border = ps.boxSizing === "border-box" ? 0 : 1;
        const pw = w + border * (px(ps.borderLeftWidth) + px(ps.borderRightWidth));
        const ph = h + border * (px(ps.borderTopWidth) + px(ps.borderBottomWidth));
        // Only a layer that stands for the whole element (a small mark is not its shape).
        if (pw < size.w * 0.85 || ph < size.h * 0.85) continue;
        const own = parse(ps.transform);
        const pm = multiply(m, own);
        const cx = -size.w / 2 + bl + left + pw / 2;
        const cy = -size.h / 2 + bt + top + ph / 2;
        const c = apply(m, cx + (own[4] ?? 0), cy + (own[5] ?? 0));
        const poly = quad([at[0] + c[0], at[1] + c[1]], pm, pw, ph);
        shape = {
          poly,
          slanted: Math.abs(pm[2]) > 0.02,
          shadows: shadows(ps.boxShadow),
          layer: pseudo,
        };
        break;
      }
      if (shape) {
        // A shadow is drawn in the block's own (slanted, scaled) space.
        const box = (dx, dy) => {
          const d = apply(m, dx, dy);
          return shift(shape.poly, d[0], d[1]);
        };
        shape.shadowPolys = shape.shadows.map(([dx, dy]) => box(dx, dy));
      }
    }
    shapeCache.set(el, shape);
    return shape;
  }
  function px(v) {
    return Number.parseFloat(v) || 0;
  }

  /**
   * The nearest ancestor that scrolls, or the screen itself: what is scrolled away in it is not
   * on show. It must say that there is more (rule 9).
   */
  function scroller(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/auto|scroll/.test(cs.overflowY + cs.overflowX)) {
        if (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1) return p;
      }
      if (rootEls.includes(p)) return undefined;
    }
    return undefined;
  }
  function clipper(el) {
    for (let p = el; p && !rootEls.includes(p); p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/hidden|clip/.test(cs.overflowX) || /hidden|clip/.test(cs.overflowY)) return p;
    }
    return undefined;
  }
  const rectPoly = (r) => [
    [r.left, r.top],
    [r.right, r.top],
    [r.right, r.bottom],
    [r.left, r.bottom],
  ];
  const label = (el) => {
    const d = el.dataset ?? {};
    const id =
      d.action ?? d.option ?? d.field ?? d.row ?? d.value ?? d.tab ?? d.binding ?? d.cell ?? d.item;
    const cls = typeof el.className === "string" ? el.className.split(" ")[0] : "";
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${id !== undefined ? `[${id}]` : ""}`;
  };
  const short = (t) => `"${t.length > 34 ? `${t.slice(0, 32)}..` : t}"`;

  const rootEls = roots
    .flatMap((s) => [...document.querySelectorAll(s)])
    .filter((e) => e.getClientRects().length > 0 && visible(e));
  if (rootEls.length === 0)
    return [{ rule: "missing", what: roots.join(", "), detail: "not shown" }];
  const all = rootEls.flatMap((r) => [r, ...r.querySelectorAll("*")]);
  const shown = [...new Set(all)].filter(
    (e) => e instanceof HTMLElement && e.getClientRects().length > 0 && visible(e),
  );

  // --- Text: one entry per line of each text node ----------------------------------------
  const pen = document.createElement("canvas").getContext("2d");
  const texts = [];
  const isPlayerName = (el) => el.closest("[data-own-name], [data-field='player-name']") !== null;
  for (const el of shown) {
    if (el.closest("[data-layout-ignore]")) continue;
    for (const node of el.childNodes) {
      if (node.nodeType !== 3 || !node.textContent.trim()) continue;
      const cs = getComputedStyle(el);
      if (alphaOf(cs.color) < 0.1) continue;
      const raw = node.textContent;
      const range = document.createRange();
      const lines = [];
      for (let i = 0; i < raw.length; i++) {
        if (/\s/.test(raw[i]) && raw[i] !== "\u00a0" && raw[i] !== "\u202f") continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getClientRects()[0];
        if (!r || r.width === 0) continue;
        const line = lines[lines.length - 1];
        if (line && Math.abs(line.top - r.top) < r.height * 0.5) {
          line.left = Math.min(line.left, r.left);
          line.right = Math.max(line.right, r.right);
          line.end = i + 1;
        } else {
          lines.push({
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            start: i,
            end: i + 1,
          });
        }
      }
      const m = matrixOf(el);
      pen.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      for (const line of lines) {
        const text0 = raw.slice(line.start, line.end).replace(/\s+/g, " ");
        const text = cs.textTransform === "uppercase" ? text0.toUpperCase() : text0;
        const rect = {
          left: line.left,
          top: line.top,
          width: line.right - line.left,
          height: line.bottom - line.top,
        };
        const metrics = pen.measureText(text);
        const full = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
        const size = localSize(rect, m);
        const k = size.h / full;
        // The ink's top and bottom within the line's content box, in local px.
        const top = (metrics.fontBoundingBoxAscent - metrics.actualBoundingBoxAscent) * k;
        const bottom = (metrics.fontBoundingBoxAscent + metrics.actualBoundingBoxDescent) * k;
        const h = Math.max(1, bottom - top);
        const poly = quad(middle(rect), m, size.w, h, 0, (top + bottom) / 2 - size.h / 2);
        texts.push({ el, text: text.trim(), poly, rect, m, size, h, node, start: line.start });
      }
    }
  }

  // --- Controls and blocks -----------------------------------------------------------------
  const isControl = (el) =>
    el.matches("button, input, select, textarea, a[href], [data-control]") && !el.disabled;
  const inView = (el, poly) => {
    // Scrolled out of (or cut by) its scrolling area: not on show.
    const s = scroller(el);
    if (!s) return true;
    return depthInside(poly, rectPoly(s.getBoundingClientRect())) >= -T;
  };
  const controls = shown
    .filter(isControl)
    .map((el) => ({
      el,
      shape: shapeOf(el) ?? { poly: rectPoly(el.getBoundingClientRect()), shadowPolys: [] },
    }))
    .filter((c) => inView(c.el, c.shape.poly));
  const blocks = shown
    .filter((el) => !rootEls.includes(el))
    .map((el) => ({ el, shape: shapeOf(el) }))
    .filter((b) => b.shape && inView(b.el, b.shape.poly));
  const visibleTexts = texts.filter((t) => inView(t.el, t.poly));
  const related = (a, b) => a === b || a.contains(b) || b.contains(a);
  /** The focus ring's reach outside a control, px (0 when it draws none outside). */
  const ring = px(getComputedStyle(document.documentElement).getPropertyValue("--focus-reach"));
  const grown = (poly, by) => {
    const [cx, cy] = [
      poly.reduce((s, p) => s + p[0], 0) / 4,
      poly.reduce((s, p) => s + p[1], 0) / 4,
    ];
    return poly.map(([x, y]) => [x + Math.sign(x - cx) * by, y + Math.sign(y - cy) * by]);
  };

  // 1. Text over text.
  for (let i = 0; i < visibleTexts.length; i++) {
    for (let j = i + 1; j < visibleTexts.length; j++) {
      const a = visibleTexts[i];
      const b = visibleTexts[j];
      if (a.node === b.node && a.el === b.el && a.start === b.start) continue;
      const d = overlap(a.poly, b.poly);
      if (d > T) add("text-over-text", `${short(a.text)} / ${short(b.text)}`, `${d.toFixed(1)} px`);
    }
  }

  // 2. Text covered by something, or touching a control that is not its own.
  for (const t of visibleTexts) {
    const covers = new Map();
    let points = 0;
    for (const u of [0.04, 0.25, 0.5, 0.75, 0.96]) {
      for (const v of [0.15, 0.5, 0.85]) {
        const x =
          (t.poly[0][0] * (1 - u) + t.poly[1][0] * u) * (1 - v) +
          (t.poly[3][0] * (1 - u) + t.poly[2][0] * u) * v;
        const y = t.poly[0][1] * (1 - v) + t.poly[3][1] * v;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        points++;
        const hit = document.elementFromPoint(x, y);
        if (!hit || related(hit, t.el)) continue;
        // A see-through neighbour that only takes the pointer hides nothing.
        if (!drawsSomething(hit)) continue;
        covers.set(hit, (covers.get(hit) ?? 0) + 1);
      }
    }
    for (const [hit, n] of covers)
      add("text-covered", `${short(t.text)} by ${label(hit)}`, `${n} of ${points} points`);
    for (const c of controls) {
      if (related(c.el, t.el)) continue;
      const solids = [c.shape.poly, ...c.shape.shadowPolys];
      const near = Math.min(...solids.map((p) => distance(p, t.poly)));
      if (near < limits.textToControl - T)
        add("text-touches-control", `${short(t.text)} / ${label(c.el)}`, `${near.toFixed(1)} px`);
      else if (ring > 0 && overlap(grown(c.shape.poly, ring), t.poly) > T)
        add("text-under-focus-ring", `${short(t.text)} / ${label(c.el)}`);
    }
    for (const b of blocks) {
      if (b.shape.shadowPolys.length === 0 || related(b.el, t.el) || isControl(b.el)) continue;
      if (b.el.contains(t.el)) continue;
      const d = Math.max(...b.shape.shadowPolys.map((p) => overlap(p, t.poly)));
      if (d > T) add("text-covered", `${short(t.text)} by the shadow of ${label(b.el)}`);
    }
  }
  function drawsSomething(el) {
    if (shapeOf(el)) return true;
    return (
      [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) ||
      el.tagName === "IMG"
    );
  }

  // 3. Text or a control out of the block it stands on, or off the screen.
  const screenPoly = rectPoly({ left: 0, top: 0, right: innerWidth, bottom: innerHeight });
  const container = (el, own) => {
    for (let p = own ? el.parentElement : el; p; p = p.parentElement) {
      const s = shapeOf(p);
      if (s && !rootEls.includes(p)) return { el: p, shape: s };
      if (rootEls.includes(p)) return undefined;
    }
    return undefined;
  };
  for (const t of visibleTexts) {
    if (depthInside(t.poly, screenPoly) < -T) add("off-screen", short(t.text));
    const box = container(t.el, false);
    if (box) {
      const d = depthInside(t.poly, box.shape.poly);
      if (d < limits.textInset - T)
        add("text-spills", `${short(t.text)} out of ${label(box.el)}`, `${d.toFixed(1)} px inside`);
    }
    const clip = clipper(t.el);
    const cs = getComputedStyle(t.el);
    if (clip && !(cs.textOverflow === "ellipsis" && isPlayerName(t.el))) {
      const d = depthInside(t.poly, rectPoly(clip.getBoundingClientRect()));
      if (d < -1.5)
        add("text-clipped", `${short(t.text)} by ${label(clip)}`, `${(-d).toFixed(1)} px`);
    }
  }
  for (const c of controls) {
    if (depthInside(c.shape.poly, screenPoly) < -T) add("off-screen", label(c.el));
    const box = container(c.el, true);
    if (box) {
      const d = Math.min(
        ...[c.shape.poly, ...c.shape.shadowPolys].map((p) => depthInside(p, box.shape.poly)),
      );
      if (d < limits.textInset - T)
        add(
          "control-spills",
          `${label(c.el)} out of ${label(box.el)}`,
          `${d.toFixed(1)} px inside`,
        );
    }
  }

  // 4. Two controls too close, shadows included.
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i];
      const b = controls[j];
      if (related(a.el, b.el)) continue;
      let gap = distance(a.shape.poly, b.shape.poly);
      for (const p of a.shape.shadowPolys) gap = Math.min(gap, distance(p, b.shape.poly));
      for (const p of b.shape.shadowPolys) gap = Math.min(gap, distance(p, a.shape.poly));
      if (gap < limits.controlGap - T)
        add("controls-too-close", `${label(a.el)} / ${label(b.el)}`, `${gap.toFixed(1)} px`);
    }
  }

  // 5. Two blocks that are not one inside the other overlap, or two slanted ones touch.
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i];
      const b = blocks[j];
      if (related(a.el, b.el) || (isControl(a.el) && isControl(b.el))) continue;
      const [ba, bb] = [bounds(a.shape.poly), bounds(b.shape.poly)];
      const far = limits.blockGap + 8;
      if (ba[0] > bb[2] + far || bb[0] > ba[2] + far || ba[1] > bb[3] + far || bb[1] > ba[3] + far)
        continue;
      const depth = overlap(a.shape.poly, b.shape.poly);
      if (depth > 1.5)
        add("blocks-overlap", `${label(a.el)} / ${label(b.el)}`, `${depth.toFixed(1)} px`);
      else if (a.shape.layer !== "own" && b.shape.layer !== "own") {
        const gap = distance(a.shape.poly, b.shape.poly);
        if (gap < limits.blockGap - T)
          add("blocks-touch", `${label(a.el)} / ${label(b.el)}`, `${gap.toFixed(1)} px`);
      } else if (
        (a.shape.slanted || b.shape.slanted) &&
        !(a.el.className === b.el.className && a.el.parentElement === b.el.parentElement)
      ) {
        // Small slanted marks (a level plate, a bar): apart, but not as far as whole blocks.
        const gap = distance(a.shape.poly, b.shape.poly);
        if (gap < limits.markGap - T)
          add("blocks-touch", `${label(a.el)} / ${label(b.el)}`, `${gap.toFixed(1)} px`);
      }
    }
  }

  // 6. Text cut off with "…", except a player's own name.
  for (const el of shown) {
    const cs = getComputedStyle(el);
    const cut =
      cs.textOverflow === "ellipsis" || (cs.webkitLineClamp && cs.webkitLineClamp !== "none");
    if (!cut || isPlayerName(el)) continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 3)
      add("text-cut", `${short(el.textContent.trim())} in ${label(el)}`);
  }

  // 7. A number separated from its unit by a line break (within one block of text).
  const unit =
    /^(km\/h|km|mph|mi|m|s|ms|laps?|races?|rounds?|pts|points|xp|px|fps|hz|cars?|kink|banking|turns|tyres?|stops?|drivers?|opponents?|%|°|×)(?![a-z])/i;
  const lines = new Map();
  for (const t of visibleTexts) {
    let block = t.el;
    while (/^inline/.test(getComputedStyle(block).display) && block.parentElement)
      block = block.parentElement;
    if (/flex|grid/.test(getComputedStyle(block).display) && block !== t.el) block = t.el;
    if (!lines.has(block)) lines.set(block, []);
    lines.get(block).push(t);
  }
  for (const list of lines.values()) {
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]];
      if (b.rect.top - a.rect.top < a.rect.height * 0.5) continue;
      if (/[\d°]$/.test(a.text) && unit.test(b.text))
        add("unit-split", `${short(a.text)} | ${short(b.text)}`);
    }
  }

  // 8. Text under the smallest size.
  const least = 14;
  for (const t of visibleTexts) {
    const size = px(getComputedStyle(t.el).fontSize) * Math.abs(t.m[3]);
    if (size < least - 0.05) add("text-too-small", short(t.text), `${size.toFixed(1)} px`);
  }

  // 9. An area that scrolls without a sign that there is more, or scrolls sideways.
  for (const el of [...new Set([...rootEls, ...shown])]) {
    const cs = getComputedStyle(el);
    if (!/auto|scroll/.test(cs.overflowY + cs.overflowX)) continue;
    if (el.scrollWidth > el.clientWidth + 1)
      add("scrolls-sideways", label(el), `${el.scrollWidth - el.clientWidth} px`);
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    const sign = el.nextElementSibling;
    if (!sign?.classList.contains("scroll-sign") || !visible(sign))
      add("scrolls-without-sign", label(el), `${el.scrollHeight - el.clientHeight} px`);
  }
  return findings;
}

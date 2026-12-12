/**
 * Dev-only track editor (prompt 14 part 3). Run `pnpm dev` and open
 * http://localhost:5173/editor.html. Not part of the production build (vite.config.ts builds
 * index.html only), and Save works only on the Vite dev server.
 *
 * Open a spec from the game's list or start from a template; select pieces in the top-down
 * view or the list and edit them (fields or drag handles); insert, delete and move pieces;
 * let the builder close the loop. The 3D preview uses the game's renderer; Drive puts you
 * on it with the real physics in either car, AI race runs a quick race. Track-check warnings
 * update with every change. URL: ?spec=<id> or ?template=<kind>.
 */
import {
  type BuiltTrackSpec,
  buildTrackSpec,
  CAR_CLASSES,
  type CarParams,
  createRace,
  DEFAULT_RACE_CONFIG,
  FIXED_DT,
  type PieceSpec,
  poseAt,
  type RaceConfig,
  type RaceState,
  type RoadSpec,
  roadSurfaceAt,
  STEPS_PER_SECOND,
  stepRace,
  type TemplateKind,
  TRACK_SPECS,
  TRACK_TEMPLATES,
  type TrackSpec,
  TrackSpecError,
} from "@game/shared";
import { checkShape, pitSummary, roadSummary } from "@game/shared/testing";
import { interpolateCar } from "../game/interpolate.js";
import { createKeyboardInput } from "../input/keyboard.js";
import { prepareLook } from "../render/look-assets.js";
import { loadGameModels } from "../render/models.js";
import { QUALITY_CHOICES, type Quality } from "../render/quality.js";
import { GameRenderer } from "../render/scene.js";
import "../style.css";
import "./editor.css";
import { type HandleKind, PlanView } from "./plan-view.js";
import {
  autoClose,
  deletePiece,
  insertPiece,
  isSpecId,
  movePiece,
  newPiece,
  piecesOf,
  type RunoffKey,
  setPieceField,
  setPitLane,
  setRunoff,
} from "./spec-edit.js";

// --- Page ------------------------------------------------------------------------------------

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app missing");
app.innerHTML = `
  <div class="editor">
    <aside class="editor-panel">
      <h1>Track editor <small>dev only</small></h1>
      <div class="row">
        <select data-field="open"></select>
        <button type="button" data-action="open">Open</button>
      </div>
      <div class="spec-fields"></div>
      <div class="row">
        <button type="button" data-action="undo" title="Ctrl+Z">Undo</button>
        <button type="button" data-action="close" title="Mark straights and a turn for the builder to close the loop">Auto close</button>
        <button type="button" data-action="save" class="primary">Save</button>
      </div>
      <p class="status" data-field="status"></p>
      <h2>Pieces</h2>
      <ol class="pieces" data-field="pieces"></ol>
      <div class="row">
        <button type="button" data-action="add-straight">+ Straight</button>
        <button type="button" data-action="add-left">+ Left</button>
        <button type="button" data-action="add-right">+ Right</button>
      </div>
      <div class="row">
        <button type="button" data-action="up">▲</button>
        <button type="button" data-action="down">▼</button>
        <button type="button" data-action="delete">Delete</button>
      </div>
      <div class="piece-fields" data-field="piece"></div>
      <h2>Track check</h2>
      <ul class="warnings" data-field="warnings"></ul>
    </aside>
    <main class="editor-main">
      <canvas class="plan" data-field="plan"></canvas>
      <div class="preview" data-field="preview">
        <div class="preview-bar">
          <select data-field="car"><option value="stock">SRL Stock</option><option value="open">SRL Open</option></select>
          <select data-field="quality"></select>
          <button type="button" data-action="drive">Drive</button>
          <button type="button" data-action="ai">AI race</button>
          <button type="button" data-action="stop">Stop</button>
          <span class="drive-hud" data-field="hud"></span>
        </div>
      </div>
    </main>
  </div>`;

const $ = <T extends HTMLElement>(selector: string) => {
  const found = app.querySelector<T>(selector);
  if (!found) throw new Error(`${selector} missing`);
  return found;
};
const field = <T extends HTMLElement>(name: string) => $<T>(`[data-field="${name}"]`);
const action = (name: string, run: () => void) =>
  $<HTMLButtonElement>(`[data-action="${name}"]`).addEventListener("click", run);

const openSelect = field<HTMLSelectElement>("open");
for (const spec of TRACK_SPECS)
  openSelect.add(new Option(`Track: ${spec.name}`, `spec:${spec.id}`));
for (const kind of Object.keys(TRACK_TEMPLATES)) {
  openSelect.add(new Option(`New from template: ${kind}`, `template:${kind}`));
}
const qualitySelect = field<HTMLSelectElement>("quality");
for (const q of QUALITY_CHOICES) qualitySelect.add(new Option(`Graphics: ${q}`, q));
qualitySelect.value = "low";

// --- State -----------------------------------------------------------------------------------

let spec: TrackSpec = initialSpec();
let selected = 0;
let built: BuiltTrackSpec | undefined;
const undo: TrackSpec[] = [];
/** The spec as last saved or opened from the game's list ("" = never saved). */
let lastSaved = TRACK_SPECS.includes(spec) ? JSON.stringify(spec) : "";

function initialSpec(): TrackSpec {
  const q = new URLSearchParams(window.location.search);
  const template = q.get("template") as TemplateKind | null;
  if (template && template in TRACK_TEMPLATES) {
    openSelect.value = `template:${template}`;
    return TRACK_TEMPLATES[template]();
  }
  const id = q.get("spec");
  return TRACK_SPECS.find((s) => s.id === id) ?? TRACK_SPECS[0] ?? TRACK_TEMPLATES["road-course"]();
}

/** Applies an edit (kept for undo) and rebuilds everything. */
function edit(next: TrackSpec, live = false): void {
  if (next === spec) return;
  if (!live) undo.push(spec);
  if (undo.length > 200) undo.shift();
  spec = next;
  refresh(live);
}

const plan = new PlanView(field<HTMLCanvasElement>("plan"), {
  select: (index) => {
    selected = index;
    refresh(true);
    showPieceAtPreview();
  },
  drag: (index, kind: HandleKind, value) => {
    const key = kind === "length" ? "length" : kind === "radius" ? "radius" : "angleDeg";
    if (!dragging) {
      undo.push(spec);
      dragging = true;
    }
    edit(setPieceField(spec, index, key, value), true);
  },
  dragEnd: () => {
    dragging = false;
    refresh(false);
  },
});
let dragging = false;

// --- Building and the panels ----------------------------------------------------------------

function refresh(live: boolean): void {
  const current = TRACK_SPECS.some((s) => s.id === spec.id) ? `spec:${spec.id}` : "";
  if (current && openSelect.value !== current) openSelect.value = current;
  const problems: string[] = [];
  try {
    built = buildTrackSpec(spec);
  } catch (error) {
    built = undefined;
    if (error instanceof TrackSpecError) problems.push(...error.problems);
    else problems.push(error instanceof Error ? error.message : String(error));
  }
  selected = Math.min(selected, piecesOf(spec).length - 1);
  plan.set(built, selected);
  renderSpecFields();
  renderPieces();
  renderPieceFields();
  if (!live) {
    renderWarnings(problems);
    schedulePreview();
  }
  const status = field("status");
  const dirty = JSON.stringify(spec) !== lastSaved;
  status.textContent = built
    ? `${(built.track.length / 1000).toFixed(3)} km · ${piecesOf(spec).length} pieces${dirty ? " · unsaved" : ""}`
    : "does not build (see Track check)";
}

function renderWarnings(problems: readonly string[]): void {
  const list = field("warnings");
  const items: [string, string][] = problems.map((p) => ["error", p]);
  if (built) {
    const shape = checkShape(built.track, built);
    for (const a of built.closing.adjusted) {
      items.push([
        "info",
        `closing: piece ${a.piece + 1} ${a.from.toFixed(1)} → ${a.to.toFixed(1)} m`,
      ]);
    }
    for (const issue of shape.issues) {
      const at = issue.s === undefined ? "" : ` at ${issue.s.toFixed(0)} m`;
      items.push([issue.level, `${issue.message}${at}`]);
    }
    const road = roadSummary(built.track);
    if (road) {
      items.push([
        "info",
        `width ${road.width[0].toFixed(0)}–${road.width[1].toFixed(0)} m · elevation ${road.elevation[0].toFixed(1)}–${road.elevation[1].toFixed(1)} m (${(road.maxGrade * 100).toFixed(1)}%)`,
      ]);
      if (road.lineOverrun > 0.05) {
        items.push(["error", `AI racing line runs ${road.lineOverrun.toFixed(2)} m off the track`]);
      }
    }
    const pit = pitSummary(built.track);
    if (pit) {
      items.push([
        "info",
        `pit lane ${pit.length.toFixed(0)} m · ${pit.boxes} boxes · limit ${(pit.speedLimit * 3.6).toFixed(0)} km/h · wall meets the edge at ${pit.merge.toFixed(0)} m`,
      ]);
    }
    if (shape.issues.length === 0 && problems.length === 0) items.push(["ok", "shape clean"]);
  }
  list.replaceChildren(
    ...items.map(([level, text]) => {
      const li = document.createElement("li");
      li.className = level;
      li.textContent = text;
      return li;
    }),
  );
}

function input(
  label: string,
  value: string | number | undefined,
  onChange: (v: string) => void,
  type = "number",
): HTMLLabelElement {
  const wrap = document.createElement("label");
  wrap.textContent = label;
  const el = document.createElement("input");
  el.type = type;
  if (type === "number") el.step = "any";
  el.value = value === undefined ? "" : String(value);
  el.addEventListener("change", () => onChange(el.value));
  wrap.append(el);
  return wrap;
}

function select(
  label: string,
  value: string | undefined,
  options: readonly string[],
  onChange: (v: string) => void,
): HTMLLabelElement {
  const wrap = document.createElement("label");
  wrap.textContent = label;
  const el = document.createElement("select");
  for (const o of options) el.add(new Option(o === "" ? "(default)" : o, o));
  el.value = value ?? "";
  el.addEventListener("change", () => onChange(el.value));
  wrap.append(el);
  return wrap;
}

const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

function renderSpecFields(): void {
  const box = $(".spec-fields");
  const parts: HTMLElement[] = [
    input("Id", spec.id, (v) => edit({ ...spec, id: v.trim() }), "text"),
    input("Name", spec.name, (v) => edit({ ...spec, name: v }), "text"),
    input("Width (m)", spec.width, (v) => edit({ ...spec, width: num(v) ?? spec.width })),
  ];
  const road = spec.road;
  if (road) {
    const setRoad = (patch: Partial<RoadSpec>) => edit({ ...spec, road: { ...road, ...patch } });
    parts.push(
      input("Kerb width (m)", road.kerbWidth, (v) => setRoad({ kerbWidth: num(v) ?? 0 })),
      select("Run-off", road.runoff.surface, ["grass", "gravel", "paved"], (v) =>
        setRoad({ runoff: { ...road.runoff, surface: v as RoadSpec["runoff"]["surface"] } }),
      ),
      input("Run-off width (m)", road.runoff.width, (v) =>
        setRoad({ runoff: { ...road.runoff, width: num(v) ?? road.runoff.width } }),
      ),
    );
  }
  parts.push(...pitFields());
  if (spec.oval) {
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = "Oval template: convert it to pieces to edit it here.";
    const convert = document.createElement("button");
    convert.type = "button";
    convert.textContent = "Convert to pieces";
    convert.addEventListener("click", () => {
      if (!built) return;
      const { oval: _template, ...rest } = spec;
      edit({ ...rest, pieces: built.pieces });
    });
    parts.push(note, convert);
  }
  box.replaceChildren(...parts);
}

/** The pit lane's fields (prompt 15): add or remove it, side, entry, exit, boxes, limit. */
function pitFields(): HTMLElement[] {
  const toggle = document.createElement("label");
  toggle.textContent = "Pit lane";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = spec.pit !== undefined;
  box.addEventListener("change", () => edit(setPitLane(spec, box.checked ? {} : undefined)));
  toggle.append(box);
  const pit = spec.pit;
  if (!pit) return [toggle];
  const set = (key: Parameters<typeof setPitLane>[1] & object) => edit(setPitLane(spec, key));
  return [
    toggle,
    select("Pit side", pit.side, ["left", "right"], (v) => set({ side: v })),
    input("Pit entry (m before line)", pit.entry, (v) => set({ entry: num(v) ?? pit.entry })),
    input("Pit exit (m after line)", pit.exit, (v) => set({ exit: num(v) ?? pit.exit })),
    input("Boxes", pit.boxes, (v) => set({ boxes: num(v) ?? pit.boxes })),
    input("Pit speed limit (km/h)", pit.speedLimitKmh, (v) =>
      set({ speedLimitKmh: num(v) ?? pit.speedLimitKmh }),
    ),
    input("Pit taper (m)", pit.taper, (v) => set({ taper: num(v) })),
    input("Pit wall gap (m)", pit.wallGap, (v) => set({ wallGap: num(v) })),
  ];
}

function describe(p: PieceSpec): string {
  if (p.kind === "straight")
    return `Straight ${p.length.toFixed(0)} m${p.close ? ` (closes ${p.close})` : ""}`;
  const angle = p.closesHeading ? "auto" : `${p.angleDeg ?? "?"}°`;
  return `${p.kind === "kink" ? "Kink" : "Turn"} ${p.direction} r${p.radius} ${angle}`;
}

function renderPieces(): void {
  const list = field("pieces");
  list.replaceChildren(
    ...piecesOf(spec).map((p, i) => {
      const li = document.createElement("li");
      li.textContent = `${p.label ? `${p.label}: ` : ""}${describe(p)}`;
      li.className = i === selected ? "selected" : "";
      li.addEventListener("click", () => {
        selected = i;
        refresh(true);
        showPieceAtPreview();
      });
      return li;
    }),
  );
}

function renderPieceFields(): void {
  const box = field("piece");
  const p = piecesOf(spec)[selected];
  if (!p) {
    box.replaceChildren();
    return;
  }
  const set = (key: string, value: unknown) => edit(setPieceField(spec, selected, key, value));
  const parts: HTMLElement[] = [
    select("Kind", p.kind, ["straight", "turn", "kink"], (v) => set("kind", v)),
    input("Label", p.label, (v) => set("label", v || undefined), "text"),
  ];
  if (p.kind === "straight") {
    parts.push(
      input("Length (m)", p.length, (v) => set("length", num(v))),
      select("Closes", p.close, ["", "along", "across"], (v) => set("close", v || undefined)),
      input("Banking (°)", p.bankingDeg, (v) => set("bankingDeg", num(v))),
    );
  } else {
    const closes = document.createElement("label");
    closes.textContent = "Angle closes the loop";
    const box2 = document.createElement("input");
    box2.type = "checkbox";
    box2.checked = p.closesHeading === true;
    box2.addEventListener("change", () => set("closesHeading", box2.checked || undefined));
    closes.append(box2);
    parts.push(
      select("Direction", p.direction, ["left", "right"], (v) => set("direction", v)),
      input("Radius (m)", p.radius, (v) => set("radius", num(v))),
      input("Angle (°)", p.angleDeg, (v) => set("angleDeg", num(v))),
      closes,
      input("Banking (°, + = outside up)", p.bankingDeg, (v) => set("bankingDeg", num(v) ?? 0)),
      input("Spiral in (m)", p.spiralIn, (v) => set("spiralIn", num(v))),
      input("Spiral out (m)", p.spiralOut, (v) => set("spiralOut", num(v))),
    );
  }
  if (spec.road) {
    parts.push(
      input("Width (m)", p.width, (v) => set("width", num(v))),
      input("Elevation at end (m)", p.elevation, (v) => set("elevation", num(v))),
      select("Kerbs", p.kerbs, ["", "none", "inside", "outside", "both"], (v) =>
        set("kerbs", v || undefined),
      ),
    );
    const keys: RunoffKey[] =
      p.kind === "straight" ? ["left", "right"] : ["left", "right", "inside", "outside"];
    for (const key of keys) {
      const side = p.runoff?.[key];
      parts.push(
        select(`Run-off ${key}`, side?.surface, ["", "grass", "gravel", "paved"], (v) =>
          edit(setRunoff(spec, selected, key, "surface", v || undefined)),
        ),
        input(`Run-off ${key} width (m)`, side?.width, (v) =>
          edit(setRunoff(spec, selected, key, "width", num(v))),
        ),
      );
    }
  }
  box.replaceChildren(...parts);
}

// --- Buttons ---------------------------------------------------------------------------------

action("open", () => {
  const [kind, id] = openSelect.value.split(":");
  const next =
    kind === "template"
      ? TRACK_TEMPLATES[id as TemplateKind]()
      : TRACK_SPECS.find((s) => s.id === id);
  if (!next) return;
  stopDriving();
  undo.length = 0;
  selected = 0;
  spec = next;
  lastSaved = kind === "spec" ? JSON.stringify(next) : "";
  refresh(false);
});
action("undo", undoEdit);
action("close", () => edit(autoClose(spec)));
action("add-straight", () => insertAndSelect(newPiece("straight")));
action("add-left", () => insertAndSelect(newPiece("turn", "left")));
action("add-right", () => insertAndSelect(newPiece("turn", "right")));
action("delete", () => edit(deletePiece(spec, selected)));
action("up", () => {
  if (selected <= 0) return;
  edit(movePiece(spec, selected, -1));
  selected -= 1;
  refresh(true);
});
action("down", () => {
  if (selected >= piecesOf(spec).length - 1) return;
  edit(movePiece(spec, selected, 1));
  selected += 1;
  refresh(true);
});
action("save", () => void save());
window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "z" && !driving) {
    e.preventDefault();
    undoEdit();
  }
});

function insertAndSelect(piece: PieceSpec): void {
  edit(insertPiece(spec, selected, piece));
  selected += 1;
  refresh(true);
}

function undoEdit(): void {
  const prev = undo.pop();
  if (!prev) return;
  spec = prev;
  refresh(false);
}

/** Writes the spec file through the Vite dev server (vite.config.ts, `trackEditorSave`). */
async function save(): Promise<void> {
  const status = field("status");
  if (!isSpecId(spec.id)) {
    status.textContent = "Save: the id must be lowercase letters, digits and dashes";
    return;
  }
  try {
    const response = await fetch("/__track-editor/save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ spec }),
    });
    const body = (await response.json()) as { path?: string; error?: string; listed?: boolean };
    if (!response.ok) throw new Error(body.error ?? response.statusText);
    lastSaved = JSON.stringify(spec);
    status.textContent = `Saved ${body.path}${body.listed ? "" : " (new: add it to TRACK_SPECS in specs/index.ts)"}`;
  } catch (error) {
    status.textContent = `Save failed: ${error instanceof Error ? error.message : String(error)} (Save needs pnpm dev)`;
  }
}

// --- 3D preview, driving and the AI race -------------------------------------------------------

const preview = field("preview");
const hud = field("hud");
const [models, look] = await Promise.all([loadGameModels(), prepareLook()]);
let renderer: GameRenderer | undefined;
let previewTimer: number | undefined;
let driving = false;
let race: RaceState | undefined;
let human: number | undefined;
let params: CarParams = CAR_CLASSES.stock as CarParams;
let accumulator = 0;
let lastFrame = performance.now();
let prevCars = [] as RaceState["cars"][number]["car"][];
// Driving keys only while the preview has focus, so the panel's fields keep Enter and arrows.
preview.tabIndex = 0;
const keyboard = createKeyboardInput(preview);

function schedulePreview(): void {
  window.clearTimeout(previewTimer);
  previewTimer = window.setTimeout(rebuildPreview, 400);
}

function rebuildPreview(): void {
  if (!built) return;
  stopDriving();
  renderer?.dispose();
  renderer = new GameRenderer(
    built.track,
    preview,
    models,
    qualitySelect.value as Quality,
    look,
    built.data,
  );
  resizePreview();
  showPieceAtPreview();
}

/** Parks one car at the start of the selected piece, so the preview looks along it. */
function showPieceAtPreview(): void {
  if (!built || !renderer || driving) return;
  const l = built.layout[Math.max(0, selected)];
  const s = Math.max(0, (l?.s0 ?? 0) - 20);
  const config = raceConfig(0);
  race = createRace(config, built.track, ["human"]);
  const car = race.cars[0];
  if (!car) return;
  const parked = carAt(s);
  race = { ...race, cars: [{ ...car, car: parked }] };
  prevCars = [parked];
  human = undefined;
  renderer.setCars([{ number: undefined }], field<HTMLSelectElement>("car").value);
  renderer.snapCamera();
}

/** A car standing still on the centreline at `s`, facing along the track. */
function carAt(s: number) {
  if (!built) throw new Error("no track");
  const start = createRace(raceConfig(0), built.track, ["human"]).cars[0]?.car;
  if (!start) throw new Error("no car");
  const p = poseAt(built.track, s);
  return { ...start, x: p.x, y: p.y, heading: p.heading };
}

function raceConfig(opponents: number): RaceConfig {
  return {
    ...DEFAULT_RACE_CONFIG,
    trackId: spec.id,
    carClass: field<HTMLSelectElement>("car").value,
    laps: 3,
    opponents: opponents as RaceConfig["opponents"],
    seed: Math.floor(Math.random() * 2 ** 32),
  };
}

function startRace(withHuman: boolean): void {
  if (!built || !renderer) return;
  const carClass = field<HTMLSelectElement>("car").value;
  params = (CAR_CLASSES[carClass] ?? CAR_CLASSES.stock) as CarParams;
  const drivers = withHuman
    ? (["human"] as const)
    : (["medium", "easy", "medium", "easy", "medium", "easy", "medium", "easy"] as const);
  race = createRace(raceConfig(drivers.length - 1), built.track, [...drivers]);
  prevCars = race.cars.map((c) => c.car);
  human = withHuman ? 0 : undefined;
  renderer.setCars(
    race.cars.map((c) => ({ number: withHuman && c.id === 0 ? undefined : c.id + 1 })),
    carClass,
  );
  driving = true;
  accumulator = 0;
  lastFrame = performance.now();
  keyboard.releaseAll();
  preview.focus();
}

function stopDriving(): void {
  driving = false;
  hud.textContent = "";
}

action("drive", () => startRace(true));
action("ai", () => startRace(false));
action("stop", () => {
  stopDriving();
  showPieceAtPreview();
});
qualitySelect.addEventListener("change", rebuildPreview);
field<HTMLSelectElement>("car").addEventListener("change", showPieceAtPreview);

function resizePreview(): void {
  const r = preview.getBoundingClientRect();
  renderer?.resize({
    width: Math.max(1, r.width),
    height: Math.max(1, r.height),
    pixelRatio: window.devicePixelRatio || 1,
  });
}
new ResizeObserver(resizePreview).observe(preview);

function renderFrame(alpha: number, frameSeconds: number): void {
  if (!renderer || !race) return;
  const poses = race.cars.map((c, i) => interpolateCar(prevCars[i] ?? c.car, c.car, alpha));
  renderer.render(poses, 0, frameSeconds);
}

function frame(now: number): void {
  const frameSeconds = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (driving && race && built) {
    accumulator += frameSeconds;
    while (accumulator >= FIXED_DT) {
      prevCars = race.cars.map((c) => c.car);
      const inputs =
        human === undefined
          ? []
          : [keyboard.sample(FIXED_DT, { speed: race.cars[human]?.car.speed ?? 0 })];
      race = stepRace(race, inputs, built.track, params);
      accumulator -= FIXED_DT;
    }
    keyboard.consumeActions();
    renderFrame(accumulator / FIXED_DT, frameSeconds);
  } else if (race) {
    // Parked: the preview still renders (the camera settles, the window may resize).
    renderFrame(1, frameSeconds);
  }
  if (driving && race && built) {
    const car = race.cars[0];
    if (car) {
      const laps = car.progress.laps;
      const last = laps[laps.length - 1];
      const surface = roadSurfaceAt(built.track, car.point.s, car.point.lateral);
      hud.textContent = `${(car.car.speed * 3.6).toFixed(0)} km/h · lap ${car.progress.lapsCompleted + 1} · last ${
        last ? (last.steps / STEPS_PER_SECOND).toFixed(2) : "–"
      } s · ${surface} · limits ${car.limits.warnings}/${car.limits.penalties}`;
    }
  }
  requestAnimationFrame(frame);
}

refresh(false);
requestAnimationFrame(frame);
// For screenshots and checks from the browser console: the current spec and track.
Object.assign(window, { trackEditor: { spec: () => spec, built: () => built } });

// Regenerates every model in assets/export/models/ from the generator scripts in
// assets/source/models/ (ADR 0008). Run from the repo root:
//   pnpm models:build            build into assets/export/models/
//   pnpm models:build --check    build into a temp folder and fail if any file differs
//                                from the committed one (the models are deterministic)
// Needs Blender 5.3 (or the `bpy` 5.3 Python module); see assets/README.md. It is found
// in this order: $BLENDER (path to the blender executable), $BPY_PYTHON (a Python that
// can `import bpy`), `blender` on the PATH, then `python3` with bpy installed.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildTrack,
  GT_DIMENSIONS,
  GT_MAKE_IDS,
  OPEN_CAR,
  OPEN_FRONT_OVERHANG,
  OPEN_FRONT_TRACK_HALF,
  OPEN_FRONT_TYRE_WIDTH,
  OPEN_HEIGHT,
  OPEN_REAR_OVERHANG,
  OPEN_REAR_TRACK_HALF,
  OPEN_REAR_TYRE_WIDTH,
  OPEN_TYRE_DIAMETER,
  ovalGantryLegs,
  PROVING_OVAL,
  STOCK_CAR,
  startGantrySpan,
  TRACK_LIST,
} from "../../shared/dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sourceDir = join(root, "assets", "source", "models");
const exportDir = join(root, "assets", "export", "models");
const check = process.argv.includes("--check");

/** The shared game constants the models must match. */
const params = {
  car: { halfLength: STOCK_CAR.halfLength, halfWidth: STOCK_CAR.halfWidth },
  openCar: {
    halfLength: OPEN_CAR.halfLength,
    halfWidth: OPEN_CAR.halfWidth,
    height: OPEN_HEIGHT,
    frontOverhang: OPEN_FRONT_OVERHANG,
    rearOverhang: OPEN_REAR_OVERHANG,
    frontTrackHalf: OPEN_FRONT_TRACK_HALF,
    rearTrackHalf: OPEN_REAR_TRACK_HALF,
    tyreDiameter: OPEN_TYRE_DIAMETER,
    frontTyreWidth: OPEN_FRONT_TYRE_WIDTH,
    rearTyreWidth: OPEN_REAR_TYRE_WIDTH,
  },
  // SRL GT (prompt 17): every make's size (GT_DIMENSIONS in shared/src/car/gt.ts).
  gtCars: Object.fromEntries(
    GT_MAKE_IDS.map((make) => {
      const d = GT_DIMENSIONS[make];
      return [make, { ...d, halfLength: d.length / 2, halfWidth: d.width / 2 }];
    }),
  ),
  track: {
    halfWidth: PROVING_OVAL.width / 2,
    wallHeight: PROVING_OVAL.wallHeight,
    // One gantry and footbridge per oval track width in the game (they span the surface).
    widths: [...new Set(TRACK_LIST.filter((d) => !d.def.road).map((d) => d.def.width))].sort(
      (a, b) => a - b,
    ),
    // One start/finish gantry per oval (prompt 16, open question #60): its inner leg on the
    // pit wall at the line, clear of the lane (ovalGantryLegs). The ovals' widths differ, so
    // the gantry keeps its per-width name.
    ovalGantries: TRACK_LIST.flatMap((d) => {
      const legs = d.def.road ? undefined : ovalGantryLegs(buildTrack(d.def));
      return legs ? [{ ...legs, width: d.def.width }] : [];
    }),
    // Road courses (prompt 14): one start/finish gantry per span, its legs behind the
    // barriers at the line (startGantrySpan).
    roadGantries: TRACK_LIST.flatMap((d) => {
      const span = d.def.road ? startGantrySpan(buildTrack(d.def)) : undefined;
      return span ? [{ ...span, width: d.def.width }] : [];
    }),
  },
};

function canRun(command, args) {
  const result = spawnSync(command, args, { stdio: "ignore" });
  return result.status === 0;
}

/** The command that runs build.py, or undefined when no Blender is found. */
function findBlender() {
  const script = join(sourceDir, "build.py");
  const viaBlender = (exe) => [
    exe,
    ["--background", "--factory-startup", "--python", script, "--"],
  ];
  const viaPython = (exe) => [exe, [script]];
  if (process.env.BLENDER) return viaBlender(process.env.BLENDER);
  if (process.env.BPY_PYTHON) return viaPython(process.env.BPY_PYTHON);
  if (canRun("blender", ["--version"])) return viaBlender("blender");
  for (const python of ["python3", "python"]) {
    if (canRun(python, ["-c", "import bpy"])) return viaPython(python);
  }
  return undefined;
}

const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

const blender = findBlender();
if (!blender) {
  console.error(
    "Blender was not found. Install Blender 5.3 and put it on the PATH (or set BLENDER),\n" +
      "or `pip install bpy==5.3.0` into a Python 3.13 and set BPY_PYTHON. See assets/README.md.",
  );
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "models-"));
try {
  const paramsFile = join(work, "params.json");
  writeFileSync(paramsFile, JSON.stringify(params, null, 2));
  const outDir = check ? join(work, "out") : exportDir;
  const [command, args] = blender;
  const result = spawnSync(command, [...args, "--params", paramsFile, "--out", outDir], {
    encoding: "utf8",
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
    maxBuffer: 64 * 1024 * 1024,
  });
  const reportLine = (result.stdout ?? "").split("\n").find((l) => l.startsWith("MODEL_REPORT "));
  if (result.status !== 0 || !reportLine) {
    console.error(result.stdout?.slice(-4000));
    console.error(result.stderr?.slice(-4000));
    console.error(`Model build failed (exit code ${result.status}).`);
    process.exit(1);
  }
  const report = JSON.parse(reportLine.slice("MODEL_REPORT ".length));
  for (const [model, parts] of Object.entries(report)) {
    const file = join(outDir, `${model}.glb`);
    const kb = (statSync(file).size / 1024).toFixed(1);
    console.log(`${model}.glb  ${kb} kB  sha256 ${sha(file).slice(0, 12)}`);
    for (const [part, triangles] of Object.entries(parts)) {
      console.log(`  ${part.padEnd(16)} ${String(triangles).padStart(6)} triangles`);
    }
  }
  if (check) {
    const changed = readdirSync(outDir).filter((name) => {
      try {
        return sha(join(outDir, name)) !== sha(join(exportDir, name));
      } catch {
        return true;
      }
    });
    if (changed.length > 0) {
      console.error(`Differs from the committed models: ${changed.join(", ")}`);
      console.error("Run `pnpm models:build` and commit the result.");
      process.exit(1);
    }
    console.log("All models match the committed files.");
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

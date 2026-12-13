"""Builds every game model into assets/export/models/ (see assets/README.md).

Run through the root script, which passes the shared game constants:
    pnpm models:build
or by hand with either Blender or the `bpy` Python module:
    blender --background --factory-startup --python build.py -- --params p.json --out DIR
    python build.py --params p.json --out DIR

`--params` is a JSON file written by tools/models/build-models.mjs with the car and track
dimensions from @game/shared, so the models always match the simulation.
"""

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import car_gt_01  # noqa: E402
import car_open_01  # noqa: E402
import car_stock_01  # noqa: E402
import venue_props_01  # noqa: E402
from lib import export_glb, reset_scene  # noqa: E402

MODELS = {
    "car_stock_01": car_stock_01.build,
    "car_open_01": car_open_01.build,
    # SRL GT (prompt 17): one parametric script, one model file per make.
    **{f"car_gt_{make}_01": car_gt_01.builder(make) for make in car_gt_01.MAKES},
    "venue_props_01": venue_props_01.build,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    parser = argparse.ArgumentParser()
    parser.add_argument("--params", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--only", default=None, help="build just this model")
    args = parser.parse_args(argv)
    with open(args.params, encoding="utf-8") as f:
        params = json.load(f)
    os.makedirs(args.out, exist_ok=True)
    report = {}
    for name, build in MODELS.items():
        if args.only and args.only != name:
            continue
        reset_scene()
        report[name] = build(params)
        export_glb(os.path.join(args.out, f"{name}.glb"))
    print("MODEL_REPORT " + json.dumps(report, sort_keys=True))


if __name__ == "__main__":
    main()

"""Generator for the four SRL GT cars (prompt 17), one parametric body with four styles:
car_gt_cft_01.glb, car_gt_brennvik_01.glb, car_gt_ostvald_01.glb, car_gt_ilvane_01.glb,
each in two levels of detail.

Shape rules (docs/art-and-audio/design-language.md): real proportions first, no raw
primitives on show, silhouette over surface detail. Each body is one loft of rounded cross
sections (wide flared arches, a pinched waist between them, tumblehome sides, a rounded
shoulder) with a greenhouse loft on top; lamps, grilles, vents and marks are decals.

Size: everything comes from params["gtCars"][make], the `GT_DIMENSIONS` in
shared/src/car/gt.ts (assets/source/models/reference/gt-proportions.md): length, width,
height, wing height, wheelbase, overhangs, track and tyres. Only those numbers come from the
reference: every shape here is our own. The splitter reaches the front of the car's length,
the diffuser the back; the arches reach its width, the rear wing its wing height.

Each make has its own signature (docs/art-and-audio/design-language.md, "SRL GT makes"):
  cft       long bonnet with twin raised ridges, a tall upright cabin set back, a notchback
            boot, a wide wing high on two straight pylons; three slanted lamp dashes, a low
            letterbox mouth, three diagonal gills behind the front wheel, two stacked bar
            tail lamps per side
  brennvik  long bonnet with a central vented dome, round fat arches, a short cabin and a
            ducktail with a low wing on angled endplates; hooded slit lamps, a wide rounded
            mouth, a single strake vent, triangular tail lamps
  ostvald   low short nose, cabin forward, an upright rear window and a raised louvred
            engine deck behind it, intakes ahead of the rear wheels, a wing on tall
            endplates standing on the deck; stacked square lamps, three small nose intakes,
            vertical bar tail lamps
  ilvane   cab-forward wedge, a roof scoop, a flat louvred engine cover, a deep scoop in the
            doors, a wing on outboard pylons from the rear arches; arrowhead lamps, a
            pointed duct mouth, one full-width tail lamp bar
None of them uses the signature features listed in gt-proportions.md (split kidney grilles,
round lamps on upright wings, a one-curve fastback down to a rear engine lid, vertical-slat
trapezoid grilles, contrasting blade panels behind the doors) or any real make's badge, light
signature or name.

Nodes (the client relies on these names, as for car_stock_01 and car_open_01):
  car_lod0, car_lod1             one group per level of detail (near, far)
  lod0_wheel_fl ... lod1_wheel_rr  wheel pivots at the hub centres

Materials (contract with client/src/render/car-model.ts):
  paint      main livery colour        stripe   second livery colour (wing, splitter lip,
                                                 mirrors)
  helmet, helmet_trim   the driver's helmet: a light shell the client keeps, or repaints
             with the player's helmet design (prompt 21)
  glass, trim, under, tyre, rim, chrome   fixed colours
  taillight  the make's tail lamps; glow when the car brakes
  decal_*    decal slots with UVs 0..1: decal_number_l/_r (doors), decal_number_roof,
             decal_sponsor_hood, decal_sponsor_l/_r (lower doors), decal_badge_l/_r (SRL GT
             badge, front wings), decal_make_nose, decal_make_tail (the make's badge),
             decal_lamp_l/_r (the make's headlamps), decal_grille (the make's mouth),
             decal_vent_l/_r (the make's side vents), decal_swoosh_l/_r, decal_banner
             (windscreen), decal_tail (tail panel), decal_tyre, decal_cabin (the cabin seen
             through the open side windows: no outline, tinted dark)
"""

import math

from lib import Materials, MeshBuilder, count_triangles, empty, rot_x, translate

FLOOR_Z = 0.10
DECAL_LIFT = 0.008
SWOOSH_LIFT = 0.004
MAKES = ("cft", "brennvik", "ostvald", "ilvane")


def lerp(a, b, t):
    return a + (b - a) * t


def lerp_table(table, x):
    """Piecewise-linear lookup in a list of (x, value) sorted by x."""
    if x <= table[0][0]:
        return table[0][1]
    for (x0, v0), (x1, v1) in zip(table, table[1:], strict=False):
        if x <= x1:
            t = (x - x0) / (x1 - x0)
            return v0 + (v1 - v0) * t
    return table[-1][1]


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


class Layout:
    """The car's size from the shared constants (params["gtCars"][make])."""

    def __init__(self, dims):
        self.half_length = dims["halfLength"]
        self.half_width = dims["halfWidth"]
        self.height = dims["height"]
        self.wing_height = dims["wingHeight"]
        self.front = self.half_length - 0.04  # nose face; the splitter reaches half_length
        self.rear = -self.half_length + 0.03  # tail face; the diffuser reaches -half_length
        self.fa = self.half_length - dims["frontOverhang"]
        self.ra = -self.half_length + dims["rearOverhang"]
        self.rf = dims["frontTyreDiameter"] / 2
        self.rr = dims["rearTyreDiameter"] / 2
        self.front_track = dims["frontTrackHalf"]
        self.rear_track = dims["rearTrackHalf"]
        self.front_tyre_half = dims["frontTyreWidth"] / 2
        self.rear_tyre_half = dims["rearTyreWidth"] / 2
        self.arch_f = self.rf + 0.05
        self.arch_r = self.rr + 0.05
        self.well_f = self.front_track - self.front_tyre_half - 0.06
        self.well_r = self.rear_track - self.rear_tyre_half - 0.06


def style(make, lay):
    """Each make's shape tables, in metres along the car (x forward from the centre)."""
    f, r, fa, ra, H = lay.front, lay.rear, lay.fa, lay.ra, lay.height
    W = lay.half_width
    if make == "cft":
        return {
            # Centreline height of the bonnet and boot (the cabin sits on top).
            "top": [(r, 0.86), (r + 0.06, 0.95), (r + 0.25, 0.99), (ra + 0.1, 1.0),
                    (ra + 0.35, 0.95), (ra + 0.6, 0.9), (0.0, 0.88), (0.62, 0.87),
                    (fa - 0.4, 0.84), (fa, 0.8), (fa + 0.45, 0.7), (f - 0.12, 0.58),
                    (f - 0.03, 0.5), (f, 0.44)],
            "waist": W - 0.075, "flare": (1.0, 1.0), "nose_w": W - 0.22, "tail_w": W - 0.12,
            "skirt": 0.13, "nose_skirt": 0.17, "tail_skirt": 0.26,
            "drop": 0.07, "tumble": 0.05,
            # Greenhouse: rear window base, roof rear, roof front, cowl; roof half width.
            "deck_x": ra + 0.05, "roof_rear": ra + 0.6, "roof_front": 0.05, "cowl_x": 0.62,
            "roof_w": 0.6, "roof_z": H,
            "wing": {"kind": "pylons", "x": r + 0.12, "chord": 0.3, "span": W - 0.08,
                     "z": lay.wing_height, "plate": (0.42, 0.3)},
            "tail_lamps": "bars", "feature": "ridges",
        }
    if make == "brennvik":
        return {
            "top": [(r, 0.88), (r + 0.03, 1.0), (r + 0.1, 0.97), (ra - 0.2, 0.93),
                    (ra + 0.3, 0.9), (0.0, 0.87), (0.42, 0.86), (fa - 0.4, 0.83), (fa, 0.79),
                    (fa + 0.45, 0.7), (f - 0.1, 0.6), (f - 0.03, 0.53), (f, 0.47)],
            "waist": W - 0.11, "flare": (1.0, 1.0), "nose_w": W - 0.2, "tail_w": W - 0.1,
            "skirt": 0.13, "nose_skirt": 0.18, "tail_skirt": 0.24,
            "drop": 0.08, "tumble": 0.05,
            "deck_x": r + 0.45, "roof_rear": ra + 0.55, "roof_front": -0.05, "cowl_x": 0.42,
            "roof_w": 0.58, "roof_z": H,
            "wing": {"kind": "angled", "x": r + 0.1, "chord": 0.26, "span": W - 0.12,
                     "z": lay.wing_height, "plate": (0.36, 0.2)},
            "tail_lamps": "triangles", "feature": "dome",
        }
    if make == "ostvald":
        return {
            "top": [(r, 0.86), (r + 0.05, 0.96), (r + 0.2, 1.0), (ra, 1.01),
                    (ra + 0.3, 1.0), (ra + 0.38, 0.95), (ra + 0.5, 0.88), (0.0, 0.86),
                    (0.82, 0.82), (fa, 0.7), (fa + 0.5, 0.57), (f - 0.12, 0.5),
                    (f - 0.03, 0.45), (f, 0.4)],
            "waist": W - 0.09, "flare": (0.8, 1.0), "nose_w": W - 0.24, "tail_w": W - 0.1,
            "skirt": 0.12, "nose_skirt": 0.15, "tail_skirt": 0.27,
            "drop": 0.06, "tumble": 0.05,
            "deck_x": ra + 0.36, "roof_rear": ra + 0.66, "roof_front": 0.3, "cowl_x": 0.82,
            "roof_w": 0.57, "roof_z": H,
            "wing": {"kind": "plates", "x": r + 0.2, "chord": 0.32, "span": W - 0.06,
                     "z": lay.wing_height, "plate": (0.46, 0.3)},
            "tail_lamps": "columns", "feature": "louvres",
        }
    # ilvane
    return {
        "top": [(r, 0.86), (r + 0.05, 0.95), (r + 0.15, 0.99), (ra, 1.0), (ra + 0.6, 1.0),
                (ra + 0.8, 0.97), (ra + 0.95, 0.88), (0.4, 0.84), (fa - 0.25, 0.78),
                (fa, 0.7), (fa + 0.4, 0.58), (f - 0.1, 0.48), (f - 0.03, 0.42), (f, 0.37)],
        "waist": W - 0.1, "flare": (1.0, 1.0), "nose_w": W - 0.28, "tail_w": W - 0.08,
        "skirt": 0.12, "nose_skirt": 0.14, "tail_skirt": 0.25,
        "drop": 0.06, "tumble": 0.06,
        "deck_x": ra + 0.78, "roof_rear": ra + 0.98, "roof_front": 0.38, "cowl_x": 1.0,
        "roof_w": 0.56, "roof_z": H,
        "wing": {"kind": "outboard", "x": r + 0.16, "chord": 0.28, "span": W - 0.1,
                 "z": lay.wing_height, "plate": (0.34, 0.16)},
        "tail_lamps": "strip", "feature": "scoop",
    }


class Body:
    """The body's shape as functions of x, from the layout and the make's style."""

    def __init__(self, lay, st):
        self.lay = lay
        self.st = st
        self.front = lay.front
        self.rear = lay.rear
        f, r = lay.front, lay.rear
        self.top = st["top"]
        self.skirt = [(r, st["tail_skirt"]), (r + 0.15, st["skirt"] + 0.05),
                      (r + 0.4, st["skirt"]), (f - 0.4, st["skirt"]),
                      (f - 0.12, st["nose_skirt"]), (f, st["nose_skirt"] + 0.03)]

    def width(self, x):
        """Half width at x: the waist, flared out to the full width over each axle, and
        narrowing to the nose and tail in plan view."""
        lay, st = self.lay, self.st
        w = st["waist"]
        for ax, arch, amp in ((lay.fa, lay.arch_f, st["flare"][0]),
                              (lay.ra, lay.arch_r, st["flare"][1])):
            reach = arch + 0.32
            t = 1 - abs(x - ax) / reach
            if t > 0:
                w = max(w, st["waist"] + (lay.half_width - st["waist"]) * amp * smooth(t * 1.6))
        f, r = lay.front, lay.rear
        if x > f - 0.3:
            k = smooth((x - (f - 0.3)) / 0.3)
            w = min(w, lerp(w, st["nose_w"], k))
        if x < r + 0.25:
            k = smooth(((r + 0.25) - x) / 0.25)
            w = min(w, lerp(w, st["tail_w"], k))
        return w

    def arch(self, x):
        """Height of the wheel-arch opening at x, or None away from the wheels."""
        lay = self.lay
        for ax, rad, arch in ((lay.fa, lay.rf, lay.arch_f), (lay.ra, lay.rr, lay.arch_r)):
            dx = x - ax
            if abs(dx) <= arch:
                return rad + math.sqrt(max(0.0, arch * arch - dx * dx))
        return None

    def well(self, x):
        lay = self.lay
        return lay.well_f if x > 0 else lay.well_r

    def half_profile(self, x, detailed, arch_z=None):
        """Points (y, z) from the bottom centre round the left side to the top centre, each
        with the material of the edge that follows it."""
        st = self.st
        top = lerp_table(self.top, x)
        w = self.width(x)
        ws = w - st["tumble"]
        zb = lerp_table(self.skirt, x)
        if arch_z is not None:
            zb = max(zb, arch_z)
        belt = top - st["drop"]
        d = top - belt
        well = self.well(x)
        under_well = "under" if arch_z is not None else "trim"
        if detailed:
            pts = [
                ((0.0, FLOOR_Z), "under"),
                ((well, FLOOR_Z), "under"),
                ((well, zb), under_well),
                ((w - 0.04, zb), "stripe"),
                ((w, zb + 0.03), "paint"),
                ((w, max(0.42, zb + 0.05)), "paint"),
                ((w - 0.01, max(0.6, zb + 0.07)), "paint"),
                ((ws, belt - 0.05), "paint"),
                ((ws - 0.03, belt), "paint"),
                ((ws - 0.1, belt + 0.7 * d), "paint"),
                ((ws - 0.26, top - 0.01), "paint"),
                ((0.0, top), None),
            ]
        else:
            pts = [
                ((0.0, FLOOR_Z), "under"),
                ((well, FLOOR_Z), "under"),
                ((well, zb), under_well),
                ((w, zb + 0.02), "paint"),
                ((w, max(0.5, zb + 0.05)), "paint"),
                ((ws, belt - 0.03), "paint"),
                ((ws - 0.18, top - 0.01), "paint"),
                ((0.0, top), None),
            ]
        out = []
        for k, ((y, z), m) in enumerate(pts):
            if 3 <= k and out and z < out[-1][0][1] + 0.006 and y > 0.3:
                z = out[-1][0][1] + 0.006
            out.append(((y, z), m))
        return out

    def section(self, x, detailed, arch_z=None):
        half = self.half_profile(x, detailed, arch_z)
        n = len(half)
        points = [p for p, _ in half]
        mats = [m for _, m in half[:-1]]
        points += [(-half[k][0][0], half[k][0][1]) for k in range(n - 2, 0, -1)]
        mats += [half[k][1] for k in range(n - 2, -1, -1)]
        return [(x, y, z) for y, z in points], mats

    def side_y(self, x, z):
        """Half width of the side at height z (for decals) and the outward normal there."""
        pts = [p for p, _ in self.half_profile(x, True)]
        side = pts[4:9]
        for (y0, z0), (y1, z1) in zip(side, side[1:], strict=False):
            if z0 <= z <= z1 + 1e-9:
                t = 0.0 if z1 == z0 else (z - z0) / (z1 - z0)
                dy, dz = y1 - y0, z1 - z0
                n = math.hypot(dy, dz)
                return lerp(y0, y1, t), (dz / n, -dy / n)
        y0, _z0 = side[-1]
        return y0, (1.0, 0.0)

    def top_z(self, x, y):
        """Height of the top surface at lateral y (for decals and parts) and its normal."""
        pts = [p for p, _ in self.half_profile(x, True)]
        upper = list(reversed(pts[8:]))
        y = abs(y)
        for (y0, z0), (y1, z1) in zip(upper, upper[1:], strict=False):
            if y0 <= y <= y1 + 1e-9:
                t = 0.0 if y1 == y0 else (y - y0) / (y1 - y0)
                dy, dz = y1 - y0, z1 - z0
                n = math.hypot(dy, dz)
                return lerp(z0, z1, t), (-dz / n, dy / n)
        return upper[-1][1], (0.0, 1.0)

    def stations(self, detailed):
        lay = self.lay
        f, r = lay.front, lay.rear
        if detailed:
            plain = [r, r + 0.015, r + 0.06, r + 0.15, r + 0.25, r + 0.4]
            plain += [x for x, _ in self.top if r + 0.4 < x < f - 0.3]
            plain += [f - 0.3, f - 0.2, f - 0.12, f - 0.06, f - 0.03, f - 0.01, f]
        else:
            plain = [r, r + 0.06, r + 0.25, f - 0.3, f - 0.1, f]
            plain += [x for x, _ in self.top[2:-3]]
        arch_steps = 9 if detailed else 4
        result = {round(x, 4): None for x in plain}
        for ax, rad, arch in ((lay.fa, lay.rf, lay.arch_f), (lay.ra, lay.rr, lay.arch_r)):
            for x in [k for k in list(result) if abs(k - ax) <= arch + 0.01]:
                del result[x]
            result[round(ax - arch - 0.002, 4)] = None
            result[round(ax + arch + 0.002, 4)] = None
            # The flare's shoulders, so its curve reads in plan view.
            for dx in (0.55, 0.8) if detailed else (0.6,):
                for s in (-1, 1):
                    xx = round(ax + s * (arch + dx - 0.4), 4)
                    if r < xx < f:
                        result.setdefault(xx, None)
            for k in range(arch_steps):
                theta = math.pi - math.pi * k / (arch_steps - 1)
                x = ax + arch * math.cos(theta)
                dx = x - ax
                z = rad + math.sqrt(max(0.0, arch * arch - dx * dx))
                result[round(x, 4)] = z
        return sorted(result.items())


def build_body(mb, body, detailed):
    sections = []
    edge_mats = []
    for x, arch_z in body.stations(detailed):
        points, mats = body.section(x, detailed, arch_z)
        sections.append(points)
        edge_mats.append(mats)
    mb.loft(sections, lambda i, j: edge_mats[i][j], closed_profile=True, cap_start="paint",
            cap_end="paint")


def build_greenhouse(mb, body, st, detailed):
    """Windscreen, roof, side and rear windows: a loft on the body's top. The side windows
    are open on the detailed level (the driver's helmet shows through them)."""
    def base_z(x, y):
        return body.top_z(x, y)[0] - 0.012

    roof_z = st["roof_z"]
    wr = st["roof_w"]
    mid = (st["roof_rear"] + st["roof_front"]) / 2
    stations = [(st["deck_x"], None), (st["roof_rear"], wr), (mid, wr + 0.02),
                (st["roof_front"], wr), (st["cowl_x"], None)]
    sections = []
    for x, w in stations:
        wb = body.width(x) - st["tumble"] - 0.1
        if w is None:
            ys = [wb, wb - 0.06, wb - 0.2, 0.3, 0.0]
            zs = [base_z(x, y) for y in ys]
        else:
            ys = [wb, w + 0.04, w - 0.08, 0.3, 0.0]
            zs = [base_z(x, wb), roof_z - 0.07, roof_z - 0.006, roof_z, roof_z]
        left = list(zip(ys, zs, strict=True))
        profile = left + [(-y, z) for y, z in reversed(left[:-1])]
        sections.append([(x, y, z) for y, z in profile])

    def mat(i, j):
        side = j in (0, 7)
        pillar = j in (1, 6)
        if i == 0:  # rear window
            return "paint" if side or pillar else "glass"
        if i == 1:  # rear quarter and roof
            return "paint"
        if i == 2:  # door windows: open on the near level
            if side:
                return None if detailed else "glass"
            return "paint"
        return "paint" if side or pillar else "glass"  # windscreen between the A-pillars

    mb.loft(sections, mat)
    return sections


def inner_box(mb, x0, x1, y, z0, z1, mat):
    """A box seen from inside (faces point inwards): the cabin behind the open windows."""
    c = [(x, sy * y, z) for z in (z0, z1) for sy in (-1, 1) for x in (x0, x1)]
    # c index = (z>z0)*4 + (y>0)*2 + (x>x0); each face listed counter-clockwise as seen from
    # inside the box (the reverse of MeshBuilder.box's outward faces).
    faces = {
        "floor": (0, 1, 3, 2), "roof": (4, 6, 7, 5), "front": (1, 5, 7, 3),
        "back": (0, 2, 6, 4), "left": (2, 3, 7, 6), "right": (0, 4, 5, 1),
    }
    for idx in faces.values():
        mb.poly([c[i] for i in idx], mat)


def build_cabin(mb, body, st, detailed):
    """The cabin seen through the open side windows, and the driver's helmet."""
    if not detailed:
        return
    # Between the rear window and the windscreen, so it never shows through the glass.
    x0, x1 = st["roof_rear"] + 0.03, st["roof_front"] - 0.03
    belt = body.top_z((x0 + x1) / 2, 0.0)[0]
    # In a decal slot so it gets no ink outline: the outline copy of the near wall would face
    # the camera and fill the window (the client tints the slot dark).
    inner_box(mb, x0, x1, st["roof_w"] - 0.04, belt - 0.2, st["roof_z"] - 0.05, "decal_cabin")
    # The helmet: a lathe about the vertical axis, the visor a dark band; the driver sits on
    # the left, at the door window.
    seg = 14
    rad = 0.13
    cx = st["roof_front"] - 0.22
    cz = st["roof_z"] - 0.24
    rows = 6
    profile = []
    for k in range(rows + 1):
        a = -math.pi / 2 + math.pi * k / rows
        profile.append((max(rad * math.cos(a), 0.0), rad * math.sin(a)))
    profile[0] = (0.0, -rad)
    profile[-1] = (0.0, rad)
    # A light shell (fixed colour, so it reads against the dark cabin in every livery); the
    # client repaints it with the player's helmet design (prompt 21).
    mats = ["helmet_trim", "helmet_trim"] + ["helmet"] * (rows - 2)
    mats[3] = "glass"
    # lathe revolves about Y: rotate so Y becomes Z (up).
    mb.lathe(profile, seg, mats, translate(cx, 0.3, cz) @ rot_x(math.pi / 2))


def side_decal(mb, body, mat, x0, x1, z0, z1, side, lift=DECAL_LIFT, nu=4, nv=2):
    """A decal grid on the side of the body following its curve, reading left to right as
    seen from that side."""
    grid = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            x = lerp(x1, x0, u) if side > 0 else lerp(x0, x1, u)
            z = lerp(z0, z1, v)
            y, (ny, nz) = body.side_y(x, z)
            row.append((mb.vert((x, side * (y + ny * lift), z + nz * lift)), (u, v)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            mb.face((a[0], b[0], c[0], d[0]), mat, [a[1], b[1], c[1], d[1]])


def top_decal(mb, body, mat, xa, xb, ya, yb, lift=DECAL_LIFT, nu=4, nv=2, from_front=True,
              flip_u=False):
    """A decal on the bonnet or deck following the crown. `from_front`: reads from in front
    of the car; otherwise from behind. `flip_u` mirrors it (the right-hand lamp)."""
    grid = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            if from_front:
                x, y = lerp(xa, xb, v), lerp(ya, yb, u)
            else:
                x, y = lerp(xa, xb, v), lerp(yb, ya, u)
            z, (ny, nz) = body.top_z(x, y)
            sy = 1 if y >= 0 else -1
            uu = 1 - u if flip_u else u
            row.append((mb.vert((x, y + sy * ny * lift, z + nz * lift)), (uu, v)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            mb.face((a[0], b[0], c[0], d[0]), mat, [a[1], b[1], c[1], d[1]])


def nose_quad(mb, body, mat, y0, y1, z0, z1):
    """A decal on the nose face, following its slope from z0 up to z1 (reads from the
    front)."""
    lay = body.lay
    pts = []
    for y, z in ((y0, z0), (y1, z0), (y1, z1), (y0, z1)):
        # The nose face leans back as it rises: find x where the top meets z near the nose.
        x = lay.front
        for k in range(40):
            xx = lay.front - k * 0.01
            if lerp_table(body.top, xx) >= z:
                x = xx
                break
        pts.append((x + DECAL_LIFT, y, z))
    mb.quad_uv(pts, mat)


def build_decals(mb, body, st, sections, detailed):
    lay = body.lay
    f, r = lay.front, lay.rear
    fa, ra = lay.fa, lay.ra
    door = (st["roof_rear"] + st["roof_front"]) / 2
    for side, s in ((1, "l"), (-1, "r")):
        side_decal(mb, body, f"decal_swoosh_{s}", ra + lay.arch_r + 0.06, fa - lay.arch_f - 0.06,
                   0.2, 0.42, side,
                   SWOOSH_LIFT, nu=6 if detailed else 3, nv=2 if detailed else 1)
        side_decal(mb, body, f"decal_number_{s}", door - 0.34, door + 0.3, 0.44, 0.8, side,
                   nu=4 if detailed else 2, nv=2 if detailed else 1)
        if detailed:
            side_decal(mb, body, f"decal_sponsor_{s}", door - 0.4, door + 0.36, 0.25, 0.43,
                       side, nu=4, nv=1)
            vx = fa - lay.arch_f - 0.04
            side_decal(mb, body, f"decal_vent_{s}", vx - 0.36, vx, 0.34, 0.66, side, nu=2,
                       nv=2)
            side_decal(mb, body, f"decal_badge_{s}", vx - 0.6, vx - 0.4, 0.5, 0.7, side,
                       nu=1, nv=1)
    # Bonnet sponsor reads from the front; the roof number from behind (chase camera).
    hood_x = (fa + st["cowl_x"]) / 2
    top_decal(mb, body, "decal_sponsor_hood", hood_x + 0.22, hood_x - 0.22, -0.5, 0.5,
              nu=4 if detailed else 2, nv=2 if detailed else 1)
    roof = st["roof_z"] + DECAL_LIFT
    rx0, rx1 = st["roof_rear"] + 0.06, st["roof_front"] - 0.06
    if rx1 - rx0 > 0.62:
        rx0 = (rx0 + rx1) / 2 - 0.31
        rx1 = rx0 + 0.62
    mb.quad_uv([(rx0, 0.34, roof), (rx0, -0.34, roof), (rx1, -0.34, roof), (rx1, 0.34, roof)],
               "decal_number_roof")
    # The make's lamps on the front wings, mirrored for the right-hand one.
    lx = f - 0.42
    for side, s in ((1, "l"), (-1, "r")):
        ya, yb = sorted((side * (st["nose_w"] - 0.36), side * (st["nose_w"] - 0.04)))
        top_decal(mb, body, f"decal_lamp_{s}", f - 0.1, lx, ya, yb, nu=3 if detailed else 1,
                  nv=2 if detailed else 1, flip_u=side < 0)
    # The make's mouth on the nose face, its badge above it and on the tail.
    nose_quad(mb, body, "decal_grille", -st["nose_w"] + 0.18, st["nose_w"] - 0.18, 0.18, 0.34)
    top_decal(mb, body, "decal_make_nose", f - 0.08, f - 0.3, -0.11, 0.11, nu=1, nv=1)
    tx = r - DECAL_LIFT
    if detailed:
        mb.quad_uv([(tx, 0.11, 0.62), (tx, -0.11, 0.62), (tx, -0.11, 0.84), (tx, 0.11, 0.84)],
                   "decal_make_tail")
        mb.quad_uv([(tx, 0.62, 0.3), (tx, -0.62, 0.3), (tx, -0.62, 0.42), (tx, 0.62, 0.42)],
                   "decal_tail")
        # Windscreen banner across the top of the windscreen (on the glass).
        ws_top, ws_base = sections[3], sections[4]

        def on_screen(t, y):
            xa, za = ws_base[4][0], ws_base[4][2]
            xb, zb = ws_top[4][0], ws_top[4][2]
            x, z = lerp(xa, xb, t), lerp(za, zb, t)
            nx_, nz_ = (zb - za), -(xb - xa)
            n = math.hypot(nx_, nz_)
            return (x + nx_ / n * 0.006, y, z + nz_ / n * 0.006)

        mb.quad_uv([on_screen(0.8, -0.46), on_screen(0.8, 0.46), on_screen(0.96, 0.46),
                    on_screen(0.96, -0.46)], "decal_banner")


def strut(mb, p0, p1, half, mat):
    """A thin square bar from p0 to p1 (wing pylons)."""
    d = [p1[k] - p0[k] for k in range(3)]
    length = math.sqrt(sum(c * c for c in d))
    d = [c / length for c in d]
    ref = (0.0, 0.0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0.0, 0.0)
    u = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2],
         d[0] * ref[1] - d[1] * ref[0]]
    n = math.sqrt(sum(c * c for c in u))
    u = [c / n for c in u]
    v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]

    def ring(p):
        return [mb.vert(tuple(p[k] + half * (s * u[k] + t * v[k]) for k in range(3)))
                for s, t in corners]

    a, b = ring(p0), ring(p1)
    for k in range(4):
        j = (k + 1) % 4
        mb.face((a[k], a[j], b[j], b[k]), mat)
    mb.face(tuple(b), mat)
    mb.face(tuple(reversed(a)), mat)


def plate(mb, pts, z0, z1, mat):
    """A flat plate from a plan-view outline (counter-clockwise from above)."""
    a = [mb.vert((x, y, z0)) for x, y in pts]
    b = [mb.vert((x, y, z1)) for x, y in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        mb.face((a[i], a[j], b[j], b[i]), mat)
    mb.face(tuple(b), mat)
    mb.face(tuple(reversed(a)), mat)


def side_plate(mb, pts, y0, y1, mat):
    """A vertical plate (endplates) from a side-view outline (x, z), counter-clockwise with
    x to the right and z up as seen from -Y, from y0 to y1 > y0."""
    a = [mb.vert((x, y0, z)) for x, z in pts]
    b = [mb.vert((x, y1, z)) for x, z in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        mb.face((a[j], a[i], b[i], b[j]), mat)
    mb.face(tuple(reversed(b)), mat)
    mb.face(tuple(a), mat)


def wing_plane(mb, x_te, chord, z_top, span, mat, detailed):
    """The rear wing's main plane: a thin cambered blade along Y whose trailing edge is at
    x_te and whose top is at z_top, leaning up at the back."""
    t = 0.045
    lean = 0.12
    if detailed:
        prof = [(x_te, z_top), (x_te + chord * 0.35, z_top - lean * 0.6),
                (x_te + chord, z_top - lean - 0.005), (x_te + chord * 0.98, z_top - lean - t * 0.6),
                (x_te + chord * 0.4, z_top - lean * 0.6 - t), (x_te + 0.005, z_top - t * 0.7)]
    else:
        prof = [(x_te, z_top), (x_te + chord, z_top - lean), (x_te + chord * 0.95, z_top - lean - t),
                (x_te, z_top - t)]
    # side_plate wants the outline counter-clockwise seen from -Y with x to the right.
    side_plate(mb, list(reversed(prof)), -span, span, mat)


def build_wing(mb, body, st, detailed):
    lay = body.lay
    w = st["wing"]
    span = w["span"]
    x_te = lay.rear + 0.005 if w["kind"] == "pylons" else w["x"] - w["chord"] * 0.3
    x_te = max(x_te, -lay.half_length + 0.005)
    z_top = w["z"]
    wing_plane(mb, x_te, w["chord"], z_top, span, "stripe", detailed)
    plate_h, plate_l = w["plate"]
    deck = lambda x, y=0.0: body.top_z(x, y)[0]  # noqa: E731
    kind = w["kind"]
    for side in (1, -1):
        y0, y1 = sorted((side * span, side * (span + 0.012)))
        x0 = x_te - 0.04
        x1 = x_te + max(plate_l, w["chord"] + 0.06)
        if kind == "plates":
            # Tall endplates standing on the deck (no pylons).
            zb = deck(x1, span) - 0.01
            pts = [(x0, zb), (x1, zb), (x1, z_top - 0.1), (x0, z_top)]
        elif kind == "angled":
            pts = [(x0, z_top - plate_h), (x1, z_top - plate_h * 0.55), (x1, z_top - 0.06),
                   (x0 + 0.06, z_top)]
        else:
            pts = [(x0, z_top - plate_h), (x1, z_top - plate_h), (x1, z_top - 0.08),
                   (x0, z_top)]
        side_plate(mb, pts, y0, y1, "stripe" if kind != "plates" else "paint")
    # Mounts.
    if kind in ("pylons", "angled"):
        for side in (1, -1):
            y = side * 0.42
            xp = x_te + w["chord"] * 0.55
            base = (xp + 0.12, y, deck(xp + 0.12, abs(y)) - 0.01)
            strut(mb, base, (xp, y, z_top - 0.1), 0.018, "trim")
    elif kind == "outboard":
        for side in (1, -1):
            y = side * (span - 0.12)
            xp = x_te + w["chord"] * 0.5
            base = (xp + 0.2, y, deck(xp + 0.2, abs(y)) - 0.01)
            strut(mb, base, (xp, y, z_top - 0.1), 0.02, "trim")


def build_details(mb, body, st, detailed, make):
    lay = body.lay
    f, r = lay.front, lay.rear
    W = lay.half_width
    # Splitter: a thin plate under the nose reaching the car's front (plan-view profile).
    nw = st["nose_w"]
    plan = [(f - 0.3, -nw - 0.04), (f + 0.02, -nw - 0.02), (lay.half_length, -nw + 0.08),
            (lay.half_length, nw - 0.08), (f + 0.02, nw + 0.02), (f - 0.3, nw + 0.04)]
    plate(mb, plan, 0.07, 0.1, "stripe")
    # Diffuser: a dark plate under the tail reaching the car's back, with three fins.
    tw = st["tail_w"] - 0.12
    plan = [(-lay.half_length, -tw), (r + 0.4, -tw), (r + 0.4, tw), (-lay.half_length, tw)]
    plate(mb, plan, 0.08, 0.11, "trim")
    if detailed:
        for y in (-0.45, 0.0, 0.45):
            side_plate(mb, [(-lay.half_length, 0.11), (r + 0.35, 0.11), (r + 0.35, 0.13),
                            (-lay.half_length, 0.24)], y - 0.008, y + 0.008, "trim")
    build_wing(mb, body, st, detailed)
    # Tail lamps on the tail face: the make's own shapes, in the glowing material.
    tx = r - DECAL_LIFT
    kind = st["tail_lamps"]
    tw = st["tail_w"]
    for side in (1, -1):
        def lamp(pts):
            pts3 = [(tx, side * y, z) for y, z in pts]
            mb.poly(pts3 if side < 0 else list(reversed(pts3)), "taillight")
        if kind == "bars":
            for z in (0.62, 0.7):
                lamp([(tw - 0.36, z), (tw - 0.06, z), (tw - 0.06, z + 0.045),
                      (tw - 0.36, z + 0.045)])
        elif kind == "triangles":
            lamp([(tw - 0.4, 0.66), (tw - 0.06, 0.6), (tw - 0.06, 0.74)])
        elif kind == "columns":
            lamp([(tw - 0.16, 0.5), (tw - 0.08, 0.5), (tw - 0.08, 0.78), (tw - 0.16, 0.78)])
        elif side > 0:
            lamp([(-(tw - 0.08), 0.7), (tw - 0.08, 0.7), (tw - 0.08, 0.74), (-(tw - 0.08), 0.74)])
    if not detailed:
        return
    # Mirrors on the doors, just inside the car's width.
    cowl = st["cowl_x"]
    for side in (1, -1):
        z = body.top_z(cowl - 0.15, 0.0)[0] + 0.1
        y = side * (W - 0.14)
        mb.bevel_box((cowl - 0.12, y, z), (0.13, 0.17, 0.08), 0.025, "stripe")
        mb.bevel_box((cowl - 0.1, side * (W - 0.27), z - 0.04), (0.05, 0.12, 0.02), 0.006,
                     "trim")
    feature = st["feature"]
    fa, ra = lay.fa, lay.ra
    if feature == "ridges":
        # Twin raised ridges along the bonnet.
        for y in (-0.3, 0.3):
            ridge(mb, body, y, fa - 0.15, st["cowl_x"] - 0.05, 0.12, 0.035)
    elif feature == "dome":
        ridge(mb, body, 0.0, fa - 0.05, st["cowl_x"] - 0.05, 0.36, 0.045)
        zt = body.top_z(fa - 0.35, 0.0)[0] + 0.045 + 0.004
        for k in range(3):
            x = fa - 0.25 - k * 0.1
            mb.poly([(x, 0.13, zt), (x - 0.05, 0.13, zt), (x - 0.05, -0.13, zt), (x, -0.13, zt)],
                    "under")
    elif feature == "louvres":
        # Louvres across the raised engine deck.
        for k in range(6):
            x = ra - 0.15 - k * 0.1
            if x < r + 0.3:
                break
            z = body.top_z(x, 0.0)[0] + 0.004
            mb.poly([(x, 0.45, z), (x - 0.05, 0.45, z), (x - 0.05, -0.45, z), (x, -0.45, z)],
                    "under")
        # Intakes ahead of the rear wheels.
        for side in (1, -1):
            x0 = ra + lay.arch_r + 0.02
            y, (ny, _nz) = body.side_y(x0 + 0.15, 0.6)
            pts = [(x0, y + 0.012, 0.48), (x0 + 0.34, y + 0.012, 0.62),
                   (x0 + 0.34, y + 0.012, 0.76), (x0, y + 0.012, 0.72)]
            pts = [(x, side * yy, z) for x, yy, z in pts]
            mb.poly(pts if side > 0 else list(reversed(pts)), "under")
    elif feature == "scoop":
        # A roof scoop over the cabin, open at the front.
        x0, x1 = st["roof_rear"] + 0.05, st["roof_front"] - 0.12
        zr = st["roof_z"]
        sec = []
        # Low enough that the wing stays the car's highest point.
        for x, h in ((x0, 0.0), (x0 + 0.1, 0.035), (x1, 0.05)):
            sec.append([(x, -0.16, zr - 0.01), (x, 0.16, zr - 0.01), (x, 0.13, zr + h),
                        (x, -0.13, zr + h)])
        mb.loft(sec, lambda i, j: "paint" if j != 0 else None, closed_profile=True,
                cap_end="under")
        # Louvres on the flat engine cover.
        for k in range(5):
            x = st["deck_x"] - 0.15 - k * 0.1
            z = body.top_z(x, 0.0)[0] + 0.004
            mb.poly([(x, 0.38, z), (x - 0.05, 0.38, z), (x - 0.05, -0.38, z), (x, -0.38, z)],
                    "under")


def ridge(mb, body, y, x0, x1, width, height):
    """A low raised ridge on the bonnet: rounded sections from x0 (front) back to x1."""
    sections = []
    n = 5
    for k in range(n + 1):
        x = lerp(x1, x0, k / n)
        h = height * smooth(min(k, n - k) / 1.5)
        base = body.top_z(x, abs(y))[0] - 0.01
        sections.append([(x, y - width / 2, base), (x, y + width / 2, base),
                         (x, y + width / 3, base + 0.01 + h), (x, y - width / 3, base + 0.01 + h)])
    mb.loft(sections, lambda i, j: None if j == 0 else "paint", closed_profile=True)


def build_wheel_meshes(mats, detailed, radius, half, suffix):
    """Tyre (with sidewall lettering) and rim around the Y axis, outer face towards +Y: a
    GT wheel, a multi-spoke rim behind a low tyre."""
    tyre = MeshBuilder()
    rim = MeshBuilder()
    h = half
    R = radius
    hub = R * 0.72
    if detailed:
        seg = 28
        profile = [(hub, -h + 0.012), (hub + 0.03, -h), (R - 0.025, -h), (R - 0.006, -h + 0.02),
                   (R, -h + 0.05), (R, h - 0.05), (R - 0.006, h - 0.02), (R - 0.025, h),
                   (hub + 0.03, h), (hub, h - 0.012)]
        tyre.lathe(profile, seg, ["tyre"] * 9)
        y = h + 0.002
        ring = 32
        r0, r1 = hub + 0.035, R - 0.03
        for k in range(ring):
            a0, a1 = math.tau * k / ring, math.tau * (k + 1) / ring
            pts = [(r0 * math.cos(a0), y, r0 * math.sin(a0)),
                   (r0 * math.cos(a1), y, r0 * math.sin(a1)),
                   (r1 * math.cos(a1), y, r1 * math.sin(a1)),
                   (r1 * math.cos(a0), y, r1 * math.sin(a0))]
            tyre.face([tyre.vert(p) for p in pts], "decal_tyre",
                      [(k / ring, 0), ((k + 1) / ring, 0), ((k + 1) / ring, 1), (k / ring, 1)])
        # Rim: a dish with a centre-lock nut, and spokes as raised bars.
        rim.lathe([(hub, h - 0.012), (hub - 0.012, h - 0.004), (hub - 0.025, h - 0.05),
                   (0.06, h - 0.07), (0.0, h - 0.07)], seg, ["rim"] * 4)
        rim.lathe([(0.045, h - 0.07), (0.04, h - 0.02), (0.0, h - 0.01)], 8,
                  ["chrome", "chrome"])
        for k in range(10):
            a = math.tau * k / 10
            ca, sa = math.cos(a), math.sin(a)
            p0 = (0.05 * ca, h - 0.04, 0.05 * sa)
            p1 = ((hub - 0.03) * ca, h - 0.02, (hub - 0.03) * sa)
            strut(rim, p0, p1, 0.012, "rim")
    else:
        seg = 12
        tyre.lathe([(hub, -h), (R, -h * 0.85), (R, h * 0.85), (hub, h)], seg,
                   ["tyre", "tyre", "tyre"])
        rim.lathe([(hub, h), (0.0, h - 0.03)], seg, ["rim"])
    name = suffix + ("" if detailed else "_lod1")
    return (tyre.to_mesh(f"tyre{name}", mats, 40 if detailed else None),
            rim.to_mesh(f"rim{name}", mats, 40 if detailed else None))


def build_lod(prefix, mats, params, make, detailed):
    lay = Layout(params["gtCars"][make])
    st = style(make, lay)
    body = Body(lay, st)
    group = empty(f"car_{prefix}")

    shell = MeshBuilder()
    build_body(shell, body, detailed)
    shell.build(f"{prefix}_body", mats, group, smooth_angle=40 if detailed else None)

    cab = MeshBuilder()
    sections = build_greenhouse(cab, body, st, detailed)
    build_cabin(cab, body, st, detailed)
    cab.build(f"{prefix}_greenhouse", mats, group)

    decals = MeshBuilder()
    build_decals(decals, body, st, sections, detailed)
    decals.build(f"{prefix}_decals", mats, group)

    parts = MeshBuilder()
    build_details(parts, body, st, detailed, make)
    parts.build(f"{prefix}_details", mats, group)

    front = build_wheel_meshes(mats, detailed, lay.rf, lay.front_tyre_half, "_front")
    rear = build_wheel_meshes(mats, detailed, lay.rr, lay.rear_tyre_half, "_rear")
    for name, x, y, side, rad, (tyre_mesh, rim_mesh) in (
        ("fl", lay.fa, lay.front_track, 1, lay.rf, front),
        ("fr", lay.fa, lay.front_track, -1, lay.rf, front),
        ("rl", lay.ra, lay.rear_track, 1, lay.rr, rear),
        ("rr", lay.ra, lay.rear_track, -1, lay.rr, rear),
    ):
        pivot = empty(f"{prefix}_wheel_{name}", group, (x, side * y, rad),
                      (0, 0, 0 if side > 0 else math.pi))
        MeshBuilder().build(f"{prefix}_wheel_{name}_tyre", mats, pivot, mesh=tyre_mesh)
        MeshBuilder().build(f"{prefix}_wheel_{name}_rim", mats, pivot, mesh=rim_mesh)
    return group


DECAL_SLOTS = [
    "decal_number_l", "decal_number_r", "decal_number_roof", "decal_sponsor_hood",
    "decal_sponsor_l", "decal_sponsor_r", "decal_badge_l", "decal_badge_r", "decal_make_nose",
    "decal_make_tail", "decal_lamp_l", "decal_lamp_r", "decal_grille", "decal_vent_l",
    "decal_vent_r", "decal_swoosh_l", "decal_swoosh_r", "decal_banner", "decal_tail",
    "decal_tyre", "decal_cabin",
]


def materials():
    """Colours here are placeholders for the viewer: the client repaints from its tokens."""
    m = Materials()
    m.add("paint", 0xFCF551, 0.5)
    m.add("stripe", 0x272931, 0.5)
    m.add("trim", 0x1D1E24, 0.6)
    m.add("under", 0x141519, 0.9)
    m.add("glass", 0x354A55, 0.2)
    m.add("chrome", 0xB8BEC6, 0.3)
    m.add("helmet", 0xB8BEC6, 0.3)
    m.add("helmet_trim", 0xB8BEC6, 0.3)
    m.add("tyre", 0x222329, 0.9)
    m.add("rim", 0x9B9591, 0.5)
    m.add("taillight", 0x671109, 0.5, 0.0, emissive=0x9A2A4C, strength=0.25)
    for name in DECAL_SLOTS:
        m.add(name, 0xFFFFFF, 0.6)
    return m


def builder(make):
    """The build function of one make's model (build.py's MODELS)."""

    def build(params):
        mats = materials()
        lod0 = build_lod("lod0", mats, params, make, detailed=True)
        lod1 = build_lod("lod1", mats, params, make, detailed=False)
        return {"car_lod0": count_triangles(lod0), "car_lod1": count_triangles(lod1)}

    return build

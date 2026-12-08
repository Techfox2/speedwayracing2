"""Generator for car_stock_01.glb: the original stock car, in two levels of detail.

Nodes (the client relies on these names):
  car_lod0, car_lod1             one group per level of detail (near, far)
  lod0_wheel_fl ... lod1_wheel_rr  wheel pivots at the hub centres; front wheels steer
                                 about Z (glTF Y), all spin about their own axle
  lod0_body, lod0_glass, ...      the static body parts

Materials (contract with client/src/render/car-model.ts):
  paint      main livery colour (replaced per car)
  stripe     second livery colour (replaced per car)
  number     decals with UVs 0..1 on doors, roof and tail (number texture per car)
  taillight  tail lights; the client raises their glow when the car brakes
  glass, trim, under, interior, helmet, visor, suit, net, chrome, tyre, tyre_mark,
  rim, headlight, grille, tow   fixed colours

The design is original: a generic stock-car silhouette (long bonnet, cab set back, short
deck, flat spoiler), sticker headlights and a plain grille shape, with no manufacturer
shapes or badges. Length and width come from the shared car constants.
"""

import math

from lib import Materials, MeshBuilder, count_triangles, empty, rot_y, translate

# Wheel layout (metres). Hub height equals the tyre radius: the tyre sits on the ground.
TYRE_RADIUS = 0.335
TYRE_HALF_WIDTH = 0.14
AXLE_X = 1.36
WHEEL_Y = 0.80
ARCH_RADIUS = 0.40
FLOOR_Z = 0.15
WELL_INNER_Y = 0.60
STRIPE_HALF_WIDTH = 0.18
DECAL_LIFT = 0.004


def lerp_table(table, x):
    """Piecewise-linear lookup in a list of (x, value) sorted by x."""
    if x <= table[0][0]:
        return table[0][1]
    for (x0, v0), (x1, v1) in zip(table, table[1:], strict=False):
        if x <= x1:
            t = (x - x0) / (x1 - x0)
            return v0 + (v1 - v0) * t
    return table[-1][1]


class Body:
    """Shape of the body as functions of x (along the car)."""

    def __init__(self, half_length):
        self.front = half_length - 0.06  # nose face; the splitter reaches half_length
        self.rear = -half_length + 0.06  # tail face; the spoiler reaches -half_length
        f, r = self.front, self.rear
        self.top = [
            (r, 0.94), (r + 0.24, 0.965), (r + 0.64, 0.975), (-1.0, 0.975), (-0.2, 0.955),
            (0.6, 0.925), (1.3, 0.88), (1.9, 0.78), (f - 0.12, 0.68), (f - 0.04, 0.6),
            (f, 0.53),
        ]
        self.half_width = [
            (r, 0.90), (r + 0.12, 0.93), (r + 0.44, 0.955), (1.6, 0.955), (1.95, 0.935),
            (f - 0.12, 0.895), (f - 0.04, 0.845), (f, 0.79),
        ]
        self.skirt = [
            (r, 0.34), (r + 0.19, 0.25), (r + 0.44, 0.19), (1.8, 0.19), (f - 0.19, 0.21),
            (f, 0.24),
        ]
        self.shoulder_drop = [(r, 0.05), (1.5, 0.05), (f, 0.08)]

    def arch(self, x):
        """Height of the wheel-arch opening at x, or None away from the wheels."""
        for ax in (AXLE_X, -AXLE_X):
            dx = x - ax
            if abs(dx) <= ARCH_RADIUS:
                return TYRE_RADIUS + math.sqrt(max(0.0, ARCH_RADIUS * ARCH_RADIUS - dx * dx))
        return None

    def half_profile(self, x, detailed, arch_z=None):
        """Points (y, z) from the bottom centre round the left side to the top centre,
        each with the material of the edge that follows it."""
        top = lerp_table(self.top, x)
        w = lerp_table(self.half_width, x)
        zb = lerp_table(self.skirt, x)
        if arch_z is not None:
            zb = max(zb, arch_z)
        shoulder = top - lerp_table(self.shoulder_drop, x)
        z4 = zb + 0.045
        z5 = min(z4 + 0.07, shoulder - 0.04)  # a rocker stripe that follows the arches
        z6 = max(shoulder - 0.1, z5 + 0.01)
        under_well = "under" if arch_z is not None else "trim"
        if detailed:
            return [
                ((0.0, FLOOR_Z), "under"),
                ((WELL_INNER_Y, FLOOR_Z), "under"),
                ((WELL_INNER_Y, zb), under_well),
                ((w - 0.05, zb), "trim"),
                ((w, z4), "stripe"),
                ((w, z5), "paint"),
                ((w, z6), "paint"),
                ((w - 0.06, shoulder), "paint"),
                ((w - 0.24, top - 0.02), "paint"),
                ((STRIPE_HALF_WIDTH, top), "stripe"),
                ((0.0, top), None),
            ]
        return [
            ((0.0, FLOOR_Z), "under"),
            ((WELL_INNER_Y, FLOOR_Z), "under"),
            ((WELL_INNER_Y, zb), under_well),
            ((w, zb), "paint"),
            ((w, z6), "paint"),
            ((w - 0.24, top - 0.02), "paint"),
            ((STRIPE_HALF_WIDTH, top), "stripe"),
            ((0.0, top), None),
        ]

    def section(self, x, detailed, arch_z=None):
        """Full closed profile counter-clockwise seen from +X, and edge materials."""
        half = self.half_profile(x, detailed, arch_z)
        n = len(half)
        # Up the left side (+Y) from the bottom centre to the top centre...
        points = [p for p, _ in half]
        mats = [m for _, m in half[:-1]]
        # ...then down the right side (-Y), mirrored, back towards the bottom centre.
        points += [(-half[k][0][0], half[k][0][1]) for k in range(n - 2, 0, -1)]
        mats += [half[k][1] for k in range(n - 2, -1, -1)]
        return [(x, y, z) for y, z in points], mats

    def stations(self, detailed):
        """Cross-section positions along the car, with the arch height at each."""
        f, r = self.front, self.rear
        arch_steps = 7 if detailed else 3
        result = []
        if detailed:
            plain = [r, r + 0.04, r + 0.12, r + 0.24, r + 0.4, -0.6, 0.0, 0.6, 1.84, 1.95,
                     f - 0.19, f - 0.12, f - 0.06, f - 0.02, f]
        else:
            plain = [r, r + 0.12, r + 0.4, 0.0, 1.9, f - 0.12, f]
        for x in plain:
            result.append((x, None))
        for ax in (-AXLE_X, AXLE_X):
            result.append((ax - ARCH_RADIUS - 0.002, None))
            result.append((ax + ARCH_RADIUS + 0.002, None))
            for k in range(arch_steps):
                theta = math.pi - math.pi * k / (arch_steps - 1)
                x = ax + ARCH_RADIUS * math.cos(theta)
                dx = x - ax
                z = TYRE_RADIUS + math.sqrt(max(0.0, ARCH_RADIUS * ARCH_RADIUS - dx * dx))
                result.append((x, z))
        result.sort(key=lambda s: s[0])
        return result


def build_body(mb, body, detailed):
    sections = []
    edge_mats = []
    for x, arch_z in body.stations(detailed):
        points, mats = body.section(x, detailed, arch_z)
        sections.append(points)
        edge_mats.append(mats)
    mb.loft(
        sections,
        lambda i, j: edge_mats[i][j],
        closed_profile=True,
        cap_start="paint",
        cap_end="paint",
    )


def build_greenhouse(mb, body, detailed):
    """Windscreen, roof, side and rear windows. Returns the roof height."""
    roof = 1.27
    base = lambda x: lerp_table(body.top, x) - 0.05  # noqa: E731 - sits just inside the body
    # (x, roof edge half width, base half width); first and last collapse onto the deck.
    stations = [(-1.62, None, 0.80), (-1.02, 0.63, 0.84), (-0.62, 0.66, 0.84),
                (-0.2, 0.64, 0.84), (0.62, None, 0.80)]
    sections = []
    for x, wr, wb in stations:
        z0 = base(x)
        if wr is None:
            ys = [wb, wb - 0.04, wb - 0.14, STRIPE_HALF_WIDTH, 0.0]
            zs = [z0] * 5
        else:
            ys = [wb, wr, wr - 0.1, STRIPE_HALF_WIDTH, 0.0]
            zs = [z0, roof - 0.03, roof, roof, roof]
        left = list(zip(ys, zs, strict=True))
        profile = left + [(-y, z) for y, z in reversed(left[:-1])]
        sections.append([(x, y, z) for y, z in profile])

    def mat(i, j):
        side = j in (0, 7)
        pillar = j in (1, 6)
        stripe = j in (3, 4)
        if i == 0:  # rear window
            return "paint" if side or pillar else "glass"
        if i == 1:  # rear quarter and roof
            return "stripe" if stripe else "paint"
        if i == 2:  # door windows: the driver's side (left, j = 0) is open with a net
            if j == 0:
                return None if detailed else "glass"
            if j == 7:
                return "glass"
            return "stripe" if stripe else "paint"
        # windscreen
        return "paint" if pillar else "glass"

    mb.loft(sections, mat)
    return roof, base


def build_cockpit(mb, roof, base):
    """Driver seen through the open window: inside-out cockpit box, helmet, net."""
    x0, x1 = -0.62, -0.2
    inner = MeshBuilder()
    inner.box(((x0 + x1) / 2, 0.15, 1.05), (x1 - x0 - 0.04, 1.4, 0.34), "interior")
    # Turn the box inside out: we look at its far walls through the window.
    for f, m, uv in zip(inner.faces, inner.face_mats, inner.face_uvs, strict=True):
        mb.face(tuple(i + len(mb.verts) for i in reversed(f)), m, uv)
    mb.verts.extend(inner.verts)

    # Driver: shoulders and a helmet with a dark visor (driver sits on the left).
    mb.bevel_box((-0.47, 0.36, 0.98), (0.26, 0.4, 0.2), 0.05, "suit")
    hx, hy, hz, hr = -0.44, 0.36, 1.12, 0.13
    lat, lon = 6, 10
    rings = []
    for a in range(1, lat):
        phi = math.pi * a / lat
        ring = []
        for b in range(lon):
            th = math.tau * b / lon
            ring.append(mb.vert((hx + hr * math.sin(phi) * math.cos(th),
                                 hy + hr * math.sin(phi) * math.sin(th),
                                 hz + hr * math.cos(phi))))
        rings.append(ring)
    top = mb.vert((hx, hy, hz + hr))
    bottom = mb.vert((hx, hy, hz - hr))
    for b in range(lon):
        c = (b + 1) % lon
        mb.face((top, rings[0][b], rings[0][c]), "helmet")
        mb.face((bottom, rings[-1][c], rings[-1][b]), "helmet")
        for a in range(len(rings) - 1):
            mb.face((rings[a][b], rings[a + 1][b], rings[a + 1][c], rings[a][c]), "helmet")
    mb.box((hx + 0.105, hy, hz + 0.01), (0.06, 0.2, 0.075), "visor")

    # Window net: ribbons just outside the open window's plane.
    xa, xb = x0 + 0.05, x1 - 0.05
    za, zb = base(x0) + 0.05, roof - 0.07
    height = roof - 0.03 - base(x0)
    ya, yb = 0.84 - 0.18 * 0.05 / height, 0.66 + 0.18 * 0.04 / height
    ny, nz = height, 0.18
    nl = math.hypot(ny, nz)
    off = (0.0, 0.012 * ny / nl, 0.012 * nz / nl)

    def at(u, v):
        return (xa + (xb - xa) * u + off[0], ya + (yb - ya) * v + off[1],
                za + (zb - za) * v + off[2])

    rib = 0.022
    for k in range(5):  # strands across
        v = k / 4
        dv = rib / (zb - za)
        mb.poly([at(0, v - dv / 2), at(0, v + dv / 2), at(1, v + dv / 2), at(1, v - dv / 2)],
                "net")
    for k in range(6):  # strands up
        u = k / 5
        du = rib / (xb - xa)
        mb.poly([at(u - du / 2, 0), at(u - du / 2, 1), at(u + du / 2, 1), at(u + du / 2, 0)],
                "net")


def build_details(mb, body, roof, detailed, half_width):
    f, r = body.front, body.rear
    # Splitter and air dam under the nose.
    mb.box(((f + 0.06 + 1.95) / 2, 0, 0.115), (f + 0.06 - 1.95, 1.76, 0.03), "trim")
    mb.box((f - 0.08, 0, 0.19), (0.14, 1.70, 0.14), "trim")
    # Spoiler: a blade across the deck leaning back, with end plates.
    lean = math.radians(28)
    blade_h, blade_t = 0.2, 0.02
    # Place the blade so its rearmost edge is exactly at the car's rear end.
    min_x = -blade_t / 2 * math.cos(lean) - blade_h / 2 * math.sin(lean)
    min_z = -blade_t / 2 * math.sin(lean) - blade_h / 2 * math.cos(lean)
    spoiler = translate(r - 0.06 - min_x, 0, 0.93 - min_z) @ rot_y(-lean)
    mb.box((0, 0, 0), (blade_t, 1.74, blade_h), "trim", spoiler)
    for side in (1, -1):
        mb.poly(
            [(r + 0.02, side * 0.875, 0.93), (r - 0.06, side * 0.875, 0.93),
             (r - 0.06, side * 0.875, 1.09)][:: side],
            "trim",
        )
    # Headlight stickers and grille on the nose face; tail lights on the tail face.
    nx = f + DECAL_LIFT
    for side in (1, -1):
        y0, y1 = sorted((side * 0.40, side * 0.66))
        mb.poly([(nx, y0, 0.36), (nx, y1, 0.36), (nx, y1, 0.44), (nx, y0, 0.44)], "headlight")
    mb.poly([(nx, -0.34, 0.27), (nx, 0.34, 0.27), (nx, 0.34, 0.35), (nx, -0.34, 0.35)],
            "grille")
    tx = r - DECAL_LIFT
    for side in (1, -1):
        y0, y1 = sorted((side * 0.36, side * 0.8))
        mb.poly([(tx, y1, 0.76), (tx, y0, 0.76), (tx, y0, 0.86), (tx, y1, 0.86)], "taillight")
    # Number decals: doors, roof and tail (UVs 0..1, upright as seen from outside).
    w = lerp_table(body.half_width, 0.0) + DECAL_LIFT
    mb.quad_uv([(0.5, w, 0.36), (-0.2, w, 0.36), (-0.2, w, 0.8), (0.5, w, 0.8)], "number")
    mb.quad_uv([(-0.2, -w, 0.36), (0.5, -w, 0.36), (0.5, -w, 0.8), (-0.2, -w, 0.8)], "number")
    rz = roof + DECAL_LIFT
    mb.quad_uv([(-0.96, 0.35, rz), (-0.96, -0.35, rz), (-0.26, -0.35, rz), (-0.26, 0.35, rz)],
               "number")
    mb.quad_uv([(tx, 0.17, 0.46), (tx, -0.17, 0.46), (tx, -0.17, 0.72), (tx, 0.17, 0.72)],
               "number")
    if not detailed:
        return
    # Mirrors: housings reach exactly the car's half width.
    for side in (1, -1):
        mb.bevel_box((0.42, side * (half_width - 0.045), 1.0), (0.13, 0.09, 0.08), 0.02, "trim")
        mb.box((0.44, side * 0.855, 0.975), (0.04, 0.12, 0.025), "trim")
    # Roof fins near the rear edge of the roof.
    for side in (1, -1):
        mb.box((-0.85, side * 0.45, roof + 0.03), (0.3, 0.012, 0.06), "trim")
    # Side exhaust on the right, ahead of the rear wheel.
    mb.cylinder(0.045, -0.975, -0.85, 8, "chrome", translate(-0.62, 0, 0.25), cap_mat="under")
    # Tow straps front and rear.
    mb.box((f - 0.005, 0.5, 0.3), (0.05, 0.05, 0.08), "tow")
    mb.box((r - 0.005, -0.55, 0.42), (0.05, 0.05, 0.08), "tow")


def build_wheel_meshes(mats, detailed):
    """Tyre and rim around the Y axis, outer face towards +Y. Returns two meshes."""
    tyre = MeshBuilder()
    rim = MeshBuilder()
    h = TYRE_HALF_WIDTH
    R = TYRE_RADIUS
    if detailed:
        seg = 24
        profile = [(0.215, -0.125), (0.27, -h), (0.31, -h), (0.33, -0.12), (R, -0.09),
                   (R, 0.09), (0.33, 0.12), (0.31, h), (0.295, h), (0.28, h), (0.215, 0.125)]
        side, tread = "tyre", "tyre"
        tyre.lathe(profile, seg, [side, side, side, tread, tread, tread, side, "tyre_mark",
                                  side, side])
        # Rim: lip, dish, dark backing, five spokes, hub and centre nut.
        rim.lathe([(0.215, 0.125), (0.19, 0.125), (0.17, 0.08)], seg, ["rim", "rim"])
        rim.lathe([(0.17, 0.02), (0.0, 0.02)], seg, ["under"])
        for k in range(5):
            m = rot_y(math.tau * k / 5)
            rim.box((0, 0.075, 0.115), (0.045, 0.025, 0.12), "rim", m)
        rim.cylinder(0.065, 0.05, 0.105, 10, "rim", cap_mat="rim")
        rim.cylinder(0.026, 0.105, 0.125, 6, "chrome", cap_mat="chrome")
    else:
        tyre.cylinder(R, -h, h, 10, "tyre")
        rim.lathe([(0.2, h + 0.002), (0.0, h + 0.002)], 10, ["rim"])
    return tyre.to_mesh("tyre" if detailed else "tyre_lod1", mats, 50 if detailed else None), \
        rim.to_mesh("rim" if detailed else "rim_lod1", mats)


def build_lod(prefix, mats, params, detailed):
    half_length = params["car"]["halfLength"]
    half_width = params["car"]["halfWidth"]
    group = empty(f"car_{prefix}")
    body = Body(half_length)

    shell = MeshBuilder()
    build_body(shell, body, detailed)
    shell.build(f"{prefix}_body", mats, group, smooth_angle=35 if detailed else None)

    cab = MeshBuilder()
    roof, base = build_greenhouse(cab, body, detailed)
    cab.build(f"{prefix}_greenhouse", mats, group)

    if detailed:
        cockpit = MeshBuilder()
        build_cockpit(cockpit, roof, base)
        cockpit.build(f"{prefix}_cockpit", mats, group, smooth_angle=60)

    parts = MeshBuilder()
    build_details(parts, body, roof, detailed, half_width)
    parts.build(f"{prefix}_details", mats, group)

    tyre_mesh, rim_mesh = build_wheel_meshes(mats, detailed)
    for name, x, side in (("fl", AXLE_X, 1), ("fr", AXLE_X, -1), ("rl", -AXLE_X, 1),
                          ("rr", -AXLE_X, -1)):
        pivot = empty(f"{prefix}_wheel_{name}", group, (x, side * WHEEL_Y, TYRE_RADIUS),
                      (0, 0, 0 if side > 0 else math.pi))
        MeshBuilder().build(f"{prefix}_wheel_{name}_tyre", mats, pivot, mesh=tyre_mesh)
        MeshBuilder().build(f"{prefix}_wheel_{name}_rim", mats, pivot, mesh=rim_mesh)
    return group


def materials():
    m = Materials()
    m.add("paint", 0xFF7A1A, 0.35, 0.1)
    m.add("stripe", 0xFFF4E0, 0.35, 0.1)
    m.add("number", 0xFFFFFF, 0.5)
    m.add("trim", 0x1B1F24, 0.6)
    m.add("under", 0x0E1012, 0.9)
    m.add("glass", 0x1E2A38, 0.12, 0.4)
    m.add("interior", 0x15181C, 0.95)
    m.add("helmet", 0xF4F1EA, 0.3)
    m.add("visor", 0x10151C, 0.15, 0.3)
    m.add("suit", 0x2A3442, 0.85)
    m.add("net", 0x0B0D10, 0.9)
    m.add("chrome", 0xB8BEC6, 0.25, 0.9)
    m.add("tyre", 0x1C1D1F, 0.92)
    m.add("tyre_mark", 0xD9D4C7, 0.8)
    m.add("rim", 0x9AA1AB, 0.4, 0.6)
    m.add("headlight", 0xF3EBCF, 0.3, 0.0, emissive=0xF3EBCF, strength=0.2)
    m.add("grille", 0x22272E, 0.7)
    m.add("taillight", 0x7A1010, 0.4, 0.0, emissive=0xFF2A1A, strength=0.25)
    m.add("tow", 0xD8352A, 0.7)
    return m


def build(params):
    """Builds both levels of detail. Returns triangle counts per level."""
    mats = materials()
    lod0 = build_lod("lod0", mats, params, detailed=True)
    lod1 = build_lod("lod1", mats, params, detailed=False)
    return {"car_lod0": count_triangles(lod0), "car_lod1": count_triangles(lod1)}


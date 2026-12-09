"""Generator for car_stock_01.glb: the original stock car, in two levels of detail.

Shape rules (docs/art-and-audio/design-language.md): real proportions first, no raw
primitives on show, silhouette over surface detail. The body is one loft of rounded cross
sections (tumblehome sides, a rounded shoulder, plan-view corners that narrow into the nose
and tail), so every edge is softened; panel lines, lights, grille and sponsor marks are
decals, not geometry.

Reference: a modern stock car is about 5.0 m long, 2.0 m wide and 1.3 m tall with 0.70 m
tyres on a 2.77 m wheelbase. The game's car is 4.6 x 2.0 m (shared constants), so heights
are scaled by 0.92: roof 1.21 m, beltline 0.80 m, tyres 0.66 m on a 2.72 m wheelbase.

Nodes (the client relies on these names):
  car_lod0, car_lod1             one group per level of detail (near, far)
  lod0_wheel_fl ... lod1_wheel_rr  wheel pivots at the hub centres; front wheels steer
                                 about Z (glTF Y), all spin about their own axle

Materials (contract with client/src/render/car-model.ts):
  paint      main livery colour (replaced per car)
  stripe     second livery colour (replaced per car)
  glass, trim, under, tyre, rim, chrome   fixed colours
  taillight  tail lights; the client raises their glow when the car brakes
  decal_*    decal slots: quads (or small grids that follow the body) with UVs 0..1 that
             the client maps into a cell of the decal atlas (render/decals.ts):
             decal_number_l/_r/_roof/_tail, decal_sponsor_hood/_l/_r, decal_cont_l/_r,
             decal_badge_l/_r, decal_swoosh_l/_r, decal_banner, decal_nose, decal_tail,
             decal_tyre (sidewall lettering ring)

The design is original: a generic stock-car silhouette with no manufacturer shapes or
badges. Length and width come from the shared car constants.
"""

import math

from lib import Materials, MeshBuilder, count_triangles, empty, rot_y, translate

# Wheel layout (metres). Hub height equals the tyre radius: the tyre sits on the ground.
TYRE_RADIUS = 0.33
TYRE_HALF_WIDTH = 0.135
AXLE_X = 1.36
WHEEL_Y = 0.80
ARCH_RADIUS = 0.385
FLOOR_Z = 0.13
WELL_INNER_Y = 0.58
# Decals float this far off the surface (swoosh lowest, marks on top of it).
SWOOSH_LIFT = 0.004
DECAL_LIFT = 0.008
# Greenhouse (x stations along the car).
ROOF_Z = 1.21
ROOF_FRONT_X = -0.10
ROOF_REAR_X = -0.98
COWL_X = 0.66
DECK_X = -1.74
ROOF_HALF_WIDTH = 0.60


def lerp_table(table, x):
    """Piecewise-linear lookup in a list of (x, value) sorted by x."""
    if x <= table[0][0]:
        return table[0][1]
    for (x0, v0), (x1, v1) in zip(table, table[1:], strict=False):
        if x <= x1:
            t = (x - x0) / (x1 - x0)
            return v0 + (v1 - v0) * t
    return table[-1][1]


def lerp(a, b, t):
    return a + (b - a) * t


class Body:
    """Shape of the body as functions of x (along the car)."""

    def __init__(self, half_length):
        self.front = half_length - 0.05  # nose face; the splitter reaches half_length
        self.rear = -half_length + 0.03  # tail face; the spoiler reaches -half_length
        f, r = self.front, self.rear
        # Height of the top surface on the centreline: deck, roof area, hood, nose.
        self.top = [
            (r, 0.80), (r + 0.05, 0.875), (r + 0.14, 0.915), (r + 0.32, 0.93), (-1.0, 0.94),
            (0.0, 0.925), (0.66, 0.885), (1.36, 0.835), (1.8, 0.78), (2.02, 0.715),
            (f - 0.08, 0.63), (f - 0.025, 0.575), (f, 0.53),
        ]
        # Drop from the top surface to the shoulder crease at the side.
        self.drop = [(r, 0.05), (r + 0.14, 0.07), (0.66, 0.08), (1.8, 0.07), (f - 0.08, 0.05),
                     (f, 0.03)]
        # Widest half width (low on the side) and the tumblehome at the shoulder.
        self.width = [
            (r, 0.84), (r + 0.05, 0.905), (r + 0.15, 0.945), (r + 0.42, 0.962), (1.72, 0.962),
            (f - 0.34, 0.952), (f - 0.15, 0.915), (f - 0.06, 0.865), (f, 0.80),
        ]
        self.tumble = [(r, 0.03), (r + 0.15, 0.045), (f - 0.15, 0.045), (f, 0.03)]
        # Bottom of the side (rocker).
        self.skirt = [(r, 0.30), (r + 0.15, 0.2), (r + 0.42, 0.15), (1.9, 0.14), (f - 0.12, 0.13),
                      (f, 0.17)]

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
        w = lerp_table(self.width, x)
        ws = w - lerp_table(self.tumble, x)
        zb = lerp_table(self.skirt, x)
        if arch_z is not None:
            zb = max(zb, arch_z)
        belt = top - lerp_table(self.drop, x)
        d = top - belt
        under_well = "under" if arch_z is not None else "trim"
        if detailed:
            pts = [
                ((0.0, FLOOR_Z), "under"),
                ((WELL_INNER_Y, FLOOR_Z), "under"),
                ((WELL_INNER_Y, zb), under_well),
                ((w - 0.045, zb), "stripe"),
                ((w, zb + 0.035), "stripe"),
                ((w, max(0.29, zb + 0.05)), "paint"),
                ((w, max(0.5, zb + 0.06)), "paint"),
                ((ws, belt - 0.055), "paint"),
                ((ws - 0.02, belt), "paint"),
                ((ws - 0.075, belt + 0.62 * d), "paint"),
                ((ws - 0.19, top - 0.012), "paint"),
                ((0.0, top), None),
            ]
        else:
            pts = [
                ((0.0, FLOOR_Z), "under"),
                ((WELL_INNER_Y, FLOOR_Z), "under"),
                ((WELL_INNER_Y, zb), under_well),
                ((w, zb + 0.02), "stripe"),
                ((w, max(0.29, zb + 0.05)), "paint"),
                ((ws, belt - 0.03), "paint"),
                ((ws - 0.12, top - 0.01), "paint"),
                ((0.0, top), None),
            ]
        # Keep heights rising up the side (arches can push the lower points up).
        out = []
        for k, ((y, z), m) in enumerate(pts):
            if 3 <= k and out and z < out[-1][0][1] + 0.006 and y > 0.3:
                z = out[-1][0][1] + 0.006
            out.append(((y, z), m))
        return out

    def section(self, x, detailed, arch_z=None):
        """Full closed profile counter-clockwise seen from +X, and edge materials."""
        half = self.half_profile(x, detailed, arch_z)
        n = len(half)
        points = [p for p, _ in half]
        mats = [m for _, m in half[:-1]]
        points += [(-half[k][0][0], half[k][0][1]) for k in range(n - 2, 0, -1)]
        mats += [half[k][1] for k in range(n - 2, -1, -1)]
        return [(x, y, z) for y, z in points], mats

    def side_y(self, x, z):
        """The body's half width at height z on the side (for decals), and the outward
        normal (ny, nz) of the surface there."""
        pts = [p for p, _ in self.half_profile(x, True)]
        side = pts[4:9]
        for (y0, z0), (y1, z1) in zip(side, side[1:], strict=False):
            if z0 <= z <= z1 + 1e-9:
                t = 0.0 if z1 == z0 else (z - z0) / (z1 - z0)
                dy, dz = y1 - y0, z1 - z0
                n = math.hypot(dy, dz)
                return lerp(y0, y1, t), (dz / n, -dy / n)
        y0, z0 = side[-1]
        return y0, (1.0, 0.0)

    def top_z(self, x, y):
        """Height of the top surface at lateral position y (for decals), and its normal."""
        pts = [p for p, _ in self.half_profile(x, True)]
        upper = list(reversed(pts[8:]))  # from the centreline outwards
        y = abs(y)
        for (y0, z0), (y1, z1) in zip(upper, upper[1:], strict=False):
            if y0 <= y <= y1 + 1e-9:
                t = 0.0 if y1 == y0 else (y - y0) / (y1 - y0)
                dy, dz = y1 - y0, z1 - z0
                n = math.hypot(dy, dz)
                return lerp(z0, z1, t), (-dz / n, dy / n)
        return upper[-1][1], (0.0, 1.0)

    def stations(self, detailed):
        """Cross-section positions along the car, with the arch height at each."""
        f, r = self.front, self.rear
        arch_steps = 9 if detailed else 4
        if detailed:
            plain = [r, r + 0.015, r + 0.05, r + 0.1, r + 0.15, r + 0.24, r + 0.32, r + 0.42,
                     -1.0, -0.62, -0.55, 0.0, 0.05, 0.12, 0.6, 0.66, 0.88, 0.92, 1.8, 1.9, 2.02,
                     f - 0.15, f - 0.11, f - 0.08, f - 0.05, f - 0.025, f - 0.01, f]
        else:
            plain = [r, r + 0.05, r + 0.15, r + 0.42, 0.0, 0.66, 1.9, f - 0.15, f - 0.06, f]
        result = [(x, None) for x in plain]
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
    mb.loft(sections, lambda i, j: edge_mats[i][j], closed_profile=True, cap_start="paint",
            cap_end="paint")


def build_greenhouse(mb, body, detailed):
    """Windscreen, roof, side and rear windows: a loft that sits on the body's top. The
    rear window runs down to the deck in a long fastback, as on a real stock car."""
    def base_z(x, y):
        return body.top_z(x, y)[0] - 0.012

    # (x, roof edge half width or None for a station collapsed onto the body, base half width)
    stations = [(DECK_X, None, 0.80), (ROOF_REAR_X, ROOF_HALF_WIDTH, 0.845),
                (-0.55, ROOF_HALF_WIDTH + 0.02, 0.85), (ROOF_FRONT_X, ROOF_HALF_WIDTH, 0.845),
                (COWL_X, None, 0.80)]
    sections = []
    for x, wr, wb in stations:
        if wr is None:
            ys = [wb, wb - 0.06, wb - 0.18, 0.3, 0.0]
            zs = [base_z(x, y) for y in ys]
        else:
            ys = [wb, wr + 0.03, wr - 0.07, 0.3, 0.0]
            zs = [base_z(x, wb), ROOF_Z - 0.06, ROOF_Z - 0.004, ROOF_Z, ROOF_Z]
        left = list(zip(ys, zs, strict=True))
        profile = left + [(-y, z) for y, z in reversed(left[:-1])]
        sections.append([(x, y, z) for y, z in profile])

    def mat(i, j):
        side = j in (0, 7)
        pillar = j in (1, 6)
        if i == 0:  # rear window between the C-pillars
            return "paint" if side or pillar else "glass"
        if i == 1:  # rear quarter (solid) and roof
            return "paint"
        if i == 2:  # door windows
            return "glass" if side else "paint"
        return "paint" if side or pillar else "glass"  # windscreen between the A-pillars

    mb.loft(sections, mat)
    return sections


def side_decal(mb, body, mat, x0, x1, z0, z1, side, lift=DECAL_LIFT, nu=6, nv=2):
    """A decal grid on the side of the body, following its curve. It reads left to right
    as seen from that side (UV u along the car towards the viewer's right)."""
    grid = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            # Seen from the left (+Y) the viewer's right is the car's rear (-X).
            x = lerp(x1, x0, u) if side > 0 else lerp(x0, x1, u)
            z = lerp(z0, z1, v)
            y, (ny, nz) = body.side_y(x, z)
            p = (x, side * (y + ny * lift), z + nz * lift)
            row.append((mb.vert(p), (u, v)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            mb.face((a[0], b[0], c[0], d[0]), mat, [a[1], b[1], c[1], d[1]])


def top_decal(mb, body, mat, xa, xb, ya, yb, lift=DECAL_LIFT, nu=4, nv=2, from_front=True):
    """A decal on the hood or deck, following the crown. `from_front`: reads from in front
    of the car; otherwise from behind (as on the roof)."""
    grid = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            if from_front:
                x, y = lerp(xa, xb, v), lerp(ya, yb, u)  # xa front edge, ya right edge (-Y)
            else:
                x, y = lerp(xa, xb, v), lerp(yb, ya, u)  # xa rear edge, yb left edge (+Y)
            z, (ny, nz) = body.top_z(x, y)
            sy = 1 if y >= 0 else -1
            row.append((mb.vert((x, y + sy * ny * lift, z + nz * lift)), (u, v)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            mb.face((a[0], b[0], c[0], d[0]), mat, [a[1], b[1], c[1], d[1]])


def build_decals(mb, body, sections, detailed):
    f, r = body.front, body.rear
    for side, s in ((1, "l"), (-1, "r")):
        side_decal(mb, body, f"decal_swoosh_{s}", -0.93, 0.93, 0.255, 0.5, side, SWOOSH_LIFT,
                   nu=8 if detailed else 4, nv=2 if detailed else 1)
        side_decal(mb, body, f"decal_number_{s}", -0.56, 0.04, 0.3, 0.75, side, nu=4 if detailed
                   else 2, nv=2 if detailed else 1)
        if detailed:
            side_decal(mb, body, f"decal_sponsor_{s}", 0.12, 0.88, 0.5, 0.753, side, nu=4, nv=1)
            side_decal(mb, body, f"decal_cont_{s}", 0.12, 0.92, 0.33, 0.43, side, nu=4, nv=1)
            side_decal(mb, body, f"decal_badge_{s}", -0.92, -0.62, 0.43, 0.73, side, nu=2, nv=2)
    # Hood sponsor reads from the front; the roof number reads from behind (chase camera).
    top_decal(mb, body, "decal_sponsor_hood", 1.48, 1.08, -0.6, 0.6, nu=4 if detailed else 2,
              nv=2 if detailed else 1)
    roof = ROOF_Z + DECAL_LIFT
    mb.quad_uv([(-0.86, 0.36, roof), (-0.86, -0.36, roof), (-0.32, -0.36, roof),
                (-0.32, 0.36, roof)], "decal_number_roof")
    # Nose and tail stickers on the flat end faces.
    nx = f + DECAL_LIFT
    mb.quad_uv([(nx, -0.56, 0.215), (nx, 0.56, 0.215), (nx, 0.56, 0.495), (nx, -0.56, 0.495)],
               "decal_nose")
    tx = r - DECAL_LIFT
    if detailed:
        mb.quad_uv([(tx, 0.18, 0.5), (tx, -0.18, 0.5), (tx, -0.18, 0.77), (tx, 0.18, 0.77)],
                   "decal_number_tail")
        mb.quad_uv([(tx, 0.62, 0.32), (tx, -0.62, 0.32), (tx, -0.62, 0.475), (tx, 0.62, 0.475)],
                   "decal_tail")
        # Windscreen banner across the top of the windscreen (on the glass).
        ws_top, ws_base = sections[3], sections[4]
        def on_screen(t, y):
            # Point on the windscreen's flat middle at fraction t from the cowl to the roof.
            xa, za = ws_base[4][0], ws_base[4][2]
            xb, zb = ws_top[4][0], ws_top[4][2]
            x, z = lerp(xa, xb, t), lerp(za, zb, t)
            nx_, nz_ = (zb - za), -(xb - xa)
            n = math.hypot(nx_, nz_)
            return (x + nx_ / n * 0.006, y, z + nz_ / n * 0.006)
        mb.quad_uv([on_screen(0.8, -0.5), on_screen(0.8, 0.5), on_screen(0.96, 0.5),
                    on_screen(0.96, -0.5)], "decal_banner")


def build_details(mb, body, detailed, half_width):
    f, r = body.front, body.rear
    # Splitter: a thin plate under the nose with chamfered corners (plan-view profile).
    plan = [(1.92, -0.86), (f + 0.03, -0.86), (f + 0.05, -0.78), (f + 0.05, 0.78),
            (f + 0.03, 0.86), (1.92, 0.86)]
    z0, z1 = 0.085, 0.11
    a = [mb.vert((x, y, z0)) for x, y in plan]
    b = [mb.vert((x, y, z1)) for x, y in plan]
    n = len(plan)
    for i in range(n):
        j = (i + 1) % n
        mb.face((a[i], a[j], b[j], b[i]), "trim")
    mb.face(tuple(b), "trim")
    mb.face(tuple(reversed(a)), "trim")
    # Spoiler: a blade across the deck leaning back, ending exactly at the car's tail, with
    # bevelled end plates.
    lean = math.radians(32)
    blade_h, blade_t = 0.17, 0.022
    min_x = -blade_t / 2 * math.cos(lean) - blade_h / 2 * math.sin(lean)
    min_z = -blade_t / 2 * math.sin(lean) - blade_h / 2 * math.cos(lean)
    deck = lerp_table(body.top, r + 0.05)
    spoiler = translate(r - 0.03 - min_x, 0, deck - 0.01 - min_z) @ rot_y(-lean)
    mb.bevel_box((0, 0, 0), (blade_t, 1.72, blade_h), 0.008, "trim", spoiler)
    for side in (1, -1):
        y = side * 0.87
        pts = [(r - 0.03, y, deck - 0.02), (r + 0.16, y, deck - 0.02), (r + 0.1, y, deck + 0.06),
               (r - 0.02, y, deck + 0.15)]
        mb.poly(pts if side < 0 else list(reversed(pts)), "trim")
        mb.poly(list(reversed(pts)) if side < 0 else pts, "trim")
    # Tail lights on the tail face (separate material: they glow when braking).
    tx = r - DECAL_LIFT
    for side in (1, -1):
        y0, y1 = sorted((side * 0.48, side * 0.74))
        mb.poly([(tx, y1, 0.66), (tx, y0, 0.66), (tx, y0, 0.765), (tx, y1, 0.765)], "taillight")
    if not detailed:
        return
    # Mirrors: a rounded housing on a short stalk; the housing reaches the car's half width.
    for side in (1, -1):
        y = side * (half_width - 0.05)
        mb.bevel_box((0.47, y, 0.985), (0.15, 0.1, 0.075), 0.03, "trim")
        mb.bevel_box((0.5, side * (half_width - 0.13), 0.955), (0.06, 0.1, 0.02), 0.008, "trim")


def build_wheel_meshes(mats, detailed):
    """Tyre (with sidewall lettering) and rim around the Y axis, outer face towards +Y."""
    tyre = MeshBuilder()
    rim = MeshBuilder()
    h = TYRE_HALF_WIDTH
    R = TYRE_RADIUS
    if detailed:
        seg = 28
        profile = [(0.215, -0.12), (0.262, -h), (0.3, -h), (0.321, -0.112), (R, -0.08),
                   (R, 0.08), (0.321, 0.112), (0.3, h), (0.262, h), (0.215, 0.12)]
        tyre.lathe(profile, seg, ["tyre"] * 9)
        # Lettering ring on the outer sidewall (UV u around the tyre, v across the ring).
        y = h + 0.002
        ring = 32
        for k in range(ring):
            a0, a1 = math.tau * k / ring, math.tau * (k + 1) / ring
            pts = [(0.265 * math.cos(a0), y, 0.265 * math.sin(a0)),
                   (0.265 * math.cos(a1), y, 0.265 * math.sin(a1)),
                   (0.298 * math.cos(a1), y, 0.298 * math.sin(a1)),
                   (0.298 * math.cos(a0), y, 0.298 * math.sin(a0))]
            # Faces +Y: list the points counter-clockwise seen from +Y.
            tyre.face([tyre.vert(p) for p in pts], "decal_tyre",
                      [(k / ring, 0), ((k + 1) / ring, 0), ((k + 1) / ring, 1), (k / ring, 1)])
        # Rim: a solid steel dish (no spokes), a raised hub and the lug nut.
        rim.lathe([(0.215, 0.12), (0.205, 0.128), (0.19, 0.112), (0.12, 0.09), (0.085, 0.1),
                   (0.07, 0.112), (0.0, 0.112)], seg, ["rim", "rim", "rim", "rim", "rim", "rim"])
        rim.lathe([(0.032, 0.112), (0.03, 0.128), (0.0, 0.13)], 8, ["chrome", "chrome"])
    else:
        seg = 12
        tyre.lathe([(0.2, -h), (R, -h * 0.85), (R, h * 0.85), (0.2, h)], seg,
                   ["tyre", "tyre", "tyre"])
        rim.lathe([(0.2, h), (0.0, h + 0.004)], seg, ["rim"])
    name = "" if detailed else "_lod1"
    return (tyre.to_mesh(f"tyre{name}", mats, 40 if detailed else None),
            rim.to_mesh(f"rim{name}", mats, 40 if detailed else None))


def build_lod(prefix, mats, params, detailed):
    half_length = params["car"]["halfLength"]
    half_width = params["car"]["halfWidth"]
    group = empty(f"car_{prefix}")
    body = Body(half_length)

    shell = MeshBuilder()
    build_body(shell, body, detailed)
    shell.build(f"{prefix}_body", mats, group, smooth_angle=40 if detailed else None)

    cab = MeshBuilder()
    sections = build_greenhouse(cab, body, detailed)
    cab.build(f"{prefix}_greenhouse", mats, group)

    decals = MeshBuilder()
    build_decals(decals, body, sections, detailed)
    decals.build(f"{prefix}_decals", mats, group)

    parts = MeshBuilder()
    build_details(parts, body, detailed, half_width)
    parts.build(f"{prefix}_details", mats, group)

    tyre_mesh, rim_mesh = build_wheel_meshes(mats, detailed)
    for name, x, side in (("fl", AXLE_X, 1), ("fr", AXLE_X, -1), ("rl", -AXLE_X, 1),
                          ("rr", -AXLE_X, -1)):
        pivot = empty(f"{prefix}_wheel_{name}", group, (x, side * WHEEL_Y, TYRE_RADIUS),
                      (0, 0, 0 if side > 0 else math.pi))
        MeshBuilder().build(f"{prefix}_wheel_{name}_tyre", mats, pivot, mesh=tyre_mesh)
        MeshBuilder().build(f"{prefix}_wheel_{name}_rim", mats, pivot, mesh=rim_mesh)
    return group


DECAL_SLOTS = [
    "decal_number_l", "decal_number_r", "decal_number_roof", "decal_number_tail",
    "decal_sponsor_hood", "decal_sponsor_l", "decal_sponsor_r", "decal_cont_l", "decal_cont_r",
    "decal_badge_l", "decal_badge_r", "decal_swoosh_l", "decal_swoosh_r", "decal_banner",
    "decal_nose", "decal_tail", "decal_tyre",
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
    m.add("tyre", 0x222329, 0.9)
    m.add("rim", 0x9B9591, 0.5)
    m.add("taillight", 0x671109, 0.5, 0.0, emissive=0x9A2A4C, strength=0.25)
    for name in DECAL_SLOTS:
        m.add(name, 0xFFFFFF, 0.6)
    return m


def build(params):
    """Builds both levels of detail. Returns triangle counts per level."""
    mats = materials()
    lod0 = build_lod("lod0", mats, params, detailed=True)
    lod1 = build_lod("lod1", mats, params, detailed=False)
    return {"car_lod0": count_triangles(lod0), "car_lod1": count_triangles(lod1)}

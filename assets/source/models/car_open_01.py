"""Generator for car_open_01.glb: the original SRL Open single-seater, in two levels of detail.

Shape rules (docs/art-and-audio/design-language.md): real proportions first, no raw
primitives on show, silhouette over surface detail. The chassis tub, engine cover and
sidepods are lofts of rounded-rectangle cross sections; the wings, endplates, roll hoop and
suspension arms are bevelled plates and struts. The helmet is the one round shape, so the
open cockpit reads at a glance.

Size (owner's decisions, assets/source/models/reference/open-wheel-proportions.md, and the
shared constants in shared/src/car/open.ts): 5.0 m long, 2.0 m wide across the front tyres,
0.97 m to the top of the roll hoop, 3.0 m wheelbase (front overhang 0.75 m, rear 1.25 m),
wheel centres 0.82 m (front) and 0.78 m (rear) from the centreline, 0.70 m tyres, 0.34 m wide
at the front and 0.40 m at the rear. Length, width, axles, track and tyres come from the
params the build passes in (params["openCar"]), so the model always matches the simulation.

Nodes (the client relies on these names, as for car_stock_01):
  car_lod0, car_lod1             one group per level of detail (near, far)
  lod0_wheel_fl ... lod1_wheel_rr  wheel pivots at the hub centres; front wheels steer
                                 about Z (glTF Y), all spin about their own axle

Materials (contract with client/src/render/car-model.ts):
  paint      main livery colour: tub, sidepods, engine cover, rear-wing endplates
  stripe     second livery colour: wings, nose tip
  helmet     the helmet shell (the client paints it: the second livery colour, or the
             player's helmet design, prompt 21)
  helmet_trim  the helmet's chin band (as helmet)
  glass      the helmet visor
  trim, under, tyre, rim, chrome   fixed colours
  taillight  the rain light on the crash structure; glows when the car brakes
  decal_*    decal slots (quads or small grids with UVs 0..1):
             decal_number_nose, decal_number_l/_r (engine cover), decal_number_wing (rear
             wing, reads from behind), decal_sponsor_l/_r (sidepods), decal_sponsor_wing_l/_r
             (rear-wing endplates), decal_sponsor_front (front wing), decal_badge_l/_r (nose
             sides, series badge), decal_tyre (sidewall lettering ring)

The design is original: a generic open-wheel layout with no shapes or styling taken from a
real car or another game.
"""

import math

from lib import Materials, MeshBuilder, count_triangles, empty, rot_x, rot_y, translate

FLOOR_Z = 0.05
DECAL_LIFT = 0.008


def lerp(a, b, t):
    return a + (b - a) * t


def lerp_table(table, x, k):
    """Piecewise-linear lookup of column k in rows sorted by row[0]."""
    if x <= table[0][0]:
        return table[0][k]
    for r0, r1 in zip(table, table[1:], strict=False):
        if x <= r1[0]:
            t = (x - r0[0]) / (r1[0] - r0[0])
            return lerp(r0[k], r1[k], t)
    return table[-1][k]


class Layout:
    """Positions read from the shared constants."""

    def __init__(self, params):
        c = params["openCar"]
        self.half_length = c["halfLength"]
        self.half_width = c["halfWidth"]
        self.front_axle = c["halfLength"] - c["frontOverhang"]
        self.rear_axle = -c["halfLength"] + c["rearOverhang"]
        self.front_track = c["frontTrackHalf"]
        self.rear_track = c["rearTrackHalf"]
        self.tyre_radius = c["tyreDiameter"] / 2
        self.front_tyre_half = c["frontTyreWidth"] / 2
        self.rear_tyre_half = c["rearTyreWidth"] / 2
        self.height = c["height"]


# Chassis tub, airbox and engine cover: (x, half width, bottom, top, corner radius). Values in
# metres for the 5.0 m car; x runs from the crash structure (-) to the nose tip (+).
CHASSIS = [
    (-1.62, 0.09, 0.16, 0.34, 0.04),
    (-1.40, 0.13, 0.14, 0.42, 0.05),
    (-1.10, 0.18, 0.12, 0.58, 0.06),
    (-0.80, 0.25, 0.10, 0.72, 0.07),
    (-0.52, 0.29, 0.09, 0.86, 0.08),
    (-0.40, 0.31, 0.09, 0.84, 0.08),
    (-0.30, 0.33, 0.09, 0.62, 0.08),
    (0.40, 0.35, 0.09, 0.60, 0.08),
    (0.75, 0.30, 0.10, 0.57, 0.07),
    (1.20, 0.22, 0.14, 0.52, 0.06),
    (1.75, 0.15, 0.18, 0.45, 0.05),
    (2.20, 0.10, 0.20, 0.38, 0.04),
    (2.42, 0.07, 0.22, 0.33, 0.03),
]
# The cockpit opening: top faces between these stations are the dark opening.
COCKPIT = (-0.30, 0.40)
# Sidepods (both sides in one loft; the inner part hides inside the tub).
SIDEPODS = [
    (-1.15, 0.30, 0.10, 0.28, 0.08),
    (-0.75, 0.58, 0.09, 0.40, 0.10),
    (-0.40, 0.74, 0.09, 0.50, 0.10),
    (0.15, 0.74, 0.09, 0.50, 0.10),
    (0.28, 0.71, 0.10, 0.47, 0.10),
]
ARC_STEPS = 3


def rounded_section(x, hw, zb, zt, r, arc_steps):
    """Closed rounded-rectangle profile at x, counter-clockwise seen from +X, starting at
    the bottom centre. Returns points and, per edge, 'side' / 'top' / 'bottom' tags."""
    r = min(r, hw * 0.5, (zt - zb) * 0.5)
    half = [((0.0, zb), "bottom"), ((hw - r, zb), "bottom")]
    for k in range(1, arc_steps + 1):
        a = -math.pi / 2 + (math.pi / 2) * k / arc_steps
        half.append(((hw - r + r * math.cos(a), zb + r + r * math.sin(a)), "side"))
    half.append(((hw, zt - r), "side"))
    for k in range(1, arc_steps + 1):
        a = (math.pi / 2) * k / arc_steps
        tag = "side" if k < arc_steps else "top"
        half.append(((hw - r + r * math.cos(a), zt - r + r * math.sin(a)), tag))
    half.append(((0.0, zt), None))
    # Tag of each point is the edge that follows it (towards the top centre).
    n = len(half)
    points = [p for p, _ in half]
    tags = [t for _, t in half[:-1]]
    points += [(-half[k][0][0], half[k][0][1]) for k in range(n - 2, 0, -1)]
    tags += [half[k][1] for k in range(n - 2, -1, -1)]
    return [(x, y, z) for y, z in points], tags


def build_loft(mb, table, xs, arc_steps, mat_for, cap_start, cap_end):
    sections, tags, stations = [], [], []
    for x in xs:
        hw, zb, zt, r = (lerp_table(table, x, k) for k in (1, 2, 3, 4))
        pts, t = rounded_section(x, hw, zb, zt, r, arc_steps)
        sections.append(pts)
        tags.append(t)
        stations.append(x)
    mb.loft(sections, lambda i, j: mat_for(stations[i], stations[i + 1], tags[i][j]),
            closed_profile=True, cap_start=cap_start, cap_end=cap_end)


def chassis_mat(x0, x1, tag):
    mid = (x0 + x1) / 2
    if tag == "top" and COCKPIT[0] <= mid <= COCKPIT[1]:
        return "under"
    if tag == "bottom":
        return "under"
    if mid > 2.2:
        return "stripe"
    return "paint"


def pod_mat(_x0, _x1, tag):
    return "under" if tag == "bottom" else "paint"


def strut(mb, p0, p1, half, mat):
    """A thin square bar from p0 to p1 (suspension arms, pylons)."""
    d = [p1[k] - p0[k] for k in range(3)]
    length = math.sqrt(sum(c * c for c in d))
    d = [c / length for c in d]
    ref = (0.0, 0.0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0.0, 0.0)
    u = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2],
         d[0] * ref[1] - d[1] * ref[0]]
    n = math.sqrt(sum(c * c for c in u))
    u = [c / n for c in u]
    v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    # u x v = d, so this corner order runs counter-clockwise seen from the p1 end.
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


def plate(mb, pts, z0, z1, mat, top_mat=None):
    """A flat plate from a plan-view outline (counter-clockwise from above)."""
    a = [mb.vert((x, y, z0)) for x, y in pts]
    b = [mb.vert((x, y, z1)) for x, y in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        mb.face((a[i], a[j], b[j], b[i]), mat)
    mb.face(tuple(b), top_mat or mat)
    mb.face(tuple(reversed(a)), mat)


def side_plate(mb, pts, y0, y1, mat):
    """A vertical plate (endplates) from a side-view outline (x, z) listed counter-clockwise
    with x to the right and z up (as seen from -Y), from y0 to y1 > y0."""
    a = [mb.vert((x, y0, z)) for x, z in pts]
    b = [mb.vert((x, y1, z)) for x, z in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        mb.face((a[j], a[i], b[i], b[j]), mat)
    mb.face(tuple(reversed(b)), mat)
    mb.face(tuple(a), mat)


def build_body(mb, detailed):
    if detailed:
        xs = [-1.62, -1.5, -1.4, -1.25, -1.1, -0.95, -0.8, -0.66, -0.52, -0.46, -0.40, -0.35,
              -0.30, 0.0, 0.40, 0.58, 0.75, 1.0, 1.2, 1.5, 1.75, 2.0, 2.2, 2.32, 2.42]
        steps = ARC_STEPS
    else:
        xs = [-1.62, -1.1, -0.8, -0.52, -0.40, -0.30, 0.40, 0.75, 1.2, 1.75, 2.2, 2.42]
        steps = 1
    build_loft(mb, CHASSIS, xs, steps, chassis_mat, "trim", "stripe")
    pod_xs = ([-1.15, -1.0, -0.88, -0.75, -0.58, -0.40, 0.15, 0.22, 0.28] if detailed
              else [-1.15, -0.75, -0.40, 0.15, 0.28])
    build_loft(mb, SIDEPODS, pod_xs, steps, pod_mat, "paint", "under")


def build_aero(mb, lay, detailed):
    """Floor, diffuser, front and rear wings, roll hoop, mirrors and the rain light."""
    hl = lay.half_length
    # Floor: a flat plate between the axles with a stepped nose.
    plate(mb, [(-1.18, -0.80), (0.95, -0.80), (1.12, -0.62), (1.12, 0.62), (0.95, 0.80),
               (-1.18, 0.80)], FLOOR_Z, FLOOR_Z + 0.025, "under")
    # Diffuser: a ramp rising from the end of the floor to the crash structure.
    a = [mb.vert(p) for p in ((-1.18, 0.5, FLOOR_Z + 0.025), (-1.18, -0.5, FLOOR_Z + 0.025),
                              (-1.62, -0.42, 0.2), (-1.62, 0.42, 0.2))]
    mb.face((a[0], a[1], a[2], a[3]), "under")
    mb.face((a[3], a[2], a[1], a[0]), "under")
    # Front wing: main plane, a flap and endplates; it spans just inside the front tyres.
    span = lay.front_track + lay.front_tyre_half - 0.05
    tip = hl
    plate(mb, [(tip - 0.40, -span), (tip - 0.04, -span), (tip, -span + 0.06), (tip, span - 0.06),
               (tip - 0.04, span), (tip - 0.40, span)], 0.08, 0.11, "stripe")
    flap = translate(tip - 0.30, 0, 0.17) @ rot_y(math.radians(-24))
    mb.bevel_box((0, 0, 0), (0.17, 2 * span - 0.04, 0.022), 0.006, "stripe", flap)
    for side in (1, -1):
        y = side * span
        y0, y1 = sorted((y, y + side * 0.022))
        side_plate(mb, [(tip - 0.44, 0.06), (tip - 0.02, 0.06), (tip, 0.12), (tip - 0.06, 0.27),
                        (tip - 0.40, 0.27), (tip - 0.46, 0.18)], y0, y1, "trim")
    # Wing pylons from the nose down to the main plane.
    for side in (1, -1):
        strut(mb, (tip - 0.22, side * 0.06, 0.22), (tip - 0.2, side * 0.12, 0.11), 0.012, "trim")
    # Rear wing: main plane low and the upper element, between endplates, on a pylon.
    rw = 0.56
    back = -hl
    lower = translate(back + 0.27, 0, 0.74) @ rot_y(math.radians(10))
    mb.bevel_box((0, 0, 0), (0.36, 2 * rw, 0.03), 0.008, "stripe", lower)
    upper = translate(back + 0.14, 0, 0.88) @ rot_y(math.radians(24))
    mb.bevel_box((0, 0, 0), (0.2, 2 * rw, 0.022), 0.006, "stripe", upper)
    for side in (1, -1):
        y0, y1 = sorted((side * rw, side * (rw + 0.025)))
        side_plate(mb, [(back + 0.02, 0.6), (back + 0.5, 0.6), (back + 0.5, 0.9),
                        (back + 0.42, lay.height - 0.02), (back, lay.height - 0.02),
                        (back, 0.64)], y0, y1, "paint")
    strut(mb, (-1.55, 0.0, 0.3), (back + 0.3, 0.0, 0.72), 0.02, "trim")
    # Roll hoop above the airbox, reaching the car's height.
    hoop = [(-0.62, 0.84), (-0.36, 0.84), (-0.40, lay.height), (-0.56, lay.height)]
    side_plate(mb, hoop, -0.07, 0.07, "trim")
    # Rain light on the back of the crash structure.
    rx = -1.62 - DECAL_LIFT
    mb.poly([(rx, 0.05, 0.22), (rx, -0.05, 0.22), (rx, -0.05, 0.30), (rx, 0.05, 0.30)],
            "taillight")
    if not detailed:
        return
    # Mirrors on short stalks either side of the cockpit.
    for side in (1, -1):
        mb.bevel_box((0.55, side * 0.5, 0.66), (0.08, 0.13, 0.06), 0.02, "trim")
        strut(mb, (0.52, side * 0.3, 0.58), (0.55, side * 0.45, 0.65), 0.01, "trim")
    # Suspension: two arms to each hub (upper and lower wishbone, drawn as bars).
    for ax, track, hw in ((lay.front_axle, lay.front_track, lay.front_tyre_half),
                          (lay.rear_axle, lay.rear_track, lay.rear_tyre_half)):
        inner = lerp_table(CHASSIS, ax, 1) if ax > -1.15 else 0.25
        r = lay.tyre_radius
        for side in (1, -1):
            hub = side * (track - hw - 0.02)
            for z_in, z_out in ((r - 0.12, r - 0.1), (r + 0.1, r + 0.08)):
                strut(mb, (ax + 0.15, side * inner, z_in), (ax, hub, z_out), 0.014, "trim")
                strut(mb, (ax - 0.15, side * inner, z_in), (ax, hub, z_out), 0.014, "trim")


def build_helmet(mb, detailed):
    """The driver's helmet in the cockpit: a lathe about the vertical axis (Z), with the
    visor as a dark band round it."""
    seg = 16 if detailed else 8
    r = 0.13
    cx, cz = -0.12, 0.72
    rows = 6 if detailed else 3
    profile = []
    for k in range(rows + 1):
        a = -math.pi / 2 + math.pi * k / rows
        profile.append((max(r * math.cos(a), 0.0), r * math.sin(a)))
    profile[0] = (0.0, -r)
    profile[-1] = (0.0, r)
    # The chin band below the visor is the trim; the crown is the shell.
    mats = ["helmet_trim"] + ["helmet"] * (rows - 1)
    if detailed:
        mats[1] = "helmet_trim"
        mats[3] = "glass"
    # lathe revolves about Y: rotate so Y becomes Z (up).
    m = translate(cx, 0, cz) @ rot_x(math.pi / 2)
    mb.lathe(profile, seg, mats, m)


def chassis_side(x):
    return lerp_table(CHASSIS, x, 1)


def side_grid(mb, mat, x0, x1, z0, z1, side, y_of, nu=4, nv=1):
    """A decal grid on a near-vertical side at half width y_of(x). Reads left to right as seen
    from that side."""
    grid = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            x = lerp(x1, x0, u) if side > 0 else lerp(x0, x1, u)
            z = lerp(z0, z1, v)
            row.append((mb.vert((x, side * (y_of(x) + DECAL_LIFT), z)), (u, v)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            mb.face((a[0], b[0], c[0], d[0]), mat, [a[1], b[1], c[1], d[1]])


def build_decals(mb, lay, detailed):
    hl = lay.half_length
    # Nose number on the top of the nose, reading from the front.
    xa, xb = 1.68, 1.25
    pts = []
    for x, y in ((xa, -0.1), (xa, 0.1), (xb, 0.1), (xb, -0.1)):
        pts.append((x, y, lerp_table(CHASSIS, x, 3) + DECAL_LIFT))
    mb.quad_uv(pts, "decal_number_nose")
    # Engine-cover numbers above the sidepods.
    for side, s in ((1, "l"), (-1, "r")):
        side_grid(mb, f"decal_number_{s}", -1.12, -0.74, 0.44, 0.64, side, chassis_side,
                  nu=4 if detailed else 2)
        # Sidepod sponsors on the flat side.
        side_grid(mb, f"decal_sponsor_{s}", -0.36, 0.12, 0.21, 0.38, side, lambda _x: 0.74,
                  nu=1)
    # Rear wing: the number on the upper element, reading from behind (chase camera).
    back = -hl
    upper = translate(back + 0.14, 0, 0.88) @ rot_y(math.radians(24))
    zt = 0.011 + DECAL_LIFT
    mb.quad_uv([(-0.09, 0.3, zt), (-0.09, -0.3, zt), (0.09, -0.3, zt), (0.09, 0.3, zt)],
               "decal_number_wing", upper)
    if not detailed:
        return
    # Rear-wing endplate sponsors on the outer faces.
    rw = 0.56 + 0.025 + DECAL_LIFT
    for side, s in ((1, "l"), (-1, "r")):
        y = side * rw
        xf, xr = back + 0.46, back + 0.04
        if side > 0:  # seen from +Y the viewer's right is the rear
            quad = [(xf, y, 0.66), (xr, y, 0.66), (xr, y, 0.88), (xf, y, 0.88)]
        else:
            quad = [(xr, y, 0.66), (xf, y, 0.66), (xf, y, 0.88), (xr, y, 0.88)]
        mb.quad_uv(quad, f"decal_sponsor_wing_{s}")
        # Series badge on the nose sides.
        side_grid(mb, f"decal_badge_{s}", 1.82, 2.1, 0.24, 0.36, side, chassis_side, nu=2)
    # Front-wing sponsor on the main plane, reading from the front.
    tip = hl
    z = 0.11 + DECAL_LIFT
    mb.quad_uv([(tip - 0.06, -0.5, z), (tip - 0.06, 0.5, z), (tip - 0.3, 0.5, z),
                (tip - 0.3, -0.5, z)], "decal_sponsor_front")


def build_wheel_meshes(mats, detailed, radius, half, suffix):
    """Tyre (with sidewall lettering) and rim around the Y axis, outer face towards +Y."""
    tyre = MeshBuilder()
    rim = MeshBuilder()
    h = half
    R = radius
    hub = R * 0.62
    if detailed:
        seg = 28
        profile = [(hub, -h + 0.015), (hub + 0.04, -h), (R - 0.03, -h), (R - 0.008, -h + 0.02),
                   (R, -h + 0.05), (R, h - 0.05), (R - 0.008, h - 0.02), (R - 0.03, h),
                   (hub + 0.04, h), (hub, h - 0.015)]
        tyre.lathe(profile, seg, ["tyre"] * 9)
        y = h + 0.002
        ring = 32
        r0, r1 = hub + 0.05, R - 0.04
        for k in range(ring):
            a0, a1 = math.tau * k / ring, math.tau * (k + 1) / ring
            pts = [(r0 * math.cos(a0), y, r0 * math.sin(a0)),
                   (r0 * math.cos(a1), y, r0 * math.sin(a1)),
                   (r1 * math.cos(a1), y, r1 * math.sin(a1)),
                   (r1 * math.cos(a0), y, r1 * math.sin(a0))]
            tyre.face([tyre.vert(p) for p in pts], "decal_tyre",
                      [(k / ring, 0), ((k + 1) / ring, 0), ((k + 1) / ring, 1), (k / ring, 1)])
        # Rim: a deep dish with a centre-lock nut.
        rim.lathe([(hub, h - 0.015), (hub - 0.01, h - 0.005), (hub - 0.03, h - 0.03),
                   (0.08, h - 0.06), (0.05, h - 0.04), (0.0, h - 0.04)], seg, ["rim"] * 5)
        rim.lathe([(0.04, h - 0.04), (0.035, h - 0.01), (0.0, h)], 8, ["chrome", "chrome"])
    else:
        seg = 12
        tyre.lathe([(hub, -h), (R, -h * 0.85), (R, h * 0.85), (hub, h)], seg,
                   ["tyre", "tyre", "tyre"])
        rim.lathe([(hub, h), (0.0, h - 0.03)], seg, ["rim"])
    name = suffix + ("" if detailed else "_lod1")
    return (tyre.to_mesh(f"tyre{name}", mats, 40 if detailed else None),
            rim.to_mesh(f"rim{name}", mats, 40 if detailed else None))


def build_lod(prefix, mats, params, detailed):
    lay = Layout(params)
    group = empty(f"car_{prefix}")

    shell = MeshBuilder()
    build_body(shell, detailed)
    build_helmet(shell, detailed)
    shell.build(f"{prefix}_body", mats, group, smooth_angle=40 if detailed else None)

    parts = MeshBuilder()
    build_aero(parts, lay, detailed)
    parts.build(f"{prefix}_details", mats, group)

    decals = MeshBuilder()
    build_decals(decals, lay, detailed)
    decals.build(f"{prefix}_decals", mats, group)

    front = build_wheel_meshes(mats, detailed, lay.tyre_radius, lay.front_tyre_half, "_front")
    rear = build_wheel_meshes(mats, detailed, lay.tyre_radius, lay.rear_tyre_half, "_rear")
    for name, x, y, side, (tyre_mesh, rim_mesh) in (
        ("fl", lay.front_axle, lay.front_track, 1, front),
        ("fr", lay.front_axle, lay.front_track, -1, front),
        ("rl", lay.rear_axle, lay.rear_track, 1, rear),
        ("rr", lay.rear_axle, lay.rear_track, -1, rear),
    ):
        pivot = empty(f"{prefix}_wheel_{name}", group, (x, side * y, lay.tyre_radius),
                      (0, 0, 0 if side > 0 else math.pi))
        MeshBuilder().build(f"{prefix}_wheel_{name}_tyre", mats, pivot, mesh=tyre_mesh)
        MeshBuilder().build(f"{prefix}_wheel_{name}_rim", mats, pivot, mesh=rim_mesh)
    return group


DECAL_SLOTS = [
    "decal_number_nose", "decal_number_l", "decal_number_r", "decal_number_wing",
    "decal_sponsor_l", "decal_sponsor_r", "decal_sponsor_wing_l", "decal_sponsor_wing_r",
    "decal_sponsor_front", "decal_badge_l", "decal_badge_r", "decal_tyre",
]


def materials():
    """Colours here are placeholders for the viewer: the client repaints from its tokens."""
    m = Materials()
    m.add("paint", 0xFCF551, 0.5)
    m.add("stripe", 0x272931, 0.5)
    m.add("helmet", 0x272931, 0.5)
    m.add("helmet_trim", 0x272931, 0.5)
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

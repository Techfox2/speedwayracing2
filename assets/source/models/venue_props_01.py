"""Generator for venue_props_01.glb: every building and prop of the oval's venue.

Each prop is a root node (named below) at the origin; the client places, merges and
instances them (client/src/render/venue.ts). Axes: X along the track, Z up, and +Y is the
side that faces the racing surface ("front"). Sizes in metres; ground level is z = 0.

Props: grandstand, press_box, crowd_person, light_tower, garage_block, pit_stall,
media_centre, team_truck, gantry, timing_pylon, billboard, flag_pole, tree_conifer,
tree_broadleaf, bush, fence_post, footbridge.

Marker nodes (no mesh) the client reads: grandstand/seats_rNN_bM (one per seat block:
position = centre of the seat front edge, scale.x = block length).

Materials with UVs 0..1 for textures drawn in code: sign_gantry, pylon_face,
billboard_face. Every other material is a plain colour that the client may bake into
vertex colours. All names and signs are made up; nothing copies a real venue.
"""

import math
import random

from lib import Materials, MeshBuilder, count_triangles, empty, rot_x, rot_y, rot_z, translate

# Grandstand section (shared with the crowd markers).
STAND_LENGTH = 24.0
STAND_ROWS = 16
ROW_DEPTH = 0.85
ROW_RISE = 0.42
FRONT_WALL = 2.4
FRONT_STEP = 0.6
AISLES = (-6.0, 6.0)
AISLE_WIDTH = 1.2
NOSING = 0.06
# Front railing on the parapet: 1.1 m above the walkway, the usual guard height.
RAIL_HEIGHT = 1.1


def materials():
    m = Materials()
    m.add("concrete", 0xB9B4AA, 0.95)
    m.add("concrete_dark", 0x8E8A82, 0.95)
    m.add("seat", 0x2F6FB5, 0.6)
    m.add("seat_alt", 0xE3B43C, 0.6)
    m.add("metal", 0xA7ADB5, 0.45, 0.6)
    m.add("metal_dark", 0x4A5058, 0.55, 0.5)
    m.add("roof", 0xE9ECEF, 0.7)
    m.add("roof_under", 0x5D6670, 0.9)
    m.add("building_wall", 0xD9D3C7, 0.9)
    m.add("building_trim", 0x3B4552, 0.7)
    m.add("building_accent", 0x1F8A8A, 0.6)
    m.add("door", 0x8D97A3, 0.6, 0.3)
    m.add("glass", 0x27384A, 0.15, 0.4)
    m.add("lamp", 0xFFF6DD, 0.3, 0.0, emissive=0xFFF6DD, strength=0.6)
    m.add("shirt", 0xFFFFFF, 0.9)
    m.add("skin", 0xFFFFFF, 0.8)
    m.add("truck_body", 0xF2F2F2, 0.5)
    m.add("truck_trim", 0x2B3138, 0.6)
    m.add("tyre", 0x1C1D1F, 0.92)
    m.add("sign_gantry", 0xFFFFFF, 0.6)
    m.add("pylon_face", 0xFFFFFF, 0.6)
    m.add("billboard_face", 0xFFFFFF, 0.7)
    m.add("billboard_back", 0x6E7680, 0.8)
    m.add("flag", 0xFFFFFF, 0.9)
    m.add("trunk", 0x6B4A2F, 1.0)
    m.add("leaves", 0x3F7F3A, 1.0)
    m.add("leaves_light", 0x5E9A45, 1.0)
    m.add("bush", 0x4C8A3E, 1.0)
    m.add("awning", 0xD6463C, 0.8)
    m.add("toolbox", 0xC7362E, 0.5, 0.2)
    m.add("start_light", 0x671109, 0.4)
    return m


def finish(mb, name, mats, parent, smooth=None):
    if mb.faces:
        mb.build(name, mats, parent, smooth_angle=smooth)


def grandstand(mats):
    root = empty("grandstand")
    hl = STAND_LENGTH / 2
    back_y = -FRONT_STEP - STAND_ROWS * ROW_DEPTH - 0.4
    top_z = FRONT_WALL + STAND_ROWS * ROW_RISE
    structure = MeshBuilder()
    # Stepped concrete terrace as one extruded profile (counter-clockwise seen from +X).
    # Every step's nosing is chamfered (NOSING), so the terrace reads as cast concrete
    # rather than a stack of raw boxes.
    prof = [(back_y, 0.0), (0.0, 0.0), (0.0, FRONT_WALL - NOSING), (-NOSING, FRONT_WALL),
            (-FRONT_STEP, FRONT_WALL)]
    for k in range(STAND_ROWS):
        y = -FRONT_STEP - k * ROW_DEPTH
        z = FRONT_WALL + (k + 1) * ROW_RISE
        prof += [(y, z - NOSING), (y - NOSING, z), (y - ROW_DEPTH, z)]
    prof.append((back_y, top_z))
    structure.prism(prof, -hl, hl, "concrete", cap_mat="concrete_dark")
    # Back wall with ribs, rising above the top row to carry the roof.
    wall_top = top_z + 3.0
    structure.box((0, back_y - 0.2, wall_top / 2), (STAND_LENGTH, 0.4, wall_top), "concrete_dark")
    for x in (-hl + 0.3, -4.0, 4.0, hl - 0.3):
        structure.box((x, back_y - 0.6, wall_top / 2), (0.5, 0.5, wall_top), "concrete")
    # Front parapet: a coloured fascia band with a chamfered cap.
    structure.bevel_box((0, -0.1, FRONT_WALL + 0.45), (STAND_LENGTH, 0.2, 0.9), 0.05,
                        "building_accent")
    finish(structure, "grandstand_structure", mats, root)

    rail = MeshBuilder()
    rail_z = FRONT_WALL + RAIL_HEIGHT
    rail.bevel_box((0, -0.12, rail_z), (STAND_LENGTH, 0.06, 0.06), 0.015, "metal")
    rail.bevel_box((0, -0.12, FRONT_WALL + 0.9 + (RAIL_HEIGHT - 0.9) / 2),
                   (STAND_LENGTH, 0.035, 0.035), 0.01, "metal")
    for k in range(13):
        x = -STAND_LENGTH / 2 + 0.2 + k * (STAND_LENGTH - 0.4) / 12
        rail.box((x, -0.12, FRONT_WALL + 0.9 + (RAIL_HEIGHT - 0.9) / 2),
                 (0.05, 0.05, RAIL_HEIGHT - 0.9), "metal", skip=("top", "bottom"))
    finish(rail, "grandstand_rail", mats, root)

    seats = MeshBuilder()
    blocks = []
    edges = [-hl + 0.3, AISLES[0] - AISLE_WIDTH / 2, AISLES[0] + AISLE_WIDTH / 2,
             AISLES[1] - AISLE_WIDTH / 2, AISLES[1] + AISLE_WIDTH / 2, hl - 0.3]
    for b in range(3):
        blocks.append((edges[2 * b], edges[2 * b + 1]))
    for k in range(STAND_ROWS):
        y = -FRONT_STEP - k * ROW_DEPTH
        z = FRONT_WALL + (k + 1) * ROW_RISE  # top of this row's tread
        for b, (x0, x1) in enumerate(blocks):
            # Every fifth row and the middle block's centre rows in the second colour.
            mat = "seat_alt" if (k % 5 == 4) else "seat"
            length = x1 - x0
            cx = (x0 + x1) / 2
            # Seat pan (46 cm off the tread, front edge rounded by a chamfer) and a
            # slightly reclined back; the supports are hidden by the pan.
            pan = [(y - 0.6, z + 0.40), (y - 0.16, z + 0.40), (y - 0.1, z + 0.43),
                   (y - 0.12, z + 0.47), (y - 0.6, z + 0.47)]
            seats.prism(pan, cx - length / 2, cx + length / 2, mat)
            back = [(y - 0.66, z + 0.40), (y - 0.6, z + 0.40), (y - 0.55, z + 0.84),
                    (y - 0.61, z + 0.85)]
            seats.prism(back, cx - length / 2, cx + length / 2, mat)
            empty(f"seats_r{k:02d}_b{b}", root, (cx, y - 0.3, z + 0.455))
            root.children[-1].scale = (length, 1, 1)
    finish(seats, "grandstand_seats", mats, root)

    stairs = MeshBuilder()
    for ax in AISLES:
        for k in range(STAND_ROWS):
            y = -FRONT_STEP - k * ROW_DEPTH
            z = FRONT_WALL + (k + 1) * ROW_RISE
            stairs.box((ax, y - ROW_DEPTH * 0.75, z + ROW_RISE * 0.25),
                       (AISLE_WIDTH, ROW_DEPTH / 2, ROW_RISE / 2), "concrete_dark", skip=("bottom",))
        # Handrails along both sides of the aisle.
        run = STAND_ROWS * ROW_DEPTH
        rise = STAND_ROWS * ROW_RISE
        angle = math.atan2(rise, run)
        for side in (-1, 1):
            m = translate(ax + side * AISLE_WIDTH / 2, -FRONT_STEP - run / 2,
                          FRONT_WALL + rise / 2 + 0.9) @ rot_x(-angle)
            stairs.box((0, 0, 0), (0.05, math.hypot(run, rise), 0.05), "metal", m)
    finish(stairs, "grandstand_stairs", mats, root)

    roof = MeshBuilder()
    roof_back = top_z + 3.4
    roof_front = top_z + 2.2
    roof_depth = abs(back_y) - 1.5
    angle = math.atan2(roof_back - roof_front, roof_depth)
    m = translate(0, back_y + roof_depth / 2, (roof_back + roof_front) / 2) @ rot_x(-angle)
    # A thin cantilever roof (18 cm sheet) with chamfered edges.
    roof.bevel_box((0, 0, 0), (STAND_LENGTH + 0.4, roof_depth + 0.6, 0.18), 0.05, "roof",
                   m, cap_mat="roof_under")
    # Fascia along the front edge of the roof, chamfered top and bottom.
    roof.bevel_box((0, back_y + roof_depth + 0.25, roof_front - 0.2),
                   (STAND_LENGTH + 0.4, 0.15, 0.55), 0.04, "building_accent")
    # Slim rear columns under the roof.
    for x in (-hl + 1, 0.0, hl - 1):
        roof.box((x, back_y - 0.1, (wall_top + roof_back) / 2), (0.3, 0.3, roof_back - wall_top + 0.4),
                 "metal_dark")
    finish(roof, "grandstand_roof", mats, root)
    return root


def press_box(mats):
    """Glazed press box on top of the main grandstand, glass to the track (+Y)."""
    root = empty("press_box")
    mb = MeshBuilder()
    length, depth, height = 24.0, 5.0, 3.6
    mb.bevel_box((0, -depth / 2, 0.3), (length, depth, 0.6), 0.08, "building_trim")
    mb.box((0, -depth / 2 - 0.4, 0.6 + height / 2), (length, depth - 0.8, height),
           {"left": "glass", "*": "building_wall"})
    # Slim mullions across the glass front (10 cm, a real curtain-wall profile).
    for k in range(13):
        x = -length / 2 + k * length / 12
        mb.box((x, -0.38, 0.6 + height / 2), (0.1, 0.08, height), "building_trim",
               skip=("top", "bottom"))
    # Roof slab with a chamfered edge and an accent fascia band on the front.
    mb.bevel_box((0, -depth / 2, 0.6 + height + 0.2), (length + 0.6, depth + 0.6, 0.4), 0.1,
                 "roof")
    mb.bevel_box((0, 0.08, 0.6 + height + 0.2), (length + 0.6, 0.12, 0.44), 0.04,
                 "building_accent")
    # Antenna mast and two small dishes on the roof.
    mb.cylinder(0.06, 0.6 + height + 0.4, 0.6 + height + 4.4, 6, "metal",
                translate(length / 2 - 2, -depth / 2, 0) @ rot_x(math.pi / 2), radius1=0.04)
    for x in (-6.0, -3.0):
        dish = translate(x, -depth / 2, 0.6 + height + 1.1) @ rot_x(math.radians(-60))
        mb.cylinder(0.6, 0.0, 0.15, 10, "metal", dish, radius1=0.15)
    finish(mb, "press_box_body", mats, root)
    return root


def crowd_person(mats):
    """A seated spectator facing +Y: torso and legs (shirt colour) plus a head."""
    root = empty("crowd_person")
    body = MeshBuilder()
    body.bevel_box((0, 0, 0.32), (0.24, 0.4, 0.46), 0.06, "shirt", rot_z(math.pi / 2))
    body.box((0, 0.17, 0.1), (0.34, 0.34, 0.14), "shirt")
    finish(body, "crowd_person_body", mats, root)
    head = MeshBuilder()
    r = 0.11
    c = (0, 0.0, 0.67)
    pts = [(r, 0, 0), (0, r, 0), (-r, 0, 0), (0, -r, 0)]
    top = (c[0], c[1], c[2] + r * 1.15)
    bottom = (c[0], c[1], c[2] - r)
    for i in range(4):
        a = tuple(c[k] + pts[i][k] for k in range(3))
        b = tuple(c[k] + pts[(i + 1) % 4][k] for k in range(3))
        head.poly([a, b, top], "skin")
        head.poly([b, a, bottom], "skin")
    finish(head, "crowd_person_head", mats, root)
    return root


def light_tower(mats):
    """Floodlight mast: tapered round pole on a chamfered footing, a lamp frame tilted
    down towards the track (+Y) and a service platform under it."""
    root = empty("light_tower")
    mb = MeshBuilder()
    height = 32.0
    mb.bevel_box((0, 0, 0), (1.0, 1.8, 1.8), 0.15, "concrete", translate(0, 0, 0.5) @ rot_y(-math.pi / 2))
    mb.cylinder(0.45, 1.0, height, 8, "metal", rot_x(math.pi / 2), radius1=0.26)
    # Lamp frame facing the track (+Y), tilted down towards it.
    frame = translate(0, 0.6, height + 1.2) @ rot_x(math.radians(-25))
    mb.bevel_box((0, 0, 0), (6.4, 0.3, 3.0), 0.08, "metal_dark", frame)
    for row in range(3):
        for col in range(5):
            lamp = frame @ translate(-2.4 + col * 1.2, 0.2, -0.9 + row * 0.9)
            mb.box((0, 0, 0), (0.9, 0.12, 0.6), {"left": "lamp", "*": "metal_dark"}, lamp,
                   skip=("right",))
    # Service platform with a thin guard rail.
    mb.bevel_box((0, 0, height - 0.4), (2.6, 2.6, 0.15), 0.03, "metal_dark")
    for y in (-1.25, 1.25):
        mb.box((0, y, height + 0.35), (2.6, 0.05, 0.05), "metal")
    finish(mb, "light_tower_body", mats, root)
    return root


def garage_block(mats):
    """Team garages: six roll-up doors on the front (+Y), a chamfered parapet and an
    accent band over the doors."""
    root = empty("garage_block")
    mb = MeshBuilder()
    length, depth, height = 36.0, 12.0, 5.5
    mb.box((0, -depth / 2, height / 2), (length, depth, height), "building_wall",
           skip=("bottom",))
    mb.bevel_box((0, -depth / 2, height + 0.3), (length + 0.4, depth + 0.4, 0.6), 0.12,
                 "building_trim")
    mb.bevel_box((0, 0.12, height - 0.6), (length, 0.25, 0.8), 0.05, "building_accent")
    bay = length / 6
    for k in range(6):
        x = -length / 2 + bay * (k + 0.5)
        mb.box((x, 0.02, 1.9), (bay - 1.2, 0.08, 3.8), "door", skip=("bottom", "right"))
        for j in range(1, 6):
            mb.box((x, 0.07, j * 0.63), (bay - 1.3, 0.04, 0.04), "metal_dark",
                   skip=("bottom", "right", "front", "back"))
        mb.bevel_box((0, 0, 0), (height, 0.3, 0.4), 0.05, "building_trim",
                     translate(x - bay / 2, 0.15, height / 2) @ rot_y(-math.pi / 2))
    for k in range(4):
        mb.box((-length / 2 - 0.02, -2 - k * 2.6, 3.4), (0.08, 1.4, 1.0), "glass")
        mb.box((length / 2 + 0.02, -2 - k * 2.6, 3.4), (0.08, 1.4, 1.0), "glass")
    finish(mb, "garage_block_body", mats, root)
    return root


def pit_stall(mats):
    """Three open pit garages, 12 m long, open to the front (+Y): a thin roof slab with a
    chamfered fascia, an awning on slim brackets, and the crews' toolboxes inside."""
    root = empty("pit_stall")
    mb = MeshBuilder()
    length, depth, height = 12.0, 7.0, 4.0
    mb.box((0, -depth, height / 2), (length, 0.3, height), "building_wall", skip=("bottom",))
    mb.box((0, -depth / 2, height + 0.12), (length, depth, 0.24),
           {"bottom": "roof_under", "*": "roof"})
    mb.bevel_box((0, 0.05, height - 0.25), (length, 0.15, 0.7), 0.04, "building_accent")
    for k in range(4):
        x = -length / 2 + k * length / 3
        mb.box((x, -depth / 2, height / 2), (0.2, depth, height), "building_wall",
               skip=("bottom",))
    # Awning: a thin sheet on four slim brackets, sloping down to the front.
    awning = translate(0, 0.9, height - 0.15) @ rot_x(math.radians(-8))
    mb.bevel_box((0, 0, 0), (length, 1.6, 0.08), 0.02, "awning", awning)
    for k in range(4):
        x = -length / 2 + 0.3 + k * (length - 0.6) / 3
        mb.box((x, 0.85, height - 0.32), (0.05, 1.5, 0.05), "metal_dark")
    for k in range(3):
        x = -length / 2 + (k + 0.5) * length / 3
        mb.bevel_box((x - 1.0, -depth + 0.6, 0.55), (1.2, 0.6, 1.1), 0.05, "toolbox")
        mb.bevel_box((x + 1.2, -depth + 0.5, 0.9), (0.9, 0.5, 1.8), 0.04, "metal_dark")
        mb.box((x, -depth / 2, 0.01), (3.6, depth - 0.2, 0.02), "concrete_dark",
               skip=("bottom",))
    finish(mb, "pit_stall_body", mats, root)
    return root


def media_centre(mats):
    """Two-storey media centre: ribbon windows, chamfered floor slabs, a roof plant room,
    a satellite dish and an outside stair."""
    root = empty("media_centre")
    mb = MeshBuilder()
    length, depth = 22.0, 14.0
    for floor in range(2):
        z = floor * 4.0
        mb.box((0, -depth / 2, z + 1.6), (length, depth, 3.2), "building_wall",
               skip=("bottom",) if floor == 0 else ())
        mb.box((0, -depth / 2, z + 1.9), (length + 0.1, depth + 0.1, 1.5), "glass",
               skip=("top", "bottom"))
        mb.bevel_box((0, -depth / 2, z + 3.6), (length + 0.6, depth + 0.6, 0.8), 0.12,
                     "building_trim")
    mb.bevel_box((0, -depth / 2, 8.6), (length - 4, depth - 4, 1.2), 0.1, "building_wall")
    mb.bevel_box((0, 0.45, 6.5), (8.0, 0.2, 1.4), 0.04, "building_accent")
    dish = translate(5.0, -depth / 2, 9.8) @ rot_x(math.radians(-55))
    mb.cylinder(1.6, 0.0, 0.4, 14, "roof", dish, radius1=0.3)
    mb.cylinder(0.12, 9.2, 9.8, 6, "metal", translate(5.0, -depth / 2, 0) @ rot_x(math.pi / 2))
    mb.cylinder(0.06, 9.2, 15.0, 6, "metal",
                translate(-7.0, -depth / 2, 0) @ rot_x(math.pi / 2), radius1=0.04)
    # Outside stair up to the first floor on the left end.
    prof = [(0.0, 0.0), (4.0, 0.0)]
    steps = 10
    for k in range(steps):
        prof += [(4.0 - k * 0.4, (k + 1) * 0.4), (4.0 - (k + 1) * 0.4, (k + 1) * 0.4)]
    prof = [(y - depth + 2.0, z) for y, z in prof]
    mb.prism(prof, -length / 2 - 1.6, -length / 2 - 0.2, "concrete")
    finish(mb, "media_centre_body", mats, root)
    return root


def team_truck(mats):
    """Transporter: cab and trailer along +X (front), tinted per truck by the client."""
    root = empty("team_truck")
    mb = MeshBuilder()
    w = 2.5
    mb.bevel_box((-1.5, 0, 2.35), (13.6, w, 3.5), 0.15, "truck_body")
    mb.box((-1.5, 0, 0.5), (13.0, w - 0.2, 0.4), "truck_trim")
    mb.bevel_box((6.6, 0, 1.9), (2.4, w, 2.6), 0.25, "truck_body")
    mb.box((7.81, 0, 2.5), (0.04, w - 0.4, 1.0), "glass")
    mb.box((6.8, w / 2 + 0.01, 2.5), (1.2, 0.04, 0.8), "glass")
    mb.box((6.8, -w / 2 - 0.01, 2.5), (1.2, 0.04, 0.8), "glass")
    mb.box((7.82, 0, 1.0), (0.06, w - 0.3, 0.5), "truck_trim")
    mb.box((-1.5, w / 2 + 0.01, 2.6), (11.0, 0.04, 0.9), "building_accent")
    mb.box((-1.5, -w / 2 - 0.01, 2.6), (11.0, 0.04, 0.9), "building_accent")
    for x in (7.0, 4.6, -5.4, -6.8, -8.2):
        for side in (1, -1):
            mb.cylinder(0.5, side * 0.9, side * 1.25, 10, "tyre", translate(x, 0, 0.5))
    finish(mb, "team_truck_body", mats, root)
    return root


def gantry(mats, track):
    """Start/finish gantry over the line: inner leg in the infield (+Y), outer leg
    behind the wall (-Y). A box truss of chamfered chords carries a chamfered sign
    housing (the sign faces both ways along the track, UVs 0..1) and a row of start
    lights under it on both faces."""
    root = empty("gantry")
    mb = MeshBuilder()
    hw = track["halfWidth"]
    inner_y = hw + 8.0
    outer_y = -(hw + 1.6)
    deck = 8.0
    depth = 2.0  # truss height
    span = inner_y - outer_y
    mid = (inner_y + outer_y) / 2
    up = rot_y(-math.pi / 2)  # bevel_box runs along X: turn it to run up Z
    along = rot_z(math.pi / 2)  # ... or along Y
    leg_h = deck + depth + 0.3
    for y in (inner_y, outer_y):
        mb.bevel_box((0, 0, 0), (0.7, 1.5, 1.5), 0.12, "concrete", translate(0, y, 0.35) @ up)
        # Two slender legs per side, braced, rather than one heavy post.
        for x in (-0.45, 0.45):
            mb.bevel_box((0, 0, 0), (leg_h, 0.32, 0.32), 0.07, "metal",
                         translate(x, y, 0.7 + leg_h / 2 - 0.35) @ up)
        for k in range(4):
            z = 1.8 + k * 2.0
            mb.bevel_box((0, 0, 0), (0.9, 0.1, 0.1), 0.02, "metal_dark", translate(0, y, z))
    # Four chords at the corners of the truss.
    for x in (-0.45, 0.45):
        for z in (deck, deck + depth):
            mb.bevel_box((0, 0, 0), (span + 0.6, 0.18, 0.18), 0.04, "metal_dark",
                         translate(x, mid, z) @ along)
    # Diagonals on both faces and the top, and verticals at each panel point.
    n = 12
    for face in (-0.45, 0.45):
        for k in range(n):
            y0 = outer_y + k * span / n
            y1 = y0 + span / n
            zz = (deck, deck + depth) if k % 2 == 0 else (deck + depth, deck)
            ang = math.atan2(zz[1] - zz[0], y1 - y0)
            m = translate(face, (y0 + y1) / 2, deck + depth / 2) @ rot_x(ang)
            mb.box((0, 0, 0), (0.07, math.hypot(span / n, depth), 0.07), "metal", m)
    for k in range(n + 1):
        y = outer_y + k * span / n
        mb.box((0, y, deck + depth), (0.9, 0.07, 0.07), "metal")
    # Sign housing over the racing surface and its two faces.
    sh = 1.5
    sy0, sy1 = -hw + 1.0, hw - 1.0
    sz = deck + 0.15
    mb.bevel_box((0, 0, 0), (sy1 - sy0 + 0.3, 0.7, sh + 0.24), 0.08, "building_trim",
                 translate(0, (sy0 + sy1) / 2, sz + sh / 2) @ along)
    for xf, order in ((-0.36, (1, 0)), (0.36, (0, 1))):
        pts = [(xf, sy1, sz), (xf, sy0, sz), (xf, sy0, sz + sh), (xf, sy1, sz + sh)]
        if order == (0, 1):
            pts = [pts[1], pts[0], pts[3], pts[2]]
        mb.quad_uv(pts, "sign_gantry")
    # Start lights: a slim box under the sign with five lamps on each face.
    lz = sz - 0.42
    mb.bevel_box((0, 0, 0), (3.2, 0.5, 0.56), 0.06, "building_trim",
                 translate(0, 0, lz) @ along)
    for k in range(5):
        y = -1.2 + k * 0.6
        for xf in (-0.26, 0.26):
            mb.cylinder(0.17, 0, 0.03 if xf > 0 else -0.03, 10, "start_light",
                        translate(xf, y, lz) @ rot_z(math.pi / 2))
    # Flag stand: a platform on the outer leg, facing the track.
    mb.bevel_box((0, outer_y + 1.3, 5.0), (2.4, 1.8, 0.15), 0.03, "metal_dark")
    for x in (-1.15, 1.15):
        mb.box((x, outer_y + 1.3, 5.55), (0.06, 1.8, 0.06), "metal")
    mb.box((0, outer_y + 2.18, 5.55), (2.4, 0.06, 0.06), "metal")
    finish(mb, "gantry_body", mats, root)
    return root


def timing_pylon(mats):
    """Scoreboard tower with a tall display on both broad faces (+Y and -Y): a chamfered
    shaft on a chamfered footing, with an accent cap."""
    root = empty("timing_pylon")
    mb = MeshBuilder()
    width, depth, height = 3.4, 1.6, 20.0
    mb.bevel_box((0, 0, 0), (2.0, depth + 1.2, width + 1.2), 0.15, "concrete",
                 translate(0, 0, 1.0) @ rot_y(-math.pi / 2))
    mb.bevel_box((0, 0, 0), (height - 2.0, depth, width), 0.12, "building_trim",
                 translate(0, 0, height / 2 + 1.0) @ rot_y(-math.pi / 2))
    mb.bevel_box((0, 0, 0), (1.0, depth + 0.6, width + 0.6), 0.12, "building_accent",
                 translate(0, 0, height + 0.5) @ rot_y(-math.pi / 2))
    z0, z1 = 3.0, height - 0.6
    x0, x1 = -width / 2 + 0.25, width / 2 - 0.25
    yf = depth / 2 + 0.01
    mb.quad_uv([(x1, yf, z0), (x0, yf, z0), (x0, yf, z1), (x1, yf, z1)], "pylon_face")
    mb.quad_uv([(x0, -yf, z0), (x1, -yf, z0), (x1, -yf, z1), (x0, -yf, z1)], "pylon_face")
    finish(mb, "timing_pylon_body", mats, root)
    return root


def billboard(mats):
    """Trackside billboard: a 12 x 3.6 m panel in a chamfered frame on two slim legs."""
    root = empty("billboard")
    mb = MeshBuilder()
    length, height, bottom = 12.0, 3.6, 2.4
    for x in (-length / 2 + 1.5, length / 2 - 1.5):
        mb.bevel_box((0, 0, 0), (bottom + height, 0.22, 0.22), 0.04, "metal_dark",
                     translate(x, -0.3, (bottom + height) / 2) @ rot_y(-math.pi / 2))
    mb.bevel_box((0, -0.15, bottom + height / 2), (length + 0.3, 0.2, height + 0.3), 0.06,
                 "billboard_back")
    yf = -0.04
    mb.quad_uv([(length / 2, yf, bottom), (-length / 2, yf, bottom),
                (-length / 2, yf, bottom + height), (length / 2, yf, bottom + height)],
               "billboard_face")
    finish(mb, "billboard_body", mats, root)
    return root


def flag_pole(mats):
    root = empty("flag_pole")
    pole = MeshBuilder()
    pole.cylinder(0.07, 0.0, 9.0, 6, "metal", rot_x(math.pi / 2), radius1=0.05)
    pole.cylinder(0.12, 9.0, 9.15, 6, "metal", rot_x(math.pi / 2))
    finish(pole, "flag_pole_pole", mats, root)
    flag = MeshBuilder()
    cols, length, height = 6, 1.9, 1.2
    top = 8.9
    prev = None
    for c in range(cols + 1):
        x = 0.08 + length * c / cols
        y = 0.12 * math.sin(c / cols * math.pi * 1.5) * (c / cols)
        col = (flag.vert((x, y, top - height)), flag.vert((x, y, top)))
        if prev:
            flag.face((prev[0], col[0], col[1], prev[1]), "flag")
            flag.face((prev[1], col[1], col[0], prev[0]), "flag")
        prev = col
    finish(flag, "flag_pole_flag", mats, root)
    return root


def blob(mb, centre, radius, squash, mat, rng, detail=1):
    """A lumpy low-poly ball (subdivided octahedron with seeded noise)."""
    verts = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
    faces = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5),
             (0, 3, 5)]
    for _ in range(detail):
        cache = {}
        new_faces = []

        def mid(a, b, cache=cache):
            key = (min(a, b), max(a, b))
            if key not in cache:
                p = [(verts[a][k] + verts[b][k]) / 2 for k in range(3)]
                n = math.sqrt(sum(v * v for v in p))
                verts.append(tuple(v / n for v in p))
                cache[key] = len(verts) - 1
            return cache[key]

        for a, b, c in faces:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            new_faces += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
        faces = new_faces
    scale = [radius * (0.85 + 0.3 * rng.random()) for _ in verts]
    ids = [mb.vert((centre[0] + v[0] * s, centre[1] + v[1] * s, centre[2] + v[2] * s * squash))
           for v, s in zip(verts, scale, strict=True)]
    for a, b, c in faces:
        mb.face((ids[a], ids[b], ids[c]), mat)


def tree_conifer(mats):
    root = empty("tree_conifer")
    mb = MeshBuilder()
    mb.cylinder(0.3, 0.0, 2.2, 6, "trunk", rot_x(math.pi / 2), caps=False)
    for k, (r, z0, h) in enumerate(((3.2, 1.6, 4.6), (2.5, 4.2, 4.0), (1.7, 6.6, 3.6))):
        mb.cylinder(r, z0, z0 + h, 7, "leaves" if k % 2 == 0 else "leaves_light",
                    rot_x(math.pi / 2), radius1=0.05)
    finish(mb, "tree_conifer_body", mats, root)
    return root


def tree_broadleaf(mats):
    root = empty("tree_broadleaf")
    mb = MeshBuilder()
    rng = random.Random(7)
    mb.cylinder(0.35, 0.0, 3.4, 6, "trunk", rot_x(math.pi / 2), caps=False, radius1=0.25)
    blob(mb, (0, 0, 5.4), 3.2, 0.85, "leaves_light", rng)
    blob(mb, (1.2, 0.6, 4.6), 1.9, 0.9, "leaves", rng)
    finish(mb, "tree_broadleaf_body", mats, root)
    return root


def bush(mats):
    root = empty("bush")
    mb = MeshBuilder()
    rng = random.Random(11)
    blob(mb, (0, 0, 0.55), 1.1, 0.6, "bush", rng)
    finish(mb, "bush_body", mats, root)
    return root


def fence_post(mats):
    """Catch-fence post standing on the wall cap; the top leans towards the track (+Y)."""
    root = empty("fence_post")
    mb = MeshBuilder()
    mb.box((0, 0, 1.8), (0.12, 0.12, 3.6), "metal")
    lean = translate(0, 0, 3.6) @ rot_x(math.radians(-35)) @ translate(0, 0, 0.45)
    mb.box((0, 0, 0), (0.1, 0.1, 0.9), "metal", lean)
    finish(mb, "fence_post_body", mats, root)
    return root


def footbridge(mats, track):
    """Pedestrian bridge over the track with stair towers at both ends. The span runs
    along Y; the sign band on both faces is readable from cars in either direction."""
    root = empty("footbridge")
    mb = MeshBuilder()
    hw = track["halfWidth"]
    y0, y1 = -(hw + 6.0), hw + 12.0
    deck = 7.6
    width = 3.0
    span = y1 - y0
    mid = (y0 + y1) / 2
    along = rot_z(math.pi / 2)
    for y in (y0 - 2.0, y1 + 2.0):
        mb.bevel_box((0, 0, 0), (deck + 3.2, 4.0, 4.0), 0.15, "building_wall",
                     translate(0, y, (deck + 3.2) / 2) @ rot_y(-math.pi / 2))
        mb.bevel_box((0, y, deck + 3.4), (4.4, 4.4, 0.4), 0.1, "building_trim")
        mb.box((2.01, y, deck - 2.0), (0.04, 1.6, 1.0), "glass")
        mb.box((-2.01, y, deck - 2.0), (0.04, 1.6, 1.0), "glass")
    mb.bevel_box((0, 0, 0), (span, width, 0.5), 0.08, "concrete_dark",
                 translate(0, mid, deck) @ along)
    mb.bevel_box((0, 0, 0), (span, width + 0.2, 0.2), 0.05, "roof",
                 translate(0, mid, deck + 2.9) @ along)
    for xf in (-width / 2, width / 2):
        mb.bevel_box((0, 0, 0), (span, 0.12, 1.3), 0.03, "building_accent",
                     translate(xf, mid, deck + 0.9) @ along)
        for k in range(9):
            y = y0 + k * span / 8
            mb.box((xf, y, deck + 1.6), (0.12, 0.15, 2.6), "metal_dark", skip=("bottom",))
    # Sign bands facing both ways along the track.
    sy0, sy1 = -hw + 1.0, hw - 1.0
    for xf in (width / 2 + 0.07, -width / 2 - 0.07):
        pts = [(xf, sy0, deck + 0.3), (xf, sy1, deck + 0.3), (xf, sy1, deck + 1.5),
               (xf, sy0, deck + 1.5)]
        if xf < 0:
            pts = [pts[1], pts[0], pts[3], pts[2]]
        mb.quad_uv(pts, "billboard_face")
    finish(mb, "footbridge_body", mats, root)
    return root


def build(params):
    mats = materials()
    track = params["track"]
    roots = [
        grandstand(mats), press_box(mats), crowd_person(mats), light_tower(mats),
        garage_block(mats), pit_stall(mats), media_centre(mats), team_truck(mats),
        gantry(mats, track), timing_pylon(mats), billboard(mats), flag_pole(mats),
        tree_conifer(mats), tree_broadleaf(mats), bush(mats), fence_post(mats),
        footbridge(mats, track),
    ]
    return {root.name: count_triangles(root) for root in roots}


__all__ = ["build", "rot_y"]

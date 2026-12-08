"""Shared helpers for the model generators: materials, a small mesh builder and export.

Everything is built from code with Blender's data API (no operators except the glTF
export), so a run is deterministic: the same script and Blender version give the same
bytes. Blender axes: X forward (along the car or the track), Y left, Z up. The glTF
exporter turns this into Three.js axes (X forward, Y up, Z right).
"""

import math

import bpy  # isort: skip - bpy must load before bmesh and mathutils
import bmesh
from mathutils import Matrix, Vector

TAU = math.tau


def reset_scene():
    """Starts from an empty file so nothing from an earlier model leaks into the next."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for collection in (bpy.data.meshes, bpy.data.materials, bpy.data.objects):
        for item in list(collection):
            collection.remove(item)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(value):
    """0xRRGGBB (sRGB, as in the client palette) to linear RGB, as glTF stores colours."""
    return tuple(srgb_to_linear(((value >> s) & 0xFF) / 255) for s in (16, 8, 0))


class Materials:
    """Named PBR materials. Names are part of the contract with the client (livery,
    brake lights, decals), so they are listed in each generator's docstring."""

    def __init__(self):
        self.by_name = {}

    def add(self, name, colour, roughness=0.7, metallic=0.0, emissive=None, strength=1.0):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = True  # exported as single-sided
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*hex_rgb(colour), 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emissive is not None:
            bsdf.inputs["Emission Color"].default_value = (*hex_rgb(emissive), 1.0)
            bsdf.inputs["Emission Strength"].default_value = strength
        self.by_name[name] = mat
        return mat

    def __getitem__(self, name):
        return self.by_name[name]


def rot_z(angle):
    return Matrix.Rotation(angle, 4, "Z")


def rot_y(angle):
    return Matrix.Rotation(angle, 4, "Y")


def rot_x(angle):
    return Matrix.Rotation(angle, 4, "X")


def translate(x, y, z):
    return Matrix.Translation((x, y, z))


IDENTITY = Matrix.Identity(4)


class MeshBuilder:
    """Collects vertices and faces (each with a material name and optional UVs)."""

    def __init__(self):
        self.verts = []
        self.faces = []
        self.face_mats = []
        self.face_uvs = []

    def vert(self, p, m=IDENTITY):
        v = m @ Vector(p)
        self.verts.append((round(v.x, 5), round(v.y, 5), round(v.z, 5)))
        return len(self.verts) - 1

    def face(self, indices, mat, uvs=None):
        self.faces.append(tuple(indices))
        self.face_mats.append(mat)
        self.face_uvs.append(uvs)

    def poly(self, points, mat, m=IDENTITY, uvs=None):
        """A face from points listed counter-clockwise seen from the visible side."""
        self.face([self.vert(p, m) for p in points], mat, uvs)

    def quad_uv(self, points, mat, m=IDENTITY):
        """A quad mapped to the full 0..1 UV square (decals, signs)."""
        self.poly(points, mat, m, [(0, 0), (1, 0), (1, 1), (0, 1)])

    def box(self, centre, size, mat, m=IDENTITY, skip=()):
        """Axis-aligned box (then transformed by m). `skip` names faces to leave out:
        'top', 'bottom', 'front' (+X), 'back' (-X), 'left' (+Y), 'right' (-Y)."""
        cx, cy, cz = centre
        hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
        c = [
            (cx + sx * hx, cy + sy * hy, cz + sz * hz)
            for sz in (-1, 1)
            for sy in (-1, 1)
            for sx in (-1, 1)
        ]
        # c index = (sz>0)*4 + (sy>0)*2 + (sx>0)
        sides = {
            "bottom": (0, 2, 3, 1),
            "top": (4, 5, 7, 6),
            "front": (1, 3, 7, 5),
            "back": (0, 4, 6, 2),
            "left": (2, 6, 7, 3),
            "right": (0, 1, 5, 4),
        }
        mats = mat if isinstance(mat, dict) else {}
        for name, idx in sides.items():
            if name in skip:
                continue
            self.poly([c[i] for i in idx], mats.get(name, mats.get("*", mat)), m)

    def prism(self, profile, x0, x1, mat, m=IDENTITY, caps=True, cap_mat=None):
        """Extrudes a 2D profile (y, z), counter-clockwise seen from +X, from x0 to x1."""
        n = len(profile)
        a = [self.vert((x0, y, z), m) for y, z in profile]
        b = [self.vert((x1, y, z), m) for y, z in profile]
        for i in range(n):
            j = (i + 1) % n
            self.face((a[i], a[j], b[j], b[i]), mat)
        if caps:
            self.face(tuple(b), cap_mat or mat)
            self.face(tuple(reversed(a)), cap_mat or mat)

    def bevel_box(self, centre, size, bevel, mat, m=IDENTITY, cap_mat=None):
        """Box with its four edges along X chamfered by `bevel`."""
        cx, cy, cz = centre
        hy, hz = size[1] / 2, size[2] / 2
        b = min(bevel, hy * 0.9, hz * 0.9)
        prof = [
            (cy - hy + b, cz - hz),
            (cy + hy - b, cz - hz),
            (cy + hy, cz - hz + b),
            (cy + hy, cz + hz - b),
            (cy + hy - b, cz + hz),
            (cy - hy + b, cz + hz),
            (cy - hy, cz + hz - b),
            (cy - hy, cz - hz + b),
        ]
        self.prism(prof, cx - size[0] / 2, cx + size[0] / 2, mat, m, cap_mat=cap_mat)

    def cylinder(self, radius, y0, y1, segments, mat, m=IDENTITY, caps=True, cap_mat=None,
                 radius1=None):
        """Cylinder (or cone frustum) along the Y axis from y0 to y1, centred on Y."""
        r1 = radius if radius1 is None else radius1
        ring0 = []
        ring1 = []
        for i in range(segments):
            a = TAU * i / segments
            ring0.append(self.vert((radius * math.cos(a), y0, radius * math.sin(a)), m))
            ring1.append(self.vert((r1 * math.cos(a), y1, r1 * math.sin(a)), m))
        for i in range(segments):
            j = (i + 1) % segments
            self.face((ring0[i], ring1[i], ring1[j], ring0[j]), mat)
        if caps:
            self.face(tuple(reversed(ring1)), cap_mat or mat)
            self.face(tuple(ring0), cap_mat or mat)

    def lathe(self, profile, segments, mats, m=IDENTITY, close_ends=False):
        """Revolves a profile of (radius, y) points around the Y axis. `mats` is one
        material per profile edge. Faces point outwards when the profile runs from
        -Y to +Y along the outside."""
        rings = []
        for r, y in profile:
            ring = []
            for i in range(segments):
                a = TAU * i / segments
                ring.append(self.vert((r * math.cos(a), y, r * math.sin(a)), m))
            rings.append(ring)
        for k in range(len(rings) - 1):
            for i in range(segments):
                j = (i + 1) % segments
                self.face((rings[k][i], rings[k + 1][i], rings[k + 1][j], rings[k][j]), mats[k])
        if close_ends:
            self.face(tuple(rings[0]), mats[0])
            self.face(tuple(reversed(rings[-1])), mats[-1])

    def loft(self, sections, mat_fn, closed_profile=False, cap_start=None, cap_end=None):
        """Joins cross-sections (lists of 3D points with the same count) with quads.
        Sections run towards +X; each profile is counter-clockwise seen from +X (as for
        `prism`), so faces point outwards. mat_fn(section_index, point_index) gives the material of the quad between
        section i..i+1 and point j..j+1, or None to leave a hole."""
        rings = [[self.vert(p) for p in sec] for sec in sections]
        n = len(sections[0])
        last = n if closed_profile else n - 1
        for i in range(len(rings) - 1):
            for j in range(last):
                k = (j + 1) % n
                mat = mat_fn(i, j)
                if mat is None:
                    continue
                self.face((rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]), mat)
        if cap_start:
            self.face(tuple(reversed(rings[0])), cap_start)
        if cap_end:
            self.face(tuple(rings[-1]), cap_end)

    @property
    def triangles(self):
        return sum(len(f) - 2 for f in self.faces)

    def build(self, name, materials, parent=None, smooth_angle=None, location=(0, 0, 0),
              rotation=(0, 0, 0), mesh=None):
        """Makes the Blender object. smooth_angle (degrees) smooths faces but keeps edges
        sharper than the angle crisp ("lightly smoothed"); None = flat shading."""
        if mesh is None:
            mesh = self.to_mesh(name, materials, smooth_angle)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = parent
        obj.location = location
        obj.rotation_euler = rotation
        return obj

    def to_mesh(self, name, materials, smooth_angle=None):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        slots = []
        for mat in self.face_mats:
            if mat not in slots:
                slots.append(mat)
        for mat in slots:
            mesh.materials.append(materials[mat])
        for poly, mat in zip(mesh.polygons, self.face_mats, strict=True):
            poly.material_index = slots.index(mat)
        if any(uv is not None for uv in self.face_uvs):
            layer = mesh.uv_layers.new(name="UVMap")
            for poly, uvs in zip(mesh.polygons, self.face_uvs, strict=True):
                for k, loop in enumerate(poly.loop_indices):
                    layer.data[loop].uv = uvs[k] if uvs else (0.0, 0.0)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        if smooth_angle is not None:
            limit = math.radians(smooth_angle)
            for f in bm.faces:
                f.smooth = True
            for e in bm.edges:
                if len(e.link_faces) != 2 or e.calc_face_angle(0.0) > limit:
                    e.smooth = False
        bm.to_mesh(mesh)
        bm.free()
        return mesh


def empty(name, parent=None, location=(0, 0, 0), rotation=(0, 0, 0)):
    """A node with no mesh: a group, a pivot (wheels) or a marker the client reads."""
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.rotation_euler = rotation
    return obj


def count_triangles(root):
    """Triangles under a node, counting each object's mesh (instances count again)."""
    total = 0
    stack = [root]
    while stack:
        obj = stack.pop()
        if obj.type == "MESH":
            total += sum(len(p.vertices) - 2 for p in obj.data.polygons)
        stack.extend(obj.children)
    return total


def export_glb(path):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_vertex_color="NONE",
        export_attributes=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
        export_skins=False,
        export_morph=False,
    )

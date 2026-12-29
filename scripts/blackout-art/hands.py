"""Build the AR-08 first person glove rig. Run Blender -b -t 2 -P scripts/blackout-art/hands.py.

The measurements below describe the weapon's local frame in millimetres.
Our modeller uses Y up and the muzzle points down -Z. Convert at the Blender
boundary so the exported glTF can be placed directly into the receiver group.
"""
from math import cos, sin, pi, sqrt, copysign
from pathlib import Path

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import numpy as np


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/games/seoul-blackout/models/hands.glb"
OUT.parent.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
TAU = pi * 2


def xyz(v):
    return (v[0], -v[2], v[1])


def linear(rgb):
    return tuple(((c / 255 + 0.055) / 1.055) ** 2.4 for c in rgb)


# The shadows between stitched panels are baked into their vertex colours.
# Tints are shared across a woven fabric, a leather and a satin TPU material.
CORDURA = (85, 93, 83)
CUFF = (68, 73, 61)
TRIM = (42, 44, 44)
LEATHER = (82, 78, 69)
SUEDE = (100, 92, 76)
RUBBER = (42, 45, 46)
INSET = (21, 24, 25)
SEAM = (157, 144, 112)
STRIPE = (247, 122, 34)
SILVER = (190, 196, 180)


def tile(nodes, name, rgba, color=False):
    size = rgba.shape[0]
    img = bpy.data.images.new(name, width=size, height=size, alpha=False)
    if not color:
        img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(rgba.astype("f").ravel())
    img.pack()
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    return tex.outputs["Color"]


def mat(name, roughness, height=None, grain=None):
    m = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True
    m.use_backface_culling = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    # Store a single reusable tangent space normal tile per surface.
    # UVs use physical millimetres so the weave does not change size.
    if height is not None:

        def diff(ax):
            return np.roll(height, 1, ax) - np.roll(height, -1, ax)

        dx, dy = diff(1), diff(0)
        r = 0.5 / np.sqrt(1 + dx * dx + dy * dy)
        rgba = np.stack((0.5 + dx * r, 0.5 + dy * r, 0.5 + r, np.ones_like(r)), axis=2)
        normal = nodes.new("ShaderNodeNormalMap")
        links.new(tile(nodes, name + " relief", rgba), normal.inputs["Color"])
        links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
    if grain is not None:
        rgba = np.stack((grain, grain, grain, np.ones_like(grain)), axis=2)
        links.new(tile(nodes, name + " pigment", rgba, True), bsdf.inputs["Base Color"])
    return m


y, x = np.mgrid[0:128, 0:128]
rng = np.random.default_rng(702)
canvas = (
    0.20 * np.sin(TAU * (x - y) / 12.8) * np.sin(TAU * (x + y) / 12.8)
    + 0.088 * np.cos(TAU * x / 4)
    + 0.069 * rng.normal(size=x.shape)
)
nap = 0.102 * rng.normal(size=x.shape) + 0.045 * np.sin(TAU * (x + 2 * y) / 16)
grid = (np.minimum(x % 32, y % 32) < 3).astype("f")
fleck = rng.normal(size=x.shape) * 0.083 + 0.068 * np.sin(TAU * (x - y * 0.5) / 16)
materials = [
    mat("Rescue / ripstop", 0.73, canvas, np.clip(0.82 + canvas * 1.5 + fleck - 0.18 * grid, 0.27, 1)),
    mat("Rescue / goatskin", 0.62, nap, np.clip(0.85 + nap + fleck, 0.35, 1)),
    mat("Rescue / impact guard", 0.48),
]
FABRIC, HIDE, GUARD = range(len(materials))

vertices, faces, colors, uvs, skin, surface = [], [], [], [], [], []
joints = {}


def bone(name, origin, parent=None):
    joints[name] = (V(origin), parent)
    return name


def vert(position, rgb, uv, weight, shade=1):
    vertices.append(xyz(position))
    colors.append((*[min(1, v * shade) for v in linear(rgb)], 1))
    uvs.append(uv)
    skin.append(weight if isinstance(weight, dict) else {weight: 1.0})
    return len(vertices) - 1


def poly(indices, material):
    faces.append(indices)
    surface.append(material)


def strip(rows, material, caps=False):
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            poly([a[i], a[i + 1], b[i + 1], b[i]], material)
    if caps:
        poly(rows[0][-2::-1], material)
        poly(rows[-1][:-1], material)


def spow(x, p):
    return copysign(abs(x) ** p, x)


def sweep(path, width, rgb, material, weight, count=12, shape=0.9, warp=None, shade=None):
    """Sections measured along a centreline, each with two transverse radii.
    Transport cross sections through finger bends without twisting the seam.
    """
    centers = [V(v[:3]) for v in path]
    previous = V(width)
    length = 0
    rows = []
    repeat = max(1, round(TAU * max(*path[0][3:5], 9) / 26))
    for i, center in enumerate(centers):
        if i:
            length += (center - centers[i - 1]).length
        tangent = (centers[min(i + 1, len(centers) - 1)] - centers[max(0, i - 1)]).normalized()
        b = tangent.cross(previous).normalized()
        a = previous = b.cross(tangent).normalized()
        row = []
        rx, ry = path[i][3:5]
        for j in range(count + 1):
            t = j * TAU / count
            r = a * (spow(cos(t), shape) * rx) + b * (spow(sin(t), shape) * ry)
            p = center + r if not warp else warp(center, r, tangent, i, t)
            w = weight(i, t) if callable(weight) else weight
            occlusion = shade(i, t) if shade else 1
            tint = rgb(i, t) if callable(rgb) else rgb
            row.append(vert(p, tint, (repeat * j / count, length / 26), w, occlusion))
        rows.append(row)
    strip(rows, material, True)


def cord(path, r, rgb, weight, sides=5, material=HIDE):
    pts = [V(p) for p in path]
    width = (pts[1] - pts[0]).orthogonal().normalized()
    sweep([(*p, r, r) for p in pts], width, rgb, material, weight, sides, 1)


def topstitch(path, weight, spacing=4.9, r=0.52, rgb=SEAM):
    # Deliberate gaps between the thread loops keep the stitch legible.
    pts = [V(p) for p in path]
    for a, b in zip(pts, pts[1:]):
        n = max(round((a - b).length / spacing), 1)
        for i in range(n):
            cord([a.lerp(b, (i + 0.12) / n), a.lerp(b, (i + 0.78) / n)], r, rgb, weight, 4)


def panel(center, axis, normal, size, colour, weight, material=GUARD, radius=2.6):
    """A low, rounded moulding with rolled edges and a dark undercut."""
    origin = V(center)
    n = V(normal).normalized()
    v = n.cross(V(axis)).normalized()
    u = v.cross(n)
    halfw, halfh, thick = size[0] * 0.5, size[1] * 0.5, size[2]
    radius = min(radius, halfw - 0.01, halfh - 0.01)
    rows = []
    lip = min(radius * 0.71, thick * 0.46)
    for height, shrink, shade in ((0, 0, 0.55), (thick - lip, 0, 0.84), (thick, lip, 1.0)):
        row = []
        for k in range(4):
            x = (+1 if k in (0, 3) else -1) * (halfw - radius)
            y = (+1 if k < 2 else -1) * (halfh - radius)
            for j in range(3):
                t = (k + 0.5 * j) * pi / 2
                dx = x + (radius - shrink) * cos(t)
                dy = y + (radius - shrink) * sin(t)
                row.append(vert(origin + u * dx + v * dy + n * height, colour, (dx / 26, dy / 26), weight, shade))
        row.append(row[0])
        rows.append(row)
    strip(rows, material, True)


def sleeve(center, axis, parent, name, detailed):
    sleeve_joint = bone(name, center, parent)
    axis = V(axis).normalized()
    u = Y.cross(axis).normalized()
    n = axis.cross(u).normalized()

    def local(x, y, z):
        return center + u * x + n * y + axis * z

    # Compression and shear vary over the circumference. Cloth over the
    # elbow is loose, gathered cotton narrows underneath the webbing cuff.
    profile = [
        (7, 39),
        (21, 50),
        (28, 56),
        (34, 58),
        (42, 53),
        (47, 49),
        (52, 56),
        (61, 62),
        (69, 64),
        (74, 59),
        (79, 54),
        (85, 55),
        (92, 64),
        (103, 67),
        (114, 66),
        (120, 61),
        (124, 58),
        (130, 62),
        (137, 68),
        (150, 70),
        (162, 68),
        (168, 65),
        (174, 66),
        (184, 71),
        (208, 73),
        (243, 75),
        (332, 77),
        (405, 76),
    ]
    if not detailed:
        profile = profile[::2]
    else:
        # Round off the ridges around the elbow without losing the folds.
        profile = [
            tuple((3 * a + b) / 4 for a, b in zip(p, q))
            for i, p in enumerate(profile)
            for q in (profile[max(i - 1, 0)], profile[min(i + 1, len(profile) - 1)])
        ]

    def cloth_warp(p, radial, ax, i, t):
        depth = profile[i][0]
        amount = min(depth / 46, 1)
        droop = 6.5 * sin(2 * t - 0.045 * depth) + 6 * sin(t + 0.056 * depth) + 1.9 * cos(3 * t + 0.08 * depth)
        r = (
            1
            + 0.073 * sin(5 * t + 0.034 * depth)
            + 0.067 * cos(4 * t - 0.021 * depth)
            + 0.027 * sin(9 * t + 0.047 * depth)
        )
        return p + radial * r + ax * (amount * droop)

    def shadows(i, t):
        depth, radius = profile[i]
        r = radius / (55 + 18 * min(1, depth / 150))
        return 0.42 + 0.68 * min(1, r ** 4) + 0.08 * sin(2 * t + i / 3)

    sweep(
        [(*local(0, 0, z), r * 1.04, r) for z, r in profile],
        u,
        CORDURA,
        FABRIC,
        sleeve_joint,
        40 if detailed else 20,
        1,
        cloth_warp,
        shadows,
    )

    def cuff(part, rgb, mat):
        sweep([(*local(0, 0, z), r * 1.10, r * 0.98) for z, r in part], u, rgb, mat, sleeve_joint, 28, 0.91)

    cuff([(-31, 31), (-28, 35), (-19, 38), (-13, 38), (-9, 36), (8, 43), (21, 48)], TRIM, FABRIC)
    cuff([(-21, 39), (-18, 41), (-14, 42), (12, 48), (15, 49), (17, 47)], RUBBER, HIDE)
    cuff([(-16, 42), (-14, 43), (-11, 43), (10, 48.6), (12, 49)], CUFF, FABRIC)
    for z, r in [(-19, 41), (-12, 43), (10, 48.6), (16, 49)]:
        cuff([(z - 0.94, r), (z, r + 1), (z + 0.9, r)], INSET, GUARD)
    if not detailed:
        return
    # Yellow rescue identification tab on a strapped, protected gauge.
    def tag(x, y, z, w, h, d, c, style=GUARD, bevel=2):
        panel(local(x, y, z), u, n, (w, h, d), c, sleeve_joint, style, bevel)

    tag(1, 27, 0, 79, 41, 14, TRIM, HIDE, 7)
    tag(1, 39, 0, 70, 39, 6, INSET, GUARD, 5)
    tag(1, 43, 0, 67, 36, 6, CUFF, GUARD, 5)
    tag(0, 48, 0, 57, 29, 2, RUBBER)
    tag(0, 49, 0, 51, 23, 2, (8, 13, 14))
    for i in range(5):
        tag(-17 + 8 * i, 51.2, 0, 5.1, 12.4, 1.1, STRIPE if i < 3 else CUFF, GUARD, 0.55)
        tag(-17 + 8 * i, 51.2, 8.3, 1.1, 1.3, 0.42, SILVER, GUARD, 0.32)
    for z in (-5, 0, 5):
        tag(20, 51.2, z, 3.4, 1.4, 1, SILVER, GUARD, 0.6)
    for z in [-12.6, 12.6]:
        for x in [-28, 29]:
            tag(x, 48, z, 4.1, 4.1, 1.4, INSET)
            tag(x, 49.2, z, 2.9, 0.83, 0.35, SILVER)
    tag(1, 42, 19.4, 39, 3.7, 3, STRIPE, GUARD, 0.8)
    for x in [-31.6, 33.6]:
        for z in (-7.5, -2.5, 2.5, 7.5):
            tag(x, 45, z, 3.7, 2.8, 5.5, RUBBER, GUARD, 1)
    for z in (-14, 14):
        topstitch([local(35, 33, z), local(43, 23, z), local(48, 9, z)], sleeve_joint)
    # Sleeve edge seam. Match the exact creases of the underlying ripstop.
    for angle in (0.92, 2.06):
        path = []
        thread = []
        for i, (depth, radius) in enumerate(profile[2:], 2):
            t = angle + 0.12 * sin(depth * 0.032)
            radial = u * (cos(t) * (radius * 1.04 + 0.45)) + n * (sin(t) * (radius + 0.45))
            path.append(cloth_warp(local(0, 0, depth), radial, axis, i, t))
            thread.append(path[-1] + (n * cos(t) - u * sin(t)) * 2.8 + radial.normalized() * 0.35)
        cord(path, 1.1, TRIM, sleeve_joint, 6, FABRIC)
        topstitch(thread[:39], sleeve_joint, 4.6, 0.54, (151, 152, 116))


def finger(path, width, hand, joint, reach, tint, sides=12):
    """Closed grip with separate metacarpal and proximal flexion weights."""
    first = bone(joint, path[2][:3], hand)
    second = bone(joint + "Tip", path[reach][:3], first)

    def bend(i, t):
        if i == 0:
            return hand
        if i < 4:
            return {hand: 1 - i / 4, first: i / 4}
        if i < reach - 1:
            return first
        if i <= reach + 1:
            k = (i - reach + 2) / 4
            return {first: 1 - k, second: k}
        return second

    # A bonded grip print wraps the distal phalanx and the palmar pads.
    def fabric(i, t):
        if i >= len(path) - 4:
            return TRIM
        if sin(t) < -0.56 and i > 3:
            return (52, 54, 50) if i not in (reach - 1, reach + 1) else TRIM
        return tint

    sweep(
        path,
        width,
        fabric,
        HIDE,
        bend,
        sides,
        0.79,
        shade=lambda i, t: 0.86 + 0.16 * sin(t) - 0.37 * (i in (3, reach - 1, reach + 1)),
    )
    return first, second


def ambient(mesh):
    """Bake local contact shade between layers on the rest pose."""
    tree = BVHTree.FromPolygons(vertices, faces)
    samples = 32
    radius = 36
    rays = []
    for i in range(samples):
        theta = 2.39996 * i
        t = (i + 0.5) / samples
        rays.append((sqrt(t) * cos(theta), sqrt(t) * sin(theta), sqrt(1 - t)))
    baked = []
    for vertex, rgba in zip(mesh.vertices, colors):
        n = vertex.normal
        a = n.orthogonal().normalized()
        b = n.cross(a)
        p = vertex.co + n * 0.39
        coverage = 0
        for x, y, z in rays:
            d = tree.ray_cast(p, a * x + b * y + n * z, radius)[3]
            if d is not None:
                coverage += 1 - d / radius
        visibility = 1 - 0.82 * min(1, 1.25 * coverage / samples)
        baked.append((*[c * visibility for c in rgba[:3]], 1))
    return np.array(baked, dtype="f").ravel()


def emit(path=OUT, armature_name="Rescue", mesh_name="Turnout", blend=None):
    mesh = bpy.data.meshes.new("Night shift turnout gear")
    mesh.from_pydata(vertices, [], faces)
    for material in materials:
        mesh.materials.append(material)
    for polygon, slot in zip(mesh.polygons, surface):
        polygon.material_index = slot
        polygon.use_smooth = len(polygon.vertices) == 4
    uv = mesh.uv_layers.new(name="Woven")
    uv.data.foreach_set("uv", np.array([uvs[l.vertex_index] for l in mesh.loops], dtype="f").ravel())
    colour = mesh.color_attributes.new(name="Pigment", type="BYTE_COLOR", domain="POINT")
    colour.data.foreach_set("color", ambient(mesh))
    mesh.update()
    armature = bpy.data.armatures.new(armature_name)
    rig = bpy.data.objects.new(armature_name, armature)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (p, parent) in joints.items():
        b = armature.edit_bones.new(name)
        b.head = xyz(p)
        b.tail = xyz(p - Z * 10)
        if parent:
            b.parent = armature.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    obj = bpy.data.objects.new(mesh_name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = rig
    obj.modifiers.new("Glove articulation", "ARMATURE").object = rig
    for name in joints:
        group = obj.vertex_groups.new(name=name)
        lookup = {}
        for index, ws in enumerate(skin):
            if ws.get(name):
                lookup.setdefault(ws[name], []).append(index)
        for influence, indices in lookup.items():
            group.add(indices, influence, "REPLACE")
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True)
    bpy.ops.export_scene.gltf(
        export_meshopt_compression_enable=True,
        filepath=str(path),
        export_format="GLB",
        export_yup=True,
        export_vertex_color="ACTIVE",
        export_animations=False,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )
    print(len(vertices), "vertices,", len(joints), "joints,", path.stat().st_size, "bytes")


if __name__ == "__main__":
    # AR-08's support glove, left palm on the underside of a 40 mm forend.
    left = bone("Support", (-43, -139, -291))
    right = bone("Trigger", (24, -196, 31))
    lw = V((-103, -161, -214))
    rw = V((50, -216, 81))


    sleeve(lw, (-0.68, -0.38, 0.77), left, "SleeveL", True)
    sleeve(rw, (0.39, -0.44, 0.83), right, "SleeveR", False)

    # The soft heel passes under the webbing, broadens into the metacarpals
    # and flattens against the underside of the handguard.
    palm = [
        (-109, -165, -207, 26, 18),
        (-99, -160, -216, 36, 30),
        (-88, -155, -227, 39, 31),
        (-74, -148, -241, 42, 29),
        (-62, -142, -253, 46, 27),
        (-52, -140, -265, 45, 24),
        (-45, -138, -279, 45, 20),
        (-42, -139, -295, 42, 19),
        (-40, -140, -311, 35, 18),
        (-37, -143, -326, 27, 17),
        (-33, -147, -335, 15, 13),
        (-31, -150, -339, 5, 6),
    ]
    sweep(
        palm, (0.61, -0.79, 0), LEATHER, HIDE, left, 28, 0.78, shade=lambda i, t: 0.71 - 0.29 * sin(t) + 0.026 * cos(5 * t)
    )
    sweep(
        [
            (-87, -156, -228, 31, 19),
            (-74, -152, -235, 39, 23),
            (-67, -152, -244, 41, 24),
            (-58, -148, -257, 41, 23),
            (-49, -146, -272, 43, 19),
            (-42, -143, -286, 43, 19),
            (-41, -142, -302, 40, 21),
            (-37, -145, -316, 34, 19),
            (-33, -148, -332, 19, 15),
            (-30, -150, -337, 7, 9),
        ],
        (0.57, -0.82, 0),
        CORDURA,
        FABRIC,
        left,
        24,
        0.67,
    )

    # Stacked, split TPU shells ride over the four metacarpals. Flexible breaks
    # between them keep the hand compliant while the fingers open on reload.
    for j, z in enumerate((-325, -303, -281, -260)):
        a = 1 if j == 0 else 0
        base = V((-49 - 5 * j, -154 - 2 * j, z))
        normal = V((-0.80, -0.61, 0.18)).normalized()
        run = V((0.61, -0.8, 0))
        panel(base - normal * 5, run, normal, (33 - 8 * a, 21, 11), TRIM, left, HIDE, 6)
        panel(base + normal * 3, run, normal, (29 - 7 * a, 18, 8), INSET, left, GUARD, 5)
        for i in range(3):
            panel(
                base + normal * 8 + run * ((i - 1) * (7.5 - 2 * a)),
                Z,
                normal,
                (16 - 2 * abs(i - 1), 6.1 - 1.55 * a, 5),
                LEATHER if i == 0 else RUBBER,
                left,
            )

    # Leather saddle and its double seam run from the wrist to the first web.
    pad = [
        (-97, -135, -232, 17, 13),
        (-93, -130, -236, 24, 17),
        (-90, -125, -243, 28, 18),
        (-85, -120, -251, 26, 17),
        (-81, -117, -263, 22, 14),
        (-73, -117, -273, 19, 11),
        (-62, -115, -295, 9, 6),
    ]
    sweep(pad, (0.96, -0.29, 0.16), TRIM, FABRIC, left, 20, 0.81)
    gusset = V((-89, -110, -252))
    slant = V((0.5, 0.43, -0.92)).normalized()
    outward = V((-0.12, 0.87, 0.54)).normalized()
    across = slant.cross(outward).normalized()
    panel(gusset, slant, outward, (43, 32, 9), LEATHER, left, HIDE, 8)
    panel(gusset + outward * 8, slant, outward, (37, 26, 4), TRIM, left, FABRIC, 7)
    for i in range(-2, 3):
        panel(
            gusset + outward * 12 + slant * 5.7 * i,
            across,
            outward,
            (21 - abs(i) * 2.8, 3.9, 1.9),
            CORDURA,
            left,
            GUARD,
            1.5,
        )
    for d in (-13, 13):
        topstitch([gusset + outward * 9 + across * d + slant * t for t in (-15, 15)], left, 3.9, 0.62)
    thumb = bone("ThumbL", (-62, -117, -264), left)
    tip = bone("ThumbTipL", (-45, -76, -306), thumb)
    thumbpath = [
        (-71, -132, -248, 15, 13),
        (-69, -124, -253, 20, 20),
        (-66, -119, -261, 22, 22),
        (-64, -111, -270, 23, 20),
        (-61, -102, -278, 22, 19),
        (-57, -94, -286, 21, 19),
        (-52, -86, -294, 19, 19),
        (-49, -83, -299, 17, 18),
        (-47, -80, -305, 16.5, 17),
        (-45, -78, -310, 16.5, 17),
        (-43, -76, -314, 15, 16),
        (-40, -73, -320, 15, 16),
        (-38, -70, -330, 15, 16),
        (-36, -68, -337, 14, 14),
        (-35, -67, -342, 11, 11),
        (-35, -67, -345, 7, 7),
        (-34, -67, -346, 3, 3),
    ]


    def thumbweights(i, t):
        if i < 2:
            return left
        if i == 2:
            return {left: 0.68, thumb: 0.32}
        if i == 3:
            return {left: 0.3, thumb: 0.7}
        if i < 7:
            return thumb
        if i < 10:
            bend = (i - 6) / 4
            return {thumb: 1 - bend, tip: bend}
        return tip


    sweep(thumbpath, X, SUEDE, HIDE, thumbweights, 20, 0.81, shade=lambda i, t: 0.79 - 0.2 * cos(t) - 0.16 * (i in [7, 9]))
    # Sloped thumb protection, perforated rubber hinge and piping.
    thumb_out = V((-0.31, 0.68, 0.67)).normalized()
    thumb_axis = V((0.28, 0.73, -0.70)).normalized()
    lateral = thumb_out.cross(thumb_axis)
    base = V((-59, -98, -283)) + thumb_out * 14
    panel(base, thumb_axis, thumb_out, (42, 29, 8), TRIM, thumb, HIDE, 7)
    panel(base + thumb_out * 6, thumb_axis, thumb_out, (39, 24, 5), RUBBER, thumb, GUARD, 7)
    for j in range(5):
        p = base + thumb_axis * ((j - 2) * 6.7) + thumb_out * 10
        panel(p, lateral, thumb_out, (19 - 2 * abs(j - 2), 4.7, 3.0), LEATHER if j < 4 else STRIPE, thumb, GUARD, 1.6)
    for i in range(3):
        p = base + thumb_axis * (22 + i * 4.6) + thumb_out * (0.4 - 0.74 * i)
        panel(p, lateral, thumb_out, (24 - abs(i - 1) * 2, 3, 5.2), RUBBER, thumb if i < 2 else tip, GUARD, 1.2)
    tip_normal = V((-0.40, 0.87, 0.32)).normalized()
    tip_dir = V((0.31, 0.29, -0.89)).normalized()
    tip_pad = V((-39, -71, -326)) + tip_normal * 11.2
    panel(tip_pad, tip_dir, tip_normal, (33, 25, 6.4), TRIM, tip, HIDE, 8)
    panel(tip_pad + tip_normal * 5.8, tip_dir, tip_normal, (27, 19, 2.3), CORDURA, tip, FABRIC, 6)
    for side in (-1, 1):
        topstitch([tip_pad + tip_normal * 7.4 + tip_dir * t + lateral * 9 * side for t in (-9, 10)], tip, 4, 0.55)


    for j, z in enumerate([-326, -303, -281, -261]):
        k = [1, 1.02, 0.96, 0.85][j]
        dx = [0, 0.4, -1, -3][j]
        ext = [5, 0, 6, 16][j]
        radius = 11.5 * k
        path = [
            (-48, -153, 10),
            (-42, -154, 14),
            (-28, -154, 15),
            (-19, -154, 12),
            (-11, -153, 13),
            (0, -152, 12),
            (10, -151, 10.2),
            (20, -148, 12.8),
            (28, -144, 11.8),
            (36, -138, 10.6),
            (42, -131 - ext * 0.21, 10.1),
            (47 + dx, -121 - ext * 0.56, 10.8),
            (49 + dx, -111 - ext * 0.93, 10),
            (49 + dx, -107 - ext, 8.3),
            (48.5 + dx, -104 - ext, 5.4),
            (48 + dx, -102 - ext, 2),
        ]
        points = [(x, y, z + max(x, 0) * (j - 2) * 0.023, radius * min(1, r / 10), r * k) for x, y, r in path]
        proximal, distal = finger(points, Z, left, "FingerL" + str(j), 7, LEATHER)
        panel((-7, -161, z), X, -Y, (26, 19 * k, 5.3), TRIM, proximal, HIDE, 4)
        panel((-5, -165, z), X, -Y, (21, k * 16, 2.5), RUBBER, proximal, GUARD, 4)
        for off in [-4, 0, 4]:
            panel((-4 + off, -167, z), Z, -Y, (12 * k, 2, 1.7), CORDURA, proximal, GUARD, 1)
        panel((46, -131 - ext * 0.35, z), (0.64, 0.8, 0), (0.81, -0.54, 0), (23 - 2 * j, 17 * k, 5), TRIM, distal, FABRIC)
        for offset in [-6, 0, 6]:
            panel((offset, -142, z), Z, Y, (14 * k, 3.9, 1.7), RUBBER, proximal, GUARD, 0.7)
        # A narrow stitched welt along both sides of the raised flexion seam.
        for sign in (-1, 1):
            p = [(a, b + 6, c + sign * rx * 0.89) for a, b, c, rx, ry in points[3:8]]
            cord(p, 0.68, TRIM, proximal)
            topstitch([V(q) + Y * 0.91 for q in p], proximal, 5, 0.4, (138, 128, 105))

    # The right hand follows the tilted pistol grip. The index alone enters
    # the guard. The cuff rotates around the ulna during the bolt pull.
    sweep(
        [
            (48, -216, 98, 25, 25),
            (48, -215, 86, 34, 33),
            (43, -210, 73, 40, 33),
            (37, -208, 56, 47, 31),
            (35, -205, 42, 48, 24),
            (35, -203, 27, 48, 20),
            (35, -203, 12, 46, 18),
            (36, -202, 0, 39, 19),
            (34, -202, -10, 31, 14),
            (33, -201, -17, 18, 9),
        ],
        Y,
        LEATHER,
        HIDE,
        right,
        20,
        0.75,
    )
    sweep(
        [
            (53, -215, 79, 29, 14),
            (55, -214, 68, 40, 20),
            (52, -211, 54, 42, 17),
            (48, -209, 28, 45, 13),
            (46, -206, 14, 42, 12),
            (45, -205, 4, 39, 10),
            (44, -202, -2, 28, 8),
        ],
        Y,
        CORDURA,
        FABRIC,
        right,
        16,
        0.74,
    )
    for j in range(4):
        z = 5 + j * 6
        y = -170 - j * 21
        panel((50, y, z), Z, X, (35, 19, 9), TRIM, right, HIDE, 4)
        panel((56, y, z + 1), Z, X, (27, 15, 5), RUBBER, right, GUARD, 4)
        for d in (-7, 0, 7):
            panel((60, y, z + d), Y, X, (11, 4, 3), LEATHER, right)
    # Trigger finger follows a long curve and a tightened distal joint.
    finger(
        [
            (39, -177, 28, 11, 12),
            (39, -174, 15, 12, 13),
            (38, -171, 0, 12, 13),
            (37, -169, -12, 11, 11),
            (36, -166, -25, 11, 12),
            (33, -165, -38, 11, 12),
            (28, -165, -46, 11, 12),
            (18, -165, -50, 11, 12),
            (9, -165, -49, 11, 10.6),
            (1, -165, -47, 10, 9),
            (-4, -166, -46, 9, 8),
            (-8, -166, -45, 7, 6),
            (-11, -166, -44, 4, 4),
            (-12, -166, -44, 1, 1),
        ],
        Y,
        right,
        "IndexR",
        6,
        SUEDE,
    )
    for j in range(3):
        y = -207 - j * 20
        dz = j * 6
        k = 1 - 0.068 * j
        points = [
            (35, 21, 12),
            (35, 8, 13),
            (34, -3, 14),
            (32, -15, 12),
            (28, -21, 12),
            (20, -24, 12),
            (8, -24, 11),
            (-5, -24, 12),
            (-15, -23, 12),
            (-23, -19, 11),
            (-28, -13, 11),
            (-30, -6, 10),
            (-31, 2, 10),
            (-32, 10 - 3 * j, 8),
            (-32, 14 - 3 * j, 5),
            (-32, 16 - 3 * j, 2),
        ]
        chain = [(x, y - 0.19 * z, z + dz, r * k * 0.89, r * k) for x, z, r in points]
        _, tip = finger(chain, Y, right, "FingerR" + str(j), 8, LEATHER)
        panel((-36, y, -6 + dz), Z, -X, (23, 18 * k, 4), RUBBER, tip, GUARD, 4)
        panel((-39, y, -7 + dz), Z, -X, (16, 13 * k, 3.1), SUEDE, tip, HIDE, 2)
    finger(
        [
            (34, -197, 69, 14, 13),
            (24, -190, 66, 17, 21),
            (15, -184, 62, 19, 24),
            (5, -178, 59, 17, 20),
            (-6, -173, 54, 17, 19),
            (-17, -169, 48, 16, 18),
            (-25, -165, 42, 15, 17),
            (-30, -162, 32, 14, 15),
            (-34, -159, 23, 14, 15),
            (-35, -157, 15, 14, 14),
            (-36, -155, 9, 13, 12),
            (-36, -154, 5, 11, 10),
            (-36, -153, 1, 8, 7),
            (-36, -153, -1, 5, 4),
        ],
        Y,
        right,
        "ThumbR",
        7,
        SUEDE,
        16,
    )
    rf = V((-0.79, 0.23, -0.65)).normalized()
    rn = V((-0.65, 0.37, 0.71)).normalized()
    rp = V((-24, -165, 43)) + rn * 11
    panel(rp, rf, rn, (39, 25, 8), RUBBER, right, HIDE, 5)
    for j in range(4):
        panel(rp + rn * 7 + rf * (j - 1.5) * 7, rf.cross(rn), rn, (19, 4.3, 4.8), LEATHER, right)
    rp = V((-35, -155, 15))
    panel(rp - X * 10, Z, -X, (24, 20, 5.8), RUBBER, "ThumbRTip", HIDE, 6)
    panel(rp - X * 15, Z, -X, (18, 13, 2.4), CORDURA, "ThumbRTip", FABRIC, 5)

    emit()

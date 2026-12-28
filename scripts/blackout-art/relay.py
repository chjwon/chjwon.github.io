"""Build the double-sided Haejin distribution cabinet and linked switch.
Run blender -b --factory-startup -P scripts/blackout-art/relay.py.
Set RELAY_BLEND for an optional editable Blender scene. All mount points
are measured in millimetres from the platform floor. The station supplies
the illuminated displays and graphics separately.
"""
from pathlib import Path
from math import cos, sin, tau, pi, copysign, sqrt
import os
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import numpy as np


bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/relay.glb"
out.parent.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(172)
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


def material(name, metallic, roughness, patina=None, relief=None):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)

    def tile(data, normal=False):
        if isinstance(data, bpy.types.Image):
            img = data
        else:
            n = data.shape[0]
            img = bpy.data.images.new(name + (" height" if normal else " pigment"), width=n, height=n, alpha=False)
            if normal:
                img.colorspace_settings.name = "Non-Color"
            data = np.concatenate([data, np.ones((n, n, 1))], axis=-1)
            img.pixels.foreach_set(np.clip(data, 0, 1).astype("f").ravel())
        img.pack()
        t = nodes.new("ShaderNodeTexImage")
        t.image = img
        return t.outputs["Color"]

    if patina is not None:
        data = np.stack([patina] * 3, axis=-1) if isinstance(patina, np.ndarray) else patina
        links.new(tile(data), bsdf.inputs["Base Color"])
    if relief is not None:
        dx = np.roll(relief, 1, 1) - np.roll(relief, -1, 1)
        dy = np.roll(relief, 1, 0) - np.roll(relief, -1, 0)
        norm = 0.5 / np.sqrt(1 + dx * dx + dy * dy)
        n = nodes.new("ShaderNodeNormalMap")
        links.new(tile(np.stack((0.5 + dx * norm, 0.5 + dy * norm, 0.5 + norm), axis=-1), True), n.inputs["Color"])
        links.new(n.outputs["Normal"], bsdf.inputs["Normal"])
    return m


# Powder coat with brushed scuffs, drips, and scattered pitting, sampled
# consistently across the sheet folds, the raised jambs and the fasteners.
py, px = np.mgrid[:64, :64]
grain = rng.normal(0, 0.068, px.shape)
scratches = np.zeros_like(grain)
for _ in range(91):
    a, b = rng.integers(0, 63, 2)
    scratches[a, b : b + rng.integers(2, 29)] = rng.uniform(-0.48, 0.27)
for _ in range(11):
    a, b = rng.integers(0, 63, 2)
    scratches[a : a + rng.integers(10, 71), b : b + 2] = rng.uniform(-0.19, 0.05)
powder = 0.88 + grain + scratches + 0.057 * np.cos(0.12 * px + 0.32 * py) * np.sin(0.05 * px + 0.09 * py)
metal = material("Breaker steel", 0.62, 0.31, powder, grain * 0.49 + scratches * 0.38)
paint = material("Porcelain enamel", 0.17, 0.54, powder, grain * 0.71 + scratches * 0.6)
mats = [metal, paint]
iron, tin, chrome, black, rubber = 0x455259, 0x9FACAC, 0xD9DDCE, 0x182226, 0x282E33
verts, faces, uvs, colors, slots = [], [], [], [], []


def point(p, c, uv=None, shade=1):
    x, y, z = p
    verts.append((x, -z, y))
    uvs.append(uv if uv is not None else ((x + 0.73 * z) / 352, (y + 0.31 * z) / 352))
    colors.append(tuple((((c >> k) & 255) / 255) ** 2.2 * shade for k in (16, 8, 0)))
    return len(verts) - 1


def face(ids, mat):
    faces.append(ids)
    slots.append(mat)


def skin(rows, mat, caps=True):
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            face([a[i], a[i + 1], b[i + 1], b[i]], mat)
    if caps:
        face(rows[0][-2::-1], mat)
        face(rows[-1][:-1], mat)


def arc(path, r, c, mat=0, sides=8, shape=1, width=X, ry=None):
    path = [V(p) for p in path]
    rows = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        v = t.cross(width).normalized()
        u = v.cross(t)
        row = []
        for j in range(sides):
            a = tau * j / sides
            dx = copysign(abs(cos(a)) ** shape, cos(a))
            dy = copysign(abs(sin(a)) ** shape, sin(a))
            row.append(point(p + u * (dx * r) + v * (dy * (ry or r)), c))
        rows.append(row + [row[0]])
    skin(rows, mat)


def corner_ring(a, b, r, count):
    for i in range(4):
        for j in range(count):
            t = (i + j / (count - 1)) * pi * 0.5
            yield ((1 if i in [0, 3] else -1) * (a - r) + r * cos(t), (1 if i < 2 else -1) * (b - r) + r * sin(t))


def panel(center, size, c, mat=0, bevel=4, radius=6, normal=Z, u=X, steps=2):
    origin = V(center)
    v = normal.cross(u)
    w, h, d = [k * 0.5 for k in size]
    if normal == Y:
        h, d = d, h
    r = min(radius, w - 0.1, h - 0.1)
    edge = min(bevel, d * 0.96, r * 0.96)
    rows = []
    steps = min(steps, 2 if d < 32 else 3)
    profile = [(-d, 0, 0.64), (d, edge, 1.08)] if d <= 11 else [(-d, 0, 0.63), (d - edge, 0, 0.92), (d, edge, 1.08)]
    for z, offset, k in profile:
        row = [
            point(origin + u * x + v * y + normal * z, c, shade=k)
            for x, y in corner_ring(w - offset, h - offset, r - offset, steps)
        ]
        rows.append(row + [row[0]])
    skin(rows, mat)


def bolt(p, normal=Z, r=9):
    p = V(p)
    arc([p, p + normal * 6], r, chrome, sides=6, width=Y)
    arc([p + normal * 6, p + normal * 6.8], r * 0.5, black, sides=4, width=Y)


def bake(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for mat in mats:
        mesh.materials.append(mat)
    for p, index in zip(mesh.polygons, slots):
        p.use_smooth = len(p.vertices) == 4
        p.material_index = index
    uv = mesh.uv_layers.new(name="Stamp")
    uv.data.foreach_set("uv", np.array([uvs[l.vertex_index] for l in mesh.loops], dtype="f").ravel())
    # Short-range contact between sheet folds, fasteners and welds.
    tree = BVHTree.FromPolygons(verts, faces)
    samples = 16
    rays = []
    for i in range(samples):
        a = i * 2.39996
        t = (i + 0.5) / samples
        rays.append((cos(a) * sqrt(t), sin(a) * sqrt(t), sqrt(1 - t)))
    dye = mesh.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
    for vertex, col in zip(mesh.vertices, colors):
        n = vertex.normal
        u = n.orthogonal().normalized()
        v = n.cross(u)
        origin = vertex.co + n * 0.7
        occ = 0
        for x, y, z in rays:
            d = tree.ray_cast(origin, u * x + v * y + n * z, 105)[3]
            if d is not None:
                occ += 1 - d / 105
        shade = (1 - 0.78 * occ / samples) * (0.6 + 0.4 * min(1, vertex.co.z / 520))
        dye.data[vertex.index].color = tuple(k * shade for k in col) + (1,)
    for vertex in mesh.vertices:
        vertex.co *= 0.001
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    verts.clear()
    faces.clear()
    colors.clear()
    slots.clear()
    uvs.clear()


# Folded sheet-metal enclosure with a cast plinth and a rain cap.
paint, steel, coal, slate, dark = 0x627177, 0x98A3A1, 0x263139, 0x465460, 0x121B20
orange, oxide = 0xF39332, 0x9E562A
panel((0, 921, 0), (1040, 1774, 714), slate, 1, 27, 39, normal=Y, steps=4)
for y, w, h, d, c, b in [
    (36, 1120, 72, 802, coal, 17),
    (83, 1100, 51, 768, steel, 13),
    (141, 1124, 96, 783, coal, 11),
    (238, 1104, 43, 794, slate, 8),
    (1688, 1072, 57, 768, coal, 11),
    (1763, 1094, 127, 777, paint, 17),
    (1832, 1140, 36, 812, tin, 10),
]:
    panel((0, y, 0), (w, h, d), c, 1, b, b + 9, normal=Y, steps=3)
for s in [-1, 1]:
    # End profile. Preserve 60 mm around the side-mounted marker light.
    def end(x, y, z, w, h, d, c, slot=1, r=8):
        panel((x * s, y, z), (w, h, d), c, slot, min(r * 0.7, d * 0.45), r, X * s, -Z * s, 3)

    end(521, 948, 0, 641, 1410, 26, coal, 1, 24)
    end(533, 948, 0, 613, 1387, 17, paint, 1, 20)
    end(546, 1190, 0, 103, 921, 12, dark)
    for z in [-249, 249]:
        end(547, 971, z, 45, 1319, 16, slate)
        for y in [351, 827, 1459, 1597]:
            bolt((554 * s, y, z), X * s, 10)
    end(545, 541, 0, 387, 324, 13, rubber, 0, 16)
    end(550, 541, 0, 361, 309, 16, dark)
    for j in range(9):
        end(557, 411 + 32 * j, 0, 331, 21, 24, slate, 1, 6)
        end(569, 419 + 32 * j, 0, 321, 5, 2, tin, 0, 1)
    for z in [-145, 145]:
        end(542, 1299, z, 127, 467, 17, coal)
        end(551, 1299, z, 99, 439, 16, slate)
        for j in range(9):
            end(558, 1121 + j * 44, z, 76, 22, 10, dark)
    # Continuous upright with bolts and captive hinge plates.
    for z in [-341, 341]:
        end(525, 954, z, 94, 1412, 54, coal, 1, 14)
        end(552, 944, z, 31, 1282, 7, steel, 0, 3)
        for y in [311, 581, 879, 989, 1350, 1570]:
            bolt((555 * s, y, z), X * s, 9)
    # Facing panel. All artwork planes remain outside their mounting plates.
    def plate(x, y, z, w, h, d, c, slot=1, r=9, b=4):
        panel((x, y, z * s), (w, h, d), c, slot, b, r, Z * s, X * s, 3)

    def stud(x, y, z, r=9):
        bolt((x, y, z * s), Z * s, r)

    plate(0, 1772, 392, 1008, 79, 27, dark, 0, 12)
    plate(0, 184, 392, 1035, 84, 25, dark, 0, 12)
    for x in [-490, 490]:
        plate(x, 957, 371, 88, 1458, 53, slate, 1, 24, 11)
        plate(x, 944, 398, 43, 1368, 17, coal)
        plate(x, 943, 404, 14, 1219, 9, steel, 0, 4)
        for y in [287, 491, 807, 1022, 1236, 1461, 1624]:
            stud(x, y, 408, 10)
        for y in [418, 848]:
            plate(x, y, 395, 62, 117, 16, rubber)
            plate(x, y, 405, 49, 92, 9, tin, 0)
    # Screen surround and top drainage lip. Face depth is 404 mm.
    plate(0, 1280, 372, 941, 622, 47, steel, 0, 23, 11)
    plate(0, 1280, 392, 933, 582, 24, black, 1, 17)
    plate(0, 1280, 400, 913, 543, 10, 0x091119, 1, 11)
    plate(0, 1582, 390, 938, 31, 37, slate, 0)
    for x in [-439, 439]:
        for y in [1012, 1548]:
            stud(x, y, 402, 6)
    # Slotted weather vents above the displays.
    plate(0, 1652, 372, 789, 93, 42, coal)
    for i in range(-12, 13):
        plate(i * 29, 1653, 396, 18, 59, 9, black, 0, 6, 3)
    # Two recessed service doors share the same breaker linkage.
    plate(0, 609, 370, 917, 691, 44, coal, 0, 18)
    plate(0, 611, 389, 882, 644, 19, paint, 1, 10)
    for x in [-407, 407]:
        for y in [324, 869]:
            stud(x, y, 397, 10)
    plate(190, 635, 399, 366, 199, 13, steel, 0, 9)
    plate(-190, 626, 399, 315, 470, 13, slate, 1, 17)
    plate(-190, 627, 405, 278, 424, 8, dark, 1, 23)
    for x in [-271, -109]:
        plate(x, 628, 410, 32, 318, 7, coal, 0)
        plate(x, 628, 414, 13, 288, 5, steel, 0, 5)
    for i in range(9):
        plate(-58, 520 + i * 26, 410, 14, 7, 7, tin, 0, 2)
    for y, c in [(455, oxide), (807, 0x59918A)]:
        plate(-190, y, 412, 80, 16, 8, c, 1, 5)
    for y in [814, 438]:
        plate(193, y, 400, 271, 82, 13, slate)
        for i in range(3):
            plate(193, y - 21 + 21 * i, 406, 231, 13, 7, black, 0, 4)
    for i in range(6):
        x = 54 + i * 55
        plate(x, 319, 400, 34, 20, 9, rubber, 0, 4)
        stud(x, 319, 405, 5)
    for x in [-495, 495]:
        stud(x, 75, 387, 14)
bake("RelayCabinet")

# Both sliders travel up exactly 120 mm in the same node.
for side in [-1, 1]:
    n = Z * side
    panel((-190, 570, side * 422), (219, 101, 16), coal, 1, 5, 15, n, X * side, 4)
    for x in [-276, -104]:
        panel((x, 570, side * 437), (39, 88, 47), oxide, 1, 7, 13, n, X * side, 4)
        bolt((x, 570, side * 462), n, 10)
    panel((-190, 570, side * 451), (223, 61, 36), orange, 1, 10, 18, n, X * side, 4)
    for j in range(-4, 5):
        panel((-190 + 14 * j, 570, side * 470), (8, 40, 6), oxide, 1, 2, 3, n, X * side)
bake("RelayHandle")

if os.getenv("RELAY_BLEND"):
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.getenv("RELAY_BLEND"))
bpy.ops.export_scene.gltf(
    filepath=str(out),
    export_format="GLB",
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
    export_animations=False,
)
print(out, out.stat().st_size)

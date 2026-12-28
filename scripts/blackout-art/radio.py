"""Blender asset for the Haejin emergency radio in the opening close-up.

Run RADIO_PYTHON=python3 blender -b --factory-startup -P scripts/blackout-art/radio.py.
The external interpreter needs Pillow and a local Hangul font (RADIO_FONT).
Set RADIO_BLEND to save an editable Blender scene alongside the runtime GLB.
"""
from math import pi, tau, sin, cos, sqrt, copysign
from pathlib import Path
import sys
import os
import subprocess
import tempfile


def print_atlas(file):
    from PIL import Image, ImageDraw, ImageFont

    im = Image.new("RGB", (1024, 1024), "#16232b")
    d = ImageDraw.Draw(im)
    font = os.getenv("RADIO_FONT", "/System/Library/Fonts/AppleSDGothicNeo.ttc")

    def label(x, y, title, size, c, bold=1):
        d.text((x, y), title, font=ImageFont.truetype(font, size), fill=c, stroke_width=bold)

    cyan, ink, ice, gold = "#85e4d9", "#052831", "#e7ead6", "#f2ad46"
    for j in range(428):
        v = int(31 * max(0, 1 - abs(j - 226) / 217))
        d.line((0, j, 1023, j), fill=(116 + v, 211 + v, 201 + v))
    for j in range(6):
        d.rectangle((34 + j * 27, 69 - j * 10, 52 + j * 27, 87), fill=ink)
    d.polygon([(216, 28), (261, 28), (261, 82), (216, 82), (193, 55)], fill=ink)
    label(273, 11, "RX", 63, ink, 2)
    label(543, 5, "23:58", 77, ink, 3)
    d.rectangle((790, 22, 969, 87), outline=ink, width=9)
    d.rectangle((970, 39, 986, 69), fill=ink)
    for j in range(4):
        d.rectangle((807 + 31 * j, 39, 828 + 31 * j, 70), fill=ink)
    d.rectangle((28, 112, 996, 124), fill=ink)
    label(30, 142, "동호 구조대", 151, ink, 7)
    d.rounded_rectangle((776, 146, 997, 316), 15, fill=ink)
    label(800, 139, "03", 147, cyan, 6)
    d.rectangle((0, 340, 1023, 430), fill=ink)
    label(42, 344, "RESCUE     /     DONGHO", 57, cyan, 3)
    for i in range(17):
        h = [11, 23, 18, 13, 28, 16, 22, 11, 9][i % 9]
        d.rectangle((769 + i * 13, 381 - h, 776 + i * 13, 381 + h), fill=cyan)
    for y in range(0, 430, 7):
        d.line((0, y, 1023, y), fill="#42757a")
    label(27, 451, "S E O U L   •   F I R E", 78, ice, 2)
    label(770, 444, "R-03", 89, gold, 3)
    d.rectangle((0, 565, 1023, 802), fill="#d7dacc")
    label(29, 565, "구조 통신반", 82, ink, 3)
    label(32, 672, "DH   03 - 114", 74, ink, 3)
    label(561, 579, "RSC · 08", 60, ink, 3)
    for i in range(49):
        x = 555 + 9 * i
        d.rectangle((x, 676, x + 2 + (i * 11) % 6, 761), fill=ink)
    label(23, 837, "CH -", 110, ice, 4)
    label(400, 837, "CH +", 110, ice, 4)
    label(817, 837, "SOS", 95, gold, 4)
    im.save(file)


if "--print-atlas" in sys.argv:
    print_atlas(sys.argv[-1])
    sys.exit(0)

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import numpy as np


bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/radio.glb"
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


with tempfile.TemporaryDirectory() as temp:
    png = str(Path(temp) / "rescue.png")
    subprocess.run([os.getenv("RADIO_PYTHON", "python3"), __file__, "--print-atlas", png], check=True)
    print_image = bpy.data.images.load(png)
    paper = material("Identification", 0.05, 0.63, print_image)
    screen = material("RadioLCD", 0, 0.18, print_image.copy())

py, px = np.mgrid[:128, :128]
grain = rng.normal(0, 0.065, px.shape)
scratches = np.zeros_like(grain)
for _ in range(106):
    a, b = rng.integers(0, 123, 2)
    scratches[a, b : b + rng.integers(4, 45)] = rng.uniform(-0.31, 0.29)
powder = 0.89 + grain + scratches + 0.035 * np.sin(px * 0.33 + py * 0.16)
metal = material("Brushed alloy", 0.58, 0.32, powder, grain * 0.5 + scratches * 0.5)
grip = material("Textured nitrile", 0.04, 0.61, powder, grain * 1.55 + scratches * 0.27)
paint = material("Coated magnesium", 0.29, 0.39, powder, grain * 0.56 + scratches * 0.4)
led = material("Receive LED", 0, 0.19)
mats = [metal, grip, paint, paper, screen, led]
iron, tin, chrome, black, rubber = 0x455259, 0x9FACAC, 0xD9DDCE, 0x182226, 0x282E33
verts, faces, uvs, colors, slots = [], [], [], [], []


def point(p, c, uv=None, shade=1):
    x, y, z = p
    verts.append((x, -z, y))
    uvs.append(uv if uv is not None else ((x + 0.73 * z) / 64, (y + 0.31 * z) / 64))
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
    for z, offset, k in [(-d, edge, 0.62), (-d + edge, 0, 0.8), (d - edge, 0, 0.93), (d, edge, 1.08)]:
        row = [
            point(origin + u * x + v * y + normal * z, c, shade=k)
            for x, y in corner_ring(w - offset, h - offset, r - offset, steps)
        ]
        rows.append(row + [row[0]])
    skin(rows, mat)


def decal(center, u, v, w, h, top, bottom, mat=3, lo=0.007, hi=0.993):
    o = V(center)
    ids = []
    for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        ids.append(
            point(
                o + u * (w * a * 0.5) + v * (h * b * 0.5),
                0xFFFFFF,
                (lo if a < 0 else hi, 1 - (bottom if b < 0 else top) / 1024),
            )
        )
    face(ids, mat)


def bolt(p, normal=Z, r=3.5):
    p = V(p)
    arc([p, p + normal * 1.1], r * 1.3, iron)
    arc([p + normal * 1.1, p + normal * 2.08], r, tin, sides=10)
    arc([p + normal * 2.08, p + normal * 2.44], r * 0.5, black, sides=6)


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
    # Short-range contact between mouldings and fasteners.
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
        origin = vertex.co + n * 0.24
        occ = 0
        for x, y, z in rays:
            d = tree.ray_cast(origin, u * x + v * y + n * z, 23)[3]
            if d is not None:
                occ += 1 - d / 23
        shade = (1 - 0.78 * occ / samples) * (0.6 + 0.4 * min(1, vertex.co.z / 113))
        dye.data[vertex.index].color = tuple(k * shade for k in col) + (1,)
    for vertex in mesh.vertices:
        vertex.co *= 0.001
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    verts.clear()
    faces.clear()
    colors.clear()
    slots.clear()
    uvs.clear()


# The moulded rubber bumper tracks the changing cross section of the chassis.
case, coal, shadow, copper, wear, slate = 0x475662, 0x30393E, 0x10191F, 0xDF752E, 0x9A9B88, 0x637079


def mould(profile, c, slot=1, cx=0, cz=0):
    rows = []
    for y, w, d, r in profile:
        row = [
            point((cx + x, y, cz - z), c, shade=0.97 + 0.055 * cos(x / 27)) for x, z in corner_ring(w / 2, d / 2, r, 7)
        ]
        rows.append(row + [row[0]])
    skin(rows, slot)


def rotate(x, z, profile, c, slot=0, count=32):
    rows = []
    for h, r in profile:
        row = [point((x + r * cos(tau * i / count), h, z - r * sin(tau * i / count)), c) for i in range(count)]
        rows.append(row + [row[0]])
    skin(rows, slot)


# Low drop-in charger, strain relief, latch and spring contacts.
mould(
    [
        (0, 278, 195, 29),
        (5, 282, 199, 30),
        (17, 281, 198, 30),
        (25, 276, 193, 29),
        (39, 260, 174, 23),
        (43, 248, 166, 21),
    ],
    coal,
)
mould([(10, 282, 199, 30), (12, 284, 201, 30), (14, 282, 199, 30)], iron, 2)
mould([(40, 249, 163, 26), (44, 236, 155, 25), (49, 230, 150, 22)], shadow)
for s in [-1, 1]:
    panel((s * 112, 55, 2), (35, 69, 132), case, 2, 9, 16, normal=Y, steps=4)
    panel((s * 119, 65, 2), (24, 51, 114), rubber, 1, 8, 11, normal=Y, steps=4)
    for j in range(5):
        panel((s * 130, 59, (j - 2) * 16), (34, 7, 5), slate, 2, 2, 3, normal=X * s, u=Y)
    bolt((s * 108, 22, 96), Z, 3)
panel((0, 27, 96), (88, 16, 8), shadow, 1, 3, 5)
panel((0, 29, 101), (65, 6, 4), 0x61806A, 2, 1, 2)
arc([(0, 25, -91), (0, 26, -129), (13, 24, -151), (47, 22, -166)], 8, black, 1, 16)
# Tapered two-piece body with a continuous magnesium waist and battery seam.
mould(
    [
        (35, 176, 111, 13),
        (43, 192, 119, 16),
        (67, 198, 119, 17),
        (146, 192, 118, 17),
        (194, 208, 121, 20),
        (230, 219, 134, 23),
        (295, 219, 134, 23),
        (317, 213, 127, 25),
        (328, 192, 112, 24),
        (333, 178, 103, 23),
    ],
    case,
    2,
)
mould([(307, 214, 131, 25), (313, 217, 130, 24), (325, 208, 122, 25), (336, 173, 102, 19), (337, 163, 98, 19)], coal)
mould([(310, 216, 131, 25), (312, 217, 131, 25), (314, 214, 132, 25)], wear, 0)
panel((0, 189, -59), (183, 247, 31), rubber, 1, 8, 21, steps=5)
panel((0, 195, -76), (142, 220, 12), slate, 2, 4, 18, steps=4)
panel((0, 200, -87), (72, 192, 16), black, 1, 6, 21, steps=5)
panel((0, 193, -95), (54, 156, 9), iron, 0, 4, 16, steps=4)
for x in (-28, 28):
    bolt((x, 267, -96), -Z, 4)

# The broad push-to-talk key is on the camera-facing right side.
for s in [-1, 1]:

    def side(x, y, z, w, h, d, c, mat=1, r=6):
        panel((s * x, y, z), (w, h, d), c, mat, min(4, 0.46 * d), r, X * s, -Z * s, 4)

    side(100, 195, 1, 104, 222, 23, coal, 1, 17)
    side(111, 205, 1, 89, 192, 9, shadow, 1, 15)
    side(115, 244, 1, 71, 74, 9, slate, 2, 13)
    side(121, 243, 1, 61, 62, 11, copper if s > 0 else black, 1, 12)
    for k in range(4):
        side(126, 228 + 10 * k, 1, 42, 4, 4, 0x9A4515 if s > 0 else rubber, 1, 1.9)
    for k in range(6):
        side(117 - k * 0.31, 125 + 12 * k, 1, 79 - 2 * k, 8, 11, case, 1, 3)
    side(114, 199, 1, 72, 8, 8, wear, 0, 2)
    if s > 0:
        side(112, 290, 1, 70, 20, 4, black, 1, 3)
        decal((116, 290, 1), -Z, Y, 65, 16, 568, 797)
    panel((s * 94, 248, 54), (25, 144, 44), coal, 1, 9, 12, steps=5)
    panel((s * 99, 247, 77), (10, 126, 5), slate, 2, 2, 4)
    for y in [196, 298]:
        bolt((s * 95, y, 77), Z, 4.2)

# Speaker, graphite ribs and a recessed acoustic mesh.
panel((0, 116, 60), (186, 144, 20), rubber, 1, 8, 20, steps=5)
panel((0, 121, 70), (160, 111, 8), shadow, 1, 3, 16, steps=4)
for j in range(6):
    y = 75 + 16 * j
    width = 145 - 5 * abs(2 - j)
    panel((0, y, 75), (width, 9, 10), slate, 2, 3, 4, steps=3)
    panel((0, y + 3, 79), (width - 11, 1.3, 2), wear, 0, 0.4, 0.45)
    for k in range(-9, 10):
        x = k * 7.1
        if abs(x) < width / 2 - 5:
            arc([(x, y + 8, 73), (x, y + 8, 75)], 2.15, 0x39434B, 1, 7)
            arc([(x, y + 8, 75), (x, y + 8, 75.4)], 1.54, 0x070B10, 1, 7)
for s in [-1, 1]:
    bolt((s * 82, 86, 69), Z, 4)
    for j in range(7):
        panel((s * 86, 99 + j * 9, 71), (10, 4.9, 7), iron, 1, 2, 2.2)
# Buttons are individually moulded, with separate engraved legends.
panel((0, 183, 71), (166, 36, 11), shadow, 1, 4, 10, steps=3)
for i, (a, b) in enumerate([(0.002, 0.32), (0.35, 0.69), (0.74, 0.999)]):
    x = (i - 1) * 53
    panel((x, 183, 78), (48, 29, 10), slate if i < 2 else copper, 2, 4, 8, steps=4)
    panel((x, 183, 84), (41, 23, 5), coal, 1, 2, 6, steps=4)
    decal((x, 183, 87.2), X, Y, 34, 16, 824, 999, 3, a, b)
# A recessed glass face and its raised impact surround.
panel((0, 246, 63), (187, 99, 24), shadow, 1, 8, 15, steps=5)
panel((0, 246, 76), (179, 92, 7), slate, 0, 3, 12, steps=5)
panel((0, 246, 79), (172, 84, 7), black, 1, 3, 9, steps=4)
panel((0, 300, 70), (158, 26, 12), rubber, 1, 5, 9, steps=3)
decal((0, 300, 77), X, Y, 130, 17, 444, 558)
panel((75, 319, 63), (29, 15, 9), shadow, 1, 3, 6)
# Whip with a flexible boot, a brass collar and an insulated tip.
rotate(-61, 0, [(334, 29), (338, 29), (343, 26), (349, 25), (353, 22)], iron)
rotate(-61, 0, [(349, 25), (352, 25), (355, 23)], 0xB19255)
rotate(-61, 0, [(354, 21), (360, 23), (405, 18), (418, 15), (585, 11), (599, 12), (606, 9)], rubber, 1)
for i in range(6):
    k = 359 + i * 9
    r = 24 - i * 1.14
    rotate(-61, 0, [(k, r - 2), (k + 2, r), (k + 6, r), (k + 7, r - 2)], case, 1)
rotate(-61, 0, [(578, 11), (580, 14), (600, 14), (605, 12), (610, 6)], coal, 1)
# Fluted rotary selector with a bright index and tick ring.
for x, z, base, r, h in [(49, 0, 333, 33, 49), (-8, -16, 335, 17, 35)]:
    rotate(x, z, [(base, r + 7), (base + 6, r + 6), (base + 9, r + 4)], shadow)
    rotate(x, z, [(base + 8, r + 2), (base + 11, r + 2), (base + 13, r)], tin)
    rotate(x, z, [(base + 12, r - 2), (base + 15, r), (base + h - 6, r), (base + h, r - 6)], coal, 1)
    for j in range(20):
        t = tau * j / 20
        q = V((x + r * sin(t), base + (h + 10) / 2, z + r * cos(t)))
        normal = V((sin(t), 0, cos(t)))
        panel(q, (h - 20, 5, 4), iron, 1, 1.5, 2, normal, Y)
    rotate(x, z, [(base + h - 0.2, r * 0.72), (base + h + 2, r * 0.68)], iron)
    panel((x, base + h + 2, z + r * 0.4), (5, 2, r * 0.78), 0xFFBA46, 2, 0.8, 1, normal=Y)

bake("RadioBody")
decal((0, 246, 83), X, Y, 160, 66, 1, 426, 4)
bake("RadioScreen")
panel((75, 319, 69), (21, 9, 6), 0xFF991F, 5, 2, 4, steps=4)
bake("RadioLED")

if os.getenv("RADIO_BLEND"):
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.getenv("RADIO_BLEND"))
bpy.ops.export_scene.gltf(
    filepath=str(out),
    export_format="GLB",
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
    export_animations=False,
)
print(out, out.stat().st_size)

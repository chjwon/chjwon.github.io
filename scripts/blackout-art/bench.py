"""Double-sided passenger seating, Haejin platform.

BENCH_PYTHON=python3 blender -b --factory-startup -P scripts/blackout-art/bench.py
Use a Python interpreter with Pillow for print graphics. BENCH_FONT can specify
a local Hangul font. Set BENCH_BLEND to save the editable Blender scene too.
The physical model uses millimetres, converted to metres at export.
"""
from pathlib import Path
from math import sin, cos, sqrt, pi, tau, copysign
import random
import os
import sys
import subprocess
import tempfile


def print_shop(output):
    from PIL import Image, ImageDraw, ImageFont

    rng = random.Random(74)
    paper, ink, red = "#d8d3bd", "#292e32", "#914334"
    im = Image.new("RGB", (1024, 1024), paper)
    d = ImageDraw.Draw(im)
    font = os.getenv("BENCH_FONT", "/System/Library/Fonts/AppleSDGothicNeo.ttc")

    def text(x, y, label, size, color=ink, bold=0):
        d.text((x, y), label, font=ImageFont.truetype(font, size), stroke_width=bold, fill=color)

    # A folded evening edition. The dark silhouette is an ink illustration
    # of the bridge and a rescue bus, the subjects of the subsequent levels.
    d.rectangle((24, 21, 992, 31), fill=ink)
    text(27, 32, "한  강  일  보", 72, bold=3)
    text(488, 46, "HANGANG   DAILY", 29, bold=1)
    text(489, 83, "서울  ·  교통       수도권판    석간", 19)
    d.rectangle((851, 45, 990, 107), fill=red)
    text(879, 53, "사 회", 40, paper, 1)
    d.rectangle((24, 123, 993, 128), fill=ink)
    text(34, 137, "한강대교서 야간 대피 훈련", 78, bold=3)
    text(38, 234, "동호역 4번 출구에서 야전병원까지   |   구조 버스 07호 투입", 32, red, 1)
    d.rectangle((29, 286, 728, 607), fill="#84918d")
    for i in range(66):
        x = 29 + i * 10
        d.rectangle((x, 365 + rng.randint(-61, 52), x + 10, 470), fill="#687676")
    d.rectangle((29, 458, 728, 609), fill="#545f61")
    for i in range(70):
        x, y = rng.randrange(31, 650), rng.randrange(469, 594)
        d.line((x, y, x + rng.randint(12, 74), y), fill="#8c918a", width=2)
    for x in [115, 354, 592]:
        d.rectangle((x - 15, 430, x + 15, 537), fill=ink)
        d.arc((x - 129, 373, x + 129, 523), 180, 359, ink, 12)
        for s in range(-3, 4):
            d.line((x + s * 28, 383 + 2 * s * s, x + s * 28, 449), ink, 5)
    d.rectangle((29, 437, 728, 453), fill=ink)
    d.rectangle((35, 571, 720, 609), fill=ink)
    d.rounded_rectangle((163, 466, 477, 568), 9, fill="#b0a17f", outline=ink, width=5)
    for i in range(6):
        x = 179 + 49 * i
        d.rectangle((x, 482, x + 39, 518), fill=ink)
    for x in [214, 426]:
        d.ellipse((x - 21, 548, x + 21, 589), fill=ink)
    for k in range(10):
        for i in range(33 if k >= 8 else 6):
            x = 25 + k * 98
            y = (295 if k >= 8 else 621) + i * 12
            for j in range(9):
                d.rectangle((x + 10 * j, y, x + 10 * j + 7, y + rng.randrange(3, 8)), fill="#535550")
    for y in [397, 406, 428, 654, 660]:
        d.line((0, y, 1023, y), fill="#c0bca8" if y > 620 else "#828480", width=2)
    # Small batch powder coat labels. All use the last 320 rows of the atlas.
    d.rectangle((0, 704, 1023, 851), fill="#723944")
    d.ellipse((21, 717, 142, 839), fill=paper)
    d.ellipse((65, 729, 91, 755), fill=red)
    d.line((78, 761, 75, 789, 99, 789, 112, 818), red, 13)
    d.line((54, 765, 54, 800, 88, 800), red, 8)
    text(180, 710, "교통약자 배려석", 67, paper, 2)
    text(185, 795, "PRIORITY    SEATING", 32, paper, 1)
    d.rectangle((0, 852, 1023, 1023), fill="#1d353c")
    d.ellipse((20, 870, 153, 1003), fill="#d39a48")
    text(55, 884, "08", 61, ink, 2)
    text(183, 869, "해진역", 63, paper, 2)
    text(187, 948, "HAEJIN   STATION", 25, paper, 1)
    text(550, 873, "시설관리  |  승강장", 33, paper, 1)
    for x in range(561, 989, 8):
        d.rectangle((x, 937, x + rng.randint(1, 6), 990), fill=paper)
    im.save(output)


if "--print-atlas" in sys.argv:
    print_shop(sys.argv[-1])
    sys.exit(0)


import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import numpy as np


bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/bench.glb"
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
    png = str(Path(temp) / "transit.png")
    subprocess.run([os.getenv("BENCH_PYTHON", "python3"), __file__, "--print-atlas", png], check=True)
    paper = material("Haejin print", 0.02, 0.53, bpy.data.images.load(png))

py, px = np.mgrid[:128, :128]
grain = rng.normal(0, 0.065, px.shape)
scratches = np.zeros_like(grain)
for _ in range(106):
    a, b = rng.integers(0, 123, 2)
    scratches[a, b : b + rng.integers(4, 45)] = rng.uniform(-0.31, 0.29)
powder = 0.89 + grain + scratches + 0.035 * np.sin(px * 0.33 + py * 0.16)
metal = material("Brushed alloy", 0.58, 0.32, powder, grain * 0.5 + scratches * 0.5)
fabric = material("Sealed vinyl", 0.06, 0.58, powder, grain * 1.3 + 0.06 * np.sin(0.98 * px) * np.cos(0.98 * py))
# Staggered stamped holes with an exposed bright edge and recessed interior.
rad = np.hypot((px + 8 * ((py // 16) % 2)) % 16 - 8, py % 16 - 8)
perforated = material(
    "Punched enamel",
    0.29,
    0.46,
    powder * np.clip((rad - 2.9) * 0.96, 0.065, 1.09),
    grain * 0.5 + np.clip((rad - 4) * 0.83, -0.81, 0),
)
mats = [metal, fabric, perforated, paper]
iron, tin, chrome, black, rubber = 0x455259, 0x9FACAC, 0xD9DDCE, 0x182226, 0x282E33
verts, faces, uvs, colors, slots = [], [], [], [], []


def point(p, c, uv=None, shade=1):
    x, y, z = p
    verts.append((x, -z, y))
    uvs.append(uv if uv is not None else ((x + 0.73 * z) / 213, (y + 0.31 * z) / 213))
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


def decal(center, u, v, w, h, top, bottom):
    o = V(center)
    ids = []
    for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        ids.append(
            point(
                o + u * (w * a * 0.5) + v * (h * b * 0.5),
                0xFFFFFF,
                (0.007 if a < 0 else 0.993, 1 - (bottom if b < 0 else top) / 1024),
            )
        )
    face(ids, 3)


def bolt(p, normal=Z, r=9):
    p = V(p)
    arc([p, p + normal * 3], r * 1.3, iron)
    arc([p + normal * 3, p + normal * 6], r, chrome, sides=6)
    arc([p + normal * 6, p + normal * 6.8], r * 0.5, black, sides=6)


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
    # Short-range contact between seat sections, fasteners and welds.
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


def backrest(cx, side, c):
    # A compound bend runs from the lumbar roll to the turned top edge.
    # Horizontal sections flare at the shoulders. U follows the stamped sheet.
    rows = []
    for y, w, d in [
        (526, 189, 104),
        (537, 224, 120),
        (561, 246, 132),
        (613, 253, 127),
        (673, 251, 111),
        (844, 253, 91),
        (1025, 264, 82),
        (1110, 268, 86),
        (1158, 257, 89),
        (1178, 244, 86),
        (1189, 212, 75),
    ]:
        row = []
        for t in [-1, -0.982, -0.937, -0.86, -0.74, -0.48, 0, 0.48, 0.74, 0.86, 0.937, 0.982, 1]:
            x = w * t
            edge = abs(t)
            front = d + 19 * t * t
            if edge > 0.98:
                front -= 8 if edge < 1 else 21
            if 0.86 < edge < 0.98:
                front += 5
            shade = 0.78 + 0.24 * (y - 526) / 663
            row.append(
                point((cx + x * side, y, side * front), chrome if 0.91 < edge < 0.98 else c, (x / 189, y / 189), shade)
            )
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            face([a[i], a[i + 1], b[i + 1], b[i]], 2 if 3 <= i <= 8 else 0)
    # Continuous spine behind the perforations, and a rubber lumbar insert.
    panel((cx, 853, side * 44), (494, 654, 44), iron, 0, 12, 53, steps=4)
    panel((cx, 610, side * 132), (430, 83, 41), rubber, 1, 15, 38, steps=4)
    panel((cx, 610, side * 151), (403, 61, 21), c, 1, 9, 27, steps=3)
    for t in [-1, 1]:
        bolt((cx + t * 217, 1071, side * 97), Z * side)
    if c == 0x90444A:
        panel((cx, 1002, side * 92), (402, 82, 19), rubber, 0, 6, 10)
        decal((cx, 1002, side * 103), X * side, Y, 391, 66, 705, 850)


def cushion(cx, s, c):
    panel((cx, 421, s * 343), (533, 60, 480), iron, 0, 14, 48, normal=Y, steps=3)
    panel((cx, 439, s * 339), (530, 42, 486), tin, 0, 10, 55, normal=Y, steps=3)
    panel((cx, 450, s * 340), (519, 25, 477), black, 0, 8, 56, normal=Y, steps=3)
    # Side bolsters roll around the front lip, dropping to the padded flat
    # center. The bag's lower surface is at 507 mm above the platform.
    rows = []
    for z, w, y in [
        (112, 202, 465),
        (121, 235, 485),
        (146, 253, 498),
        (197, 256, 501),
        (323, 256, 507),
        (481, 256, 514),
        (538, 252, 512),
        (565, 237, 497),
        (577, 206, 472),
        (578, 192, 450),
    ]:
        row = []
        for u in [-1, -0.97, -0.91, -0.72, 0, 0.72, 0.91, 0.97, 1]:
            rise = 8 * u * u - (26 if abs(u) == 1 else 9 if abs(u) > 0.96 else 0)
            row.append(
                point(
                    (cx - u * s * w, y + rise, s * z), c, (w * u / 153, z / 163), 0.7 + 0.32 * min(1, (z - 100) / 135)
                )
            )
        rows.append(row)
    # Sew the side and rear gussets down to the stamped steel tray.
    skin(rows, 1, False)
    edges = [row[0] for row in reversed(rows)] + rows[0][1:-1] + [row[-1] for row in rows]
    edge = []
    for i in edges:
        x, z, _ = verts[i]
        edge.append(point((x, 450, -z), c, shade=0.55))
    skin([edge, edges], 1, False)
    path = [
        (cx + s * a, 458, s * b)
        for a, b in [
            (-255, 130),
            (-255, 499),
            (-249, 539),
            (-218, 566),
            (-184, 576),
            (184, 576),
            (218, 566),
            (249, 539),
            (255, 499),
            (255, 130),
        ]
    ]
    arc(path, 4, rubber, 1, 6, width=Y)


# The two rows face away from a continuous central spine. This remains
# solid cover, including the space underneath the seats.
panel((0, 624, 0), (2860, 1104, 94), iron, 0, 14, 48, steps=4)
panel((0, 1216, 0), (2896, 124, 115), tin, 0, 17, 46, steps=4)
panel((0, 1208, 0), (2888, 84, 127), black, 0, 7, 34, steps=3)
panel((0, 1261, 0), (2893, 22, 132), chrome, 0, 7, 9)
for x in [-1142, 0, 1142]:
    panel((x, 23, 0), (194, 46, 1003), black, 1, 8, 34, normal=Y)
    panel((x, 52, 0), (168, 42, 996), tin, 0, 13, 39, normal=Y)
    for side in [-1, 1]:
        arc(
            [(x, 56, side * 376), (x, 93, side * 370), (x, 319, side * 166), (x, 371, side * 158)],
            64,
            iron,
            shape=0.44,
            ry=51,
        )
        for mark in [-1, 1]:
            bolt((x + mark * 45, 73, side * 446), Y, 12)
        panel((x, 327, side * 283), (171, 106, 418), iron, 0, 10, 19)
        bolt((x, 327, side * 492), Z * side, 16)

for side in [-1, 1]:
    panel((0, 363, side * 334), (2814, 104, 94), iron, 0, 9, 26)
    panel((0, 340, side * 375), (2791, 33, 24), black, 0)
    panel((0, 1208, side * 63), (2796, 48, 6), 0x48595D, 0, 2, 11)
    decal((0, 1208, side * 68), X * side, Y, 327, 54, 853, 1022)
    for i in range(5):
        x = (i - 2) * 566 * side
        color = [0x90444A, 0x42636A, 0x466971, 0x45646C, 0x4F6A72][i]
        backrest(x, side, color)
        cushion(x, side, color)
        for k in [-1, 1]:
            bolt((x + 200 * k, 1209, side * 66), Z * side, 8)
        if i != 2:
            for k in [-1, 0, 1]:
                panel((x + 16 * k, 1208, side * 67), (9, 24, 5), 0xD4AA72 if i == 0 else tin, 0, 1, 2)
    # Die-cast armrests. The handrail sweeps into welded saddles at each end.
    for x in [-1415, -849, 283, 1415]:
        arc(
            [
                (x, 399, side * 398),
                (x, 633, side * 441),
                (x, 670, side * 438),
                (x, 693, side * 427),
                (x, 706, side * 407),
                (x, 711, side * 382),
                (x, 711, side * 113),
                (x, 706, side * 67),
            ],
            25,
            tin,
            sides=10,
            shape=0.74,
            ry=22,
        )
        panel((x, 725, side * 266), (64, 41, 313), rubber, 1, 15, 29, normal=Y, steps=3)
        panel((x, 719, side * 425), (49, 8, 16), 0xC39D62, 0, 3, 4)
        panel((x, 412, side * 400), (58, 84, 76), iron, 0, 9, 20)
        bolt((x, 413, side * 439), Z * side)
bake("HaejinBench")


# On the first bench only, an abandoned iced coffee and a damp evening
# paper folded in half. The low edge curls down over the lip of the seat.
for layer in range(3):
    rows = []
    for j in range(18):
        v = j / 17
        row = []
        for i in range(22):
            u = i / 21
            x = (u - 0.5) * 368
            z = (0.5 - v) * 268
            p = x * 0.982 - z * 0.19 - 57
            q = 381 + z * 0.982 + x * 0.19
            h = 508 + (q - 240) * 0.033 + 1.9 * layer + 3 * abs(2 * u - 1)
            h += sin(v * 15 + u * 4) * 1.6 + 1.3 * cos(v * 34 - u * 7)
            h += max(0, 1 - v * 4 - u * 4) * 32 + 7 * max(0, 1 - abs(u - 0.55) * 20)
            shade = 0.76 + 0.11 * cos(u * 17 - v * 3) + 0.05 * sin(v * 75 + u * 8)
            row.append(
                point((p + 3 * layer, h, q + 1.5 * layer), 0xE1DCCD, (0.006 + u * 0.988, 0.321 + v * 0.672), shade)
            )
        rows.append(row)
    skin(rows, 3, False)

cup = V((179, 509, 372))


def lathe(profile, c, mat=1):
    rows = []
    for y, r in profile:
        row = [point(cup + V((cos(tau * j / 22) * r, y, -sin(tau * j / 22) * r)), c) for j in range(22)]
        rows.append(row + [row[0]])
    skin(rows, mat)


lathe([(0, 32), (4, 35), (11, 35), (117, 48), (141, 48)], 0x583620)
lathe([(25, 38), (27, 40), (98, 48), (100, 46)], 0xB58655)
lathe([(99, 46), (104, 47), (108, 47)], 0x503B2D)
lathe([(132, 49), (136, 51), (141, 51), (144, 49), (146, 46), (150, 43), (151, 39)], 0xBFC5B9, 0)
lathe([(151, 38), (153, 37), (154, 35), (154, 30), (153, 28)], 0x758988, 0)
lathe([(153, 19), (154, 18)], 0x93A5A6, 0)
arc([cup + V((8, 145, 3)), cup + V((28, 242, 9))], 4, 0x141817)
arc([cup + V((0, 59, 44)), cup + V((0, 59, 46))], 25, 0x1C4743, sides=22)
for i in range(3):
    panel(tuple(cup + V(((i - 1) * 11, 59, 47))), (6, 22 - i * 3, 3), 0xE5DCB9, 1, 1, 2)
bake("EveningEdition")

if os.getenv("BENCH_BLEND"):
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.getenv("BENCH_BLEND"))
bpy.ops.export_scene.gltf(
    filepath=str(out),
    export_format="GLB",
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
    export_animations=False,
)
print(out, out.stat().st_size)

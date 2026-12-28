"""Haejin night service. Generate the modular rolling stock in Blender.
Use METRO_PYTHON=python3 blender -b --factory-startup -P scripts/blackout-art/metro.py.
The separate print stage needs Pillow and a Hangul font (METRO_FONT).
Set METRO_BLEND to also save an editable source scene.
"""
from pathlib import Path
import os
import sys
import subprocess
import tempfile
import random
from math import sin, cos, tau, pi, sqrt, hypot


def graphics(file):
    from PIL import Image, ImageDraw, ImageFont

    im = Image.new("RGB", (1024, 1024), "#162731")
    d = ImageDraw.Draw(im)
    ink = "#202933"
    pale = "#e0dfcf"
    amber = "#ffc669"

    def text(x, y, label, size, color=pale, bold=0):
        font = ImageFont.truetype(os.getenv("METRO_FONT", "/System/Library/Fonts/AppleSDGothicNeo.ttc"), size)
        d.text((x, y), label, font=font, stroke_width=bold, fill=color)

    # Dot matrix destination display and the rolling stock number plate.
    d.rounded_rectangle((10, 12, 164, 190), 27, fill="#ac3556")
    text(27, 45, "08", 92, pale, 3)
    text(204, 22, "동 호 행", 115, amber, 4)
    text(687, 39, "DONGHO", 62, amber, 2)
    text(691, 113, "LAST TRAIN", 43, amber, 1)
    for i in range(0, 201, 5):
        d.line((0, i, 1024, i), fill="#35332b")
    for x in range(0, 1024, 5):
        d.line((x, 0, x, 200), fill="#1e282c")
    d.rectangle((0, 204, 1023, 349), fill="#d1d5ce")
    d.ellipse((24, 213, 150, 339), fill="#a82849")
    d.arc((35, 225, 139, 328), 210, 395, pale, 13)
    d.line((46, 260, 119, 299), pale, 14)
    text(177, 216, "해진교통", 82, ink, 3)
    text(528, 227, "HAEJIN  METRO", 50, ink, 1)
    text(535, 286, "08    /    HM  8204", 36, ink, 1)
    d.rectangle((0, 352, 1023, 520), fill="#deae4d")
    d.polygon([(44, 492), (118, 366), (191, 492)], ink)
    text(103, 391, "!", 75, amber, 3)
    text(237, 362, "출입문에 기대지 마세요", 67, ink, 2)
    text(244, 449, "DO  NOT  LEAN  AGAINST  THE  DOOR", 37, ink, 1)
    d.rectangle((0, 524, 1023, 726), fill="#e4dfcc")
    text(22, 538, "비상 통화", 79, ink, 3)
    text(26, 638, "EMERGENCY  CALL", 42, ink, 1)
    d.rounded_rectangle((460, 549, 1006, 706), 16, fill="#a43942")
    text(512, 571, "승무원 연결", 79, pale, 2)
    d.rectangle((0, 730, 1023, 1023), fill="#dad7c5")
    d.line((28, 918, 1005, 918), "#a32846", 19)
    for i, label in enumerate(["해진", "동호", "강남", "한강"]):
        x = 106 + i * 258
        text(x - 53, 777, label, 59, ink, 2)
        d.ellipse((x - 29, 889, x + 29, 947), fill="#a32846")
        d.ellipse((x - 15, 903, x + 15, 933), fill="#f0eaeb" if i else amber)
    im.save(file)


if "--print-atlas" in sys.argv:
    graphics(sys.argv[-1])
    sys.exit(0)


import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/metro.glb"
out.parent.mkdir(parents=True, exist_ok=True)
rng = random.Random(414)
steel, alloy, shell, bright = 0x606F77, 0x9BA8A9, 0xBFC8C2, 0xE7E9DD
rim, rubber, black = 0x36444D, 0x232C32, 0x10161E
pink, safety, ink = 0xB53157, 0xFFBF4E, 0x132430
BODY, GLASS, PRINT, LIGHTS = range(4)


def material(name, metallic, roughness):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (1, 1, 1, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return m


def texture(m, img):
    img.pack()
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = img
    shader = m.node_tree.nodes.get("Principled BSDF")
    m.node_tree.links.new(t.outputs["Color"], shader.inputs["Base Color"])


metal = material("MetroSteel", 0.36, 0.36)
glass = material("MetroGlass", 0.29, 0.24)
printwork = material("MetroTransfers", 0.05, 0.45)
light = material("MetroLamps", 0, 0.22)
mats = [metal, glass, printwork, light]
with tempfile.TemporaryDirectory() as temp:
    image = str(Path(temp) / "metro.png")
    subprocess.run([os.getenv("METRO_PYTHON", "python3"), __file__, "--print-atlas", image], check=True)
    texture(printwork, bpy.data.images.load(image))

# Weathering is applied in car-space so brush marks line up on adjacent stampings.
noise = np.random.default_rng(727)
y, x = np.mgrid[:256, :256]
tile = 0.9 + noise.normal(0, 0.043, x.shape) + 0.04 * np.cos(y * 1.91) + 0.026 * np.sin(y * 0.19 + x * 0.056)
for _ in range(400):
    a, b = noise.integers(0, 256, 2)
    tile[a, b : b + noise.integers(2, 68)] *= noise.uniform(0.46, 1.36)
for _ in range(34):
    a, b = noise.integers(0, 256, 2)
    tile[a : a + noise.integers(4, 66), b : b + noise.integers(1, 5)] *= noise.uniform(0.75, 1.0)
img = bpy.data.images.new("Brushed steel", width=256, height=256, alpha=False)
img.pixels.foreach_set(np.stack([tile, tile, tile, np.ones_like(tile)], axis=2).clip(0, 1).astype("f").ravel())
texture(metal, img)

vertices, faces, slots, uvs, colors = [], [], [], [], []
# Surface coordinates, in mm. U runs along the platform and V runs up.
# X increases *into* the car. Front faces point toward the platform.
def point(u, v, x, c, shade=1, uv=None):
    vertices.append((x, -u, v))
    colors.append(tuple((((c >> k) & 255) / 255) ** 2.2 * shade for k in [16, 8, 0]))
    uvs.append(uv if uv is not None else ((u + x * 0.31) / 811, (v - x * 0.47) / 811))
    return len(vertices) - 1


def face(ids, slot=BODY):
    faces.append(ids)
    slots.append(slot)


def ring(u, v, x, w, h, r, c, shade=1, n=2):
    row = []
    r = min(r, w * 0.5 - 0.1, h * 0.5 - 0.1)
    for k in range(4):
        a = u + (1 if k in [0, 3] else -1) * (w * 0.5 - r)
        b = v + (1 if k < 2 else -1) * (h * 0.5 - r)
        for i in range(n):
            t = (k + i / (n - 1)) * pi / 2
            row.append(point(a + r * cos(t), b + r * sin(t), x, c, shade))
    return row


def bridge(start, end, slot=BODY):
    for i in range(len(start)):
        face([start[i - 1], start[i], end[i], end[i - 1]], slot)


def panel(u, v, x, w, h, d, c, r=6, edge=3, n=2, slot=BODY):
    # A folded flange ending in a brighter rolled edge.
    e = min(edge, r * 0.87, d * 0.82, w * 0.21, h * 0.21)
    a = ring(u, v, x + d, w, h, r, c, 0.52, n)
    b = ring(u, v, x + e, w, h, r, c, 0.95, n)
    f = ring(u, v, x, w - 2 * e, h - 2 * e, max(0.5, r - e), c, 1.13, n)
    bridge(a, b, slot)
    bridge(b, f, slot)
    face(f, slot)


def sign(u, v, x, w, h, top, bottom):
    face(
        [
            point(
                u + s * w / 2,
                v + t * h / 2,
                x,
                0xFFFFFF,
                1,
                (0.005 if s < 0 else 0.995, 1 - (top if t > 0 else bottom) / 1024),
            )
            for s, t in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ],
        PRINT,
    )


def bar(a, b, r, c, n=8, slot=BODY):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.orthogonal().normalized()
    across = axis.cross(side)
    rows = []
    for p in [a, b]:
        row = []
        for i in range(n):
            t = -tau * i / n
            row.append(point(*(p + side * (r * cos(t)) + across * (r * sin(t))), c))
        rows.append(row)
    bridge(*rows, slot)
    face(list(reversed(rows[0])), slot)
    face(rows[1], slot)


def rivet(u, v, x, r=9):
    bar((u, v, x + 1), (u, v, x - 4), r, bright, 6)
    bar((u, v, x - 4), (u, v, x - 5), r * 0.48, black, 6)


def glass_panel(u, v, x, w, h, r):
    # Trim layers are real geometry and keep catching the moving key light.
    profiles = [
        (82, 37, steel),
        (59, 13, bright),
        (46, 8, alloy),
        (40, 3, rubber),
        (18, 0, black),
        (8, 4, rim),
        (0, 27, black),
    ]
    for j, (extent, depth, c) in enumerate(profiles):
        row = ring(u, v, x + depth, w + extent, h + extent, r + extent / 2, c, 1, 5)
        if j:
            bridge(previous, row)
        previous = row
    glass_row = ring(u, v, x + 26, w, h, r, 0xFFFFFF, 1, 5)
    for i in glass_row:
        _, z, y = vertices[i]
        uvs[i] = ((-z - u) / w + 0.5, (y - v) / h + 0.5)
    face(glass_row, GLASS)


def export_mesh(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for m in mats:
        mesh.materials.append(m)
    for p, slot in zip(mesh.polygons, slots):
        p.material_index = slot
        p.use_smooth = len(p.vertices) == 4 and slot == BODY
    uv = mesh.uv_layers.new(name="Carriage")
    uv.data.foreach_set("uv", np.array([uvs[l.vertex_index] for l in mesh.loops], dtype="f").ravel())
    tree = BVHTree.FromPolygons(vertices, faces)
    pigment = mesh.color_attributes.new(name="Wear", type="BYTE_COLOR", domain="POINT")
    rays = []
    for i in range(14):
        k = (i + 0.5) / 14
        rays.append((cos(i * 2.4) * sqrt(k), sin(i * 2.4) * sqrt(k), sqrt(1 - k)))
    for vert, c in zip(mesh.vertices, colors):
        n = vert.normal
        a = n.orthogonal().normalized()
        b = n.cross(a)
        coverage = 0
        for x, y, z in rays:
            d = tree.ray_cast(vert.co + n * 0.78, a * x + b * y + n * z, 94)[3]
            if d is not None:
                coverage += 1 - d / 94
        exposure = 1 - 0.72 * coverage / len(rays)
        pigment.data[vert.index].color = tuple(v * exposure for v in c) + (1,)
    for vert in mesh.vertices:
        vert.co *= 0.001
    mesh.update()
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    for table in [vertices, faces, colors, slots, uvs]:
        table.clear()


# One six-metre bay is instanced 16 times. Preserve the two-metre opening.
for s in [-1, 1]:
    u = 2010 * s
    glass_panel(u, 1609, 9384, 1780, 1065, 93)
    panel(u, 1012, 9369, 1925, 39, 64, alloy, 14, 9)
    panel(u, 2133, 9390, 1708, 23, 38, steel)
    panel(u, 1888, 9391, 1761, 24, 37, steel)
    panel(u, 1881, 9383, 1761, 8, 12, bright)
    panel(u, 2391, 9394, 1961, 29, 141, rim)
    panel(u, 2625, 9441, 1952, 210, 97, shell, 18)
    panel(u, 838, 9381, 1957, 21, 53, bright)
    panel(u, 614, 9383, 1957, 17, 50, rim)
    panel(u, 216, 9401, 1934, 95, 132, rim)
    panel(u, 208, 9384, 1852, 19, 37, alloy)
    for i in range(4):
        panel(u, 381 + i * 46, 9404, 1923, 24, 47, alloy)
    panel(2974 * s, 1458, 9354, 52, 2206, 109, steel)
    panel(2980 * s, 1446, 9349, 16, 2183, 18, bright)
    for y in [337, 682, 1054, 2032, 2451, 2775]:
        rivet(2975 * s, y, 9347, 9)
    panel(s * 1009, 1208, 9342, 102, 2148, 201, alloy, 13, 9)
    panel(s * 975, 1210, 9339, 21, 2130, 55, black)
    panel(s * 1049, 1475, 9333, 16, 1626, 23, bright)
    panel(s * 1328, 2625, 9429, 474, 147, 46, steel, 12)
    for i in range(5):
        panel(s * 1328, 2576 + i * 25, 9423, 410, 14, 29, rubber)
    if s == 1:
        sign(2225, 2620, 9435, 723, 108, 206, 348)
    panel(s * 942, 2244, 9314, 134, 149, 58, rim, 23, 12, 3)
    panel(s * 942, 2244, 9308, 95, 92, 11, pink, 26, 7, 4, LIGHTS)
    for y in (331, 2113):
        rivet(s * 1001, y, 9331, 12)
panel(0, 2325, 9365, 1860, 56, 160, rubber)
panel(0, 2350, 9352, 1914, 36, 64, bright)
panel(0, 2877, 9412, 5984, 51, 132, rim)
panel(0, 2915, 9398, 5990, 43, 121, alloy)
panel(0, 3118, 9404, 5981, 123, 143, shell)
bar((-2993, 3196, 9479), (2993, 3196, 9479), 28, steel)
panel(0, 3432, 9552, 5991, 90, 201, steel)
panel(0, 3611, 9914, 3998, 249, 552, rim, 44, 23, 4)
for i in range(11):
    panel(-1428 + i * 286, 3631, 9875, 214, 120, 83, black, 9)
panel(0, 2681, 9412, 1796, 405, 93, rubber, 45, 13, 4)
panel(0, 2681, 9399, 1736, 365, 41, black, 26, 4, 3)
sign(0, 2681, 9385, 1680, 328, 1, 200)
export_mesh("DoorBay")


def leaf(x):
    panel(0, 1197, x, 976, 2158, 38, shell, 19, 7, 3)
    for s in [-1, 1]:
        panel(s * 471, 1198, x - 16, 32, 2167, 46, rubber)
        panel(s * 447, 1218, x - 18, 10, 2054, 19, bright)
        for y in [277, 975, 2153]:
            rivet(s * 423, y, x - 6)
    glass_panel(0, 1565, x - 48, 637, 971, 76)
    panel(0, 705, x - 19, 901, 249, 27, pink)
    panel(0, 849, x - 14, 906, 27, 18, steel)
    panel(0, 221, x - 12, 896, 158, 17, steel)
    for i in range(3):
        panel(0, 184 + i * 35, x - 19, 815, 11, 23, alloy)
    panel(0, 939, x - 13, 596, 123, 28, rubber, 18, 6, 3)
    sign(0, 939, x - 21, 573, 100, 355, 517)
    # A shallow recessed service latch at belt height.
    panel(0, 459, x - 9, 190, 85, 19, steel, 16, 6, 3)
    panel(0, 459, x - 14, 166, 63, 19, black, 19, 5, 3)
    bar((-68, 463, x - 18), (68, 463, x - 18), 13, alloy)
    for u in [-58, 58]:
        rivet(u, 461, x - 30, 7)


leaf(9373)
export_mesh("ShutLeaf")
leaf(9268)
export_mesh("SlidingLeaf")

# A full-depth boarding vestibule seen once the two animated leaves part.
# Keep the center clear. The existing boarding trigger, marker and door
# lights are forward of the jambs and remain visible from the platform.
panel(0, 1460, 12812, 5750, 2672, 81, shell, 76, 21, 4)
panel(0, 1490, 12793, 1900, 2568, 44, alloy, 40, 18, 4)
for s in [-1, 1]:
    panel(480 * s, 1299, 12750, 943, 2246, 54, shell, 23, 15, 4)
    glass_panel(480 * s, 1675, 12681, 656, 955, 80)
    panel(480 * s, 894, 12717, 876, 141, 46, pink)
    panel(s * 17, 1310, 12703, 27, 2254, 57, black)
    sign(480 * s, 1109, 12705, 673, 113, 355, 517)
    # Keep grab loops at a believable shoulder-and-arm reach.
    bar((1060 * s, 2555, 10460), (2860 * s, 2555, 10460), 31, alloy)
    for j in range(5):
        u = (1230 + j * 362) * s
        bar((u, 2555, 10460), (u, 2205, 10460), 17, bright)
        for a, b in zip([(0, 2214), (-79, 2084), (79, 2084)], [(-79, 2084), (79, 2084), (0, 2214)]):
            bar((u + a[0], a[1], 10460), (u + b[0], b[1], 10460), 16, safety)
    for j in range(5):
        u = s * (610 + j * 533)
        panel(u, 1021, 11710, 508, 617, 381, 0x26607A, 45, 18, 4)
        panel(u, 704, 11251, 526, 225, 619, 0x2C6072, 55, 25, 4)
        panel(u, 597, 11245, 526, 34, 451, alloy, 11, 5, 3)
    panel(s * 1487, 428, 11279, 2351, 327, 811, rim, 15)
    for h in [320, 1440, 2570]:
        bar((865 * s, h - 39, 10800), (865 * s, h + 39, 10800), 53, alloy)
    # Outer door controls and high-visibility grab rails.
    panel(s * 1092, 1447, 9314, 101, 451, 81, rim, 15, 5, 3)
    bar((1085 * s, 809, 9224), (1085 * s, 1941, 9224), 22, safety)
    for y in [809, 1941]:
        bar((1085 * s, y, 9224), (1085 * s, y, 9395), 20, steel)
    panel(s * 1295, 897, 9360, 405, 120, 54, black)
    sign(s * 1295, 897, 9353, 385, 80, 526, 723)
    panel(s * 1092, 1447, 9308, 60, 239, 32, steel)
    panel(s * 1122, 2249, 9342, 140, 47, 70, bright, 8, 6, 2, LIGHTS)
    bar((-2800, 2706, 11200 + s * 513), (2800, 2706, 11200 + s * 513), 41, bright, 9, LIGHTS)
panel(0, 2543, 12611, 2065, 295, 198, rim, 30, 9, 3)
sign(0, 2543, 12587, 1920, 263, 731, 1019)
panel(0, 252, 12719, 1944, 128, 73, rim)
panel(0, 2204, 9340, 1738, 66, 90, rubber)
panel(0, 2211, 9328, 1489, 29, 51, bright, 4, 1, 2, LIGHTS)
for j in range(6):
    panel(0, 157, 9292 + 48 * j, 1870, 17, 28, alloy, 5, 3)
export_mesh("Vestibule")

if os.getenv("METRO_BLEND"):
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.getenv("METRO_BLEND"))
bpy.ops.export_scene.gltf(
    filepath=str(out),
    export_format="GLB",
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
    export_animations=False,
)
print(out, out.stat().st_size)

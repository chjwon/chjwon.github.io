"""Haejin night shift. Run with CONVOY_PYTHON pointing at Python with Pillow,
CONVOY_FONT for an alternate Hangul face, CONVOY_BLEND for source output.
All three mounts are in metres in the game. Model in mm, with Y up.
"""
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
import os
import subprocess
import sys
import tempfile


def print_shop(path):
    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (1024, 1024), "#f3edd6")
    d = ImageDraw.Draw(img)
    navy, teal, red, gold = "#142e3e", "#0f555b", "#bd3624", "#ffd667"
    cream, paper, blue = "#fff6dc", "#f3edd6", "#174c85"
    font = os.getenv("CONVOY_FONT", "/System/Library/Fonts/AppleSDGothicNeo.ttc")

    def text(x, y, words, size, col=navy, weight=1):
        d.text((x, y), words, font=ImageFont.truetype(font, size), fill=col, stroke_width=weight, anchor="mm")

    # The signaller's shift sheet, with the three inspections in walking order.
    d.rectangle((0, 0, 1023, 143), teal)
    d.ellipse((34, 24, 130, 120), "#ba255c")
    text(82, 69, "8", 73, cream, 3)
    text(461, 68, "해진역  야간 근무표", 76, cream, 3)
    text(893, 48, "815", 43, gold, 2)
    text(895, 94, "HAEJIN", 26, cream)
    d.line((36, 278, 986, 278), navy, 5)
    text(159, 210, "신호 담당", 53)
    text(466, 209, "한서진", 79, blue, 3)
    d.ellipse((616, 154, 724, 262), outline=red, width=6)
    d.ellipse((625, 163, 715, 253), outline=red, width=2)
    text(671, 208, "확인", 39, red, 2)
    text(863, 184, "야간  2조", 34)
    text(862, 231, "16:00 – 00:00", 31, navy, 0)
    for k, (name, pos) in enumerate([("A", "서쪽 배전반"), ("B", "동쪽 배전반"), ("C", "서쪽 전환기")]):
        x = 70 + 335 * k
        d.ellipse((x - 39, 296, x + 39, 374), navy)
        text(x, 333, name, 51, cream, 2)
        text(x + 145, 334, pos, 40, navy, 2)
        if k < 2:
            d.line([x + 257, 318, x + 273, 334, x + 257, 350], teal, 8)
    d.line((36, 393, 986, 393), navy, 3)
    text(145, 454, "인계 사항", 49)
    d.rectangle((286, 419, 992, 501), "#ffe39a")
    text(643, 458, "동호행 막차 전  정비반 철수", 53, red, 2)

    # The carbon copy clipped to the first cabinet. The final inspection
    # hasn't been initialled yet when the lights go out.
    d.rectangle((0, 540, 348, 605), red)
    text(174, 573, "배전반  점검표", 41, cream, 2)
    text(174, 646, "해진역   A – 01", 36, navy, 2)
    for i, title in enumerate(["절연 저항", "비상 전원", "표시등", "접지 상태", "막차 신호"]):
        y = 691 + i * 51
        text(101, y + 22, title, 30)
        d.line((8, y, 339, y), navy, 2)
        if i < 4:
            x = 261 + i * 4
            d.line([(x - 27, y + 18), (x - 9, y + 35), (x + 27, y - 7)], blue, 6)
    d.line((8, 946, 339, 946), navy, 2)
    d.line((212, 691, 212, 946), navy, 2)
    text(176, 982, "신호 담당    한 서 진", 30)

    # Etched owner label on the tea flask, helmet badge and route annunciators.
    d.rectangle((358, 541, 1023, 701), cream)
    d.rounded_rectangle((372, 551, 1010, 686), 18, outline=red, width=6)
    text(481, 620, "신호", 72, red, 3)
    d.line((592, 559, 592, 681), red, 6)
    text(797, 616, "한서진", 105, navy, 6)
    d.rectangle((358, 710, 1023, 846), navy)
    d.ellipse((381, 719, 499, 837), cream)
    d.rectangle((426, 731, 455, 824), teal)
    d.rectangle((394, 762, 487, 793), teal)
    text(750, 775, "선로 정비반", 91, cream, 4)
    d.rectangle((358, 854, 1023, 1023), "#d6e1de")
    for i, title in enumerate(["서측", "동측", "열차"]):
        text(465 + i * 224, 940, title, 82, navy, 5)
    img.save(path)


if "--atlas" in sys.argv:
    print_shop(sys.argv[-1])
    sys.exit(0)

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import X, Y, Z, V, bpy, bake, arc, panel, point, face, skin, decal, material, mats, rng, save
import numpy as np


# Soft scratches and mineral residue on powder coat and painted steel.
grain = rng.normal(0, 0.04, (64, 64))
for _ in range(61):
    y, x = rng.integers(0, 64, 2)
    grain[y, x : x + int(rng.integers(2, 17))] += rng.uniform(-0.26, 0.12)
mats.append(material("Transit enamel", 0.24, 0.39, 0.95 + grain, 0.36 * grain))
with tempfile.TemporaryDirectory() as tmp:
    img = str(Path(tmp) / "Haejin.png")
    subprocess.run([os.getenv("CONVOY_PYTHON", "python3"), __file__, "--atlas", img], check=True)
    mats.append(material("Shift forms", 0.03, 0.68, bpy.data.images.load(img)))
mats.append(material("Indication", 0.14, 0.24))

iron, steel, zinc = 0x333F45, 0x819293, 0xD4D7C9
rubber, black, tan = 0x242F34, 0x101921, 0xC3A87D
teal, blue, ivory = 0x13555A, 0x36577C, 0xFFF1CC
red, gold, brass = 0xB93727, 0xFFAA21, 0xD19B50
navy = 0x203B48


def plate(x, y, z, w, h, d, c, r=4, bevel=1):
    panel((x, y, z), (w, h, d), c, 0, bevel, r, Z, X, 3)


def axle(p, q, r, c, k=12):
    arc([p, q], r, c, sides=k, width=Y if p[1] == q[1] else X)


def stud(x, y, z):
    axle((x, y, z), (x, y, z + 2), 7, rubber)
    axle((x, y, z + 1), (x, y, z + 6), 5, zinc, 6)
    plate(x, y, z + 6, 6, 1.4, 0.5, iron)


# The switchboard keeps the existing sheet intact underneath it so that a
# failed model request never costs the player their only copy of the route.
plate(0, 0, 12, 730, 594, 27, iron, 16, 4)
plate(0, 0, 24, 722, 586, 13, steel, 14, 3)
plate(0, 0, 30, 701, 565, 9, teal, 11, 3)
plate(0, 10, 36, 682, 393, 11, black, 5, 2)
plate(0, 10, 41, 669, 378, 6, tan)
plate(0, 10, 44, 662, 354, 2, ivory)
decal((0, 10, 45.6), 655, 340, Z, X, (4, 4, 1020, 531), 1)
# Steel slide runners and four spring clips retaining the shift sheet.
for side in [-1, 1]:
    x = side * 337
    for y in [-200, 234]:
        stud(x, y, 36)
    plate(x, 10, 45, 9, 380, 6, zinc)
    for y in [-144, 166]:
        plate(x - 16 * side, y, 48, 49, 21, 5, steel, 3, 2)
        stud(x, y, 50)
    for i in range(8):
        plate(side * (181 + 16 * i), 244, 36, 6, 37, 4, black)
# Warm under-shelf light and translucent lens. Leave room for the grille.
plate(0, 273, 48, 360, 19, 50, iron, 6, 3)
plate(0, 264, 55, 314, 6, 32, zinc)
plate(0, 259, 55, 303, 6, 23, ivory)
plate(0, 233, 37, 213, 30, 7, iron)
for i in range(18):
    plate(-93 + i * 11, 234, 41, 6, 15, 2, steel)
for i, x in enumerate([-219, 0, 219]):
    plate(x, -231, 39, 209, 78, 10, rubber, 6, 2)
    plate(x - 32, -231, 45, 118, 63, 5, zinc)
    u = 364 + 224 * i
    decal((x - 32, -231, 48.5), 113, 60, Z, X, (u, 869, u + 195, 1009), 1)
    axle((x + 55, -231, 43), (x + 55, -231, 54), 30, steel, 20)
    axle((x + 55, -231, 54), (x + 55, -231, 58), 24, black, 20)
    arc([(x + 55, -231, 58), (x + 55, -231, 63)], 19, ivory, 2, sides=20)
    for s in [-1, 1]:
        plate(x + 55 + s * 19, -231, 62, 3, 29, 4, zinc)
bake("ShiftCase")


# A hinged clipboard hangs on the side of A. The bottom of the paper
# bows away from its backing, lifting a little at the lower right corner.
for s in [-1, 1]:
    plate(s * 97, 117, -25, 31, 47, 48, iron)
plate(0, 0, -4, 274, 392, 8, blue, 12, 3)
plate(0, -6, 2, 256, 354, 5, tan)
plate(0, -9, 5, 253, 351, 2, ivory)
rows = []
for j in range(14):
    row = []
    for i in range(10):
        u, v = i / 9, j / 13
        lift = (1 - v) ** 4 * (10 * u + 23 * u ** 12)
        z = 7 + lift + 1.4 * cos(10 * u + 5 * v) * (1 - v)
        row.append(
            point(
                (244 * u - 122, 307 * v - 176, z),
                0xFFFFFF,
                ((3 + 341 * u) / 1024, 1 - (1018 - 472 * v) / 1024),
                1 - 0.07 * (1 - v),
            )
        )
    rows.append(row)
skin(rows, 1, False)
plate(0, 167, 8, 132, 39, 10, steel, 7, 2)
plate(0, 160, 15, 117, 26, 8, zinc, 5, 2)
axle((-61, 166, 17), (61, 166, 17), 6, iron)
for s in [-1, 1]:
    stud(s * 42, 184, 1)
    arc([(s * 49, 158, 13), (s * 49, 138, 15), (s * 30, 138, 15), (0, 137, 15)], 3, zinc)
    for y in [-64, 88]:
        plate(134, y, 1, 18, 16, 14, iron)
axle((135, -107, 7), (135, 101, 7), 6, red)
axle((135, -123, 7), (135, -105, 7), 4, brass)
axle((135, 101, 7), (135, 122, 7), 6, zinc)
bake("RelayCard")


# The crate has two steel ribs 23 mm proud of its wooden lid. A folded
# blue work cloth is tucked below the helmet. Its hem bends across the
# inner rib. Give the cloth a stitched edge and two faded woven stripes.
def towel(u, v, top):
    x = -438 + 269 * u + 6 * sin(v * 7.6) + 4 * cos(v * 14)
    z = 212 - 402 * v + 7 * sin(u * 8)
    fold = 13 * sin(7 * u + 18 * v) + 9 * cos(29 * u + 15 * v)
    return V((x, 5.6 + fold * 0.19 if top else (-0.3 if x >= -252 else -22.9), z))


for top in (0, 1):
    rows = []
    for j in range(17):
        v = (j if top else 16 - j) / 16
        row = []
        for i in range(14):
            u = i / 13
            dye = 0x2F566D if (i + j) % 3 else 0x345973
            row.append(point(towel(u, v, top), dye, shade=0.72 + 0.28 * cos(7 * u)))
        rows.append(row)
    skin(rows, 0, False)
# Close the cloth at the folds.
for k in range(4):
    rows = []
    for level, c in [(0, 0x172C3A), (0.3, 0x274A5A), (0.73, 0x406A7D), (1, 0x385C72)]:
        row = []
        for j in range(17):
            t = j / 16
            u, v = [(t, 0), (1, t), (1 - t, 1), (0, 1 - t)][k]
            pos = towel(u, v, 0).lerp(towel(u, v, 1), level)
            pos.z += sin(level * 4) * 3
            row.append(point(pos, c))
        rows.append(row)
    skin(rows, 0, False)
for v in [0.006, 0.032, 0.045]:
    path = [towel(i / 13, v, 1) + Y * 1.2 for i in range(14)]
    arc(path, 1.6 if v > 0.01 else 2.8, 0x819798 if v > 0.01 else navy, width=Y, sides=5)
# The fluted rubber base keeps the flask planted on the bare lid.
def local(x, z, a):
    u = V((cos(a), 0, -sin(a)))
    n = V((sin(a), 0, cos(a)))
    return V((x, 0, z)), u, n


def revolved(base, rings, c, sides=36):
    p, u, n = base
    rows = []
    for y, r in rings:
        row = []
        for i in range(sides):
            a = tau * i / sides
            row.append(point(p + Y * y + u * r * sin(a) + n * r * cos(a), c))
        rows.append(row + [row[0]])
    skin(rows, 0)


def band(base, r, rz, y0, y1, a, c, uv=None):
    # Conform each printed transfer to the rolled metal or ABS underneath.
    p, u, n = base
    rows = []
    steps = max(4, int(18 * a))
    for j, y in enumerate((y0, y1)):
        row = []
        for i in range(steps + 1):
            t = a * (2 * i / steps - 1)
            q = p + u * r * sin(t) + n * rz * cos(t) + Y * y
            tex = None
            if uv:
                left, top, right, bottom = uv
                tex = ((left + (right - left) * i / steps) / 1024, 1 - (top if j else bottom) / 1024)
            row.append(point(q, c, tex))
        rows.append(row)
    skin(rows, 1 if uv else 0, False)


hat = local(-330, -27, 0.42)
p, u, n = hat


def helmet(rings, c):
    rows = []
    for y, r, rz, lip in rings:
        row = []
        for i in range(48):
            a = tau * i / 48
            front = max(0, cos(a)) ** 3
            q = p + u * r * sin(a) + n * (rz * cos(a) + front * lip) + Y * (y - front * lip * 0.21)
            row.append(point(q, c))
        rows.append(row + [row[0]])
    skin(rows, 0)


helmet([(6, 101, 124, 0), (9, 109, 129, 0), (22, 110, 130, 0)], rubber)
helmet(
    [
        (17, 116, 140, 35),
        (20, 124, 143, 39),
        (26, 125, 144, 39),
        (29, 114, 134, 5),
        (35, 113, 133, 0),
        (73, 112, 132, 0),
        (94, 109, 128, 0),
        (113, 102, 120, 0),
        (133, 91, 107, 0),
        (151, 74, 88, 0),
        (163, 56, 68, 0),
        (173, 31, 40, 0),
        (176, 12, 14, 0),
    ],
    gold,
)
helmet([(19, 124.5, 143.5, 39), (22, 125.5, 144.5, 39)], brass)
band(hat, 113.5, 133.5, 37, 71, pi, navy)
band(hat, 114.1, 134.1, 42, 64, 2.92, ivory)
band(hat, 115, 135, 35, 73, 0.687, 0xFFFFFF, (364, 717, 1015, 841))
# Crown ribs, a rubber catch at either ear and punched side vents.
for side in [-1, 1]:
    a = side * 1.62
    front = n * cos(a) + u * sin(a)
    across = u * cos(a) - n * sin(a)
    for j in range(6):
        q = p + front * 108 + across * (j - 2.5) * 10 + Y * 87
        panel(q, (5, 14, 6), black, 0, 1, 2, front, across)
    q = p + front * 115 + Y * 45
    panel(q, (52, 32, 8), navy, 0, 2, 6, front, across)
    panel(q + front * 5, (36, 19, 6), zinc, 0, 2, 3, front, across)
    panel(q + front * 9, (27, 12, 4), black, 0, 1, 3, front, across)
    for x in [-17, 17]:
        arc([q + front * 4 + across * x, q + front * 10 + across * x], 4, steel, sides=10, width=Y)
for dx in [-39, 0, 39]:
    high = (1 - (dx / 114) ** 2) ** 0.5
    path = [
        p + u * dx + Y * (67 + 108 * high * sin(a * pi / 28)) + n * 131 * high * cos(a * pi / 28)
        for a in range(2, 27)
    ]
    arc(path, 5 if dx else 14, gold, sides=10, width=u, ry=6)
# Buckles at both ends of the lamp band and safety stripes on the crown.
for s in (-1, 1):
    axis = (u * s * 0.76 + n * 0.65).normalized()
    tangent = Y.cross(axis)
    center = p + u * s * 83 + n * 93 + Y * 54
    panel(center, (24, 38, 11), navy, 0, 2, 4, axis, tangent)
    panel(center + axis * 6, (15, 26, 6), steel, 0, 2, 3, axis, tangent)
    panel(center + axis * 10, (7, 21, 3), black, 0, 0.7, 1, axis, tangent)
    for i in range(3):
        start = 0.75 + i * 0.13
        rows = []
        for y, h in [(79, 1.01), (103, 0.983)]:
            row = []
            for j in range(3):
                a = start + 0.034 * j + (y - 79) * 0.0048
                row.append(point(p + u * (113 * s * sin(a) * h) + n * (132 * cos(a) * h) + Y * y, ivory))
            rows.append(row if s > 0 else row[::-1])
        skin(rows, 0, False)

origin = local(376, -48, 0.122)
flask = (origin[0] - Y * 28.8, origin[1], origin[2])
p, u, n = flask
revolved(flask, [(6, 52), (10, 57), (25, 57), (26, 55)], rubber)
for i in range(36):
    a = tau * i / 36
    d = (n * cos(a) + u * sin(a)) * 56.6
    arc([p + d + Y * 11, p + d + Y * 23], 1.4, iron, sides=5)
revolved(flask, [(23, 54), (27, 55), (208, 55), (215, 53), (227, 46), (241, 41)], red)
for y, r, h, c in [
    (26, 56, 8, zinc),
    (37, 55.4, 2, brass),
    (204, 55.7, 4, zinc),
    (214, 53.7, 3, brass),
    (235, 44, 12, zinc),
    (242, 47, 9, rubber),
    (249, 53, 6, black),
    (254, 54, 5, zinc),
]:
    revolved(flask, [(y, r), (y + h, r)], c, 32)
revolved(flask, [(257, 53), (284, 52), (289, 49), (290, 42), (287, 40)], iron)
revolved(flask, [(287, 39.5), (289, 39.5)], zinc)
for j in range(32):
    a = tau * j / 32
    v = n * cos(a) + u * sin(a)
    arc([p + v * 52 + Y * 262, p + v * 51 + Y * 283], 1.8, steel, sides=5, width=u)
# An injection-moulded folding bail projects away from the antenna.
for y in [78, 182]:
    panel(p + u * 54 + Y * y, (25, 21, 19), iron, 0, 3, 4, u, -n)
    arc([p + u * 60 + Y * y, p + u * 66 + Y * y], 5, zinc, sides=8, width=Y)
arc(
    [p + u * x + Y * y for x, y in [(61, 182), (80, 181), (87, 171), (87, 90), (82, 78), (61, 78)]],
    9,
    rubber,
    sides=10,
    shape=0.58,
    width=n,
    ry=6,
)
for y in range(93, 171, 11):
    arc([p + u * 87 + Y * y, p + u * 87 + Y * (y + 4)], 9.8, iron, sides=8, width=n, ry=6.5)
# A strip of tape pressed onto curved metal, with two lifting corners.
rows = []
for j in range(4):
    v = j / 3
    row = []
    for i in range(25):
        f = i / 24
        a = -1.17 + f * 2.36
        r = 56.1 + 2.64 * f ** 15 * v ** 4 + 1.71 * (1 - f) ** 16 * (1 - v) ** 2
        q = p + (n * cos(a) + u * sin(a)) * r + Y * (155 + 34 * v - 7 * f + 0.44 * cos(a * 16))
        row.append(point(q, 0xFFFFFF, ((363 + 648 * f) / 1024, 1 - (691 - v * 144) / 1024)))
    rows.append(row)
skin(rows, 1, False)
# Small irregular chips in the coating, concentrated at the two seams.
for k in range(94):
    a = rng.uniform(-1.52, 1.53)
    y = rng.choice([43.0, 199.0, 132.0]) + rng.uniform(-6.0, 4.0)
    w, h = rng.uniform(1, 7), rng.uniform(0.4, 1.9)
    q = p + Y * y + (n * cos(a) + u * sin(a)) * 55.6
    x = u * cos(a) - n * sin(a)
    face(
        [
            point(q + x * i * w + Y * j * h, steel if k % 4 else zinc)
            for i, j in [(-0.5, 0), (0.5, -0.35), (0.16, 0.17), (-0.02, 0.57)]
        ],
        0,
    )
# The body has two pressed rings below the label and a little exposed brass.
for y in [57, 64, 71]:
    revolved(flask, [(y, 54.5), (y + 1, 56.3), (y + 3, 56.3), (y + 5, 54.5)], 0x8F3326)
bake("NightDesk")

# The three separate nodes use their local mounting points in Three.js.
# Lay them out apart in Blender for editing. The importer places each
# node at its in-game fixture and never imports this display arrangement.
bpy.data.objects["ShiftCase"].location = (0, 0.42, 0.46)
bpy.data.objects["RelayCard"].location = (0.56, 0.42, 0.35)
save("shift")

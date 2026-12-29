"""Dongho arcade. Each counter is exported in its own recessed frame.

Millimetres in the shop frame. +Z faces the main passage. Paper,
phone, menu and bindings use a shared 1024 by 2048 print atlas from mall-bookshop.ts.
"""
from math import cos, pi, sin
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, cable, loft
from rifle import BACK, RIGHT, TOP, begin, offset, panel, rotated, spin, stud

rng = Random(480)
wood = art.material("Lacquer", 0xFFFFFF, 0.15, 0.54, 0.41)
wood.name = "Varnish"
art.print_ink.name = "Newsprint"
light = art.material("Enamel", 0xFFFFFF, 0.1, 0.3, 0)
light.name = "Porcelain"
paper = art.print_ink, 0xFFFFFF
tube = light, 0xFFE8B8
shade = light, 0x2DB57D
ink, leather, oak, teak, brass, bronze, green, cream, red, silver, board = [
    (wood, c)
    for c in (
        0x161F21,
        0x4D3224,
        0x986440,
        0x74412B,
        0xCE9654,
        0x895733,
        0x204239,
        0xDFD4B9,
        0x9F3026,
        0x95A3A4,
        0x222729,
    )
]
cloth = [(wood, c) for c in (0xDFCA98, 0x1A494E, 0xA74D3C, 0x81343A, 0x484959, 0xE0D9BD)]
uv = {}


def slab(col, x, y, z, w, h, d, bevel=0):
    panel(col, (x, y, z), BACK, w, h, d, 0, bevel)


def print_face(origin, frame, w, h, rect, curl=0):
    # Facing the aisle. Turn up the free corners of the clipped pages.
    x, y, width, height = rect
    nu, nv = (10, 7) if curl else (1, 1)
    p = art.part
    for j in range(nv + 1):
        for i in range(nu + 1):
            s, t = i / nu, j / nv
            rise = curl * ((1 - t) ** 3 * (0.68 + 0.31 * cos(s * 5)) + 0.06 * sin(t * 19 + s * 2))
            k = p.vertex(offset(origin, frame, (s - 0.5) * w, (t - 0.5) * h, rise))
            uv[k] = ((x + s * width) / 1024, 1 - (y + (1 - t) * height) / 2048)
            if j and i:
                p.face([k - nu - 2, k - nu - 1, k, k - 1], paper, bool(curl))


def finish(name):
    # Expand the contact bake radius to 68 mm for shelving and paper stacks.
    art.part.points = [tuple(v / 4 for v in p) for p in art.part.points]
    art.part.finish(name)
    mesh = bpy.data.objects[name].data
    mesh.transform(Matrix.Scale(0.004, 4))
    for i, loop in enumerate(mesh.loops):
        if loop.vertex_index in uv:
            mesh.uv_layers[0].data[i].uv = uv[loop.vertex_index]
    uv.clear()


def cover(x, y, z, w, h, title, tilt=0):
    pose = rotated(BACK, tilt)
    p = (x, y, z)
    panel(cream, p, pose, w - 3, h - 3, 29)
    panel(cloth[title % len(cloth)], offset(p, pose, 0, 0, 15), pose, w + 4, h + 4, 4)
    print_face(offset(p, pose, 0, 0, 18), pose, w, h, (title * 128 + 4, 484, 120, 196))


titles = []
deck = Random(320)


def next_title():
    if not titles:
        titles.extend(range(16))
        deck.shuffle(titles)
    return titles.pop()


def shelf(x, y, z, w, height):
    # A run of books, an occasional gap and a leaning last volume.
    left = x - w / 2
    while True:
        width = rng.randint(36, 76)
        if left + width > x + w / 2 - 80:
            break
        h = height - rng.randint(14, 91)
        depth = rng.randint(112, 156)
        end = z - rng.randint(2, 24)
        center = left + width / 2
        slab(rng.choice(cloth), center, y + h / 2, end - depth / 2, width, h, depth)
        print_face((center, y + h / 2, end + 1), BACK, width - 1, h - 2, (64 * next_title() + 4, 692, 56, 232))
        left += width + 2
    a = -0.21
    h = height - 64
    pose = rotated(BACK, a)
    p = (left + 22 + h * 0.105, y + h / 2, z - 92)
    panel(cream, p, pose, 40, h, 136)
    print_face(offset(p, pose, 0, 0, 69), pose, 39, h - 2, (64 * next_title() + 4, 692, 56, 232))


def joinery():
    slab(leather, 0, 1365, -631, 3680, 2160, 27)
    for x in (-1816, -895, -30, 1816):
        slab(teak, x, 1375, -323, 48, 2150, 603, 5)
        slab(brass, x, 1370, -18, 21, 2140, 11, 2)
        for y in (352, 1059, 1847, 2380):
            stud(bronze, (x, y, -9), BACK, 7, 8, 8)
    for x, width in [(-1355, 866), (-463, 810)]:
        slab(ink, x, 1343, -408, width, 2100, 49)
        for i in range(5):
            y = 371 + 397 * i
            slab(oak, x, y - 20, -239, width, 40, 390, 4)
            slab(brass, x, y - 15, -42, width, 8, 6)
            slab(tube, x, y - 44, -72, width - 56, 8, 15)
            if (i == 0 and x < -1000) or (i == 2 and x > -1000) or i == 4:
                for k in range(3):
                    cover(
                        x + (k - 1) * 249,
                        y + 172,
                        -125,
                        211,
                        329,
                        (i * 2 + k + int(x > -1000) * 3) % 8,
                        (k - 1) * 0.024,
                    )
            else:
                shelf(x, y, -79, width - 9, 359)
            if i in (1, 4):
                slab(bronze, x, y - 15, -32, 257, 61, 12, 3)
                print_face((x, y - 15, -25), BACK, 243, 51, (4 + 256 * (i == 4), 936, 248, 84))
    slab(green, 908, 633, -385, 1764, 694, 436)
    for i in range(2):
        y = 373 + i * 305
        slab(oak, 906, y - 22, -216, 1762, 45, 391, 5)
        slab(tube, 906, y - 48, -65, 1680, 9, 23)
        for j in range(8):
            cover(175 + 209 * j, y + 135, -84, 181, 265, (j + i * 3) % 8)
        slab(brass, 907, y + 37, -52, 1777, 16, 19, 2)
    slab(teak, 910, 1005, -322, 1769, 92, 620, 11)
    slab(oak, 910, 1055, -322, 1769, 20, 624, 6)
    for y in (987, 1036):
        slab(brass, 910, y, -10, 1770, 6, 8)
    slab(green, 911, 1714, -589, 1764, 1303, 42)
    slab(oak, 912, 1723, -454, 1733, 36, 267, 3)
    shelf(905, 1741, -357, 1715, 310)
    # Roller stopped halfway down.
    for j in range(7):
        slab(board, 914, 2370 - j * 53, -227, 1769, 56, 30, 6)
        slab(silver, 914, 2386 - j * 53, -211, 1769, 3, 3)
    slab(bronze, 915, 2013, -222, 1765, 49, 68, 8)
    for x in (215, 1520):
        slab(brass, x, 2013, -180, 90, 46, 23, 3)
        stud(ink, (x, 2013, -164), BACK, 12, 12, 12)
    slab(ink, 0, 2399, -180, 3658, 62, 348, 4)
    slab(brass, 0, 2405, -10, 3658, 28, 18, 4)
    slab(tube, -935, 2365, -110, 1693, 14, 39)


def cashier():
    # Register, cash drawer and customer readout.
    slab(board, 342, 1102, -270, 461, 74, 343, 10)
    slab(ink, 344, 1102, -98, 419, 48, 20, 5)
    slab(silver, 343, 1103, -83, 118, 15, 21, 3)
    for dx in range(5):
        panel(cream, (341, 1154 + 22 * dx, -150 - 53 * dx), BACK, 373, 33, 66, 0, 5)
    slab(cream, 341, 1203, -409, 379, 162, 142, 9)
    slab(ink, 345, 1305, -409, 334, 78, 67, 4)
    print_face((345, 1305, -374), BACK, 292, 49, (516, 936, 248, 84))
    for i in range(6):
        for j in range(4):
            slab(red if i == 5 else ink, 213 + i * 49, 1177 + 22 * j, -149 - j * 53, 43, 18, 43, 3)
    # Hour and minute hands frozen at the moment the power went out.
    p = (313, 1548, -501)
    spin(ink, p, BACK, [(-70, 0), (-70, 168), (0, 168), (3, 0)], 32)
    spin(brass, p, BACK, [(0, 140), (0, 167), (14, 164), (19, 143)], 36)
    stud(cream, p, BACK, 144, 18, 36)
    for j in range(12):
        fr = rotated(BACK, j * pi / 6)
        panel(ink, offset(p, fr, 0, 118, 11), fr, 7, 29 if j % 3 == 0 else 15, 3)
    for length, angle, z in [(91, 0.017, 14), (126, pi / 15, 18), (130, -1.56, 23)]:
        fr = rotated(BACK, angle)
        panel(red if z > 20 else ink, offset(p, fr, 0, length / 2 - 23, z), fr, 4 if z > 20 else 10, length, 4)
    stud(bronze, (313, 1548, -470), BACK, 14, 19, 12)
    # A stack of returns, a take-away cup and a pencil jar.
    for i in range(6):
        frame = rotated(TOP, rng.uniform(-0.134, 0.124))
        origin = (1290 + rng.randint(-31, 31), 1083 + 36 * i, -298)
        panel(cream, origin, frame, 235, 287, 29)
        for sign in (-1, 1):
            panel(cloth[i], offset(origin, frame, 0, 0, sign * 16), frame, 245, 295, 4)
    spin(cream, (750, 1065, -179), TOP, [(0, 0), (0, 37), (129, 51), (129, 0)], 16)
    spin(teak, (750, 1065, -179), TOP, [(45, 40), (45, 46), (96, 52), (96, 42)], 16)
    stud(ink, (750, 1195, -179), TOP, 54, 16, 16, 4)
    spin(green, (975, 1065, -383), TOP, [(0, 0), (0, 52), (110, 52), (110, 46), (12, 43), (12, 0)], 14)
    for j in range(5):
        a = j * 1.26
        cable(
            rng.choice([cream, red, brass]),
            [(975, 1076, -383), (975 + cos(a) * 53, 1238 + j * 9, -383 + sin(a) * 56)],
            6,
            6,
        )
    # Banker's lamp. Revolved enamel shade and warm diffuser.
    x, z = 1601, -285
    spin(brass, (x, 1065, z), TOP, [(0, 0), (0, 120), (28, 117), (38, 101), (60, 42), (68, 0)], 24)
    stud(brass, (x, 1231, z), TOP, 19, 224, 12)
    for side in (-1, 1):
        cable(brass, [(x, 1314, z), (x + side * 127, 1347, z), (x + side * 127, 1440, z)], 9)
    spin(shade, (x, 1440, z), TOP, [(-59, 159), (-30, 151), (45, 103), (61, 76), (61, 0), (-59, 0)], 32)
    stud(brass, (x, 1382, z), TOP, 162, 9, 32)
    stud(tube, (x, 1375, z), TOP, 148, 11, 32)
    stud(brass, (x, 1507, z), TOP, 33, 16, 12)
    cable(brass, [(x - 72, 1376, z + 87), (x - 72, 1260, z + 87)], 4)
    stud(bronze, (x - 72, 1250, z + 87), TOP, 9, 18, 12)


def notes():
    # Ripped from a drawing pad, clipped to the lowered roller.
    p = (983, 1660, -125)
    fr = rotated(BACK, -0.069)
    print_face(p, fr, 947, 533, (5, 184, 502, 288), 53)
    for x in (-328, 328):
        panel(bronze, offset(p, fr, x, 328, -44), fr, 8, 160, 8)
        panel(bronze, offset(p, fr, x, 356, -73), fr, 25, 53, 61)
        stud(brass, offset(p, fr, x, 356, -38), BACK, 8, 13, 8)
        panel(ink, offset(p, fr, x, 257, -18), fr, 63, 34, 53, 0, 4)
        panel(brass, offset(p, fr, x, 272, 11), fr, 28, 53, 4)
    # The original lightbox remains behind this replacement fascia.
    print_face((0, 2860, -15), BACK, 3620, 626, (4, 4, 1016, 168))
    for y in (2539, 3181):
        slab(brass, 0, y, -14, 3616, 18, 13, 3)
    for x in (-1820, 1820):
        slab(brass, x, 2860, -13, 17, 659, 15, 2)
    for x in (-1660, -635, 380, 1650):
        stud(bronze, (x, 3181, -6), BACK, 6, 7, 8)


def reply():
    # Rail, cork backing and a shielded battery light under the blind.
    slab(board, 0, 0, 12, 3280, 1655, 22, 4)
    slab((wood, 0xA97853), 0, 0, 27, 3148, 1524, 16, 6)
    for side in (-1, 1):
        slab(bronze, side * 1592, 0, 29, 72, 1623, 43, 7)
        slab(brass, side * 1569, 0, 52, 10, 1491, 4)
        slab(bronze, 0, side * 792, 30, 3240, 71, 46, 5)
        for y in (-780, -424, 0, 424, 780):
            stud(silver, (side * 1592, y, 54), BACK, 12, 13, 12, 3)
            slab(ink, side * 1592, y, 61, 16, 4, 3)
        for dx in (-688, 688):
            x = side * 780 + dx
            slab(ink, x, 739, 71, 85, 90, 105, 5)
            slab(silver, x, 758, 128, 59, 22, 9, 2)
        slab(green, side * 780, 759, 93, 1443, 83, 127, 7)
        slab(tube, side * 780, 715, 117, 1312, 22, 77, 4)
    # Letters, pins and slips with individual contact and curl.
    slab(green, -754, 541, 42, 1463, 284, 13, 4)
    print_face((-754, 541, 50), BACK, 1455, 275, (6, 1294, 434, 124))
    for x, y, angle, w, h, rect in [
        (-743, 4, 0.029, 1243, 675, (4, 1029, 443, 253)),
        (510, -83, -0.091, 996, 560, (517, 184, 502, 288)),
    ]:
        frame = rotated(BACK, angle)
        p = (x, y, 44)
        print_face(p, frame, w, h, rect, 35)
        for side in (-1, 1):
            at = offset(p, frame, side * w * 0.39, h * 0.47, 7)
            panel((wood, 0xC9AA6F), at, rotated(frame, side * 0.24), 146, 54, 9)
            stud(red, offset(at, frame, 0, 0, 13), BACK, 15, 35, 10, 4)
    messages = [
        (-1290, -534, 0),
        (-963, -567, 1),
        (-567, -571, 2),
        (-237, -544, 3),
        (204, -608, 4),
        (552, -578, 5),
        (955, -590, 6),
        (1314, -578, 7),
        (169, 474, 8),
        (511, 532, 9),
        (895, 485, 10),
        (1284, 548, 11),
        (1309, 169, 12),
        (1273, -204, 13),
    ]
    for x, y, index in messages:
        frame = rotated(BACK, rng.uniform(-0.19, 0.19))
        p = (x, y, 43)
        rect = (464 + index % 4 * 140, 1027 + index // 4 * 103, 133, 95)
        print_face(p, frame, 284, 217, rect, 21)
        stud(rng.choice([green, brass, red]), offset(p, frame, rng.uniform(-70, 70), 88, 10), BACK, 14, 28, 8, 3)
    cable(ink, [(1620, 738, 51), (1691, 680, 56), (1702, 256, 51), (1803, 124, 47), (1837, -186, 44)], 12)
    slab(board, 1837, -263, 40, 212, 359, 78, 6)
    slab(green, 1837, -268, 84, 194, 277, 23, 5)
    for j in range(5):
        slab(ink, 1837, -315 - 15 * j, 97, 151, 7, 7)
    stud(tube, (1881, -178, 96), BACK, 12, 14, 12)


# Both counters are recessed into existing collision planes. Local z=0
# faces the aisle, y=0 is the stone floor. Keep the playable side clear.
jade, teal, wall, cobalt, iron, porcelain, enamel, coral, rubber, tin = [
    (wood, c)
    for c in (0x267676, 0x103F46, 0x6F8985, 0x293E4E, 0x51616D, 0xD6DACF,
              0xBF562B, 0xDF372C, 0x1E2123, 0xA59E89)
]
ice = light, 0xD3FFF4
status = light, 0xB6EDA7


def phone():
    # Cast frame with a folded acoustic liner, rain hood and a recessed
    # illuminated sign, like the surviving public phones near the subway.
    slab(ink, 0, 1380, -589, 2000, 2278, 34)
    slab(wall, 0, 1315, -554, 1812, 2062, 50)
    for x in range(-8, 9):
        slab(teal, x * 103, 1286, -525, 11, 2015, 11)
    for s in (-1, 1):
        x = s * 937
        slab(teal, x, 1382, -282, 93, 2286, 574, 11)
        slab(jade, x, 1382, -17, 113, 2298, 76, 14)
        slab(silver, x + s * 42, 1382, 13, 12, 2248, 14, 3)
        for row in (324, 605, 1952, 2409):
            stud(tin, (x, row, 22), BACK, 15, 9, 8)
            panel(ink, (x, row, 28), rotated(BACK, 0.91 * row), 18, 3, 5)
        # Baffled side panels prevent the return faces looking hollow
        # while the opening camera moves past the edge of the recess.
        for j in range(7):
            slab(jade, x - s * 44, 1230, -146 - j * 56, 24, 1780, 32)
    slab(ink, 0, 2341, -227, 1801, 359, 489, 15)
    slab(jade, 0, 2490, -44, 1940, 85, 168, 13)
    slab(teal, 0, 2164, -58, 1876, 51, 161, 6)
    print_face((0, 2330, 22), BACK, 1743, 263, (523, 1444, 497, 88))
    slab(ice, 0, 2132, -205, 1491, 22, 61, 7)
    for x in (-821, 821):
        slab(rubber, x, 2120, -238, 108, 56, 428)
        for j in range(5):
            slab(iron, x, 2115, -74 - j * 78, 123, 62, 24)
    slab(teal, 0, 287, -284, 1880, 84, 558, 6)
    for i in range(3):
        slab(iron, 0, 323, -90 - 35 * i, 1326, 14, 18, 3)
    # The dropped receiver hangs by its ferrule. The sound and display
    # share a clock. The card reader is still partly raised.
    slab(teal, 0, 856, -317, 1772, 106, 418, 11)
    slab(silver, 0, 861, -151, 1742, 79, 128, 13)
    slab(ink, 0, 989, -316, 716, 229, 221, 24)
    panel(ink, (0, 1438, -359), BACK, 720, 1001, 328, 44, 13)
    panel(jade, (0, 1436, -219), BACK, 693, 979, 168, 51, 13)
    panel(porcelain, (5, 1448, -150), BACK, 623, 889, 59, 27, 9)
    # Left hook, coin return and push-button keypad on a rolled lip.
    panel(iron, (-186, 1498, -122), BACK, 173, 573, 32, 14, 6)
    for y in (1322, 1697):
        panel(ink, (-186, y, -110), BACK, 151, 164, 29, 28, 9)
        stud(rubber, (-186, y, -94), BACK, 58, 20, 12)
    for s in (-1, 1):
        slab(tin, -186 + s * 45, 1608, -74, 23, 42, 134, 5)
    slab(silver, -186, 1595, -34, 103, 31, 16, 5)
    panel(teal, (103, 1740, -108), BACK, 345, 144, 36, 9, 6)
    print_face((103, 1740, -87), BACK, 305, 96, (525, 1542, 246, 70))
    slab(ink, 106, 1602, -103, 311, 62, 54, 8)
    slab(jade, 106, 1602, -72, 251, 38, 17, 4)
    slab(ink, 106, 1604, -62, 215, 13, 4)
    slab(status, 263, 1604, -87, 23, 23, 15, 5)
    panel(iron, (92, 1389, -112), BACK, 290, 338, 61, 14, 5)
    for j in range(4):
        for i in range(3):
            x, y = 12 + i * 79, 1504 - j * 75
            slab(rubber, x, y, -76, 71, 66, 32)
            slab(silver, x, y, -61, 65, 61, 22, 6)
            print_face((x, y, -49), BACK, 53, 48, (528 + i * 54, 1624 + j * 50, 48, 44))
    panel(coral, (-194, 1123, -91), BACK, 143, 75, 66, 12, 9)
    print_face((-194, 1123, -56), BACK, 120, 52, (695, 1626, 130, 55))
    slab(ink, 91, 1125, -94, 249, 91, 55, 7)
    slab(iron, 94, 1115, -64, 219, 44, 20, 4)
    for x in (-276, 277):
        for y in (1056, 1835):
            stud(tin, (x, y, -116), BACK, 15, 15, 8)
    # Black earpiece, loud red bakelite shell and recessed mouthpiece.
    cable(rubber, [(-334, 1125, -210), (-419, 1100, -159), (-501, 955, -90),
                   (-524, 927, -70), (-540, 878, -58), (-549, 751, -58)], 13, 7)
    p = (-562, 584, -57)
    frame = rotated(BACK, -0.112)
    panel(coral, p, frame, 75, 335, 63, 21, 14)
    for sy in (-1, 1):
        ear = offset(p, frame, 0, sy * 155, 0)
        spin(coral, ear, frame, [(-43, 0), (-43, 41), (-29, 65), (32, 73), (42, 65), (42, 0)], 12)
        spin(rubber, ear, frame, [(39, 0), (39, 66), (59, 64), (63, 57), (55, 32), (55, 0)], 12)
        for j in range(7):
            a = j * 2 * pi / 7
            stud(iron, offset(ear, frame, 23 * cos(a), 23 * sin(a), 57), frame, 5, 6, 6)
    # Municipal telephone notice above the right side of the ledge.
    slab(teal, 626, 1482, -488, 421, 734, 84, 8)
    print_face((626, 1482, -444), BACK, 388, 697, (838, 1542, 181, 331))
    for y in (1107, 1870):
        slab(silver, 627, y, -437, 427, 27, 28, 4)
    slab(ink, -612, 1347, -484, 404, 825, 73, 8)
    for y in range(9):
        slab(teal, -612, 1039 + y * 77, -440, 383, 32, 42, 4)
    cable(tin, [(-609, 1760, -468), (-609, 1876, -468), (-484, 1989, -468),
                (370, 1989, -468), (434, 2060, -468), (434, 2195, -468)], 14, 7)
    # Throwaway cup with its sleeve and lid on the ledge.
    spin(cream, (574, 911, -222), TOP, [(0, 0), (0, 62), (165, 83), (165, 0)], 14)
    spin(teal, (574, 911, -222), TOP, [(37, 64), (37, 74), (126, 84), (126, 75)], 14)
    stud(ink, (574, 1086, -222), TOP, 88, 28, 14, 6)


def cooker(x, z, layers):
    # Rolled seams and clasp handles on the stacking aluminium trays.
    spin(iron, (x, 945, z), TOP, [(0, 0), (0, 188), (16, 203), (102, 201), (102, 0)], 12)
    for j in range(layers):
        y = 1047 + j * 97
        spin(silver if j % 2 else tin, (x, y, z), TOP, [
            (0, 200), (0, 215), (71, 215), (80, 226), (97, 222), (97, 201),
        ], 16)
        for sign in (-1, 1):
            slab(iron, x + sign * 213, y + 42, z, 37, 52, 80, 6)
            slab(ink, x + sign * 246, y + 53, z, 49, 22, 132, 5)
    y = 1047 + layers * 97
    spin(silver, (x, y, z), TOP, [(0, 0), (0, 222), (13, 220), (78, 81), (78, 0)], 18)
    stud(iron, (x, y + 91, z), TOP, 28, 42, 12)
    stud(ink, (x, y + 116, z), TOP, 57, 29, 12, 5)


def kitchen():
    # Tiled recess behind a rolling grille stuck at an angle. The front
    # plane and the old shutter share the same non-playable shop boundary.
    slab(ink, 0, 1342, -1386, 5538, 2648, 48)
    slab(teal, 0, 1343, -1352, 5400, 2233, 28)
    for x in range(-11, 12):
        slab(ink, x * 230, 1343, -1330, 8, 2230, 16)
    for j in range(8):
        slab(ink, 0, 962 + 192 * j, -1320, 5430, 9, 12)
    for sign in (-1, 1):
        slab(iron, sign * 2720, 1325, -688, 51, 2580, 1379)
        slab(silver, sign * 2684, 1325, -688, 43, 2610, 1360)
        slab(tin, sign * 2600, 852, -663, 89, 1667, 1285)
    # Weathered fascia, stitched valance and the last two lanterns.
    slab(ink, 0, 3018, 156, 4315, 827, 104, 18)
    slab(enamel, 0, 3007, 212, 4214, 788, 62, 13)
    print_face((0, 3007, 245), BACK, 4122, 736, (4, 1444, 511, 91))
    for s in (-1, 1):
        slab(brass, 0, 3007 + s * 380, 249, 4232, 26, 21, 3)
        for x in (-1972, -1175, -500, 500, 1175, 1972):
            stud(tin, (x, 3007 + s * 380, 263), BACK, 13, 8, 8)
    slab(teak, 0, 609, -524, 5388, 664, 776)
    for j in range(36):
        x = -2538 + 145 * j
        slab(oak if j % 3 else bronze, x, 570, -97, 138, 657, 95)
    slab(iron, 0, 927, -567, 5353, 40, 1007)
    slab(silver, 0, 940, -81, 5356, 76, 69, 7)
    for x in (-2527, -1640, -700, 0, 700, 1640, 2527):
        stud(tin, (x, 945, -40), BACK, 11, 10, 8)
    # Hinged hatch at the back counter, a used chopping board, stacked
    # takeaway containers, squeeze bottles and a hanging row of strainers.
    slab(ink, -692, 1294, -1278, 2301, 761, 29, 7)
    for x in (-1251, -175):
        slab(cobalt, x, 1299, -1242, 1036, 681, 42, 5)
        slab(iron, x, 1196, -1194, 924, 396, 68)
        slab(tin, x, 1466, -1196, 999, 25, 66)
    slab(oak, 567, 981, -434, 809, 69, 505, 6)
    for i in range(3):
        origin = (343 + i * 186, 1017, -550)
        spin([cream, coral, brass][i], origin, TOP, [(0, 0), (0, 68), (212, 68), (235, 49), (235, 0)], 12)
        spin(ink, origin, TOP, [(221, 0), (221, 46), (260, 50), (267, 23), (352, 9), (352, 0)], 12)
    for j in range(6):
        fr = rotated(TOP, 0.03 * sin(j * 2.3))
        panel(cream, (1444, 978 + 56 * j, -380), fr, 466, 315, 55, 18)
        panel(porcelain, (1444, 994 + 56 * j, -380), fr, 481, 332, 12, 27)
    slab(iron, 94, 1793, -850, 1571, 42, 65, 6)
    for j in range(5):
        x = -485 + 285 * j
        slab(iron, x, 1603, -850, 34, 409, 18)
        slab(teak, x, 1697, -850, 53, 209, 32, 5)
        spin(silver, (x, 1330, -850), BACK, [(-40, 0), (-40, 55), (10, 99), (26, 95), (7, 58), (6, 0)], 14)
    for x, layers in [(-980, 3), (-450, 2)]:
        cooker(x, -327, layers)
    # Enamel tariff and a crooked blind. Keep it clear of the steamers.
    slab(teak, -1909, 1456, -327, 985, 1068, 72, 8)
    print_face((-1909, 1456, -289), BACK, 901, 994, (6, 1551, 452, 490))
    for x in (-2334, -1488):
        stud(brass, (x, 1920, -282), BACK, 20, 13, 8)
    for j in range(10):
        frame = rotated(BACK, -0.048)
        origin = (0, 2461 - j * 55, -155)
        panel(iron, origin, frame, 5394, 56, 34)
        panel(tin, offset(origin, frame, 0, 23, 18), frame, 5378, 5, 3)
    panel(ink, (0, 1922, -155), rotated(BACK, -0.048), 5376, 71, 67, 0, 9)
    for x in (-1743, 1362):
        panel(silver, (x, 1922 - x * 0.048, -109), rotated(BACK, -0.048), 240, 69, 51, 0, 5)
    slab(tube, -432, 1870, -355, 1812, 44, 75, 9)
    # A stove-warmed paper lantern has flattened brass ribs top and base.
    for x in (1091, 1798):
        y = 1578 + (x - 1091) * 0.077
        pos = (x, y, -197)
        stud(ink, (x, 1869, -197), TOP, 8, 284, 8)
        spin((light, 0xEF6B32), pos, TOP, [(-205, 0), (-190, 91), (-148, 131),
             (-80, 144), (80, 144), (148, 131), (190, 91), (205, 0)], 12)
        for s in (-1, 1):
            stud(ink, (x, y + s * 191, -197), TOP, 102, 44, 16)
            for h, r in [(65, 148), (127, 140), (160, 125)]:
                spin(bronze, (x, y + s * h, -197), TOP, [(-6, r - 11), (-6, r), (6, r), (6, r - 11)], 12)
    slab(teal, 0, 615, -31, 2257, 479, 51, 7)
    print_face((0, 615, -3), BACK, 2194, 419, (481, 1927, 538, 103))


def tailor():
    # A half-finished winter coat is still under the needle when the
    # travelling bank of fluorescent lamps finds this counter.
    slab(ink, 0, 1397, -846, 4205, 2162, 28)
    for x in (-2079, 2079):
        slab(teak, x, 1380, -435, 38, 2131, 810)
        slab(brass, x, 1380, -31, 21, 2131, 14)
    slab(ink, 0, 2402, -419, 4188, 83, 780)
    slab(oak, 0, 351, -423, 4169, 64, 784, 8)
    # Draper's bolts, the top shelf and samples on a brass rail.
    palette = [cobalt, green, cloth[0], cloth[3], tin, teal, cloth[5]]
    for j in range(24):
        x = -1949 + 169 * j
        h = 1257 + 132 * sin(9.4 + j * 2.78)
        slab(palette[(j * 3 + j // 6) % 7], x, 823 + h / 2, -677, 151, h, 196)
        slab(cream, x, 823 + h - 145, -574, 151, 53, 14)
        slab(ink, x, 823 + h - 156, -565, 104, 9, 5)
    slab(teak, 0, 806, -683, 4128, 34, 233)
    slab(brass, 0, 797, -569, 4128, 19, 33)
    slab(brass, 0, 1871, -575, 4157, 33, 69, 6)
    # Thread bobbins in rows, wound on the same core.
    for y in (1250, 1498, 1746):
        slab(oak, 1532, y - 23, -360, 1028, 37, 340)
        for j in range(6):
            p = (1125 + 153 * j, y, -318)
            spin(palette[(j + 2 * int(y / 248)) % 7], p, TOP,
                 [(0, 0), (0, 67), (14, 61), (146, 61), (159, 67), (159, 0)], 8)
    # One canvas dress form and a second in a pleated vermilion dress.
    for i, x in enumerate((-1690, -971)):
        z = -319
        stud(ink, (x, 410, z), TOP, 237, 51, 14)
        stud(brass, (x, 776, z), TOP, 25, 701, 10)
        loft(cream if i == 0 else cloth[4], [
            (1101, 231, 158, z, x), (1242, 234, 163, z, x),
            (1427, 156, 129, z, x), (1575, 190, 152, z, x),
            (1704, 211, 156, z, x), (1813, 256, 138, z, x),
            (1843, 243, 111, z, x), (1906, 93, 89, z, x),
            (2014, 76, 78, z, x),
        ], steps=19, rumple=2)
        stud(brass, (x, 2010, z), TOP, 84, 18, 12)
        stud(teak, (x, 2054, z), TOP, 44, 71, 12)
        for sign in (-1, 1):
            stud(oak, (x + 246 * sign, 1787, z), RIGHT, 92, 23, 12)
        if i:
            loft((wood, 0xA83E32), [(640, 317, 244, z, x), (697, 311, 240, z, x),
                 (1063, 264, 199, z, x), (1294, 234, 177, z, x), (1433, 174, 143, z, x)],
                 steps=25, rumple=14)
            loft(brass, [(1400, 183, 158, z, x), (1453, 179, 152, z, x)], steps=19)
            for y in range(1500, 1840, 73):
                stud(brass, (x, y, z + (158 if y < 1790 else 138)), BACK, 15, 15, 9)
        else:
            # The measuring tape lies over the left shoulder.
            frame = rotated(BACK, -0.057)
            panel(brass, (x - 86, 1465, -151), frame, 39, 787, 8)
            for j in range(17):
                panel(ink, offset((x - 86, 1465, -151), frame, -6, -356 + j * 45, 5),
                      frame, 26 if j % 5 == 0 else 14, 6, 3)
    slab(oak, 782, 931, -337, 2528, 91, 539, 9)
    slab(teak, 782, 626, -393, 2474, 508, 381)
    for j in range(3):
        slab(bronze, 781, 476 + 157 * j, -198, 2398, 143, 76)
        for x in (-40, 1620):
            slab(brass, x, 490 + 157 * j, -144, 240, 28, 58, 5)
    # Old black enamel machine with a spoked handwheel and presser foot.
    slab(ink, 243, 1001, -276, 894, 56, 332, 12)
    slab(brass, 243, 1021, -276, 883, 17, 333)
    panel(ink, (511, 1198, -270), BACK, 199, 387, 215, 56, 11)
    panel(ink, (230, 1330, -270), BACK, 734, 159, 238, 48, 13)
    slab(brass, 261, 1337, -150, 527, 16, 11)
    panel(iron, (-50, 1277, -278), BACK, 179, 253, 240, 47, 13)
    stud(tin, (-50, 1119, -234), TOP, 17, 201, 10)
    slab(silver, -65, 1048, -234, 66, 18, 116, 4)
    spin(ink, (691, 1329, -264), RIGHT, [(-35, 129), (-35, 165), (38, 165), (38, 129)], 19)
    for j in range(3):
        panel(silver, (691, 1329, -264), rotated(RIGHT, pi * j / 3), 288, 24, 34)
    stud(brass, (657, 1329, -264), RIGHT, 47, 200, 11)
    stud(brass, (378, 1481, -275), TOP, 22, 191, 11)
    stud(coral, (378, 1491, -275), TOP, 58, 119, 11)
    cable(cream, [(378, 1547, -275), (-60, 1441, -185), (-58, 1145, -155)], 3, 4)
    # Under the needle, wrap a cloth over the front lip of the workbench.
    prev = []
    for j, (y, z) in enumerate([(1038, -426), (1040, -222), (1044, -145), (995, -51),
                                 (926, -36), (766, -66), (578, -51)]):
        row = []
        for i in range(17):
            t = i / 16
            fold = sin(32 * t + j * 0.32)
            row.append(art.part.vertex(Vector((
                -315 + t * 571 + j * 3, y + (21 if j == 6 else 4) * fold, z + 13 * fold,
            ))))
            if prev and i:
                art.part.face([prev[i - 1], row[i - 1], row[i], prev[i]], cloth[1], True)
        prev = row
    # The tailor left her customers a note on the cabinet.
    frame = rotated(BACK, 0.038)
    p = (1018, 645, -123)
    print_face(p, frame, 1037, 352, (471, 1829, 351, 88), 25)
    for x in (-366, 366):
        panel(brass, offset(p, frame, x, 165, 12), rotated(frame, x * 0.0005), 175, 53, 7)
    for x in (-1290, 254, 1567):
        slab(iron, x, 2321, -234, 832, 73, 205)
        slab(ice, x, 2277, -226, 761, 36, 136, 9)


if __name__ == "__main__":
    begin()
    joinery()
    cashier()
    notes()
    finish("Hangyeol")
    begin()
    reply()
    finish("Reply")
    begin()
    phone()
    finish("Payphone")
    begin()
    kitchen()
    finish("Mandu")
    begin()
    tailor()
    finish("Needlework")
    art.export_model(dest / "arcade.glb")
    if "--" in sys.argv:
        # The editable file shows all five complete, front-facing sets.
        bpy.data.objects["Hangyeol"].location = (-1.92, 0, 3.54)
        bpy.data.objects["Reply"].location = (1.94, 0, 5.30)
        bpy.data.objects["Payphone"].location = (0.56, 0, 0)
        bpy.data.objects["Mandu"].location = (-3.34, 0, 0)
        bpy.data.objects["Needlework"].location = (3.88, 0, 0)
        # Optional local proof from mall-bookshop.ts for the editing scene.
        # Runtime rasterises this layer at full size in the web canvas.
        args = sys.argv[sys.argv.index("--") + 1 :]
        if len(args) > 1:
            graph = art.print_ink.node_tree
            ink = graph.nodes.new("ShaderNodeTexImage")
            ink.image = bpy.data.images.load(str(Path(args[1]).resolve()))
            ink.image.pack()
        workshop(Path(args[0]).resolve(), (0, 0, 3.48), (0.35, -18.7, 4.1))
        scene = bpy.context.scene
        scene.render.resolution_x, scene.render.resolution_y = 1488, 864
        for x in (-3.5, 3.5):
            fill = bpy.data.lights.new("Counter fill", "AREA")
            fill.energy, fill.color, fill.size = 670, (1, 0.94, 0.82), 4.9
            lamp = bpy.data.objects.new(fill.name, fill)
            scene.collection.objects.link(lamp)
            lamp.location = (x, -4, 4.5)
            lamp.rotation_euler = Vector((0, 1, -0.3)).to_track_quat("-Z", "Y").to_euler()
        if len(args) > 1:
            graph.links.new(ink.outputs[0], graph.nodes["Principled BSDF"].inputs["Base Color"])
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[0]).resolve()), compress=True)

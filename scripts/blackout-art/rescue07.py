"""Seoul 07 ambulance coach. Use CONVOY_PYTHON for Python with Pillow,
CONVOY_FONT for an alternate Hangul font, CONVOY_BLEND for source output.
blender -b --factory-startup -P scripts/blackout-art/rescue07.py
"""
from pathlib import Path
import os
import sys
import subprocess
import tempfile
from math import cos, sin, pi, tau


def transfers(path):
    from PIL import Image, ImageDraw, ImageFont

    a = Image.new("RGB", (1024, 1024), "#1c2226")
    d = ImageDraw.Draw(a)
    ivory, red, ink, amber = "#f4f4e9", "#d43228", "#202832", "#ffbb41"

    def text(x, y, label, size, color=ivory, bold=1):
        font = ImageFont.truetype(os.getenv("CONVOY_FONT", "/System/Library/Fonts/AppleSDGothicNeo.ttc"), size)
        d.text((x, y), label, font=font, fill=color, stroke_width=bold, anchor="mm")

    # Main dot-matrix route board, with the unit number in its own color.
    d.rectangle((0, 0, 1023, 210), "#0b1015")
    text(330, 102, "구 조", 172, amber, 6)
    text(746, 91, "07", 188, "#ffe673", 7)
    for x in range(0, 1024, 5):
        d.line((x, 0, x, 210), "#372419")
    for y in range(0, 211, 5):
        d.line((0, y, 1024, y), "#352519")
    d.rectangle((0, 216, 1023, 448), ivory)
    text(512, 290, "주민 긴급수송", 129, red, 5)
    d.line((54, 364, 971, 364), red, 5)
    text(512, 407, "동호 지하상가   4번 출구", 59, ink, 2)
    # Full-length reflective side stripe
    d.rectangle((0, 455, 1023, 621), red)
    text(201, 528, "구조 07", 105, ivory, 5)
    d.rectangle((416, 472, 423, 605), ivory)
    text(728, 503, "주민 긴급수송", 74, ivory, 3)
    text(725, 578, "동호 지하상가   4번 출구", 44, ivory, 1)
    d.rectangle((0, 630, 604, 765), ivory)
    d.rectangle((0, 630, 52, 765), "#275292")
    text(324, 695, "서울 08바 0815", 83, ink, 3)
    d.rectangle((0, 778, 604, 900), red)
    text(302, 838, "서울   |   구조대", 77, ivory, 3)
    # EMS rescue insignia. Six-ray cross and a staff.
    x, y = 822, 815
    d.ellipse((x - 192, y - 192, x + 192, y + 192), ivory)
    d.ellipse((x - 180, y - 180, x + 180, y + 180), "#1c5681")
    d.ellipse((x - 175, y - 175, x + 175, y + 175), ivory)
    for i in range(3):
        t = i * pi / 3
        d.polygon(
            [
                (x + a * cos(t) - b * sin(t), y + a * sin(t) + b * cos(t))
                for a, b in [(-50, -149), (50, -149), (50, 149), (-50, 149)]
            ],
            "#235374",
        )
    d.line((x, y - 114, x, y + 112), ivory, 9)
    d.line([(x + 25 * sin(i * 0.125), y - 92 + i * 2) for i in range(94)], ivory, 8)
    d.ellipse((x - 12, y - 117, x + 7, y - 95), ivory)
    d.rectangle((0, 914, 604, 1023), "#edd345")
    for i in range(-1, 5):
        x = i * 113
        d.polygon([(x, 914), (x + 58, 914), (x + 111, 1024), (x + 53, 1024)], red)
    d.polygon([(565, 914), (604, 914), (604, 991)], red)
    a.save(path)


if "--atlas" in sys.argv:
    transfers(sys.argv[-1])
    sys.exit()

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import (
    V,
    X,
    Y,
    Z,
    face,
    arc,
    bolt,
    panel,
    point,
    skin,
    corner_ring,
    decal,
    bake,
    save,
    material,
    finish,
    mats,
    rng,
    bpy,
)

finish()
with tempfile.TemporaryDirectory() as tmp:
    img = str(Path(tmp) / "Rescue07.png")
    subprocess.run([os.getenv("CONVOY_PYTHON", "python3"), __file__, "--atlas", img], check=True)
    mats.append(material("Livery", 0.07, 0.36, bpy.data.images.load(img)))
# Soft streaks on smoky glass. Geometry behind the panes remains visible.
rain = rng.normal(0, 0.026, (128, 128))
for i in range(190):
    a, b = rng.integers(0, 128, 2)
    rain[a : a + rng.integers(1, 26), b] += 0.1
mats.append(material("Cabin", 0.38, 0.16, 0.81 + rain, rain))
ice, white, red, gold, coal = 0xAFC1C9, 0xF5F4EB, 0xE13227, 0xFFAA21, 0x1D252B
dark, steel, tin, black = 0x121C23, 0x66727A, 0xCBD3D2, 0x090F13
lamp = 0xFFE6A4


def top(x, y, z, w, h, d, c, r=14, m=1):
    panel((x, y, z), (w, h, d), c, m, min(h * 0.26, r * 0.68), r, Y, X, 4)


def end(x, y, z, w, h, d, c, r=13, m=1):
    s = 1 if z > 0 else -1
    panel((x, y, z), (w, h, d), c, m, min(d * 0.29, r * 0.7), r, Z * s, X * s, 4 if r >= 16 else 2)


def side(x, y, z, w, h, d, c, r=13, m=1):
    s = 1 if x > 0 else -1
    panel((x, y, z), (w, h, d), c, m, min(d * 0.29, r * 0.7), r, X * s, -Z * s, 4 if r >= 16 else 2)


# Perimeter sill, chassis rails and arched corners. The dark wheel wells leave
# enough clearance for a 904 mm tyre. Curved body sections follow the canopy.
def hull(profile, c, cabin=False):
    rows = []
    for y, x, z, r in profile:
        row = [point((a, y, -b), c) for a, b in corner_ring(x, z, r, 6)]
        rows.append(row + [row[0]])
    if cabin:
        # The closing edge of the ring runs right along the starboard
        # windows. Split it at the jambs of the occupied bay.
        # Leave the flat front edge between the two six-point corner
        # arcs open. The windscreen return seals it against the dashboard.
        skin([row[:6] for row in rows], 1, caps=False)
        skin([row[6:-1] for row in rows], 1, caps=False)
        for y0, sign in [(0, -1), (-1, 1)]:
            face(rows[y0][:-1][::sign], 1)
        for i in (0, -2):
            strip = []
            for row, (y, x, _, _) in zip(rows, profile):
                jamb = point((x, y, 1816 if i else 674), c)
                strip.append([row[i], jamb] if i else [jamb, row[i]])
            skin(strip, 1, caps=False)
    else:
        skin(rows, 1)


top(0, 520, 0, 1920, 508, 6680, dark, 151)
top(0, 705, 0, 2420, 687, 6650, coal, 192)
hull([(942, 1236, 3385, 175), (988, 1260, 3427, 181), (1390, 1260, 3427, 181), (1440, 1255, 3427, 188)], white)
hull([(1404, 1240, 3380, 172), (1483, 1246, 3392, 175), (2505, 1232, 3346, 178), (2640, 1228, 3343, 196)], black, True)
hull(
    [
        (2467, 1244, 3372, 180),
        (2624, 1244, 3372, 166),
        (2736, 1218, 3348, 204),
        (2790, 1175, 3314, 267),
        (2818, 1066, 3200, 282),
    ],
    white,
)
top(0, 2636, 0, 2495, 82, 6745, red, 169)
top(0, 1445, 0, 2531, 42, 6832, red, 188)
top(0, 1055, 0, 2531, 93, 6840, red, 181)
# Roof package: longitudinal air feeds, fan covers and split strobes.
for z in [-2675, 2696]:
    top(0, 2850, z, 2244, 94, 504, coal, 83)
    top(0, 2896, z, 2216, 37, 456, steel, 47, 0)
    top(0, 2981, z, 2135, 117, 396, black, 50)
    top(0, 3053, z, 2164, 26, 437, coal, 48)
    for s in [-1, 1]:
        for i in range(5):
            top(s * (322 + 157 * i), 2977, z, 145, 113, 420, 0x277CFF if s > 0 else 0xFF3116, 29, 2)
        for j in range(4):
            end(s * (47 + j * 53), 2976, z + (210 if z > 0 else -210), 33, 77, 8, steel)
top(0, 2880, 131, 1570, 243, 2980, ice, 112)
top(0, 2997, 131, 1452, 39, 2865, steel, 74, 0)
for z in [-546, 758]:
    arc([(0, 3006, z), (0, 3028, z)], 555, dark, sides=32)
    for i in range(-7, 8):
        top(0, 3033, z + i * 70, 2 * (545 ** 2 - (i * 70) ** 2) ** 0.5, 24, 19, tin, 5, 0)
def patient_bay():
    # Actual recess behind the fourth window. The actor is skinned on
    # the game clock in the same local coordinate system as the seat.
    for z in (663, 1827):
        end(757, 1970, z, 1077, 1058, 64, 0x394653, 20)
        side(1271, 1971, z, 65, 1071, 74, coal, 19)
        side(1296, 1971, z + (28 if z < 1000 else -28), 31, 913, 22, black, 10)
    for y in (1489, 2441):
        top(797, y, 1245, 965, 75, 1135, 0x2E4048, 27)
        side(1277, y, 1245, 1184, 83, 60, coal, 17)
        side(1294, y + (44 if y < 2000 else -44), 1245, 1100, 22, 22, black, 10)
    # Concertina curtain. Warm light falls off towards its lower edge.
    rows = []
    for h in range(9):
        f = h / 8
        row = []
        for i in range(64):
            z = 621 + i * 20
            fold = sin(i * 1.09 + f * sin(i * .4))
            x = 335 + fold * (17 + 11 * f) + sin(i * .27) * 11
            row.append(point((x, 1464 + 124 * h, z), 0x859F9D, shade=(.16 + f * .58) * (.86 + .14 * fold)))
        rows.append(row[::-1])
    skin(rows, 1, caps=False)
    # Stitched head rest, clean cloth sleeve, release and retaining strap.
    for x, width, height, y, c in [(509, 534, 690, 1820, dark), (563, 487, 561, 1859, 0x18454A),
                                   (611, 420, 242, 2046, 0xB3B7AA), (625, 435, 30, 1945, 0x747F79)]:
        side(x, y, 1254, width, height, 63, c, min(49, height * .38))
    for z in (1022, 1491):
        side(584, 1677, z, 53, 360, 42, coal, 9)
        side(608, 1808, z, 58, 42, 12, tin, 6, 0)
    # A latched medical supply rail and oxygen gauge next to the patient.
    side(589, 1936, 823, 214, 391, 58, ice, 28)
    side(625, 1952, 823, 177, 316, 23, 0x272E30, 11)
    side(638, 2038, 823, 119, 54, 16, 0x083F3B, 5)
    for j in range(7):
        side(649, 2039, 859 - j*12, 8, [5, 11, 27, 8, 17, 6, 5][j], 5, 0x67F8C0, 2, 2)
    for j in range(2):
        z = 784 + j * 78
        for x, r, c in [(640, 32, steel), (648, 24, 0xFCBC51 if j else 0x5DAD7D)]:
            arc([(x, 1925, z), (x + 17, 1925, z)], r, c, 0, sides=14, width=Y)
        arc([(x + 9, 1925, z), (687, 1900, z), (697, 1668, z+11), (755, 1458, z+49)], 6, ice, width=Z)
    # Door-side grab bar, mounts, ceiling diffuser and weather seal.
    arc([(806, 2301, 1715), (937, 2291, 1715), (955, 2256, 1715),
         (955, 1641, 1715), (934, 1612, 1715), (805, 1612, 1715)], 16, steel, 0, 12, width=Z)
    for y in (2160, 1833):
        arc([(955, y-48, 1715), (955, y+33, 1715)], 22, gold, 1, 10)
    top(868, 2384, 1245, 183, 36, 912, coal)
    top(868, 2357, 1245, 156, 23, 862, lamp, 7, 2)
    side(1311, 1971, 1245, 1159, 945, 4, 0x9BACBB, 42, 4)
    side(1320, 2297, 1245, 1182, 31, 19, tin, 8, 0)
    side(1321, 2297, 1245, 165, 46, 22, coal)


patient_bay()
# Repeated service bays. Real rubber extrusions, channels and wheel rims.
for s in [-1, 1]:
    for z, w in [(0, 3264), (-3020, 540), (3020, 540)]:
        side(s * 1211, 679, z, w, 657, 94, white, 29)
        side(s * 1236, 411, z, w, 129, 81, coal, 34)
        side(s * 1265, 651, z, w - 9, 44, 19, gold)
    for z in [-2195, 2186]:
        arc([(s * 1170, 493, z), (s * 1233, 493, z)], 534, black, width=Y, sides=30)
        for size, c, x in [(55, coal, 1253), (17, tin, 1299)]:
            path = (
                [(x * s, 356, z + 518)]
                + [(x * s, 483 + 518 * sin(i * pi / 20), z + 518 * cos(i * pi / 20)) for i in range(21)]
                + [(x * s, 356, z - 518)]
            )
            arc(path, size, c, width=X)
        side(1238 * s, 313, z + 540, 47, 432, 128, black)
    for z in [-761, 761]:
        side(s * 1261, 838, z, 1485, 307, 13, steel, 20)
        side(s * 1272, 838, z, 1460, 284, 14, ice, 18)
        side(s * 1284, 894, z, 168, 64, 17, coal, 16)
        side(s * 1291, 892, z, 127, 24, 14, tin, 6, 0)
        for f in [-1, 1]:
            side(s * 1287, 713, z + f * 502, 98, 32, 22, tin, 5, 0)
    for i in range(6):
        side(s * 1261, 734 + i * 37, 3011, 365, 21, 21, coal)
    side(s * 1266, 1196, 0, 6467, 344, 16, red)
    decal((s * 1278, 1195, 0), 2291, 336, s * X, -s * Z, (6, 462, 1018, 614))
    for j in [-1, 1]:
        decal((s * 1277, 1196, j * 2135), 1661, 317, s * X, -s * Z, (4, 921, 602, 1019))
    for z in [-3044, -1464, 1464, 3044]:
        side(s * 1283, 571, z, 151, 76, 31, dark, 23)
        side(s * 1301, 571, z, 129, 48, 15, gold, 14, 2)
    # Passenger compartment. Window recesses have layered profiles and
    # warm back-lit evacuee silhouettes, rather than black mirrored panes.
    for j in range(5):
        if s > 0 and j == 3:
            continue
        z = -2490 + 1245 * j
        side(s * 1246, 1968, z, 1241, 1061, 44, coal, 58)
        side(s * 1268, 1968, z, 1190, 995, 5, black, 64)
        side(s * 1274, 1984, z, 1131, 933, 8, 0x333C42, 50)
        side(s * 1284, 2391, z, 1083, 15, 9, lamp, 6, 2)
        # Graduated pool of light from the ceiling strip. Keep the
        # brighter passenger bays separate from the dark equipment lockers.
        occupied = j in ([1, 3] if s > 0 else [0, 2, 4])
        hue = 0xFFD996 if occupied else 0x789BB9
        k = 1 if occupied else 0.29
        face(
            [
                point((s * 1285, y, z - s * dz), hue, shade=weight * k)
                for dz, y, weight in [(-530, 1560, 0.026), (530, 1560, 0.026), (530, 2351, 0.82), (-530, 2351, 0.82)]
            ],
            2,
        )
        if j > 0:
            for f in [-1, 1]:
                side(s * 1288, 1794, z + f * 401, 247, 508, 12, coal, 60)
                side(s * 1296, 2031, z + f * 401, 242, 84, 8, coal, 18)
        if occupied:
            for dz, h in [(-112, 1), (218, 0.76)] if j in [2, 3] else [(74, 1)]:
                y = 1522 + int(419 * h)
                side(s * 1297, y - 189 * h, z + dz, 413 * h, 534 * h, 9, dark, 157)
                side(s * 1299, y + 130 * h, z + dz - 31, 232 * h, 313 * h, 9, dark, 111)
                side(s * 1302, y + 179 * h, z + dz - 13, 244 * h, 193 * h, 7, black, 94)
                side(s * 1306, y + 107 * h, z + dz - 137, 46, 34, 6, dark, 13)
        side(s * 1313, 1971, z, 1159, 945, 4, 0x617787, 41, 4)
        side(s * 1320, 2196, z, 1182, 31, 19, tin, 8, 0)
        side(s * 1321, 2196, z, 165, 46, 22, coal)
    for z in [-2451, 1046, 2451]:
        side(1243 * s, 2558, z, 345, 103, 57, dark, 13)
        side(1273 * s, 2558, z, 301, 82, 12, 0x358FFF if s > 0 else 0xFF342A, 10, 2)
    # Two-stage side mirror and its protective hoop.
    arc(
        [
            (s * 1195, 2250, -3033),
            (s * 1388, 2250, -3042),
            (s * 1467, 2194, -3071),
            (s * 1467, 1589, -3090),
            (s * 1255, 1530, -3069),
        ],
        21,
        coal,
        width=Z,
    )
    side(s * 1463, 1965, -3100, 140, 394, 223, coal, 47)
    end(s * 1463, 1971, -3171, 174, 302, 52, ice, 49)
# Split ambulance doors, emergency latch, moulded hinges, warning strip.
for s in [-1, 1]:
    end(0, 690, 3368 * s, 2391, 758, 167, white, 107)
    end(0, 415, 3427 * s, 2468, 202, 145, coal, 58)
    end(0, 495, 3502 * s, 2046, 68, 19, tin, 10, 0)
    end(0, 669, 3466 * s, 669, 196, 71, coal, 14)
    decal((0, 670, 3506 * s), 601, 135, Z * s, X * s, (5, 635, 601, 759))
    end(0, 2425, 3418 * s, 1746, 373, 92, black, 44)
    decal((0, 2425, s * 3469), 1641, 318, Z * s, X * s, (6, 7, 1017, 204))
    end(s * 1056, 2567, 3368, 195, 113, 61, coal, 14)
    end(s * 1056, 2567, 3402, 160, 83, 21, 0xFF331A, 15, 2)
    end(s * 1101, 1086, 3436, 209, 960, 69, coal, 43)
    end(s * 1101, 1096, 3473, 162, 905, 28, 0x701215, 51)
    for j in range(5):
        end(s * 1101, 818 + j * 115, 3496, 131, 92, 37, 0xFF1C0B, 23, 2)
        for i in range(3):
            end(s * 1101, 789 + j * 115 + i * 29, 3516, 111, 7, 3, 0xFF875F, 3, 2)
    end(s * 1101, 1428, 3490, 146, 152, 22, gold, 22, 2)
    end(s * 1101, 706, 3490, 131, 89, 22, ice, 24, 0)
    # Rear door service hardware and upper windows.
    x = s * 493
    end(x, 1463, 3430, 986, 1460, 42, dark, 46)
    end(x, 1463, 3455, 966, 1440, 28, white, 41)
    end(x, 1972, 3430, 986, 763, 48, white, 43)
    end(x, 1876, 3468, 879, 727, 23, coal, 75)
    end(x, 1884, 3483, 813, 669, 11, 0x293943, 71)
    for j in range(6):
        end(x, 1649 + j * 73, 3491, 758, 7, 6, 0x684739, 4, 0)
    end(x, 2108, 3491, 709, 28, 11, lamp, 9, 2)
    end(x, 1884, 3498, 821, 672, 4, 0x8998AA, 63, 4)
    end(x, 1200, 3474, 954, 366, 16, red)
    decal((x, 1194, 3489), 925, 177, Z, X, (3, 918, 601, 1022))
    for y in [872, 1495, 2110]:
        end(s * 946, y, 3481, 153, 85, 31, steel, 14, 0)
        arc([(s * 986, y - 61, 3501), (s * 986, y + 61, 3501)], 22, tin, sides=12)
        for dx in [-43, -13, 45]:
            bolt((s * (946 + dx), y, 3499), Z, 10)
    end(x, 926, 3472, 302, 108, 29, coal, 32)
    arc([(x - 98, 936, 3484), (x - 98, 936, 3528), (x + 98, 936, 3528), (x + 98, 936, 3484)], 18, tin, width=Y)
    for x0 in [-351, 351]:
        bolt((x + x0, 827, 3473), Z)
    end(x, 331, 3470, 541, 52, 167, steel, 14, 0)
    for i in range(12):
        end(x - 220 + i * 40, 361, 3503, 12, 9, 114, tin, 4, 0)
end(0, 2637, 3380, 815, 63, 58, black)
end(0, 2637, 3413, 738, 43, 19, 0xFF1E0B, 11, 2)
end(0, 1332, 3491, 1655, 406, 21, steel, 22, 0)
decal((0, 1331, 3508), 1631, 372, Z, X, (6, 221, 1018, 442))
end(0, 403, 3503, 1811, 131, 11, black)
decal((0, 403, 3511), 1778, 101, Z, X, (2, 918, 601, 1022))
# A medical Star of Life decal fits inside the laminated pane.
for s in [-1, 1]:
    center = V((s * 493, 1826, 3507))
    vertices = []
    for j in range(36):
        v = X * cos(j * tau / 36) + Y * sin(j * tau / 36)
        vertices.append(point(center + v * 156, 0xFFFFFF, uv=((822 + 192 * v.x) / 1024, 1 - (815 - 192 * v.y) / 1024)))
    face(vertices, 3)
# Front: moulded lower valance, condenser inlet and projector headlamps.
end(0, 850, -3436, 1310, 418, 77, black, 55)
for j in range(6):
    end(0, 700 + j * 59, -3478, 1186, 19, 25, steel, 9, 0)
end(0, 1230, -3436, 1337, 285, 48, red, 24)
decal((0, 1227, -3463), 1305, 243, -Z, -X, (7, 782, 600, 896))
for s in [-1, 1]:
    end(939 * s, 872, -3425, 535, 377, 94, coal, 92)
    end(939 * s, 872, -3472, 498, 318, 31, black, 84)
    for i in range(2):
        x = s * (829 + i * 202)
        for radius, z, c, m in [(96, -3488, tin, 0), (82, -3501, dark, 0), (69, -3507, 0xD8FFFF, 2)]:
            arc([(x, 910, z + 12), (x, 910, z)], radius, c, m, sides=20)
    end(939 * s, 759, -3493, 407, 30, 23, gold, 10, 2)
    end(940 * s, 621, -3455, 282, 147, 56, coal, 24)
    end(940 * s, 620, -3486, 231, 96, 34, ice, 20)
    end(931 * s, 1240, -3444, 337, 131, 44, red, 29)
    for j in range(4):
        end((816 + j * 77) * s, 1244, -3474, 54, 107, 24, 0xFF3829 if s < 0 else 0x3A8EFF, 7, 2)


def cab():
    # A continuous rubber reveal around the glass. Follow the radiused
    # pillars back to the real opening in the front of the coach.
    rows = []
    for w, h, z, r, c in [
        (2314, 980, -3302, 124, coal), (2345, 960, -3414, 113, steel),
        (2298, 896, -3463, 108, dark), (2250, 852, -3474, 102, coal),
        (2184, 785, -3474, 95, black), (2110, 742, -3453, 90, 0x394047),
        (2096, 734, -3385, 79, coal), (2172, 815, -3240, 84, dark),
    ]:
        row = [point((-x, 1837 + y, z), c) for x, y in corner_ring(w / 2, h / 2, r, 6)]
        rows.append(row + [row[0]])
    skin(rows, 1, caps=False)
    # Close the two shoulders either side of the destination panel.
    end(0, 2388, -3342, 2228, 228, 68, black, 34)
    # Insulated bulkhead, recessed sliding door and vertical grab rails.
    end(0, 1840, -2087, 2390, 924, 65, 0x293840, 75, 2)
    end(0, 1858, -2129, 531, 884, 24, dark, 31)
    end(0, 1878, -2147, 462, 721, 23, 0x3B4A50, 39, 2)
    end(0, 1911, -2163, 380, 448, 15, coal, 45)
    end(0, 1911, -2176, 346, 412, 14, 0x112931, 38, 2)
    for x in [-1050, -252, 255, 1050]:
        arc([(x, 1469, -2189), (x, 2020, -2189), (x, 2145, -2252), (x, 2200, -2360)],
            15, 0x715239, 2, 9)
        for y in [1690, 1988]:
            arc([(x, y, -2189), (x, y + 23, -2189)], 19, coal, 1)
    top(0, 2268, -2734, 2327, 71, 1315, dark)
    # Amber ceiling diffusers, padded visors and a central interior mirror.
    for s in [-1, 1]:
        side(s * 1160, 1835, -2686, 1126, 877, 64, 0x1F313B, 32, 2)
        x = s * 574
        end(x, 2144, -2190, 652, 116, 80, coal, 32)
        end(x, 2127, -2233, 600, 39, 20, 0xB67139, 12, 2)
        end(x, 2126, -2246, 569, 13, 9, 0xFFCF7C, 5, 2)
        top(x, 2217, -2660, 368, 47, 178, coal)
        top(x, 2193, -2660, 312, 18, 138, 0xFFD7A0, 9, 2)
        end(x, 2189, -3196, 645, 141, 64, coal, 36)
        end(x, 2151, -3232, 589, 11, 11, 0x715747, 4, 2)
    arc([(0, 2211, -3247), (0, 2170, -3231), (0, 2085, -3137)], 15, steel)
    end(0, 2086, -3147, 325, 96, 52, dark, 27)
    end(0, 2089, -3175, 282, 56, 13, 0x30424B)
    end(106, 2077, -3183, 11, 6, 5, 0x67EFA2, 2, 2)

    # Two upholstered seats, side bolsters, head restraints and lanyards.
    for x in [-530, 559]:
        end(x, 1682, -2338, 532, 698, 151, dark, 99)
        end(x, 1705, -2422, 466, 561, 86, 0x1D4044, 81, 2)
        for s in [-1, 1]:
            end(x + s * 222, 1688, -2458, 91, 497, 133, 0x283438, 41, 2)
            arc([(x + s * 151, 1503, -2467), (x + s * 151, 1863, -2467),
                 (x + s * 114, 1914, -2467)], 4, 0x63716D, 2, 6, width=Z)
            arc([(x + s * 81, 1882, -2354), (x + s * 81, 2036, -2354)], 15, tin)
        end(x, 2010, -2368, 351, 193, 129, dark, 82)
        end(x, 2013, -2411, 318, 170, 75, 0x6F5B44, 60, 2)
        end(x, 1972, -2453, 292, 12, 14, 0x534E3C, 5, 2)
    arc([(863, 2131, -2356), (855, 2056, -2448), (750, 1831, -2560), (592, 1440, -2583)],
        25, 0x36312E, 2, 7, 0.43, X, 6)
    end(846, 2068, -2441, 72, 55, 37, steel, 9, 0)
    end(709, 1729, -2572, 68, 43, 23, 0x695340, 7, 2)
    end(709, 1729, -2586, 54, 22, 10, dark, 5)
    for y in [1668, 1711, 1754, 1797]:
        end(559, y, -2467, 262, 8, 6, 0x142626, 3, 2)

    # Padded dash with a map bin, demister slots and dispatch radio.
    end(0, 1462, -3244, 2264, 181, 321, 0x212E34, 66)
    end(0, 1516, -3396, 2144, 23, 33, 0x435055, 7)
    for x in [-488, 478]:
        end(x, 1531, -3400, 536, 31, 28, dark, 8)
        for j in range(9):
            end(x + 56 * (j - 4), 1531, -3415, 43, 9, 7, black, 2)
    end(601, 1552, -3153, 412, 129, 97, dark, 24)
    for j in range(3):
        end(623 - 17 * j, 1585 - j * 11, -3208 - 6 * j, 296, 106, 9, 0x7B7561, 4, 2)
    end(589, 1554, -3248, 416, 82, 65, coal, 21)
    end(553, 1576, -3284, 123, 19, 11, tin, 5)
    end(13, 1615, -3202, 311, 201, 142, dark, 34)
    end(13, 1628, -3279, 279, 129, 24, 0x3C4951)
    end(4, 1657, -3294, 144, 42, 17, black, 7)
    for i in range(10):
        end(-55 + i * 13, 1656, -3304, 8, (9, 18, 24, 19, 8, 5, 15, 22, 18, 7)[i], 4, 0x4DE1C1, 1, 2)
    for s in [-1, 1]:
        x = 5 + s * 105
        arc([(x, 1649, -3286), (x, 1649, -3317)], 21, steel, 0, 12)
        arc([(x, 1649, -3317), (x, 1649, -3323)], 18, black, 1, 12)
    for i in range(5):
        end(-68 + i * 38, 1602, -3299, 26, 16, 16, 0xD57935 if i == 4 else steel, 4, 2 if i == 4 else 0)
    arc([(69, 1697, -3212), (72, 1784, -3217), (59, 1927, -3220)], 5, dark, 1, 7)
    end(225, 1652, -3245, 84, 152, 57, coal, 32)
    for y in range(1642, 1707, 13):
        end(225, y, -3276, 56, 7, 7, dark, 3)
    arc([(225 + 8 * cos(t), 1609 - 3.1 * t, -3266 + 8 * sin(t)) for t in range(38)],
        4, black, 1, 5)
    driver()


def driver_shell(cx, rows, count=20, slot=2):
    rings = []
    for y, z, w, depth, tint in rows:
        loop = []
        for j in range(count):
            a = tau * j / count
            shade = 0.44 + 0.42 * max(0, cos(a + 0.68)) + 0.13 * max(0, sin(a)) ** 4
            loop.append(point((cx - w * sin(a), y, z - depth * cos(a)), tint, shade=shade))
        rings.append(loop + [loop[0]])
    skin(rings, slot)

def driver():
    # Use the same vertex colours and materials as the rest of the shell.
    # The signal channel doubles as low-level baked bounce behind the glass.
    cx = -530
    suit, fold, hi_vis = 0x933A19, 0x50271C, 0xA59668
    glove, palm = 0x202829, 0x3C4946

    driver_shell(cx, [
        (1415, -2576, 189, 141, fold), (1580, -2572, 216, 145, suit),
        (1644, -2585, 215, 157, suit), (1658, -2591, 216, 155, fold),
        (1673, -2597, 222, 154, suit), (1749, -2601, 226, 145, suit),
        (1791, -2606, 199, 129, suit), (1826, -2620, 110, 98, fold),
    ])
    driver_shell(cx, [(1783, -2650, 112, 106, 0x161E22), (1864, -2654, 104, 105, 0x31302B),
           (1955, -2658, 95, 102, 0x191E21)])
    # Zip, storm flap, two press studs and the throat of the jacket.
    end(cx, 1665, -2755, 33, 237, 13, fold, 8, 2)
    end(cx, 1665, -2763, 6, 229, 6, 0x685C49, 3, 2)
    end(cx, 1763, -2771, 13, 34, 9, steel, 5, 0)
    for y in (1720, 1783):
        arc([(cx + 19, y, -2754), (cx + 19, y, -2764)], 6, 0x795C33, 2)
    for s in (-1, 1):
        arc([(cx + s * 109, 1831, -2638), (cx + s * 107, 1812, -2712),
             (cx + s * 65, 1791, -2738), (cx + s * 17, 1754, -2759)],
            25, fold, 2, 8, 0.72, Y, 14)
    # A three-point harness across the chest, reflective clavicle panels.
    for s in [-1, 1]:
        arc([(cx + 141*s, 1793, -2712), (cx + 132*s, 1763, -2736), (cx + 113*s, 1660, -2742),
             (cx + 112*s, 1528, -2721)], 29, 0x352B21, 2, 7, 0.54, X, 11)
        arc([(cx + 141*s, 1787, -2728), (cx + 134*s, 1760, -2748), (cx + 121*s, 1696, -2754)],
            17, hi_vis, 2, 6, 0.45, X, 5)
    arc([(cx - 268, 1945, -2498), (cx - 211, 1776, -2718), (cx - 118, 1698, -2762),
         (cx + 38, 1541, -2773), (cx + 156, 1427, -2673)], 29, 0x171C20, 2, 8, 0.37, V((0.74, 0.67, 0)), 9)

    # Seatbelt adjuster at the collarbone.
    panel((cx - 160, 1737, -2758), (72, 44, 14), 0x6D6052, 2, 3, 6, -Z, V((-0.72,-0.694,0)))
    panel((cx - 160, 1737, -2767), (55, 25, 9), dark, 1, 2, 5, -Z, V((-0.72,-0.694,0)))
    wheel(cx, suit, fold, hi_vis, glove, palm)


def driver_head():
    cx, fold, skin_tone = -530, 0x50271C, 0xB3734A
    # Cheek line, nasal bridge and eyes sit in a shadow under the short peak.
    driver_shell(cx, [(1846, -2655, 64, 88, 0x482723), (1908, -2664, 86, 111, skin_tone),
           (1935, -2666, 87, 111, skin_tone), (1950, -2668, 88, 107, 0x75452B),
           (1971, -2668, 92, 114, 0xAC784C), (2009, -2668, 82, 95, fold)], 24)
    for s in [-1, 1]:
        x = cx + s * 34
        face([point((x + s * dx, 1937 + dy, -2780 + dx * .11), 0xA5927B)
              for dx, dy in [(-15, -1), (-8, 4), (4, 6), (16, 1), (5, -5), (-6, -4)][::s]], 2)
        arc([(x, 1937, -2780), (x, 1937, -2784)], 6.8, 0x1A1814, 2, 10)
        end(x + 2, 1939, -2785, 2.1, 2.1, 2, 0x978669, 1, 2)
        arc([(x - s * 14, 1938, -2781), (x, 1942, -2784), (x + s * 14, 1939, -2778)],
            1.9, dark, 1, 5, width=Y)
        arc([(x - s * 19, 1951, -2777), (x, 1956, -2774), (x + s * 22, 1952, -2760)],
            4, 0x210F0C, 2, 6, width=Y)
        # Ear defenders and the straps on the respirator.
        arc([(cx + s * 83, 1930, -2657), (cx + s * 114, 1930, -2657)], 45, dark, 1, 12, 0.81, Y)
        arc([(cx + s * 114, 1930, -2657), (cx + s * 119, 1930, -2657)], 34, 0x725031, 2, 12, 0.81, Y)
        arc([(cx + s * 98, 1925, -2673), (cx + s * 76, 1908, -2741), (cx + s * 45, 1900, -2779)],
            9, 0x392A1F, 2, width=Y)
    # Profiled respirator with a central valve and two replaceable filters.
    driver_shell(cx, [(1822, -2739, 46, 48, dark), (1845, -2748, 69, 57, 0x313639),
           (1882, -2757, 81, 68, 0x404744), (1907, -2749, 61, 65, 0x354442),
           (1928, -2752, 24, 46, 0x262F35), (1937, -2757, 12, 27, steel)], 16)
    arc([(cx, 1872, -2811), (cx, 1872, -2830)], 25, 0x80644D, 2, 13)
    arc([(cx, 1872, -2830), (cx, 1872, -2834)], 18, dark, 1, 12)
    for s in [-1, 1]:
        p = V((cx + s * 63, 1872, -2805))
        d = V((s * 0.39, 0, -0.92))
        arc([p - d * 32, p + d * 8], 31, dark, 1, 12)
        arc([p, p + d * 9], 28, 0x9B6F48, 2, 12)
        arc([p + d * 9, p + d * 12], 24, coal, 1, 12)
        for y in range(-12, 13, 8):
            panel(p + d * 14 + Y * y, (32, 2.8, 3), 0x665446, 2, 1, 1, d, Y.cross(d))

    # Laminated safety helmet, short visor, reflector strip and badge.
    driver_shell(cx, [(1960, -2672, 109, 125, 0x473F32), (1970, -2672, 116, 133, 0x9E7731),
           (2015, -2666, 107, 126, 0xBB9E61), (2047, -2665, 84, 102, 0xD2B681),
           (2069, -2662, 44, 61, 0xDED0A8), (2077, -2662, 12, 21, 0xCDA864)], 24)
    driver_shell(cx, [(1965, -2687, 117, 143, dark), (1974, -2689, 118, 148, 0xB38B41),
           (1979, -2679, 116, 137, 0x976839)], 24)
    driver_shell(cx, [(1987, -2674, 115, 132, 0xE6CF97), (1997, -2674, 114, 132, 0xE6CF97)], 24)
    end(cx, 2007, -2805, 64, 47, 18, dark, 12)
    end(cx, 2007, -2817, 53, 36, 8, 0x296169, 8, 2)
    for w, h in [(28, 9), (9, 28)]:
        end(cx, 2007, -2823, w, h, 4, 0xDFDCBB, 2, 2)
    arc([(cx - 112, 1914, -2662), (cx - 122, 1876, -2718), (cx - 96, 1837, -2797),
         (cx - 34, 1837, -2829)], 5, 0x414346, 2, 6, width=Y)
    end(cx - 31, 1837, -2832, 29, 16, 14, dark, 7)



def wheel(cx, suit, fold, hi_vis, glove, palm):
    # Rim and fingers share the same tilted plane. Every knuckle uses its
    # own position and tangent along the wheel instead of a flat hand.
    center = V((cx, 1547, -3046))
    up = V((0, cos(0.54), -sin(0.54)))
    normal = X.cross(up)
    radius = 223
    rows = []
    for i in range(49):
        a = tau * i / 48
        radial = X * cos(a) + up * sin(a)
        loop = []
        for j in range(8):
            t = j * tau / 8
            tint = 0x606258 if j == 1 else 0x292E30
            loop.append(point(center + radial * (radius + 18 * cos(t)) - normal * (18 * sin(t)), tint))
        rows.append(loop + [loop[0]])
    skin(rows, 2, caps=False)
    arc([center + up * radius - X * 14, center + up * radius + X * 14],
        19, 0x654C2D, 2, 9, width=up)
    arc([center - normal * 203, center], 56, coal, 1, 14)
    arc([center - normal * 36, center + normal * 30], 74, glove, 2, 16, 0.77, X, 52)
    arc([center, center - up * radius], 29, coal, 1, 7, 0.62, X, 16)
    def sleeve(shoulder, cuff, steps):
        axis = (cuff - shoulder).normalized()
        v = axis.cross(X).normalized()
        u = v.cross(axis)
        rings = []
        for t, radius, shade, tint in steps:
            loop = []
            for j in range(12):
                a = j * tau / 12
                normal = u * cos(a) + v * sin(a)
                hem = axis * (4.3 * cos(3 * a + t * 2.7))
                p = shoulder.lerp(cuff, t) + normal * radius + hem
                loop.append(point(p, tint, shade=shade * (0.73 + 0.25 * normal.y)))
            rings.append(loop + [loop[0]])
        skin(rings, 2)

    for s in [-1, 1]:
        arc([center, center + s * X * 141, center + s * X * radius - 11 * up],
            21, fold, 1, 8, 0.58, up, 16)
        a = 0.49 if s > 0 else 0.56
        radial = X * s * cos(a) + up * sin(a)
        grip = center + radial * radius
        tangent = -X * s * sin(a) + up * cos(a)
        wrist = grip + normal * 118 - up * 70 + X * s * 23
        elbow = V((cx + s * 261, 1548, -2783))
        shoulder = V((cx + s * 177, 1744, -2600))
        sleeve(shoulder, elbow, [
            (-0.155, 43, .92, suit), (-.06, 72, 1.12, suit), (.07, 85, 1, suit),
            (.31, 81, .87, suit), (.35, 82, .79, fold), (.36, 83, .92, hi_vis),
            (.49, 83, .95, hi_vis), (.5, 82, .74, fold), (.54, 79, .96, suit),
            (.67, 77, .73, suit), (.74, 81, .99, suit), (1, 73, .86, suit),
        ])
        sleeve(elbow, wrist, [
            (-.14, 59, .77, suit), (.07, 76, 1.1, suit), (.29, 73, .81, suit),
            (.38, 76, .96, suit), (.43, 74, .97, hi_vis), (.56, 69, .86, hi_vis),
            (.61, 68, .69, fold), (.75, 62, .98, suit), (.82, 64, .75, fold),
            (.84, 54, .86, glove), (.95, 54, .93, palm), (1.02, 48, .98, glove),
        ])
        arc([wrist, grip + normal * 49 - tangent * 28, grip + normal * 39 + tangent * 36],
            44, glove, 2, 10, 0.78, radial, 19)
        for i in range(4):
            t = a + (i - 1.5) * 0.089
            r = X * s * cos(t) + up * sin(t)
            knuckle = center + radius * r
            arc([knuckle + r * x + normal * z for x, z in [
                (13, 42), (31, 25), (34, -1), (24, -24), (0, -32), (-17, -24)
            ]], 10.7, palm if i != 1 else 0x323E3D, 2, 7, 0.87, tangent, 11.5)
        arc([grip + normal * 46 + tangent * 20, grip - radial * 40 + normal * 28 + tangent * 37,
             grip - radial * 39 - normal * 7 + tangent * 31, grip - radial * 31 - normal * 18 + tangent * 21],
            16, glove, 2, 8, width=tangent)


cab()

end(0, 1837, -3478, 2232, 806, 4, 0x516D80, 96, 4)
# Motor spindles and rubber boots remain fixed in the scuttle. Both
# arms have the same pitch and sit clear of the low LED board above.
for x in (-936, 104):
    end(x, 1454, -3472, 101, 58, 38, coal, 18)
    arc([(x, 1454, -3475), (x, 1454, -3503)], 22, black, sides=14)
    arc([(x, 1454, -3500), (x, 1454, -3518)], 13, steel, sides=12)
bake("RescueShell")

# Place the swivel at the base of the skull. The headset, microphone
# and respirator travel with the driver while the harness stays put.
driver_head()
bake("DriverHead")
helmet = bpy.data.objects["DriverHead"]
helmet.location = (-0.530, 2.657, 1.859)
for vertex in helmet.data.vertices:
    vertex.co -= helmet.location
helmet.data.update()

# Brush is authored on +X, with the rubber on Z=0. The game instances
# it on the other spindle and drives both in sync with the wet glass.
end(0, 0, -33, 65, 41, 24, coal, 12, 0)
arc([(0, 0, -42), (0, 0, -49)], 11, steel, sides=6)
arc([(19, 0, -33), (164, -12, -38), (448, -7, -38)], 8, coal, width=Y, sides=6)
end(449, -3, -30, 72, 25, 27, black, 5, 0)
arc([(448, -4, -39), (448, -4, -46)], 6, tin, sides=8)
for a, b in [(91, 423), (473, 764)]:
    mid = (a + b) / 2
    arc([(a, 0, -9), (mid, 0, -24), (b, 0, -9)], 5, steel, width=Y, sides=6)
    arc([(mid, 0, -23), (448, 0, -32)], 6.4, coal, width=Y, sides=6)
    for x in (a, mid, b):
        end(x, 0, -10, 21, 19, 10, dark, 4, 0)
end(427, 0, -7, 693, 14, 10, coal, 4, 0)
end(427, 0, -2.5, 691, 6, 5, black, 2, 0)
bake("RescueWiper")
arm = bpy.data.objects["RescueWiper"]
# Leave 0.5 mm for the compressed livery mesh at the glass face.
arm.location = (-0.936, 3.4805, 1.454)
arm.rotation_euler.y = -0.061

# One reusable axle. Swept tyre section includes the bead and cut channels.
for s in [-1, 1]:
    rows = []
    for x, r, c in [
        (979, 240, coal),
        (991, 398, coal),
        (1034, 452, black),
        (1096, 452, coal),
        (1102, 438, black),
        (1111, 452, coal),
        (1194, 452, coal),
        (1203, 438, black),
        (1212, 452, coal),
        (1262, 441, black),
        (1281, 419, coal),
        (1288, 372, coal),
        (1291, 323, black),
        (1282, 304, coal),
        (1276, 261, black),
    ]:
        row = [point((x * s, r * cos(i * tau / 44), s * r * sin(i * tau / 44)), c) for i in range(44)]
        rows.append(row + [row[0]])
    skin(rows, 1)

    def hub(x, r, d, c, y=0, z=0, n=30):
        arc([(s * (x - d), y, z), (s * x, y, z)], r, c, sides=n, width=Y)

    hub(1284, 279, 30, tin)
    hub(1291, 261, 8, dark)
    hub(1297, 228, 8, steel)
    hub(1305, 153, 8, tin)
    hub(1326, 88, 31, coal)
    hub(1338, 76, 15, steel)
    for j in range(10):
        t = j * tau / 10
        hub(1301, 33, 5, black, 188 * cos(t), 188 * sin(t), 10)
        hub(1319, 18, 17, steel, 116 * cos(t + 0.31), 116 * sin(t + 0.31), 6)
    for i in range(42):
        a = i * tau / 42
        arc(
            [(s * 1230, 447 * cos(a), 447 * sin(a)), (s * 1276, 430 * cos(a + 0.028), 430 * sin(a + 0.028))],
            7,
            dark,
            sides=4,
            width=V((0, cos(a), sin(a))),
        )
bake("RescueAxle")
save("rescue07")

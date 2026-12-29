"""Dawn transfer at the north abutment. Inflatable frame and tensioned canvas.
Front at z=0, hem rests on the road. The game adds the bilingual fascia,
waiting staff and the Dongho stretcher. All inputs in millimetres.
"""
import sys
from math import cos, sin, pi
from pathlib import Path
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, finish, cable
from rifle import BACK, RIGHT, TOP, begin, panel, stud, stamp

vinyl = art.material("Coated canvas", 0xFFFFFF, 0.018, 0.81, 0.92)
fitting = art.material("Tubular frame", 0xFFFFFF, 0.36, 0.48, 0.52)
light = art.material("Tent lamps", 0xFFFFFF, 0.08, 0.32, 0.48)
vinyl.name = "TentCanvas"
light.name = "TentLamp"
fitting.name = "TentHardware"
cream, shade, orange, teal, wall, hem = [
    (vinyl, v) for v in (0xF0ECCF, 0xDAD8CA, 0xE04B25, 0x207474, 0x687873, 0x363F42)
]
alloy, lamp, noir, slate, amber, pale, green = [
    (fitting, v) for v in (0xB6C5C4, 0xC9D6CE, 0x192028, 0x40525A, 0xF17218, 0xECE9CA, 0x126264)
]
white = (light, 0xFFF8DD)


def skin(cols, rows, at, paint):
    previous = []
    for i in range(cols + 1):
        u = i / cols
        row = []
        for j in range(rows + 1):
            row.append(art.part.vertex(Vector(at(u, j / rows))))
            if i and j:
                art.part.face(
                    (previous[j - 1], row[j - 1], row[j], previous[j]), paint((i - 0.5) / cols, (j - 0.5) / rows), True
                )
        previous = row


def canopy():
    begin()
    # Four curved segments of each pneumatic truss. Pull the weather skin
    # over all four ribs, letting it sag between them under the remaining rain.
    for i in range(4):
        z = -1780 * i
        for s in [-1, 1]:
            cable(
                hem if i else teal,
                [(s * 2910, 110, z), (s * 2910, 2090, z), (s * 2520, 2710, z), (0, 3640, z)],
                143,
                12,
            )
            panel(hem, (s * 2920, 176, z), TOP, 418, 445, 343, 62, 30)
            panel(orange, (s * 2910, 1050, z), TOP, 296, 302, 167, 64, 21)
            for y in (940, 1160):
                panel(cream, (s * 2910, y, z), TOP, 290, 297, 49, 64, 9)
        panel(noir, (0, 3590, z), BACK, 457, 358, 341, 89, 25)
        if i:
            panel(white, (0, 3240, z), BACK, 2350, 123, 171, 31, 16)
            for x in (-909, 909):
                stud(noir, (x, 3310, z), TOP, 22, 321, 8)
    for s in (-1, 1):

        def roof(u, v):
            x = u * 3098
            drape = sin(pi * v * 3) ** 2
            y = 3812 - 0.370 * x - 113 * drape * sin(u * pi) + 8 * sin(103 * u + 4 * v) + 7 * cos(v * 34)
            return (s * x, y, -v * 5440 + 65)

        skin(36, 42, roof, lambda u, v: orange if u > 0.866 else cream if u < 0.81 else teal)

        def flank(u, v):
            x = 3110 - 116 * sin(v * pi) * sin(pi * 3 * u) ** 2 + 12 * sin(u * 62 + 2 * v) + 4 * cos(u * 101)
            return (s * x, 14 + 2681 * v, 64 - u * 5450)

        skin(30, 20, flank, lambda u, v: orange if 0.31 < v < 0.45 else hem if v < 0.162 else shade)

        def drape(u, v):
            # Tie-backs pull the pleats towards the frame.
            width = 1270 - 841 * sin(pi * v) ** 1.52 + 165 * v
            return (s * (2942 - u * width), 20 + 2605 * v, -84 + 69 * sin(u * 41 + v * 4) + 17 * sin(u * 73 - v * 5))

        skin(34, 20, drape, lambda u, v: teal if 0.41 < v < 0.51 else hem if v < 0.056 else cream)
        # Roll the entrance up around an aluminium cross tube.
        if s > 0:
            stud(orange, (0, 2480, -39), RIGHT, 144, 4959, 24, 19)
        for x in [s * 1960, s * 650]:
            stud(hem, (x, 2480, -39), RIGHT, 153, 99, 14, 4)
        for x in [s * 2550, s * 2110]:
            panel(noir, (x, 2323, 122), BACK, 300, 185, 152, 41, 10)
            panel(white, (x, 2323, 211), BACK, 242, 118, 41, 21, 6)
        cable(noir, [(s * 2780, 2460, 32), (s * 3152, 1931, 316), (s * 3351, 110, 619)], 13)
        panel(amber, (s * 3330, 74, 610), TOP, 270, 320, 145, 28, 18)
    skin(
        18,
        8,
        lambda u, v: (-2560 + 5120 * u, 2670 + 1050 * v * (1 - abs(2 * u - 1)), 77 + sin(u * 49) * 12),
        lambda u, v: cream,
    )
    panel(wall, (0, 1448, -5260), BACK, 5800, 2880, 47, 31)
    panel(hem, (0, 17, -2712), TOP, 5863, 5399, 33, 54)
    # Fascia. The live location and vehicle number are added in game.
    panel(slate, (0, 2800, 156), BACK, 4630, 751, 119, 49, 23)
    panel(green, (0, 2800, 220), BACK, 4588, 701, 24, 32, 8)
    for x in (-2201, 2201):
        for y in (2515, 3089):
            stud(alloy, (x, y, 238), BACK, 21, 18, 8, 4)
    # Illuminated privacy screens, trolley bays and water rations.
    for s in [-1, 1]:
        for i in range(3):
            z = -1300 - i * 1200
            x = s * 1520
            panel(slate, (x, 527, z), TOP, 1110, 808, 152, 18, 9)
            panel(shade, (x, 668, z), TOP, 1087, 817, 143, 61, 33)
            for d in (-1, 1):
                stud(alloy, (x + d * 477, 250, z), TOP, 39, 439, 8)
        x = s * 1931
        skin(
            31,
            12,
            lambda u, v: (x + 61 * sin(u * 53), 290 + 1690 * v, -861 - 3810 * u),
            lambda u, v: wall if v > 0.71 else teal,
        )
        stud(alloy, (x, 2020, -2760), BACK, 33, 3899, 8)
    for i in range(3):
        x = 1806 + i * 305
        stud(green, (x, 513, 64), TOP, 133, 1011, 14, 36)
        stud(cream, (x, 831, 64), TOP, 138, 221, 14, 13)
        stud(alloy, (x, 1059, 64), TOP, 47, 111, 8)
        stud(slate, (x, 1143, 89), BACK, 87, 71, 14, 6)
        stud(pale, (x, 1143, 127), BACK, 74, 9, 14)
        panel(noir, (x, 1143, 138), BACK, 8, 81, 6, rotation=i * 0.64 - 0.51)
    # A warmer station beyond the entrance. Stainless IV poles,
    # equipment cubbies, medical bags and closed polycarbonate lids.
    for s in (-1, 1):
        x = s * 933
        for z in (-1861, -3298):
            stud(alloy, (x, 1106, z), TOP, 18, 2189, 10)
            stud(alloy, (x, 2192, z), RIGHT, 16, 370, 8)
            panel(shade, (x - s * 142, 1876, z), BACK, 163, 331, 79, 39, 13)
            panel(orange, (x - s * 142, 1898, z + 41), BACK, 147, 77, 7, 9)
            stud(noir, (x - s * 142, 1683, z), TOP, 14, 60, 8)
            cable(alloy, [(x - s * 142, 2190, z), (x - s * 142, 1988, z)], 9, 6)
            cable(alloy, [(x - s * 142, 1645, z), (x - s * 189, 1006, z), (x + s * 157, 761, z)], 6, 6)
        x = s * 580
        panel(slate, (x, 918, -4621), BACK, 1098, 1831, 553, 33, 13)
        for i in range(6):
            y = i * 249 + 264
            panel(green if i in (2, 4) else shade, (x, y, -4343), BACK, 1034, 218, 82, 11)
            panel(noir, (x, y + 26, -4298), BACK, 387, 62, 35, 13)
        panel(white, (x, 2118, -4930), BACK, 964, 92, 46, 10)
        panel(orange, (x, 1884, -4654), TOP, 776, 303, 104, 23)
    finish("ReceivingTent")


def approach():
    begin()
    # A pair of work lights on telescoping masts, strapped ballasts.
    for s in (-1, 1):
        x = 3269 * s
        panel(slate, (x, 338, 255), TOP, 675, 668, 641, 83, 24)
        for dx in (-202, 202):
            panel(amber, (x + dx, 343, 255), TOP, 69, 694, 675, 19, 12)
        for i in range(6):
            panel(noir, (x, 128 + i * 59, 596), BACK, 284, 22, 21, 4)
        for i in range(3):
            stud(alloy, (x, 1047 + 1040 * i, 255), TOP, 69 - 16 * i, 1650, 12, 4)
            stud(noir, (x, 1774 + 1040 * i, 255), TOP, 79 - 16 * i, 103, 10, 6)
        for i in (-1, 1):
            at = x + i * 225
            panel(slate, (at, 3925, 287), BACK, 424, 261, 168, 42, 16)
            for j in (-1, 0, 1):
                panel(white, (at + j * 113, 3925, 377), BACK, 98, 187, 22, 12, 3)
        stud(noir, (x, 3740, 247), RIGHT, 40, 827, 10)
    # A folded pair of backboards and hard cases at the entrance.
    for i in range(2):
        x = 2690 + i * 435
        panel(amber, (x, 895, 1083), BACK, 417, 1780, 93, 143, 21)
        panel(noir, (x, 1637, 1136), BACK, 219, 63, 19, 27)
        for s in (-1, 1):
            for y in (297, 666, 1096, 1343):
                panel(slate, (x + s * 148, y, 1131), BACK, 51, 157, 23, 21)
        for y in (496, 915):
            panel(slate, (x, y, 1083), BACK, 441, 82, 126, 15)
    for i in range(2):
        y = 231 + 465 * i
        panel(green, (2310, y, 1574), BACK, 1364, 431, 684, 53, 28)
        panel(slate, (2310, y + 107, 1574), BACK, 1378, 37, 698, 11)
        for side in (-1, 1):
            panel(alloy, (2310 + side * 423, y + 71, 1926), BACK, 99, 121, 38, 13)
        stamp(pale, (2310, y - 43, 1920), BACK, "SEOUL", 78)
    finish("MastPair")


if __name__ == "__main__":
    canopy()
    approach()
    art.export_model(dest / "triage.glb")
    if "--" in sys.argv:
        workshop(Path(sys.argv[sys.argv.index("--") + 1]).resolve(), (0, 1, 1.5), (5, -9, 3.3))

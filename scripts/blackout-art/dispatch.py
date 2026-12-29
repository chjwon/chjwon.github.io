"""Evacuation post at Exit 4. Local +Z faces the hall. Dimensions in mm.

The map and transfer forms are typeset on the game side to keep them legible
up close. The two leaves of the fire door share one mesh in the game.
"""
from pathlib import Path
from math import cos, sin, pi
import sys
import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop
from interlock import finish as baked
from rifle import BACK, TOP, panel, stud, begin, stamp, plate

for texture in (art.texture, art.patina, art.satin):
    texture.scale(96, 96)
    texture.pack()

surface = art.material("Dispatch", 0xFFFFFF, 0.26, 0.46, 0.55)
surface.name = "Enamel"
shade, black, slate, steel, iron, ink, bone, cream, kraft, orange, red, yellow, mint, blue = [
    (surface, tint) for tint in (
        0x0E151B, 0x222B2E, 0x42515B, 0xA9B2B4, 0x596167, 0x172A34, 0xEBE2CF, 0xB2AC91,
        0xB78A55, 0xCF5026, 0xA2231E, 0xF6B835, 0x287469, 0x284058,
    )
]
art.print_ink.name = "Lamps"
lamp = art.print_ink, 0xFFEACA
status = art.print_ink, 0xFF4217
glass = art.material("Window", 0xFFFFFF, 0.12, 0.24, 0)
glass.name = "WireGlass"


def finish(name):
    mesh = baked(name)
    # A 96px repeating enamel tile only needs quarter-texel precision.
    # Snapping the flattened UVs before meshopt removes noisy mantissas.
    for entry in mesh.data.uv_layers.active.data:
        entry.uv = tuple(round(v * 512) / 512 for v in entry.uv)
    return mesh


def face(color, x, y, z, w, h, depth, trim=0, bevel=0, angle=0):
    panel(color, (x, y, z), BACK, w, h, depth, trim, bevel, angle)


def pin(x, y, z, r=11):
    stud(shade, (x, y, z), BACK, r, 4, 6)
    stud(steel, (x, y, z + 2), BACK, r * 0.75, 6, 5)


def pipe(color, path, r, slices=7):
    """Weld a tube along the centre of the handset cable and protective rails."""
    path = [Vector(p) for p in path]
    v = Vector((0, 0, 1))
    n = len(path)
    for i, p in enumerate(path):
        forward = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        u = v.cross(forward).normalized()
        v = forward.cross(u).normalized()
        ring = [art.part.vertex(p + (u * cos(j * 2*pi/slices) + v * sin(j * 2*pi/slices)) * r) for j in range(slices)]
        if i == 0:
            art.part.face(ring[::-1], color)
        else:
            for j in range(slices):
                art.part.face((prev[j - 1], prev[j], ring[j], ring[j - 1]), color, True)
        prev = ring
    art.part.face(ring, color)


def dispatch():
    begin()
    # Old neighbourhood map case with a projecting task light, clipboard,
    # radio roster and a temporary rack for the carbon copies.
    face(shade, 0, 1520, 30, 3190, 2080, 63, 28, 10)
    face(slate, 0, 1520, 61, 3140, 2036, 24, 28, 8)
    face(black, 0, 1480, 78, 3006, 1960, 34, 18, 7)
    face(ink, 0, 2280, 91, 2912, 303, 28, 7, 4)
    face(steel, 0, 2507, 113, 3201, 79, 141, 13, 9)
    face(black, 0, 2466, 122, 3104, 31, 116, 7, 6)
    face(lamp, 0, 2443, 154, 2922, 24, 55, 8, 4)
    # Backing and slip seals. The evacuation map itself sits at Z=114.
    face(steel, -484, 1560, 98, 1926, 1136, 28, 9, 5)
    face(ink, -484, 1560, 106, 1891, 1100, 14, 5, 4)
    face(iron, 973, 1560, 98, 915, 1141, 22, 12, 7)
    face(kraft, 968, 1559, 111, 822, 1065, 15, 12, 3, -0.014)
    face(cream, 977, 1557, 120, 786, 1036, 5, 0, 0, 0.017)
    face(bone, 973, 1553, 126, 774, 1028, 6)
    # Lever clamp and curled tape at two corners.
    face(black, 986, 2061, 135, 332, 86, 22, 11, 4)
    face(steel, 986, 2058, 151, 307, 48, 16, 10, 4)
    face(iron, 986, 2091, 154, 183, 53, 30, 8, 6)
    for x in (882, 1090):
        pin(x, 2058, 158, 10)
    for x, y, a in ((619, 1069, -0.59), (1323, 2032, -0.64)):
        face(cream, x, y, 132, 139, 48, 3, 4, 0, a)
    for side in (-1, 1):
        x = side * 1538
        face(steel, x, 1544, 95, 47, 1866, 42, 5, 6)
        for y in (634, 1077, 1551, 1997, 2432):
            pin(x, y, 117)
        for y in (715, 2206):
            face(ink, side * 1583, y, 83, 57, 207, 121, 6, 9)
            face(iron, side * 1584, y, 142, 37, 93, 28, 4, 6)
    face(steel, 0, 988, 133, 2961, 37, 123, 6, 5)
    # Three pen colours and a tile eraser on the shelf.
    for j, color in enumerate((red, black, blue)):
        x = -998 + j * 228
        stud(bone, (x, 1017, 139), art.RIGHT, 12, 178, 10)
        stud(color, (x - 66, 1017, 139), art.RIGHT, 14, 64, 10)
        stud(color, (x + 86, 1017, 139), art.RIGHT, 12, 19, 10)
    face(black, 337, 1016, 138, 169, 23, 66, 8, 4)
    face(yellow, 337, 1037, 138, 167, 24, 59, 7, 4)
    face(blue, 0, 710, 102, 2900, 372, 31, 19, 4)
    # Fanned stacks of information sheets. Their foil retaining bar has been
    # re-latched with an orange luggage strap.
    for j, color in enumerate((kraft, orange, mint, bone)):
        x = -1176 + 531 * j
        for i in range(3):
            face(cream if i < 2 else color, x - i * 21, 750 - i * 14, 133 + i * 8,
                 403, 293, 8, 2, 1, sin(i + j * 7) * 0.081)
        face(bone if j != 3 else ink, x - 125, 810, 156, 131, 37, 5, 2, 1)
        stamp(black if j != 3 else cream, (x - 125, 810, 161), BACK, "0" + str(j + 1), 22)
        for k in range(3):
            face(ink, x - 29, 768 - k * 16, 156, 310 - k * 12, 4, 3)
    face(steel, -391, 644, 171, 2159, 91, 21, 14, 5)
    for x in (-1420, -873, -338, 197, 624):
        face(iron, x, 670, 177, 44, 279, 38, 7, 6)
        pin(x, 670, 196)
    face(black, 1028, 699, 134, 708, 316, 61, 27, 8)
    face(iron, 1029, 706, 168, 624, 249, 17, 9, 6)
    for j in range(7):
        face(black, 949, 620 + j * 28, 177, 370, 15, 12, 4)
    stud(black, (1220, 701, 184), BACK, 69, 32, 20, 7)
    stud(steel, (1220, 701, 201), BACK, 43, 18, 16, 4)
    face(orange, 1220, 713, 211, 7, 33, 3)
    finish("Dispatch").location.x = -4.64


def phone():
    # Fire call enclosure. Hook, handset, acoustic grills, cord and horn.
    face(black, -864, 1197, 49, 878, 1094, 84, 33, 18)
    face(orange, -864, 1197, 97, 845, 1066, 63, 26, 14)
    face(black, -864, 1173, 132, 748, 943, 31, 13, 7)
    face(red, -864, 1173, 152, 720, 912, 21, 12, 6)
    face(ink, -858, 1516, 167, 642, 132, 13, 8, 3)
    for x in (-1237, -485):
        for y in (726, 1668):
            pin(x, y, 129)
    face(black, -1028, 1196, 181, 203, 460, 39, 27, 9)
    for y in (1052, 1344):
        face(iron, -1028, y, 198, 164, 98, 62, 16, 8)
        stud(ink, (-1028, y, 223), BACK, 68, 42, 24, 8)
        stud(yellow, (-1028, y, 231), BACK, 61, 61, 24, 10)
    face(yellow, -1028, 1196, 247, 59, 329, 66, 17, 14)
    for i in range(4):
        face(orange, -1028, 1156 + i * 23, 279, 43, 7, 6, 2, 1)
    # Spring tether, sagging into the cradle.
    path = [(-1028, 1019, 237)]
    for j in range(113):
        f = j / 112
        path.append((-1028 + f * 251 + (1 - f) * 12 * cos(pi * 30 * f),
                     1004 - 184 * f - sin(f * pi) * 115 + 9 * cos(pi * 30 * f),
                     229 - f * 38 + 13 * sin(pi * 30 * f)))
    pipe(black, path, 5, 6)
    stud(slate, (-777, 821, 185), BACK, 27, 64, 14, 5)
    for j in range(6):
        face(ink, -717, 989 + j * 23, 169, 212, 11, 11, 5, 3)
    for color, r, z in ((black, 111, 180), (bone, 93, 198), (red, 62, 219), (status, 28, 235)):
        stud(color, (-718, 1279, z), BACK, r, 28, 16, 6)


def fire():
    begin()
    # Raked corners on the original enamel bus number sign and the
    # improvised emergency telephone below. Bright stripe faces the gate.
    face(shade, 0, 2220, 58, 3050, 891, 121, 28, 12)
    face(iron, 0, 2220, 124, 2976, 802, 26, 19, 6)
    face(black, 0, 2220, 141, 2891, 732, 17, 12, 5)
    for x in (-1473, 1473):
        for y in (1856, 2584):
            pin(x, y, 139, 12)
    face(lamp, 0, 1798, 116, 2490, 36, 48, 8, 5)
    phone()
    face(black, 494, 904, 46, 1740, 1644, 99, 21, 11)
    face(steel, 494, 904, 112, 1685, 1598, 46, 14, 7)
    face(shade, 494, 904, 141, 1613, 1528, 12, 12, 3)
    for i in range(2):
        x = 97 + i * 795
        face(red, x, 906, 149, 771, 1495, 28, 8, 6)
        face(orange, x, 1266, 165, 757, 36, 6)
        face(steel, x, 1060, 165, 568, 327, 14, 12, 4)
        face(ink, x, 1060, 172, 537, 297, 9, 7, 3)
        face(red, x, 1060, 176, 493, 257, 5)
        face(steel, x, 1376, 168, 464, 107, 12, 9, 4)
        face(shade, x + (1 - 2 * i) * 301, 786, 168, 102, 255, 20, 9, 6)
        face(steel, x + (1 - 2 * i) * 301, 783, 179, 39, 220, 46, 9, 6)
        for j in range(6):
            face(black, x, 246 + j * 41, 168, 493, 18, 9, 4)
        for y in (380, 1349):
            face(iron, x - (1 - 2 * i) * 387, y, 162, 27, 171, 45, 6, 6)
    # Wall service conduit into the telephone and cabinet.
    pipe(steel, [(-1028, 126, 52), (-1028, 597, 52), (-1028, 697, 52)], 22, 10)
    pipe(iron, [(-1162, 126, 51), (-1162, 576, 51), (-1162, 697, 51)], 16, 10)
    face(slate, -1095, 463, 51, 199, 39, 77, 6, 5)
    finish("FirePoint").location.x = 4.64


def door():
    # Slide the leaves behind the existing jambs. Openings in the steel
    # reveal the real loading bay through the reinforced inspection lights.
    begin()
    face(iron, -464, 1500, 40, 1254, 2984, 119, 9, 7)
    face(iron, 912, 1500, 40, 356, 2984, 119, 9, 7)
    face(iron, 449, 672, 40, 575, 1328, 119)
    face(iron, 449, 2612, 40, 575, 760, 119)
    for x, w in ((-467, 1214), (891, 302)):
        face(slate, x, 1505, 106, w, 2905, 26, 15, 6)
    for y, h in ((660, 1280), (2610, 750)):
        face(slate, 443, y, 106, 705, h, 26, 8)
    # Clear aperture from x=215 to 685, y=1385 to 2184.
    for color, x, y, w, h, r, z in (
        (black, 450, 1785, 696, 1031, 58, 127),
        (steel, 450, 1785, 608, 958, 29, 145),
        (shade, 450, 1785, 550, 900, 22, 157),
    ):
        for s in (-1, 1):
            face(color, x + (w - r) * s / 2, y, z, r, h, 38, 7, 3)
            face(color, x, y + s * (h - r) / 2, z, w - r * 2, r, 38, 4, 3)
    # Wire glass sits inside the seal, behind four steel ribs.
    art.tick((glass, 0x8CA9B3), (450, 1785, 101), BACK, 605, 982)
    for x in (202, 698):
        face(ink, x, 1785, 112, 25, 890, 23)
    for y in (1402, 1621, 1970, 2162):
        face(black, 450, y, 126, 535, 17, 22, 3, 3)
    for x in (-1063, 1036):
        face(ink, x, 1496, 128, 53, 2980, 51, 11, 6)
        for y in (108, 893, 1743, 2899):
            pin(x, y, 155, 14)
    face(shade, 1086, 1496, 102, 36, 2992, 33)
    face(black, -452, 1769, 125, 1041, 1034, 27, 34, 8)
    face(steel, -452, 1769, 141, 973, 996, 20, 24, 5)
    face(slate, -452, 1769, 156, 925, 962, 16, 19, 7)
    for j in range(5):
        face(iron, -452, 1479 + j * 143, 167, 702, 42, 18, 9, 6)
    face(ink, -23, 582, 123, 1900, 829, 18, 19, 6)
    face(iron, -23, 582, 142, 1852, 771, 26, 11, 6)
    for j in range(7):
        face(slate, -23, 336 + j * 78, 153, 1660, 33, 24, 9, 7)
    face(steel, -6, 1024, 134, 2017, 62, 21, 6, 3)
    face(yellow, -6, 1145, 136, 2017, 147, 29, 13, 6)
    face(yellow, -6, 2377, 136, 2017, 166, 29, 13, 6)
    for y in (1145, 2377):
        for j in range(5):
            x = 296 + j * 148
            plate(ink, (x, y, 153), BACK, [(-68, -66), (0, -66), (63, 66), (0, 66)], 4)
    face(steel, -6, 2641, 133, 2022, 132, 24, 8, 5)
    face(black, -6, 2641, 146, 1380, 62, 13, 8, 5)
    for j in range(9):
        face(status, -531 + j * 131, 2641, 155, 96, 27, 8)
    for y in (1536, 2046):
        face(black, 895, y, 126, 152, 94, 39, 17, 7)
        pin(895, y, 148, 13)
    pipe(yellow, [(895, 1536, 141), (895, 1561, 189), (895, 1608, 205),
                  (895, 1974, 205), (895, 2021, 189), (895, 2046, 141)], 21, 9)
    finish("SafetyDoor")


if __name__ == "__main__":
    dispatch()
    fire()
    door()
    art.export_model(dest / "dispatch.glb")
    if "--" in sys.argv:
        leaf = bpy.data.objects["SafetyDoor"]
        leaf.location = (-1.104, 0.4, 0)
        mirror = leaf.copy()
        bpy.context.collection.objects.link(mirror)
        mirror.location.x *= -1
        mirror.scale.x = -1
        workshop(Path(sys.argv[sys.argv.index("--") + 1]).resolve(), (0, 0, 1.45), (-0.6, -9.62, 2.53))

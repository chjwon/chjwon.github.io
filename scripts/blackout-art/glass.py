"""Dongho arcade. Three independently lit 5.4 m window displays.

The window plane is local Z=0, the floor is Y=0. The structural sill,
back wall and each merchant's stock are opaque. The game makes the panes
and their fracture pattern at the actual bullet contact, in this frame.
"""
from pathlib import Path
from math import pi
from random import Random
import sys
import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop
from rifle import BACK, begin, panel, stud, stamp, spin, offset, rotated

rng = Random(425)
fixture = art.material("Anodised", 0xffffff, 0.33, 0.51, 0.46)
fixture.name = "Display"
art.print_ink.name = "Diffuser"


def tint(col):
    return fixture, col


black, grout, grey, alu, shell, paper, gold, green, cobalt, oak, cherry, rouge = map(
    tint, [0x111920, 0x263039, 0x515258, 0x878882, 0xAEA797, 0xD6CEB1, 0xAC8046,
           0x2C635B, 0x29556A, 0x6D4B36, 0x3C2927, 0xA64633])
lamp = art.print_ink, 0xFFD6A6
frost = art.print_ink, 0xBEF5F1


def finish(name):
    # Increase the radius of the baked contact shadows between shelves.
    art.part.points = [tuple(v / 4 for v in p) for p in art.part.points]
    art.part.finish(name)
    obj = bpy.data.objects[name]
    obj.data.transform(Matrix.Scale(0.004, 4))


def slab(color, x, y, z, w, h, d, bevel=0):
    panel(color, (x, y, z), BACK, w, h, d, 0, bevel)


def storefront():
    begin()
    slab(black, 0, 1300, -615, 5390, 2410, 35)
    slab(grout, 0, 243, -277, 5390, 109, 690, 6)
    slab(grey, 0, 246, 59, 5390, 73, 31, 4)
    slab(alu, 0, 282, 55, 5390, 11, 63)
    slab(black, 0, 2454, -245, 5390, 78, 614)
    slab(alu, 0, 2436, 44, 5390, 35, 32, 3)
    for s in (-1, 1):
        slab(grout, 2679*s, 1358, -285, 40, 2168, 646)
        for x in (900*s, 2675*s):
            slab(black, x, 1360, 0, 79, 2120, 71, 4)
            slab(alu, x, 1360, 34, 56, 2120, 27, 3)
            slab(grey, x+14, 1360, 49, 9, 2120, 4)
            slab(grout, x, 1194, 53, 48, 227, 22, 4)
            for y in (1112, 1284):
                stud(alu, (x, y, 72), BACK, 15, 22, 10, 2)
                slab(black, x, y, 84, 19, 2, 2)
            for y in (331, 2320):
                slab(black, x, y, 55, 71, 51, 18, 4)
                slab(grey, x, y, 64, 66, 43, 5)
        for z in (-52, -19):
            slab(black, 0, 1360 + 1059*s, z, 5320, 19, 24)
    for x in (-1800, 0, 1800):
        slab(grey, x, 2396, -225, 1620, 61, 270)
        slab(lamp, x, 2365, -108, 1580, 14, 36)
        for s in (-1, 1):
            slab(grey, x+750*s, 245, 76, 115, 52, 8)
            for i in range(6):
                slab(black, x+750*s-40+i*16, 245, 81, 8, 40, 4)
    finish("ArcadeFrame")


def optics():
    begin()
    slab(green, 0, 1390, -572, 5320, 2160, 24)
    for x in (-1800, 0, 1800):
        slab(grout, x, 503, -270, 1694, 379, 490, 9)
        slab(oak, x, 693, -277, 1694, 53, 495, 6)
        for i in range(3):
            cx = x + (i-1)*556
            slab(grey, cx, 502, -28, 542, 341, 18, 3)
            slab(alu, cx, 542, -11, 184, 21, 28, 3)
        if x == 0:
            slab(grout, 0, 1510, -417, 1141, 1410, 128, 12)
            slab((art.print_ink, 0x9BB5AB), 0, 1510, -351, 1068, 1345, 13)
            for i, line in enumerate(['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P']):
                stamp(black, (0, 1966 - 232*i + i*i*11, -339), BACK, line, 231 - 34*i)
            slab(rouge, 0, 1245, -340, 864, 9, 3)
            slab(green, 0, 999, -340, 864, 13, 3)
            for s in (-1, 1):
                slab(frost, 670*s, 1510, -361, 21, 1245, 18)
            continue
        for i in range(11):
            slab(grout, x+(i-5)*149, 1510, -534, 20, 1617, 39)
        for j in range(5):
            y = 816 + j*312
            slab(shell, x, y, -324, 1600, 38, 384, 5)
            slab(frost, x, y-21, -137, 1536, 16, 19)
            for i in range(5):
                cx = x + (i-2)*305
                if (i+2*j+(x > 0)) % 7 == 0:
                    continue
                metal = rng.choice([black, gold, oak, grey])
                slab(grout, cx, y+47, -242, 73, 61, 78)
                slab(paper, cx, y+39, -155, 118, 38, 5)
                slab(black, cx, y+42, -152, 60, 5, 2)
                slab(metal, cx, y+98, -189, 33, 5, 8)
                for s in (-1, 1):
                    center = (cx+39*s, y+91, -188)
                    frame = (Vector((1, 0, 0)), Vector((0, .71, 0)), Vector((0, 0, 1)))
                    spin(metal, center, frame, [(-4, 32), (-3, 27), (4, 27), (4, 32)], 10)
                    slab(metal, cx+69*s, y+93, -246, 6, 6, 119)
    finish("Optician")


def records():
    begin()
    slab(cherry, 0, 1390, -572, 5320, 2160, 24)
    for x in (-1800, 1800):
        for row in range(4):
            y = 617 + row*466
            slab(oak, x, y-166, -334, 1610, 54, 405)
            slab(gold, x, y-142, -129, 1610, 12, 17)
            for j in range(4):
                cx = x + (j-1.5)*387
                skin = rng.choice([paper, cobalt, rouge, grey, green, gold])
                slab(skin, cx, y+21, -273, 307, 307, 53)
                stud(black, (cx+25, y+30, -242), BACK, 143, 9, 24)
                stud(rng.choice([paper, cobalt, rouge, green]), (cx+25, y+30, -237), BACK, 53, 6, 14)
                stud(black, (cx+25, y+30, -233), BACK, 6, 4, 8)
                slab(paper, cx-113, y+20, -219, 70, 307, 6)
                for k in range(4):
                    slab(grout, cx-114, y-23*k+140, -214, 42, 9, 4)
    for s in (-1, 1):
        x = s*544
        slab(oak, x, 1372, -327, 543, 1629, 402, 12)
        slab(black, x, 1372, -117, 521, 1602, 31)
        for r, y in [(215, 875), (184, 1440), (86, 1924)]:
            spin(grey, (x, y, -97), BACK, [(0, r), (25, r), (27, r*.87), (0, r*.8)], 28)
            spin(grout, (x, y, -97), BACK, [(0, r*.9), (13, r*.78), (-78, r*.24), (0, 0)], 28)
        slab(lamp, x, 2231, -123, 435, 26, 36)
    for j in range(5):
        y = 689 + j*231
        slab(grey, 0, y, -249, 468, 197, 363, 9)
        slab(black, 0, y, -68, 430, 171, 23)
        for s in (-1, 1):
            stud(alu, (s*157, y, -44), BACK, 40, 38, 12, 6)
        slab(lamp, 0, y+14, -49, 153, 23, 7)
    finish("Vinyl")


def studio():
    begin()
    slab(cobalt, 0, 1390, -572, 5320, 2160, 24)
    for x in (-1800, 0, 1800):
        slab(black, x, 1413, -512, 1551, 2043, 79)
        for s in (-1, 1):
            for j in range(15):
                slab(grey, x+689*s, 520+j*119, -460, 116, 67, 31)
        for j in range(3):
            y = 795+j*576
            slab(alu, x, y-134, -244, 1183, 48, 306, 7)
            slab(frost, x, y-146, -90, 1070, 13, 8)
            for h in (-1, 0, 1):
                u = x+h*365
                if not x and (h or j):
                    continue
                slab(grey, u, y-77, -287, 181, 86, 136, 10)
                slab(black, u, y+24, -298, 202, 117, 107, 9)
                slab(rng.choice([grey, alu, black]), u, y+72, -297, 201, 28, 117, 4)
                slab(black, u-45, y+99, -287, 74, 42, 103, 5)
                slab(alu, u+61, y+91, -287, 25, 21, 40)
                stud(grout, (u, y+21, -188), BACK, 58, 136, 16)
                stud(grey, (u, y+21, -130), BACK, 62, 16, 16)
                stud(black, (u, y+21, -122), BACK, 53, 8, 16)
                stud(green, (u, y+21, -115), BACK, 36, 6, 16)
    slab(cobalt, 0, 1643, -117, 1292, 1110, 175, 11)
    spin(paper, (0, 1774, -19), BACK, [(0, 310), (9, 310), (9, 294), (0, 294)], 48)
    for j in range(6):
        f = rotated(BACK, pi*j/3)
        panel(shell, offset((0, 1774, -19), f, 60, 192, 0), f, 256, 118, 12, 43, 5)
    stamp(paper, (0, 1260, -20), BACK, "STUDIO", 121)
    finish("Studio")


if __name__ == "__main__":
    storefront()
    optics()
    records()
    studio()
    art.export_model(dest / "glass.glb")
    if "--" in sys.argv:
        frame = bpy.data.objects["ArcadeFrame"]
        for x, name in [(-5.4, "Vinyl"), (5.4, "Studio")]:
            part = frame.copy()
            bpy.context.collection.objects.link(part)
            part.location.x = bpy.data.objects[name].location.x = x
        workshop(Path(sys.argv[sys.argv.index("--")+1]).resolve(), (0, 0, 1.32), (1.8, -7.4, 2.06))

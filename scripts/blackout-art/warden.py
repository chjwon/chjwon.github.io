"""Seoul Blackout | W-03 Warden, the command airframe on Hangang Bridge.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/warden.py
Append -- /tmp/warden.blend to save an editable, posed inspection scene.

Dimensions in mm, authored around the game's existing pivots. Export just the
starboard hardware; the animation system mirrors it on the second hardpoint.
The plasma generator and electrical field remain procedural at runtime.
"""

from math import cos, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import rifle as art
from rifle import (
    BACK, LEFT, RIGHT, TOP, X, Y, Z, begin, black, bronze, chrome, export_model,
    fastener, iron, offset, oxide, panel, plate, rotated, slate, smoke,
    spin, stamp, stud, tick, titanium,
)
from drone import (
    TAIL, SIDES, blackout, ceramic, chalk, conduit, copper, gold, ivory, orange,
    origin, pale, rubber, slate_blue,
)

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/warden.glb"
ceramic.name = "Warden_Enamel"
art.steel.name = "Warden_Titanium"
art.print_ink.name = "Warden_Emitter"
red = ceramic, 0xdd3018
navy = ceramic, 0x273548
warm = art.print_ink, 0xff3e0a
hot = art.print_ink, 0xff9e35
DOWN = (X, Z, -Y)


def strut(p, q, width):
    """Oil ram with a polished sliding shaft and two copper wipers."""
    axis = (Vector(q)-Vector(p)).normalized()
    u = axis.orthogonal().normalized()
    frame = (u, axis.cross(u), axis)
    d = (Vector(q)-Vector(p)).length
    spin(chrome, p, frame, [(0, 0), (0, width*.61), (d, width*.61), (d, 0)], 10)
    spin(iron, p, frame, [(0, width), (.48*d, width), (.52*d, .82*width),
                          (.52*d, .58*width), (0, .58*width)], 10)
    for h in (.11, .41, .9):
        stud(oxide if h < .5 else slate, offset(p, frame, 0, 0, h*d),
             frame, width*1.12, width*.46, 10, width*.11)


def hull():
    panel(navy, (0, 0, -473), BACK, 2910, 2290, 2350, 495, 112)
    panel(iron, (0, 70, -1150), BACK, 2560, 2280, 1360, 385, 90)
    panel(slate_blue, (0, -964, -325), BACK, 1850, 940, 2220, 310, 85)
    panel(blackout, (0, -1395, -170), TOP, 1220, 1480, 120, 150, 36)
    for k in range(-4, 5):
        panel(smoke, (k*122, -1467, -170), TOP, 66, 1190, 42, 8, 7)
    # Main exhaust duct and the cooling block on the spine.
    for face, p in [(TAIL, (0, 70, -1810)), (TOP, (0, 1135, -842))]:
        panel(black, p, face, 1510, 1160, 157, 151, 36)
        for j in range(-4, 5):
            panel(slate, offset(p, face, 0, j*109, 103), face, 1190, 52, 88, 18, 10)
        for i in (-1, 1):
            panel(warm, offset(p, face, 661*i, 0, 80), face, 33, 783, 12)
    # Concentric induction rings surrounding the animated optical insert.
    spin(iron, origin, BACK, [(340, 0), (340, 1345), (1080, 1180),
                              (1335, 1020), (1380, 945), (1380, 0)], 24, False)
    spin(black, origin, BACK, [(1180, 1120), (1260, 1100), (1355, 1020),
                              (1400, 985), (1400, 850), (1230, 850)], 48)
    spin(titanium, origin, BACK, [(1290, 1071), (1362, 1054), (1385, 1020),
                                  (1385, 997), (1280, 997)], 48)
    spin(bronze, origin, BACK, [(1382, 956), (1418, 948), (1428, 912),
                                (1428, 903), (1382, 903)], 48)
    for j in range(36):
        f = rotated(BACK, j*tau/36)
        def cell(paint, x, z, w, h, d, edge=0):
            panel(paint, offset(origin, f, x, 0, z), f, w, h, d, edge*1.7, edge)
        cell(slate if j % 3 else chrome, 1090, 1210, 144, 127, 243, 13)
        cell(warm if j % 3 else hot, 876, 1409, 36, 111, 23)
        if not j % 3:
            fastener(offset(origin, f, 1090, 0, 1332), BACK, 32, iron)
    panel(black, (0, 1220, 805), BACK, 926, 304, 1013, 88, 44)
    panel(ivory, (0, 1320, 957), BACK, 792, 283, 880, 94, 34)
    stamp(navy, (0, 1324, 1402), BACK, "W-03", 143)
    for side, face in SIDES:
        def pos(x, y, z):
            return (x*side, y, z)
        # Tall swept tail, flying buttress, diagonal hydraulic links.
        plate(slate_blue, pos(1190, 0, 0), LEFT,
              [(-2010, 1740), (-1760, 1990), (-1410, 1930), (-90, 950),
               (-440, 345), (-1920, 495)], 257, 50)
        plate(ivory, pos(1310, 0, 0), LEFT,
              [(-1900, 1680), (-1715, 1880), (-1410, 1820), (-464, 1090),
               (-1440, 1180)], 89, 21)
        panel(red, pos(1190, 1573, -1176), LEFT, 201, 434, 371, 28, 18, -.66)
        panel(iron, pos(1655, 89, -275), BACK, 865, 1332, 2150, 253, 67)
        panel(blackout, pos(1710, 123, 791), BACK, 564, 986, 131, 103, 31)
        for i in range(-3, 4):
            panel(smoke, pos(1710, 141+i*113, 865), BACK, 452, 43, 124, 13, 8)
            panel(warm, pos(1710, 194+i*113, 855), BACK, 361, 18, 15)
        panel(ivory, pos(1891, 622, -312), BACK, 1217, 458, 2198, 133, 54, .33*side)
        panel(red, pos(2080, 697, -312), BACK, 205, 470, 2220, 34, 13, .33*side)
        strut(pos(848, -979, -611), pos(2130, 373, -907), 93)
        strut(pos(1107, 860, -1320), pos(2452, 660, -879), 111)
        for h in (0, 126):
            conduit(black if h else copper, [pos(1280, 479+h, -1218), pos(1882, 550+h, -1494),
                                           pos(2210, 250+h, -1302), pos(2263, 83+h, -738),
                                           pos(1887, -342+h, -42)], 53)
        # Floating jaw armour flanking the inverted V of the chin.
        f = rotated(BACK, -.33*side)
        panel(slate_blue, pos(821, -1072, 619), f, 1051, 426, 940, 137, 48)
        panel(pale, pos(813, -1107, 1110), f, 904, 244, 118, 69, 31)
        panel(black, pos(813, -1107, 1177), f, 710, 110, 56, 32, 12)
        tick(warm, pos(813, -1107, 1209), f, 601, 48)
        for i in (-1, 1):
            fastener(offset(pos(813, -1107, 1171), f, i*391, 0, 0), BACK, 28)
        for i in range(4):
            panel(smoke, pos(86+i*121, -1220-i*16, 917), BACK, 59, 318, 221, 22, 13, .24*side)


def visor():
    # Split kabuto-like face shield. The cheek and eyebrow pivot as a unit,
    # lifting clear of the glowing heat exchanger in the final phase.
    plate(black, (0, 0, 761), BACK, [(85, 1110), (990, 751), (1690, 961),
                                    (1810, 1510), (1604, 1664), (496, 1436)], 950, 61)
    plate(ivory, (0, 0, 770), BACK,
          [(218, 1100), (980, 916), (1490, 1020), (1850, 1549),
           (1800, 1714), (1164, 1574), (403, 1380)], 1127, 57)
    f = rotated(BACK, .249)
    for x, y, w in [(1261, 1314, 242), (1027, 1256, 71)]:
        tick(red, (x, y, 1338), f, w, 411)
    for p in [(537, 1215, 1335), (1543, 1375, 1335), (1602, 1498, 1335)]:
        fastener(p, BACK, 43)
    panel(navy, (1358, 119, 768), BACK, 467, 1739, 910, 190, 45, -.243)
    panel(ivory, (1360, 98, 1171), BACK, 370, 1607, 308, 136, 43, -.243)
    f = rotated(BACK, -.243)
    p = (1370, 134, 1337)
    panel(blackout, p, f, 245, 1105, 104, 80, 22)
    for j in range(-4, 3):
        panel(smoke, offset(p, f, 0, j*99, 68), f, 201, 44, 83, 8, 6)
    for j in (349, 425):
        tick(warm, offset(p, f, 0, j, 54), f, 170, 52)
    fastener(offset(p, f, 0, -651, -11), f, 51)
    stud(iron, (1609, 619, 910), RIGHT, 239, 480, 18, 28)
    fastener((1850, 619, 910), RIGHT, 120, titanium)


def carriage():
    panel(navy, (895, 0, 0), BACK, 1570, 386, 822, 120, 69)
    panel(smoke, (860, -141, 0), BACK, 1380, 172, 863, 35, 28)
    panel(orange, (786, -141, 0), BACK, 259, 185, 887, 33, 17)
    for i in (-1, 1):
        strut((21, 0, i*467), (1785, 0, i*467), 134)
    for i in range(7):
        panel(black, (311+130*i, 192, 0), TOP, 55, 652, 66)


def turbine():
    # Duct is open on both ends. Stator vanes lead to a separate swept rotor.
    spin(iron, origin, TOP, [(-381, 994), (-388, 1090), (-281, 1171),
                            (122, 1183), (372, 1101), (390, 968),
                            (343, 885), (278, 863), (-263, 892)], 48)
    spin(ivory, origin, TOP, [(-266, 1148), (-207, 1210), (127, 1210),
                             (304, 1168), (365, 1110), (365, 1050), (194, 1050)], 48)
    for f in (TOP, DOWN):
        spin(titanium, origin, f, [(309, 994), (392, 993), (401, 935),
                                  (361, 901), (318, 901)], 48)
        spin(warm, origin, f, [(315, 886), (340, 886), (340, 916), (315, 916)], 48)
        spin(slate, origin, f, [(209, 0), (209, 297), (296, 297),
                                (440, 187), (440, 0)], 22)
        stud(black, offset(origin, f, 0, 0, 436), f, 149, 34, 18, 9)
        stud(hot, offset(origin, f, 0, 0, 451), f, 109, 21, 18, 7)
    for j in range(10):
        f = rotated(TOP, tau*j/10)
        p = offset(origin, f, 1096, 0, 0)
        t = (f[1], Y, f[0])
        panel(red if j % 2 else navy, p, t, 264, 705, 291, 91, 23)
        panel(black, offset(p, t, 0, 12, 145), t, 170, 499, 37, 62, 14)
        tick(warm, offset(p, t, 0, 12, 167), t, 91, 231)
        fastener(offset(p, f, -19, 0, 355), TOP, 56, titanium)
        if not j % 2:
            panel(slate, offset(origin, f, 563, 0, -210), f, 802, 106, 94, 19, 11, -.21)
            panel(orange, offset(origin, f, 530, 0, -210), f, 139, 114, 110, 14, 8, -.21)


def rotor():
    stud(black, origin, TOP, 219, 558, 16, 21)
    for j in range(15):
        f = rotated(TOP, j*tau/15)
        # Change angle of attack and chord along the blade's length.
        root = f[0]
        rot = (root, f[1]*.916+Y*.4, Y*.916-f[1]*.4)
        plate(smoke if j % 3 else titanium, origin, rot,
              [(147, -47), (497, -114), (837, -290), (826, -72),
               (591, 39), (123, 48)], 37, 11)


def iris_leaf():
    # One of twelve overlapping heat shields. Authored about the drive pin
    # on the +X spoke, the first 55 mm of the eye stays open for the pilot.
    pivot = 886
    def arc(surface, inner, outer, start, end, z, depth, edge):
        def vertex(r, theta):
            a = theta + .31*(1-r/920)
            return (r*cos(a)-pivot, r*sin(a))
        curve = [(inner, start), ((inner+outer)*.5, start), (outer, start),
                 (outer, (start+end)*.5), (outer, end), ((inner+outer)*.5, end),
                 (inner, end), (inner, (start+end)*.5)]
        plate(surface, (0, 0, z), BACK, [vertex(*v) for v in curve], depth, edge)
    arc(iron, 53, 929, -.259, .259, 0, 29, 4)
    arc(slate_blue, 153, 806, -.196, .215, 14, 14, 3)
    arc(titanium, 76, 893, -.257, -.204, 16, 9, 1)
    arc(blackout, 267, 816, -.117, .142, 21, 8, 2)
    arc(oxide, 102, 732, .149, .196, 22, 6, 1)
    arc(bronze, 64, 108, -.243, .251, 16, 8, 2)
    for j in range(4):
        arc(slate, 477+j*76, 507+j*76, -.105, .127, 27, 6, 2)
    arc(orange, 303, 387, -.088, .114, 27, 9, 3)
    stud(blackout, (0, 0, 20), BACK, 51, 24, 16, 5)
    fastener((0, 0, 32), BACK, 33, titanium)


def seeker():
    # One captive nose. The game instances it twelve times and draws
    # the empty seats after each launch. Local origin at the breech face.
    spin(navy, origin, BACK, [(-141, 0), (-141, 127), (-117, 137), (19, 137),
                               (27, 128), (36, 123), (36, 0)], 20)
    spin(ivory, origin, BACK, [(7, 138), (21, 138), (26, 130)], 20)
    spin(red, origin, BACK, [(24, 116), (39, 121), (102, 105), (138, 83),
                             (171, 54), (170, 0)], 20)
    spin(navy, origin, BACK, [(166, 44), (175, 41), (190, 26), (198, 0)], 16)
    for i in range(4):
        a = tau*i/4
        panel(ivory, (98*cos(a), 98*sin(a), 100), BACK, 18, 14, 18, 3, 2, a)


def launcher():
    panel(navy, (0, 0, 0), BACK, 1160, 1760, 1330, 212, 70)
    panel(ivory, (0, 0, 418), BACK, 1230, 1840, 589, 211, 37)
    panel(blackout, (0, 0, 613), BACK, 1134, 1742, 247, 208, 21)
    panel(red, (0, 0, -159), BACK, 1181, 1790, 196, 197, 27)
    for s, f in SIDES:
        for j in (-1, 0, 1):
            p = (s*266, 534*j, 0)
            # Recessed firebrick, fluted steel lip and four ceramic catches.
            # No permanent emitter here. A single chamber heats before firing.
            spin(blackout, p, BACK, [(733, 0), (737, 172), (786, 174), (786, 0)], 16)
            spin(smoke, p, BACK, [(738, 218), (772, 229), (815, 222),
                                   (833, 198), (830, 165), (747, 158)], 16, False)
            spin(titanium, p, BACK, [(808, 224), (819, 220), (834, 199),
                                      (834, 188), (829, 179)], 16)
            spin(oxide, p, BACK, [(804, 165), (827, 163), (836, 174),
                                  (829, 182), (807, 172)], 16)
            for i in range(4):
                a = tau*(i+.5)/4
                finger = offset(p, BACK, 213*cos(a), 213*sin(a), 799)
                panel(ivory if i % 2 else slate, finger, BACK, 59, 79, 106, 12, 5, a)
                pad = offset(finger, BACK, 0, 0, 54)
                tick(orange, pad, BACK, 32, 58, a)
            for i in (-1, 1):
                stud(bronze, offset(p, BACK, 0, 244*i, 745), BACK, 14, 14, 6)
        # A graphite splash guard keeps the outward row in silhouette.
        panel(slate, (s*488, 0, 749), BACK, 61, 1446, 108, 23, 9)
        for y in (-267, 267):
            panel(slate, (s*243, y, 756), BACK, 460, 38, 47, 14, 4)
            for i in range(3):
                tick(ivory, (s*(220+63*i), y, 781), BACK, 29, 29, .38)
        panel(iron, (s*564, 0, 0), f, 642, 1217, 116, 82, 26)
        for j in range(-3, 4):
            panel(slate, (s*631, j*135, -16), f, 493, 74, 48, 26, 6)
    for i in (-1, 1):
        for j in (-1, 1):
            fastener((i*521, j*514, 735), BACK, 37, titanium)
            tick(gold, (i*266, j*813, 740), BACK, 171, 26)


def boom():
    panel(iron, (821, 0, 0), BACK, 1711, 532, 558, 139, 54)
    panel(ivory, (938, 141, 0), BACK, 926, 570, 763, 115, 56, .062)
    panel(red, (778, 135, 0), BACK, 195, 583, 775, 48, 19, .062)
    strut((228, -212, 268), (1607, -217, 277), 77)
    for i in (0, 1690):
        stud(black, (i, 0, -57), BACK, 355, 896, 20, 42)
        stud(smoke, (i, 0, 391), BACK, 249, 74, 20, 22)
        fastener((i, 0, 436), BACK, 132)
    conduit(orange, [(0, 0, -321), (397, 396, -403), (1149, 404, -464),
                     (1513, 224, -346), (1690, 0, -344)], 45)


def cannon():
    panel(navy, (0, 0, 0), BACK, 915, 867, 1664, 205, 74)
    panel(pale, (321, 0, 216), BACK, 460, 822, 1332, 156, 51)
    panel(red, (321, 0, 511), BACK, 471, 840, 193, 148, 24)
    stud(slate, (510, 0, -269), RIGHT, 357, 237, 20, 34)
    stud(black, (625, 0, -269), RIGHT, 256, 63, 20, 18)
    fastener((657, 0, -269), RIGHT, 143, titanium)
    spin(iron, origin, BACK, [(740, 0), (740, 423), (918, 423),
                             (1001, 361), (1040, 321), (1040, 0)], 24)
    spin(chrome, origin, BACK, [(791, 399), (791, 442), (906, 442), (906, 399)], 48, False, 27)
    spin(oxide, origin, BACK, [(974, 366), (974, 386), (1010, 386), (1010, 318)], 20)
    panel(iron, (330, -452, 0), BACK, 331, 350, 1075, 93, 33)
    stud(slate, (330, -454, 0), RIGHT, 250, 480, 16, 36)
    fastener((572, -454, 0), RIGHT, 116, bronze)
    for s in (-1, 1):
        strut((-180, s*319, -629), (-170, s*329, 671), 128)
        conduit(copper, [(19, s*384, -613), (19, s*506, -235),
                         (19, s*521, 550), (114, s*360, 745)], 53)


def barrel():
    stud(iron, (0, 0, 1348), BACK, 137, 730, 12, 31)
    for z, r, h, paint in [(1070, 329, 102, smoke), (1277, 311, 49, oxide),
                           (1550, 345, 192, navy), (1600, 351, 42, titanium)]:
        stud(paint, (0, 0, z), BACK, r, h, 20, min(h*.19, 18))
    for j in range(6):
        a = tau*j/6
        p = (196*cos(a), 196*sin(a), 0)
        stud(smoke, offset(p, BACK, 0, 0, 1372), BACK, 92, 723, 10, 12)
        spin(black, p, BACK, [(1640, 81), (1640, 94), (1741, 94),
                              (1756, 69), (1756, 57), (1640, 57)], 12)
        stud(warm, offset(p, BACK, 0, 0, 1737), BACK, 60, 7, 12)


def claw():
    # Tapered ceramic scabbard with an exposed induction edge.
    panel(slate, (0, -478, -74), BACK, 304, 1224, 803, 118, 41, -.05)
    panel(ivory, (-72, -418, 62), BACK, 342, 1076, 760, 107, 39, -.05)
    panel(red, (-72, -431, 62), BACK, 371, 197, 781, 36, 18, -.05)
    profile = [(94, -662), (32, -1117), (-396, -1664), (-403, -1391), (-147, -671)]
    plate(iron, (0, 0, 492), BACK, profile, 483, 36)
    plate(titanium, (0, 0, 583), BACK,
          [(-99, -692), (-36, -1015), (-387, -1577), (-383, -1348)], 322, 22)
    plate(warm, (0, 0, 497), BACK,
          [(-152, -706), (-91, -815), (-409, -1612), (-433, -1410)], 188)
    for i in range(4):
        panel(blackout, (-94, -236+i*71, 441), BACK, 182, 40, 37, 9)
    fastener((-93, -611, 445), BACK, 51)


def shutter():
    panel(slate_blue, (499, 0, 14), BACK, 982, 2006, 252, 97, 37)
    panel(blackout, (421, 0, 120), BACK, 803, 1479, 146, 98, 24)
    panel(smoke, (853, 0, 139), BACK, 235, 1841, 217, 87, 32)
    panel(iron, (851, 0, 243), BACK, 142, 1241, 61, 48, 11)
    for i in range(-5, 6):
        panel(titanium, (851, i*104, 277), BACK, 108, 49, 41)
    for i in (-1, 1):
        panel(ivory, (389, i*800, 140), BACK, 734, 274, 192, 65, 29, -.198*i)
        panel(red, (250, i*829, 140), BACK, 133, 285, 207, 26, 12, -.198*i)
        fastener((853, i*751, 249), BACK, 77)
        panel(warm, (46, i*560, 191), BACK, 43, 218, 31)
        for j in (-1, 1):
            panel(slate, (378, i*220+j*101, 199), BACK, 689, 41, 19, 18, 7, -.52)


def build():
    for name, draw in (("Hull", hull), ("Visor", visor), ("Carriage", carriage),
                       ("Turbine", turbine), ("Rotor", rotor), ("Launcher", launcher),
                       ("Boom", boom), ("Cannon", cannon), ("Barrel", barrel),
                       ("Claw", claw), ("Shutter", shutter), ("Seeker", seeker),
                       ("Iris", iris_leaf)):
        batch = begin()
        draw()
        # Bake cavity shading at airframe scale instead of hand-tool scale.
        batch.points = [tuple(c/17 for c in p) for p in batch.points]
        batch.surfaces = [(ceramic if mat == art.composite else mat, color)
                          for mat, color in batch.surfaces]
        if name in ("Seeker", "Iris"):
            # A single PBR surface permits one instanced draw for each bank.
            batch.surfaces = [(ceramic, color) for _, color in batch.surfaces]
        batch.finish("Warden_"+name)
        bpy.data.objects["Warden_"+name].data.transform(Matrix.Scale(.017, 4))
    export_model(DEST)


def studio(destination):
    """Position the exported joints in their late-game pose for inspection."""
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Hangang morning")
    scene.world.color = (.029, .047, .071)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    for mat in (ceramic, art.steel):
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links
        socket = nodes["Principled BSDF"].inputs["Base Color"]
        source = socket.links[0].from_socket
        color = nodes.new("ShaderNodeVertexColor")
        color.layer_name = "Color"
        product = nodes.new("ShaderNodeMix")
        product.data_type = "RGBA"
        product.blend_type = "MULTIPLY"
        product.inputs[0].default_value = 1
        links.new(color.outputs["Color"], product.inputs[6])
        links.new(source, product.inputs[7])
        links.new(product.outputs[2], socket)
    bulb = art.print_ink.node_tree.nodes["Principled BSDF"]
    bulb.inputs["Base Color"].default_value = art.rgb(0xfc1f0a)
    bulb.inputs["Emission Color"].default_value = art.rgb(0xff190a)
    bulb.inputs["Emission Strength"].default_value = 3.5

    # Temporary plasma aperture for Blender only.
    begin()
    spin(warm, origin, BACK, [(1372, 0), (1372, 856), (1414, 856), (1478, 0)], 48)
    spin(slate, origin, BACK, [(1412, 511), (1481, 511), (1481, 636), (1412, 636)], 48)
    art.part.finish("Preview plasma")
    bpy.data.objects["Preview plasma"].data.transform(Matrix.Scale(.001, 4))

    def pose(name, parent, pos=(0, 0, 0), angles=(0, 0, 0)):
        obj = bpy.data.objects["Warden_"+name]
        obj.parent = parent
        obj.location = (pos[0], -pos[2], pos[1])
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = (Quaternion((1, 0, 0), angles[0])
                                   @ Quaternion((0, 0, 1), angles[1])
                                   @ Quaternion((0, -1, 0), angles[2]))
        return obj

    def empty(name):
        node = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(node)
        return node

    arm = empty("Right")
    pose("Visor", arm, (.32, .12, -.25), (0, 0, .177))
    launcher_mount = pose("Launcher", arm, (2.08, 1.97, -.08), (-.2, 0, -.45))
    round_ = pose("Seeker", launcher_mount, (.266, .534, .788))
    for i in range(1, 6):
        copy = round_.copy()
        copy.location.x = -.266 if i % 2 else .266
        copy.location.z = .534 * (1 - i//2)
        bpy.context.collection.objects.link(copy)
    piston = pose("Carriage", arm, (1.76, .427, -.337), (0, 0, .73))
    piston.scale.x = 1.305
    fan = pose("Turbine", arm, (3.496, 1.98, -.337), (1.57, -.092, -.005))
    pose("Rotor", fan)
    pose("Boom", arm, (1.45, -.61, .02), (0, 0, -.601))
    gun = pose("Cannon", arm, (2.84, -1.565, .29), (.12, -.137, -.57))
    pose("Barrel", gun)
    pose("Claw", gun, (.33, -.46, -.06))
    pose("Shutter", arm, (1.09, 0, 1.57))

    def mirror(src, dst):
        for child in src.children:
            duplicate = child.copy()
            duplicate.parent = dst
            bpy.context.collection.objects.link(duplicate)
            mirror(child, duplicate)

    other = empty("Left")
    other.scale.x = -1
    mirror(arm, other)

    # Alternate the two three-round bursts in the inspection scene.
    scene.render.fps = 60
    scene.frame_start, scene.frame_end = 0, 200
    for side, root in enumerate((arm, other)):
        bank = next(c for c in root.children if c.name.startswith("Warden_Launcher"))
        for obj in bank.children:
            row = 1 - round(obj.location.z/.534)
            delay = 3 if obj.location.x < 0 else 0
            fire = 21 + round((2*(row+delay)+side)*.24*1.55*60)
            for t, seat in ((0, .788), (fire-15, .788), (fire-2, .941),
                            (fire, .978), (fire+1, .494), (fire+87, .494),
                            (fire+112, .788)):
                obj.location.y = -seat
                obj.keyframe_insert(data_path='location', index=1, frame=t)
            if obj.animation_data:
                for layer in obj.animation_data.action.layers:
                    for strip in layer.strips:
                        for bundle in strip.channelbags:
                            for curve in bundle.fcurves:
                                for key in curve.keyframe_points:
                                    key.interpolation = 'LINEAR'
    blade = bpy.data.objects["Warden_Iris"]
    for i in range(12):
        part = blade if not i else blade.copy()
        if i:
            part.animation_data_clear()
            bpy.context.collection.objects.link(part)
        a = tau*i/12
        part.rotation_mode = 'XYZ'
        for frame, closure in ((0, 0), (10, 0), (30, 1), (39, 1), (61, 0)):
            part.location = (.886*cos(a), -.95-.487*closure, .886*sin(a))
            part.rotation_euler.y = -a - (1-closure)*1.39
            part.keyframe_insert(data_path='rotation_euler', index=1, frame=frame)
            part.keyframe_insert(data_path='location', index=1, frame=frame)
    scene.frame_set(35)

    def aim(data, position):
        obj = bpy.data.objects.new(data.name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj
    for name, position, color, power in (
        ("Skylight", (-7, -9, 8), (.86, .93, 1), 2550),
        ("Edge", (.8, 5, 6), (.54, .77, 1), 2520),
        ("Sun", (7, -3, -.25), (1, .52, .21), 1400),
    ):
        area = bpy.data.lights.new(name, 'AREA')
        area.energy, area.color, area.size = power, color, 7
        aim(area, position)
    camera = bpy.data.cameras.new("Warden W-03")
    camera.lens = 60
    scene.camera = aim(camera, (-6.7, -18, -.88))
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)


if __name__ == "__main__":
    build()
    if "--" in sys.argv:
        studio(Path(sys.argv[sys.argv.index("--")+1]).resolve())

"""Seoul Blackout | Kite interceptor and Heron backline marksman.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/specialists.py
Append -- /tmp/specialists.blend to save the editable, assembled studio scene.

Author in millimetres with +Z facing the target. Export the two starboard
outriggers once. The game mirrors their pivot hierarchies. The sight disk
and all timing cues are rendered in WebGL against the simulation clock.
The optional 60 fps preview scans the complete charge range over frames
0 to 120, then releases the two mechanisms and returns to idle.
"""

from math import atan2, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import rifle as art
from rifle import (
    BACK, TOP, X, Z, begin, black, bronze, chrome, export_model,
    fastener, iron, offset, oxide, panel, plate, rotated, slate, smoke,
    spin, stamp, stud, tick, titanium,
)
from drone import SIDES, TAIL, blackout, ceramic, conduit, gold, origin

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/specialists.glb"
ceramic.name = "Airframe"
safety = ceramic, 0xff8424
ochre = ceramic, 0xc34408
blue = ceramic, 0x466584
cyan = ceramic, 0x81c0e0
ice = ceramic, 0xd3e2e6
navy = ceramic, 0x1f3047
carbon = ceramic, 0x283340

# Pure green is reserved for lamp masks. The green component encodes the
# activation threshold in linear space. No extra material slot per light.
led = art.print_ink, 0x003900
# Red-only vertices are the thin ceramic sleeves around the motor windings.
# Their temperature belongs to the specific failed mount in the runtime.
winding = art.print_ink, 0xff0000


def segment(i, count):
    return art.print_ink, round(255*((i+1)/count)**(1/2.2)) << 8


def prism(i, count):
    # Pure blue stores a diffuser's turn-on level in the packed colour
    # stream. Keep a separate mask from the tiny green instrument diodes.
    linear = (i+1)/count
    return art.print_ink, round(255*(1.055*linear**(1/2.4)-.055))


def finish(name):
    batch = art.part
    batch.points = [tuple(c/3.8 for c in p) for p in batch.points]
    batch.surfaces = [(mat if mat == art.print_ink else ceramic, color)
                      for mat, color in batch.surfaces]
    batch.finish(name)
    obj = bpy.data.objects[name]
    obj.data.transform(Matrix.Scale(.0038, 4))
    # The mask skips baked occlusion; all surfaces then share one PBR pass.
    if len(obj.data.materials) > 1:
        obj.data.materials.pop(index=obj.data.materials.find(art.print_ink.name))
    return obj


def eye(long_range):
    # Keep the unobstructed glass at +383.4 mm. This is the exact centre
    # used by the role-specific critical sphere in the mission.
    spin(black, origin, BACK, [(22, 0), (22, 238), (88, 251), (245, 239),
                              (327, 237), (361, 212), (374, 188), (374, 0)], 36)
    spin(titanium, origin, BACK, [(217, 234), (223, 249), (241, 249),
                                  (255, 242), (255, 232)], 32)
    spin(navy if long_range else bronze, origin, BACK,
         [(245, 232), (248, 245), (316, 245), (329, 234), (311, 228)], 64, False, 9)
    spin(blue if long_range else iron, origin, BACK,
         [(318, 231), (333, 248), (352, 247), (367, 215), (362, 207)], 36)
    spin(chrome, origin, BACK, [(360, 194), (366, 222), (373, 222),
                                (379, 212), (379, 194)], 48)
    spin(blackout, origin, BACK, [(367, 0), (367, 205), (381, 205), (381, 0)], 48)
    for j in range(32):
        f = rotated(BACK, tau*j/32)
        p = offset(origin, f, 228, 0, 356)
        if j % 8:
            tick(cyan if long_range else gold, offset(p, f, 0, 0, 6), f,
                 15 if j % 4 else 23, 5 if j % 4 else 8)
        else:
            stud(black, p, f, 14, 14, 10, 3)
            stud(titanium, offset(p, f, 0, 0, 9), f, 7, 6, 6, 1)


def emitter(s, long_range):
    # Twin flash sockets are shared with the distant proxy.
    x, y = s*250, -209
    p = (x, y, 0)
    panel(carbon, (x, y, 14), BACK, 143, 140, 457, 44, 13, s*.27)
    panel(ice if long_range else safety, (x+s*48, y, 21), BACK, 82, 134, 361, 23, 11, s*.27)
    spin(iron, p, BACK, [(214, 0), (214, 73), (308, 73), (331, 57),
                         (391, 57), (391, 0)], 12, False)
    spin(titanium, p, BACK, [(258, 70), (258, 79), (282, 79), (287, 70)], 16)
    spin(cyan if long_range else ochre, p, BACK,
         [(303, 58), (303, 74), (343, 68), (348, 56)], 12, False)
    spin(slate, p, BACK, [(369, 48), (369, 63), (418, 63),
                          (433, 52), (433, 34), (388, 34)], 16, False)
    stud(blackout, (x, y, 423), BACK, 32, 6, 12)
    stud(led, (x, y, 428), BACK, 16, 5, 12)


def drive(long_range):
    panel(carbon, (0, -19, -129), BACK, 531, 432, 503, 118, 28)
    panel(iron, (0, -31, -272), BACK, 402, 380, 284, 72, 22)
    panel(blackout, (0, 25, -409), TAIL, 301, 179, 39, 19, 9)
    for i in range(-2, 3):
        panel(smoke, (0, 25+31*i, -428), TAIL, 271, 13, 17)
    panel(led, (0, -101, -417), TAIL, 224, 13, 9)
    for s, f in SIDES:
        emitter(s, long_range)
        panel(blue if long_range else ochre, (s*236, 0, -159), f, 340, 273, 93, 42, 15)
        panel(iron, (s*269, -50, -167), f, 209, 111, 58, 19, 9)
        for k in range(5):
            tick(blackout, (s*299, -48, -234+k*35), f, 17, 84, -.19)
        conduit(cyan if long_range else safety,
                [(s*202, 49, -349), (s*281, 59, -314), (s*301, 64, -212),
                 (s*298, 66, -66), (s*255, -21, 116)], 11)
    eye(long_range)


def kite():
    drive(False)
    # Snub-nosed overhanging crash cage with an inset double-V port.
    plate(safety, (0, 215, 0), TOP,
          [(-91, -341), (-342, -57), (-266, 211), (-176, 382),
           (176, 382), (266, 211), (342, -57), (91, -341)], 107, 17)
    panel(iron, (0, 272, -156), TOP, 278, 376, 41, 63, 8)
    for i in range(6):
        panel(black, (0, 293, -237+i*38), TOP, 182, 17, 12, 4)
    panel(gold, (0, 267, 261), BACK, 252, 96, 181, 39, 12)
    stamp(black, (0, 276, 354), BACK, "K-12", 42)
    for s, _ in SIDES:
        outline = [(178, 182), (304, 219), (350, 90), (304, -156),
                   (247, -132), (238, -56), (254, 94)]
        plate(safety, (0, 0, 186), BACK, [(s*x, y) for x, y in outline], 215, 13)
        f = rotated(BACK, -s*.164)
        panel(iron, (s*293, 34, 294), f, 49, 177, 31, 13, 5)
        for k in range(4):
            tick(segment(k, 4), offset((s*293, 34, 312), f, 0, 51-k*33, 0), f, 29, 17)
        fastener((s*274, 157, 294), BACK, 14)
        # Two swept facets form the rescue-yellow brow over the lens.
        f = rotated(BACK, .244*s)
        p = (s*217, 253, 197)
        panel(safety, p, f, 293, 113, 269, 35, 12)
        for k in (-1, 1):
            tick(carbon, offset(p, f, k*22, 0, 138), f, 23, 88, -.29*s)
        fastener(offset(p, f, s*98, 0, 137), f, 15)
        tip = [(46, -231), (178, -169), (236, -254), (207, -331), (108, -306)]
        plate(slate, (0, 0, 114), BACK, [(s*x, y) for x, y in tip], 374, 18)
        panel(gold, (s*142, -266, 290), BACK, 111, 62, 49, 18, 6, -.26*s)
        tick(black, (s*142, -266, 316), BACK, 62, 19, -.26*s)


def heron():
    drive(True)
    # Vertical truss, cable conduits and ice-blue laminated plates.
    panel(navy, (0, 211, -67), BACK, 328, 177, 551, 52, 18)
    panel(ice, (0, 293, -74), TOP, 257, 454, 54, 72, 11)
    panel(blue, (0, 279, 210), BACK, 314, 111, 225, 29, 14)
    stamp(ice, (0, 288, 325), BACK, "H-77", 48)
    for s, _ in SIDES:
        panel(ice, (s*227, 144, 149), BACK, 125, 340, 304, 48, 12, -.29*s)
        panel(blue, (s*258, 183, 301), BACK, 94, 215, 63, 26, 8, -.29*s)
        f = rotated(BACK, -.29*s)
        panel(blackout, (s*258, 183, 332), f, 51, 162, 21, 11, 4)
        tick(led, (s*258, 183, 344), f, 14, 110)
        panel(ice, (s*271, -69, 141), BACK, 93, 217, 317, 22, 8, .13*s)
        fastener((s*279, -31, 301), BACK, 16, titanium)
        fastener((s*263, -99, 301), BACK, 16, titanium)
        panel(navy, (s*128, -269, -34), BACK, 103, 271, 291, 28, 11, -.06*s)
        panel(ice, (s*130, -317, 94), BACK, 79, 156, 61, 24, 7, -.06*s)
        stud(slate, (s*128, -346, -86), TOP, 35, 201, 16)
        conduit(cyan, [(s*132, -248, -166), (s*174, -301, -204),
                       (s*170, -358, -216), (s*101, -420, -162)], 12)
    panel(slate, (0, -196, -123), BACK, 285, 129, 318, 45, 8)


def rangefinder():
    # Suspended stereo rangefinder. Rails carry the linked glare masks past
    # the optical centre without covering either line sensor at full lock.
    panel(navy, (0, 0, -57), BACK, 396, 189, 336, 49, 18)
    panel(ice, (0, 64, 29), BACK, 392, 99, 408, 26, 11)
    panel(slate, (0, 101, 235), BACK, 272, 24, 75, 6, 4)
    panel(black, (0, 85, 274), BACK, 284, 42, 18, 9, 4)
    for i in range(9):
        tick(segment(i, 9), (-111+i*28, 85, 284), BACK, 18, 21)
    for s, f in SIDES:
        x = s*97
        stud(chrome, (s*128, 149, -86), TOP, 23, 192, 12)
        p = (x, -9, 0)
        spin(slate, p, BACK, [(39, 0), (39, 86), (184, 86),
                              (204, 76), (204, 0)], 14, False)
        spin(blue, p, BACK, [(138, 82), (138, 93), (164, 93), (164, 82)], 14, False)
        spin(blackout, p, BACK, [(181, 0), (181, 73), (224, 73),
                                 (235, 57), (235, 54), (213, 54), (213, 0)], 20)
        stud(navy, (x, -9, 219), BACK, 52, 7, 20)
        spin(blue, (x, -9, 0), BACK, [(222, 43), (222, 52), (226, 51), (228, 39)], 24)
        spin(cyan, (x, -9, 0), BACK, [(223, 31), (225, 41), (229, 38), (228, 31)], 24)
        stud(blackout, (x, -9, 225), BACK, 30, 6, 20, 2)
        panel(segment(3, 5), (x, -9, 229), BACK, 45, 13, 4, 4)
        panel(ice, (x-13, 9, 226), BACK, 15, 6, 5, 2, 1, .33)
        panel(navy, (s*182, -10, 214), BACK, 42, 165, 83, 10, 6)
        panel(chrome, (s*182, -10, 254), BACK, 13, 151, 7, 4, 2)
        for j in (-1, 1):
            panel(ice, (s*182, -10+j*82, 224), BACK, 39, 24, 74, 6, 3)
        for j in (-1, 0, 1):
            tick(blackout, (s*182, -10+j*30, 258), BACK, 15, 4)
        panel(slate, (s*127, -90, 143), BACK, 112, 26, 96, 8, 4)
        fastener((s*199, -11, -99), f, 21)


def glare_mask():
    # One stamped bridge spans both cameras. Rotate the second bridge by
    # half a turn to obtain the lower shutter without mirrored normals.
    plate(navy, (0, 0, 0), BACK, [
        (-173, 2), (-164, 0), (-41, 0), (-29, 7), (29, 7), (41, 0),
        (164, 0), (173, 3), (173, 39), (-173, 39),
    ], 12, 2)
    panel(blue, (0, 25, 7), BACK, 112, 25, 11, 8, 3)
    for s in (-1, 1):
        panel(ice, (s*108, 22, 7), BACK, 93, 30, 9, 6, 3)
        panel(navy, (s*105, 22, 12), BACK, 63, 11, 4, 4)
        tick(segment(4, 5), (s*105, 22, 15), BACK, 55, 6)
        panel(titanium, (s*180, 21, 7), BACK, 30, 31, 14, 5, 3)
        fastener((s*180, 21, 15), BACK, 5, slate)
        tick(cyan, (s*21, 24, 13), BACK, 13, 5)
    tick(ice, (0, 26, 13), BACK, 5, 15)


# A common rotor centre relative to each moving arm. Inclined nozzle lips
# are rolled inward. The visible fan sits in front of its stator vanes.
def engine(p, tilt, long_range):
    q = Quaternion(X, tilt)
    f = tuple(q @ v for v in BACK)
    enamel = ice if long_range else safety
    stripe = blue if long_range else carbon
    spin(black, p, f, [(-73, 161), (-76, 192), (-51, 204),
                       (43, 204), (68, 188), (69, 172), (46, 154)], 32)
    spin(enamel, p, f, [(-51, 198), (-47, 212), (39, 212),
                         (61, 197), (59, 189), (40, 197)], 32)
    spin(stripe, p, f, [(-21, 210), (-21, 217), (16, 217), (16, 210)], 32)
    spin(titanium, p, f, [(57, 161), (68, 165), (76, 172), (69, 181), (55, 179)], 32)
    stud(iron, p, f, 51, 118, 16, 7)
    # A narrow exposed coil and isolated stator segments. The motor
    # can lose voltage independently of the other side and the airframe.
    spin(winding, p, f, [(58, 158), (63, 165), (72, 160), (72, 150), (57, 151)], 32)
    for j in range(12):
        frame = rotated(f, tau*(j+.5)/12)
        panel(black, offset(p, frame, 159, 0, 70), frame, 19, 8, 12, 2)
        if j % 2:
            panel(stripe, offset(p, frame, 198, 0, 55), frame, 22, 56, 17, 4, 3)
            tick(titanium, offset(p, frame, 198, 0, 64), frame, 11, 42)
    for j in range(6):
        frame = rotated(f, tau*j/6)
        panel(stripe, offset(p, frame, 201, 0, 0), frame, 49, 66, 114, 12, 6)
        stud(smoke, offset(p, frame, 191, 0, 62), frame, 15, 14, 8, 3)
        if j % 2 == 0:
            panel(slate, offset(p, frame, 98, 0, -39), frame, 147, 23, 31, 7, 3, .23)


def propeller():
    stud(smoke, (0, 0, 11), BACK, 52, 94, 16, 8)
    stud(black, (0, 0, 61), BACK, 34, 17, 14, 5)
    stud(oxide, (0, 0, 74), BACK, 19, 15, 8, 4)
    for j in range(3):
        f = rotated(BACK, tau*j/3)
        tick(titanium, offset(origin, f, 26, 0, 70), f, 8, 12)
    for j in range(9):
        frame = rotated(BACK, tau*j/9)
        f = (frame[0], frame[1]*.94+Z*.34, Z*.94-frame[1]*.34)
        plate(titanium if j % 3 else smoke, (0, 0, 14), f,
              [(36, -9), (95, -16), (146, -46), (148, -6), (107, 14), (40, 9)], 10, 3)


def kite_spar():
    # Reinforced strike skids wrap around the outside of the propulsion unit.
    engine((251, 75, -35), -.86, False)
    panel(iron, (35, -53, 14), BACK, 196, 219, 231, 48, 21, -.17)
    stud(slate, (20, 0, 139), BACK, 67, 113, 16, 11)
    fastener((20, 0, 196), BACK, 33, titanium)
    plate(carbon, (0, 0, 11), BACK,
          [(9, -8), (138, -38), (521, -297), (488, -361), (346, -333),
           (111, -220), (21, -167)], 233, 13)
    plate(safety, (0, 0, 84), BACK,
          [(69, -57), (152, -75), (528, -311), (512, -385), (424, -375),
           (84, -208)], 147, 8)
    # Four inward-pointing amber prisms behind the impact lip. The
    # narrow split leaves the steel carrier visible through each cell.
    f = rotated(BACK, -.544)
    tray = (269, -207, 155)
    panel(slate, tray, f, 284, 95, 18, 19, 4)
    panel(blackout, offset(tray, f, 0, 0, 9), f, 268, 85, 7, 13, 2)
    for j in range(4):
        cell = offset(tray, f, 86-57*j, 0, 14)
        for side in (-1, 1):
            plate(prism(j, 4), cell, f, [(-31, side*2), (-6, side*33),
                  (31, side*33), (6, side*2)], 4)
    for side in (-1, 1):
        stud(chrome, offset(tray, f, side*124, 0, 14), f, 6, 3, 6)
        tick(gold, offset(tray, f, 0, side*45, 10), f, 222, 3)
    tick(black, (111, -123, 158), f, 17, 82, .23)
    plate(slate, (0, 0, 82), BACK,
          [(415, -269), (486, -257), (566, -357), (584, -448), (500, -389)], 218, 9)
    plate(chrome, (0, 0, 146), BACK,
          [(501, -396), (403, -288), (441, -296), (571, -435)], 107, 7)
    fastener((477, -309, 192), BACK, 18)
    conduit(ochre, [(22, -161, -73), (151, -218, -146), (395, -317, -105),
                    (473, -301, -4)], 14)


    # The trunnion hangs from the lower flange of the strike skid.
    root = (306, -315, 104)
    f = rotated(BACK, -.458)
    shaft = (-Z, f[1], f[0])
    for s in (-1, 1):
        panel(carbon, offset(root, f, s*111, 20, 0), f, 31, 66, 53, 9, 5)
        stud(iron, offset(root, f, s*111, 0, 0), shaft, 26, 34, 14, 5)
        stud(titanium, offset(root, f, s*93, 0, 0), shaft, 18, 7, 12, 2)
        fastener(offset(root, f, s*111, 34, 27), f, 7, chrome)


def kite_brake():
    # Vented split spoiler. A machined recess between the beams is open
    # through the plate, so the louvres remain visible on the reverse.
    stud(slate, origin, art.RIGHT, 13, 207, 16)
    stud(blackout, origin, art.RIGHT, 14, 107, 16)
    panel(iron, (0, -21, 0), BACK, 175, 34, 18, 9, 3)
    for s in (-1, 1):
        shaft_x = s*77
        stud(ochre, (shaft_x, 0, 0), art.RIGHT, 14, 24, 16, 2)
        plate(safety, (0, 0, 0), BACK, [(s*x, y) for x, y in (
            (69, -13), (86, -13), (128, -62), (121, -137),
            (99, -157), (79, -134), (77, -43))], 21, 3)
        panel(slate, (s*100, -92, 9), BACK, 24, 81, 6, 6, 2, -s*.062)
        for i in range(3):
            tick(segment(i, 10), (s*(102-i), -69-i*20, 13), BACK, 15, 12, -s*.107)
        fastener((s*93, -43, 11), BACK, 5)
        fastener((s*97, -137, 11), BACK, 5)
    panel(carbon, (0, -144, 0), BACK, 212, 32, 18, 7, 4)
    panel(gold, (0, -155, 0), BACK, 188, 23, 22, 9, 4)
    panel(slate, (0, -89, -5), BACK, 23, 138, 13, 6, 2)
    for i in range(3):
        frame = tuple(Quaternion(X, .56) @ v for v in BACK)
        p = (0, -53-i*31, 1)
        panel(safety if i == 0 else smoke, p, frame, 171, 24, 8, 4, 2)
        panel(titanium, offset(p, frame, 0, -8, 4), frame, 165, 5, 3)
        tick(black, offset(p, frame, 0, 2, 5), frame, 105, 9)
    for i in range(-3, 4):
        tick(black, (i*24, -155, 12), BACK, 13, 15, -.49)


def heron_pylon():
    engine((241, 86, -31), -.63, True)
    panel(slate, (10, 0, 0), BACK, 139, 203, 192, 32, 9)
    stud(iron, (25, 0, 103), BACK, 76, 95, 20, 12)
    fastener((25, 0, 155), BACK, 39, titanium)
    plate(navy, (0, 0, -23), BACK,
          [(-24, -17), (-41, 294), (-28, 477), (18, 516), (76, 510),
           (103, 267), (105, 134), (65, 16)], 197, 7)
    # Machined rails shield the inset ladder, flush with the combat
    # silhouette (94 mm at the front). Leave the central aperture open.
    plate(ice, (0, 0, 79), BACK,
          [(-31, 122), (-41, 294), (-28, 477), (-16, 481),
           (-25, 303), (-23, 165)], 30, 2)
    plate(ice, (0, 0, 77), BACK,
          [(88, 112), (105, 134), (103, 267), (76, 510), (64, 487),
           (74, 310), (76, 181)], 34, 3)
    plate(ice, (0, 0, 75), BACK,
          [(-27, 476), (18, 516), (76, 510), (66, 476), (42, 468),
           (-12, 468)], 36, 4)
    plate(ice, (0, 0, 14), BACK,
          [(-19, 96), (-25, 424), (21, 501), (67, 502), (82, 374),
           (69, 176), (39, 38)], 103, 13)
    # Twin receiver ladders rise to the antennae. Recess the five
    # frosted bars between the cheek plates and add anti-glare louvres.
    panel(blue, (23, 303, 62), BACK, 104, 334, 34, 27, 7)
    panel(blackout, (23, 303, 77), BACK, 93, 311, 11, 20, 3)
    for i in range(5):
        cy = 191+i*56
        panel(prism(i, 5), (23, cy, 84), BACK, 71, 43, 5, 7)
        panel(slate, (23, cy+26, 85), BACK, 79, 8, 16)
        tick(titanium, (23, cy+28, 94), BACK, 65, 2)
    for x in (-1, 47):
        stud(chrome, (x, 153, 83), BACK, 6, 3, 6)
    # Paired antennae. A pale pin on the outer edge reads at sniper range.
    stud(titanium, (24, 507, -21), TOP, 13, 205, 10)
    stud(navy, (24, 590, -21), TOP, 17, 56, 10)
    stud(led, (24, 619, -21), TOP, 15, 13, 10)
    for i in range(3):
        panel(blue, (73, 333+i*44, -32), TOP, 81, 218, 18, 7, 3)
    strut = [(34, -56), (82, 51), (316, -63), (429, -208),
             (261, -181), (84, -115)]
    plate(blue, (0, 0, -9), BACK, strut, 140, 8)
    f = rotated(BACK, -.395)
    panel(ice, (242, -106, 43), f, 266, 76, 44, 22, 9)
    panel(navy, (242, -106, 65), f, 201, 59, 10, 11, 3)
    for i in range(4):
        panel(prism(i, 4), offset((242, -106, 71), f, 65-i*43, 0, 0), f, 34, 41, 4, 6)
    for side in (-1, 1):
        stud(titanium, offset((242, -106, 66), f, side*112, 0, 0), f, 7, 5, 6)
    fastener((130, -60, 64), BACK, 15)


def build():
    for name, draw in (("Kite_Hull", kite), ("Kite_Spar", kite_spar),
                       ("Heron_Hull", heron), ("Heron_Pylon", heron_pylon),
                       ("Heron_Rangefinder", rangefinder), ("Impulse_Rotor", propeller),
                       ("Kite_Brake", kite_brake), ("Heron_Shade", glare_mask)):
        begin()
        draw()
        finish(name)
    export_model(DEST)


def studio(destination):
    """Mirror the exported assemblies and animate a diagnostic charge sweep."""
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Hangar")
    scene.world.color = (.021, .033, .052)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1552
    scene.render.resolution_y = 886
    scene.render.resolution_percentage = 100
    nodes = ceramic.node_tree.nodes
    links = ceramic.node_tree.links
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

    def empty(name):
        obj = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(obj)
        return obj

    def pose(obj, parent, p=(0, 0, 0), a=(0, 0, 0)):
        obj.parent = parent
        obj.location = (p[0], -p[2], p[1])
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = (Quaternion((1, 0, 0), a[0])
                                   @ Quaternion((0, 0, 1), a[1])
                                   @ Quaternion((0, -1, 0), a[2]))

    # Diagnostic charge sweep. A shared local axis gives the same angle
    # to the mirrored hinge, leaving the firing direction on +Z in glTF.
    def paired(source):
        # Copies share the mesh, not the actions. Right and left pylons
        # bank in opposite directions. The two rotor types have different
        # bearing angles, spin rates and hub positions.
        obj = source.copy()
        obj.animation_data_clear()
        bpy.context.collection.objects.link(obj)
        return obj

    def key(obj, p, a, frame):
        obj.location = (p[0], -p[2], p[1])
        obj.rotation_quaternion = (Quaternion((1, 0, 0), a[0])
                                   @ Quaternion((0, 0, 1), a[1])
                                   @ Quaternion((0, -1, 0), a[2]))
        obj.keyframe_insert(data_path='location', frame=frame)
        obj.keyframe_insert(data_path='rotation_quaternion', frame=frame)

    def ramp(charge, start, end):
        u = max(0, min(1, (charge-start)/(end-start)))
        return u*u*(3-2*u)

    scene.render.fps = 60
    scene.frame_start, scene.frame_end = 0, 180
    sweep = [min(1, i/120) * (1-ramp(i, 125, 155)) for i in range(181)]
    for frame, name in (
        (0, "Cruise"), (38, "Air brake"), (58, "Dive"), (76, "Filter"),
        (118, "Lock"), (125, "Release"), (155, "Recovered"),
    ):
        scene.timeline_markers.new(name, frame=frame)
    fan = bpy.data.objects['Impulse_Rotor']
    for prefix, code in (("Kite", 0xff5c0c), ("Heron", 0x21bfff)):
        long_range = prefix == "Heron"
        lamp = art.material(prefix, code, .22, .21, 0)
        lamp.name = prefix+" optics"
        bulb = lamp.node_tree.nodes["Principled BSDF"]
        bulb.inputs["Emission Color"].default_value = art.rgb(code)
        bulb.inputs["Emission Strength"].default_value = 3
        for part in list(bpy.data.objects):
            if not part.name.startswith(prefix):
                continue
            mesh = part.data
            colors = mesh.color_attributes["Color"]
            mesh.materials.append(lamp)
            cells = {}
            for face in mesh.polygons:
                mask = colors.data[face.loop_start].color
                if mask[0] > .8 and mask[1]+mask[2] < .002:
                    for i in face.loop_indices:
                        colors.data[i].color = art.rgb(0x945D34)
                if mask[0]+mask[1] < .002 and mask[2] > .05:
                    # Preview the same staged sweep as WebGL. These
                    # extra lamp materials are only in the studio file.
                    level = round(mask[2], 3)
                    if level not in cells:
                        emitter = lamp.copy()
                        emitter.name = prefix+" prism "+str(level)
                        power = emitter.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
                        for frame, q in enumerate(sweep):
                            charge = q/(.93 if long_range else .45)
                            power.default_value = .018 + 5*ramp(charge, level-.216, level)
                            power.keyframe_insert(data_path="default_value", frame=frame)
                        cells[level] = len(mesh.materials)
                        mesh.materials.append(emitter)
                    face.material_index = cells[level]
                    for i in face.loop_indices:
                        colors.data[i].color = art.rgb(code)
                if mask[0]+mask[2] < .002 and mask[1] > .012:
                    face.material_index = 1
                    for i in face.loop_indices:
                        colors.data[i].color = art.rgb(code)
        root = empty(prefix)
        pose(root, None,
             (.828, .113, -.07) if long_range else (-.746, -.118, 0),
             (.09, -.379, .12) if long_range else (.18, .35, -.094))
        hull = bpy.data.objects[prefix+"_Hull"]
        pose(hull, root)
        if long_range:
            sensor = bpy.data.objects["Heron_Rangefinder"]
            pose(sensor, root)
            top = bpy.data.objects["Heron_Shade"]
            bottom = paired(top)
            pose(top, sensor)
            pose(bottom, sensor)
            for i, q in enumerate(sweep):
                wind = ramp(q, .02, .68)
                y = -.414 - .122*wind
                key(sensor, (0, y, .042*wind), (atan2(1+y, 6), 0, 0), i)
                gap = .052 - .045*ramp(q, .63, .98)
                key(top, (0, -.009+gap, .244), (0, 0, 0), i)
                key(bottom, (0, -.009-gap, .244), (0, 0, tau/2), i)
        arm = bpy.data.objects['Heron_Pylon' if long_range else 'Kite_Spar']
        for side in (1, -1):
            joint = empty(prefix+(" R" if side > 0 else " L"))
            pose(joint, root, (side*.244, .093, -.054))
            joint.scale.x = side
            if side < 0:
                arm = paired(arm)
            pose(arm, joint)
            rotor = fan
            if side < 0 or long_range:
                rotor = paired(fan)
            pose(rotor, arm)
            if not long_range:
                hinge = empty("Skid hinge")
                pose(hinge, arm, (.306, -.315, .104), (0, 0, -.458))
                brake = bpy.data.objects["Kite_Brake"]
                if side < 0:
                    brake = paired(brake)
                pose(brake, hinge)
            angle = 0
            for i, q in enumerate(sweep):
                wind = ramp(q, .02, .68 if long_range else .39)
                lock = ramp(q, .68, 1) if long_range else ramp(q, .39, .54)
                sway = side*sin(i/60*3.41 + (2 if long_range else 1))*.061*(1-wind)
                if long_range:
                    arm_angles = (-.28+.29*wind, .07*lock, -.3+.27*wind+sway)
                else:
                    arm_angles = (.07+.37*lock, .09+.35*lock, -.06+.23*wind-.35*lock+sway)
                    deployed = ramp(q, .08, .31) * (1-ramp(q, .36, .48))
                    key(brake, origin, (1.4-1.35*deployed, 0, 0), i)
                key(arm, origin, arm_angles, i)
                angle += (33 if long_range else 48+29*lock)/60
                key(rotor, (.241, .086, -.031) if long_range else (.251, .075, -.035),
                    (-.63 if long_range else -.86, 0, angle), i)
        begin()
        paint = lamp, code
        stud(paint, (0, 0, 385), BACK, 39, 6, 48, 3)
        spin(paint, origin, BACK, [(383, 104), (387, 104), (387, 111), (383, 111)], 48)
        for j in range(24):
            f = rotated(BACK, tau*j/24)
            tick(paint, offset(origin, f, 167, 0, 383), f, 17, 35)
        art.part.finish(prefix+" insert")
        disk = bpy.data.objects[prefix+" insert"]
        disk.data.transform(Matrix.Scale(.001, 4))
        disk.parent = hull

    def aim(data, position):
        obj = bpy.data.objects.new(data.name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    for name, position, color, power in (
        ("Key", (-1.6, -3.3, 3.9), (.88, .96, 1), 365),
        ("Rim", (.8, 2, 1), (.43, .71, 1), 201),
        ("Warm", (2.4, -1, -.22), (1, .48, .24), 103),
    ):
        area = bpy.data.lights.new(name, 'AREA')
        area.energy, area.color, area.size = power, color, 2.6
        aim(area, position)
    camera = bpy.data.cameras.new("Inspection")
    camera.lens = 56
    scene.camera = aim(camera, (0, -5.8, .13))
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    scene.frame_set(38)
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)


if __name__ == "__main__":
    build()
    if "--" in sys.argv:
        studio(Path(sys.argv[sys.argv.index("--")+1]).resolve())

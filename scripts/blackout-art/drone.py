"""Seoul Blackout | Haetae 07, a municipal rescue drone with a patrol retrofit.

Run with Blender 5.3 from the repository root:
    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/drone.py
Optionally append -- /tmp/patrol.blend to save the editable presentation scene.

Coordinates are in millimetres while drawing the parts. Export in metres with
+Z aimed at the target. The two motor bells turn in local Y.
The mirrored projector doors turn about +Z in opposite directions.
Inspect the latch, release and recoil over frames 0 to 144 at 60 fps.
The game mounts the luminous iris on the gimbal and enables the ceramic aprons on heavies.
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
    BACK, LEFT, RIGHT, TOP, X, Y, Z, begin, black, chrome, export_model,
    fastener, iron, material, offset, oxide, panel, plate, rotated, slate, smoke,
    spin, stamp, stud, tick, titanium,
)

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/patrol.glb"
TAIL = (-X, Y, -Z)
SIDES = ((-1, LEFT), (1, RIGHT))
ceramic = material("Patrol", 0xffffff, .18, .39, .63)
ceramic.name = "Patrol_Ceramic"
art.steel.name = "Patrol_Mechanism"
art.print_ink.name = "Patrol_Indicator"
ivory = ceramic, 0xeae7db
pale = ceramic, 0xbcbcb0
chalk = ceramic, 0xf5f0dc
orange = ceramic, 0xff5d12
copper = ceramic, 0xca4116
gold = ceramic, 0xffb43e
slate_blue = ceramic, 0x38485b
rubber = ceramic, 0x151c24
blackout = ceramic, 0x090e12
light = art.print_ink, 0xffffff
origin = Vector((0, 0, 0))


def finish(name, parent=None):
    # Scale both grain size and baked contact shadow radius to the aircraft.
    batch = art.part
    batch.points = [tuple(c/3 for c in p) for p in batch.points]
    # Reuse ceramic for the small black rubber recesses inside fasteners.
    # One fewer material pass per animated assembly.
    batch.surfaces = [(ceramic if mat == art.composite else mat, color)
                      for mat, color in batch.surfaces]
    batch.finish(name)
    obj = bpy.data.objects[name]
    obj.data.transform(Matrix.Scale(.003, 4))
    obj.parent = parent
    return obj


def conduit(paint, path, radius, count=8):
    """Continuous cable through a series of collars."""
    path = list(map(Vector, path))
    rings = []
    cross = Z
    for i, p in enumerate(path):
        tangent = (path[min(i+1, len(path)-1)]-path[max(i-1, 0)]).normalized()
        if abs(cross.dot(tangent)) > .95:
            cross = tangent.orthogonal()
        up = tangent.cross(cross).normalized()
        cross = up.cross(tangent)
        rings.append([art.part.vertex(p+radius*(cross*cos(tau*j/count)+up*sin(tau*j/count)))
                      for j in range(count)])
    for a, b in zip(rings, rings[1:]):
        for i in range(count):
            art.part.face((a[i-1], a[i], b[i], b[i-1]), paint, True)


def cowl():
    # Rolled canopy. Cross-sections flare toward the cheek hinges and then
    # fold back into the intake lip. Keep a generous arc clear for the eye.
    arch = [(-312, 120), (-337, 174), (-331, 229), (-294, 269),
            (-216, 296), (-114, 313), (0, 318), (114, 313), (216, 296),
            (294, 269), (331, 229), (337, 174), (312, 120), (268, 108),
            (224, 151), (176, 189), (115, 217), (0, 236), (-115, 217),
            (-176, 189), (-224, 151), (-268, 108)]
    rings = []
    for z, width, rise in [(-317, .78, -62), (-274, .86, -28), (-192, .91, -12),
                           (-95, .94, -9), (-3, .98, 4), (120, 1, 10),
                           (241, 1, 7), (290, .98, -1), (304, .95, -6)]:
        rings.append([art.part.vertex(Vector((x*width, y+rise, z))) for x, y in arch])
    for k, (a, b) in enumerate(zip(rings, rings[1:])):
        for i in range(len(arch)):
            paint = ivory if 1 <= i <= 12 else rubber
            if k == 3 and paint == ivory:
                paint = orange
            if k == 7 and paint == ivory:
                paint = pale
            art.part.face((a[i], a[i-1], b[i-1], b[i]), paint, k != 7 and 1 < i < 12)
    art.part.face(rings[-1][::-1], ivory)
    art.part.face(rings[0], pale)
    # Recessed centre intake and a stamped unit number.
    plate(iron, (0, 0, 304), BACK, [(-88, 300), (88, 300), (66, 253),
                                    (32, 246), (-32, 246), (-66, 253)], 12, 4)
    panel(blackout, (0, 274, 310), BACK, 133, 31, 6, 11, 2)
    for i in range(-5, 6):
        tick(smoke, (10*i, 274, 314), BACK, 4, 21, .3)
    for s, side in SIDES:
        # Asymmetric graphic hierarchy. Large identifiers remain legible
        # even when the drone is seen in silhouette below the skylights.
        frame = rotated(BACK, -.18*s)
        at = (175*s, 245, 305)
        tick(orange, offset(at, frame, 64*s, 0, 1), frame, 35, 63, -.26*s)
        tick(copper, offset(at, frame, 89*s, 0, 1), frame, 6, 52, -.26*s)
        if s == -1:
            stamp(black, offset(at, frame, 10, 0, 1), frame, "07", 45, .68)
        else:
            stamp(black, offset(at, frame, -10, 8, 1), frame, "SEOUL", 20)
            stamp(iron, offset(at, frame, -10, -14, 1), frame, "PATROL", 11)
        fastener((s*281, 206, 304), BACK, 9.4, slate)
        plate(iron, (0, 0, 292), BACK,
              [(s*x, y) for x, y in [(81, 203), (235, 163), (287, 153), (270, 125),
                                     (234, 133), (148, 174), (82, 188)]], 43, 6)
        # Top blister vents and directional aerials.
        panel(iron, (s*114, 294, -142), TOP, 115, 161, 32, 28, 7)
        for i in range(5):
            panel(slate, (s*114, 311, -203+i*27), TOP, 76, 11, 9, 3, 2)
        stud(slate, (s*206, 281, -161), TOP, 27, 58, 16, 5)
        stud(iron, (s*206, 310, -161), TOP, 19, 19, 16, 3)
        panel(iron, (s*224, 359, -161), BACK, 15, 108, 27, 4, 2.5, -.34*s)
        panel(ivory, (s*245, 406, -161), BACK, 29, 57, 36, 6, 4, -.34*s)
        tick(orange, (s*245, 405, -142), BACK, 23, 12, -.34*s)


def service_hatch():
    # A recessed grab bar and paired inspection ports on the crown.
    panel(iron, (0, 317, 132), TOP, 247, 174, 26, 39, 6)
    panel(pale, (0, 330, 132), TOP, 236, 163, 10, 36, 4)
    panel(black, (0, 336, 108), TOP, 168, 57, 7, 22, 2)
    conduit(slate, [(-60, 335, 108), (-58, 345, 108), (-42, 353, 108),
                     (42, 353, 108), (58, 345, 108), (60, 335, 108)], 10, 12)
    stamp(iron, (0, 336, 170), TOP, "LIFT", 27)
    for s, side in SIDES:
        fastener((s*87, 335, 163), TOP, 10)
        panel(iron, (s*329, 206, 131), side, 166, 54, 20, 13, 5)
        panel(black, (s*340, 206, 131), side, 156, 44, 6, 10, 2)
        for i in range(8):
            panel(slate, (s*343, 206, 68+18*i), side, 9, 28, 5, 3, 1, .29*s)
        panel(iron, (s*350, 67, 250), side, 102, 66, 10, 16, 4)
        stud(oxide, (s*354, 67, 250), side, 25, 10, 24, 4)
        fastener((s*359, 67, 250), side, 14, slate)
        panel(iron, (s*344, -41, 254), side, 85, 38, 15, 9, 4)
        for i in (-1, 0, 1):
            tick(orange, (s*352, -41, 254+i*17), side, 9, 23, .39*s)


def rear():
    panel(iron, (0, 0, -99), BACK, 573, 452, 486, 98, 39)
    panel(rubber, (0, -96, -113), BACK, 456, 282, 455, 64, 27)
    panel(slate, (0, -225, -54), BACK, 322, 85, 453, 27, 13)
    panel(iron, (0, -268, -12), BACK, 260, 50, 363, 17, 9)
    for i in range(6):
        panel(black, (0, -291, 119-i*51), BACK, 212, 21, 19, 5, 3)
    panel(ivory, (0, 19, -343), TAIL, 438, 348, 39, 78, 13)
    panel(black, (0, 49, -362), TAIL, 364, 127, 14, 30, 6)
    for i in range(-6, 7):
        panel(slate, (i*24, 49, -370), TAIL, 10, 88, 17, 4, 2, -.24)
    stamp(black, (0, -57, -364), TAIL, "SEOUL  /  07", 29)
    panel(rubber, (0, -111, -362), TAIL, 269, 33, 11, 9, 4)
    for s, side in SIDES:
        fastener((s*189, -74, -362), TAIL, 13.6)
        fastener((s*167, 135, -362), TAIL, 13.6)
        panel(orange, (s*258, 34, -282), side, 91, 254, 58, 25, 13)
        panel(iron, (s*276, -11, -202), side, 172, 211, 51, 38, 11)
        for i in range(5):
            panel(blackout, (s*302, -64+i*29, -196), side, 91, 13, 7, 4)
        # A power loom climbs from the battery into the duct mount.
        conduit(orange, [(s*200, -177, -294), (s*260, -185, -287),
                         (s*301, -152, -245), (s*316, -101, -191),
                         (s*320, -85, -129), (s*308, -44, -57)], 12)


def cheek(s, side):
    # Swing-arm and sloping face shields either side of the optical assembly.
    plate(slate_blue, (0, 0, 128), BACK,
          [(s*x, y) for x, y in [(227, 186), (318, 215), (348, 111),
                                 (330, -77), (282, -160), (202, -126)]], 284, 18)
    plate(ivory, (0, 0, 253), BACK,
          [(s*x, y) for x, y in [(257, 133), (317, 165), (351, 138), (352, 70),
                                 (326, -85), (297, -123), (239, -92),
                                 (231, -48), (240, 42)]], 133, 13)
    frame = rotated(BACK, -.162*s)
    panel(iron, (s*293, 26, 319), frame, 60, 129, 10, 19, 3)
    panel(blackout, (s*293, 26, 324), frame, 40, 106, 4, 12)
    for i in range(3):
        tick(smoke, offset((s*293, 26, 328), frame, 0, -31+14*i, 0), frame, 31, 6)
    fastener((s*310, 113, 319), BACK, 9, slate)
    fastener((s*282, -69, 319), BACK, 9, slate)
    # The rotor can tilt independently around this recessed bearing.
    panel(iron, (s*318, 63, -13), BACK, 112, 115, 170, 26, 11)
    stud(slate, (s*333, 63, 69), BACK, 50, 31, 28, 6)
    fastener((s*333, 63, 84), BACK, 26)
    for y in (-15, 19):
        panel(smoke, (s*333, y, -69), BACK, 119, 20, 38, 7, 3)


def projector(s, side):
    # Underwing projectors match the animated gameplay flash sockets.
    x, y = s*250, -209
    p = (x, y, 0)
    panel(iron, (x, y, 43), BACK, 202, 204, 455, 50, 17, .16*s)
    panel(ivory, (x+53*s, y, 47), BACK, 126, 191, 379, 38, 13, .16*s)
    panel(orange, (x+54*s, y, 156), BACK, 128, 194, 50, 37, 7, .16*s)
    panel(rubber, (x, y, 264), BACK, 188, 177, 49, 35, 11)
    for z in (-70, -29, 12):
        panel(slate, (x, y-97, z), BACK, 129, 31, 19, 9, 4, .16*s)
    spin(iron, p, BACK, [(246, 0), (246, 85), (314, 85), (330, 68),
                         (371, 61), (371, 0)], 16, False)
    spin(smoke, p, BACK, [(312, 51), (312, 83), (318, 85),
                          (340, 73), (359, 73), (359, 51)], 24)
    spin(black, p, BACK, [(343, 59), (343, 73), (350, 73), (350, 59)], 24)
    spin(slate, p, BACK, [(353, 0), (353, 62), (362, 68), (414, 68),
                          (426, 59), (426, 41), (420, 33), (420, 0)], 16, False)
    spin(black, p, BACK, [(370, 64), (370, 69), (402, 69), (402, 64)], 48, False, 4)
    spin(titanium, p, BACK, [(423, 36), (423, 57), (429, 57),
                              (432, 53), (432, 43)], 28)
    stud(blackout, (x, y, 425), BACK, 38, 11, 28)
    stud(copper, (x, y, 431), BACK, 27, 3, 24)
    fastener((x+s*117, y-11, 59), side, 13)


# Shutter hinges sit under the ducts. Each head is one linked ceramic
# casting. The dark rear stack and bearings stay with the fixed hull.
HINGE = Vector((396, -218, 472))


def yoke(s):
    x, y = s*HINGE.x, HINGE.y
    plate(iron, (0, 0, 288), BACK,
          [(s*u, v) for u, v in [(320, -204), (358, -161), (424, -165),
                                  (447, -201), (439, -252), (371, -279),
                                  (321, -271)]], 143, 10)
    stud(slate, (x, y, 375), BACK, 53, 61, 16, 5)
    spin(copper, (x, y, 0), BACK, [(396, 36), (396, 49), (410, 48),
                                     (415, 41), (415, 36)], 16)
    stud(iron, (x, y, 418), BACK, 39, 24, 18, 3)
    stud(chrome, (x, y, 458), BACK, 25, 76, 20, 2)
    for i in (-1, 1):
        panel(smoke, (x+39*s, y+i*23, 277), BACK, 21, 14, 91, 3, 2)
    # A short loom tucked behind the cylinder, clear of the pivot.
    conduit(orange, [(s*347, -282, 162), (s*386, -282, 186),
                     (s*404, -269, 215), (s*402, -254, 254)], 6)


def shutter():
    # Rest pose covers the projector. A shallow groove in the centre
    # splits the two raised scales. +X is outboard on the right flap.
    cast = ceramic, 0x303940
    worn = ceramic, 0x949994
    plate(cast, origin, BACK,
          [(-229, 22), (-190, 72), (-116, 81), (-59, 50), (7, 43),
           (38, 15), (38, -18), (12, -40), (-60, -38), (-127, -63),
           (-205, -52), (-229, -27)], 44, 7)
    plate(rubber, (0, 0, 22), BACK,
          [(-218, 19), (-187, 62), (-119, 71), (-69, 44), (-45, 31),
           (-49, -29), (-131, -51), (-199, -44), (-219, -22)], 9, 3)
    plate(ivory, (0, 0, 31), BACK,
          [(-206, 20), (-182, 56), (-121, 63), (-66, 35), (-83, -23),
           (-132, -44), (-190, -36), (-205, -14)], 18, 6)
    panel(blackout, (-142, 10, 40), BACK, 84, 36, 5, 10, 1.8)
    for i in (-1, 0, 1):
        tick(orange, (-142 + 23*i, 10, 43), BACK, 13, 27, -.29)
    tick(copper, (-152, -21, 40.7), BACK, 53, 6, -.095)
    tick(orange, (-142, 43, 40.7), BACK, 51, 5, .105)
    # Orange chin and silver protective rail at the moving edge.
    plate(orange, (0, 0, 27), BACK,
          [(-227, 19), (-200, 52), (-193, 49), (-212, 18),
           (-212, -24), (-222, -23)], 15, 3)
    plate(worn, (0, 0, 18), BACK,
          [(-130, -53), (-66, -30), (-48, -35), (-126, -61),
           (-191, -53), (-190, -48)], 14, 2)
    # The hollow socket is captive in the guide even at full extension.
    stud(blackout, (0, 0, 22), BACK, 36, 15, 16, 3)
    spin(worn, (0, 0, 28), BACK, [(0, 16), (0, 31), (7, 31), (11, 26),
                                   (11, 21), (8, 16)], 16)
    stud(orange, (0, 0, 34), BACK, 15, 11, 12, 3)
    stud(blackout, (0, 0, 40), BACK, 8, 3, 6)
    for x, y in [(-60, -16), (-59, 21), (-195, 8)]:
        stud(worn, (x, y, 36 if x == -195 else 24), BACK, 6, 11, 6)
    # Rear ribs pick up glancing light during the return stroke.
    for i in range(3):
        panel(blackout, (-77-48*i, 7, -24), BACK, 15, 68, 9, 4, 2, .13)


def shutters():
    begin()
    shutter()
    right = finish("Patrol_Shutter_Right")
    left = right.copy()
    left.name = "Patrol_Shutter_Left"
    bpy.context.collection.objects.link(left)
    left.scale.x = -1
    for s, obj in ((-1, left), (1, right)):
        obj.location = (s*HINGE.x*.001, -HINGE.z*.001, HINGE.y*.001)
    return left, right


def gimbal():
    # A turned camera drum, inner ceramic insulator and a scalloped variable
    # focus ring. Leave the eye clear to radius 172 at height 391.
    spin(iron, origin, BACK,
         [(26, 0), (26, 231), (64, 246), (139, 246), (195, 229),
          (222, 229), (239, 217), (244, 196), (244, 0)], 32)
    spin(slate, origin, BACK, [(180, 209), (180, 232), (196, 238),
                                (209, 238), (218, 231), (218, 209)], 36)
    spin(black, origin, BACK, [(203, 0), (203, 214), (280, 220),
                                (304, 227), (350, 227), (369, 212),
                                (369, 172), (383, 168), (383, 0)], 56)
    spin(smoke, origin, BACK, [(243, 209), (243, 223), (261, 223), (261, 211)], 48)
    spin(oxide, origin, BACK, [(264, 212), (264, 221), (273, 221), (273, 212)], 48)
    spin(iron, origin, BACK, [(281, 212), (281, 223), (340, 223), (340, 212)],
         128, False, 8)
    spin(slate, origin, BACK, [(336, 194), (336, 226), (342, 229), (353, 229),
                               (367, 215), (367, 196)], 60)
    spin(black, origin, BACK, [(352, 180), (352, 208), (359, 214), (368, 214),
                               (382, 202), (382, 184)], 64)
    spin(copper, origin, BACK, [(373, 171), (373, 190), (381, 190),
                                (388, 183), (388, 171)], 64)
    spin(chrome, origin, BACK, [(384, 174), (384, 181), (390, 181), (390, 174)], 64)
    spin(blackout, origin, BACK, [(375, 163), (375, 175), (390, 175), (390, 163)], 64)
    for i in range(48):
        a = tau*i/48
        mark = (195*cos(a), 195*sin(a), 383)
        if i % 12 == 0:
            fastener(mark, BACK, 7.5)
        else:
            tick(gold if i % 6 == 0 else titanium if i % 2 else smoke, mark, BACK,
                 15 if i % 6 == 0 else 8, 6 if i % 6 == 0 else 3, a)
    for i in range(12):
        a = tau*i/12
        n = X*cos(a)+Y*sin(a)
        frame = Z, n.cross(Z), n
        panel(oxide if i in (3, 9) else iron, n*224+Z*304, frame, 37, 31, 19, 6, 4)
    stud(blackout, (0, 0, 382), BACK, 170, 13, 56)


def fairing(s):
    # Open airfoil-section duct, including the rounded lip and flared exit.
    spin(iron, origin, TOP,
         [(-72, 191), (-72, 214), (-68, 222), (-45, 228), (42, 228),
          (59, 224), (70, 212), (70, 196), (63, 187), (52, 182),
          (-49, 182)], 48)
    spin(ivory, origin, TOP,
         [(-49, 222), (-49, 231), (-41, 236), (35, 236), (50, 231),
          (60, 221), (66, 216), (66, 207), (42, 221)], 48)
    spin(orange, origin, TOP,
         [(-34, 233), (-34, 239), (-11, 239), (-11, 233)], 48)
    spin(titanium, origin, TOP,
         [(63, 187), (69, 191), (71, 196), (70, 203), (66, 203)], 48)
    spin(slate, origin, TOP,
         [(-48, 180), (-48, 185), (-36, 185), (-36, 180)], 40)
    # Three load-bearing struts under the fan, clear of the blades.
    for i in range(3):
        a = tau*i/3 + .18*s
        frame = rotated(TOP, a)
        plate(slate, origin, frame,
              [(5, -22), (172, -35), (194, -24), (194, 5), (98, 4), (5, 16)], 21, 4)
        n = X*cos(a)-Z*sin(a)
        panel(iron, n*133-Y*12, frame, 118, 14, 16, 4, 3)
    spin(iron, origin, TOP, [(-76, 0), (-76, 41), (-61, 55),
                              (4, 55), (20, 50), (20, 0)], 24)
    stud(oxide, (0, -74, 0), TOP, 32, 15, 20)
    for i in range(8):
        a = tau*i/8 + .06
        radial = X*cos(a)-Z*sin(a)
        frame = Y.cross(radial), Y, radial
        panel(iron, radial*234, frame, 27, 103, 15, 7, 3)
        panel(smoke, radial*241+Y*20, frame, 13, 24, 5, 4)
        stud(black, radial*209+Y*69, TOP, 10.4, 6, 10)
        stud(smoke, radial*209+Y*73, TOP, 6.4, 5, 6)
        if i % 2 == 0:
            # Orange warning blocks follow the actual curvature between lugs.
            for k in (1, 2, 3):
                b = a+.09+k*.105
                n = X*cos(b)-Z*sin(b)
                tick(orange, n*237+Y*10, (Y.cross(n), Y, n), 13, 37, -.29*s)
    # Service placard on the forward face.
    panel(iron, (0, 7, 233), BACK, 144, 67, 26, 14, 5)
    panel(blackout, (0, 7, 245), BACK, 120, 45, 11, 8, 3)
    stamp(chalk, (0, 11, 252), BACK, "R-07", 20, .73)
    tick(orange, (0, -7, 252), BACK, 70, 6)
    for i in (-1, 1):
        stud(smoke, (i*51, 7, 251), BACK, 5.7, 6, 8)


def fan(s):
    # Swept, twisted blades with a painted outboard tip. Lofting the airfoil
    # keeps the highlights moving across the blade when the shaft spins.
    stud(slate, (0, 29, 0), TOP, 56, 32, 28, 6)
    spin(orange, origin, TOP, [(37, 49), (37, 55), (44, 55), (44, 49)], 28)
    spin(iron, origin, TOP, [(40, 0), (40, 53), (51, 49), (63, 38),
                              (71, 19), (71, 0)], 28)
    stud(titanium, (0, 71, 0), TOP, 14, 6, 8)
    for i in range(7):
        rings = []
        for r, sweep, width, lift, thickness in [
            (41, 0, 14, 9, 3), (69, .02, 24, 13, 4),
            (110, .12, 31, 11, 4), (148, .24, 28, 8, 3),
            (162, .28, 24, 6, 2.5), (176, .32, 14, 5, 2)]:
            a = tau*i/7 + s*sweep
            n = X*cos(a)-Z*sin(a)
            chord = Y.cross(n)*width + Y*(lift*s)
            base = n*r + Y*28
            rings.append([art.part.vertex(base+chord*u+Y*(thickness*v))
                          for u, v in [(-1, 0), (-.7, -1), (.72, -.6), (1, 0),
                                       (.62, .94), (-.42, 1.65)]])
        for j, (u, v) in enumerate(zip(rings, rings[1:])):
            for k in range(6):
                art.part.face((u[k-1], u[k], v[k], v[k-1]),
                              orange if j == 3 else slate if k in (1, 2, 3) else smoke, True)
        art.part.face(rings[-1], iron)


def armor():
    # Heavy-only cheek plates, hazard bars and a taller comms pack.
    panel(slate_blue, (0, 315, -58), BACK, 394, 114, 336, 32, 16)
    panel(iron, (0, 364, -58), TOP, 337, 245, 40, 30, 10)
    for s, side in SIDES:
        panel(iron, (s*155, 387, -96), BACK, 92, 162, 171, 20, 9, -.18*s)
        panel(gold, (s*161, 414, -8), BACK, 65, 30, 12, 6, 3, -.18*s)
        panel(iron, (s*334, 11, 225), BACK, 175, 439, 148, 42, 20, -.13*s)
        plate(slate_blue, (0, 0, 334), BACK,
              [(s*x, y) for x, y in [(228, 126), (284, 238), (357, 253),
                                     (429, 165), (390, -98), (338, -162),
                                     (277, -117), (257, -63)]], 74, 18)
        panel(black, (s*334, 45, 371), BACK, 85, 260, 16, 22, 5, -.15*s)
        for i in range(5):
            panel(gold if i % 2 == 0 else orange, (s*(320+6*i), -36+39*i, 380),
                  BACK, 58, 21, 8, 4, 2, .26*s)
        panel(gold, (s*359, -203, 117), BACK, 98, 213, 298, 22, 12, .09*s)
        panel(iron, (s*368, -204, 139), BACK, 112, 177, 226, 22, 9, .09*s)
        for z in (66, 111, 156, 201):
            panel(slate, (s*422, -211, z), side, 26, 130, 18, 8, 4)
        fastener((s*313, 202, 371), BACK, 13)
        fastener((s*323, -95, 371), BACK, 13)


def indicators():
    tick(light, (0, -111, -369), TAIL, 220, 13)
    for s, _ in SIDES:
        frame = rotated(BACK, -.162*s)
        for i in range(2):
            tick(light, offset((s*293, 26, 328), frame, 0, 18+17*i, 0), frame, 28, 10)
        stud(light, (s*250, -209, 433.9), BACK, 24, 1.8, 24)
        # The covers mask these four insulated arcs until the jaws open.
        for i in range(4):
            for j in (-1, 0, 1):
                a = tau*i/4 + j*.394 + .38
                tick(light, (s*250+49*cos(a), -209+49*sin(a), 433.3),
                     BACK, 10, 19.5, a)


def build():
    begin()
    rear()
    cowl()
    service_hatch()
    for s, side in SIDES:
        cheek(s, side)
        projector(s, side)
        yoke(s)
    finish("Patrol_Hull")
    begin()
    gimbal()
    finish("Patrol_Gimbal")
    begin()
    armor()
    finish("Patrol_Armor")
    begin()
    indicators()
    finish("Patrol_Lights")
    for s, name in [(-1, "Left"), (1, "Right")]:
        begin()
        fairing(s)
        duct = finish("Patrol_"+name)
        duct.location = (s*.55, .01, .075)
        duct.rotation_mode = 'QUATERNION'
        duct.rotation_quaternion = Quaternion((1, 0, 0), .39) @ Quaternion((0, -1, 0), .42*s)
        begin()
        fan(s)
        finish("Rotor_"+name, duct)
    shutters()
    export_model(DEST)


def closeup(scene):
    """A 1.20 s charge and a spring return. Frames are relative to lock."""
    scene.render.fps = 60
    scene.frame_start, scene.frame_end = 0, 144

    def smooth(t, lo, hi):
        u = min(1, max(0, (t-lo)/(hi-lo)))
        return u*u*(3-2*u)

    for label, frame in [("Aim", 12), ("Unseal", 21), ("Rail stop", 43),
                         ("Detent", 69), ("Fire", 84), ("Reset", 106)]:
        scene.timeline_markers.new(label, frame=frame)
    for s, side in [(-1, "Left"), (1, "Right")]:
        obj = bpy.data.objects["Patrol_Shutter_"+side]
        obj.rotation_mode = 'XYZ'
        rotor = bpy.data.objects["Rotor_"+side]
        rotor.rotation_mode = 'XYZ'
        for f in range(scene.frame_end+1):
            q = min(1, max(0, (f-12)/72))
            t = max(0, (f-84)/60)
            unseal = smooth(q, .04, .12)
            open_ = smooth(q, .12, .43)
            latch = smooth(q, .58, .79)
            angle = (.096*unseal + 1.42*open_ + .53*latch
                     + .056*open_*(1-smooth(q, .43, .52))
                     + .048*latch*(1-smooth(q, .79, .86)))
            slide = .036*unseal - .013*open_ + .009*latch
            kick = smooth(t, 0, .035)*(1-smooth(t, .035, .14))
            hold = 1-smooth(t, .095, .354)
            obj.rotation_euler.y = -s*(angle*hold + .154*kick)
            obj.location.y = -HINGE.z*.001 - (slide*hold - .034*kick)
            obj.keyframe_insert(data_path='rotation_euler', index=1, frame=f)
            obj.keyframe_insert(data_path='location', index=1, frame=f)
            rotor.rotation_euler.z = s*(f*39/60 + 7.5*q*q)
            rotor.keyframe_insert(data_path='rotation_euler', index=2, frame=f)
    scene.frame_set(72)


def studio(destination):
    """Save a relightable workshop scene after the runtime export."""
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Inspection studio")
    scene.world.color = (.028, .035, .055)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    # glTF multiplies the base colour and vertex paint at runtime. Make
    # that blend explicit for the material preview inside Blender.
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
        # Lay out the graph backwards from the shader.
        counts = {}
        def layout(node, column):
            row = counts.get(column, 0)
            node.location = (650-column*340, 320-row*430)
            counts[column] = row+1
            for entry in node.inputs:
                if entry.is_linked:
                    layout(entry.links[0].from_node, column+1)
        layout(nodes["Material Output"], 0)
    bulb = art.print_ink.node_tree.nodes["Principled BSDF"]
    bulb.inputs["Base Color"].default_value = art.rgb(0xfc1f0a)
    bulb.inputs["Emission Color"].default_value = art.rgb(0xff150a)
    bulb.inputs["Emission Strength"].default_value = 2
    apron = bpy.data.objects["Patrol_Armor"]
    apron.hide_set(True)
    apron.hide_render = True

    preview = bpy.data.collections.new("Studio | Lens and lighting")
    scene.collection.children.link(preview)
    # The WebGL shader replaces this temporary optical insert in the game.
    iris = material("Studio iris", 0x65120e, .57, .16, 0)
    iris.name = "Inspection lens"
    begin()
    spin((iris, 0xffffff), origin, BACK, [(388, 0), (388, 171), (394, 166),
                                         (408, 112), (412, 51), (413, 0)], 72)
    spin(light, origin, BACK, [(394, 144), (404, 144), (404, 151), (394, 151)], 64)
    stud(light, (0, 0, 412), BACK, 42, 9, 48, 3)
    lens = finish("Inspection lens", bpy.data.objects["Patrol_Gimbal"])
    bpy.context.collection.objects.unlink(lens)
    preview.objects.link(lens)

    def aim(data, position):
        obj = bpy.data.objects.new(data.name, data)
        preview.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (Vector((0, 0, -.015))-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj
    for name, position, color, power in (
        ("Softbox", (-1.8, -2.8, 3), (.86, .93, 1), 190),
        ("Edge", (.8, 2, 1.1), (.38, .67, 1), 125),
        ("Warm return", (2.4, -1, -.25), (1, .45, .21), 64),
    ):
        area = bpy.data.lights.new(name, 'AREA')
        area.energy, area.color, area.size = power, color, 2.3
        aim(area, position)
    camera = bpy.data.cameras.new("Haetae 07")
    camera.lens = 55
    scene.camera = aim(camera, (-1.28, -3.17, .36))
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    closeup(scene)
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)


if __name__ == "__main__":
    build()
    if "--" in sys.argv:
        studio(Path(sys.argv[sys.argv.index("--")+1]).resolve())

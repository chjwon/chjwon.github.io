"""Exit 04 interlock, optoelectronic shutter and open loading bay trim."""
from pathlib import Path
import sys
from math import cos, sin, tau
import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from responders import art, dest, workshop, SIDES, REAR, cable
from rifle import (
    begin,
    TOP,
    BACK,
    X,
    Y,
    Z,
    panel,
    stud,
    stamp,
    spin,
    iron,
    black,
    chrome,
    titanium,
    slate,
    smoke,
    bronze,
)

paint = art.material("Safety", 0xFFFFFF, 0.29, 0.43, 0.55)
paint.name = "Lacquer"
art.steel.name = "BrushedSteel"
art.print_ink.name = "Status"
gold, amber, red, white, dark, blacktop, blue, label, ink, scarlet = [
    (paint, h)
    for h in (
        0xC37F23,
        0xFCB039,
        0xE03219,
        0xD9D6C3,
        0x283139,
        0x11191D,
        0x284357,
        0xEAE2C6,
        0x10181F,
        0xA51D2A,
    )
]
glow = art.print_ink, 0xFFFFFF
down = X, Z, -Y


def finish(name):
    # Extend the AO radius to about the width of the handrail.
    batch = art.part
    batch.points = [tuple(v / 3 for v in p) for p in batch.points]
    batch.finish(name)
    obj = bpy.data.objects[name]
    obj.data.transform(Matrix.Scale(0.003, 4))
    return obj


def foot(x, y, z, r=12, frame=BACK):
    stud(black, (x, y, z), frame, r * 1.25, 6, 12, 1)
    stud(titanium, (x, y, z), frame, r, 10, 6, 2)


def console():
    begin()
    panel(iron, (0, 46, 0), TOP, 963, 653, 92, 51, 15)
    panel(black, (0, 98, 0), TOP, 826, 532, 49, 55, 9)
    panel(dark, (0, 532, 0), TOP, 706, 449, 845, 36, 16)
    panel(slate, (0, 454, 223), BACK, 625, 592, 31, 24, 6)
    for s, frame in SIDES:
        for z in (-260, 260):
            foot(s * 403, 94, z, 23, TOP)
            stud(iron, (s * 322, 416, z * 0.72), TOP, 61, 676, 10, 8)
        panel(black, (s * 348, 441, 0), frame, 288, 378, 24, 19, 7)
        for i in range(12):
            panel(slate, (s * 364, 270 + i * 32, 0), frame, 278, 15, 22, 5, 4)
        for y in (208, 685, 817):
            foot(261 * s, y, 242)
        cable(
            blacktop,
            [
                (s * 389, 629, -186),
                (s * 499, 459, -145),
                (s * 524, 156, -249),
                (s * 469, 39, -357),
                (s * 397, 29, -663),
            ],
            27,
        )
    panel(black, (0, 420, 245), BACK, 413, 437, 29, 21, 7)
    for i in range(9):
        panel(smoke, (0, 245 + i * 43, 269), BACK, 397, 25, 28, 2, 4)
    stamp(label, (0, 692, 240), BACK, "DB-04   380V", 33)
    panel(black, (0, 1254, 0), TOP, 936, 520, 931, 79, 18)
    panel(gold, (0, 1300, -26), TOP, 954, 482, 905, 49, 14)
    panel(amber, (0, 1305, 25), TOP, 979, 432, 897, 61, 13)
    panel(black, (0, 1302, 225), BACK, 927, 931, 55, 38, 14)
    panel(dark, (0, 1305, 254), BACK, 901, 903, 22, 30, 6)
    # Match both atlas decals without any coplanar faces.
    panel(blacktop, (0, 1292, 263), BACK, 751, 451, 17, 21, 5)
    panel(iron, (0, 1643, 263), BACK, 855, 228, 15, 12, 3)
    panel(iron, (0, 936, 276), BACK, 832, 163, 34, 19, 6)
    for s, frame in SIDES:
        panel(black, (s * 413, 1292, 267), BACK, 42, 427, 18, 8, 5)
        for i in range(9):
            panel(glow, (s * 413, 1117 + i * 44, 278), BACK, 22, 33, 8, 3, 2)
        for y in (870, 1026, 1513, 1733):
            foot(413 * s, y, 270, 9)
        panel(black, (s * 481, 1323, 0), frame, 363, 631, 20, 29, 6)
        panel(gold, (s * 493, 1323, 0), frame, 333, 601, 13, 22, 4)
        stamp(blacktop, (s * 502, 1447, 0), frame, "04", 131)
        for i in range(6):
            panel(iron, (s * 505, 1100 + i * 32, 0), frame, 237, 16, 19, 4, 4)
        for y in (1048, 1582):
            for z in (-126, 126):
                foot(501 * s, y, z, 12, frame)
        for y in (850, 1739):
            panel(iron, (s * 469, y, 0), frame, 546, 113, 121, 19, 17)
            panel(slate, (s * 522, y, 0), frame, 495, 77, 28, 14, 6)
            for z in (-187, 187):
                foot(539 * s, y, z, 18, frame)
    for x in (-362, 362):
        panel(black, (x, 1611, -274), REAR, 77, 362, 52, 27, 7)
    panel(slate, (0, 1782, 0), TOP, 934, 515, 54, 54, 12)
    panel(dark, (0, 1804, 0), TOP, 910, 497, 33, 42, 8)
    stud(black, (-261, 939, 296), BACK, 79, 36, 24, 6)
    stud(amber, (-261, 939, 321), BACK, 69, 31, 24, 6)
    for x in (47, 129, 211):
        stud(black, (x, 945, 303), BACK, 33, 28, 16, 5)
        stud(glow, (x, 945, 321), BACK, 18, 12, 16, 3)
    for i in range(7):
        panel(ink, (-125 + 14 * i, 939, 297), BACK, 7, 99, 10)
    foot(333, 945, 304, 42)
    finish("ReleaseCabinet")
    begin()
    spin(red, (0, 0, 0), BACK, [(-27, 38), (20, 38), (24, 56), (56, 56), (65, 49), (68, 0)], 28)
    stamp(label, (0, 0, 69), BACK, "PUSH", 16)
    finish("ReleaseStop").location = (-0.261, -0.336, 0.939)


def station_clock():
    # The scanner was hung from the old station clock. The clock case and
    # two layers of seals are continuous, with a removable bezel on each face.
    centre = (0, 0, 5.61)
    enamel = paint, 0xEADCB7
    case = paint, 0x193336
    brass = paint, 0xBB9153
    shadow = paint, 0x101A1D
    face = paint, 0xF6E4B9
    red_hand = paint, 0xAC2414
    begin()
    for side in (-1, 1):
        x = side * 1485
        # The paired tangential shoes bolt into the steel uprights.
        for dy in (-345, 345):
            panel(case, (x, dy, 0), TOP, 704, 177, 127, 36, 12)
            panel(shadow, (side * 1855, dy, 0), BACK, 194, 235, 236, 23, 14)
            for dz in (-128, 128):
                stud(brass, (side * 1855, dy, dz), BACK, 44, 21, 8, 4)
        panel(brass, (side * 1570, 0, 0), BACK, 42, 662, 80, 12, 6)
        panel(case, (side * 1698, 0, 0), BACK, 51, 680, 90, 16, 6)
        panel(case, (side * 420, 3320, 0), TOP, 76, 98, 4130, 13, 8)
        for y in (1445, 4830, 5330):
            panel(brass, (side * 420, y, 0), TOP, 115, 126, 76, 19, 7)
    panel(case, (0, 5360, 0), BACK, 1280, 168, 235, 20, 18)
    spin(case, (0, 0, 0), BACK, [(-146, 1200), (-146, 1378), (-110, 1410),
        (110, 1410), (146, 1378), (146, 1200)], 96)
    for side, frame in [(1, BACK), (-1, REAR)]:
        spin(brass, (0, 0, 0), frame, [(138, 1330), (142, 1394), (154, 1402),
            (164, 1386), (159, 1348)], 96)
        spin(shadow, (0, 0, 0), frame, [(136, 1228), (142, 1354), (180, 1340),
            (199, 1328), (202, 1278), (178, 1244)], 96)
        spin(brass, (0, 0, 0), frame, [(155, 1226), (192, 1262), (192, 1244),
            (161, 1210), (123, 1209)], 96)
        stud(face, (0, 0, side * 119), frame, 1232, 12, 96)
        for i in range(60):
            a = i * tau / 60
            hour = i % 5 == 0
            r = 1045 if hour else 1128
            panel(shadow, (r * sin(a), r * cos(a), side * 131), frame,
                  79 if hour else 22, 248 if hour else 76, 11, 0, 0, -side * a)
        for i in range(12):
            a = (i + 0.5) * tau / 12
            stud(brass, (1303 * sin(a), 1303 * cos(a), side * 203), frame, 20, 17, 8, 3)
        stamp(shadow, (0, -428, side * 129), frame, "DONGHO", 87, .65)
        stamp(shadow, (0, 749, side * 129), frame, "12", 200, .60)
        for i in [3, 6, 9]:
            a = i * tau / 12
            stamp(shadow, (side * 746 * sin(a), 746 * cos(a), side * 129), frame, str(i), 194, .62)
        stud(brass, (0, 0, side * 133), frame, 115, 16, 36, 4)
    finish("StationClock").location = centre

    # The game mirrors the whole movement on the reverse face. All three
    # origins coincide with the spindle so the hands can be keyed in Blender.
    for name, reach, width, depth in [
        ("HourHand", 618, 127, 156), ("MinuteHand", 907, 81, 183)
    ]:
        begin()
        panel(shadow, (0, reach / 2 - 68, depth), BACK, width, reach + 136, 20, 14, 4)
        panel(enamel, (0, reach * .58, depth + 11), BACK, width * .37, reach * .65, 4)
        stud(shadow, (0, 0, depth), BACK, 104, 22, 32, 4)
        finish(name).location = centre
    begin()
    panel(red_hand, (0, 362, 209), BACK, 27, 1572, 13, 4, 2)
    stud(red_hand, (0, -285, 209), BACK, 80, 16, 28, 3)
    stud(red_hand, (0, 0, 209), BACK, 72, 24, 28, 5)
    stud(brass, (0, 0, 225), BACK, 39, 21, 12, 4)
    finish("SecondHand").location = centre


def inspect_clock():
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_end = 601
    scene.timeline_markers.new("00.49.43", frame=1)
    scene.timeline_markers.new("00.50.00", frame=511)
    for name, period in [("HourHand", 43200), ("MinuteHand", 3600), ("SecondHand", 60)]:
        hand = bpy.data.objects[name]
        reverse = hand.copy()
        bpy.context.collection.objects.link(reverse)
        reverse.rotation_euler.z = tau / 2
        # A positive Y-up turn advances clockwise in Blender's XZ plane.
        for obj in (hand, reverse):
            for frame in range(1, 602):
                t = 49 * 60 + 43 + (frame - 1) / 30
                if name == "SecondHand":
                    u = min(1, (t % 1) * 6)
                    t = int(t) - 1 + u * u * (3 - 2 * u)
                obj.rotation_euler.y = (t - (49 * 60 if period == 60 else 0)) * tau / period
                obj.keyframe_insert(data_path="rotation_euler", index=1, frame=frame)
    scene.frame_set(1)


def scanner():
    begin()
    panel(iron, (0, 3251, 0), TOP, 3761, 1084, 1008, 81, 22)
    panel(dark, (0, 3247, 0), TOP, 3311, 1163, 737, 71, 12)
    panel(slate, (0, 2833, 0), TOP, 4200, 1298, 232, 101, 25)
    panel(iron, (0, 2701, 0), TOP, 4059, 1177, 93, 84, 12)
    panel(black, (0, 2612, 0), TOP, 3466, 821, 101, 50, 14)
    for s, frame in SIDES:
        x = s * 1821
        panel(gold, (x, 3253, 0), TOP, 433, 1192, 957, 65, 19)
        panel(iron, (x, 3712, 0), TOP, 449, 1210, 143, 66, 13)
        panel(black, (x, 3926, 0), TOP, 253, 358, 369, 49, 15)
        panel(smoke, (x, 4063, 0), TOP, 284, 386, 58, 49, 12)
        for z in (-416, 416):
            stud(chrome, (x, 3860, z), TOP, 51, 220, 14, 9)
            cable(blacktop, [(x, 3950, z), (x + s * 98, 4190, z * 0.79), (x, 4371, 109)], 42)
        panel(iron, (s * 2044, 3261, 0), frame, 730, 559, 72, 53, 15)
        stamp(white, (s * 2081, 3255, 0), frame, "04", 244)
        front = BACK if s > 0 else REAR
        panel(blacktop, (0, 3245, s * 580), front, 3160, 679, 19, 17, 6)
        panel(ink, (0, 2840, s * 648), front, 3242, 121, 14, 14, 5)
        for j in range(-5, 6):
            panel(smoke, (j * 283, 2845, s * 659), front, 243, 34, 24, 5, 5)
        for side in (-1, 1):
            panel(ink, (side * 1821, 3255, s * 599), front, 266, 516, 33, 13, 6)
            for j in range(9):
                panel(iron, (side * 1821, 3040 + j * 52, s * 621), front, 244, 25, 32, 6, 4)
            for y in (2980, 3540):
                for u in (1667, 1974):
                    foot(side * u, y, s * 597, 16, front)
    for i in range(-5, 6):
        panel(iron, (i * 288, 2559, 0), TOP, 242, 717, 88, 16, 12)
        panel(glow, (i * 288, 2511, 0), TOP, 196, 32, 16, 4, 3)
    finish("ScanRail")
    begin()
    panel(dark, (0, 0, 0), BACK, 409, 231, 369, 57, 23)
    for s, frame in SIDES:
        stud(smoke, (s * 205, 0, 0), frame, 113, 73, 24, 12)
        stud(iron, (s * 246, 0, 0), frame, 84, 18, 24, 6)
        foot(s * 261, 0, 0, 44, frame)
    spin(black, (0, -67, 0), down, [(0, 134), (48, 141), (78, 132), (87, 123), (97, 119), (98, 0)], 32)
    stud(titanium, (0, -169, 0), down, 115, 25, 28, 4)
    stud(black, (0, -186, 0), down, 102, 29, 28, 5)
    stud(glow, (0, -204, 0), down, 73, 12, 28, 4)
    stud(black, (0, -211, 0), down, 47, 6, 28)
    stud(glow, (0, -219, 0), down, 35, 12, 24, 3)
    finish("ScanEye").location = (1.75, 0, 2.6)


def boarding():
    # Retain the existing open aisle as collision and backing. This skin
    # frames its door seals and reveals the folded rear light clusters.
    begin()
    for s, _ in SIDES:
        x = s * 1760
        panel(iron, (x, 1618, 118), BACK, 998, 2174, 103, 59, 15)
        panel(white, (x, 1618, 172), BACK, 954, 2129, 53, 46, 12)
        panel(black, (x, 2057, 202), BACK, 854, 926, 43, 82, 12)
        panel(blue, (x, 2057, 225), BACK, 776, 834, 22, 68, 10)
        panel(iron, (x, 2150, 241), BACK, 792, 39, 24, 4, 5)
        panel(scarlet, (x, 1086, 201), BACK, 943, 424, 19, 5, 4)
        panel(slate, (x, 722, 210), BACK, 899, 228, 56, 22, 7)
        for j in range(3):
            panel(iron, (x, 640 + j * 72, 240), BACK, 856, 25, 34, 6, 4)
        for y in (801, 1448, 2489):
            panel(slate, (s * 1291, y, 242), BACK, 165, 107, 51, 17, 6)
            stud(titanium, (s * 1272, y, 284), TOP, 27, 138, 12, 5)
            foot(s * 1349, y, 273, 17)
        panel(ink, (s * 1887, 1454, 204), BACK, 245, 105, 39, 19, 7)
        panel(smoke, (s * 1887, 1454, 236), BACK, 188, 38, 42, 8, 6)
        panel(white, (s * 1116, 1576, 147), BACK, 278, 2306, 153, 18, 11)
        panel(iron, (s * 1116, 1003, 223), BACK, 252, 884, 72, 21, 9)
        for j in range(7):
            panel(red, (s * 1116, 735 + j * 92, 269), BACK, 216, 78, 34, 9, 7)
            panel(glow, (s * 1116, 735 + j * 92, 291), BACK, 158, 24, 14, 3, 2)
        panel(black, (s * 966, 1534, 195), BACK, 44, 2188, 69, 6, 6)
        cable(
            amber, [(s * 980, 865, 221), (s * 882, 951, 236), (s * 882, 1696, 236), (s * 980, 1773, 221)], 18
        )
        for y in (888, 1746):
            foot(s * 965, y, 250, 23)
        panel(iron, (s * 1120, 467, 171), BACK, 381, 254, 225, 34, 15)
    panel(white, (0, 2739, 83), BACK, 2489, 313, 223, 49, 16)
    panel(black, (0, 2682, 189), BACK, 1769, 239, 51, 17, 7)
    panel(iron, (0, 2574, 198), BACK, 1961, 44, 47, 8, 7)
    finish("BoardingTrim").location = (0, -2.9, 0)


def cordon():
    # Unitise the barricade directly behind the dialogue camera. The
    # central placard is an atlas layer, bordered by a double gasket.
    begin()
    panel(iron, (0, 136, 0), TOP, 3500, 664, 272, 66, 13)
    panel(slate, (0, 297, 0), TOP, 3460, 639, 66, 43, 7)
    panel(white, (0, 674, 0), TOP, 3384, 589, 699, 45, 9)
    panel(iron, (0, 1066, 0), TOP, 3500, 678, 129, 55, 19)
    panel(black, (0, 1131, 0), TOP, 3424, 630, 26, 37, 6)
    for s, frame in SIDES:
        x = 1619 * s
        for z in (-280, 280):
            panel(iron, (x, 658, z), BACK, 128, 900, 93, 21, 8)
            panel(amber, (x, 881, z), BACK, 132, 89, 97, 6, 3)
        panel(black, (s * 1711, 678, 0), frame, 474, 633, 38, 27, 9)
        for j in range(12):
            panel(slate, (s * 1733, 443 + j * 42, 0), frame, 376, 19, 16, 5, 4)
        for k in range(3):
            panel(iron, (s * 812, 1138, (k - 1) * 161), TOP, 1144, 101, 21, 21, 4)
        for x in (-934, 934):
            panel(iron, (x, 663, s * 303), BACK, 139, 752, 63, 14, 7)
            for y in (394, 889):
                foot(x, y, s * 337, 22, BACK if s > 0 else REAR)
            panel(amber, (x, 597, s * 339), BACK, 67, 220, 11, 4, 3)
            panel(ink, (x, 597, s * 345), BACK, 33, 185, 6)
            panel(glow, (x, 597, s * 351), BACK, 17, 159, 5)
        panel(black, (0, 673, s * 297), BACK, 1732, 533, 60, 37, 13)
        panel(slate, (0, 673, s * 330), BACK, 1698, 498, 29, 12, 4)
        panel(black, (0, 673, s * 345), BACK, 1668, 468, 11, 12, 3)
        for x in (-1337, 1337):
            panel(dark, (x, 673, s * 312), BACK, 721, 322, 39, 35, 9)
            panel(iron, (x, 673, s * 333), BACK, 683, 261, 23, 18, 4)
            panel(black, (x, 910, s * 317), BACK, 525, 95, 55, 15, 9)
            for i in range(-2, 3):
                panel(glow, (x + i * 93, 910, s * 348), BACK, 77, 42, 13, 5, 3)
            panel(black, (x, 428, s * 299), BACK, 484, 97, 29, 15, 8)
            panel(smoke, (x, 439, s * 313), BACK, 358, 26, 53, 5, 5)
    stamp(white, (0, 673, -355), REAR, "DONGHO   04", 106)
    finish("Cordon").location = (0, -2, 0)


if __name__ == "__main__":
    console()
    scanner()
    station_clock()
    boarding()
    cordon()
    art.export_model(dest / "interlock.glb")
    if "--" in sys.argv:
        bpy.data.objects["Cordon"].location = (0.6, -1.44, 0)
        for name in ["ReleaseCabinet", "ReleaseStop"]:
            bpy.data.objects[name].location.x -= 1.99
        bpy.data.objects["BoardingTrim"].location = (1.3, 2.5, 0)
        eye = bpy.data.objects["ScanEye"].copy()
        bpy.context.collection.objects.link(eye)
        eye.location.x *= -1
        inspect_clock()
        workshop(Path(sys.argv[sys.argv.index("--") + 1]).resolve(), (0, 0, 3.71), (3.8, -12.3, 4.75))

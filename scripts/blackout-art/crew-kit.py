"""Dongho. Wrist transponder, numbered route key, lock and folding ramp.

The release cylinder lies on +Z. The key's tip points along +Y until
the glove presents it to the cylinder. Runtime origins are in metres.
"""
from pathlib import Path
import sys
import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, finish, cable, REAR
from rifle import BACK, TOP, LEFT, RIGHT, begin, panel, spin, stud, stamp

coat = art.material("Rescue", 0xffffff, 0.42, 0.39, 0.47)
steel, aluminium, slate, web, black, white, enamel, bronze, brass, strap, red, lens = [
    (coat, x) for x in (
        0x716d60, 0xd4cfba, 0x475965, 0x23323c, 0x0c1316,
        0xfff8d8, 0xffaa23, 0xb57730, 0xffd880, 0x773313, 0xbc2a17, 0x1e3a49
    )
]
art.print_ink.name = "Receiver"
led = art.print_ink, 0xffffff


def wrist():
    begin()
    # Leave the inside hollow for the sleeve. Both gasket edges overhang it.
    spin(black, (0, 0, 0), TOP, [(-35, 52), (-35, 68), (-31, 71), (31, 71), (35, 68), (35, 52)], 24)
    for d in (-1, 1):
        stud(steel, (0, d * 27, 0), TOP, 72, 11, 24, 2)
        stud(web, (0, d * 24, 0), TOP, 74, 7, 24, 1)
        stud(enamel, (0, d * 17, 0), TOP, 72, 4, 24)
    stud(led, (0, 0, 0), TOP, 72, 18, 24, 1)
    for s, frame in [(1, BACK), (-1, REAR)]:
        panel(slate, (0, 0, 69*s), frame, 81, 73, 17, 12, 4)
        panel(black, (0, 0, 78*s), frame, 74, 58, 10, 11, 3)
        stud(steel, (0, 0, 84*s), frame, 23, 6, 18, 1)
        stud(lens, (0, 0, 87*s), frame, 20, 4, 18, 1)
        stud(led, (0, 0, 90*s), frame, 15, 3, 18)
        for x in (-28, 28):
            for y in (-18, 18):
                stud(aluminium, (x, y, 84*s), frame, 3, 2, 6)
    finish("ScanBand")


def exit_key():
    begin()
    panel(web, (0, 7, 0), BACK, 82, 21, 32, 7, 4)
    panel(black, (0, 63, 0), BACK, 97, 108, 39, 19, 5)
    panel(enamel, (0, 66, 0), BACK, 101, 95, 32, 11, 4)
    for d, frame in [(-1, REAR), (1, BACK)]:
        panel(enamel, (0, 65, d*19), frame, 90, 92, 7, 15, 3)
        panel(web, (0, 62, d*23), frame, 80, 55, 5, 5, 1)
        stamp(white, (0, 62, d*26), frame, "04", 36, 0.68)
        stamp(black, (0, 98, d*23), frame, "DONGHO", 8, 0.71)
        for s in [-1, 1]:
            stud(steel, (s*29, 26, d*22), frame, 5, 4, 8, 1)
        for x in (-1, 0, 1):
            panel(strap, (9*x, 26, d*22), frame, 4, 9, 3)
    stud(black, (0, 119, 0), TOP, 19, 16, 12, 2)
    stud(brass, (0, 129, 0), TOP, 16, 10, 16, 1)
    panel(brass, (0, 168, 0), BACK, 19, 77, 8, 3, 1)
    for d in [-1, 1]:
        panel(bronze, (-3, 169, d*4), BACK, 5, 63, 1)
    for i, w in enumerate([9, 12, 7, 11, 6]):
        panel(brass, (7 + w/2, 139 + i*14, 0), BACK, w, 11, 8, 2, 1)
    finish("Key04")
    begin()
    panel(black, (0, 0, 0), BACK, 136, 175, 62, 13, 5)
    panel(enamel, (0, 0, 31), BACK, 128, 166, 12, 14, 3)
    panel(web, (0, 0, 37), BACK, 113, 156, 7, 18, 2)
    for x in (-41, 41):
        for y in (-59, 59):
            stud(aluminium, (x, y, 42), BACK, 5, 5, 6, 1)
        for y in (-18, -6, 6, 18):
            panel(steel, (x, y, 42), BACK, 7, 3, 4)
    stamp(white, (0, -60, 42), BACK, "EXIT", 11)
    stud(black, (0, 0, 43), BACK, 37, 10, 24)
    stud(steel, (0, 0, 49), BACK, 32, 8, 24, 1)
    stud(brass, (0, 0, 55), BACK, 26, 12, 20, 2)
    panel(black, (3, 0, 61), BACK, 32, 10, 1)
    panel(black, (0, 54, 42), BACK, 66, 21, 3, 5)
    finish("RouteSwitch")


def loader():
    begin()
    # The ramp pivots beside the brake lights. Every rail clears the
    # 1.6 m passage and a gloved hand can brace on either post.
    for d, frame in [(-1, LEFT), (1, RIGHT)]:
        x = 817 * d
        for z in (344, 1295):
            y = 590 - 0.36*z
            stud(black, (x, y+26, z), TOP, 45, 82, 12, 4)
            stud(steel, (x, y+82, z), TOP, 29, 77, 12, 3)
            stud(aluminium, (x, y+396, z), TOP, 19, 578, 12)
            stud(enamel, (x, y+664, z), TOP, 25, 49, 12, 3)
        cable(enamel, [(x, 1131, 344), (x, 1255, 344), (x, 1285, 405),
                       (x, 976, 1242), (x, 907, 1295), (x, 786, 1295)], 22, 10)
        cable(black, [(x, 1230, 554), (x, 1037, 1077)], 25, 10)
        for z in [344, 1295]:
            stud(web, (x, 665 - 0.36*z, z), frame, 42, 53, 12, 3)
            stud(aluminium, (x+d*28, 665 - 0.36*z, z), frame, 24, 14, 6, 2)
        for z in [122, 473, 824, 1175]:
            y = 590 - 0.36*z
            panel(steel, (d*844, y-21, z), frame, 134, 103, 33, 4, 3)
            stud(aluminium, (d*867, y-21, z), frame, 23, 18, 6, 2)
    # Pair of oxygen carriers and medical stowage in the first seat bay.
    for x in (-835, -1047):
        stud(web, (x, 1491, -518), TOP, 97, 736, 14, 11)
        stud(white, (x, 1854, -518), TOP, 96, 131, 14, 34)
        stud(steel, (x, 1938, -518), TOP, 37, 66, 10, 5)
        stud(bronze, (x, 1967, -518), TOP, 55, 38, 10)
        for y in [1230, 1705]:
            stud(steel, (x, y, -518), TOP, 102, 63, 14, 5)
    panel(red, (935, 1311, -470), BACK, 383, 418, 259, 24, 15)
    for w, h in [(199, 54), (54, 199)]:
        panel(white, (935, 1314, -337), BACK, w, h, 9, 2, 1)
    finish("RampRails")


if __name__ == '__main__':
    wrist()
    exit_key()
    loader()
    art.export_model(dest / "crew-kit.glb")
    if "--" in sys.argv:
        for name, dx in (("Key04", -.22), ("RouteSwitch", 0), ("ScanBand", .22)):
            bpy.data.objects[name].location = (dx, -1.93, 0.81)
        workshop(Path(sys.argv[sys.argv.index("--")+1]).resolve(), (0, -1.67, .78), (1.72, -3.7, 2.1))

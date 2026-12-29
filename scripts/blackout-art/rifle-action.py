"""AR-08 moving parts, ammunition and interchangeable magazine bases.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/rifle-action.py

Use the same receiver-local millimetres as rifle.py. The top of the magazine
is the pivot of its swing and the reference point for aligning the feed lips.
An optional -- <path.blend> saves the editable assembly for inspection.
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import bpy
from rifle import (
    BACK, LEFT, RIGHT, X, begin, export_model, fastener, offset, panel, plate,
    rotated, spin, stamp, stud, tick, steel, composite, bronze, black, chrome,
    iron, titanium, slate, smoke, carbon, rubber, groove, amber, ivory, ink, orange,
)

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/rifle-action.glb"
SIDES = ((-1, LEFT), (1, RIGHT))
BASE = (0, -154, -124)
SIDE = rotated(LEFT, -.112)
REAR = (X, SIDE[1], SIDE[0])
UP = (X, -SIDE[0], SIDE[1])
BRASS = steel, 0xe6af58
JACKET = steel, 0xdc8140
POLYMER = composite, 0x484e50
GAITER = composite, 0x746655


def at(x, h, d=0):
    return offset(BASE, SIDE, d, h, -x)


def shell():
    # A recessed follower well remains visible when the empty magazine falls.
    panel(rubber, at(0, -76), SIDE, 74, 130, 36, 3, 2.2)
    panel(groove, at(0, -11), UP, 32, 69, 2.7, 3, .7)
    panel(orange, at(0, -9), UP, 23, 58, 2.5, 3, .5)
    panel(amber, at(-5, -6), UP, 9, 47, 5.6, 3, 1.5)
    for s, side in SIDES:
        flange = rotated(side, .112*s)
        # Reinforcing rails taper into the receiver. The bent steel flanges
        # leave an open channel for the two staggered rounds.
        panel(iron, at(s*15, -12), SIDE, 70, 24, 4.8, 3, .9)
        panel(slate, at(s*14, -.8, 9), SIDE, 49, 10, 3.7, 2.8, 1)
        panel(smoke, at(s*12, 4, 9), SIDE, 48, 3.4, 5.6, 1, .7)
        panel(titanium, at(s*9.4, 5.14, 9), SIDE, 42, .78, 1.3)
        panel(iron, at(s*17, -21, 1), SIDE, 59, 9, 4, 2, .9)
        panel(POLYMER, at(s*18, -82), SIDE, 72, 108, 4.5, 5, 1)
        panel(groove, at(s*20, -81), SIDE, 65, 98, 1.4, 5, .5)
        for d in (-27, -12, 4):
            panel(carbon, at(s*20, -80, d), SIDE, 10, 91, 3, 3, 1.1)
            panel(POLYMER, at(s*21.6, -81, d), SIDE, 6, 83, 2.1, 2, .68)
        panel(rubber, at(s*21, -72, 21), SIDE, 21, 75, 2.8, 4, 1.12)
        panel((composite, 0x293746), at(s*22.5, -73, 17), SIDE, 7.8, 66, 1.1, 3, .4)
        for i in range(8):
            tick(ink, at(s*22.6, -45-i*7.3, 26), flange, 3 if i % 3 else 6, .86)
        for i in range(3):
            stamp(ivory, at(s*22.9, -41-i*22, 26), flange, str(10+10*i), 3.5)
        # Grip pads and raised service code. Alternate smooth ribs and dimpled
        # moulding so the part reads at both arm's length and on the bench.
        for h in (-52, -90):
            panel(carbon, at(s*22, h, -10), SIDE, 45, 8, 3.8, 2.4, .82)
            for i in range(7):
                panel(rubber, at(s*24, h, -28+6*i), SIDE, 2.9, 5, 1.25, .96, .43, -.34)
        panel(GAITER, at(s*22, -121), SIDE, 73, 21, 5.5, 4, 1.1)
        panel(rubber, at(s*24.9, -121), SIDE, 59, 15, 1.5, 3, .7)
        stamp(ivory, at(s*25.75, -121, -4*s), flange, 'AR-08', 7.4)
        for i in range(3):
            tick(amber if i == 0 else orange, at(s*25.8, -121, s*(15+3.5*i)), flange, 2, 8, -.32)
    panel(carbon, at(0, -31), UP, 43, 80, 8, 5, 1.2)
    panel(rubber, at(0, -36), UP, 43, 80, 3, 5, .84)
    for d in (-37, 37):
        panel(POLYMER, at(0, -81, d), REAR, 27, 105, 5.7, 4, .89)
        for i in range(11):
            panel(carbon, at(0, -45-i*6.2, d*1.078), REAR, 22, 3.1, 3, .86, .47)
        panel(GAITER, at(0, -121, d), REAR, 42, 21, 8, 2.5, 1.5)
    panel(rubber, at(0, -136), UP, 44, 78, 9, 5, 1.4)


def floor(kind):
    base = -199 if kind == 'Extended' else -144
    if kind == 'Extended':
        panel(carbon, at(0, -168), SIDE, 79, 58, 44, 4, 2.1)
        for s, side in SIDES:
            for d in range(-30, 31, 15):
                panel(POLYMER, at(s*22, -167, d), SIDE, 8, 46, 4.4, 2, .85)
            panel(rubber, at(s*24.1, -165), SIDE, 37, 19, 2, 4, .7)
            stamp(ivory, at(s*25.18, -165), rotated(side, s*.112), '40', 10)
    fast = kind == 'Quick'
    panel(orange if fast else carbon, at(0, base), UP, 48, 85, 14, 6, 2)
    panel(amber if kind != 'Standard' else POLYMER, at(0, base+4), UP, 49, 86, 3, 5, .67)
    panel(rubber, at(0, base-6), UP, 45, 82, 5, 5, 1.2)
    stud(iron, at(0, base-9), UP, 6, 3, 14, .7)
    for s, _ in SIDES:
        for i in range(7):
            panel(rubber, at(s*24, base-1, -26+8*i), SIDE, 3, 7, 2, 1, .38, -.44)
    if fast:
        plate(rubber, at(0, base-6), SIDE,
              [(-33, 0), (-23, -25), (-14, -29), (17, -29), (25, -24), (33, 0),
               (23, 0), (18, -16), (14, -19), (-12, -19), (-17, -16), (-22, 0)], 15, 1.9)
        for i in range(5):
            panel(carbon, at(0, base-30, -11+6*i), SIDE, 3.7, 12, 17, 1.05, .57)


def case(p, frame, spent):
    spin(BRASS, p, frame, [(-19, 0), (-19, 4.25), (-17.7, 4.25), (-14, 5.52),
          (17, 5.66), (17.6, 4.94), (18.55, 4.94), (18.63, 5.71),
          (20.12, 5.71), (20.55, 5.29), (20.55, 0)], 18)
    spin(bronze, p, frame, [(20.55, 0), (20.55, 2.6), (20.77, 2.35), (20.77, 0)], 14)
    if spent:
        spin(black, p, frame, [(-19.12, 0), (-19.12, 3.81), (-19, 3.81), (-19, 0)], 16)
        spin(iron, p, frame, [(20.77, 0), (20.77, .89), (20.83, .89), (20.83, 0)], 10)
    else:
        spin(JACKET, p, frame, [(-35, 0), (-34.75, .9), (-32, 1.95), (-27, 3.4),
             (-24, 3.98), (-18.7, 4.04), (-18.7, 0)], 18)


def ejected(pistol):
    # A single alloy draw per calibre for the scene pool. Open mouth,
    # oxidised interior, extractor groove and a recessed firing pin mark.
    p = (0, 0, 0)
    tip, rim, base = (4.6, 5.1, 10) if pistol else (4.15, 5.71, 20)
    section = [(-base, tip-.44), (-base, tip), (-base+1.3, tip+.08)]
    if not pistol:
        section.extend([(-base+3.7, rim-.3), (-base+5, rim-.21)])
    section.extend([(base-3, rim-.09), (base-2.4, rim-.89),
                    (base-1.45, rim-.89), (base-1.3, rim), (base-.32, rim),
                    (base, rim-.37), (base, 2.49), (base-.32, 2.49),
                    (base-.32, 0), (-base+3, 0), (-base+3, tip-.44)])
    spin((steel, 0xf7bd55), p, BACK, section, 12)
    spin((steel, 0x281908), p, BACK, [(-base+2.8, 0), (-base+2.8, tip-.42),
         (-base+.35, tip-.42), (-base+.35, tip-.58), (-base+2, tip-.58), (-base+2, 0)], 12)
    spin((steel, 0xc58542), p, BACK, [(base-.28, 0), (base-.28, 2.4), (base-.07, 2.2),
         (base-.07, .98), (base-.26, .43), (base-.26, 0)], 10)


def feed():
    for x, h in ((5.7, -4.3), (-5.7, .94)):
        case(at(x, h, 9), REAR, False)


def bolt():
    panel(smoke, (-29, -84, -111), LEFT, 84, 15.1, 3.5, 3, .8)
    panel(titanium, (-30.8, -78, -111), LEFT, 78, 1.4, .73)
    panel(iron, (-30.9, -84.5, -93), LEFT, 31, 8, 1.5, 2, .6)
    for i in range(6):
        panel(black, (-31.7, -84.5, -103+4.1*i), LEFT, 1.93, 6, .72, .55, .22, -.32)
    stud(iron, (-36, -84, -124), LEFT, 6.9, 12, 20, 1.4)
    stud(chrome, (-41, -84, -124), LEFT, 6.1, 4, 20, .7)
    panel(iron, (-49, -84, -122), LEFT, 24, 17, 18, 4, 2)
    panel(slate, (-56, -84, -120), LEFT, 35, 21, 11, 4, 2)
    panel(black, (-62, -84, -120), LEFT, 33, 19, 5, 4, 1.4)
    for i in range(7):
        panel(slate, (-64.7, -84, -133+4.3*i), LEFT, 2.5, 13.3, 2, .86, .55, -.14)
    panel(rubber, (-53, -73, -121), (X, -SIDE[0], SIDE[1]), 8, 17, 1.5, 2, .47)
    for i in range(3):
        panel(amber if not i else orange, (-53, -72, -125+4.5*i), UP, 5, 2.5, 1)
    fastener((-48, -84, -109.6), BACK, 3.1, titanium)


if __name__ == '__main__':
    for name, draw in [('Magazine', shell), ('Feed', feed), ('Bolt', bolt),
                       ('Case', lambda: case((0, 0, 0), BACK, True))]:
        part = begin()
        draw()
        part.finish('AR08_' + name)
    for kind in ('Standard', 'Quick', 'Extended'):
        part = begin()
        floor(kind)
        part.finish('AR08_' + kind)
        bpy.data.objects['AR08_' + kind].hide_set(kind != 'Standard')
    for name, pistol in [('AR08_Spent', False), ('SP12_Spent', True)]:
        part = begin()
        ejected(pistol)
        part.finish(name)
    # All three bases occupy the same socket. Keep them in the GLB.
    export_model(DEST)
    if '--' in sys.argv:
        # The web rig supplies the ejection socket and rotation at runtime.
        bpy.data.objects['AR08_Spent'].location.x = 88
        bpy.data.objects['SP12_Spent'].location.x = 122
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))

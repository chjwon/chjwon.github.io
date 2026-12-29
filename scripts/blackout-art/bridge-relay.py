"""Seoul Blackout | flood-sealed bridge relay cabinet. Measurements in mm.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/bridge-relay.py
Append -- /tmp/bridge-relay.blend to keep the editable scene. The game provides
the two-sided electrical display, boot sequence, warning ring and light bars. Relay_Lantern is a sealed four-faced annunciator.
Its centre travels vertically from 1.552 to 2.846 m on backup power. The
inspection animation is kept in the .blend, not the web asset.
"""

from pathlib import Path
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import rifle as art
from rifle import (
    BACK, TOP, begin, black, chrome, export_model, fastener, iron, offset, oxide,
    panel, slate, smoke, stamp, stud, tick, titanium,
)
from drone import SIDES, TAIL, blackout, ceramic, conduit, gold, ivory, orange, slate_blue

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/bridge-relay.glb"
ceramic.name = "Relay_PowderCoat"
art.steel.name = "Relay_Stainless"


def cabinet():
    panel(iron, (0, 121, 0), TOP, 1164, 826, 242, 88, 28)
    panel(smoke, (0, 262, 0), TOP, 1112, 802, 92, 64, 20)
    panel(slate_blue, (0, 984, 0), TOP, 916, 543, 1480, 62, 25)
    panel(iron, (0, 1646, 0), TOP, 1108, 791, 147, 65, 21)
    panel(gold, (0, 1733, 0), TOP, 1140, 814, 106, 56, 21)
    panel(titanium, (0, 1784, 0), TOP, 1098, 773, 46, 57, 11)
    panel(black, (0, 1800, 0), TOP, 897, 644, 42, 28, 6)
    for side, f in SIDES:
        p = (side*447, 977, 0)
        panel(iron, p, f, 721, 1444, 209, 91, 17)
        panel(gold, p, f, 754, 1332, 219, 70, 20)
        panel(blackout, p, f, 576, 1147, 231, 77, 19)
        for i in range(-6, 7):
            panel(smoke, offset(p, f, 0, i*80, 121), f, 472, 31, 36, 12, 5)
        for k in (-1, 1):
            conduit(black if k == 1 else orange,
                    [offset(p, f, k*x, y, h) for x, y, h in
                     [(204, 497, 109), (245, 471, 164), (245, 342, 178),
                      (249, -285, 164), (231, -359, 157), (169, -419, 85)]], 17)
            for y in (-606, 604):
                fastener(offset(p, f, k*248, y, 109), f, 22, titanium)
            stud(chrome, (side*499, 315, k*263), TOP, 30, 56, 8, 4)
    for f in (BACK, TAIL):
        def pos(u, v, h):
            return offset((0, 0, 0), f, u, v, h)
        panel(iron, pos(0, 1207, 277), f, 710, 716, 44, 25, 9)
        panel(black, pos(0, 1207, 299), f, 671, 678, 14, 12, 4)
        panel(black, pos(0, 642, 273), f, 693, 495, 44, 53, 7)
        for j in range(6):
            panel(titanium, pos(0, 445+71*j, 301), f, 614, 13, 23, 5)
        for k in (-1, 1):
            x = 447*k
            panel(gold, pos(x, 952, 374), f, 178, 1179, 49, 50, 11)
            panel(black, pos(x, 1069, 396), f, 124, 786, 31, 36, 9)
            for j in range(-3, 4):
                tick(gold, pos(x, 1069+j*94, 414), f, 143, 48, -.49)
            for y in (418, 594, 1480):
                fastener(pos(x, y, 400), f, 21)
            panel(oxide, pos(k*447, 1658, 397), f, 126, 115, 41, 17, 8)
            panel(smoke, pos(k*247, 115, 414), f, 133, 142, 27, 17, 9)
            fastener(pos(k*247, 115, 429), f, 33)
        panel(blackout, pos(0, 1648, 399), f, 693, 96, 22, 12, 5)
        stamp(ivory, pos(0, 1648, 413), f, "GRID / 15 KV", 51)
        stamp(ivory, pos(0, 114, 415), f, "HV-04", 58)



    # The trip beacon normally sits inside the upper cabinet.
    panel(iron, (0, 1816, 0), TOP, 526, 526, 24, 44, 6)
    panel(black, (0, 1829, 0), TOP, 487, 487, 10, 31, 3)
    for x in (-224, 224):
        for z in (-224, 224):
            fastener((x, 1829, z), TOP, 10, chrome)


def annunciator():
    # The long ram and collar disappear inside the body as power is cut.
    art.spin(titanium, (0, 0, 0), TOP,
             [(-1415, 0), (-1415, 39), (-483, 39), (-473, 46),
              (-438, 46), (-427, 38), (-278, 38), (-278, 0)], 16)
    stud(iron, (0, -966, 0), TOP, 58, 869, 16, 8)
    for y in (-547, -890):
        stud(smoke, (0, y, 0), TOP, 64, 42, 16, 5)
        stud(gold, (0, y, 0), TOP, 65, 22, 16)
    art.spin(iron, (0, 0, 0), TOP,
             [(-373, 0), (-373, 57), (-335, 57), (-316, 83),
              (-311, 129), (-283, 149), (-283, 0)], 16)
    panel(blackout, (0, 0, 0), TOP, 411, 411, 499, 26, 5)
    for sign in (-1, 1):
        panel(iron, (0, sign*248, 0), TOP, 447, 447, 78, 52, 12)
        panel(gold, (0, sign*246, 0), TOP, 450, 450, 41, 49, 6)
        for k in (-1, 1):
            x, z = sign*172, k*172
            stud(iron, (x, 0, z), TOP, 19, 535, 8)
            stud(chrome, (sign*198, 0, k*198), TOP, 13, 470, 8)
            for y in (-192, 192):
                stud(titanium, (sign*198, y, k*198), TOP, 16, 25, 8)
            fastener((sign*155, 286, k*155), TOP, 11, titanium)
    panel(slate_blue, (0, 286, 0), TOP, 267, 267, 14, 29, 4)
    for i in range(-2, 3):
        panel(iron, (0, 295, i*39), TOP, 197, 17, 12, 4, 3)


def part(name, build):
    batch = begin()
    build()
    batch.points = [tuple(c/7 for c in p) for p in batch.points]
    if name == 'Bridge_Relay':
        batch.surfaces = [(ceramic if mat == art.composite else mat, color)
                          for mat, color in batch.surfaces]
    else:
        # One solid draw for the complete lifting assembly.
        batch.surfaces = [(art.steel, color) for _, color in batch.surfaces]
    batch.finish(name)
    model = bpy.data.objects[name]
    model.data.transform(Matrix.Scale(.007, 4))
    return model


if __name__ == '__main__':
    part('Bridge_Relay', cabinet)
    lamp = part('Relay_Lantern', annunciator)
    lamp.location.z = 1.552
    export_model(DEST)
    if "--" in sys.argv:
        from responders import workshop
        for frame, height in [(1, 1.552), (9, 1.552), (24, 2.866), (27, 2.838),
                              (30, 2.846), (55, 2.846), (70, 1.552)]:
            lamp.location.z = height
            lamp.keyframe_insert(data_path='location', frame=frame)
        bpy.context.scene.frame_end = 82
        bpy.context.scene.frame_set(40)
        destination = Path(sys.argv[sys.argv.index("--")+1]).resolve()
        destination.parent.mkdir(parents=True, exist_ok=True)
        bpy.context.preferences.filepaths.save_version = 0
        workshop(destination, (0, 0, 1.55), (2.71, -4.55, 2.66))

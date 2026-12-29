"""A clamp-on repair saddle across the steel belt of rescue coach 07.
Millimetres. The handle rotates about its own +Z axis before seating.
"""
from math import cos, pi, sin
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Matrix

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, cable
from rifle import BACK, panel, stud, begin

metal = art.material("Clamp", 0xFFFFFF, 0.41, 0.38, 0)
metal.name = "PressedSteel"
slate, seal, brass, tin, steel, paint, orange, pale = [
    (metal, code) for code in
    (0x485864, 0x171D20, 0xB5814D, 0xDFDBCE, 0x81909A, 0xFFB341, 0xCC512B, 0xEBF8E0)
]


def slab(c, x, y, z, width, height, depth, clip=0, bevel=0, angle=0):
    panel(c, (x, y, z), BACK, width, height, depth, clip, bevel, angle)


def cap(c, x, y, z, radius, depth, n=12):
    stud(c, (x, y, z), BACK, radius, depth, n)


def finish(name):
    art.part.finish(name)
    mesh = bpy.data.objects[name].data
    mesh.transform(Matrix.Scale(0.001, 4))
    # Contact shading is baked into vertex colours, so the clamp needs no UV stream.
    mesh.uv_layers.remove(mesh.uv_layers[0])


begin()
# Twin rubber jaws straddle the window jamb. Tension is applied across
# the two pads by a central over-centre locking cam.
for s in (-1, 1):
    slab(seal, s * 142, 0, -15, 177, 187, 56, 21, 5)
    slab(steel, s * 140, 0, 15, 171, 181, 15, 22, 3)
    slab(paint, s * 142, 0, 24, 151, 167, 6, 18, 2)
    for i in range(4):
        slab(slate, s * (98 + i * 23), 0, 28, 11, 154, 3, 0, 0, -0.22)
    for f in (-1, 1):
        x, y = s * 193, f * 61
        cap(slate, x, y, 29, 16, 4)
        cap(tin, x, y, 34, 11, 7, 6)
        cap(seal, x, y, 38, 5, 2, 6)
        slab(steel, s * 137, f * 23, 32, 106, 12, 11, 3, 2)
    slab(seal, s * 121, 0, 37, 51, 93, 18, 9, 4)
    slab(slate, s * 121, 0, 45, 46, 85, 9, 9, 3)
    slab(tin, s * 121, 0, 50, 35, 5, 2)
    for y in (-23, 23):
        cap(brass, s * 121, y, 50, 12, 8, 8)
        cap(seal, s * 121, y, 54, 7, 3)
        cable(orange if y > 0 else seal, [(s * x, y, z) for x, z in
              ((121, 54), (121, 62), (127, 71), (137, 74), (192, 68), (205, 58), (210, 30))], 5, 6)

slab(slate, 0, 0, 21, 355, 77, 22, 8, 4)
slab(steel, 0, 0, 26, 174, 155, 36, 34, 5)
slab(seal, 0, 0, 40, 159, 145, 16, 31, 4)
cap(brass, 0, 0, 48, 65, 9, 32)
cap(slate, 0, 0, 53, 61, 4, 32)
for j in range(11):
    t = (j - 5) * pi / 16
    slab(pale if j < 10 else orange, 55 * sin(t), 55 * cos(t), 56, 4, 9 if j % 5 == 0 else 5, 2, 0, 0, -t)

rng = Random(7)
for s in (-1, 1):
    for _ in range(23):
        slab(tin if rng.getrandbits(1) else brass, s * rng.uniform(96, 185), rng.choice((-1, 1)) *
             rng.uniform(53, 78), 29.7, rng.uniform(2, 12), rng.uniform(0.4, 2), 0.7, 0, 0, rng.uniform(-0.4, 0.4))
finish("Saddle")

begin()
cap(seal, 0, 0, 57, 48, 12, 24)
cap(tin, 0, 0, 64, 44, 11, 24)
cap(steel, 0, 0, 70, 38, 4, 24)
slab(seal, 0, 0, 76, 143, 38, 22, 12, 4)
slab(orange, 0, 0, 83, 142, 31, 17, 11, 3)
for s in (-1, 1):
    for i in range(5):
        slab(slate, s * (31 + i * 7), 0, 92, 4, 26, 3)
cap(slate, 0, 0, 92, 21, 6, 8)
cap(paint, 0, 0, 96, 16, 3, 8)
slab(seal, 0, 0, 98, 17, 5, 2)
finish("CamLock")

art.export_model(dest / "coach-damage.glb")
if "--" in sys.argv:
    workshop(Path(sys.argv[sys.argv.index("--") + 1]).resolve(), (0, 0, 0), (0.23, -0.8, 0.22))

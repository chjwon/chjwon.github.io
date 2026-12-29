"""Gangnam-daero, municipal floodgate release and service channels.
All dimensions in mm, +Z towards the approaching coach. The throw rotates
about +X. Zero is mechanically locked. A live LCD is inset at Z = 198 mm.
"""
import sys
from pathlib import Path
from math import cos, sin, pi

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, finish, cable
from rifle import BACK, TOP, RIGHT, LEFT, panel, stud, stamp, begin, spin

shell = art.material("Hardware", 0xFFFFFF, 0.35, 0.424, 0.75)
shell.name = "GateHardware"
slate, trim, enamel, edge, plate, zinc, rubber, red, ink, copper, white = [
    (shell, x)
    for x in (
        0x21323B,
        0x111D28,
        0xF08824,
        0xFFCA64,
        0x394853,
        0xBEBEAD,
        0x212121,
        0xDB432B,
        0x0E1216,
        0xBF7540,
        0xE4DDC8,
    )
]


def bolt(x, y, z, r=16):
    stud(rubber, (x, y, z), BACK, r * 1.23, r * 0.54, 10)
    stud(zinc, (x, y, z + r * 0.48), BACK, r, r * 0.83, 6, 2)
    panel(ink, (x, y, z + r * 0.93), BACK, r * 1.17, r * 0.237, r * 0.1, rotation=y * 0.023)


def cabinet():
    begin()
    panel(trim, (0, 0, 0), BACK, 1510, 978, 81, 104, 17)
    panel(zinc, (0, 0, 39), BACK, 1454, 913, 43, 66, 11)
    panel(enamel, (0, 0, 97), BACK, 1424, 900, 142, 62, 21)
    panel(rubber, (0, 0, 139), BACK, 1298, 813, 74, 52, 17)
    panel(plate, (0, 0, 145), BACK, 1277, 788, 82, 42, 9)
    # Banked status LCD with rubber gasket and a small inline speaker.
    panel(zinc, (-236, 44, 179), BACK, 736, 554, 25, 27, 8)
    panel(ink, (-236, 44, 189), BACK, 715, 531, 17, 18, 6)
    for y in (-310, -272):
        for i in range(8):
            panel(trim, (-571 + i * 51, y, 181), BACK, 36, 23, 21, 7, 4)
    stamp(white, (-30, -290, 188), BACK, "HG - 21", 37)
    for s in [-1, 1]:
        for x in (-670, 670):
            bolt(x, s * 351, 170)
        for x in (-532, -87, 532):
            bolt(x, s * 358, 187, 12)
        # Hinged hood, cable glands and a replaceable yellow bumper.
        panel(slate, (s * 712, 0, 131), BACK, 55, 576, 174, 12, 6)
        stud(trim, (s * 700, 0, 197), TOP, 39, 498, 14)
        for y in [-205, 105, 205]:
            stud(zinc, (s * 700, y, 197), TOP, 41, 52, 14, 4)
        for j in range(3):
            x = s * (188 + 136 * j)
            stud(slate, (x, -473, 96), TOP, 47, 122, 10, 6)
            stud(zinc, (x, -526, 96), TOP, 52, 42, 8, 8)
            cable(
                copper if j == 0 else rubber,
                [(x, -545, 96), (x, -697, 113), (x + s * 57, -762, 114), (x + s * 57, -909, 1)],
                21,
                8,
            )
    panel(trim, (0, 458, 113), TOP, 1587, 364, 81, 31, 8)
    panel(enamel, (0, 491, 114), TOP, 1596, 371, 38, 29, 8)
    panel(white, (0, 421, 248), TOP, 1366, 57, 14, 7)
    for i in range(8):
        panel(rubber, (-632 + 178 * i, 460, 298), BACK, 92, 43, 19, rotation=0.41)
    # A shield on either side of the hand. The pivot is fixed to this yoke.
    panel(slate, (381, -24, 182), BACK, 402, 628, 28, 52, 12)
    panel(ink, (381, -24, 194), BACK, 324, 516, 21, 38, 5)
    for s in [-1, 1]:
        x = 381 + s * 151
        panel(zinc, (x, 0, 218), BACK, 42, 505, 86, 14, 9)
        for y in [-211, 211]:
            bolt(x, y, 262, 11)
        stud(slate, (x, 0, 273), RIGHT, 86, 55, 16, 7)
        stud(zinc, (x + s * 21, 0, 273), RIGHT, 56, 32, 10, 4)
    stamp(white, (381, 324, 192), BACK, "PULL", 39)
    stamp(edge, (381, -329, 192), BACK, "OPEN", 31)
    finish("GateBox")
    begin()
    stud(trim, (0, 0, 0), RIGHT, 62, 321, 16, 7)
    for s in (-1, 1):
        x = s * 86
        panel(zinc, (x, 115, 0), BACK, 39, 281, 51, 13, 8)
        stud(slate, (x, 245, 0), RIGHT, 51, 82, 12, 5)
    stud(zinc, (0, 245, 0), RIGHT, 38, 288, 14, 6)
    stud(red, (0, 245, 0), RIGHT, 51, 221, 18, 7)
    for j in range(-4, 5):
        stud(white if abs(j) == 4 else rubber, (j * 23, 245, 0), RIGHT, 53, 13, 14)
    finish("Throw")


def cylinder():
    begin()
    # Hydraulic column with flexible bypass and impact armour.
    panel(slate, (0, 3140, 0), BACK, 532, 6110, 157, 43, 19)
    panel(trim, (0, 3102, 92), BACK, 446, 5983, 58, 33, 9)
    stud(plate, (0, 1605, 203), TOP, 126, 2700, 12)
    stud(zinc, (0, 3650, 203), TOP, 76, 1550, 14)
    stud(plate, (0, 5080, 203), TOP, 117, 1570, 12)
    for s in [-1, 1]:
        stud(copper if s == 1 else rubber, (s * 153, 3000, 169), TOP, 19, 5200, 8)
        cable(rubber, [(s * 154, 5580, 169), (s * 311, 5833, 162), (s * 352, 6251, 93), (s * 352, 6287, 23)], 24)
    for y in (489, 1998, 2843, 4390, 5580):
        stud(enamel, (0, y, 203), TOP, 142, 181, 12, 12)
        panel(slate, (0, y, 301), BACK, 434, 108, 56, 13, 8)
        for x in [-156, 156]:
            bolt(x, y, 337, 24)
    for y in [913, 1173, 1433, 1693]:
        panel(edge, (0, y, 317), BACK, 138, 68, 18, rotation=0.43)
    finish("Hydraulic")


if __name__ == "__main__":
    cabinet()
    cylinder()
    art.export_model(dest / "control.glb")
    if "--" in sys.argv:
        art.bpy.data.objects["Throw"].location = (0.381, -0.273, 0)
        art.bpy.data.objects["Hydraulic"].location = (-1.34, 0, -3)
        workshop(Path(sys.argv[sys.argv.index("--") + 1]).resolve(), (0, 0, 0), (1.04, -2.34, 0.66))

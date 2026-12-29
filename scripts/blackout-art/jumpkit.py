"""Build the two-stage jump boot and open field case. Run Blender with
--background --factory-startup --python scripts/blackout-art/jumpkit.py
CONVOY_BLEND optionally sets the output directory for an editable scene.
"""
from pathlib import Path
from math import sin, cos, tau, copysign
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import V, X, Y, Z, arc, bolt, panel, point, skin, bake, save, finish, material, mats, rng

finish()
mats.append(material("Cordura", 0.036, 0.86, 0.73 + rng.normal(0, 0.061, (96, 96)), rng.normal(0, 0.17, (96, 96))))
steel, alloy, graphite, rubber = 0x717D88, 0xCFD5CD, 0x37434B, 0x181F25
black, canvas, orange, ochre = 0x0F1518, 0x465054, 0xFF8521, 0xA9541D
white, led = 0xE7DAC3, 0x69FFDB


def top(x, y, z, w, h, d, c, m=1, r=8):
    panel((x, y, z), (w, h, d), c, m, min(h * 0.35, 5), r, Y, X, 4)


def front(x, y, z, w, h, d, c, m=1, r=8):
    panel((x, y, z), (w, h, d), c, m, min(d * 0.32, 6), r, Z, X, 3)


def side(x, y, z, w, h, d, c, m=1, r=8):
    s = 1 if x > 0 else -1
    panel((x, y, z), (w, h, d), c, m, min(d * 0.32, 6), r, X * s, -Z * s, 3)


# Last for a composite overshoe. Lift the toe and inside arch off the
# ground, roll into the instep, then curl the collar back into the liner.
def shell(profile, mat, arch=False):
    rows = []
    for y, w, b, f, c in profile:
        row = []
        for i in range(32):
            t = i * tau / 32
            u = copysign(abs(cos(t)) ** 0.69, cos(t))
            v = copysign(abs(sin(t)) ** 0.68, sin(t))
            z = (b + f) * 0.5 - v * (f - b) * 0.5
            rise = (max(0, 1 - abs((z + 12) / 93)) * 26 + max(0, z - 190) * 0.17) if arch else 0
            row.append(point((w * u * (1 - 0.08 * v), y + rise, z), c))
        rows.append(row + [row[0]])
    skin(rows, mat)


shell(
    [
        (13, 98, -202, 271, black),
        (28, 115, -209, 286, rubber),
        (38, 118, -216, 289, graphite),
        (56, 119, -216, 291, rubber),
        (61, 114, -212, 287, black),
    ],
    3,
    True,
)
for j in range(10):
    z = -176 + 47 * j
    y = 14 + max(0, 1 - abs((z + 12) / 93)) * 26 + max(0, z - 190) * 0.17
    w = [153, 188, 212, 206, 181, 207, 232, 241, 223, 181][j]
    for s in [-1, 1]:
        top(s * w * 0.27, y, z + s * 4, w * 0.47, 27, 34, black, 3, 6)
shell(
    [
        (44, 106, -197, 271, graphite),
        (67, 114, -209, 285, graphite),
        (75, 113, -209, 284, rubber),
        (105, 112, -202, 278, canvas),
        (137, 108, -197, 259, canvas),
        (166, 98, -181, 212, canvas),
        (206, 87, -174, 135, graphite),
        (250, 87, -158, 87, rubber),
        (274, 88, -152, 73, canvas),
        (298, 98, -159, 72, graphite),
        (329, 103, -165, 66, canvas),
        (373, 109, -178, 64, graphite),
        (467, 112, -187, 70, canvas),
        (493, 116, -188, 72, black),
        (509, 116, -191, 71, graphite),
        (529, 109, -188, 64, canvas),
        (535, 88, -172, 39, rubber),
        (517, 82, -169, 36, black),
        (466, 77, -160, 31, black),
        (451, 9, -70, -50, black),
    ],
    3,
)
shell(
    [
        (58, 113, 71, 287, graphite),
        (84, 112, 92, 292, steel),
        (105, 106, 101, 285, alloy),
        (127, 101, 117, 277, white),
        (151, 94, 151, 255, alloy),
        (165, 77, 155, 221, graphite),
    ],
    1,
)
front(0, 86, 286, 121, 30, 21, rubber)
for i in range(-3, 4):
    front(i * 14, 87, 298, 6, 20, 4, steel, 0, 2)
for y in [288, 439, 482]:
    top(0, y, -53, 237, 36 if y < 471 else 16, 281, black, 3, 76)
    top(0, y, -53, 242, 26 if y < 471 else 12, 289, orange if y > 471 else graphite, 1, 79)
    front(-47, y, 91, 75, 39, 15, alloy, 0)
    front(-47, y, 99, 53, 20, 6, black, 3)
    front(-53, y, 104, 32, 12, 8, steel, 0)
    for i in range(7):
        front(i * 9 + 7, y, 94, 5, 15, 6, rubber, 3)
# Dual accumulator cylinders are attached to a sprung ankle joint.
for s in [-1, 1]:
    pod = s * 121

    def tube(radius, b, t, c, m=0):
        arc([(pod, b, -114), (pod, t, -114)], radius, c, m, 18)

    tube(44, 114, 420, steel)
    tube(42, 95, 127, rubber, 1)
    tube(31, 73, 97, steel)
    tube(38, 51, 83, graphite)
    tube(42, 49, 62, black, 1)
    tube(39, 398, 462, orange, 1)
    tube(34, 451, 474, graphite)
    tube(27, 467, 481, steel)
    tube(46, 149, 401, white, 1)
    for y in [119, 149, 197, 375, 421, 444]:
        tube(49, y - 6, y + 6, rubber, 1)
        tube(50, y - 2, y + 2, steel)
    tube(48, 157, 170, led, 2)
    tube(48, 344, 369, orange, 1)
    for i in range(5):
        side(168 * s, 223 + i * 11, -114, 26, 5, 4, graphite, 3, 1)
    arc([(pod, 449, -114), (pod, 485, -137), (s * 65, 497, -193), (s * 45, 457, -202)], 7, rubber, 3)
    # Damped strut and clevis extending towards the calf strap.
    arc([(111 * s, 215, -6), (130 * s, 311, -25), (127 * s, 448, -19)], 19, alloy, 0, 12)
    arc([(125 * s, 283, -18), (130 * s, 356, -23)], 25, orange, 1, 14)
    arc([(128 * s, 353, -22), (130 * s, 393, -22)], 14, steel)
    arc([(116 * s, 224, 16), (94 * s, 151, 98), (90 * s, 118, 207)], 22, graphite, 0, 10, shape=0.52, width=X, ry=19)
    for i in range(4):
        side(116 * s, 122 + 8 * i, 194 - i * 23, 14, 19, 8, orange)
    for r, x, c, m in [
        (75, 124, graphite, 1),
        (69, 152, orange, 1),
        (58, 158, ochre, 0),
        (49, 160, alloy, 0),
        (44, 162, black, 1),
        (36, 165, led, 2),
        (27, 168, steel, 0),
        (20, 170, graphite, 1),
    ]:
        arc([((x - 30) * s, 197, -4), (x * s, 197, -4)], r, c, m, 24, width=Y)
    for j in range(8):
        t = j * tau / 8
        bolt((155 * s, 197 + 54 * cos(t), -4 + 54 * sin(t)), s * X, 5)
    for z in [-173, 146, 205]:
        side(98 * s, 67, z, 35, 33, 23, orange, 1)
    # Woven boot laces pass through polished eyelets.
    for i in range(6):
        y = 152 + i * 22
        z = 219 - i * 23
        x = s * (68 - i * 2)
        top(x, y, z, 31, 27, 31, ochre)
        arc([(x, y, z), (x, y + 13, z + 12)], 11, alloy, 0, 10)
        sign = s * 4
        arc(
            [
                (x, y, z),
                (x, y + 19, z + 16),
                (-x * 0.16, y + 30 + sign, z + 2),
                (-x, y + 35, z - 9),
                (-x, y + 19, z - 22),
            ],
            5,
            rubber,
            3,
            7,
        )
# Illuminated double chevron, two independent impulse cells under the guard.
front(0, 365, 68, 156, 122, 34, graphite)
front(0, 363, 91, 139, 103, 14, orange)
front(0, 363, 103, 116, 81, 12, black)
for i in [347, 375]:
    for s in [-1, 1]:
        arc([(0, i + 11, 111), (32 * s, i - 5, 111)], 6, led, 2, 6, width=Z)
for x in [-61, 61]:
    for y in [324, 398]:
        bolt((x, y, 98), Z, 5)
bake("JumpBoot")

# The case stays open and unpowered after collection. Each foam cradle is a
# shaped mechanical insert and does not share the animated boot transform.
top(0, 260, 0, 1328, 474, 812, orange, 1, 50)
for y, c, h in [(103, graphite, 113), (164, ochre, 24), (478, black, 62), (514, graphite, 38)]:
    top(0, y, 0, 1371, h, 861, c, 1, 41)
top(0, 534, 0, 1283, 22, 767, black, 3, 32)
front(0, 984, -387, 1369, 942, 155, orange, 1, 51)
front(0, 989, -311, 1296, 879, 91, graphite, 1, 36)
front(0, 991, -276, 1228, 802, 44, black, 3, 41)
for i in range(-11, 12):
    front(i * 51, 868, -254, 32, 498, 28, graphite, 3)
for s in [-1, 1]:
    x = s * 593
    front(s * 621, 966, -391, 119, 960, 213, graphite, 1, 28)
    top(x, 287, 0, 129, 483, 883, graphite, 1, 39)
    top(x, 291, 0, 68, 436, 899, black, 1, 30)
    for y in [111, 285, 461]:
        bolt((x, y, 447), Z, 13)
    top(s * 260, 552, 17, 448, 32, 651, rubber, 3, 47)
    top(s * 260, 566, 17, 375, 20, 581, black, 3, 33)
    for z in [-198, 201]:
        top(s * 260, 577, z, 365, 12, 56, steel, 0, 7)
    front(s * 426, 409, 428, 118, 227, 53, graphite, 1)
    front(s * 426, 423, 458, 87, 161, 44, alloy, 0)
    front(s * 426, 432, 491, 55, 83, 35, steel, 0)
    front(s * 426, 442, 509, 31, 36, 15, black, 0)
    for x in [388, 465]:
        bolt((s * x, 348, 481), Z)
    for j in range(7):
        front(s * (271 + 36 * j), 223, 409, 18, 67, 22, graphite, 1, 4)
    for i in range(4):
        top(s * 542, 568 + i * 164, -251, 94, 88, 49, steel, 0)
        front(s * 542, 569 + i * 164, -222, 58, 59, 26, graphite, 1)
        bolt((s * 542, 569 + i * 164, -206), Z)
front(0, 311, 417, 364, 129, 44, black)
arc(
    [(-144, 321, 422), (-144, 321, 497), (-99, 321, 531), (99, 321, 531), (144, 321, 497), (144, 321, 422)],
    25,
    steel,
    0,
    10,
    width=Y,
)
arc([(-107, 321, 531), (107, 321, 531)], 33, rubber, 3, 12, width=Y)
bake("JumpCase")
save("jumpkit")

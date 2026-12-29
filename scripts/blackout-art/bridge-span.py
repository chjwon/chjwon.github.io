"""Hangang maintenance cages and the two chords cut by the Warden.

Build from the repository root. Append -- /tmp/Span.blend to inspect all
five pieces on the same timeline as the bridge camera at 60 fps.
Millimetres until export. Game +Z faces the southern approach.
"""
from pathlib import Path
from math import atan2, cos, exp, pi, sin, sqrt, tanh
from random import Random
import sys

import bpy
from mathutils import Vector, Matrix, Euler

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rifle as art
from rifle import X, Y, Z, BACK, TOP, RIGHT, LEFT, begin, stamp, panel, plate, tick, offset

dest = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models"
coat = art.material("Span", 0xFFFFFF, 0.39, 0.37, 0)
coat.name = "SpanEnamel"
steel, sea, pale, alloy, shell, dark, rubber, rust, orange, lemon, chalk, cut, copper = [
    (coat, c)
    for c in (
        0x406575,
        0x407D87,
        0x658992,
        0xBCC2B8,
        0x374654,
        0x1D2830,
        0x121C24,
        0x94543A,
        0xE77929,
        0xFFC04E,
        0xE3DBB8,
        0xFFD694,
        0xBC6840,
    )
]
rear = (-X, Y, -Z)
# Width, top of walkable tread, depth, drop coordinates, impact time.
cages = [
    (3200, 1550, 3350, 8.25, -12.6, 3.09),
    (3650, 3100, 3300, 7.70, -16.9, 3.38),
    (4100, 4650, 3700, 5.20, -20.9, 3.67),
]


def ambient(tree, p, n):
    # Angular sampling radius matches the broad clearances on the bridge.
    u = n.orthogonal().normalized()
    v = n.cross(u)
    vis = 0.0
    for k in range(9):
        t, a = (k + 0.5) / 9, k * 2.39996
        d = n * sqrt(1 - t) + (u * cos(a) + v * sin(a)) * sqrt(t)
        hit = tree.ray_cast(p + n * 0.4, d, 214)[3]
        vis += 1 if hit is None else sqrt(hit / 214)
    return 0.23 + 0.81 * (vis / 9) ** 1.6


def finish(name):
    art.part.finish(name)
    obj = bpy.data.objects[name]
    obj.data.transform(Matrix.Scale(0.001, 4))
    return obj


def stud(surface, p, frame, radius, length, sides=6, bevel=0):
    """Inset fasteners. Omit the hidden back and, on shallow stamped
    covers, the buried threads. Retain the chamfer on large bearing caps.
    """
    count = min(sides, 8 if radius < 83 else 10)
    rings = []
    t = length * 0.5
    if radius < 53:
        bevel = 0
    for d, r in (
        ([(-t, radius)] if length > 6 else []) + ([(t - bevel, radius)] if bevel else []) + [(t, radius - bevel)]
    ):
        rings.append(
            [
                art.part.vertex(offset(p, frame, r * cos(j * 2 * pi / count), r * sin(j * 2 * pi / count), d))
                for j in range(count)
            ]
        )
    for outer, inner in zip(rings, rings[1:]):
        for j in range(count):
            art.part.face((outer[j - 1], outer[j], inner[j], inner[j - 1]), surface)
    art.part.face(rings[-1], surface)


def conduit(surface, points, radius, steps=6):
    """Swept parallel-transport rings meet at the cable bends."""
    path = list(map(Vector, points))
    prev = None
    for k, p in enumerate(path):
        n = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]).normalized()
        u = (n.orthogonal() if not k else u - n.dot(u) * n).normalized()
        v = n.cross(u)
        loop = [
            art.part.vertex(p + radius * (u * cos(j * 2 * pi / steps) + v * sin(j * 2 * pi / steps)))
            for j in range(steps)
        ]
        if prev is None:
            art.part.face(loop[::-1], surface)
        else:
            for j in range(steps):
                art.part.face([prev[j - 1], prev[j], loop[j], loop[j - 1]], surface, True)
        prev = loop
    art.part.face(prev, cut)


def flare(a, b, center, width, material):
    # A three-point scuff follows the folded edge of the grip plate.
    p = Vector(center)
    art.part.face(
        [
            art.part.vertex(p + a * (s * width) + b * (w * width))
            for s, w in ((-0.34, 0), (0.64, 0.09), (-0.08, 0.14))
        ],
        material,
    )


def inspection(index, spec):
    w, h, d = spec[:3]
    a, b = w * 0.5, d * 0.5
    rng = Random(3200 + index)
    begin()
    # Skid and dark folded splash guard, visible between the lift links.
    panel(shell, (0, 93, 0), TOP, w - 45, d - 45, 186, 178, 12)
    panel(rubber, (0, (h - 377) * 0.5, 0), TOP, w - 864, d - 856, h - 410, 166)
    panel(steel, (0, h - 236, 0), TOP, w - 72, d - 72, 384, 212, 13)
    panel(dark, (0, h - 102, 0), TOP, w, d, 174, 98, 18)
    panel(orange, (0, h - 36, 0), TOP, w - 26, d - 26, 44, 106, 9)
    panel(rubber, (0, h - 21, 0), TOP, w - 472, d - 472, 25, 75, 4)
    # Non-slip deck with drains, stamped capacity and riveted inspection lids.
    nx = 7 + index
    pw = (w - 665) / nx
    for j in range(nx):
        x = (j + 0.5 - nx / 2) * pw
        panel(shell if j % 3 else steel, (x, h - 15, 0), TOP, pw - 8, d - 664, 23, 9, 2)
        for s in (-1, 1):
            tick(dark, (x, h - 0.8, s * (b - 377)), TOP, pw - 44, 44)
            for dx in (-1, 1):
                stud(alloy, (x + dx * (pw * 0.5 - 45), h - 2, s * (b - 377)), TOP, 14, 4, 6)
            for n in range(3):
                tick(dark, (x + 43 * (n - 1), h - 0.8, s * (b - 464)), TOP, 16, 68)
        for k in range(int((d - 1110) / 120)):
            z = -b + 570 + 120 * k
            for kx in [-1, 1]:
                tick(pale, (x + kx * 0.217 * pw, h - 0.5, z), TOP, 0.27 * pw, 14, (k % 2 - 0.5) * kx * 0.99)
    for s in (-1, 1):
        for j in range(-4, 5):
            tick(rubber, (j * (a - 146) / 5, h - 10, s * (b - 125)), TOP, 136, 148, 0.48 * s)
        for j in range(-5, 6):
            tick(dark, (s * (a - 125), h - 10, j * (b - 116) / 6), TOP, 111, 14)
        for j in range(9):
            flare(
                X,
                -Z,
                (rng.uniform(-a + 198, a - 198), h - 8, s * (b - rng.uniform(65, 200))),
                rng.uniform(44, 135),
                alloy if j % 3 else dark,
            )
    tick(dark, (0, h - 8, b - 123), TOP, 887, 133)
    stamp(chalk, (0, h - 5, b - 123), TOP, "H-0%d / 800 KG" % index, 62)
    # Folding scissors carry the body. One link of the bottom pair has
    # buckled. The foreground grease caps sit in counterbored sleeves.
    for n, frame in enumerate((BACK, LEFT, RIGHT, rear)):
        r = a if n in (0, 3) else b
        center = frame[2] * (b if n in (0, 3) else a)

        def at(u, y, z=0):
            return offset(center, frame, u, y, z)

        def shell_plate(mat, x, y, z, sx, sy, sz, c=0, edge=0, rot=0):
            panel(mat, at(x, y, z), frame, sx, sy, sz, c, edge, rot)

        shell_plate(dark, 0, 118, -68, r * 2 - 272, 94, 114)
        shell_plate(steel, 0, h - 390, -95, r * 2 - 310, 224, 158, 31)
        shell_plate(pale, 0, h - 520, -78, r * 2 - 245, 67, 144, 18, 9)
        shell_plate(rubber, 0, h - 114, -23, r * 2 - 326, 112, 40)
        shell_plate(dark, 0, h - 336, -18, r * 2 - 337, 243, 12, 17)
        for s in (-1, 1):
            # Replaceable warning tape on the beams continues around the sides.
            seg = r - 989
            shell_plate(orange, s * (r - 222 - seg * 0.5), h - 335, -11, seg, 183, 9)
            for j in range(4):
                pos = r - 220 - (j + 0.5) * seg / 4
                tick(dark, at(s * pos, h - 335, -1.9), frame, seg * 0.108, 198, 0.47 * s)
            for j in range(6):
                flare(
                    frame[0],
                    Y,
                    at(s * (r - 216 - rng.random() * seg), h - rng.uniform(258, 419), -0.5),
                    rng.uniform(45, 141),
                    pale,
                )
            px = s * (r - 233)
            shell_plate(steel, px, 199, -113, 231, 353, 156, 36, 12)
            shell_plate(pale, px, 319, -88, 126, 93, 175, 14, 5)
            # Hinge barrel on foot, brake pads and top carriage.
            for level in (281, h - 315) if n < 2 else ():
                stud(dark, at(px, level, -51), frame, 100, 62, 12)
                stud(alloy, at(px, level, -24), frame, 68, 27, 10, 9)
                stud(shell, at(px, level, -12), frame, 36, 17, 6)
        for j in range(index):
            lo = 284 + j * (h - 768) / index
            hi = 284 + (j + 1) * (h - 768) / index
            span = r - 319
            for s in (-1, 1):
                depth = -139 + s * 46

                def link(x0, y0, x1, y1):
                    length = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
                    angle = atan2(y1 - y0, x1 - x0)
                    qx, qy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
                    shell_plate(
                        sea if s > 0 else steel, qx, qy, depth, length + 128, 165, 77, 0, 9 if n < 2 else 0, angle
                    )
                    tick(dark, at(qx, qy, depth + 42), frame, length - 166, 64, angle)
                    tick(pale, at(qx, qy + 19, depth + 46), frame, length - 278, 14, angle)

                if j == 0 and s < 0 and n in (0, 1):
                    link(-span, lo, -span * 0.39, lo - 64)
                    link(-span * 0.39, lo - 64, span, hi)
                else:
                    link(-s * span, lo, s * span, hi)
            mid = (lo + hi) / 2
            if n >= 2:
                stud(pale, at(0, mid, -46), frame, 105, 61, 8)
                continue
            stud(rubber, at(0, mid, -76), frame, 144, 74, 12)
            stud(orange, at(0, mid, -42), frame, 116, 41, 12, 7)
            stud(dark, at(0, mid, -22), frame, 75, 23, 12)
            stud(alloy, at(0, mid, -11), frame, 46, 18, 6, 3)
            if j:
                shell_plate(pale, 0, lo, -209, r * 2 - 327, 92, 114)
            for s in (-1, 1):
                stud(alloy, at(s * span, lo, -49), frame, 39, 68, 6, 6)
                stud(alloy, at(s * span, hi, -49), frame, 39, 68, 6, 6)
        if n >= 2:
            shell_plate(dark, 0, h - 442, -41, 1013, 599, 78, 52, 10)
            continue
        # An armored service loop tears free of the bottom crimp.
        for j in range(2):
            conduit(
                copper if j else dark,
                [
                    at(*v)
                    for v in [
                        (625, h - 520, -260 + j * 29),
                        (803, h - 833, -251 + j * 34),
                        (r - 365, 594, -201 + j * 35),
                        (r - 416, 281, -168 + j * 33),
                        (r - 612, 236, -142 + j * 42),
                        (r - 702, 332, -77 + j * 46),
                    ]
                ],
                14,
            )
        # Mechanical identification visible even after loss of power.
        if index > 1:
            shell_plate(shell, -350, h - 997, -314, 990, 437, 97, 43, 13)
            for k in range(4):
                shell_plate(pale, -618, h - 894 - 67 * k, -254, 322, 24, 49)
            stamp(chalk, at(-166, h - 996, -253), frame, "HK-0%d" % index, 114)
    for s in (-1, 1):
        for t in (-1, 1):
            px, pz = s * (a - 191), t * (b - 191)
            for y, mat, wid, hh in (
                (h - 161, orange, 365, 285),
                (h - 333, shell, 337, 94),
                (h - 421, lemon, 349, 82),
                (h - 497, dark, 323, 63),
            ):
                panel(mat, (px, y, pz), TOP, wid, wid, hh, 76, 12)
            panel(dark, (px, h - 25, pz), TOP, 291, 291, 29, 57, 9)
            stud(shell, (px, h - 23, pz), TOP, 106, 32, 10, 11)
            stud(alloy, (px, h - 15, pz), TOP, 56, 24, 6, 3)
    return finish("Cage_0%d" % index)


def fracture(side, frame, at, edge, rng):
    """Rip each flange into bent lips. Bend radius and depth vary along
    the tear, with a bright inner edge between two bands of exposed rust.
    """
    for j in range(7):
        u = (j - 3) * 90
        bend = rng.uniform(-0.65, 0.71)
        radius = rng.uniform(149, 326)
        twist = rng.uniform(-0.37, 0.37)
        skew = rng.uniform(-43, 43)
        runs = []
        for t in (0, 0.42, 0.81, 0.95, 1):
            p = []
            for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                z = u + a * (46 - 8 * t * t) + skew * t * t
                x = side * (edge - 71 + radius * t + 23 * a * t ** 3)
                y = 16 * c + bend * (t ** 2) * radius + twist * a * 58 * t
                p.append(art.part.vertex(offset(at, frame, x, z, y)))
            if side > 0:
                p.reverse()
            runs.append(p)
        # Cross-section is taken in the v,n plane, increasing toward u.
        for k, (a, b) in enumerate(zip(runs, runs[1:])):
            for j in range(4):
                art.part.face((a[j], a[j - 1], b[j - 1], b[j]), (pale, steel, rust, copper)[k])
        art.part.face(runs[-1][::-1], cut)
        art.part.face(runs[0], steel)


def overhead(name, count):
    begin()
    rng = Random(427 + count)
    half = 900 * count
    for y in (-690, 690):
        for sign, frame in ((1, BACK), (-1, rear)):

            def at(x, v, z):
                return (sign * x, y + v, sign * z)

            panel(steel, at(0, 0, 244), frame, 2 * half - 89, 310, 41)
            panel(pale, at(0, sign * 164, 0), TOP, 2 * half - 120, 674, 47, 0, 9)
            panel(shell, at(0, sign * 188, 0), TOP, 2 * half - 145, 486, 11)
            for end in (-1, 1):
                fracture(end, TOP, (0, y + sign * 164, 0), half, rng)
                # Sheared web faces and fracture scale.
                lip = [
                    (-91, -147),
                    (21, -137),
                    (75, -89),
                    (29, -56),
                    (138, -18),
                    (58, 2),
                    (19, 63),
                    (51, 143),
                    (-91, 147),
                ]
                plate(rust, at(end * half, 0, 241), frame, [(end * x, v) for x, v in lip], 39, 6)
                panel(alloy, at(end * (half - 163), 0, 269), frame, 91, 335, 28)
            for k in range(1, count):
                x = 1800 * k - half
                panel(dark, at(x, 0, 281), frame, 388, 362, 48, 22, 8)
                panel(pale, at(x, 0, 311), frame, 336, 335, 14, 22, 3)
                for i in (-1, 1):
                    for j in (-1, 1):
                        stud(alloy, at(x + 99 * i, j * 91, 335), frame, 33, 47, 6)
                panel(steel, at(x, sign * 206, 0), TOP, 351, 588, 33, 33, 6)
            for k in range(count):
                x = -half + 900 + 1800 * k
                if not k % 2:
                    panel(orange, at(x, 0, 270), frame, 929, 193, 17, 21)
                    for j in range(-3, 4):
                        tick(rubber, at(x + 118 * j, 0, 280), frame, 61, 198, 0.5)
                else:
                    stamp(chalk, at(x, 0, 271), frame, "HK-21 / %02d" % (k + 1), 103)
                for dx in (-553, 553):
                    panel(sea, at(x + dx, 0, 286), frame, 34, 312, 55, 2)
    for j in range(count):
        x = -half + 900 + 1800 * j
        slope = (-1 if j % 2 else 1) * atan2(1380, 1800)
        panel(steel, (x, 0, 0), BACK, 2190, 153, 212, 0, 9, slope)
        for s, frame in ((1, BACK), (-1, rear)):
            panel(pale, (x, 0, s * 114), frame, 2222, 218, 42, 0, 9, s * slope)
            tick(steel, (x, 0, s * 139), frame, 2188, 147, s * slope)
            # Gusset with tapered return into the top chord.
            for end in (-1, 1):
                xx = x + end * 709
                yy = end * (1 if j % 2 == 0 else -1) * 503
                plate(
                    sea,
                    (xx, yy, s * 166),
                    frame,
                    [(-209, 0), (-159, -98), (164, -119), (207, -30), (108, 114), (-99, 105)],
                    53,
                    0,
                )
                for dx in (-83, 83):
                    stud(alloy, (xx + dx, yy, s * 204), frame, 31, 35, 6)
            for k in range(2):
                off = s * (238 + 41 * k)
                conduit(
                    rubber if not k else copper,
                    [
                        (x + u, -464 - 92 * (1 - (u / 900) ** 2), off + 29 * cos(u / 345))
                        for u in range(-900, 901, 300)
                    ],
                    13 if k else 22,
                )
            panel(alloy, (x, -532, s * 256), frame, 115, 126, 131, 15, 9)
    for s in (-1, 1):
        for j in range(4):
            z = j * 51 - 65
            conduit(
                copper if j in (0, 3) else rubber,
                [
                    (s * (half - 220), -497, z),
                    (s * (half - 49), -392, z + 18),
                    (s * (half + 83), -312, z + 55),
                    (s * (half + 191), -174 + 41 * j, z + 68),
                    (s * (half + 233), -213 + 66 * j, z + 82),
                    (s * (half + 197), -287 + 66 * j, z + 111),
                ],
                16,
            )
    return finish("Truss_" + name)


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def crush(obj, index):
    """Generate the folded key after export. The runtime uses the same
    road-space constraint on the uncompressed and detailed versions.
    """
    w, h, side, half = (5.7, 1.95, -1, 2.7) if index else (8.3, 2.3, 1, 4.5)
    rest = Matrix.LocRotScale(
        Vector((0, 0.52 * h, 0)),
        Euler((side * 0.29, side * 0.083, side * 0.085), "ZYX"),
        Vector(((w - 0.16) / (half * 2 + 0.78), 1, 1)),
    )
    inverse = rest.inverted()
    obj.shape_key_add(name="Rest")
    bent = obj.shape_key_add(name="Under load")
    for v in bent.data:
        x, z, y = v.co
        z = -z
        u = x / half
        c = max(0, 1 - abs(u + 0.14) * 1.26) ** 2
        p = rest @ Vector(
            (
                x + 0.055 * sin(y * 3 + u),
                y - c * (0.33 + 0.22 * y) - 0.043 * cos(9 * u),
                z + 0.27 * c + 0.063 * sin(x * 2.7 + y),
            )
        )
        if p.y > h - 0.4:
            p.y = h - 0.4 + 0.4 * tanh((p.y - h + 0.4) * 2.5)
        p = inverse @ p
        v.co = p.x, -p.z, p.y
    return bent


def preview(props, destination):
    scene = bpy.context.scene
    scene.render.fps = 60
    scene.frame_start, scene.frame_end = 0, 270
    keys = [crush(props[i], i) for i in range(2)]
    change = Matrix.Rotation(pi / 2, 3, "X")
    for i, ob in enumerate(props):
        ob.rotation_mode = "QUATERNION"
        for frame in range(271):
            if i < 2:
                x, z, w, h, sign, hw, impact = (
                    (-7.15, -10, 5.7, 1.95, -1, 2.7, 2.95) if i else (5.85, 0, 8.3, 2.3, 1, 4.5, 2.65)
                )
                age = frame / 60 - impact
                t = max(0, min(1, 1 + age / 0.8))
                lat = -12 if i else 0
                start = -8.1 if i else 6.3
                height = 1.85 + 17.9 * (1 - (lat / 48) ** 2)
                roll = sin(pi * t)
                recoil = abs(sin(17 * age)) * exp(-6.9 * age) if age >= 0 else 0
                y = height + (h * 0.52 - height) * t + 0.5 * 9.81 * 0.8 ** 2 * t * (1 - t)
                ob.location = start + (x - start) * t, -(lat + (z - lat) * t), y + 0.48 * recoil
                ob.scale = 1 + ((w - 0.16) / (hw * 2 + 0.78) - 1) * t, 1, 1
                rot = (
                    sign * (t * 0.29 + 0.67 * roll + 0.34 * recoil),
                    t * 0.083 * sign,
                    0.29 * roll + sign * (t * 0.085 + 0.09 * recoil),
                )
                keys[i].value = smooth((age + 0.014) / 0.178)
                keys[i].keyframe_insert(data_path="value", frame=frame)
            else:
                j = i - 2
                w, h, d, x, z, impact = cages[j]
                w, h, d = w * 0.001, h * 0.001, d * 0.001
                age = frame / 60 - impact
                t = max(0, min(1, 1 + age / 0.93))
                side = -1 if j % 2 else 1
                swing = sin(pi * t)
                f = t * (0.47 + 0.53 * t)
                drop = (1.16 + 17.9 * (1 - (z / 48) ** 2) - h) * (1 - f)
                rock = exp(-10.2 * age) * sin(age * 28) if 0 < age < 0.55 else 0
                pitch = (0.25 + 0.13 * side) * swing - 0.049 * rock
                bank = side * ((0.45 - 0.063 * j) * swing + 0.06 * rock)
                tip = 0.5 * (w * abs(sin(bank)) + d * abs(sin(pitch))) if age > 0 else 0
                ob.location = (
                    x + (8.65 - x) * (1 - smooth((t - 0.02) / 0.98)),
                    -(z + (0.31 + 0.19 * j) * swing),
                    drop + tip,
                )
                ob.scale = 1, 1, 1 - tip / h
                rot = pitch, -0.35 * swing + side * 0.038 * rock, bank
            ob.rotation_quaternion = (change @ Euler(rot, "ZYX").to_matrix() @ change.transposed()).to_quaternion()
            for prop in ("location", "scale", "rotation_quaternion"):
                ob.keyframe_insert(data_path=prop, frame=frame)
    # Blender's material preview uses the same corner colour set as WebGL.
    node = coat.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "Color"
    coat.node_tree.links.new(node.outputs["Color"], coat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    for f, name in zip(
        (0, 111, 159, 177, 185, 203, 220, 255), ("Brace", "Shear", "Truss A", "Truss B", "01", "02", "03", "Settle")
    ):
        scene.timeline_markers.new(name, frame=f)
    scene.frame_set(255)
    bpy.ops.object.camera_add(location=(-9, 1, 8))
    camera = scene.camera = bpy.context.object
    camera.data.lens = 39
    camera.rotation_euler = (Vector((6, 16, 2.8)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.light_add(type="SUN", location=(6, 18, 26))
    sun = bpy.context.object
    sun.rotation_euler = (0.76, -0.21, -0.63)
    sun.data.energy = 3.2
    scene.world = bpy.data.worlds.new("Overcast")
    scene.world.color = (0.39, 0.45, 0.52)
    for a in bpy.context.screen.areas:
        if a.type == "VIEW_3D":
            a.spaces.active.shading.color_type = "VERTEX"
            r = a.spaces.active.region_3d
            r.view_perspective = "CAMERA"
            r.view_camera_zoom = 16
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)


if __name__ == "__main__":
    art.occlusion = ambient
    props = [overhead("A", 5), overhead("B", 3)]
    props.extend(inspection(i, spec) for i, spec in enumerate(cages, 1))
    dest.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(dest / "bridge-span.glb"),
        export_meshopt_compression_enable=True,
        export_format="GLB",
        export_yup=True,
        export_animations=False,
        export_vertex_color="ACTIVE",
        export_texcoords=False,
    )
    if "--" in sys.argv:
        preview(props, Path(sys.argv[sys.argv.index("--") + 1]).resolve())

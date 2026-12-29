"""SP-12 two-hand grip. Blender -b -P scripts/blackout-art/pistol-gloves.py.
Set PISTOL_GLOVES_BLEND to an optional editable project filename.
Distances in weapon-local millimetres, muzzle down -Z.
"""
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from hands import (
    X,
    Y,
    Z,
    V,
    FABRIC,
    GUARD,
    HIDE,
    RUBBER,
    TRIM,
    STRIPE,
    CORDURA,
    LEATHER,
    INSET,
    SUEDE,
    SILVER,
    bone,
    sleeve,
    sweep,
    finger,
    panel,
    topstitch,
    cord,
    emit,
)

right = bone("Trigger", (0, 0, 0))
left = bone("Support", (0, -108, -21))
sleeve(V((41, -115, 51)), (0.43, -0.55, 0.79), right, "SleeveR", False)
sleeve(V((-83, -123, 22)), (-0.67, -0.51, 0.68), left, "SleeveL", True)

# A two-layer gauntlet. The metacarpal section is broadest just
# behind the knuckles. Tuck the narrow heel into both wrist bands.
def palm(hand, path, sign):
    sweep(path, Y, LEATHER, HIDE, hand, 28, 0.77)
    back = [(x + sign * rx * 0.32, y, z, ry * 0.94, rx * 0.85) for x, y, z, ry, rx in path[1:-1]]
    sweep(back, Y, CORDURA, FABRIC, hand, 24, 0.72)
    for i in range(4):
        w = i - 1.5
        base = V(
            (
                sign * (46 if sign == 1 else 66),
                (-101 if sign == 1 else -118) - w * 20,
                (-19 if sign == 1 else -48) + 4 * w,
            )
        )
        n = V((sign, -0.08, -0.35)).normalized()
        axis = V((sign * 0.32, 0.16, 0.93))
        panel(base - n * 8, axis, n, (33, 20, 11), RUBBER, hand, HIDE, 6)
        panel(base + n * 2, axis, n, (28, 17, 6), INSET, hand, GUARD, 6)
        for r in (-1, 0, 1):
            panel(base + n * 7 + axis * r * 7, Y, n, (13 - abs(r) * 2, 4.9, 3.1), LEATHER, hand, GUARD, 1.8)


palm(
    right,
    [
        (45, -118, 64, 21, 18),
        (41, -114, 53, 34, 29),
        (35, -110, 41, 39, 29),
        (27, -105, 30, 44, 28),
        (26, -100, 18, 44, 26),
        (30, -99, 6, 44, 20),
        (33, -100, -6, 43, 16),
        (33, -101, -18, 40, 14),
        (31, -101, -32, 31, 12),
        (30, -99, -41, 19, 7),
    ],
    1,
)
palm(
    left,
    [
        (-91, -129, 32, 22, 16),
        (-82, -123, 22, 34, 28),
        (-70, -120, 11, 38, 29),
        (-58, -116, -1, 43, 26),
        (-52, -115, -13, 43, 22),
        (-51, -115, -26, 44, 18),
        (-51, -115, -39, 42, 16),
        (-46, -116, -53, 38, 15),
        (-41, -118, -62, 31, 12),
        (-36, -119, -67, 16, 7),
    ],
    -1,
)

# Battens over the thenar eminence keep the material under tension
# when the thumb rotates from the release to the slide latch.
sweep(
    [
        (23, -118, 36, 14, 12),
        (15, -105, 32, 21, 21),
        (8, -94, 26, 22, 22),
        (-1, -84, 18, 23, 21),
        (-10, -77, 12, 19, 16),
        (-17, -73, 4, 14, 14),
        (-23, -72, 0, 8, 8),
    ],
    X,
    TRIM,
    FABRIC,
    right,
    24,
    0.81,
)
for i in range(3):
    at = V((-7, -92 + i * 4, 30 - i * 3))
    panel(at, (0.54, 0.27, 0.74), (-0.7, -0.45, 0.48), (27 - i * 2, 4.2, 4.6), LEATHER, right, HIDE, 2)
# Curve the dominant fingers around the angled backstrap. The index fits
# through the SP-12's undercut guard, releasing independently from the heel.
finger(
    [
        (35, -79, -6, 11, 12),
        (35, -75, -18, 12, 13),
        (34, -72, -29, 11, 12),
        (33, -70, -38, 10, 11),
        (32, -68, -49, 10, 11),
        (31, -67, -61, 10, 12),
        (28, -67, -69, 11, 12),
        (22, -67, -74, 11, 12),
        (14, -67, -76, 11, 11),
        (5, -67, -76, 10, 10),
        (-3, -67, -75, 10, 10),
        (-9, -67, -73, 9, 9),
        (-13, -67, -72, 6, 7),
        (-15, -67, -71, 2, 3),
    ],
    Y,
    right,
    "IndexR",
    6,
    SUEDE,
    16,
)
for j in range(3):
    y = -95 - 20 * j
    dz = 4 * j
    path = [
        (33, -12, 12),
        (34, -24, 14),
        (33, -34, 13),
        (32, -43, 11),
        (28, -51, 12),
        (22, -56, 12),
        (14, -58, 11),
        (4, -59, 12),
        (-7, -59, 12),
        (-17, -57, 11),
        (-24, -54, 11),
        (-28, -48, 11),
        (-30, -40, 11),
        (-31, -32, 10),
        (-31, -25, 9),
        (-31, -21, 6),
        (-31, -19, 2),
    ]
    k = 1 - 0.06 * j
    _, tip = finger(
        [(x, y + 0.10 * (z + 46), z + dz, r * 0.9 * k, r * k) for x, z, r in path],
        Y,
        right,
        "FingerR" + str(j),
        9,
        LEATHER,
        16,
    )
    base = V((-38 + j * 0.6, y + 1, -37 + dz))
    panel(base, Z, -X, (25, 18 * k, 5), TRIM, tip, HIDE, 5)
    for i in (-1, 0, 1):
        panel(base - X * 4.2 + i * Z * 6, Y, -X, (13 * k, 4.6, 2.8), CORDURA, tip, GUARD, 2)

# The palm of the off-hand covers the firing fingers and cups the grip.
# Unequal distal lengths let the fingertips peel away in sequence.
for j in range(4):
    y = -96 - 19 * j
    dz = 4.7 * j
    path = [
        (-52, -21, 13),
        (-51, -37, 14),
        (-48, -48, 13),
        (-44, -56, 11),
        (-39, -63, 12),
        (-31, -69, 12),
        (-22, -73, 11),
        (-11, -76, 12),
        (-2, -77, 12),
        (8, -77, 12),
        (17, -75, 11),
        (25, -71, 11),
        (31, -66, 11),
        (35, -60, 10),
        (37, -54 - j * 2, 9),
        (37, -50 - j * 2, 7),
        (37, -48 - j * 2, 3),
    ]
    k = 1 - 0.053 * j
    base, tip = finger(
        [(x - max(0, x) * j * 0.042, y + 0.05 * (z + 48), z + dz, r * 0.86 * k, r * k) for x, z, r in path],
        Y,
        left,
        "FingerL" + str(j),
        8,
        SUEDE,
        16,
    )
    normal = V((-0.63, 0.1, -0.79)).normalized()
    pad = V((-39, y, -63 + dz)) + normal * 7
    panel(pad, Y, normal, (18 * k, 31, 7), TRIM, base, HIDE, 5)
    for i in (-1, 0, 1):
        panel(pad + normal * 6 + Y.cross(normal) * 7 * i, Y, normal, (13 * k, 5, 4), RUBBER, base)
    panel((21, y, -80 + dz), Y, (0.48, 0, -0.88), (17 * k, 21, 7), RUBBER, tip, HIDE, 5)
    cord(
        [(-49, y + 6, -51 + dz), (-46, y + 6, -61 + dz), (-34, y + 6, -72 + dz), (-21, y + 6, -81 + dz)],
        0.82,
        TRIM,
        base,
    )

# Raised backs of the thumbs form the visible silhouette under the sights.
# Ribbed leather at the joint, nylon patches and wrapped stitched webbing.
def thumb(path, hand, name, pivot, tangent, normal, distal, direction, outside):
    hinge, tip = finger(path, Y, hand, name, 8, (120, 109, 90), 24)
    n = V(normal).normalized()
    side = n.cross(V(tangent)).normalized()
    run = side.cross(n)
    anchor = V(pivot)
    panel(anchor - n * 6, run, n, (46, 32, 10), TRIM, hinge, HIDE, 8)
    panel(anchor + n * 2.8, run, n, (42, 28, 4), LEATHER, hinge, HIDE, 6)
    panel(anchor + n * 6, run, n, (37, 21, 3), INSET, hinge, GUARD, 6)
    for j in range(5):
        c = anchor + n * 8 + run * (j - 2) * 6.4
        panel(c, side, n, (16 - 1.5 * abs(j - 2), 4.9, 3.7), CORDURA if j != 4 else STRIPE, hinge, GUARD, 1.45)
    for edge in [-1, 1]:
        topstitch([anchor + n * 6.9 + run * d + edge * side * 12 for d in [-16, 16]], hinge, 3.85, 0.53)
    # Accordion folds of the gusset bridge the flexible part of the joint.
    # The seam uses the same per-ring skin weights as the thumb itself.
    for i in range(3):
        q = V(path[7 + i][:3])
        toward = (V(path[8 + i][:3]) - V(path[6 + i][:3])).normalized()
        delta = V((-0.74, 0.6, 0.21) if hand == left else (-0.86, 0.44, 0.46))
        delta = (delta - toward * toward.dot(delta)).normalized()
        bend = (1 + i) / 4
        weights = {hinge: 1 - bend, tip: bend}
        panel(
            q + delta * (path[7 + i][-1] - 2.4),
            toward.cross(delta),
            delta,
            (14 - abs(1 - i) * 2, 3.5, 3.8),
            RUBBER,
            weights,
            GUARD,
            1.6,
        )
    out = V(outside).normalized()
    axis = V(direction).normalized()
    at = V(distal)
    panel(at - out * 4, axis, out, (26, 19, 6), TRIM, tip, HIDE, 6)
    panel(at + out, axis, out, (21, 15, 3), CORDURA, tip, FABRIC, 5)
    for i in (-1, 0, 1):
        panel(at + out * 3.5 + axis * i * 4.3, axis.cross(out), out, (8, 2.3, 1.2), RUBBER, tip, GUARD, 0.8)
    trim = axis.cross(out).normalized()
    for sign in [-1, 1]:
        topstitch([at + axis * k + trim * sign * 7.6 + out * 3 for k in (-9, 9)], tip, 3.5, 0.44)


thumb(
    [
        (36, -86, 31, 14, 16),
        (27, -80, 30, 18, 21),
        (15, -75, 25, 20, 22),
        (4, -72, 22, 19, 21),
        (-6, -69, 17, 18, 20),
        (-15, -66, 11, 17, 19),
        (-23, -65, 4, 15, 17),
        (-29, -64, -3, 14, 15),
        (-32, -62, -11, 13, 14),
        (-33, -61, -16, 13, 13),
        (-33, -60, -24, 13, 13),
        (-32, -59, -31, 12, 13),
        (-31, -59, -37, 11, 11),
        (-31, -59, -41, 9, 9),
        (-31, -59, -44, 6, 6),
        (-31, -59, -45, 3, 2),
    ],
    right,
    "ThumbR",
    (-13, -59, 21),
    (-0.74, 0.2, -0.63),
    (-0.49, 0.55, 0.75),
    (-42, -54, -28),
    (0.1, 0.1, -1),
    (-0.79, 0.65, 0.06),
)

thumb(
    [
        (-66, -108, 6, 15, 16),
        (-64, -97, 1, 19, 21),
        (-63, -90, -9, 21, 21),
        (-61, -84, -19, 19, 19),
        (-60, -79, -28, 18, 18),
        (-58, -75, -37, 17, 17),
        (-56, -72, -45, 16, 17),
        (-54, -69, -53, 15, 16),
        (-51, -66, -61, 14, 15),
        (-48, -64, -68, 13, 14),
        (-45, -63, -75, 13, 14),
        (-40, -63, -82, 13, 14),
        (-36, -63, -89, 12, 13),
        (-32, -63, -95, 11, 12),
        (-30, -63, -99, 8, 9),
        (-29, -63, -101, 4, 5),
        (-29, -63, -102, 1, 2),
    ],
    left,
    "ThumbL",
    (-68, -68, -26),
    (0.24, 0.46, -0.95),
    (-0.63, 0.68, 0.25),
    (-48, -55, -85),
    (0.53, 0.13, -0.87),
    (-0.66, 0.78, -0.24),
)

for hand, center, normal, forward in [
    (left, (-68, -87, 1), (-0.14, 0.86, 0.43), (0.33, 0.56, -0.82)),
    (right, (18, -76, 43), (-0.26, 0.56, 0.82), (-0.81, 0.18, -0.45)),
]:
    n = V(normal).normalized()
    a = V(center)
    run = V(forward).normalized()
    b = n.cross(run).normalized()
    panel(a - 8 * n, run, n, (46, 39, 12), TRIM, hand, HIDE, 9)
    panel(a + 2 * n, run, n, (43, 34, 5), CORDURA, hand, FABRIC, 8)
    for edge in (-1, 1):
        topstitch([a + n * 7 + run * u + b * edge * 13 for u in (-15, 15)], hand, 4, 0.62)
    panel(a + n * 6, run, n, (26, 19, 3), INSET, hand, HIDE, 4)
    for i in (-1, 0, 1):
        panel(a + n * 8.5 + run * i * 6, b + run * 0.28, n, (13, 3.3, 1.5), SILVER if i < 1 else STRIPE, hand)

out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/pistol-gloves.glb"
emit(out, "Sidearm", "PistolGloves", os.getenv("PISTOL_GLOVES_BLEND"))

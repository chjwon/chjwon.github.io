"""The two Dongho patients. Use Blender 5 with --factory-startup -b -P
scripts/blackout-art/civilians.py. Set CONVOY_BLEND to save an editable rig.
Metres on export, +Z forward. One material/draw per patient, one shared rig.
"""
from pathlib import Path
from math import asin, sin, cos, tau, pi, exp, sqrt, copysign, tanh
import os
import sys
import warnings

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import (
    V,
    X,
    Y,
    Z,
    point,
    face,
    faces,
    skin,
    arc,
    panel,
    bake,
    save,
    mats,
    material,
    bpy,
    np,
    rng,
    verts,
    uvs,
    colors,
)

import jeongho_hands

# A tiny shared atlas keeps the two characters to one material and one
# skinned draw each. +V up. Skin texels correspond to about a millimetre.
n = 432
pigment = np.full((n, n, 3), 0.96)
height = np.zeros((n, n))
noise = np.random.default_rng(1357)
v, u = np.mgrid[:144, :192]
grain = noise.normal(0, 0.032, v.shape) + 0.028 * np.sin(v * 1.57 + u * 3.14) + 0.04 * np.cos(u * 1.57 + v * 3.14)
stain = 0.03 * np.sin(v * 0.16) * np.cos(u * 0.24 + v * 0.08) + 0.02 * np.cos(u * 0.062 - v * 0.12)
pigment[:144, :192] = (0.94 + grain + stain)[..., None]
height[:144, :192] = grain * 1.55

# Scarf wool with a washed check on the warp and weft.
v, u = np.mgrid[:144, :184]
checks = pigment[:144, 200:384]
checks[:] = (0.94, 0.88, 0.76)
for t in (u + 0.9 * np.sin(v * 0.09), v + 1.4 * np.cos(u * 0.13)):
    b = t % 38
    checks[(b < 6)] *= (0.62, 0.53, 0.55)
    checks[(b > 9) & (b < 10.5)] *= (0.47, 0.52, 0.64)
    checks[(b > 24) & (b < 27)] *= (1, 0.63, 0.52)
    checks[(b > 30) & (b < 31)] *= (0.88, 0.66, 0.52)
    checks[(b > 15) & (b < 18)] += 0.10
# Broken twill. Groups of three threads alternate over the darker
# weft. Keep the soft coloured yarn visible in the smaller mip levels.
thread = np.cos((v + u + 0.45 * np.sin(v * 0.16)) * pi * 0.5)
warp = noise.normal(0, 0.045, u.shape) + 0.057 * thread
yarn = 0.043 * np.cos(1.64 * u + 0.05 * v) + 0.041 * np.sin(v * 2.55 - 0.03 * u)
checks += (warp + yarn)[..., None]
height[:144, 200:384] = warp * 1.39 + 0.76 * yarn
finish_map = np.full((n, n, 4), (1.0, 0.79, 0.0, 1.0))
finish_map[:144, :192, 1] = 0.63 + 0.032 * np.cos(np.arange(144)[:, None] * 0.5)
finish_map[:144, 200:384, 1] = np.clip(0.86 - warp - yarn, 0.7, 0.96)

# Colour zones behind the thin skin of the lids, cheeks and ears, and
# warmer flush on the alae. Put the finer crow's feet in the relief map.
v, u = np.mgrid[:232, :206]
x, y = u - 103, v - 2
a = np.abs(x)


def bell(cx, cy, rx, ry):
    return np.exp(-(((a - cx) / rx) ** 2) - ((y - cy) / ry) ** 2)


dermis = pigment[152:384, :206]
dermis[:] = (0.97, 0.957, 0.92)
detail = height[152:384, :206]
finish_map[152:384, :206, 1] = (
    0.56 - 0.14 * bell(5, 107, 15, 39) - 0.104 * bell(0, 162, 50, 29) - 0.062 * bell(48, 99, 23, 13)
)
pore = noise.normal(0, 0.024, u.shape)
dermis += pore[..., None] * 0.44
detail += pore * 0.81
cheeks = bell(52, 94, 30, 18) + bell(8, 87, 12, 7)
dermis -= cheeks[..., None] * (-0.021, 0.13, 0.119)
dermis -= bell(36, 113, 24, 6)[..., None] * (0.068, 0.136, 0.127)
dermis -= bell(35, 132, 27, 9)[..., None] * (0.14, 0.18, 0.17)
dermis -= bell(0, 80, 18, 3)[..., None] * (0.14, 0.22, 0.18)
# The recessed underside of the nasal wings and translucent cartilage.
ala = bell(10.9, 84.1 + 0.3 * (a - 11), 5.14, 1.73)
dermis -= ala[..., None] * (0.09, 0.075, 0.06)
detail -= ala * 0.09
dermis -= bell(14, 89.1, 5.71, 3.2)[..., None] * (0.014, 0.08, 0.08)
dermis -= bell(33, 144.8, 24, 3.1)[..., None] * (0.12, 0.16, 0.15)
dermis -= bell(27, 52, 4, 8)[..., None] * (0.19, 0.24, 0.22)
dermis -= bell(56, 70, 17, 8)[..., None] * (0.06, 0.105, 0.09)
dermis -= bell(80, 145, 12, 45)[..., None] * (0.14, 0.18, 0.16)
dermis -= bell(14, 165, 29, 37)[..., None] * (0.024, 0.06, 0.078)
# Beard shadow with scattered darker stubble; soften the edge at the cheek.
jaw = np.clip((36 + 0.46 * a - y) / 14, 0, 1) + bell(7, 68, 18, 6) * 0.7
dermis -= jaw[..., None] * (0.118, 0.083, 0.061)
dermis -= (jaw * (noise.uniform(0, 1, u.shape) > 0.782))[..., None] * 0.099
dermis -= bell(0, 44, 18, 4)[..., None] * (0.21, 0.19, 0.17)
for j in range(125):
    cx, cy = noise.uniform(-70, 70), noise.uniform(52, 177)
    dermis -= np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / noise.uniform(0.17, 4.8))[..., None] * (0.086, 0.123, 0.14)


def line(k):
    dermis[:] -= k[..., None] * (0.22, 0.24, 0.21)
    detail[:] -= k * 0.14


for i in range(3):
    line(
        bell(0, 161 + 7 * i - 0.0017 * x * x + 1.3 * np.sin(x * 0.13 + i * 0.96), 39, 0.87)
        * (0.45 + 0.11 * np.sin(x * 0.23 + i * 2.1))
    )
    line(bell(56, 122 + (a - 49) * (0.19 - 0.31 * i), 10, 0.91) * 0.53)
line(bell(35, 109 + 0.017 * (a - 34) ** 2, 17, 1.28) * 0.62)
line(bell(32, 104 + 0.013 * (a - 34) ** 2, 14, 0.82) * 0.61)
line(bell(19 + 0.38 * (85 - y) + np.sin(0.2 * y), 68, 1.15, 15) * 0.61)
line(bell(4 + 0.14 * (y - 140), 143, 1.07, 8) * 0.54)
# Small mottled patches run across the cheeks and temples. Keep these
# irregularities in local face space during a blink or smile.
for i in range(25):
    cx, cy = noise.uniform(-70, 70), noise.uniform(70, 155)
    spread = np.exp(-((x - cx) ** 2 / noise.uniform(10, 70) + (y - cy) ** 2 / noise.uniform(10, 62)))
    dermis += spread[..., None] * noise.uniform(-0.055, 0.072, 3)
# Soft vestibules in the same tissue as the septum. Anchoring their
# gradient to the nasal wings eliminates tiny overlapping surface patches.
nostril = bell(10.1, 84.1 + (a - 10.1) * 0.23, 4.4, 1.54)
dermis *= (1 - 0.885 * nostril ** 0.63)[..., None]
detail -= 0.32 * nostril
finish_map[152:384, :206, 1] += 0.31 * nostril
dermis -= bell(17, 83, 3.4, 6.1)[..., None] * (0.14, 0.22, 0.23)
dermis -= bell(5, 136, 7, 14)[..., None] * (0.056, 0.091, 0.074)
dermis -= bell(17 + 0.43 * (86 - y), 62, 8.5, 14)[..., None] * (0.04, 0.082, 0.06)
dermis -= bell(26, 54, 4.1, 2.9)[..., None] * (0.21, 0.29, 0.24)
dermis += bell(51, 104, 12, 4)[..., None] * (0.058, 0.046, 0.055)
line(bell(37 + 0.33 * (52 - y), 44, 1.6, 11) * 0.51)

# Thin, translucent skin above the orbital rim. Break up the broad red
# cheek with small islands of pigmentation, finer towards the nose.
freckles = np.random.default_rng(4506)
flush = bell(52, 95, 24, 23) + bell(12, 95, 9, 10) * 0.59
undertone = np.sin(x * 0.19 + y * 0.22) * np.sin(0.49 * x - 0.07 * y) * 0.026
dermis += flush[..., None] * (0.061, 0.012, -0.012)
dermis += undertone[..., None] * (0.62, 0.87, 1)
dermis -= bell(41, 112, 17, 4)[..., None] * (0.062, 0.044, -0.018)
for i in range(92):
    cx = freckles.uniform(28, 76) * (-1 if i % 2 else 1)
    cy = freckles.uniform(83, 119 if abs(cx) > 55 else 110)
    size = freckles.uniform(0.46, 1.72)
    speck = np.exp(-((x - cx) ** 2 + (y - cy) ** 2 * 1.43) / size ** 2)
    dermis -= speck[..., None] * (0.063, 0.078, 0.091)
    detail += 0.016 * speck
for sign, bend in [(-1, 0.18), (1, 0.14)]:
    # Fine branching lines where the cheek meets the lower eyelid.
    for j in range(4):
        cx = 55 + j * 2
        cy = 117 - j * 1.6 - (a - cx) * (bend + j * 0.11) + 0.4 * np.cos(a * 0.8 + j)
        line(bell(cx, cy, 10, 0.63) * (x * sign > 0) * (0.42 - j * 0.047))
# The glabella bunches above the nose. Shallow, interrupted valleys
# and a displaced shoulder catch the key light from opposite sides.
for sign in (-1, 1):
    ca = 7.8 + (y - 146) * (0.11 + 0.06 * sign) + 0.65 * np.sin(0.28 * y + sign)
    ridge = bell(ca + 2.1, 145 - sign, 2.5, 9) * (x * sign > 0)
    line(bell(ca, 146, 0.92, 9) * (x * sign > 0) * 0.47)
    detail += 0.051 * ridge
    dermis += ridge[..., None] * (0.034, 0.029, 0.023)
    # Soften the under-eye bag into the malar fat pad. Offset the
    # folds on each side of the smile rather than mirror the two eyes.
    base = 108 + 0.53 * sign + 0.019 * (a - 37) ** 2 + 0.34 * np.cos(a * 0.56 + sign)
    line(bell(42, base - 1.61, 12, 0.75) * (x * sign > 0) * 0.35)
    # A muted oval sits under the brow, anchored to the same skin fold.
    brow_arc = 141.5 + 3.31 * np.sin(pi * (a - 12) / 46) - (a - 12) / 39
    undercoat = bell(31, brow_arc, 21, 3.23) * (x * sign > 0)
    dermis -= undercoat[..., None] * (0.16, 0.12, 0.09)
    detail += bell(40, base, 15, 1.46) * (x * sign > 0) * 0.071
    dermis += (bell(39, base + 3.2, 19, 2.46) * (x * sign > 0))[..., None] * (0.051, 0.042, 0.029)
finish_map[152:384, :206, 1] += 0.27 * pore - 0.038 * flush

# Continuous clustered streaks along the comb line of each swept lock.
v, u = np.mgrid[:216, :54]
streak = u + 0.85 * np.sin(v * 0.048 + u * 0.3) + 0.55 * np.sin(v * 0.071)
grays = 0.82 + 0.166 * np.sin(streak * 2.86) + 0.067 * np.cos(streak * 0.86) + 0.156 * np.cos(streak * 1.79)
pigment[152:368, 211:265] = grays[..., None]
height[152:368, 211:265] = (grays - 0.84) * 0.312
finish_map[152:368, 211:265, 1] = 0.659 + (0.84 - grays) * 0.14

# The father raises his palm to quiet the room. The palm is on the positive
# X side in bind space, with Z increasing from little finger to thumb.
jeongho_hands.dorsal_skin(pigment, height, finish_map)
edges = [-83, -90, -87, -79, -69]
ends = [-164, -171, -159, -137]
jeongho_hands.palmar_skin(
    pigment[160:360, 268:358], height[160:360, 268:358],
    finish_map[160:360, 268:358, 1], noise.normal(0, 0.022, (200, 90)), edges, ends,
)
# An unbroken corneal surface deforms with both Gaze and Eyes. Keep
# iris detail in the atlas, so the limbus slides behind the upper lid
# without a loose pupil floating over the sclera in profile.
v, u = np.mgrid[:44, :176]
x, y = (u - 87.5) / 4.75, (v - 21.5) / 3.1
r = np.hypot(x, y - 0.49)
theta = np.arctan2(y - 0.49, x)
# A scalloped collarette around the pupil, honey-coloured crypts and
# dark limbal band. The glint itself follows the light in patient-light.
theta += 0.026 * np.sin(4 * theta + 0.86 * r)
filaments = np.sin(41 * theta + 0.31 * r) + 0.57 * np.sin(29 * theta - 0.42 * r)
ruff = 3.52 + 0.22 * np.sin(16 * theta) + 0.15 * np.cos(7 * theta)
crypts = np.exp(-((r - ruff) / 0.49) ** 2) * (0.58 + 0.31 * np.cos(19 * theta))
iris = np.clip(0.34 + filaments * 0.142 + 0.12 * np.sin(11 * theta) + 0.39 * crypts, 0, 1)
stroma = (0.127, 0.072, 0.056) + iris[..., None] * (0.395, 0.274, 0.145)
# Light entering the top of the cornea warms the lower half of the iris.
caustic = np.clip((1.9 - y) * 0.182, 0, 1) * np.exp(-((r - 3.92) / 1.62) ** 2)
stroma += caustic[..., None] * (0.207, 0.135, 0.062)
pupil = np.clip((r - 2.16) * 2.42, 0, 1)
limbus = np.clip((5.78 - r) * 1.21, 0, 1)
pigment_eye = (0.041, 0.034, 0.047) + stroma * (pupil * limbus)[..., None]
white = np.clip((r - 5.93) * 1.27, 0, 1)[..., None]
vein = (np.cos(y * 6 + x * 0.53 + 0.93 * np.cos(x)) > 0.79) * np.clip((r - 8.7) / 6, 0, 1)
sclera = (0.889, 0.846, 0.78) - (0.36, 0.62, 0.57) * (np.abs(x / 15) ** 2.35 + vein * 0.19)[..., None]
pigment[386:430, :176] = white * sclera + (1 - white) * pigment_eye
finish_map[384:432, :176, 1] = 0.27
# Cross sections from chin to crown. Keeping the nose, jowls, philtrum
# and forehead continuous makes a moving side light read across the face.
sections = [
    (5, 7, 6, 76),
    (6, 13, 11, 76),
    (9, 22, 20, 76),
    (12, 32, 42, 61),
    (18, 43, 58, 48),
    (27, 57, 68, 36),
    (37, 67, 79, 23),
    (52, 74, 88, 15),
    (68, 76, 92, 12),
    (81, 79, 95, 9),
    (96, 84, 98, 7),
    (109, 87, 100, 6),
    (122, 88, 100, 5),
    (139, 89, 102, 4),
    (155, 90, 103, 2),
    (176, 91, 104, -2),
    (192, 87, 100, -4),
    (208, 81, 96, -7),
    (228, 67, 79, -8),
    (244, 45, 56, -8),
    (252, 16, 23, -8),
]


# A separate island around the nape prevents the nostrils, eyes and beard
# from repeating on the back of the skull. Keep neck folds broad and soft.
v, u = np.mgrid[:248, :44]
neck = pigment[160:408, 388:]
neck[:] = (0.94, 0.89, 0.865)
folds = np.exp(-((v - 34 + 0.019 * (u - 22) ** 2) / 2.7) ** 2)
folds += 0.59 * np.exp(-((v - 25 + 0.011 * (u - 22) ** 2) / 1.7) ** 2)
neck -= folds[..., None] * (0.047, 0.07, 0.069)
neck -= np.clip((v - 80 + 0.07 * (u - 22) ** 2) / 32, 0, 1)[..., None] * (0.16, 0.12, 0.108)
neck += noise.normal(0, 0.016, v.shape)[..., None]
# Carry the complexion around the jaw as it curves behind the ears.
h = np.clip((v - 3.5) / 0.94, 5, 219)
levels, widths = np.asarray(sections).T[:2]
edge_x = np.rint(np.interp(h, levels, widths)).astype(int) * np.where(u < 22, 1, -1)
edge_y = np.rint(h).astype(int)
# Clamped padded texels at the seam, then decorrelate individual pores.
wander = np.clip(7 - np.minimum(u, 43 - u), -4, 0)
edge_tone = dermis[2 + edge_y, 103 + edge_x + np.sign(edge_x) * wander]
neck += (edge_tone - neck) * np.clip((12 - np.minimum(u, 43 - u)) / 7, 0, 1)[..., None]
height[160:408, 388:] = noise.normal(0, 0.016, v.shape) - folds * 0.07
finish_map[160:408, 388:, 1] = 0.69
atlas = bpy.data.images.new("Dongho / woven wool, complexion and hair", width=n, height=n, alpha=False)
atlas.pixels.foreach_set(
    np.concatenate((np.clip(np.round(pigment * 63) / 63, 0, 1), np.ones((n, n, 1))), axis=2).astype("f").ravel()
)
fabric = material("DonghoTwill", 0, 1, atlas, np.round(height * 88) / 88)
mats.append(fabric)
custom_uv = {}
seams = {}
nape_uv = {}

# Reflectance is a separate, lower resolution atlas. Its last column
# contains constant swatches for small fittings and facial features.
smooth, ocular, titanium, satin = [(372 / n, y / n) for y in (182, 228, 276, 324)]
for uv, rough, metal in [(smooth, 0.61, 0), (ocular, 0.28, 0), (titanium, 0.24, 0.72), (satin, 0.46, 0)]:
    y = round(uv[1] * n)
    finish_map[y - 22 : y + 22, 360:384, 1:3] = (rough, metal)
orm = bpy.data.images.new("Dongho / surface response", width=n // 3, height=n // 3, alpha=False)
orm.colorspace_settings.name = "Non-Color"
orm.pixels.foreach_set((np.round(finish_map[1::3, 1::3] * 63) / 63).astype("f").ravel())
orm.pack()
nodes, links = fabric.node_tree.nodes, fabric.node_tree.links
response = nodes.new("ShaderNodeTexImage")
response.image = orm
channels = nodes.new("ShaderNodeSeparateColor")
links.new(response.outputs["Color"], channels.inputs[0])
for channel, control in [(1, "Roughness"), (2, "Metallic")]:
    links.new(channels.outputs[channel], nodes.get("Principled BSDF").inputs[control])

navy, cloth, ink, black = 0x223041, 0x37434C, 0x20252C, 0x121619
gold, brass, silver, bandage = 0xF4BB54, 0xB1874D, 0xC7C9BF, 0xEEE5CA
leather, butter, oak, pine = 0x5A3930, 0xC6935D, 0x87522F, 0x213941
scar, blush, crease, lip = 0x884233, 0xBF795B, 0x955F46, 0x9F5645
salt, pewter, brown = 0xACAEA4, 0x76766D, 0x302627
yellow = 0xFFBE14

# All local offsets are in the bind space used by walker(). Bone indices
# are stable even if glTF changes joint order: runtime maps by bone name.
joints = [("Pelvis", -1, 0, 890, 0), ("Torso", 0, 0, 950, 0), ("Head", 1, 0, 1511, 25)]
for s, label in [(-1, "A"), (1, "B")]:
    i = len(joints)
    joints.extend(
        [
            ("Thigh" + label, 0, 97 * s, 890, 0),
            ("Shin" + label, i, 97 * s, 466, 0),
            ("Foot" + label, i + 1, 97 * s, 54, 0),
            ("Arm" + label, 1, 203 * s, 1385, 0),
            ("Sleeve" + label, i + 3, 203 * s, 1084, 0),
        ]
    )
joints.extend(
    [
        ("WristA", 7, -203, 839, 0),
        ("WristB", 12, 203, 839, 0),
        ("Eyes", 2, 0, 1633, 25),
        ("Lips", 2, 0, 1566, 25),
        ("Brows", 2, 0, 1656, 25),
        ("Gaze", 15, 0, 1633, 25),
        ("Jaw", 2, 0, 1604, 25),
        ("BrowB", 2, 0, 1656, 25),
        ("CheekA", 2, -44, 1604, 25),
        ("CheekB", 2, 44, 1604, 25),
        ("CornerA", 2, -26, 1567, 25),
        ("CornerB", 2, 26, 1567, 25),
    ]
)

# The left hand rests against a flat window in bind space. Keep the
# wrist behind the heels of the palm so the padded sleeve has clearance.
def ramp(x, a, b):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def palm_surface(x, y, z):
    thumb = ramp(z + 0.4 * x, 42, 55) * ramp(-y, 18, 70) * (1 - ramp(-y, 97, 124))
    heel = max(0, min(-y, 62))
    x += 0.55 * (heel - 5 * max(0, 1 - abs(y + 62) / 20) ** 2) * (1 - thumb)
    x = min(x, 42) + 2.9 * tanh(max(0, x - 42) / 2.9)
    return x, y + 0.13 * heel * (1 - thumb), z + 19 * thumb * ramp(-y, 20, 88)


digits = ("Index", "Middle", "Ring", "Little", "Thumb")
knuckles = len(joints)
tips = {}
for j, finger in enumerate(digits):
    if j == 4:
        path = [(16, -38, 43), (25, -58, 49), (32, -71, 51), (34, -99, 55)]
    else:
        root = (edges[j] + edges[j + 1]) * 0.5
        path = [(1.1, root + (ends[j] - root) * f, 32 - 20 * j + (1.6 - j) * f * 6)
                for f in (0, 0.417, 0.688, 1)]
    parent = 13
    for k, pos in enumerate(path):
        x, y, z = palm_surface(*pos)
        if k == 3:
            tips[parent] = (-203 + x, 839 + y, z)
        else:
            joints.append((finger + ("", "Mid", "Tip")[k], parent, -203 + x, 839 + y, z))
            parent = len(joints) - 1

bones = bpy.data.armatures.new("PassengerRig")
rig = bpy.data.objects.new("DonghoRig", bones)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for i, (name, parent, x, y, z) in enumerate(joints):
    b = bones.edit_bones.new(name)
    b.head = V((x, -z, y)) * 0.001
    end = next((j[2:] for j in joints[i + 1 :] if j[1] == i), None)
    if i in tips:
        end = tips[i]
    elif i == 13:
        end = joints[knuckles + 3][2:]
    elif i == 2 or end is None:
        end = (x, y + (105 if i == 2 else -47), z + (132 if name.startswith("Foot") else 0))
    b.tail = V((end[0], -end[2], end[1])) * 0.001
    if parent >= 0:
        b.parent = bones.edit_bones[joints[parent][0]]
bpy.ops.object.mode_set(mode="OBJECT")
groups = []
expression = {}


def expression_weights(start):
    # The same band of tissue spans the lip seam and the underlying
    # cheek. Apply the two extra weights in bind space, including the
    # dark mouth lining. Neither the teeth nor glasses are part of it.
    if not elder:
        return
    for i in range(start, len(groups)):
        x, neg_z, y = verts[i]
        y -= 1511
        if y < 28 or y > 115 or -neg_z < 72:
            continue
        side = int(x > 0)
        a = abs(x)
        corner = exp(-(((a - 25.3) / 14.6) ** 2) - ((y - 56) / 13.8) ** 2)
        cheek = exp(-(((a - 44) / 22) ** 2) - ((y - 91) / 19) ** 2)
        cheek *= min(1, (115 - y) / 10)
        if cheek + corner > 0.018:
            expression[i] = (side, cheek * 0.83, corner * 0.8)


def assign(joint, origin=None, seam=None, soft=False, swatch=smooth):
    # Seam returns the influence carried by the adjacent limb.
    dx, dy, dz = joints[origin if origin is not None else joint][2:]
    for i in range(len(groups), len(verts)):
        x, ny, y = verts[i]
        verts[i] = (x + dx, ny - dz, y + dy)
        uvs[i] = custom_uv.pop(
            i,
            swatch
            if soft
            else (
                min(188, max(4, 96 + (x - ny * 0.37) * 0.27)) / n,
                min(140, max(4, 70 + (y - ny * 0.31) * 0.185)) / n,
            ),
        )
        if seam:
            neighbor, weight = seam(x, y, -ny)
            weight = max(0, min(1, weight))
        else:
            neighbor, weight = 0, 0
        groups.append((joint, neighbor, weight))


def finish(name):
    raw = colors.copy()
    bake(name)
    child = bpy.data.objects[name]
    child.parent = rig
    # Split nape and hand UVs on the loops only. Both sides keep
    # shared normals and weights as the head turns.
    stamp = child.data.uv_layers["Stamp"].data
    for poly in child.data.polygons:
        if poly.vertices[0] in nape_uv and all(i in nape_uv for i in poly.vertices):
            for loop in poly.loop_indices:
                stamp[loop].uv = nape_uv[child.data.loops[loop].vertex_index]
    nape_uv.clear()
    # Thin layers at the glasses and eyelids must remain translucent to
    # indirect light. Temper short-range occlusion on face details only.
    dye = child.data.color_attributes["Patina"]
    for i, (joint, _, _) in enumerate(groups):
        if joint in [2, 15, 16, 17, 18, 19, 20]:
            original = raw[i]
            baked = dye.data[i].color
            ao = 0.56 if joint == 2 else 0.32
            dye.data[i].color = tuple((1 - ao) * original[k] + ao * baked[k] for k in range(3)) + (1,)
    # The lash line follows the eyes while the outside of the socket
    # stays with the skull. Blend shading across those skinning islands.
    if seams:
        normals = [(0, 0, 0)] * len(child.data.vertices)
        for i, (target, falloff) in seams.items():
            normals[i] = tuple(child.data.vertices[i].normal.lerp(target, falloff).normalized())
        child.data.normals_split_custom_set_from_vertices(normals)
        seams.clear()
    buckets = [{} for j in joints]
    for i, (joint, adj, k) in enumerate(groups):
        side, cheek, corner = expression.get(i, (0, 0, 0))
        skin_weight = 1 - cheek - corner
        for index, weight in [
            (joint, (1 - k) * skin_weight), (adj, k * skin_weight),
            (21 + side, cheek), (23 + side, corner),
        ]:
            if weight >= 0.0001:
                buckets[index].setdefault(round(weight, 4), []).append(i)
    expression.clear()
    for j, (name, *_) in enumerate(joints):
        layer = child.vertex_groups.new(name=name)
        for k, indices in buckets[j].items():
            layer.add(indices, k, "REPLACE")
    mod = child.modifiers.new("Passenger", "ARMATURE")
    mod.object = rig
    groups.clear()


def signed(x, q):
    return copysign(abs(x) ** q, x)


def loft(c, rows, n=24, ripple=0, q=1, sculpt=None):
    rings = []
    for i, (y, a, b, *center) in enumerate(rows):
        z, x = (center + [0, 0])[:2]
        ring = []
        for j in range(n):
            t = tau * j / n
            crease = 0.58 * sin(t * 5 + i * 0.85) + 0.35 * cos(9 * t - i * 0.58) + 0.3 * cos(3 * t + i * 0.65)
            stretch = ripple * crease
            p = V(
                (
                    x + signed(sin(t), q) * (a + stretch),
                    y + ripple * 1.7 * cos(2 * t + i * 0.56),
                    z + signed(cos(t), q) * (b + stretch),
                )
            )
            k = 1 + 0.029 * stretch
            if sculpt:
                p, k = sculpt(p, t, i)
            ring.append(point(p, c, shade=k))
        rings.append(ring + [ring[0]])
    skin(rings, 0)


def oval(c, x, y, z, a, h, b, n=12, rows=8):
    loft(
        c,
        [
            (y + h * cos(t), a * sin(t), b * sin(t), z, x)
            for t in [pi * (0.986 - 0.972 * i / rows) for i in range(rows + 1)]
        ],
        n,
    )


def cord(c, path, r, width=X, n=6, ry=None):
    arc(path, r, c, sides=n, width=width, ry=ry)


def patch(c, x, y, z, w, h, d, r=4):
    side = 1 if z >= 0 else -1
    panel((x, y, z), (w, h, d), c, 0, min(5, d * 0.31), r, Z * side, X * side, 3)


def blend(c, d, u):
    return sum(round(((c >> k) & 255) * (1 - u) + ((d >> k) & 255) * u) << k for k in (0, 8, 16))


def profile(y):
    i = 1
    while y > sections[i][0] and i < len(sections) - 1:
        i += 1
    a, b = sections[i - 1], sections[i]
    prev, after = sections[max(0, i - 2)], sections[min(len(sections) - 1, i + 1)]
    w = b[0] - a[0]
    f = (y - a[0]) / w
    return [
        a[j]
        + (b[j] - a[j]) * f * f * (3 - 2 * f)
        + w * f * (1 - f) * ((1 - f) * (b[j] - prev[j]) / (b[0] - prev[0]) - f * (after[j] - a[j]) / (after[0] - a[0]))
        for j in (1, 2, 3)
    ]


def shape(x, y):
    a = abs(x)

    def zone(cx, cy, w, h):
        return exp(-(((a - cx) / w) ** 2) - ((y - cy) / h) ** 2)

    orbit = zone(34, 122, 22, 11)
    cheek = zone(54, 97, 24, 17)
    furrow = zone(18 + 0.39 * (85 - y), 67, 3.9, 19)
    z = 9.1 * cheek - 7.31 * orbit + 3.62 * zone(30, 139, 33, 9) + 2.8 * zone(0, 149, 17, 16)
    # Radix, septum, alar lobules and philtrum.
    z += 15.8 * zone(0, 108, 10.7, 31) + 18.9 * zone(0, 93, 11.8, 11.7)
    z += (
        11.8 * zone(13, 88, 6.2, 6.51)
        + 5.2 * zone(0, 83, 4.3, 6)
        - 1.8 * zone(9.8, 84, 5.5, 2.4)
        - 2.4 * zone(20, 87, 3.7, 5.8)
    )
    z += 4.1 * zone(0, 64, 24, 13) + 1.6 * zone(5, 72, 3, 9) - 1.5 * zone(0, 72, 3, 6) - 2.1 * furrow
    z += 4.5 * zone(0, 26, 21, 9) - 2.3 * zone(0, 43, 16, 3) - 3.6 * zone(0, 54, 19, 5)
    z += 1.15 * zone(33, 112, 18, 4.9) - 0.46 * zone(33, 107, 17, 3.4)
    z += 3.1 * zone(54, 57, 17, 25) - 7.4 * zone(69, 72, 14, 19)
    z += 2.2 * zone(38, 55, 9, 15) - 1.5 * zone(26, 49, 4, 7)
    if elder:
        # A shallow fold under the cheek changes direction as it falls
        # towards the corner of the mouth. Do not mirror its depth.
        axis = 20.6 + 0.36 * (85 - y) - 0.005 * (y - 66) ** 2
        z += 1.72 * zone(axis + 5.4, 74, 5.8, 14.4) - 0.57 * zone(axis, 67, 2.4, 14)
        z -= 0.64 * zone(11, 84.7 + 0.31 * (a - 11), 5.1, 1.9)
        z += 0.79 * zone(14, 88.4, 3.4, 3.95) + 0.71 * zone(6, 76.7, 2.9, 4.3)
        z += 0.72 * zone(45, 111, 15, 2.9) - 0.54 * zone(40, 105, 18, 2)
        z += 0.36 * sin(0.077 * x) * zone(23, 67, 29, 23)
    # A hint of natural asymmetry between the temples.
    z += sin(x * 0.034) * zone(48, 109, 25, 36)
    return z, 1 + 0.058 * cheek - 0.106 * orbit - 0.105 * furrow - 0.09 * zone(65, 143, 21, 33)


def surface(x, y):
    w, d, off = profile(y)
    f = sqrt(max(0, 1 - abs(x / w) ** (2 / 0.88)))
    return off + d * f ** 0.88 + shape(x, y)[0] * f


def face_mesh():
    first = len(groups)
    rings = []
    segments = 100 if elder else 52
    for y in (
        [5, 6]
        + list(range(9, 78, 3 if elder else 8))
        + list(range(78, 100, 1 if elder else 3))
        + list(range(100, 143, 2 if elder else 3))
        + list(range(143, 200, 5 if elder else 9))
        + [205, 214, 226, 238, 248, 252]
    ):
        w, d, off = profile(y)
        row = []
        # Densest topology at the front, with a broad low-poly neck seam.
        for j in range(segments + 20):
            t = -pi / 2 + (j * pi / segments if j <= segments else pi + (j - segments) * pi / 20)
            # Spend the front arc on the nasal bridge and the nostrils.
            # A nearly uniform X step avoids a flat polygon across the septum.
            x = w * sin(t) if j <= segments else w * signed(sin(t), 0.88)
            if 0 < j < segments:
                t = asin(signed(sin(t), 1 / 0.88))
            relief, light = shape(x, y)
            z = off + d * signed(cos(t), 0.88) + max(0, cos(t)) * relief
            if y > 175:
                taper = 1 - 0.086 * min(1, (y - 175) / 27)
                x *= taper
                z *= taper
            c = flesh
            if elder and y > 155:
                # Receding silver roots under the cut edge.
                line = 187 - 28 * abs(sin(t)) ** 2 + 5.4 * sin(t * 3)
                shadow = max(0, min(1, (y - line + 3.1 * cos(t * 29)) / 13))
                c = blend(c, 0x6B5B51, shadow * 0.53)
            if y > 199 and z < 44 or y > 120 and z < -54:
                c = pewter if elder else brown
            if j > segments:
                light = 0.96 + 0.035 * cos(t * 2)
            v = point((x, y, z), c, shade=light)
            if j == 0 or j >= segments:
                step = j - segments if j else 20
                nape_uv[v] = ((392 + 1.77 * step) / n, (164 + y * 0.94) / n)
            custom_uv[v] = ((103.5 + x) / n, (154.5 + min(219, y)) / n)
            row.append(v)
        rings.append(row + [row[0]])
    skin(rings, 0)
    # Feather jaw movement under the corners of the mouth.
    assign(2, seam=lambda x, y, z: (19, min((56 - y) / 8, (z - 32) / 43)), soft=True)
    if elder:
        # Lift the skin beneath each brow with its hairs. Fall off into
        # the forehead and bridge so the two sides can move independently.
        for i in range(first, len(groups)):
            x, nz, y = verts[i]
            weight = brow_pull(x, y - 1511)
            if weight > 0.01 and nz < -83:
                groups[i] = (2, 17 if x < 0 else 20, weight)
    expression_weights(first)


def brow_pull(x, y):
    a = abs(x)
    arch = 141.5 + 3.6 * sin(pi * (a - 12) / 46)
    return 0.94 * ramp(a, 3, 15) * ramp(a, 73, 54) * ramp(abs(y - arch), 20, 3)


def complexion(p, shade=1, tint=None, soften=0):
    i = point(p, tint or flesh, shade=shade)
    if soften > 0:
        x, y = p[0], p[1]
        normal = V(
            (surface(x - 0.62, y) - surface(x + 0.62, y), -1.24, surface(x, y - 0.62) - surface(x, y + 0.62))
        ).normalized()
        seams[i] = (normal, min(1, soften))
    custom_uv[i] = ((103.5 + p[0]) / n, (154.5 + p[1]) / n)
    return i


def eye(s):
    cx = 34 * s
    half = 15.6 if elder else 15.2

    def edge(u, v):
        # Medial corner tapers down. The peak of the upper lid is
        # slightly nasal, while the lower lid rises at the outer edge.
        q = max(0, 1 - u * u)
        x = cx + half * u * s
        aperture = (4.59 - 1.19 * u if v > 0 else 3.50 + 0.91 * u) * q ** 0.88
        y = 122 + 0.24 * s + (1.08 if elder else 1.51) * u + aperture * v
        if elder:
            # Upper lid droops towards the outer canthus. A shallow notch
            # below the medial corner leaves room for the lacrimal papilla.
            y -= 0.72 * exp(-((u + 0.82) / 0.18) ** 2)
            y += (0.32 * s - 0.66 * u - 0.08) * max(0, v) * q
            y += (0.27 + 0.49 * u) * max(0, -v) * q
            y -= 0.93 * ramp(u, 0.31, 1)
        z = surface(x, 122) + 1.71 + 3.59 * q - 0.63 * v * v * q
        return V((x, y, z))

    steps = 24 if elder else 18
    rows = []
    for k in range(9):
        v = k * 0.25 - 1
        row = []
        for j in range(steps + 1):
            u = 2 * j / steps - 1
            p = edge(u, v)
            ambient = 0.92 - 0.47 * max(0, v) ** 2 - 0.071 * v * v - 0.2 * abs(u) ** 2
            if elder:
                ambient *= 1 - 0.23 * ramp(v, 0.07, 0.89) - 0.12 * abs(u) ** 2
            i = point(p, 0xFAF7F0, shade=ambient)
            custom_uv[i] = ((88 + (p.x - cx + 0.39 * s) * 4.75) / n, (408 + (p.y - 122) * 3.1) / n)
            row.append(i)
        rows.append(row[::s])
        # Both the canthi and the upper and lower boundaries are held
        # by Eyes. A lateral glance can never pull the whites through
        # the margins, even in the middle of a blink.
        follow = 1 - abs(v) ** 1.42
        assign(15, 2, seam=lambda x, y, z: (18, follow * min(1, (14.9 - abs(x - cx)) / 8.1)), soft=True)
    skin(rows, 0, False)

    for sign in [-1, 1]:
        rows = []
        bands = [0, 0.045, 0.106, 0.22, 0.34, 0.44, 0.505, 0.56, 0.624, 0.74, 0.89, 1]
        for v in bands:
            row = []
            for j in range(steps + 1):
                u = 2 * j / steps - 1
                p = edge(u, sign)
                arch = 1 - u * u
                p.y += sign * v * (4.8 + (7.05 if sign > 0 else 4.65) * arch)
                p.x += s * (u + 0.34) * 2.63 * v
                # Epicanthic fold, lid margin and tear trough. The outside
                # edge sinks below the cheek with the same texture as the face.
                meet = surface(p.x, p.y)
                groove = exp(-(((v - 0.53) / 0.074) ** 2)) * arch if sign == 1 else 0
                roll = (1.7 if sign > 0 else 0.87) * sin(v * pi) ** 1.57
                p.z = meet + (p.z - meet) * (1 - v) ** 1.92 + roll + 0.45 - 1.05 * v * v - 0.38 * groove
                if elder:
                    # Match the globe exactly on the first ring, then roll
                    # out to the margin, palpebral fold and orbital rim.
                    p.z -= 0.45 * (1 - ramp(v, 0, 0.07))
                    if sign > 0:
                        p.z += arch * (0.66 * exp(-((v - 0.24) / 0.19) ** 2) - 0.22 * groove) * ramp(v, 0, 0.12)
                    else:
                        roll = exp(-((v - 0.31) / 0.19) ** 2) * ramp(v, 0, 0.09)
                        groove = exp(-((v - 0.59) / 0.093) ** 2) * arch
                        p.z += 0.56 * roll * arch - 0.18 * groove
                elif v == 0:
                    p.y -= sign * arch * 0.16
                depth = 1 - 0.27 * groove - 0.24 * max(0, 1 - 4.4 * v)
                if elder:
                    depth *= 1 - (0.15 if sign > 0 else 0.06) * groove
                    tint = blend(0xBE6E51, flesh, min(1, 0.23 + 2.68 * v))
                else:
                    tint = blend(0xB86C5A, flesh, min(1, 0.31 + 2.8 * v))
                row.append(complexion(p, depth, tint, (v - 0.44) / 0.41))
            rows.append(row[:: s * sign])
            # Hold the shared margin to the cornea even in a full blink.
            # The outer rings inherit the brow's lift or the cheek's rest.
            if not elder:
                assign(15, 2, seam=lambda x, y, z: (2, (abs(y - 122) - 5.11) / 5.94), soft=True)
            elif sign > 0 and v >= 0.74:
                lift = ramp(v, 0.67, 0.91)
                assign(2, seam=lambda x, y, z: (17 if s < 0 else 20, lift * brow_pull(x, y)), soft=True)
            else:
                assign(15, 2, seam=lambda x, y, z: (2, ramp(v, 0.045, 0.84)), soft=True)
        skin(rows, 0, False)

        # Taper the lashes into the outer corner. Thin copper waterline
        # catches a small highlight on the lower lid.
        rows = []
        for j in range(steps + 1):
            u = 2 * j / steps - 1
            centre = edge(u, sign)
            centre.z += 1.36 if sign > 0 else 0.79
            if elder:
                centre.y += 0.17 * sign
                if sign < 0:
                    centre.z += 0.19
            r = (0.77 if sign > 0 else 0.35) * (0.08 + (1 - u * u) ** 0.58 * (0.83 + 0.39 * u))
            row = []
            for t in (-1, 0, 1):
                c = 0x36231C if sign > 0 else 0xB57468
                light = 0.97 + 0.23 * t
                if elder and sign < 0:
                    c = (0x914E47, 0xC89578, 0xF1CAAC)[t + 1]
                    # The meniscus remains dark at the corners. Two broken
                    # highlights in the pooled film beneath the iris.
                    bead = exp(-((u + 0.23) / 0.18) ** 2) + 0.54 * exp(-((u - 0.41) / 0.09) ** 2)
                    light = 0.56 + 0.073 * t + 0.56 * bead
                row.append(point(centre + V((0, t * r, -abs(t) * r * 0.62)), c, shade=light))
            rows.append(row[::-s])
        skin(rows, 0, False)
        first = len(groups)
        assign(15, 2, soft=True, swatch=ocular if sign < 0 else satin)
        if sign > 0:
            # Hold the outer rim against the head as the aperture closes.
            # A dark, curved lash line remains when the lids meet.
            for j in range(steps + 1):
                u = 2 * j / steps - 1
                for layer in range(3):
                    k = (0.132 * layer + 0.25 * u * u) * (1 - u * u) ** 0.27
                    groups[first + j * 3 + layer] = (15, 2, k)
            if elder:
                lashes(s, edge)
    tear = edge(-0.914, 0)
    oval(0xAD6259, tear.x, tear.y, tear.z + 0.1, 1.28, 0.67, 0.54, 7, 4)
    assign(15, 2, soft=True, swatch=ocular)

    # Independent brow weights allow one temple to lift first. The strands
    # follow the supraorbital arch and taper near the temporal bone.
    if elder:
        brow(s)
        return
    for j in range(12):
        rows = []
        start = (j * 7 % 12) / 118
        for i in range(13):
            t = i / 12
            end = 0.99 + 0.044 * sin(3.86 * j)
            f = start + t * (end - start)
            width = (0.21 + 0.79 * sin(pi * t ** 0.72) ** 0.65) * (1 - 0.56 * t ** 4)
            x = s * (12.2 + 46.8 * f + 0.89 * sin(j * 5.6))
            y = 141.9 + (j - 5.5) * 0.51 * width + 3.3 * sin(pi * f) - f * 2.73
            y += 0.23 * sin(j * 2.6 + i * 0.47) + (1 - f) * 0.57 * s
            tint = blend(0x362524, 0x765646, (j % 5) ** 2 / 26)
            row = []
            for w in (-1, 0, 1):
                height = y + w * 0.84 * width
                depth = 1.97 - 0.4 * w * w
                row.append(point((x, height, surface(x, height) + depth), tint))
            rows.append(row[::-s])
        skin(rows, 0, False)
    assign(17 if s < 0 else 20, 2, soft=True)


def lashes(side, edge):
    # Short, tapered bundles curve away from the lid. Root and tip share
    # the closing arc of the upper lash line with a little more tip lift.
    rand = np.random.default_rng(361 + side).uniform
    for j in range(36):
        u = -0.79 + 1.7 * (j + rand(0, 0.95)) / 36
        root = edge(u, 1)
        size = (1 - u * u) ** 0.41
        dx = (0.78 + 0.97 * u + rand(-0.72, 0.71)) * side
        dy = size * rand(0.33, 1.32)
        dz = size * rand(1.71, 3.21)
        tint = blend(0x33211D, 0x896455, rand(0, 0.47))
        first = len(groups)
        rows = []
        for t in (0, 0.55, 1):
            centre = root + V((t * dx, 0.29 + dy * t ** 2, 0.94 + dz * t))
            w = (0.296 - 0.251 * t) * size
            rows.append([point(centre + V((s * w, -0.13 * s * w, 0)), tint) for s in (-1, 1)])
        skin(rows, 0, False)
        assign(15, 2, soft=True, swatch=satin)
        for i in range(first, len(groups)):
            groups[i] = (15, 2, 0.089 + 0.049 * ((i - first) // 2))


def brow(side):
    # Follicles at the inner corner rise first. The outer hairs follow
    # the arch and turn down over the temple. Give each side its own whorl.
    rand = np.random.default_rng(347 + side).uniform
    # A fine undercoat avoids a broken silhouette when individual hairs
    # are smaller than a pixel. Fade into the skin along the outer rows.
    roots = []
    for j in range(27):
        f = j / 26
        x = side * (12.0 + 46.2 * f)
        mid = 141.6 + 3.63 * sin(pi * f) - 1.46 * f + side * (0.83 - 1.3 * f)
        w = (1 - f ** 3) ** 0.64 * (0.14 + 0.86 * min(1, f * 15) ** 0.45)
        row = []
        for t in (-1, -0.61, 0, 0.61, 1):
            y = mid + t * 3.36 * w + 0.23 * sin(j * 2.4 + side)
            dye = blend(0x463834, 0xB67F63, abs(t) ** 2.16)
            row.append(point((x, y, surface(x, y) + 0.63 - 0.65 * t * t), dye))
        roots.append(row[::-side])
    skin(roots, 0, False)
    for j in range(105):
        f = (j + rand(0.1, 0.9)) / 119
        root = 12.9 + 41.8 * f
        rise = (1 - f) ** 4
        mid = 141.6 + 3.82 * sin(pi * f) - 1.24 * f + side * (0.83 - 1.3 * f)
        y = mid + rand(-2.94, 2.32) * (1 - 0.71 * f ** 3) - 1.17 * rise
        dx = (1 - rise * 0.78) * rand(5.3, 10.71) * (1 - 0.52 * f ** 3)
        dy = rand(-1.11, 1.02) + (mid - y) * 0.67 + 3.5 * rise - 3.1 * f ** 2
        ridge = rand(0.89, 1.37)
        half = rand(0.119, 0.236) * (1 - 0.37 * f ** 2)
        color = blend(0x2D231D, 0xA89886, rand(0, 0.82) ** 2)
        if j % 13 == 1:
            color = 0x938675
        rows = []
        for k in range(5):
            t = k / 4
            x = side * (root + dx * t)
            h = y + dy * t + 0.92 * sin(pi * t)
            width = half * (0.12 + 0.88 * (1 - t * t))
            row = []
            for v in (-1, 1):
                a = x - side * width * v * dy / max(2, dx)
                b = h + width * v
                depth = 0.18 + ridge * sin(pi * t * 0.69) + 0.44 * t
                row.append(point((a, b, surface(a, b) + depth), color, shade=0.72 + 0.32 * t))
            rows.append(row[::-side])
        skin(rows, 0, False)
    assign(17 if side < 0 else 20, 2, soft=True)


def lips():
    # Hinged oral cavity. Upper incisors are rigid to the upper lip, so
    # closing the lips hides the teeth instead of squashing them into a line.
    first = len(groups)
    span = 25.8

    def rim(x):
        u = x / span
        return 55.5 + 0.33 * exp(-(((abs(u) - 0.35) / 0.24) ** 2)) + 0.84 * u * u + 0.45 * u

    def relax(x):
        # Keep the corners joined during both lip rounding and jaw descent.
        f = max(0, min(1, (abs(x) - 9.7) / (span - 9.7)))
        return f ** 1.26 * (2.26 - 1.26 * f)

    def interior(x, layer):
        return surface(x, 55) + 0.32 + (layer - 0.32) * (1 - (x / span) ** 2)

    rows = []
    for v, tint in [(0, 0x351A16), (0.14, 0x441D1A), (0.53, 0x301311), (0.89, 0x75382F), (1, 0x50251C)]:
        row = []
        for j in range(33):
            x = span * 0.952 * (1 - j / 16)
            y = rim(x) + 0.71 - 1.89 * v
            row.append(point((x, y, interior(x, 2.56 + 0.53 * abs(1 - v * 2))), tint))
        rows.append(row)
    skin(rows, 0, False)
    assign(16, 2, seam=lambda x, y, z: (19, (1 - relax(x)) * (rim(x) + 0.71 - y) / 1.89), soft=True)

    expression_weights(first)
    # The three upper teeth on each side vary in width, length and shade.
    for side in [-1, 1]:
        for left, right, h in [(0.02, 7.64, 2.28), (7.71, 13.86, 1.91), (13.90, 18.2, 1.76)]:
            rows = []
            for v in (0, 0.18, 0.48, 1):
                row = []
                for t in (0, 0.083, 0.39, 0.61, 0.91, 1):
                    edge = abs(1 - t * 2)
                    x = side * (left + t * (right - left))
                    y = rim(x) + 0.83 - h * (1 - 0.57 * relax(x)) * (1 - v) + edge ** 4 * 0.32
                    z = interior(x, 3.67 - 0.24 * edge ** 3 - 0.26 * (1 - v) ** 5)
                    tone = 0.72 + 0.33 * sin(pi * v) - 0.15 * edge ** 4 - 0.41 * relax(x)
                    row.append(point((x, y, z), 0xEBDBC9, shade=tone))
                rows.append(row[::side])
            skin(rows, 0, False)
    assign(16, 2, soft=True, swatch=satin)

    first = len(groups)
    for upper in (True, False):
        rows = []
        for v in [0, 0.12, 0.21, 0.33, 0.46, 0.61, 0.74, 0.84, 0.93, 1]:
            row = []
            for j in range(37):
                u = j / 18 - 1
                x = span * u
                width = (1 - u * u) ** 0.87
                y = rim(x)
                if upper:
                    y += width * (-0.55 + (6.94 - 0.62 * exp(-((u / 0.19) ** 2))) * v)
                    depth = 4.38 * (1 - v) + 2.04 * sin(pi * v)
                    tint = blend(0x99554E, flesh, v ** 1.32)
                else:
                    y += width * (0.42 - 8.27 * v)
                    depth = 4.14 * (1 - v) + 2.44 * sin(pi * v)
                    tint = blend(0xC3726B, flesh, v ** 1.69)
                lift = 0.41 - 1.22 * v + width * depth
                z = surface(x, y) + lift
                inner = 0.71 * exp(-((v / 0.12) ** 2))
                fade = 1 - 0.34 * relax(x) * (1 - v)
                row.append(complexion((x, y, z), (1 - inner) * fade, tint, (v - 0.54) / 0.36))
            rows.append(row if upper else row[::-1])
        skin(rows, 0, False)
        if upper:
            assign(16, 2, seam=lambda x, y, z: (2, (y - rim(x) - 1.25) / 4.95), soft=True)
        else:
            assign(19, 2, seam=lambda x, y, z: (16, relax(x)), soft=True)
    expression_weights(first)

def hair():
    if not elder:
        watch_cap()
        return

    # Trace locks in a disk, with +V toward the brow. Project polar angle t
    # and radius f onto the face sections, from crown (0) to hairline (1).
    # Keep fine hairs on their own stream so styling the locks doesn't
    # change the other passenger's cut.
    from math import acos, atan2, hypot

    rand = np.random.default_rng(66397).uniform
    centre = V((0, 149, -6))

    def scalp(t, f):
        front = max(0, cos(t))
        temple = exp(-((abs(t) - 0.68) / 0.281) ** 2)
        line = 118 + 32 * cos(t) + 45 * front ** 2 + 21.1 * temple + 2.63 * sin(t * 3)
        line += 23.4 * exp(-((abs(t) - 1.59) / 0.255) ** 2)
        line += 0.84 * sin(31 * t) + 1.39 * cos(13 * t + 0.45)
        a = f * acos((line - 149) / 105)
        y = 149 + 105 * cos(a)
        w, d, off = profile(min(252, y))
        mix = max(0, min(1, (y - 177) / 24))
        mix = mix ** 2 * (3 - 2 * mix)
        taper = 1 - 0.086 * max(0, min(1, (y - 175) / 27))
        roll = sqrt(max(0, 1 - ((y - 164) / 90) ** 2))
        w = w * taper * (1 - mix) + 89 * roll * mix
        d = d * taper * (1 - mix) + 103 * roll * mix
        off = off * (1 - mix) - 7.15 * mix
        x = w * signed(sin(t), 0.88 + 0.12 * mix)
        z = off + d * signed(cos(t), 0.88 + 0.12 * mix) + front * shape(x, y)[0]
        p = V((x, y, z))
        norm = (p - centre).normalized()
        # Depress the part and temple roots. Leave room above the crown
        # for flyaways to catch the backlight as the head turns.
        bank = exp(-((f * sin(t) - 0.16) / 0.52) ** 2 - ((f * cos(t) - 0.62) / 0.36) ** 2)
        height = 2.9 + bank * 2.6 + 0.53 * sin(11 * t - f * 4.5) * f
        height += front * (0.43 + 1.2 * sin(t * 4.55)) * f * f
        height *= min(1, max(-0.5, (0.996 - f) * 19))
        return p + norm * height, norm

    def strand(p, c, u, v, shade):
        index = point(p, c, shade=shade)
        custom_uv[index] = (u / n, (158 + 199 * v) / n)
        return index

    roots = []
    for i, f in enumerate([1.004, 0.984, 0.965] + [0.924 - 0.92 * k / 14 for k in range(15)]):
        row = []
        for j in range(80):
            t = tau * j / 80 - pi
            p, norm = scalp(t, f)
            slit = (sin(t) + 0.154 * cos(t)) * f + 0.23
            light = exp(-(slit / 0.048) ** 2) if f * cos(t) > -0.47 else 0
            dye = blend(0x605D59, 0xA78272, light)
            if i < 3:
                dye = blend(dye, 0xD09571, (1.0, 0.73, 0.28)[i])
            row.append(strand(p, dye, 218 + (j % 7) * 6, f, 1.22 - 0.32 * min(1, i * 0.5)))
        roots.append(row + [row[0]])
    skin(roots, 0, False)
    tip = strand(scalp(0, 0)[0], 0x605D59, 241, 0, 0.90)
    for a, b in zip(roots[-1], roots[-1][1:]):
        face([a, b, tip], 0)

    def lock(path, half, c, phase, broad, root=None):
        # Thin paired edges and a rounded central ridge. The UV follows
        # each lock, giving fine contrasting streaks without extra geometry.
        rows = []
        count = len(path) - 1
        x = 226 + (phase * 13) % 23
        for k, (pos, norm) in enumerate(path):
            f = k / count
            direction = path[min(count, k + 1)][0] - path[max(k - 1, 0)][0]
            across = direction.cross(norm).normalized()
            width = half * (0.014 + (1 - f ** 3.7) ** 1.67) * (0.54 + 0.46 * sin(f * pi))
            row = []
            for w in ((-1, 0, 1) if broad else (-1, 1)):
                p = pos + across * (w * width)
                p -= norm * (0.12 * width * w * w)
                shade = (0.82 + 0.18 * sin(pi * f)) * (1 - 0.052 * abs(w))
                dye = blend(c, root, max(0, 1 - f * 2.65)) if root is not None else c
                row.append(strand(p, dye, x + w * min(11, half * 2), f, shade))
            rows.append(row)
        skin(rows, 0, False)

    part = -0.41
    for side, span, count in ((1, 3.48, 69), (-1, 2.80, 50)):
        # The hair on the long side lifts away from the forehead, while
        # the short side follows the temple down to the ear.
        for i in range(count):
            fraction = (i + 0.5 + rng.uniform(-0.33, 0.33)) / count
            end = part + side * fraction * span
            x, z = sin(end), cos(end)
            v = 0.917 - 1.32 * fraction ** 0.91
            u = -0.23 - 0.154 * v + rng.uniform(-0.018, 0.018) + 0.011 * sin(29 * v)
            u += max(0, fraction - 0.65) ** 2
            fade = min(1, 1.2 - fraction)
            crest = exp(-((end - 0.12) / 0.97) ** 2)
            grey = rng.uniform(0.19, 0.367) + 0.231 * x * x
            ear = exp(-((abs(end) - 1.56) / 0.18) ** 2)
            for layer in range(3 if z > -0.42 else 2):
                broad = layer == 0
                rough = rand(0, 1)
                radius = (5.3 + rand(-1, 1)) if broad else rand(0.17, 0.48)
                end_f = rand(0.924, 1.026) + (0 if broad else 0.045) - 0.043 * ear
                lift = (1.87 if broad else 3.8) + 2.72 * crest + rand(-1.1, 0.88)
                tint = grey + (rough - 0.43) * (0.32 if broad else 0.91)
                c = blend(0x373533, 0xCCC8BE, max(0, min(1, tint)))
                path = []
                steps = 13 if z > 0 else 9
                for j in range(steps + 1):
                    f = j / steps
                    bend = sin(f * pi)
                    a = u + (x * end_f - u) * f
                    b = v + (z * end_f - v) * f
                    a += bend * (0.098 * side * fade + 0.014 * sin(i * 1.74 + f * 5.7))
                    b -= bend * (0.028 + 0.11 * fade - 0.023 * crest * side + 0.016 * sin(i * 2.1 + 6 * f))
                    if not broad:
                        phase = i + 3.52 * layer + f * 6
                        a += 0.013 * cos(phase)
                        b += 0.017 * sin(phase)
                    if z > 0.48:
                        # Let the tip follow the comb direction instead
                        # of cutting every wisp perpendicular to the brow.
                        a += side * (0.082 + 0.052 * sin(i * 3.29)) * f ** 4 * crest
                        b -= 0.018 * f ** 5 * crest
                    p, norm = scalp(atan2(a, b), hypot(a, b))
                    p += norm * (lift * bend ** 0.61 + (0.75 if broad else 1.64) - 1.16 * f ** 7 - 2 * (1 - f) ** 9)
                    path.append((p, norm))
                lock(path, radius, c, i * 3 + layer, broad)

    # A few longer locks lift at the part before falling across the brow.
    for i in range(54):
        path = []
        v = (i + rand(-0.38, 0.38)) / 54
        base = -0.48 + rand(-0.08, 0.04)
        dye = blend(0x484644, 0xC7C1B8, rand(0.17, 0.62))
        broad = i % 3 == 0
        for j in range(15):
            k = j / 14
            a = base + (0.63 + 0.73 * v) * k + 0.024 * sin(i + 5.1 * k)
            f = 0.943 + (0.103 + 0.045 * sin(i * 4.7)) * k - (0.068 + 0.26 * v) * sin(pi * k)
            f += 0.025 * sin(4.78 * i + k * pi)
            p, norm = scalp(a, f)
            lift = 0.26 + (5.36 + 3.92 * v + 1.95 * sin(i * 4.5)) * sin(pi * k) ** 0.75
            p += norm * (lift - 1.5 * (1 - k) ** 8)
            path.append((p, norm))
        lock(path, 2.22 if broad else rand(0.25, 0.61), dye, i, broad)

    # At the hairline short, lighter strands grow *up* from the forehead
    # and are swept back into the longer locks. Vary the lift and the
    # direction at the part to soften the border of the scalp mesh.
    fine = np.random.default_rng(1171).uniform
    for i in range(128):
        angle = -1.07 + (i + fine(0, 1)) * 2.21 / 128
        start = fine(1.002, 1.055)
        sweep = (1 if angle > part else -1) * fine(0.067, 0.28)
        hue = blend(0x49423C, 0xC9C2B7, fine(0.14, 0.79))
        path = []
        for j in range(7):
            k = j / 6
            p, norm = scalp(angle + sweep * k, start - 0.18 * k + 0.01 * sin(4.7 * k))
            p += norm * (0.34 + 3.45 * sin(pi * k) - 1.12 * (1 - k) ** 4)
            path.append((p, norm))
        lock(path, fine(0.14, 0.42), hue, i, False, root=0xCE9871)

    # Brushed ends meet the heavier hair along the back of the crown.
    for i in range(45):
        path = []
        end = pi + (i / 44 - 0.5) * 2.32
        for j in range(10):
            k = j / 9
            t = end + (pi + 0.28 - end) * (1 - k) ** 2 + 0.06 * sin(i * 2 + k * 4.88)
            f = 0.36 + k * (0.653 + 0.05 * sin(i * 5.3))
            p, norm = scalp((t + pi) % tau - pi, f)
            p += norm * (0.67 + (2.25 + 0.93 * cos(i)) * sin(pi * k) - 1.03 * (1 - k) ** 3)
            path.append((p, norm))
        lock(path, rand(0.21, 0.66), blend(0x615F58, 0xA7A498, rand(0.08, 0.4)), i, i % 4 == 0)

    # Trim the sideburns against the actual cheek profile, staying inside
    # the spectacle arms and stopping just below the middle of the ear.
    for s in (-1, 1):
        for i in range(27):
            path = []
            f = i / 26
            for j in range(9):
                k = j / 8
                z = 21 + 22 * f + 1.7 * sin(i + k * pi) - 1.6 * k + 27.7 * (1 - k) ** 3
                y = 172 - k * (58 + 10 * sin(f * pi) + 3.9 * sin(3 * i))
                w, d, off = profile(y)
                x = w * (1 - abs((z - off) / d) ** (2 / 0.88)) ** 0.44
                x += 1.58 + 0.83 * sin(i * 4.77) - 2.1 * (1 - k) ** 2 + 0.76 * sin(k * pi)
                p = V((s * x, y, z))
                path.append((p, (p - centre).normalized()))
            lock(path, 1.62 + 0.69 * sin(i * 0.67), blend(0x46423E, salt, rand(0.11, 0.81)), i, i % 2 == 0)


def watch_cap():
    def crown(t, f):
        front = (1 + cos(t)) * 0.5
        end = (
            2.04
            - 1.03 * front ** 1.84
            + 0.021 * sin(3 * t - 0.4)
            + 0.032 * sin(7 * t + 0.2)
            + 0.011 * cos(t * 5) * front ** 3
            + 0.021 * sin(t * 2) * front
            + 0.029 * sin(t * 13) * front
        )
        a = 0.016 + f * end
        depth = 1 + 0.01 * sin(7 * t + f * 4) * f
        breadth = 1 + 0.017 * cos(4 * t + f * 2) * f
        h = 138 + (121 + 4.4 * sin(t) * sin(a)) * cos(a)
        return V((101 * sin(a) * sin(t) * breadth, h, -9 + 128 * cos(t) * sin(a) * depth))

    rows = []
    for i in range(17):
        row = []
        for j in range(49):
            strand = point(crown(tau * j / 48, 1 - i / 16), brown, shade=0.87 + 0.11 * i / 16)
            custom_uv[strand] = ((219 + 38 * j / 48) / n, (158 + i * 12) / n)
            row.append(strand)
        rows.append(row)
    skin(rows, 0, False)
    # Keep the original passenger's root, tip and colour samples. The
    # dark cut under the cap uses the first two channels.
    samples = rng.uniform((0.009, 0.942, 0.11), (0.19, 1.025, 0.31), (12, 3))
    for j, (start, end, _) in enumerate(samples):
        t = tau * j / len(samples) + 0.008 * sin(14 * j)
        tint = 0x382D29
        strips = []
        # Reverse the fall of the hair at a single part on the right temple.
        side = 1 if ((t + 0.58) % tau) < pi else -1
        comb = (0.59 + 0.41 * cos(t) + 0.024 * sin(j * 0.84)) * side
        comb *= 1.07 if side == 1 else 0.42
        for k in range(11):
            v = k / 10
            a = t - (1 - v) * comb + 0.042 * sin(pi * v) * side + 0.014 * sin(2 * v * pi + 0.3 * j)
            width = (0.028 + 0.012 * sin(pi * v)) * (0.05 if k == 10 else 1 if k < 9 else 0.71)
            f = start + (end - start) * v
            strip = []
            for w in [-1, -0.19, 0.23, 1]:
                p = crown(a + width * w, f)
                normal = (p - V((0, 142, -8))).normalized()
                lift = (1.6 + 0.96 * cos(t)) * (1 - w * w) * (0.14 + 0.52 * sin(pi * v))
                p += normal * (0.77 + lift + 1.7 * sin(pi * v) * (0.7 + 0.30 * sin(t)))
                strand = point(p, tint, shade=1 - 0.07 * abs(w) - 0.09 * v)
                custom_uv[strand] = ((225 + (j * 17) % 26 + w * 9) / n, (159 + v * 198) / n)
                strip.append(strand)
            strips.append(strip[::-1])
        skin(strips, 0, False)

    # Knitted watch cap. The temple dressing remains below its rolled hem.
    cap = len(verts)
    loft(
        0xAB743C,
        [
            (152, 103, 123, -4),
            (177, 110, 125, -6),
            (212, 104, 120, -6),
            (243, 93, 99, -7),
            (267, 59, 68, -12),
            (280, 8, 16, -21),
        ],
        32,
        2,
    )
    loft(0xD39954, [(160, 107, 123, -1), (164, 117, 131, -1), (198, 114, 130, -3), (205, 109, 121, -4)], 36, 1)
    for j in range(82):
        a = tau * j / 82
        cord(
            0xBF803C,
            [
                (115 * sin(a), 163, 130 * cos(a) - 2),
                (116 * sin(a), 183, 131 * cos(a) - 2),
                (114 * sin(a), 199, 130 * cos(a) - 3),
            ],
            2.45,
            X,
            5,
        )
    for j in range(6):
        a = pi * j / 3
        cord(
            0x8F5830,
            [
                (x * sin(a), h, z * cos(a) + dz)
                for h, x, z, dz in [
                    (201, 108, 123, -6),
                    (213, 106, 121, -6),
                    (243, 94, 100, -7),
                    (267, 60, 69, -12),
                    (281, 8, 16, -21),
                ]
            ],
            2.51,
            X,
        )
    for i in range(cap, len(verts)):
        x, nz, y = verts[i]
        custom_uv[i] = ((96 + x * 0.67) / n, (y - 147) / n)
    patch(ink, -34, 181, 126, 44, 29, 10)
    # Small stitched twin-peak patch on the watch cap.
    cord(
        0xE7C190, [(-50, 174, 132), (-40, 189, 132), (-32, 175, 132), (-26, 184, 132), (-19, 174, 132)], 1.69, Z, 5
    )



def mask():
    # Use a single folded sheet held taut by the ear loops. The centre
    # tents over the nose while the pleats flatten at the welded seams.
    def fold(a, t, puff=0):
        u = abs(a)
        x = (88 - 9 * (1 - t) ** 3) * sin(1.32 * a)
        low = 9 + 33 * u ** 2
        high = 101 + 8 * exp(-((a / 0.19) ** 2)) - 14 * u ** 2
        y = low * (1 - t) + high * t + 1.2 * sin(3.7 * a) * sin(pi * t)
        z = 42 + (70 + 26 * t + 9 * sin(pi * t)) * cos(1.32 * a)
        z -= 12 * t ** 6 * (1 - exp(-((a / 0.18) ** 2)))
        z = max(z, surface(x, y) + 1.97)
        return V((x, y, z + puff * (1 - u ** 3)))

    rows = []
    sections = [(0, 0, 0.9), (0.055, 1, 1.01)]
    for t in [0.16, 0.34, 0.53, 0.72]:
        sections.extend([(t, -0.51, 0.67), (t + 0.018, 3.72, 0.82), (t + 0.053, 3.53, 1.09)])
    sections.extend([(0.888, 1, 0.95), (0.914, 1.26, 1), (0.933, 1.9, 0.95), (0.984, 1.95, 1), (1, 0, 0.79)])
    for t, puff, shade in sections:
        row = []
        for j in range(33):
            u = j / 16 - 1
            c = 0xD5E1DC if t > 0.9 or not t or abs(u) > 0.91 else 0xB2D3DA
            idx = point(fold(u, t, puff), c, shade=shade)
            custom_uv[idx] = ((96 + 85 * u) / n, (14 + 117 * t) / n)
            row.append(idx)
        rows.append(row)
    skin(rows, 0, False)
    for t in [0, 1]:
        cord(0xD8E8E2, [fold(i / 16, t, 0.8) for i in range(-16, 17)], 1.7, Y)
    for s in [-1, 1]:
        cord(0xC9DDD7, [fold(s, t) for t in [0, 0.2, 0.4, 0.6, 0.8, 1]], 2.1)
        cord(
            0xECE8CF,
            [
                fold(s, 0.89),
                (s * 94, 115, 29),
                (s * 96, 131, 13),
                (s * 101, 131, -9),
                (s * 96, 87, -8),
                (s * 93, 72, 19),
                fold(s, 0.09),
            ],
            1.83,
            X,
        )
    # Taped gauze wrapping the left temple. Keep a visible margin of
    # backing fabric under the horizontal strips.
    normal, axis = V((0.77, 0, 0.64)), V((0.64, 0, -0.77))
    panel((77, 137, 67), (48, 40, 11), 0xE1D2AB, bevel=2, normal=normal, u=axis)
    panel((81, 136, 70), (40, 35, 4), bandage, bevel=1, normal=normal, u=axis)
    for y in [123, 150]:
        panel((81, y, 71), (64, 8, 3), 0xCBBD9E, bevel=1, normal=normal, u=axis)


def ear(s):
    # A curled helix around the shell of the concha. The lobe projects
    # towards the chin, the top of the ear sweeps back under the glasses.
    rows = []
    for radius, lift, tint in [
        (0.015, 1.1, 0x92503D),
        (0.25, 0.39, 0xA95D4A),
        (0.39, 1.3, 0xB7715A),
        (0.51, 3.83, 0xD18F73),
        (0.62, 2.01, 0xCB7D60),
        (0.69, 1.28, 0xC17760),
        (0.77, 4.41, 0xD49476),
        (0.88, 5.24, 0xE0A483),
        (0.97, 3.36, 0xDA997A),
        (1, 0.53, 0xC17C5D),
        (0.95, -5.2, 0xA3634F),
        (0.61, -13, 0x875342),
    ]:
        row = []
        for j in range(27):
            t = j * tau / 26
            h = sin(t) * radius
            depth = cos(t) * radius
            y = 106 + 30.9 * h - 0.84 * depth
            z = 3.2 + depth * (16.4 + h * 4.21) - h * 5.7
            x = 92.9 + lift - 0.42 * (z - 3) + 1.04 * h
            x += 2.28 * exp(-(((depth + 0.2 * h) / 0.28) ** 2) - ((h - 0.39) / 0.34) ** 2)
            x -= 3.21 * exp(-(((depth - 0.53) / 0.24) ** 2) - ((h + 0.16) / 0.51) ** 2)
            row.append(point((s * x, y, z), tint))
        rows.append(row[::s])
    skin(rows, 0, False)
    oval(0xD38B6C, 92.6 * s, 99, 13.5, 3.7, 5.5, 3.8, 8, 5)


def head():
    face_mesh()
    for s in [-1, 1]:
        ear(s)
    hair()
    assign(2, soft=True)
    for s in [-1, 1]:
        eye(s)
    if elder:
        lips()
        # A rounded 56 × 39 mm frame. Wrap each rim toward the temple,
        # pitch the lower edge inwards and fit the lens to its inner bevel.
        from mathutils import Matrix

        def blank(s, t, r):
            x = 28.15 * signed(cos(t), 0.79) * r
            y = 19.80 * signed(sin(t), 0.86) * r
            y += 0.039 * x
            z = 122.5 - 0.178 * x + 0.082 * y - (x * x + y * y) / 261
            return V((s * (36.2 + x), 119 + y, z))

        # Lens vertices stay in head space for both Blender and WebGL.
        glass, facets, tex = [], [], []
        steps = 40

        def vertex(side, t, r):
            x, y, z = blank(side, t, r)
            glass.append((x * 0.001, -z * 0.001, y * 0.001))
            tex.append(((1 + r * cos(t)) * 0.5, (1 + r * sin(t)) * 0.5))
            return len(glass) - 1

        for s in (-1, 1):
            middle = vertex(s, 0, 0)
            inner = [middle] * steps
            for r in (0.23, 0.46, 0.69, 0.84, 0.935, 0.983):
                outer = [vertex(s, s * tau * i / steps, r) for i in range(steps)]
                for i in range(steps):
                    ids = [inner[i - 1], outer[i - 1], outer[i]]
                    if inner[0] != middle:
                        ids.append(inner[i])
                    facets.append(ids)
                inner = outer

            # Bronze wire with a blackened brow and a bright front chamfer.
            rows = []
            for i in range(steps):
                t = s * tau * i / steps
                p = blank(s, t, 1)
                out = V((s * signed(cos(t), 1.21) * 0.702, signed(sin(t), 1.14), 0)).normalized()
                top = 0.5 + 0.5 * sin(t)
                a = 1.08 + 0.57 * top
                row = []
                for u, d, color in (
                    (0.6, -1.45, 0x5F4B37), (1, -0.74, 0x926E51), (1, 0.94, 0x604D3B),
                    (0.62, 1.42, 0x997959), (-0.64, 1.42, 0x443027), (-1, 0.82, 0xA4865F),
                    (-1, -0.84, 0xA78C73), (-0.67, -1.45, 0x57473F),
                ):
                    row.append(point(p + out * (u * a) + Z * d, color))
                rows.append(row[::-1] + [row[-1]])
            skin(rows + [rows[0]], 0, False)
            assign(2, soft=True, swatch=satin)
            # A polished band follows the upper edge of the lacquer.
            path = []
            for i in range(25):
                t = pi * (0.025 + 0.95 * i / 24)
                path.append(blank(s, t, 1) + V((0.50 * s * cos(t), 0.84 * sin(t), 1.32)))
            cord(0xCEA365, path, 0.41, Z, 5)

            # Stepped hinge plate, pivot screw, recessed slot and temple.
            patch(0x6D5239, 66.2 * s, 126.6, 114.3, 9, 4.65, 3.2, 1.3)
            patch(0xDCC5A2, 66.3 * s, 127.7, 116.0, 7.1, 0.84, 0.4, 0.24)
            for level in (125.34, 127.88):
                cord(0x97764D, [(s * 70, level - 0.72, 112), (s * 70, level + 0.72, 112)], 2.33, Z, 8)
            cord(silver, [(s * 70, 124.1, 112), (s * 70, 129.3, 112)], 1.19, Z, 8)
            cord(ink, [(s * 69.1, 129.36, 111.53), (s * 70.9, 129.36, 112.47)], 0.15, Y, 4)
            arm = [(70, 126.6, 112), (74, 127.4, 104), (84, 130.8, 71), (91, 134.2, 44), (95, 137.9, 11)]
            arc([(s * x, y, z) for x, y, z in arm], 2.03, 0x614A3A, sides=8, shape=0.52, width=Y, ry=1.17)
            cord(0xE7CDA3, [(s * (x + 1), y + 0.72, z) for x, y, z in arm], 0.34, Y, 5)
            cord(0x302A24, [(94 * s, 137, 19), (95 * s, 138.6, 8), (97 * s, 137, -6),
                            (98 * s, 132, -15), (98 * s, 114, -24)], 2.42, X, 8)
            # Bent pad arms with warm beige acetate pads.
            cord(brass, [(s * 8.4, 120, 124), (s * 10, 116, 118), (s * 12, 112, 113)], 0.86, Y)
            oval(0xD5AC82, s * 12, 110, 112.5, 2.1, 4.75, 3, 8, 5)
            oval(0xDAC2A3, s * 12, 111, 115.4, 1.24, 1.5, 0.54, 6, 4)
            assign(2, soft=True, swatch=titanium)
        arch = [(-9, 123, 125), (-6, 126, 126.3), (-3, 127, 127.5), (0, 127.4, 128),
                (3, 127, 127.5), (6, 126, 126.3), (9, 123, 125)]
        arc(arch, 1.76, 0x674F35, width=Z, sides=8, shape=0.63, ry=1.32)
        cord(0xEEDAB7, [V(p) + V((0, 0.71, 1.65)) for p in arch], 0.34, Z, 5)

        shape = bpy.data.meshes.new("Optical blanks")
        shape.from_pydata(glass, [], facets)
        layer = shape.uv_layers.new(name="Bevel")
        for loop in shape.loops:
            layer.data[loop.index].uv = tex[loop.vertex_index]
        for polygon in shape.polygons:
            polygon.use_smooth = True
        film = bpy.data.materials.new("Optical coating")
        film.use_nodes = True
        shader = film.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = (0.76, 0.88, 0.94, 1)
        shader.inputs["Roughness"].default_value = 0.18
        shader.inputs["Alpha"].default_value = 0.12
        shape.materials.append(film)
        optics = bpy.data.objects.new("FatherLenses", shape)
        bpy.context.collection.objects.link(optics)
        optics.parent, optics.parent_type, optics.parent_bone = rig, "BONE", "Head"
        bpy.context.view_layer.update()
        _, _, hx, hy, hz = joints[2]
        optics.matrix_world = Matrix.Translation(V((hx, -hz, hy)) * 0.001)
        if os.getenv("CONVOY_BLEND"):
            # The second half of the portrait reel shows the other patient.
            for key in ("hide_viewport", "hide_render"):
                setattr(optics, key, False)
                optics.keyframe_insert(data_path=key, frame=1)
                setattr(optics, key, True)
                optics.keyframe_insert(data_path=key, frame=91)
                setattr(optics, key, False)

    else:
        mask()
    assign(2, soft=True, swatch=titanium if elder else smooth)


def storm_collar():
    # The padded return follows the hollow between the clavicles. Open
    # the front under the chin so the head can turn inside the collar.
    sections = [
        (411, 161, 136, 0.60), (423, 189, 151, 0.89), (444, 181, 147, 0.72),
        (459, 191, 153, 0.98), (479, 188, 149, 1.03), (486, 182, 144, 0.88),
        (492, 176, 138, 0.71), (500, 172, 136, 0.83), (519, 162, 134, 1.11),
        (539, 150, 122, 0.97), (544, 145, 117, 0.65), (547, 148, 121, 0.83),
        (556, 150, 121, 1.08), (566, 145, 116, 1.15), (574, 131, 104, 0.91),
        (571, 109, 89, 0.72), (554, 92, 79, 0.53), (530, 80, 71, 0.35),
        (503, 68, 59, 0.28),
    ]
    rings = []
    for i, (y, a, b, light) in enumerate(sections):
        row = []
        for j in range(52):
            u = j * tau / 52
            rise = 1 - cos(u)
            fold = sin(4 * u + 0.018 * y) * 5 + sin(9 * u - 0.025 * y) * 2
            hem = ramp(y, 442, 520)
            low = 70 * exp(-12 * rise) + 11 * sin(u) + 7 * cos(5 * u)
            h = y - low * hem + (rise - 0.9) * 13 + 0.77 * fold
            q = 5 * sin(8 * u + 0.049 * h) + 3 * cos(4 * u + 0.029 * h)
            z = -19 + 22 * hem + (b + q) * cos(u)
            x = (a + fold) * sin(u)
            dye = 0x172B3C if i > 13 else 0x29475E if i < 11 else 0x416281
            row.append(point((x, h, z), dye, shade=light * (0.91 + 0.024 * q)))
        rings.append(row + [row[0]])
    skin(rings, 0, caps=False)
    # Fleece neck gaiter and its compressed hem under the padded edge.
    loft(0x19242D, [(434, 87, 94, 3), (482, 95, 92, 19), (511, 83, 81, 21),
                    (522, 89, 91, 21), (533, 86, 86, 21), (530, 70, 64, 21),
                    (512, 57, 60, 22)], 32, 3)
    for s in [-1, 1]:
        # Reinforced metal eyelet and woven stretch cord. Offset the two
        # aglets so they don't terminate in a perfectly straight line.
        x = 68 * s
        y = 481 + (7 if s < 0 else -11)
        oval(ink, x, y, 123, 13, 13, 6)
        oval(0x819099, x, y, 128, 9, 9, 4, 12, 5)
        oval(black, x, y, 131, 6, 6, 3, 10, 4)
        end = 318 + s * 24
        tip = 47 * s - 5
        cord(0xC3B497, [(x, y, 131), (x, y - 6, 143), (x - 8 * s, 430, 151),
                        (50 * s, 404, 157), (tip, end + 38, 160), (tip, end, 163)], 3.5, X, 7)
        patch(0x162635, tip, end - 6, 165, 12, 36, 13, 4)
        patch(0xCB7331, tip, end - 13, 166, 13, 5, 14, 2)
        # Backpack load straps curve around the shoulder. Stitches catch
        # the light either side of a single inset woven reflector.
        for a in (-21, 21):
            cord(0x596570, [(135 * s + a, 414, 142), (135 * s + a, 381, 144),
                            (135 * s + a, 313, 144)], 1.39, X, 5)
        for j in range(3):
            patch(ink, 135 * s, 358 + j * 7, 155, 27, 3, 3, 1)
        cord(0x233949, [(15 * s, 105, 158), (15 * s, 263, 159), (15 * s, 353, 151),
                        (15 * s, 416, 137), (18 * s, 449, 132)], 2.4, X, 6)
        # Sidewall seam and the two zipper pulls on the daypack.
        cord(0x714121, [(107 * s, 76, -357), (125 * s, 87, -350),
                        (132 * s, 204, -344), (102 * s, 218, -350)], 3.1, X, 5)
        patch(0x353743, s * 68, 145, -389, 13, 21, 8, 3)
        cord(0x5B3E29, [(s * 68, 151, -389), (s * 78, 119, -392),
                        (s * 65, 106, -391), (s * 60, 139, -389)], 2.5, X, 6)
    # A repair on the worn pocket lip, held by uneven running stitches.
    for j in range(23):
        x = j * 10 - 110
        y = 161 + 1.6 * sin(0.29 * j)
        cord(0xE2AA63, [(x, y, -391), (x + 6, y + 0.6 * sin(j), -391)], 1.13, Z, 4)


def upper():
    loft(pants, [(-68, 149, 91, -17), (-41, 165, 109, -17), (19, 174, 122, -11), (78, 161, 108, 3)], 24, 2)
    assign(0)
    # Clothing follows a slightly fuller midriff than the emergency crew.
    # Uneven baffles are continuous loops over the back and shoulders.
    def width(y):
        return 185 + 22 * exp(-(((y - 408) / 103) ** 2)) + 6 * exp(-(((y - 99) / 85) ** 2))

    def depth(y):
        return 121 + 21 * exp(-(((y - 151) / 122) ** 2)) + 11 * exp(-(((y - 342) / 97) ** 2))

    loft(shadow, [(-72, 183, 116, 2), (-48, 197, 137, 6), (-29, 186, 127, 9), (-23, 178, 120, 9)], 32, 2)
    if elder:
        p = []
        for i in range(6):
            y = -31 + i * 81
            for height, fold in [(2, 0), (13, 7), (47, 13), (72, 7), (77, 1)]:
                b = y + height
                p.append((b, width(b) + fold, depth(b) + fold, 9))
        p.extend([(467, 213, 119), (482, 195, 108), (509, 144, 83), (517, 98, 68)])
        loft(coat, p, 32, 2.6)
        # The scarf bunches up beneath the jaw. Keep both lips of the
        # folded wool continuous around the neck, including at the back.
        start_scarf = len(verts)
        for j in range(2):
            y = 485 + j * 49
            weave = 0xD7B98B if not j else 0xF0D6A7
            sections = [
                (-28, 124, 118, 6, 0.71), (-22, 138, 126, 7, 0.94), (-18, 145, 132, 8, 1.05),
                (-12, 149, 133, 8, 1.0), (-7, 147, 130, 8, 0.87), (-4, 149, 134, 8, 1.02),
                (2, 151, 132, 9, 1.0), (8, 145, 120, 10, 0.74), (10, 143, 118, 11, 0.56),
                (13, 146, 126, 11, 0.88), (17, 145, 127, 12, 1.07), (22, 139, 120, 13, 1.0),
                (26, 131, 107, 18, 0.96), (31, 113, 99, 20, 0.88), (36, 97, 78, 22, 0.68),
            ]
            rings = []
            for k, (level, a, b, z, shade) in enumerate(sections):
                row = []
                for m in range(68):
                    t = m * tau / 68
                    sag = sin(3 * t + 1.62 * j) * 3.7 + sin(5 * t - 0.09 * level) * 2.2
                    bunch = exp(-((sin(t) + 0.25 + 0.06 * j) / 0.25) ** 2) * max(0, cos(t))
                    ripple = 1.8 * sin(9 * t + k * 0.38) + 0.94 * cos(19 * t - k * 0.37)
                    x = (a + ripple) * sin(t)
                    h = y + level + sag + x * (0.137 if j else -0.16) * cos(t) - 6.1 * bunch
                    depth = z + (b + ripple) * cos(t) - 7.4 * bunch
                    row.append(point((x, h, depth), weave, shade=shade))
                rings.append(row + [row[0]])
            skin(rings, 0)
        scarf = [
            (-30, 529, 93),
            (-39, 511, 132),
            (-53, 484, 150),
            (-73, 439, 153),
            (-77, 416, 157),
            (-71, 352, 169),
            (-69, 279, 170),
        ]
        cord(0xF1D5AD, scarf, 41, X, 12, 14)
        for i in range(6):
            y = 290 + i * 7
            cord(
                0x674844 if i % 3 == 0 else 0xE0C397,
                [(-105, y, 175), (-80, y, 182), (-65, y, 183), (-35, y, 176)],
                2.7,
                Z,
            )
        for i in range(12):
            x = -101 + i * 5
            cord(0xBC9263, [(x, 279, 169), (x + 3, 252 + i % 5 * 3, 176)], 2.8, X, 5)
        for x in [-90, -66, -54]:
            cord(0xA57551, [(x + 24, 498, 157), (x - 6, 421, 172), (x, 348, 186), (x, 277, 186)], 1.7, X, 5)
        for i in range(start_scarf, len(verts)):
            x, nz, y = verts[i]
            # Slant the checks as the wool bends into the knot. Pin the
            # yarn at the seam, with the warp along the hanging tail.
            s = 291 + 0.51 * x - 0.043 * nz + 3.5 * sin(y * 0.043 + 0.017 * x)
            t = 9 + 0.34 * (y - 249) - 0.033 * nz + x * 0.051
            t += min(1, max(0, (y - 415) / 66)) * (0.055 * x + 3.1 * sin(0.027 * x - 0.011 * y))
            custom_uv[i] = (min(380, max(204, s)) / n, min(140, max(4, t)) / n)
        # Leather sling and satchel, with piping, brass furniture, flat pocket.
        cord(
            leather,
            [
                (143, 499, 40),
                (134, 472, 91),
                (121, 433, 129),
                (96, 398, 154),
                (71, 350, 161),
                (11, 249, 179),
                (-72, 139, 177),
                (-129, 42, 151),
            ],
            20,
            Z,
            10,
            16,
        )
        cord(
            leather,
            [
                (142, 469, 74),
                (143, 507, 18),
                (139, 494, -69),
                (112, 452, -104),
                (91, 396, -132),
                (-8, 237, -155),
                (-130, 59, -112),
                (-170, 9, -69),
                (-184, -8, -24),
                (-146, -25, 119),
            ],
            19,
            X,
            10,
            15,
        )
        patch(0x7A4833, -134, 1, 151, 221, 183, 114, 31)
        patch(0xA66643, -134, 27, 211, 223, 95, 18, 21)
        patch(leather, -134, -5, 219, 42, 105, 17, 8)
        patch(brass, -134, -7, 231, 45, 36, 11)
        patch(0x573C30, -134, -7, 238, 28, 17, 4)
        for i in range(8):
            patch(butter, -213 + 23 * i, -49, 208, 9, 2, 4, 1)
        patch(gold, -10, 257, 194, 38, 25, 9)
    else:
        # Soft shell with a raised hood, cord stops and backpack.
        loft(
            coat,
            [
                (-45, 196, 138, 6),
                (-21, 193, 126),
                (25, 199, 141, 7),
                (58, 184, 132, 11),
                (87, 182, 134, 11),
                (174, 188, 138, 10),
                (243, 185, 146, 9),
                (321, 196, 139),
                (409, 213, 135),
                (454, 207, 116),
                (479, 179, 111),
                (510, 154, 84),
            ],
            32,
            4.7,
            0.94,
        )
        storm_collar()
        loft(
            coat,
            [
                (289, 119, 64, -171),
                (337, 145, 90, -149),
                (410, 174, 116, -125),
                (484, 183, 124, -114),
                (529, 132, 93, -87),
            ],
            32,
            5.1,
        )
        for s in [-1, 1]:
            x = s * 135
            cord(
                ink,
                [
                    (x, 91, -197),
                    (x, 311, -217),
                    (x, 493, -131),
                    (x, 509, 20),
                    (x, 422, 129),
                    (x, 259, 130),
                    (x, 101, 81),
                    (s * 176, 18, -119),
                ],
                28,
                X,
                10,
                16,
            )
            cord(0x697783, [(x, 499, 58), (x, 420, 147), (x, 298, 149)], 12, X, 8, 4)
            patch(black, x, 290, 154, 66, 54, 17)
            patch(0x849295, x, 291, 167, 51, 31, 9)
            patch(ink, x, 291, 173, 34, 14, 6)
        patch(0x85532D, 0, 205, -220, 312, 366, 174, 57)
        patch(0xCD8A3E, 0, 223, -274, 299, 318, 129, 63)
        patch(0x95582F, 0, 142, -331, 274, 173, 102, 31)
        patch(0xB67738, 0, 179, -379, 285, 82, 23, 20)
        patch(ink, 0, 154, -397, 224, 12, 8)
        patch(0xEED49E, 0, 285, -346, 76, 59, 11)
        patch(leather, 0, 285, -354, 62, 46, 6)
        patch(0xDDB579, 0, 284, -358, 38, 8, 5)
        for s in [-1, 1]:
            patch(0x48433A, s * 99, 324, -331, 28, 89, 38)
            patch(ink, s * 99, 299, -356, 45, 54, 27)
            patch(0xB0A688, s * 99, 292, -374, 37, 32, 8)
            patch(black, s * 99, 292, -380, 26, 19, 8)
            cord(brass, [(s * 134, 198, -309), (s * 138, 353, -307), (s * 105, 385, -281), (0, 391, -267)], 4, X, 5)
        cord(ink, [(-55, 377, -257), (-44, 443, -271), (47, 443, -271), (58, 377, -257)], 9, Z, 8)
    cord(shadow, [(0, -36, 157), (0, 103, 171), (0, 245, 162), (0, 348, 157), (0, 443, 135), (0, 484, 115)], 10, X)
    cord(silver, [(0, -36, 166), (0, 103, 180), (0, 245, 171), (0, 348, 166), (0, 443, 144)], 2.1, X)
    patch(silver, 1, 407, 157, 11, 39, 6)
    for side in [-1, 1]:
        x = side * 125
        cord(shadow, [(x + side * 21, 168, 123), (x, 87, 151), (x - side * 24, 31, 157)], 10, X, 7)
        patch(brass if elder else silver, x + side * 21, 167, 131, 10, 36, 10)
    assign(1, seam=lambda x, y, z: (0, (89 - y) / 350 if z < 146 else 0))
    # Support the turning mandible with a tapered neck, blended through
    # the same two head and chest joints as the throat.
    rings = []
    for y, a, b, anchor in [
        (486, 73, 66, 17),
        (524, 63, 61, 23),
        (541, 60, 55, 26),
        (552, 58, 54, 30),
        (564, 58, 58, 33),
        (574, 55, 59, 33),
        (587, 53, 54, 28),
        (601, 50, 54, 25),
        (622, 45, 51, 23),
    ]:
        ring = []
        for i in range(32):
            t = tau * i / 32
            muscle = exp(-((abs(sin(t)) - 0.63 - 0.0039 * (y - 550)) ** 2) / 0.021)
            throat = exp(-((sin(t) / 0.31) ** 2) - ((y - 539) / 15) ** 2)
            x = sin(t) * (a + muscle * 2.6)
            z = anchor + cos(t) * (b + 3.7 * throat + muscle * 2.4)
            v = point((x, y, z), flesh, shade=0.82 + 0.095 * muscle)
            custom_uv[v] = ((104 + x) / n, (334 + (y - 486) * 0.243) / n)
            ring.append(v)
        rings.append(ring + [ring[0]])
    skin(rings, 0)
    assign(1, seam=lambda x, y, z: (2, (y - 519) / 99), soft=True)


def feet(s, start):
    # Accordion folds compress at the front of each raised ankle.
    loft(
        pants,
        [
            (-451, 63, 63),
            (-401, 74, 73, 8),
            (-359, 68, 72),
            (-341, 78, 87, 3),
            (-298, 72, 89),
            (-211, 81, 98),
            (-91, 91, 109, -4),
            (3, 91, 108, -11),
            (32, 76, 94, -8),
        ],
        20,
        3.8,
    )
    assign(start, seam=lambda x, y, z: (start + 1, (-y - 371) / 91) if y < 0 else (0, (y + 25) / 96))
    loft(
        pants,
        [
            (-398, 64, 64),
            (-365, 65, 71),
            (-351, 70, 68),
            (-333, 58, 64),
            (-282, 62, 66),
            (-245, 68, 72, -4),
            (-179, 68, 73, -12),
            (-134, 72, 83, -9),
            (-92, 71, 76),
            (-60, 68, 69),
            (-47, 73, 72, 3),
            (-27, 67, 76, 5),
            (9, 72, 84, 7),
            (45, 65, 75, 9),
        ],
        20,
        3.2,
    )
    loft(shadow if elder else 0x695B4A, [(-387, 66, 72), (-376, 69, 71), (-361, 67, 67)], 20, 2)
    assign(start + 1, seam=lambda x, y, z: (start, (y + 56) / 105))
    # Layered vulcanised welt, leather vamp and independent laces.
    loft(
        black if elder else 0xC9BA99,
        [(-54, 54, 121, 57), (-49, 65, 132, 61), (-32, 68, 133, 62), (-26, 62, 131, 62)],
        20,
        0,
        0.69,
    )
    loft(
        0x382E2B if elder else 0x49463E,
        [(-29, 63, 125, 63), (-11, 64, 128, 61), (13, 61, 119, 49), (27, 55, 96, 21), (48, 54, 81, 9), (79, 56, 70, 1)],
        20,
        1.3,
        0.82,
    )
    for j in range(5):
        y = j * 7 + 9
        z = 143 - j * 13
        cord(0x564337 if elder else 0xC4BB9E, [(-37, y, z), (0, y + 7, z + 5), (37, y + 5, z)], 3, Y, 5)
    for j in range(9):
        patch(0x524845 if elder else 0x999177, s * 63, -39, 16 * j, 4, 7, 8, 1)
    assign(start + 2)


def sleeve(s, start):
    arm = start + 3
    if elder:
        cuff = [(-313, 54, 57), (-286, 66, 66), (-246, 59, 61)]
        for y in [-236, -153, -70]:
            w = 70 + (y + 200) * 0.068
            cuff.extend(
                [
                    (y, w - 4, w - 1),
                    (y + 14, w + 3, w + 6),
                    (y + 44, w + 5, w + 8),
                    (y + 70, w + 2, w + 5),
                    (y + 77, w - 5, w - 1),
                ]
            )
        cuff.extend([(21, 74, 84), (41, 70, 77, -4, -5 * s), (63, 48, 59, -7, -13 * s), (77, 21, 29, -9, -24 * s)])
        loft(coat, cuff, 22, 2.25)
    else:
        loft(
            coat,
            [
                (-326, 53, 60),
                (-279, 65, 66),
                (-251, 58, 61),
                (-228, 70, 72),
                (-151, 73, 78),
                (-96, 81, 83),
                (-28, 78, 91),
                (3, 76, 84),
                (51, 60, 72, -5, -8 * s),
                (74, 28, 39, -9, -22 * s),
            ],
            24,
            3.1,
        )
        # Torn jacket patched by the medic around the left upper arm.
        if s == 1:
            for j in range(6):
                y = -198 + j * 16
                w = 77 + 2 * j
                loft(bandage if j % 2 else 0xDACEAE, [(y, w, w + 4), (y + 15, w + 1, w + 4), (y + 19, w, w + 3)], 20, 1)
            patch(0xB97454, 22, -163, 78, 37, 12, 5)
            patch(0xCF9F77, 31, -149, 76, 24, 8, 5)
    assign(arm, seam=lambda x, y, z: (arm + 1, (-y - 255) / 88) if y < 0 else (1, (y - 12) / 118))
    loft(
        coat,
        [
            (-237, 52, 57),
            (-201, 57, 60),
            (-172, 52, 55),
            (-161, 61, 63),
            (-128, 65, 68),
            (-109, 58, 61),
            (-103, 54, 59),
            (-89, 64, 67),
            (-73, 66, 67),
            (-38, 54, 61),
            (-30, 57, 62),
            (-8, 61, 65),
            (18, 60, 62, 4),
            (42, 49, 52, 3),
        ],
        20,
        2.25,
    )
    loft(shadow, [(-258, 47, 50), (-251, 53, 54), (-231, 58, 61), (-218, 58, 60), (-211, 50, 51)], 20, 1.7)
    assign(arm + 1, seam=lambda x, y, z: (arm, (y + 41) / 84))


def open_hand():
    # Build the palm and fingers as one continuous surface. Four arcs at
    # the knuckles separate at three web points shared by opposing sides
    # of the hand. These stay visible against the bus glass.
    first = len(verts)
    start_face = len(faces)
    # Use the actual section along each digit, not a bounding box.
    # Shared webbing belongs to the wrist. Adjacent rings share weights.
    weights = {}

    def flex(vertex, finger, f):
        base = knuckles + finger * 3
        if f < 0.26:
            weights[vertex] = (13, base, ramp(f, -0.018, 0.17))
        elif f < 0.55:
            weights[vertex] = (base, base + 1, ramp(f, 0.30, 0.534))
        else:
            weights[vertex] = (base + 1, base + 2, ramp(f, 0.565, 0.811))
        return vertex

    steps = 6
    rows = []
    for t in (0, 0.08, 0.18, 0.29, 0.41, 0.57, 0.72, 0.84, 1):
        row = []
        for k in range(8 * steps):
            if 3 < len(rows) < 6 and 0 <= k < 3:
                row.append(None)
                continue
            q = min(k, 8 * steps - k)
            section = min(3, q // steps)
            v = q / steps - section
            s = 1 if k <= 4 * steps else -1
            w = 0.5 - 0.5 * cos(v * pi)
            level = edges[section] * (1 - w) + edges[section + 1] * w
            z = 42 - 20 * (section + w)
            y = level + t * (23 - level)
            if t == 0 and s < 0 and q % steps == 0:
                row.append(row[q])
                continue
            f = (z - 2) / 40
            width = max(0, 1 - f ** 2) ** 0.33
            heel = (15 + t * 7.2) * width
            relief = (1 - t) ** 8
            x = s * (heel * (1 - relief) + 11.2 * sin(v * pi) * relief)
            x = jeongho_hands.contour(x, y, z, s, width)
            x += (1.5 * f * f + 2.4 * t) * (1 - t)
            z = 2 + f * (40 - 9 * t * t)
            row.append(point((x, y, z), flesh, shade=0.98 + 0.05 * t))
        rows.append(row + [row[0]])
    # Leave a 4 by 3 patch open where the thumb splays from the palm.
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        if 3 <= j < 6:
            a, b = a[3:-1], b[3:-1]
        skin([a, b], 0, False)
    face(rows[-1][:-1], 0)
    socket = (
        rows[6][1:4] + [rows[5][3], rows[4][3]] + rows[3][3::-1] + [rows[j][-2] for j in range(3, 7)] + [rows[6][0]]
    )
    web = rows[0]
    for j in range(4):
        end = ends[j]
        scale = [1, 1.02, 0.94, 0.83][j]
        # Round the pulp and recess the nail bed on the reverse side.
        rows = []
        for f, radius in [
            (1, 0.16),
            (0.989, 0.48),
            (0.953, 0.82),
            (0.927, 0.875),
            (0.887, 0.92),
            (0.823, 0.94),
            (0.762, 0.90),
            (0.688, 0.96),
            (0.614, 0.91),
            (0.535, 0.94),
            (0.47, 0.94),
            (0.417, 1.03),
            (0.347, 0.99),
            (0.225, 1.04),
            (0.15, 1.06),
            (0.067, 1.02),
        ]:
            row = []
            for i in range(steps * 2):
                a = tau * i / (steps * 2)
                root = 0.5 * (edges[j] + edges[j + 1] + (edges[j] - edges[j + 1]) * cos(a))
                y = root * (1 - f) + end * f
                x = 1.1 + sin(a) * 10.34 * radius * scale
                z = 32 - j * 20 + (1.6 - j) * f * 6 + cos(a) * 9.54 * radius * scale
                x, z, tint, shade = jeongho_hands.pulp(a, j, f, x, z, flesh, blend)
                row.append(flex(point((x, y, z), tint, shade=shade), j, f))
            rows.append(row + [row[0]])
        base = []
        for i in range(steps * 2):
            k = j * steps + min(i, 2 * steps - i)
            base.append(web[k if i <= steps else -1 - k])
        rows.append(base + [base[0]])
        skin(rows, 0, False)
        face(rows[0][-2::-1], 0)

    # Rotate the thumb cross-section into the side of the palm.
    rows = []
    for y, w, d, z, x, tilt in [
        (-99, 2.4, 3, 55, 34, 0),
        (-97, 6.6, 6.8, 55, 34, 0),
        (-93, 9.5, 9.5, 54, 34, 0),
        (-87, 11.6, 10.8, 53, 34, 0.6),
        (-82, 11.2, 11, 52, 33.5, 0.8),
        (-76, 10.5, 10.8, 51, 33, 0.7),
        (-71, 11.8, 11.9, 51, 32, 1.1),
        (-66, 12, 12.5, 50, 30, 1.3),
        (-58, 11.9, 11.8, 49, 25, 4),
        (-51, 12.3, 9.1, 49, 21, 6),
    ]:
        row = []
        for i in range(len(socket)):
            a = tau * i / len(socket)
            nail = cos(a) > 0.86 and -93 <= y <= -77
            p = (x + w * sin(a), y + tilt * cos(a), z + d * cos(a))
            f = 0.417 + (-58 - y) * (0.271 / 13 if y < -58 else 0.417 / 20)
            row.append(flex(point(p, 0xF1BFAA if nail else flesh), 4, f))
        rows.append(row + [row[0]])
    base = rows[-1]
    for t in [0.33, 0.67]:
        row = []
        for i, k in enumerate(socket):
            a = tau * i / len(socket)
            x, nz, y = V(verts[base[i]]).lerp(V(verts[k]), t)
            pad = 2.92 * sin(pi * t) * (0.65 + 0.35 * cos(a))
            vertex = point((x + pad * sin(a), y + pad * cos(a), -nz + pad), flesh)
            weights[vertex] = (13, knuckles + 12, 1 - t)
            row.append(vertex)
        rows.append(row + [row[0]])
    rows.append(socket + [socket[0]])
    skin(rows, 0, False)
    face(rows[0][-2::-1], 0)
    # Relax only the transition from the thumb shaft to the palm. Keep
    # the webbing, fingertip positions and wrist dimensions fixed.
    joining = {i for row in rows[-5:] for i in row}
    adjacent = {i: set() for i in range(first, len(verts))}
    for polygon in faces[start_face:]:
        for i, v in enumerate(polygon):
            adjacent[v].update((polygon[i - 1], polygon[(i + 1) % len(polygon)]))
    joining |= {j for i in joining for j in adjacent[i]}
    for _ in range(7):
        relaxed = {}
        for i in joining:
            linked = adjacent[i]
            mean = sum((V(verts[j]) for j in linked), V()) / len(linked)
            relaxed[i] = V(verts[i]).lerp(mean, 0.45)
        for i, p in relaxed.items():
            verts[i] = tuple(p)
    for i in range(first, len(verts)):
        x, nz, y = verts[i]
        custom_uv[i] = ((307.5 - 0.75 * nz) / n, (175.5 - min(12, y)) / n)
        jeongho_hands.dorsal_uv(nape_uv, i, x, y, -nz, edges, ends, n)
        px, py, pz = palm_surface(x, y, -nz)
        verts[i] = (px, -pz, py)
    assign(13, soft=True)
    for i, weights_for_vertex in weights.items():
        groups[i] = weights_for_vertex


def hand(s, start):
    # Folded thumb and articulated digits wrap the handle on the older
    # patient's left. The other arm may support the injured ribs.
    holding = elder and s > 0
    if elder and s < 0:
        open_hand()
        return

    if holding:
        jeongho_hands.umbrella_grip(flesh, loft, blend, custom_uv, nape_uv, n)
    else:
        loft(flesh, [(-101, 15, 24, 6), (-76, 27, 43, 3), (-48, 28, 42, 1), (-24, 25, 39), (17, 23, 32)], 16)
        for j in range(4):
            z = 33 - 20 * j
            end = -122 + abs(1 - j) * 7
            path = [(14 * s, -61, z), (16 * s, -87, z), (9 * s, end, z + 2), (-8 * s, end - 12, z + 7)]
            cord(flesh, path, 11.1, Z, 8)
            oval(flesh, *path[-1], 11, 11, 10, 8, 5)
        cord(flesh, [(-12 * s, -33, 26), (-27 * s, -44, 39), (-37 * s, -69, 35), (-39 * s, -79, 18)], 13, Z, 8)
        oval(flesh, -38 * s, -77, 21, 12, 13, 11, 8, 6)
    assign(13 if s < 0 else 14, soft=True)
    if not holding:
        return
    # Folded umbrella with a curved laminated wood handle and a helical canopy.
    cord(
        oak,
        [(0, -164, 3), (0, -46, 3)]
        + [(38 - 38 * cos(a * pi / 12), -46 + 38 * sin(a * pi / 12), 3) for a in range(1, 13)]
        + [(76, -81, 3)],
        12.4,
        Z,
        10,
    )
    cord(brass, [(0, -159, 3), (0, -124, 3)], 13.8, X, 12)
    cord(ink, [(0, -692, 3), (0, -156, 3)], 8, X, 9)

    # Deliberate radial creases and fabric at the tucked selvedge,
    # tied into the same moving wrist as the handle.
    canopy = [
        (-653, 9),
        (-619, 15),
        (-565, 23),
        (-491, 28),
        (-407, 32),
        (-327, 35),
        (-278, 45),
        (-257, 46),
        (-237, 45),
        (-202, 51),
        (-180, 52),
        (-154, 48),
        (-143, 40),
    ]

    def rib(a, i, k=1):
        y, radius = canopy[i]
        phase = i / (len(canopy) - 1)
        t = a - 0.64 * phase
        r = radius * (1 + 0.123 * cos(8 * a) + 0.05 * cos(16 * a) + 0.03 * sin(4 * a + phase)) * k
        return V((r * sin(t), y + (3.7 + 9 * phase ** 5) * sin(8 * a + 0.63), r * cos(t) + 3))

    rows = []
    for i in range(len(canopy)):
        row = []
        for j in range(64):
            a = tau * j / 64
            row.append(point(rib(a, i), yellow, shade=0.93 + 0.22 * cos(8 * a) + 0.026 * sin(10 * a + i)))
        rows.append(row + [row[0]])
    skin(rows, 0)
    for j in range(8):
        cord(0xFFE076, [rib(tau * j / 8, i, 1.012) for i in range(len(canopy))], 1.15, X, 4)
    cord(0x9F6316, [rib(tau * j / 64, 11, 1.018) for j in range(65)], 1.58, Y, 5)
    loft(0xD58E16, [(-265, 53, 53, 3), (-260, 55, 55, 3), (-236, 55, 55, 3), (-233, 52, 52, 3)], 32)
    for y in [-236, -260]:
        loft(0xF9C644, [(y, 55.4, 55.4, 3), (y + 1.61, 55.4, 55.4, 3)], 28)
    patch(gold, 1, -245, 58, 45, 29, 8)
    oval(brass, 3, -246, 64, 8, 8, 4, 8, 4)
    oval(0xF2DAA1, 3, -246, 67, 4, 4, 2, 8, 4)
    loft(brass, [(-673, 10, 10, 3), (-670, 12, 12, 3), (-646, 12, 12, 3)], 12)
    cord(black, [(0, -707, 3), (0, -670, 3)], 11, X, 8)
    # Soft webbing slung below the polished handle.
    cord(
        oak,
        [
            (1, -130, 14),
            (29, -123, 14),
            (46, -160, 11),
            (66, -225, 8),
            (72, -246, 1),
            (68, -252, -4),
            (52, -231, -5),
            (34, -143, -5),
            (4, -136, -9),
        ],
        3,
        X,
        6,
    )

    assign(14)


for elder in [True, False]:
    flesh, coat, shadow, pants = (
        (0xE1AB89, 0x974351, 0x55303B, 0x423D49) if elder else (0xDFA37E, 0x335575, 0x193442, 0x686153)
    )
    upper()
    head()
    for s, start in [(-1, 3), (1, 8)]:
        feet(s, start)
        sleeve(s, start)
        hand(s, start)
    finish("Father" if elder else "Passenger")


def save_portrait():
    # Shared 12-bit positions give 0.98 mm steps at eye height, wider
    # than the tear film and most brow fibres. Blender 5.3 exposes this
    # setting only to the encoder. Scope it to the patient export.
    try:
        from io_scene_gltf2.io.exp import meshopt
        bits = meshopt.EXP_FILTER_BITS
    except (ImportError, AttributeError):
        warnings.warn("Meshopt precision control unavailable. Check eyelids after export.")
        save("civilians")
        return
    try:
        meshopt.EXP_FILTER_BITS = max(bits, 16)
        save("civilians")
    finally:
        meshopt.EXP_FILTER_BITS = bits


save_portrait()


def preview_window(scene, path):
    """Import a local-pose capture from the coach, after the glTF export."""
    import json
    from mathutils import Matrix, Quaternion

    text = bpy.data.texts.new("Coach07.json")
    text.write(Path(path).read_text())
    clip = json.loads(text.as_string())
    start = 181
    scene.render.fps = clip["fps"]
    scene.frame_end = start + clip["frames"][-1]["i"]
    scene.timeline_markers["Father"].camera = scene.camera
    scene.timeline_markers["Passenger"].camera = scene.camera
    shot = bpy.data.objects.new("Coach07", bpy.data.cameras.new("Hand on glass"))
    scene.collection.objects.link(shot)
    shot.location = (-0.12, -1.46, 1.413)
    shot.rotation_euler = (V((-0.172, -0.30, 1.425)) - shot.location).to_track_quat("-Z", "Y").to_euler()
    shot.data.lens = 47
    scene.timeline_markers.new("07 / Window", frame=start).camera = shot
    for cue in clip.get("markers", ()):
        scene.timeline_markers.new("07 / " + cue["name"], frame=start + cue["i"])
    for name in ("Father", "FatherLenses", "Passenger"):
        obj = bpy.data.objects[name]
        for prop in ("hide_viewport", "hide_render"):
            setattr(obj, prop, name == "Passenger")
            obj.keyframe_insert(data_path=prop, frame=start)

    # Both systems store animation relative to the bind pose. The game
    # uses unrotated axes and Y-up. Blender uses the axes of each bone.
    scene.frame_set(start - 1)
    axes = Matrix.Rotation(pi / 2, 3, "X")
    for bone in rig.pose.bones:
        basis = axes.inverted() @ bone.bone.matrix_local.to_3x3()
        for channel in ("location", "rotation_quaternion", "scale"):
            bone.keyframe_insert(data_path=channel, frame=start - 1)
        last = bone.rotation_quaternion.copy()
        for frame in clip["frames"]:
            values = frame["pose"].get(bone.name, {})
            x, y, z, w = values.get("q", (0, 0, 0, 1))
            rotation = Quaternion((w, x, y, z)).normalized()
            q = (basis.inverted() @ rotation.to_matrix() @ basis).to_quaternion()
            # Keep the same hemisphere without inheriting the length
            # of the previous quaternion over a long chain of keys.
            q.normalize()
            if q.dot(last) < 0:
                q.negate()
            last = q.copy()
            bone.rotation_quaternion = q
            bone.location = basis.inverted() @ V(values.get("p", (0, 0, 0)))
            scale = Matrix.Diagonal(V(values.get("s", (1, 1, 1))))
            bone.scale = (basis.inverted() @ scale @ basis).to_scale()
            for channel in ("location", "rotation_quaternion", "scale"):
                bone.keyframe_insert(data_path=channel, frame=start + frame["i"])


def preview():
    """A non-exported portrait study. Both patients share one bind space."""
    from mathutils import Matrix

    # The game multiplies vertex pigment by the fabric atlas in glTF.
    base = nodes["Principled BSDF"].inputs["Base Color"]
    patina = nodes.new("ShaderNodeVertexColor")
    patina.layer_name = "Patina"
    mix = nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1
    links.new(base.links[0].from_socket, mix.inputs[1])
    links.new(patina.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], base)

    scene = bpy.context.scene
    scene.frame_end = 180
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 704, 864
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("Dongho • platform")
    scene.world.color = (0.022, 0.041, 0.057)
    if scene.world.node_tree:
        scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (*scene.world.color, 1)

    def place(name, data, position):
        ob = bpy.data.objects.new(name, data)
        scene.collection.objects.link(ob)
        ob.location = position
        ob.rotation_euler = (V((0, -0.055, 1.626)) - ob.location).to_track_quat("-Z", "Y").to_euler()
        return ob

    scene.camera = place("Portrait", bpy.data.cameras.new("Portrait"), (0.103, -0.733, 1.672))
    scene.camera.data.lens = 58
    for name, position, rgb, power, size in [
        ("Carriage", (0.61, -0.69, 2.17), (1, 0.79, 0.59), 17, 0.61),
        ("Window", (-0.44, -0.47, 1.63), (0.43, 0.71, 1), 3, 0.39),
        ("Platform", (-0.31, 0.45, 1.96), (0.44, 0.79, 1), 19, 0.31),
    ]:
        light = bpy.data.lights.new(name, "AREA")
        light.color, light.energy, light.size = rgb, power, size
        place(name, light, position)

    for start, subject in [(1, "Father"), (91, "Passenger")]:
        for name in ("Father", "Passenger"):
            obj = bpy.data.objects[name]
            for prop in ("hide_viewport", "hide_render"):
                setattr(obj, prop, name != subject)
                obj.keyframe_insert(data_path=prop, frame=start)
        scene.timeline_markers.new(subject, frame=start)
        for frame, turn, look, blink, jaw, width, lift in [
            (0, -0.13, 0.001, 1, 0, 1, 0),
            (18, 0.07, 0.002, 1, 0.085, 1.06, 0.001),
            (27, 0.10, 0.001, 1, 0.044, 0.82, 0),
            (40, 0.16, 0, 1, 0, 1, 0),
            (43, 0.16, 0, 0.06, 0, 1, 0),
            (47, 0.16, -0.002, 1, 0, 1, 0),
            (63, -0.33, -0.001, 1, 0.04, 1.05, 0.001),
            (89, -0.13, 0.001, 1, 0, 1, 0),
        ]:
            for name, change in [
                ("Head", Matrix.Rotation(turn, 4, "Z")),
                ("Eyes", Matrix.Diagonal((1, 1, blink, 1))),
                ("Jaw", Matrix.Rotation(jaw, 4, "X")),
                ("Gaze", Matrix.Translation((look, 0, 0))),
                ("Lips", Matrix.Translation((0, -lift, lift)) @ Matrix.Diagonal((width, 1, 1, 1))),
                ("Brows", Matrix.Translation((0, 0, lift * 2))),
                ("CheekA", Matrix.Translation((-lift, -1.4 * lift, 3.7 * lift))),
                ("CheekB", Matrix.Translation((lift, -1.2 * lift, 3.2 * lift))),
                ("CornerA", Matrix.Translation((-1.6 * lift, lift, 4.3 * lift))),
                ("CornerB", Matrix.Translation((1.6 * lift, lift, 3.8 * lift))),
            ]:
                bone = rig.pose.bones[name]
                local = bone.bone.matrix_local.to_3x3().to_4x4()
                bone.matrix_basis = local.inverted() @ change @ local
                for prop in ("location", "rotation_quaternion", "scale"):
                    bone.keyframe_insert(data_path=prop, frame=start + frame)
    if clip := os.getenv("CONVOY_CLIP"):
        preview_window(scene, clip)
    contact = scene.timeline_markers.get("07 / Touch")
    scene.frame_set(contact.frame if contact else 1)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.region_3d.view_perspective = "CAMERA"
            view.shading.color_type = "VERTEX"
            view.overlay.show_overlays = False
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)


# save() writes the editable file only when CONVOY_BLEND is set.
if os.getenv("CONVOY_BLEND"):
    preview()

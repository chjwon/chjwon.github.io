"""The phone, umbrella, tea and staff pass in the north-bank recovery ward.
Run with Blender 5.3.1. Set CONVOY_BLEND to an existing directory to keep
the editable scene. Millimetres, Y up, with the sill at zero.
"""
import sys
from pathlib import Path
from math import sin, cos, tau, pi, exp

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import X, Y, Z, V, arc, bake, finish, material, mats, panel, point, rng, save, skin, verts
import numpy as np

finish()
u, v = np.mgrid[0:128, 0:128]
weave = .032 * np.sin(pi / 2 * u) * np.cos(pi / 2 * v) + rng.normal(0, .027, u.shape)
# A fine ripstop reinforcement grid and the longitudinal fibres in a
# steamed ash handle. Both have explicit UVs wrapped around the forms.
weave += .052 * ((u % 32 < 2) | (v % 32 < 2))
grain = 1.129 * u + 1.38 * np.sin(v * tau / 128 + .62 * u)
wood = .74 + .16 * np.sin(grain) + .078 * np.cos(grain * 2.4) + rng.normal(0, .04, u.shape)
mats.extend([
    material("Ripstop", .025, .41, .95 + weave, weave * .89),
    material("Ash", .018, .28, wood, wood * .17),
    material("Pulp", 0, .77, .96 + weave * .25, weave * .26),
    material("Carbon copy", 0, .73),
    material("Dew", .34, .072)
])
brass, ink, navy, silver = 0xBD803D, 0x121823, 0x243249, 0xC7D4D9


def top(pos, size, c, slot, r=3, bevel=1):
    panel(pos, size, c, slot, bevel, r, Y, X, 5)


# Sculpt the old laminated crook as a bent, capped tube. Brass collar,
# captive slide, ferrule and ribs sit on the same shaft as the folded cloth.
def shaft(x):
    return V((x, 51 + (x - 70) * .065, -83))


def tube(a, b, radius, c, slot):
    arc([shaft(a), shaft(b)], radius, c, slot, 24, width=Z)


tube(-486, 149, 7.3, 0x4B4C50, 0)
tube(-493, -467, 9, ink, 1)
tube(-494, -490, 7.8, brass, 0)
tube(-470, -464, 9.6, silver, 0)
# A low metal umbrella stand keeps the wet tip clear of the counter.
top((-466, 5, -83), (43, 10, 44), navy, 1, 8, 3)
top((-466, 8, -83), (18, 10, 23), ink, 1)
handle = [shaft(x) for x in range(74, 203, 8)]
for j in range(1, 30):
    a = pi * j / 29
    handle.append(V((202 + 38 * sin(a), 59.58 - 22.6 * (1 - cos(a)), -45 - 38 * cos(a))))
handle += [V((184, 13.8, -7)), V((166, 13.5, -7))]
rows = []
length = 0
for k, p in enumerate(handle):
    if k:
        length += (p - handle[k - 1]).length
    t = (handle[min(k + 1, len(handle) - 1)] - handle[max(k - 1, 0)]).normalized()
    b = t.cross(Y).normalized()
    a = b.cross(t)
    row = []
    for i in range(25):
        angle = i / 24 * tau
        normal = a * cos(angle) + b * sin(angle)
        worn = .87 + .14 * cos(angle) + .23 * sin(k * .31) ** 4
        row.append(point(p + normal * 12.9, 0xBE703A, (length / 90, i / 12), worn))
    rows.append(row)
skin(rows, 4)
for radius, offset, span, c in [(14, 70, 38, brass), (14.2, 73, 2, ink), (14.5, 76, 2, silver),
                                 (14.7, 104, 1.5, ink), (13.4, 108, 3, brass)]:
    tube(offset, offset + span, radius, c, 0)
arc([(171, 13.6, -7), (166, 13.5, -7)], 13.4, brass, 0, 24, width=Y)
arc([(166, 13.5, -7), (165, 13.5, -7)], 10.4, 0x523622, 4, 24, width=Y)
bake('Crook')

# Pleats wind towards the handle. The fabric narrows where the strap
# pinches it, opening again at the scalloped end and folded seam.
def envelope(t, a):
    seam = (.44 * t + .071 * sin(t * 13)) * pi
    fold = (a + seam) * 8
    bulge = 10.2 + 48 * (1 - (1 - t) ** 1.8) - 12.5 * exp(-((t - .827) / .079)**2)
    crease = 1 - .225 * (.5 + .5 * cos(fold))**3 + .028 * sin(fold * 2)
    r = bulge * crease * (1 + .025 * sin(t * 75 + a) + .012 * sin(t * 98 + a * 5))
    x = -461 + 541 * t - t**11 * (4 * (1 + cos(fold)) + 6 * sin(a * 3))
    p = shaft(x)
    return p + V((0, r * .88 * cos(a), r * sin(a))), .91 + .23 * (crease - .9) - .16 * cos(fold)


rows = []
for i in range(55):
    row = []
    for j in range(88):
        a = tau * j / 88
        q, factor = envelope(i / 54, a)
        row.append(point(q, 0xFFBE27, ((q.x + 350) / 52, a * 1.08), factor))
    rows.append(row + [row[0]])
skin(rows, 3, False)
# The underside turns inwards around the shaft. Keep the hole open
# around the brass collar, including in a side view of the scalloped hem.
for end, x, radius in [(0, -458, 7.55), (1, 69, 15.3)]:
    rows = []
    for t in (0, .17, .78, 1):
        row = []
        for j in range(88):
            a = j * tau / 88
            p = envelope(end, a)[0]
            wall = shaft(x) + V((0, cos(a), sin(a))) * radius
            row.append(point(p.lerp(wall, t), 0xAE681E, shade=1 - .73 * t))
        if not end:
            row.reverse()
        rows.append(row + [row[0]])
    skin(rows, 3, False)
for edge, width in [(0, 1.5), (1, 1.19), (.986, .53)]:
    arc([envelope(edge, tau * j / 120)[0] for j in range(121)], width, 0xBD6717, 3, 6)
for i in range(8):
    rib = [envelope(1, (i + .5) * tau / 8 - (.44 + .071 * sin(13)) * pi)[0]]
    arc([rib[0] - X * 6, rib[0] + X * 6], 2.1, brass, 0, 10, width=Z)
# Bound panel seams follow the twist and disappear into the strap.
for i in range(5):
    seam = []
    for j in range(8, 55):
        t = j / 54
        a = (i + .55) * tau / 8 - (.44 * t + .071 * sin(13 * t)) * pi
        seam.append(envelope(t, a)[0])
    arc(seam, .82, 0xD78925, 3, 5, width=Z)

# The closure is turned towards the front of the table. On it the small
# gold snap has its own recessed well, double row of stitches and eyelet.
def band(x, a, extra=0):
    return shaft(x) + V((0, cos(a) * (45.8 + extra), sin(a) * (51.7 + extra)))


def strap(x1, x2, a, b, depth, col):
    rows = []
    for j in range(7):
        x = x1 + (x2 - x1) * j / 6
        row = []
        n = max(10, int(8 * (b - a)))
        for i in range(n + 1):
            u = a + (b - a) * i / n
            row.append(point(band(x, u, depth + .38 * sin(4 * j + u)), col, (x / 41, u)))
        rows.append(row)
    skin(rows, 3, False)


strap(-33, -6, 0, tau, 0, 0xDC8A20)
strap(-33, -6, .36, 1.58, 1.8, 0xFFB52C)
for x in [-30.4, -8.6]:
    for i in range(37):
        a = .18 + i * .067
        h = (2.33 if .36 < a < 1.58 else .57)
        arc([band(x, a, h), band(x, a + .037, h)], .42, 0xFFE498, 5, 4)
arc([band(-33, 1.58, 1.6), band(-6, 1.58, 1.6)], .98, 0xA96620, 3, 6, width=Y)
for h, r, c in [(2, 8.4, ink), (3.1, 8, 0xEAB465), (4.1, 6, brass), (4.5, 3, 0x77412C)]:
    arc([band(-20, 1.17, h), band(-20, 1.17, h + 1.15)], r, c, 0, 24)

# Scattered beads sit on the peaks of pleats, never in a floating sheet.
for _ in range(108):
    t = rng.uniform(.32, .98)
    if .78 < t < .86:
        continue
    a = rng.uniform(.03, 1.84)
    centre = envelope(t, a)[0]
    radius = rng.uniform(.64, 2.16)
    rows = []
    for h, r, color in [(-.62, .64, 0x913B0C), (0, 1, 0xE99636), (.51, .66, 0xFFCF6F), (.72, .26, 0xFFFFDF)]:
        row = []
        for j in range(6):
            q = centre + radius * (X * (r * cos(j * tau / 6)) + V((0, cos(a), sin(a))) * h
                                   + V((0, -sin(a), cos(a))) * (r * sin(j * tau / 6)))
            row.append(point(q, color))
        rows.append(row[::-1] + [row[-1]])
    skin(rows, 7)
# Compress the underside of the fabric against the sill. The shaft
# and clasp stay rigid, with a smooth tangent into the loaded pleats.
for i, (x, y, z) in enumerate(verts):
    if z < 6.5:
        verts[i] = (x, y, max(0, z + 6.5) ** 2 / 26)
bake('Canopy')

# Tea, paper wall, rolled rim and a shallow sleeve. Lathe the complete
# open profile instead of putting a flat cap on the rim.
def tea(x, z, y, colour):
    def lathe(profile, slot):
        rows = []
        for r, h, c in profile:
            row = [point((x + r * cos(a), y + h, z - r * sin(a)), c)
                   for a in [tau * j / 48 for j in range(48)]]
            rows.append(row + [row[0]])
        skin(rows, slot)
    cream = 0xFFF7DE
    lathe([(27, 0, 0xC4B497), (29, 2, cream), (40, 94, cream), (42, 94.8, cream),
           (42.5, 96, cream), (41.5, 97.5, cream), (39.5, 98, cream), (38, 96, cream), (35, 66, cream)], 5)
    lathe([(36.7, 79, 0x89552D), (36.3, 81, 0xD89A51), (35, 80, 0x894622), (33.5, 80, 0x4A2B18)], 1)
    lathe([(33.4, 24, 0x42302A), (34, 25, colour), (39, 69, colour), (38.3, 70, colour)], 5)
    for i in range(62):
        a = i * tau / 62
        r = V((cos(a), 0, sin(a)))
        base = V((x, y, z))
        if abs(r.x) < .37 and r.z > 0:
            continue
        arc([base + Y * 27 + r * 34.5, base + Y * 68 + r * 39], .54, colour, 5, 4)
    for i in [30, 32, 66]:
        r = 34.8 + (i - 30) * .115
        lathe([(r, i, cream), (r + .2, i + 1.1, cream)], 5)
    # Wrap the cross onto the tapered sleeve, including the upper arm.
    for a, b, w in [(37, 45.6, 3.5), (45.6, 52.4, 12), (52.4, 61, 3.5)]:
        rows = []
        for h in [a, b]:
            r = 34.75 + (h - 25) * 5 / 44
            rows.append([point((x + k, h, z + (r**2 - k**2)**.5), cream) for k in [w * j / 6 for j in range(-6, 7)]])
        skin(rows, 5, False)


tea(-221, 48, 0, 0x276B68)
tea(-307, -2, 0, 0x845B42)
# A tea-bag thread looped over the nearer rim. The little folded tag
# hangs clear of the printed cross.
arc([(-196, 80, 60), (-194, 99, 78), (-192, 99, 81), (-191, 95, 84),
     (-192, 79, 83), (-194, 62, 80)], .56, 0xF6DEB3, 5, 5)
for y, w, h, c in [(54, 17, 21, 0xB45E22), (54, 14, 18, 0xFFCC64), (56, 5, 1, ink), (53, 8, 1, ink)]:
    panel((-194, y, 80 + (.9 if w == 14 else 1.4 if w < 14 else 0)), (w, h, 1), c, 5, .35, 2)
bake('Tea')

# Silicone phone protector. Glass and the active call display are rendered
# separately in the browser to keep the timer tied to the scene.
top((0, 5, 0), (80, 10, 160), navy, 1, 13, 3)
top((0, 8, 0), (78, 7, 158), 0x4F5960, 0, 13, 1.4)
top((0, 11, 0), (76, 2, 156), ink, 1, 12, 1.2)
top((0, 12, -75), (20, .8, 1.6), 0x535867, 0, .6, .2)
for i in range(-9, 10):
    arc([(i, 12.3, -75), (i, 12.56, -75)], .33, ink, 1, 5)
for x, z, l in [(40, -24, 24), (-40, -33, 11), (-40, -18, 11)]:
    top((x, 6, z), (2.7, 3.4, l), 0x516176, 0, 1.2, .5)
for x in [-25, 25]:
    for i in range(-3, 4):
        panel((x + i * 2.3, 5, 80), (1.5, 1.5, .5), ink, 1, .2, .7)
panel((0, 5, 80), (11, 3, .6), ink, 1, .2, 1.2)
bake('Handset')

# The employee pass is still on its woven lanyard, resting on the sill.
top((0, 2, 0), (95, 4, 64), navy, 1, 5, 1.1)
top((0, 4, 0), (90, 2.4, 58), 0xEFE3CA, 5, 3, .4)
top((-51, 2, 0), (12, 3.4, 19), silver, 0)
for z in [-4, 4]:
    arc([(-55, 1.8, z), (-60, 3, z), (-68, 3, z)], 1.65, brass, 0, 8, width=Y)
top((-74, 3, 0), (18, 4, 21), 0x4B4A46, 0)
for edge in [-1, 1]:
    rows = []
    for i in range(51):
        t = i / 50
        a = t * 2.1
        x = -79 - 218 * t
        z = edge * (3 + 26 * sin(a)) + 52 * sin(t * 4.7)
        h = .4 + (6 if edge > 0 else 0) * (.5 + .5 * cos(t * 13))
        n = V((.63 * cos(t * 6.4), .24 * sin(7 * t), 1)).normalized()
        q = V((x, h + 2, z))
        rows.append([point(q + n * s, c) for s, c in [(-9, 0x0C223D), (-7, 0x388188),
                     (-6, 0x264058), (6, 0x214760), (7, 0x92C8D0), (9, navy)]])
    skin(rows[::-1], 3, False)
bake('Pass')

# Torn stub of the original transport form. A raised fold across the
# register catches side light, with the left edge trapped under the phone.
rows = []
for j in range(63):
    v = j / 62
    row = []
    for i in range(21):
        u = i / 20
        crease = .82 * exp(-((u - .4) / .047)**2)
        curl = 4.8 * max(0, 1 - ((1 - u) + v) * 3.7)**2
        wave = .32 * sin(7 * u + .92 * cos(6 * v)) + .12 * sin(3 * v + 30 * u)
        x = (u - .5) * 114 - (1.4 * (j % 2) + rng.random() * .52 if i == 20 else 0)
        free = max(0, min(1, (u - .34) * 10))
        y = .19 + (.34 + crease + curl + wave + u * u * .78) * free
        z = (v - .5) * 70
        row.append(point((x, y, z), 0xFFFFFF, (u, 1 - v), 1.23))
    rows.append(row[::-1])
skin(rows, 6, False)
bake('Transfer')
save('morning')

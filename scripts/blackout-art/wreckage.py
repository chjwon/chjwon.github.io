"""Haetae, Kite and Heron | nine instanced debris shapes.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/wreckage.py

Append -- /tmp/wreckage.blend to save an editable inspection spread. The GLB
nodes are all at the origin with geometry centred in metres. Local +Y is the
resting face. Each uses a single shared material with baked vertex colours.
"""

from math import cos, exp, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import rifle as art
from drone import blackout, conduit, ivory, orange, pale, slate_blue
from rifle import (
    BACK, LEFT, TOP, Y, begin, black, bronze, chrome, export_model,
    iron, material, oxide, panel, plate, rotated, slate, smoke, spin, stamp,
    stud, tick, titanium,
)

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/wreckage.glb"
rng = Random(741)
finish = material("Wreck", 0xffffff, .35, .39, .73)
finish.name = "Haetae_Salvage"
ash = finish, 0x372d27
char = finish, 0x221e1a
soil = finish, 0x57432f
tin = finish, 0xc8b697
copper = finish, 0xe78946
strand = finish, 0xffb870
board = finish, 0x1c4942
seal = finish, 0xb2431b
glass = finish, 0x385467
shale = finish, 0x142433
glint = finish, 0x9cc7d5
sapphire = finish, 0x537686
origin = Vector((0, 0, 0))
for image in (art.texture, art.satin, art.patina):
    image.scale(112, 112)
    image.pack()


def point(radius, angle, height):
    return Vector((radius*cos(angle), height, -radius*sin(angle)))


def annulus(section, segments, start, end, distort):
    """Turn a strip profile until the fracture, then cap the exposed rims."""
    rows = []
    for i in range(segments+1):
        a = start + (end-start)*i/segments
        row = [art.part.vertex(distort(point(r, a, y), i, j, segments))
               for j, (y, r, _) in enumerate(section)]
        if rows:
            prev = rows[-1]
            for j, (_, _, paint) in enumerate(section):
                # Blistered soot and scorched raw edge near the break.
                if i in (1, segments):
                    paint = rng.choice((ash, iron, char, smoke))
                elif i in (2, segments-1) and rng.random() < .53:
                    paint = soil
                art.part.face((prev[j-1], row[j-1], row[j], prev[j]), paint)
        rows.append(row)
    art.part.face(rows[0], titanium)
    art.part.face(rows[-1][::-1], ash)


def wire(jacket, knots, end, radius):
    """Bared conductors split into crimped strands at the sheared end."""
    conduit(jacket, knots, radius, 6)
    p, q = Vector(knots[-1]), Vector(end)
    conduit(copper, [Vector(knots[-2]).lerp(p, .8), p, p.lerp(q, .51)], radius*.64, 5)
    for sign in (-1, 1):
        conduit(strand if sign < 0 else copper,
                [p.lerp(q, .37), p.lerp(q, .68)+Y*(sign*radius*.58),
                 q+Vector((sign*radius, sign*radius, rng.uniform(-5, 6)))], radius*.27, 4)


def burn(p, hx, hz, depth):
    """Muddy lower edges and a localised falloff around the blast mark."""
    x, y, z = p
    spot = exp(-((x-hx)**2+(z-hz)**2) / (depth**2))
    floor = max(0, min(1, .13-y*.011))
    v = max(.1, 1-.84*spot-.41*floor)
    return v, v*(1-.14*floor), v*(1-.25*floor)


def complete(name, scorch):
    batch = art.part
    # Resolve material variation into vertex colour for instanced draws.
    batch.surfaces = [(finish, rgb) for _, rgb in batch.surfaces]
    batch.points = [tuple(c/2 for c in p) for p in batch.points]
    batch.finish(name)
    obj = bpy.data.objects[name]
    mesh = obj.data
    bounds = [Vector(p) for p in obj.bound_box]
    center = (bounds[0]+bounds[6])*.5
    colors = mesh.color_attributes.active_color.data
    for loop in mesh.loops:
        p = mesh.vertices[loop.vertex_index].co*2
        dye = burn((p.x, p.z, -p.y), *scorch)
        col = colors[loop.index]
        col.color = tuple(value*factor for value, factor in zip(col.color, dye))+(1,)
    mesh.transform(Matrix.Scale(.002, 4) @ Matrix.Translation(-center))
    mesh.update()
    print(name, "XYZ mm", tuple(round(d*2, 2) for d in
                              ((bounds[6]-bounds[0]).x, (bounds[6]-bounds[0]).z, (bounds[6]-bounds[0]).y)))


def motor():
    # Match the patrol's duct section, with a collapsed intake and an
    # open bite on the right. The rolled lip splits into jagged strips.
    def crush(p, i, j, n):
        split = max(0, 1-min(i, n-i)/3)
        dent = exp(-((i-6)/2.3)**2)
        return p + Vector((-16*dent+split*rng.uniform(-17, 12),
                           -18*dent*max(0, (p.y+55)/130)+split*rng.uniform(-13, 10),
                           -21*dent+split*rng.uniform(-19, 18)))

    annulus([(-61, 184, black), (-67, 216, iron), (-48, 232, slate),
             (-34, 236, ivory), (-11, 237, orange), (40, 236, ivory),
             (57, 223, pale), (69, 207, smoke), (64, 190, titanium),
             (48, 182, iron)], 26, .29, tau-.57, crush)
    for a in (1.15, 2.1, 2.96, 3.92, 4.91):
        radial = point(1, a, 0)
        frame = Y.cross(radial), Y, radial
        panel(iron, radial*233, frame, 27, 104, 14, 5)
        stud(black, radial*207+Y*67, TOP, 9, 7, 6)
    # The motor housing is still hanging from two of the three stators.
    for a in (2.46, 4.62):
        plate(slate, (0, -39, 0), rotated(TOP, a),
              [(8, -19), (183, -28), (191, 6), (43, 16)], 22)
    spin(iron, origin, TOP, [(-68, 0), (-68, 38), (-57, 55), (24, 55),
                             (43, 47), (48, 29), (48, 0)], 16)
    stud(oxide, (0, 46, 0), TOP, 34, 8, 12)
    stud(black, (0, 51, 0), TOP, 18, 7, 8)
    # Four swept blades remain. The fifth is torn away halfway down.
    for blade in range(1, 6):
        a = blade*tau/7
        rings = []
        for j, (r, sweep, chord) in enumerate(((39, 0, 17), (91, .07, 29),
                                              (143, .21, 25), (169, .31, 14))):
            if blade == 1 and j > 1:
                break
            center = point(r, a+sweep, 9+j*5*(1 if blade % 2 else -1))
            normal = point(1, a+sweep, 0)
            span = Y.cross(normal)*chord+Y*10
            corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            rings.append([art.part.vertex(center+span*u+Y*(3.5*v)) for u, v in corners])
        for k, (r1, r2) in enumerate(zip(rings, rings[1:])):
            for j in range(4):
                art.part.face((r1[j-1], r1[j], r2[j], r2[j-1]),
                              orange if k == 2 else slate if j == 3 else iron)
        art.part.face(rings[-1], ash if blade == 1 else smoke)
    # Bent commutator covers and a severed copper lead.
    plate(ash, (0, 53, 0), TOP,
          [(-50, -23), (-31, -44), (5, -39), (-17, -29), (-4, -21),
           (-29, -10), (-19, 14), (-33, 35), (-52, 15)], 7)
    wire(orange, [(186, 8, 151), (186, 12, 119), (199, 23, 77),
                  (224, 17, 54), (232, 8, 16)], (218, 25, -12), 7)
    wire(black, [(190, 19, -92), (199, 13, -45), (165, 27, -19),
                 (134, 33, -21)], (120, 46, -4), 6)
    complete("Motor", (198, 53, 96))


def lens():
    # Turned camera pack, including the recessed iris below the glass.
    spin(iron, origin, TOP, [(-76, 0), (-76, 178), (-58, 207),
                             (37, 211), (54, 188), (55, 0)], 24)
    spin(black, origin, TOP, [(-34, 205), (-34, 212), (31, 212),
                              (31, 205)], 52, False, 9)
    stud(shale, (0, 56, 0), TOP, 174, 7, 24)
    stud(blackout, (0, 60, 0), TOP, 86, 5, 16)
    stud(seal, (0, 63, 0), TOP, 49, 4, 14)
    stud(blackout, (0, 65, 0), TOP, 36, 3, 12)
    for i in range(9):
        a = tau*i/9
        tick(smoke, point(70, a, 63.3), TOP, 46, 2.7, a+.45)

    def twist(p, i, j, n):
        split = max(0, 1-min(i, n-i)/3)
        return p + Vector((split*5, -split*(rng.uniform(4, 28)), split*rng.uniform(-9, 8)))

    annulus([(31, 168, black), (35, 213, slate), (44, 219, titanium),
             (60, 215, slate), (76, 205, iron), (79, 185, black),
             (79, 174, seal), (75, 168, chrome)], 25, .75, tau+.36, twist)
    # Irregular separated facets share a fracture centre offset from the
    # axis. Missing wedges expose the real diaphragm beneath the cover.
    impact = Vector((57, 0, -42))
    corners = []
    n = 24
    for i in range(n):
        a = tau*(i+rng.uniform(-.24, .24))/n
        rim = point(168, a, 0)
        corners.append([impact.lerp(rim, factor) for factor in
                        (rng.uniform(.13, .26), rng.uniform(.48, .67), 1)])
    for i in range(n):
        for band in range(2):
            if (i in (2, 3, 4, 5) and band == 0) or i in (1, 23):
                continue
            quads = [corners[i-1][band], corners[i-1][band+1],
                     corners[i][band+1], corners[i][band]]
            c = sum(quads, origin.copy()) / 4
            h = rng.uniform(68, 74)
            base = [p.lerp(c, .063)+Y*(h+rng.uniform(-1, 2)) for p in quads]
            high = [art.part.vertex(p) for p in base]
            low = [art.part.vertex(p-Y*5) for p in base]
            paint = rng.choice((shale, glass, glass, sapphire, black))
            art.part.face(high, paint)
            for j in range(4):
                art.part.face((low[j-1], low[j], high[j], high[j-1]), glint if j < 2 else smoke)
            if i % 3:
                reflected = [art.part.vertex(base[j].lerp(base[(j+2)%4], .043)+Y*.4)
                             for j in (0, 1)]
                art.part.face((high[0], high[1], reflected[1], reflected[0]), glint)
    for i in range(16):
        a = tau*i/16
        if i not in (1, 2):
            tick(oxide if i % 4 else tin, point(194, a, 80), TOP, 11, 5, a)
    # Exposed bayonet connector and torn ribbon cable, visible as the
    # camera cartridge tumbles. Either side can now land face down.
    stud(slate, (0, -78, 0), TOP, 141, 8, 24, 2)
    stud(black, (0, -84, 0), TOP, 121, 6, 24)
    panel(board, (0, -89, 0), TOP, 178, 159, 9, 21)
    for i in range(7):
        panel(slate_blue, (-27+i*14, -97, 6), TOP, 7, 118, 17, 2)
    for x in (-69, 69):
        panel(iron, (x, -96, 1), TOP, 28, 96, 16, 6)
        for z in (-34, -12, 10, 32):
            panel(strand, (x, -104, z), TOP, 14, 10, 2)
    for i in range(8):
        angle = i*tau/8
        stud(titanium, point(157, angle, -78), TOP, 9, 7, 6)
        panel(seal if i % 3 else tin, point(132, angle, -83), TOP, 17, 61, 8, 2, 0, angle)
    wire(seal, [(-51, -93, -57), (-38, -104, -83), (33, -109, -109),
                (104, -96, -99)], (133, -112, -63), 8)
    complete("Lens", (152, -103, 79))


def plate_shard():
    # A recognizable slice of the 07 brow, resting against its hinge.
    plate(iron, (0, -8, 0), TOP,
          [(-153, -58), (99, -68), (157, -26), (125, -12),
           (142, 35), (87, 64), (-141, 69)], 34, 6)
    plate(ivory, (0, 10, 0), TOP,
          [(-166, -28), (-130, -69), (-62, -77), (96, -71), (168, -48),
           (121, -29), (141, -10), (107, -7), (157, 23), (127, 28), (162, 58),
           (81, 76), (-104, 70), (-153, 46)], 25, 3.4)
    plate(orange, (0, 23, 0), TOP, [(-119, -63), (-79, -68),
                                    (-49, 66), (-86, 65)], 2)
    tick(seal, (-108, 24, 0), TOP, 6, 122, -.24)
    stamp(black, (11, 24, 3), TOP, "07", 60, .72)
    # Torn return lip: each strip bends around a different crease.
    for i, (base, rise, bend) in enumerate(((113, 19, 5), (107, 7, 22), (121, 25, -3))):
        z = -30+31*i
        top = [Vector((base, 21, z-13)), Vector((base+5, 21, z+11)),
               Vector((161, 22+rise, z+bend+5)), Vector((172, 22+rise, z+bend-8))]
        upper = [art.part.vertex(p) for p in top]
        lower = [art.part.vertex(p-Y*4) for p in top]
        art.part.face(upper, pale if i != 1 else char)
        art.part.face(lower[::-1], ash)
        for j in range(4):
            art.part.face((lower[j-1], lower[j], upper[j], upper[j-1]), chrome)
    stud(iron, (-138, 22, -9), TOP, 15, 8, 10)
    stud(titanium, (-138, 27, -9), TOP, 9, 6, 6)
    # Flaked paint and a wandering fracture across the white enamel.
    for x, z, length, angle in [(94, 9, 45, .3), (68, 11, 22, -.79),
                                (42, 10, 33, .41), (17, 8, 22, -.78),
                                (2, 9, 15, .76), (57, 31, 29, 1.23)]:
        tick(char, (x, 24.5, z), TOP, length, 3, angle)
    for _ in range(21):
        tick(rng.choice((iron, soil, smoke)), (rng.uniform(57, 102), 24, rng.uniform(-48, 59)),
             TOP, rng.uniform(4, 14), rng.uniform(1.2, 5), rng.uniform(-1, 1))
    for i in range(4):
        panel(slate, (-90+i*43, -27, -3), TOP, 20, 96, 20, 6)
    # Broken hinge stub and a scorched connector left on the underside.
    stud(iron, (-131, -21, -12), BACK, 15, 73, 10)
    stud(bronze, (-131, -21, 25), BACK, 9, 11, 8)
    panel(board, (85, -23, -10), TOP, 54, 52, 11, 7)
    panel(black, (85, -30, -10), TOP, 24, 28, 9)
    for i in range(5):
        panel(tin, (70+i*7, -29, 10), TOP, 4, 9, 5)
    wire(black, [(81, -17, 22), (105, -27, 34), (126, -20, 57)],
         (142, -7, 60), 4)
    wire(seal, [(75, -11, 35), (121, -13, 59), (156, -26, 74)],
         (174, -21, 68), 5)
    complete("Plate", (129, -14, 66))


def core():
    # The service side of the battery tray has burst open, exposing the
    # routing board, heat exchanger and two neighbouring cell sleeves.
    panel(iron, (0, -30, 0), TOP, 378, 322, 158, 34, 12)
    panel(slate_blue, (0, -98, 0), TOP, 332, 299, 44, 34, 7)
    for i in range(5):
        panel(black, (0, -119, -90+45*i), TOP, 247, 19, 12, 4)
    panel(blackout, (0, 42, 0), TOP, 345, 275, 44, 13, 5)
    panel(board, (25, 65, 5), TOP, 264, 223, 12, 10)
    panel(black, (19, 73, -16), TOP, 87, 99, 16, 7)
    panel(smoke, (19, 80, -16), TOP, 71, 86, 5, 4)
    for j in range(6):
        for s in (-1, 1):
            tick(oxide, (19+s*58, 72, -52+j*14), TOP, 26, 5)
        panel(slate, (-13+j*13, 93, -16), TOP, 7, 78, 25)
    for i in range(3):
        x = 91+i*24
        panel(black, (x, 77, -50), TOP, 16, 61, 14)
        for z in (-90, -10, 15, 47, 63):
            tick(tin, (x, 72, z), TOP, 12, 6)
    for x in (-77, -31, 17):
        stud(bronze, (x, 94, 73), TOP, 17, 47, 10)
        stud(smoke, (x, 118, 73), TOP, 13, 4, 10)
        tick(black, (x, 121, 73), TOP, 17, 3, .73)
    for x in (-152, -97):
        stud(seal if x < -100 else ash, (x, 69, -21), BACK, 29, 222, 12)
        stud(copper, (x, 69, 91), BACK, 19, 8, 10)
    plate(pale, (0, -10, 153), BACK,
          [(-174, -57), (139, -57), (173, -39), (138, -3), (153, 25),
           (95, 13), (47, 58), (-27, 48), (-57, 83), (-159, 68)], 23, 4)
    tick(orange, (-107, -6, 166), BACK, 44, 108, -.22)
    panel(black, (1, -20, 165), BACK, 139, 57, 7, 6)
    stamp(pale, (1, -20, 170), BACK, "HV-7", 27)
    for i in range(4):
        panel(smoke, (-187, -23, -74+i*49), LEFT, 27, 106, 18, 5)
    wire(orange, [(147, 20, 24), (182, 57, 38), (199, 70, 15),
                  (202, 86, -55), (185, 93, -101)], (154, 112, -128), 10)
    wire(black, [(105, 66, 86), (141, 94, 101), (161, 100, 80),
                 (173, 101, 42)], (206, 89, 27), 7)
    wire(copper, [(-113, 26, -120), (-110, 83, -139), (-82, 106, -152),
                  (-21, 88, -143)], (2, 113, -132), 6)
    complete("Core", (128, 61, 99))


def kite_skid():
    """The yellow fork shears off at the drive strut, leaving torn tape and a skid shoe."""
    safety = finish, 0xff8424
    graphite = finish, 0x232f3e
    # Angled strike shoe flattened against the road, right handed in the display.
    plate(graphite, origin, TOP, [(-261, 63), (-214, 88), (-72, 83), (219, 14),
                                  (252, -62), (115, -69), (-211, -15), (-225, 23)], 88, 6)
    plate(safety, (0, 39, 0), TOP, [(-219, 84), (-59, 94), (210, 17),
                                  (173, -45), (99, -53), (-169, 3), (-189, 24),
                                  (-208, 26), (-190, 52), (-232, 54)], 53, 8)
    f = rotated(TOP, -.249)
    for i in range(3):
        tick(black, (21+i*39, 66, -25+i*10), f, 22, 103, .19)
    for i in range(4):
        panel(iron, (-141+i*24, 66, -52+i*4), f, 15, 42, 3, 2)
    # A laminated carbide skid. Fracture lines break the silhouette at its end.
    plate(iron, (0, 33, 0), TOP, [(153, -53), (195, 43), (225, 38), (283, -31),
                                 (270, -52), (302, -101), (216, -99)], 71, 4)
    plate(chrome, (0, 70, 0), TOP, [(207, 14), (224, 23), (277, -32), (261, -45),
                                   (287, -94), (251, -61)], 11, 3)
    stud(black, (196, 72, -8), TOP, 18, 9, 10)
    stud(titanium, (196, 77, -8), TOP, 13, 8, 6)
    for z in (-33, -65):
        panel(ash, (-222, 11, z), TOP, 65, 29, 52, 7, 4)
        tick(iron, (-238, 38, z), TOP, 25, 11)
    wire(orange, [(-142, 21, -8), (-177, 33, -29), (-238, 44, -53),
                  (-252, 51, -15)], (-295, 64, -3), 11)
    panel(safety, (-39, -44, -14), f, 341, 65, 14, 11, 4)
    for i in range(5):
        panel(graphite, (-107+i*37, -51, -33+i*9), f, 23, 37, 8, 5)
    stud(titanium, (-165, -50, -48), TOP, 17, 12, 8)
    stud(tin, (96, -52, 15), TOP, 11, 9, 6)
    complete("Kite_Skid", (-209, -48, 117))


def heron_aerial():
    """Ceramic sniper pylon with bent antenna, segmented blue array and a split feed rail."""
    blue = finish, 0x446992
    ice = finish, 0xd3e2e6
    cyan = finish, 0x81c0e0
    navy = finish, 0x1f3047
    plate(navy, origin, TOP, [(-85, -179), (-71, 143), (-59, 180), (24, 215),
                              (71, 187), (81, -93), (53, -143), (21, -120),
                              (15, -156), (-11, -124), (-24, -175)], 109, 7)
    plate(ice, (0, 47, 0), TOP, [(-69, -91), (-74, 139), (-34, 194), (37, 208),
                                  (57, 161), (64, -82), (14, -93), (31, -71),
                                  (-11, -85), (-38, -56), (-37, -98)], 56, 6)
    panel(blue, (-8, 74, -23), TOP, 86, 296, 29, 26, 6)
    panel(blackout, (-8, 87, -23), TOP, 44, 257, 22, 13, 4)
    for i in range(6):
        panel(cyan if i > 2 else glass, (-8, 98, 77-i*40), TOP, 28, 29, 6, 2)
    for i in range(3):
        panel(blue, (71, 13, -49-i*43), TOP, 73, 23, 147, 4, 3)
    for x in (-34, 31):
        stud(slate, (x, 74, -167), TOP, 10, 8, 8)
        stud(tin, (x, 78, -167), TOP, 7, 5, 6)
    conduit(titanium, [(1, 3, -177), (3, 4, -212), (11, 1, -244),
                       (67, -6, -289)], 12, 8)
    stud(blue, (10, 1, -242), TOP, 16, 31, 8)
    wire(black, [(-45, 0, 132), (-47, 53, 82), (-12, 52, 111),
                 (9, 56, 160)], (-38, 58, 201), 9)
    wire(cyan, [(37, 24, 93), (52, 26, 126), (11, 33, 168),
                (19, 41, 201)], (54, 61, 225), 7)
    panel(blue, (-12, -53, -24), TOP, 103, 296, 19, 18, 6)
    for i in range(7):
        panel(slate, (-12, -59, 54-i*19), TOP, 86, 12, 23, 4)
    panel(ice, (-12, -66, -126), TOP, 66, 46, 11, 8, 3)
    stud(black, (-12, -73, -126), TOP, 13, 7, 8)
    complete("Heron_Aerial", (-24, 128, 109))


def haetae_guard():
    """Skived cheek armour. A torn black carrier exposes the raw titanium backing plate."""
    plate(iron, origin, TOP, [(-86, -182), (-112, 114), (-65, 195), (41, 189),
                              (77, 146), (93, -157), (34, -117), (7, -178),
                              (-8, -155), (-47, -211)], 64, 8)
    plate(slate_blue, (0, 31, 0), TOP, [(-98, 103), (-76, 193), (-22, 217),
                                        (58, 161), (87, -91), (46, -156),
                                        (7, -122), (-44, -96), (-80, -124)], 58, 13)
    panel(black, (0, 61, -9), TOP, 89, 263, 19, 23, 6, -.13)
    for i in range(5):
        panel((finish, 0xffad23) if i % 2 == 0 else orange, (-13+6*i, 73, 73-39*i),
              TOP, 58, 21, 10, 3, 2, .26)
    for x, z in [(-41, -154), (38, 105)]:
        stud(black, (x, 59, z), TOP, 14, 10, 10)
        stud(titanium, (x, 67, z), TOP, 10, 10, 6)
    for i in range(5):
        panel(titanium, (-81+i*29, 33, 135+i%2*14), TOP, 17, 73+i*3, 13, 2, 2, -.2+i*.08)
    wire(black, [(9, 26, 116), (-24, 54, 140), (7, 52, 179),
                 (41, 48, 192)], (62, 59, 175), 6)
    panel(slate_blue, (0, -33, -9), TOP, 123, 236, 23, 25, 6)
    for i in range(4):
        panel(oxide, (-2, -44, -53+i*28), TOP, 81, 13, 17, 4, 2)
    for z in (-84, 76):
        panel(orange, (-4, -46, z), TOP, 82, 24, 17, 6, 2)
    complete("Haetae_Guard", (-5, 138, 131))



def split_edge(name, rim, center, crown, edge, back):
    """One torn sliver, with a chipped bright bevel and a different underside."""
    part = art.part
    top = part.vertex(Vector(center))
    bottom = part.vertex(Vector((center[0], -2, center[2])))
    outer, inner, base = [], [], []
    for x, y, z in rim:
        outer.append(part.vertex(Vector((x, y, z))))
        inner.append(part.vertex(Vector((.87*x, y+2, .87*z))))
        base.append(part.vertex(Vector((.91*x, y-4, .91*z))))
    for i in range(len(rim)):
        j = (i + 1) % len(rim)
        part.face((top, inner[i], inner[j]), crown[i % len(crown)])
        part.face((inner[i], outer[i], outer[j], inner[j]), edge[i % len(edge)])
        part.face((outer[i], base[i], base[j], outer[j]), edge[(i+1) % len(edge)])
        part.face((bottom, base[j], base[i]), back[i % len(back)])
    complete(name, (-23, 11, 18))


def spall():
    # The enamel flakes away from a folded titanium lip. Keep the torn
    # corner asymmetric so the tumbling silhouette changes at each bounce.
    split_edge("Spall", [
        (-42, 5, 0), (-29, 2, 7), (-22, -1, 15), (-13, -3, 12),
        (11, -4, 14), (39, 4, 3), (21, 3, 1), (27, 1, -8),
        (12, 2, -13), (-16, 5, -14), (-22, 3, -8),
    ], (-3, 5, -3), (ash, titanium, iron, tin, slate),
        (copper, tin, chrome, strand), (shale, soil, iron))


def optical_shard():
    # A curved triangle of laminated sight glass with two broken corners.
    split_edge("OpticalShard", [
        (-49, 0, -5), (-27, 2, 1), (23, 3, 17), (34, 1, 11),
        (42, -1, -2), (27, 0, -11), (29, 1, -15), (7, 2, -10),
    ], (11, 7, 2), (sapphire, glint, glass, shale),
        (glint, chrome, sapphire), (glass, glint, shale))


def build():
    for draw in (motor, lens, plate_shard, core, kite_skid, heron_aerial, haetae_guard, spall, optical_shard):
        begin()
        draw()
    export_model(DEST)


def studio(destination):
    """Spread the damaged components on a neutral floor after the runtime export."""
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Inspection")
    scene.world.color = (.11, .14, .18)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    for name, x, y, angle in [
        ("Lens", -.376, .236, .23), ("Core", .194, .182, -.16),
        ("Motor", .154, -.291, -.36), ("Plate", -.421, -.202, .25),
        ("Kite_Skid", -.451, -.532, .09), ("Heron_Aerial", .684, .21, -.15),
        ("Haetae_Guard", .663, -.365, -.18),
        ("Spall", .376, -.568, .43), ("OpticalShard", .488, -.552, -.15),
    ]:
        obj = bpy.data.objects[name]
        obj.location = (x, y, obj.dimensions.z*.5)
        obj.rotation_euler.z = angle
    nodes, links = finish.node_tree.nodes, finish.node_tree.links
    socket = nodes["Principled BSDF"].inputs["Base Color"]
    source = socket.links[0].from_socket
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1
    links.new(color.outputs["Color"], mix.inputs[6])
    links.new(source, mix.inputs[7])
    links.new(mix.outputs[2], socket)
    bpy.ops.mesh.primitive_plane_add(size=10)
    ground = bpy.context.object
    ground.name = "Inspection ground"
    ground.data.materials.append(material("Slate", 0x283039, .05, .66, 0))
    ground.select_set(False)

    def aim(data, pos):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector((0, -.02, .09))-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    for name, position, tint, power in (
        ("Ceiling", (-1.2, -1.6, 2.4), (.85, .94, 1), 95),
        ("Edge", (1, 1.6, 1.6), (.56, .77, 1), 140),
        ("Amber", (1.35, -1, .35), (1, .46, .18), 37),
    ):
        area = bpy.data.lights.new(name, 'AREA')
        area.energy, area.color, area.size = power, tint, 1.1
        aim(area, position)
    camera = bpy.data.cameras.new("Haetae | Fragments")
    camera.type = "ORTHO"
    camera.ortho_scale = 1.94
    scene.camera = aim(camera, (.13, -1.28, 2.22))
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)


if __name__ == "__main__":
    build()
    if "--" in sys.argv:
        studio(Path(sys.argv[sys.argv.index("--")+1]).resolve())

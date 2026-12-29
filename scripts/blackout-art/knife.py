"""K-03 rescue tool and work gloves. Rebuild in the repository root:

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/knife.py

All measurements use the viewmodel millimetre frame. Y follows the blade.
Right and left palms seat on the wrist transforms. The left fingers turn
about their own metacarpal pivot while drawing the hand out of the cut.
"""
from math import sin, cos, pi, tau, copysign
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rifle as r
from rifle import (
    BACK, LEFT, RIGHT, TOP, X, Y, Z, begin, brighter, fastener, ink, iron,
    ivory, panel, plate, rotated, slate, smoke, stamp, tick, titanium,
)

DEST = r.DEST.with_name("knife.glb")


def finish_tiles():
    """Cross-grain grinding and the coarser, raised weave of a rescue glove."""
    rand = np.random.default_rng(73)
    y, x = np.mgrid[0:128, 0:128]

    def tile(label, relief, tint):
        a = np.roll(relief, 1, 1) - np.roll(relief, -1, 1)
        b = np.roll(relief, 1, 0) - np.roll(relief, -1, 0)
        one = np.ones_like(a)
        vector = np.stack([a, b, one], -1) / np.sqrt(1+a*a+b*b)[..., None]
        shade = np.clip(tint, .36, 1)
        r.texture = r.bitmap(label + " relief", .5+.5*vector, True)
        r.patina = r.bitmap(label + " wear", np.stack([shade]*3, -1), False)
        r.satin = r.bitmap(label + " roughness", np.stack([one, 1.48-.83*shade, one], -1), True)

    grinding = rand.normal(0, .044, (128, 1)) + rand.normal(0, .032, y.shape)
    for i in range(85):
        a, b = rand.integers(0, 128, 2)
        u = np.arange(rand.integers(8, 118))
        grinding[(a+(u*rand.normal(0, .09)).astype(int)) % 128, (b+u) % 128] += rand.uniform(-.23, .15)
    tile("Hone", grinding, .91+grinding)
    ground = r.material("Grind", 0xffffff, .68, .31, .54)
    ground.name = "K03_Grind"
    edge = r.material("Edge", 0xffffff, .48, .19, .17)
    edge.name = "K03_Edge"
    nap = .155*np.sin(tau*(x+y)/12.8)*np.sin(tau*(x-y)/12.8)
    nap += rand.normal(0, .068, x.shape)
    tile("Twill", nap, .83+nap-0.11*(np.minimum(x%32,y%32)<2))
    cloth = r.material("Weave", 0xffffff, .012, .77, .89)
    cloth.name = "K03_Twill"
    return ground, edge, cloth


GRIND, EDGE, CLOTH = finish_tiles()
flame = r.print_ink, 0xff771b
gold = r.steel, 0xbb8350
charcoal = r.steel, 0x373e40
black = r.steel, 0x1d2225
rubber = r.composite, 0x242628
guard = r.composite, 0x353737
suede = r.composite, 0x655745
hide = r.composite, 0x51483d
fabric = CLOTH, 0x5a5e54
trim = CLOTH, 0x373931
thread = r.composite, 0xc1ad84


def blade(part):
    # Every section has separate flats for the polished edge, concave
    # grind, blade face, thumb channel and the chamfer at the spine.
    rows = [
        (68, -18, 21, 1), (85, -18, 21, 1), (91, -18, 21, 1),
        (94, -15.7, 21, 1), (97, -15.6, 21, 1), (101, -21.5, 21, 1),
        (108, -22, 21, 1), (127, -22, 21, 1), (151, -22, 21, 1),
        (167, -21.7, 21, 1), (178, -21, 21, 1), (184, -20.2, 21, 1),
        (189, -19.5, 20.8, 1), (195, -18.5, 19.2, .98),
        (202, -17, 16.8, .94), (213, -14.1, 13.8, .84),
        (224, -10, 11.3, .74), (234, -5.2, 9.2, .58),
        (243, .1, 7.7, .35),
    ]
    bands = [
        (0, .11, EDGE, 0xfffdf1), (.049, .7, GRIND, 0xdce2e0),
        (.122, 1.63, GRIND, 0xd2d7d1), (.235, 2.74, GRIND, 0xbfc5c1),
        (.316, 3.57, EDGE, 0x969e9f), (.335, 3.76, r.steel, 0x545b5f),
        (.632, 3.76, GRIND, 0x999f9c), (.658, 3.11, r.steel, 0x252b2f),
        (.685, 2.46, r.steel, 0x12181d), (.775, 2.46, r.steel, 0x3a3f42),
        (.801, 3.11, GRIND, 0x9b978c), (.826, 3.76, r.steel, 0x646b6c),
        (.948, 3.76, EDGE, 0xb8b9b3), (1, 2.28, GRIND, 0x575b5f),
    ]
    sides = []
    tip = part.vertex(V((6, 251, 0)))
    for sign in [1, -1]:
        grid = []
        for y, left, right, scale in rows:
            line = []
            for k, (f, z, _, _) in enumerate(bands):
                if y <= 94 and k < 5:
                    z = 3.76 if k else 3.02
                if y <= 91 or y >= 202:
                    if 6 <= k <= 11:
                        z = 3.76
                if y > 184 and k >= 11:
                    # Swedge breaks across the spine near the point.
                    q = min(1, (y-184)/15)
                    f -= q * (.036 if k == 12 else 0)
                    if k > 11:
                        z -= q * (2.5 if k == 12 else 2.04)
                line.append(part.vertex(V((left+(right-left)*f, y, max(.09, z*scale)*sign))))
            grid.append(line)
        sides.append(grid)
        for j, a in enumerate(grid):
            b = grid[j+1] if j+1 < len(grid) else None
            y = rows[j][0]
            for k, (_, _, mat, code) in enumerate(bands[:-1]):
                face = (a[k], a[k+1], b[k+1], b[k]) if b else (a[k], a[k+1], tip)
                material = mat, code
                if y < 94 and k <= 4 or (y < 91 or y >= 202) and 6 <= k <= 10:
                    material = r.steel, 0x545b5f
                if y >= 184 and k >= 11:
                    material = GRIND, 0xa6aba9
                part.face(face[::sign], material)
    for j, (a, b) in enumerate(zip(*sides)):
        for k in [0, -1]:
            c, d = (side[j+1][k] for side in sides) if j+1 < len(rows) else (tip, tip)
            face = (a[k], c, d, b[k]) if c != d else (a[k], tip, b[k])
            part.face(face if k == 0 else face[::-1], (EDGE, 0xf7f6ed) if k == 0 else slate)

    # Stepped jimping behind the swedge. A narrow yellow witness mark
    # and engraved centimetre scale identify the safe thumb rest.
    for j in range(9):
        y = 79+5.24*j
        plate(slate, (20.9, y, 0), BACK, [(-2,-2),(2,-1.3),(2.9,1.7),(-2,2)], 5.6, .47)
        tick(titanium, (23.5, y+.21, 0), RIGHT, 4.6, 1.06)
    vertical = rotated(BACK, pi/2)
    for j in range(28):
        tick(ink, (16.9, 125+2*j, 3.88), BACK, 3.6 if j % 5 == 0 else 1.55, .37)
    stamp(ivory, (4.5, 86.8, 3.9), BACK, "K-03", 5.95, .72)
    stamp(ink, (2, 79.4, 3.9), BACK, "SEOUL / 174", 2.4)
    for x, y, w, h in [(-12, 86, 7, 2.42), (-12, 86, 2.42, 7)]:
        tick(flame, (x, y, 3.91), BACK, w, h)
    for i in range(3):
        tick(flame, (-1, 103.25+i*6.55, 3.9), BACK, 10.95, 3.56, -.39)
    stamp(ivory, (-1.6, 139, 3.9), vertical, "RESCUE", 4.95, .7)
    stamp(ink, (2.9, 139, 3.9), vertical, "HAEJIN  07", 2.02)
    # Bright fretting along the shoulders of the fuller, scuffing from
    # the sheath and short scratches through the dark oxide.
    for j in range(94):
        x, y = r.rng.uniform(-6, 3.4), r.rng.uniform(104, 168)
        if j < 50:
            x = r.rng.choice([-6.94, 5.05, 13.93]) + r.rng.uniform(-.23, .23)
        tick(r.rng.choice([smoke, titanium, charcoal]), (x, y, 3.83), BACK,
             r.rng.uniform(.201, .34), r.rng.uniform(.35, 4.8), r.rng.uniform(-.7, .33))


def handle():
    plate(iron, (0, 0, 0), BACK, [(-15, 67), (16, 67), (19, -67), (13, -77),
          (-15, -77), (-19, -70), (-17, -48), (-14, -10)], 23.5, 2)
    for side in (1, -1):
        panel(gold, (0, -6, side*11.4), BACK, 34, 121, 3.3, 4, 1.1)
        panel(rubber, (0, -6, side*13.4), BACK, 33, 118, 6, 5.8, 2.75)
        for i in range(18):
            panel(guard, (0, 46-6*i, side*16.31), BACK, 27, 3.8, 2.11, 1, .74, -.29)
    for y in [-49, 36]:
        fastener((0, y, 17.35), BACK, 5.8, gold)
    panel(black, (0, -70, 0), BACK, 43, 19, 29, 6, 3)
    panel(flame, (0, -63, 0), BACK, 39, 3.6, 28, 1.3, .9)
    r.stud(titanium, (8, -71, 0), BACK, 6.3, 31, 24, .8)
    r.stud(black, (8, -71, 0), BACK, 4.44, 31.6)
    panel(guard, (0, 52, 0), BACK, 41, 13, 34, 4, 2.5)
    panel(flame, (0, 54, 0), BACK, 41, 4, 33.6, 1.5, 1)
    # Swept quillons, insulated bumper and a brass ferrule encircling the tang.
    profile = [(-39,71),(-35,63),(-20,57),(18,57),(34,59),(38,64),
               (38,70),(33,76),(27,74),(22,71),(-21,71),(-27,75),(-36,79),(-40,77)]
    plate(charcoal, (0,0,0), BACK, profile, 27, 2.35)
    plate(black, (0,0,13.5), BACK,
          [(-37,72),(-33,66),(-17,60),(28,60),(34,64),(32,70),(21,68),
           (-21,68),(-33,74)], 3.5, 1.15)
    panel(gold, (0, 71, 0), BACK, 45, 5.8, 16, 2, 1.45)
    panel(slate, (0, 74, 0), BACK, 43, 3.3, 12, 1, .82)
    for x, y in [(29,65),(-31,70)]:
        fastener((x,y,15.4), BACK, 3.28, titanium)
    for i in range(3):
        panel(flame, (10+4.7*i,64,15.32), BACK, 2.6, 6.7, .51, .5, .17, -.35)
    for i in range(9):
        panel(smoke, (-20+i*2.82,64,15.32), BACK, 1.39, 4.43, 1.39, .4, .33, -.24)


def sweep(rows, axis, surface, segments=16, exponent=.84):
    """Carry an oval cross section along a finger, rolled seam or wrist."""
    def power(x):
        return copysign(abs(x)**exponent, x)

    part = r.part
    frames = []
    centres = [V(row[:3]) for row in rows]
    for i, (p, row) in enumerate(zip(centres, rows)):
        tangent = (centres[min(i+1, len(rows)-1)]-centres[max(i-1, 0)]).normalized()
        across = tangent.cross(axis).normalized()
        axis = across.cross(tangent).normalized()
        ring = []
        for j in range(segments):
            angle = tau*j/segments
            offset = axis * (power(cos(angle))*row[3]) + across * (power(sin(angle))*row[4])
            ring.append(part.vertex(p+offset))
        frames.append(ring)
    part.face(frames[0][::-1], surface)
    for i, (a, b) in enumerate(zip(frames, frames[1:])):
        mat = rows[i][5] if len(rows[i]) > 5 else surface
        for j in range(segments):
            part.face((a[j-1], a[j], b[j], b[j-1]), mat, True)
    part.face(frames[-1], surface)


def piping(path, radius, color=trim, count=6):
    a, b = V(path[0]), V(path[1])
    sweep([(*p, radius, radius) for p in path], (b-a).orthogonal(), color, count, 1)


def stitch(path, color=thread):
    for start, end in zip(path, path[1:]):
        start, end = V(start), V(end)
        count = max(1, round((end-start).length/4.6))
        for i in range(count):
            piping([start.lerp(end, (i+.11)/count), start.lerp(end, (i+.81)/count)], .47, color, 4)


def badge(origin, normal, up, w, h, color, bars=False):
    n = V(normal).normalized()
    a = V(up).cross(n).normalized()
    frame = a, n.cross(a), n
    p = V(origin)
    panel(rubber, p, frame, w, h, 6, 5, 1.31)
    panel(color, p+3*n, frame, w-3.8, h-3.8, 2.3, 3.55, .91)
    if bars:
        for i in [-1,0,1]:
            panel(flame, p+4.2*n+4.65*i*a, frame, 2.41, h*.37, .55, .4, .13, -.35)
    for sign in [-1,1]:
        v = p+3.08*n+sign*(w*.5-1.63)*a
        dp = frame[1]*(h*.5-5.1)
        stitch([v-dp, v+dp])


def right():
    # The palm, ball of the thumb and heel overlap below their binding.
    sweep([(16,-44,46,26,22),(16,-35,40,34,28),(18,-22,33,38,28),
           (20,-9,26,42,28),(22,3,14,42,22),(26,6,-2,42,16),
           (26,6,-11,37,10)], Y, fabric, 24)
    sweep([(13,-32,43,19,18),(11,-19,43,29,20),(7,-4,39,32,22),
           (-4,8,31,28,20),(-16,18,20,21,17),(-24,22,10,15,14)],
          X, hide, 20)
    # A closed claw around the 34 mm grip. The index knuckle is just
    # behind the guard. Each proximal crease narrows the silhouette.
    for i in range(4):
        y = 31-20.1*i
        z = -7.8+i*4.57
        k = [1,1.02,.97,.88][i]
        rows = [(26, 0, 16, 11, 16, fabric), (29, .5, 3, 12, 15, fabric),
                (27, .3, -7, 12, 14), (21, 0, -16, 11, 12),
                (16, -.3, -19, 10.4, 10, guard), (11, -.75, -20.7, 11.7, 11.6),
                (3, -1, -21.4, 11, 11), (-8, -1.5, -20.4, 10.2, 10.9),
                (-16, -2, -17, 11.2, 11.2, hide), (-20, -2.8, -13, 10.7, 11, hide),
                (-23, -3, -7, 10.2, 10, guard), (-23.6, -3.5, -3.8, 9.7, 9.6, rubber),
                (-23.7, -4, 1, 10.5, 10.4, guard), (-22, -4.5, 11, 9.7, 9.6, guard),
                (-19, -5, 15, 8, 8.1, rubber), (-17,-5,17,4,4,rubber)]
        sweep([(x, y+dy, z+dz, w*k, h*k, *tone) for x,dy,dz,w,h,*tone in rows], Y, suede)
        panel(rubber, (40,y,z+1), RIGHT, 24, 16*k, 5.5, 5, 1.4, .16)
        for j in [-1,0,1]:
            panel(trim, (-33,y-4+j*3.9,z+5), LEFT, 15, 2.62, 2.39, 1, .51, -.08)
    # Reinforced thumb: folded zones at the interphalangeal bend, a
    # stitched leather gusset, a high-visibility unit tab on its heel.
    sweep([(-2,7,36,16,18), (-12,12,32,20,18), (-20,17,25,19.7,16),
           (-26,21,14,17,16), (-29,25,8,15.7,15.7,guard), (-30,26,1,14,14,trim),
           (-30,27,-5,14,14), (-29,28,-14,14,14),
           (-27,28,-24,12.4,12.1,guard), (-25,28,-30,10,10,rubber),
           (-24,28,-33,6.5,6.4,rubber)], Y, suede, 20)
    for j in range(4):
        z = -7+j*3.75
        piping([(-42,18,z),(-44,26,z),(-42,34,z),(-38,39,z),(-33,41,z)], 1.58, rubber, 8)
    badge((-35,27,-20), (-1,.22,-.21), (.18,1,-.1), 19, 18, trim)
    path = [(-36,16,24),(-32,13,35),(-22,6,46),(-11,-6,54),(-5,-18,57)]
    piping(path, 1.05)
    stitch([V(p)+V((0,-2.4,.6)) for p in path])
    sweep([(-7,2,51,15,10), (-14,8,45,18,13), (-21,14,39,16,12),
           (-27,18,31,11,10)], Y, guard)
    badge((-18,12,53.2), (-.48,.33,.81), (.24,1,-.21), 30, 27, trim, True)
    # Bellows wrap the thumb at the first knuckle, right where the
    # player's eye sees the change from backing cloth to hide.
    for j in range(3):
        piping([(-37,9+j*4,27), (-36,13+j*4,32), (-33,19+j*4,34),
                (-28,26+j*4,33), (-22,30+j*4,30)], 1.29, rubber, 8)
    sweep([(7,-33,54,10,15),(18,-30,58,14,19),(23,-20,56,18,19),
           (23,-9,49,20,18),(21,3,46,14,14),(20,15,42,8,8)], X, fabric, 16)
    frame = rotated(BACK, .22)
    badge((20,-7,67), (-.08,.54,.84), (.13,1,-.55), 32, 37, fabric)
    for i in range(4):
        panel(guard, (19, -13+6*i, 78-i*3.82), frame, 20, 4.6, 4.9, 2, 1.2)
    stitch([(34,-21,70),(38,-14,64),(40,-6,56),(41,2,45),(41,9,34)])


FLEX = V((-32, 0, -23))


def left():
    # An open guide hand with a broad, leather-lined palm facing the tool.
    sweep([(-44,-32,43,24,23),(-41,-22,34,33,24),(-39,-10,22,39,23),
           (-36,-4,10,43,25),(-34,-2,-2,45,23),(-32,-1,-17,42,17),
           (-31,-2,-25,39,11)], Y, fabric, 22)
    sweep([(-22,-19,29,17,14),(-19,-9,18,32,17),(-18,-4,5,38,17),
           (-15,-1,-10,38,14),(-17,0,-19,29,9)], Y, hide, 20)
    for i in range(4):
        y = 26-i*17
        panel(guard, (-4, y, -4), RIGHT, 26, 15, 6, 4.1, 2.2, -.22)
        panel(hide, (-1.5, y, -3), RIGHT, 21, 9.2, 4, 3, 1.5, -.22)
        panel(rubber, (-53,y,-8), LEFT, 25, 15, 7, 4.2, 2.45, .2)
    sweep([(-37,-9,22,18,18),(-34,5,19,23,23),(-32,20,13,23,20),
           (-35,34,4,18,18),(-35,42,-9,17,16),(-34,48,-19,14,15,trim),
           (-33,50,-24,13,14),(-31,52,-32,15,14),(-29,53,-44,14,14,guard),
           (-26,53,-52,12,13,rubber),(-24,52,-57,9,10,rubber),
           (-23,51,-59,5,6,rubber)], X, suede, 20)
    for j in range(3):
        z = -28+j*4.6
        piping([(-47,47,z),(-46,55,z),(-41,62,z),(-34,65,z),(-23,61,z),(-19,55,z)], 1.63, rubber, 8)
    piping([(-42,37,13),(-34,43,15),(-21,41,18),(-15,33,20),(-12,20,21)], 1.12)
    stitch([(-44,34,15),(-35,40,17),(-22,38.5,21),(-16,31,23),(-13,21,24)])
    sweep([(-32,19,27,15,7),(-33,26,22,17,11),(-37,34,18,13,8)], X, trim)
    badge((-33,29,32), (.12,.56,.85), (.26,.85,-.58), 30, 23, trim, True)
    badge((-35,64.4,-39), (-.23,.97,-.11), (0,.17,1), 18, 20, guard)
    stitch([(-22,33,16),(-21,40,5),(-20,48,-7),(-19,52,-17)])
    piping([(-37,40,20),(-35,44,14),(-33,48,8),(-31,52,1),(-30,54,-5)], 2.1, trim)
    piping([(-9,-6,28),(-12,-17,32),(-21,-28,36),(-33,-35,32)], 1.26)
    stitch([(-8,-3,29),(-11,-15,34),(-21,-24,37),(-32,-32,35)])


def flex():
    for i in range(4):
        k = [1,1.04,.96,.85][i]
        y, z = 30-20*i, -22+1.3*i
        path = [(-36, y,-9,12,14,fabric),(-34,y,z,11.75,13,fabric),
                (-30,y,z-8,11,12),(-25,y,z-19,10.6,11),
                (-23+1.9*i,y,z-25,10,10,trim),(-20+3*i,y,z-30,11,11,guard),
                (-18+4*i,y+1,z-35,10.4,10.4),(-17+6*i,y+2,z-43+i,10.5,10),
                (-15+7*i,y+3,z-48+2*i,9.74,9.4,trim),(-14+8.3*i,y+3,z-52+3*i,10.45,10),
                (-12.5+9*i,y+5,z-58+4*i,9.9,10,guard),(-11+9.4*i,y+6,z-63+5*i,7,8,rubber),
                (-10+9.6*i,y+6,z-65+5*i,4,4,rubber)]
        sweep([(x,u,v,w*k,h*k,*color) for x,u,v,w,h,*color in path], Y, hide)
        panel(rubber, (-38, y, z-10), LEFT, 21, 15*k, 5.5, 4, 2)
        for j in [-1,0,1]:
            panel(guard, (-31+3*i,y+1,z-32+j*4), LEFT, 2.8, 14*k, 4, 1, .73, -.27)
        stitch([(-29+3*i,y+7,z-35),(-23+6*i,y+9,z-44+i),(-19+8*i,y+8,z-52+3*i)])


def finish(name, pivot=None):
    r.part.finish(name)
    obj = bpy.data.objects[name]
    mesh = obj.data
    if pivot is not None:
        obj.location = (pivot.x, -pivot.z, pivot.y)
        for vertex in mesh.vertices:
            vertex.co -= obj.location
    uv = mesh.uv_layers.active.data
    for face in mesh.polygons:
        mat = mesh.materials[face.material_index]
        if mat in (GRIND, EDGE):
            for loop in face.loop_indices:
                x, _, y = mesh.vertices[mesh.loops[loop].vertex_index].co
                uv[loop].uv = (x/44, (y+x*.086)/43)
        if mat == CLOTH:
            for loop in face.loop_indices:
                uv[loop].uv *= 2.37
    mesh.update()


part = begin()
blade(part)
handle()
finish("Knife_Tool")
begin()
right()
finish("Knife_Right")
begin()
left()
finish("Knife_Left")
begin()
flex()
finish("Knife_Flex", FLEX)
r.export_model(DEST)

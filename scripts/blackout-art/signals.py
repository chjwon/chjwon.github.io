"""Gangnam signal heads, steel gantry and LED road luminaires. Millimetres in
the shop, metres in glTF. Use -- path/to/signals.blend for the inspection bay.
"""
from math import cos, sin, pi
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from responders import art, dest, workshop, REAR
from interlock import finish as bake
from rifle import BACK, TOP, RIGHT, X, Y, Z, begin, panel, plate, spin, stud

metal = art.material("Galvanised", 0xFFFFFF, 0.34, 0.45, 0)
metal.name = "SignalEnamel"
iron, zinc, trim, dark, coal, black, grey, cream, ochre, wire = [
    (metal, c) for c in (0x45515A, 0x75818A, 0xBAC1BE, 0x293236, 0x182126, 0x0C1015, 0x566771, 0xEBDCB9, 0xD9A24B, 0x1B2327)
]
red, amber, green, arrow, diffuser, baffle = (0xFF2C16, 0x4D3921, 0x173637, 0x468476, 0xFFE8C6, 0x291D1D)
# Each entry picks a lens type and a local projection in the game's shader.
# Keep the material shared so all instances of a node draw in a single pass.
optics = {}


def finish(name):
    obj = bake(name)
    uv = obj.data.uv_layers.active.data
    for face, (_, pigment) in zip(obj.data.polygons, art.part.surfaces):
        if pigment not in optics:
            for i in face.loop_indices:
                uv[i].uv = (0, 0)
            continue
        kind, origin, u, v = optics[pigment]
        for i in face.loop_indices:
            x, neg_z, y = art.part.points[obj.data.loops[i].vertex_index]
            p = Vector((x, y, -neg_z)) * 3 - origin
            uv[i].uv = (kind * 4 + round(p.dot(u) * 1024) / 1024, round(p.dot(v) * 1024) / 1024)
    optics.clear()
    return obj


def bar(surface, a, b, r, n=6):
    a, b = Vector(a), Vector(b)
    w = (b - a).normalized()
    u = w.orthogonal().normalized()
    # Ends meet a collar or another section. Omit internal caps.
    v = w.cross(u)
    lo, hi = [], []
    for k in range(n):
        p = (u * cos(2*pi*k/n) + v * sin(2*pi*k/n)) * r
        lo.append(art.part.vertex(a + p))
        hi.append(art.part.vertex(b + p))
    for k in range(n):
        art.part.face((lo[k-1], lo[k], hi[k], hi[k-1]), surface, n > 4)


def arc_shield(x, side, lit):
    # Rain hood. The rolled lip projects farther over the top of the lens.
    start = art.part
    last = None
    for k in range(13):
        a = (-.076 + 1.152 * k / 12) * pi
        stem = 364 + 156 * sin(a)
        line = [start.vertex(Vector((x + side * r * cos(a), r * sin(a), z * side)))
                for z, r in ((176, 241), (stem, 234), (stem + 4, 220), (191, 223))]
        if last:
            for i, surface in enumerate((dark, grey, (metal, baffle) if lit else black)):
                start.face((last[i], line[i], line[i+1], last[i+1]), surface, i != 1)
        last = line


def signal():
    begin()
    # Horizontal four-aspect signal. Two opposed copies share a cast spine.
    panel(coal, (0, 0, 0), BACK, 2390, 616, 302, 80, 23)
    for x in (-874, 874):
        panel(iron, (x, 351, 0), BACK, 129, 170, 117, 5)
        stud(zinc, (x, 414, 0), RIGHT, 114, 136, 10)
        stud(trim, (x, 354, 0), BACK, 21, 140, 6)
    for s, face in ((1, BACK), (-1, REAR)):
        panel(trim, (0, 0, s * 149), face, 2354, 587, 26, 67)
        panel(black, (0, 0, s * 167), face, 2322, 559, 24, 56)
        for i in range(4):
            cx = (-840 + 560 * i) * s
            origin = Vector((cx, 0, 0))
            disc = [red, amber, green, green][i]
            # Distinct pigment keys for the two facings, even when their values match.
            key = disc + i * 2 + int(s < 0)
            optics[key] = (i + 1, origin, s * X / 196, Y / 196)
            # The stepped front ring and lens share the same rim. Its back
            # disappears into the housing and needs no return faces.
            for z, r, pigment in [(178, 235, None), (219, 216, iron), (208, 196, grey)]:
                points = [art.part.vertex(origin + z * s * Z + r * (s * X * cos(j * pi / 9) + Y * sin(j * pi / 9)))
                          for j in range(18)]
                if pigment:
                    for j in range(18):
                        art.part.face((outer[j-1], outer[j], points[j], points[j-1]), pigment, pigment == iron)
                outer = points
            art.part.face(points, (metal, key))
            if i == 2:
                plate((metal, arrow + int(s < 0)), (cx, 0, s * 215), face,
                      [(-161, 0), (-19, 123), (-19, 44), (142, 44), (142, -44), (-19, -44), (-19, -123)], 16)
                optics[arrow + int(s < 0)] = (5, origin, s * X / 196, Y / 196)
            arc_shield(cx, s, i == 0)
            for dy in (-228, 224):
                pin = Vector((cx + s * 246, dy, s * 189))
                art.part.face([art.part.vertex(pin + 18 * (s * X * cos(j*pi/3) + Y * sin(j*pi/3))) for j in range(6)], trim)
            if i < 3:
                panel(dark, (cx + s * 280, 0, s * 182), face, 19, 527, 18)
    for s in (-1, 1):
        # Stainless clamps around the housing, outboard of the hoods.
        for y in (-181, 157):
            panel(grey, (s * 1189, y, 0), BACK, 26, 78, 317)
    optics[baffle] = (7, Vector(), X / 2200, Y / 266)
    return finish("LaneSignal")


def pier(x, top, diameter):
    # Anchor bolts, flared base, taper, inspection hatch and retroreflector.
    panel(iron, (x, 175, 0), TOP, 415, 436, 64, 66)
    for dx in (-137, 137):
        for dz in (-146, 146):
            stud(trim, (x+dx, 234, dz), TOP, 25, 63, 6)
    r = diameter / 2
    spin(grey, (x, 0, 0), TOP, [(182, 0), (187, 160), (302, 157), (377, 135), (1240, 135),
         (1398, r + 26), (1425, r + 12), (top, r-6), (top, 0)], 10, False)
    stud(dark, (x, 327, 0), TOP, 157, 64, 10)
    stud(trim, (x, 1292, 0), TOP, 137, 39, 10)
    stud(ochre, (x, 1156, 0), TOP, 139, 92, 10)
    panel(iron, (x, 748, 132), BACK, 133, 499, 22, 32)
    for y in (547, 951):
        stud(trim, (x, y, 144), BACK, 13, 9, 6)
    stud(trim, (x, top, 0), TOP, r + 4, 71, 10)


def gantry():
    begin()
    for s in (-1, 1):
        x = s * 14540
        pier(x, 7250, 200)
        for h in (5620, 6170):
            stud(iron, (x, h, 0), TOP, 144, 282, 10)
            panel(zinc, (x, h, 104), BACK, 272, 223, 91, 22)
            for dx in (-81, 81):
                stud(trim, (x + dx, h, 151), BACK, 23, 27, 6)
        bar(grey, (x, 7150, 0), (10200 * s, 6140, 0), 35)
        for j in range(10):
            a = j * 1454 * s
            x1, x2 = (a, a + 1454 * s) if j % 2 else (a + 1454 * s, a)
            bar(zinc, (x1, 5610, 0), (x2, 6184, 0), 39, 4)
            if j % 2 == 1:
                for h in (5620, 6170):
                    stud(grey, (a, h, 0), RIGHT, 105, 118, 8)
                bar(iron, (a, 5620, 0), (a, 6170, 0), 38, 4)
        # Shallow service-cable sag below the upper chord.
        for j in range(8):
            points = [(s * 14540 * k / 8, 6110 - 161 * sin(k * pi / 8), -65) for k in (j, j+1)]
            bar(wire, *points, 17, 5)
    for h in (5620, 6170):
        stud(zinc, (0, h, 0), RIGHT, 82, 29080, 8)
    return finish("RouteGantry")


def road_lamp():
    begin()
    pier(0, 7418, 144)
    # Curved steel outreach arm, with a bolted saddle and power ferrule.
    stem = [(0, 7070, 0), (-65, 7402, 0), (-225, 7661, 0), (-465, 7834, 0),
            (-882, 7968, 0), (-1833, 8074, 0), (-2910, 8100, 0), (-3215, 8100, 0)]
    path = list(map(Vector, stem))
    for i, center in enumerate(path):
        direction = (path[min(i+1, len(path)-1)] - path[max(0, i-1)]).normalized()
        side = direction.cross(Z)
        ring = [art.part.vertex(center + (92 - i * 5) * (Z * cos(j*pi/5) + side * sin(j*pi/5)))
                for j in range(10)]
        if i:
            for j in range(10):
                art.part.face((last[j-1], last[j], ring[j], ring[j-1]), zinc, True)
        else:
            art.part.face(ring[::-1], iron)
        last = ring
    bar(grey, (0, 6669, 0), (-1230, 8002, 0), 38)
    stud(iron, (-1227, 8003, 0), RIGHT, 89, 165, 10)
    bar(iron, (-3032, 8100, 0), (-2800, 8100, 0), 97, 10)
    for h in (6669, 7100):
        stud(iron, (0, h, 0), TOP, 110, 136, 10)
        stud(trim, (0, h, 100), BACK, 22, 26, 6)
    for x in (-2995, -2830):
        stud(trim, (x, 8100, 0), RIGHT, 104, 37, 10)
    # Cast aluminium luminaire body and three separately sealed optic trays.
    panel(iron, (-3760, 8102, 0), TOP, 1554, 722, 193, 242, 49)
    panel(zinc, (-3760, 8193, 0), TOP, 1421, 613, 86, 181)
    panel(trim, (-3760, 8016, 0), TOP, 1529, 693, 34, 169)
    panel(coal, (-3760, 7983, 0), TOP, 1486, 656, 43, 149)
    for k in (-1, 0, 1):
        x = -3760 + k * 429
        panel(grey, (x, 7969, 0), TOP, 415, 553, 36, 56)
        panel((metal, diffuser), (x, 7956, 0), TOP, 390, 519, 45, 42)
    optics[diffuser] = (6, Vector((-3760, 7956, 0)), X / 670, Z / 280)
    for k in range(-2, 3):
        panel(grey, (-3760 + k * 136, 8236, 0), TOP, 29, 493, 46)
    return finish("RoadLamp")


if __name__ == "__main__":
    head = signal()
    portal = gantry()
    lantern = road_lamp()
    art.export_model(dest / "signals.glb")
    if "--" in sys.argv:
        head.location = (-4.7, 0, 5.207)
        for x in (-10.14, 4.7, 10.14):
            other = head.copy()
            bpy.context.collection.objects.link(other)
            other.location.x = x
        lantern.location = (14.78, 3, 0)
        left = lantern.copy()
        bpy.context.collection.objects.link(left)
        left.location.x = -14.78
        left.rotation_euler.z = pi
        workshop(Path(sys.argv[sys.argv.index("--") + 1]).resolve(), (0, 0, 4.6), (6, -29, 6))

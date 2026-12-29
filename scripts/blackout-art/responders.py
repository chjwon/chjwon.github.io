"""Dongho rescue team. Metres on export, +Z forward. Bind pivots match walker()."""
import sys
from math import cos, sin, pi, tau, exp
from pathlib import Path
import bpy
from mathutils import Vector, Matrix

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rifle as art
from rifle import BACK, LEFT, RIGHT, TOP, X, Y, Z, panel, stamp, stud, spin, begin, offset

dest = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models"
for image in (art.texture, art.patina, art.satin):
    image.scale(128, 128)
    image.pack()
nylon = art.material("Twill", 0xFFFFFF, 0.09, 0.66, 0.89)
nylon.name = "RescueTwill"


def col(code):
    return nylon, code


# Saturated red is the dye mask. Runtime multiplies its baked folds by
# each rescue service's uniform colour before skinning, without a new draw.
dye, pad, boot, seam, web, trim, strip, alloy, rubber, ink, glass, orange = map(
    col,
    (
        0xFF0000,
        0x303E48,
        0x222629,
        0x131B22,
        0x3B4142,
        0x747B77,
        0xF8F5D8,
        0x979896,
        0x20272D,
        0x0D1216,
        0x12394B,
        0xE77920,
    ),
)
REAR = (-X, Y, -Z)
SIDES = ((1, RIGHT), (-1, LEFT))


def finish(name):
    art.part.finish(name)
    obj = bpy.data.objects[name]
    obj.data.transform(Matrix.Scale(0.001, 4))
    return obj


def loft(color, rows, steps=24, rumple=0, sweep=0, brim=0):
    """Tailor closed elliptical sections, following a helical bias in fabric."""
    rings = []
    for i, (y, w, d, *center) in enumerate(rows):
        z, x = (center + [0, 0])[:2]
        loop = []
        for j in range(steps):
            a = tau * j / steps
            wave = sin(a * 6 + i * 0.57) + 0.5 * cos(a * 10 - i * 0.9)
            k = rumple * wave
            hem = sin(a * 2 + i * 0.32) * rumple * 1.8
            edge = max(0, cos(a)) ** 3
            pos = ((w + k) * sin(a) + x, y + hem + sweep * cos(a), (d + k) * cos(a) + z + brim * edge)
            loop.append(art.part.vertex(Vector(pos)))
        if rings:
            prev = rings[-1]
            for j in range(steps):
                art.part.face((prev[j - 1], prev[j], loop[j], loop[j - 1]), color, True)
        rings.append(loop)
    art.part.face(rings[0][::-1], color)
    art.part.face(rings[-1], color)


def cable(color, path, radius, n=8):
    for a, b in zip(path, path[1:]):
        delta = Vector(b) - Vector(a)
        normal = delta.normalized()
        tangent = normal.orthogonal().normalized()
        stud(
            color,
            (Vector(a) + Vector(b)) * 0.5,
            (tangent, normal.cross(tangent), normal),
            radius,
            delta.length + radius,
            n,
            radius * 0.34,
        )


# The inner opening follows the nose bridge and outer canthi. The thick
# foam seal sits against the hood. Keep the central lens clear so a glance
# remains readable under the scanner, even on a small handset.
def seal():
    lines = []
    for j in range(33):
        a = (j / 16 - 1) * 1.23
        x = 104 * sin(a)
        z = 142 * cos(a)
        edge = (j / 16 - 1) ** 6
        y0 = 82 + 23 * edge + 24 * exp(-((x / 18) ** 2))
        y1 = 164 - 26 * edge
        lines.append((x, z, y0, y1))
    path = [(x, bottom, z, 1) for x, z, bottom, _ in lines]
    path += [(x, top, z, -1) for x, z, _, top in reversed(lines)]
    rows = []
    for pad_y, depth, material in [
        (-10, -43, seam), (-11, 2, rubber), (-7, 8, pad), (-4, 9, trim),
        (1, 8, seam), (2, 3, glass), (3, -8, rubber), (4, -32, seam)
    ]:
        loop = []
        for x, y, z, s in path:
            f = (abs(x) / 96) ** 5
            p = Vector((x - f * pad_y * (1 if x > 0 else -1), y + s * pad_y * (1 - f), z + depth))
            loop.append(art.part.vertex(p))
        if rows:
            prev = rows[-1]
            for i in range(len(path)):
                art.part.face((prev[i - 1], prev[i], loop[i], loop[i - 1]), material, True)
        rows.append(loop)
    for s, frame in SIDES:
        panel(web, (99 * s, 121, 56), frame, 65, 44, 14, 7, 3)
        panel(boot, (108 * s, 117, 54), frame, 38, 49, 7, 4, 2)
        panel(trim, (112 * s, 117, 54), frame, 13, 41, 5, 3, 1)
        for i in range(3):
            panel(strip, (107 * s, 117, 23 + 4 * i), frame, 2, 32, 2)
    # Nose saddle moulded into the upper rim of the respirator.
    loft(boot, [(71, 54, 13, 118), (82, 42, 13, 125), (102, 21, 9, 135), (109, 9, 7, 137)], 16)
    loft(trim, [(78, 32, 8, 134), (84, 28, 8, 134), (101, 9, 6, 141)], 16)


def portrait():
    # Millimetres in helmet space. The lens and cornea keep their full
    # size during a blink. Two weighted strips pass over them and meet
    # at a line just below the pupil, then fade into the orbital rim.
    def surface(x, y):
        u = abs(x) - 34
        orbit = exp(-((u / 22) ** 2 + ((y - 121) / 10) ** 2))
        nasal = exp(-((x / 13) ** 2 + ((y - 99) / 35) ** 2))
        cheek = exp(-((u / 24) ** 2 + ((y - 105) / 10) ** 2))
        temple = max(0, (abs(x) - 60) / 24) ** 2
        ridge = exp(-(((u + 6) / 25) ** 2 + ((y - 138) / 8) ** 2))
        furrow = exp(-((abs(x) - 7.5) ** 2 / 4.5 + (y - 136) ** 2 / 50))
        return 126 - x ** 2 * 0.0051 - 7.6 * orbit + 16 * nasal + 3.2 * cheek + 3.8 * ridge - 31 * temple - 0.98 * furrow

    def vault(x):
        d = abs(x) - 34
        return max(surface(x, 122) + 0.29, 122.45 - 0.021*d - 0.002*d*d - 0.110*max(0, d - 7.2) ** 2)

    def grid(rows, color):
        for j, (lo, hi) in enumerate(zip(rows, rows[1:])):
            for i in range(len(lo) - 1):
                art.part.face((lo[i], lo[i + 1], hi[i + 1], hi[i]), color(i, j), True)

    def complexion(x, y):
        u = abs(x) - 34
        socket = exp(-((u / 24) ** 2 + ((y - 122) / 12) ** 2))
        lid = exp(-((u / 19) ** 2 + ((y - 110 - u ** 2 / 69) / 2.8) ** 2))
        cheek = exp(-(((u - 5) / 18) ** 2 + ((y - 103) / 9) ** 2))
        rim = max(0, (y - 135) / 20, (99 - y) / 21, (u - 16) / 31)
        # Scorched dust at the edge of the gasket and flushed cheeks.
        dirt = exp(-(((x + 51) / 15) ** 2 + ((y - 100 + 0.4 * (x + 52)) / 6) ** 2))
        grain = sin(x * 17 + 8 * y) * cos(5 * x - y)
        value = 1 - 0.27 * socket - 0.17 * lid - dirt * (0.34 + grain * 0.17)
        value *= max(0.12, 1 - 0.77 * min(1, rim) ** 2) * (1 + grain * 0.043)
        return tuple(value*k*(1 - i*(socket*0.115 + cheek*0.085)) for i,k in enumerate(art.rgb(0xD09979)[:3]))

    def shaded(name, colors, mask=None):
        obj = finish("Crew" + name)
        layer = obj.data.color_attributes.active_color
        uv = obj.data.uv_layers.active
        # Join the last lid rings to the face's shading even as they
        # move and cast their own shadow. Blender stores normals in X,-Z,Y.
        normals = [n.vector.copy() for n in obj.data.corner_normals]
        for i, c in enumerate(layer.data):
            index = obj.data.loops[i].vertex_index
            if index in colors:
                c.color = colors[index][:3] + (1,)
            # This skin region ignores the nylon material map. The horizontal
            # coordinate is a continuous joint weight in the range [0,1].
            if mask is not None:
                uv.data[i].uv = (mask[index], 0)
                x,_,y = art.part.points[index]
                blend = max(0, 1 - mask[index]*1.39, min(1, (abs(abs(x)-34)/17.4)**4))
                dx = surface(x-.5,y) - surface(x+.5,y)
                dy = surface(x,y-.5) - surface(x,y+.5)
                n = Vector((dx,-1,dy)).normalized()
                normals[i] = normals[i].lerp(n,blend).normalized()
            elif name == "Face":
                uv.data[i].uv = (1 if index >= skin_points else 0, 0)
        if mask is not None:
            obj.data.normals_split_custom_set(normals)

    begin()
    colors = {}
    rows = []
    for y in (75, 83, *range(88, 149, 4), 154, 162, 171):
        line = []
        for x in range(-84, 85, 4):
            v = art.part.vertex(Vector((x, y, surface(x, y))))
            colors[v] = complexion(x, y)
            line.append(v)
        rows.append(line)
    grid(rows, lambda i, j: col(0xCB8F6F))
    # Let the hood shadow swallow the roots of tapered sideburns.
    # Follow the temporal bone instead of planting a flat card on it.
    for s, _ in SIDES:
        for i in range(24):
            x = 72 + 0.36*i + 0.36*cos(41*i)
            top = 152 + 2*cos(i*7)
            tip = 126 - 0.89*i + 7*sin(i*41)
            points = []
            for j, (u,v) in enumerate(((x-4,top),(x-1,133),(x+1.26*cos(i*11),tip),(x+0.23,134),(x-2,top))):
                vertex = art.part.vertex(Vector((s*u,v,surface(u,v)+0.86+0.22*sin(i))))
                colors[vertex] = art.rgb(0x442E23 if i%3 else 0x604034)
                points.append(vertex)
            art.part.face(points[::s], ink, True)
    skin_points = len(art.part.points)
    # The sclera darkens under the upper lid. Veins and the tear duct
    # are warm but still much less saturated than the skin around them.
    for s, _ in SIDES:
        rows = []
        for j in range(-2, 3):
            row = []
            for i in range(-10, 11):
                u, v = i/10, j/2
                x = s * (34 + 15.1*u)
                h = max(0, 1 - u*u) ** 0.72
                y = 122 + 1.58*u + v*(5.34*h + 0.11)
                n = art.part.vertex(Vector((x, y, vault(x) - 0.62*v*v + 1.4*u**4)))
                val = max(0.21, 1 - 0.45 * max(0, v) - 0.38 * u*u - 0.08 * abs(v))
                pink = max(0, -u - 0.57)
                colors[n] = tuple(k * val * (1 - pink * f) for k,f in zip(art.rgb(0xD0BCAA), (0,1.22,1.07)))
                row.append(n)
            rows.append(row[::s])
        grid(rows, lambda i, j: col(0xE1C9B3))
    shaded("Face", colors)

    begin()
    colors, weights = {}, {}
    for s, _ in SIDES:
        for edge in (-1, 1):
            rows = []
            # Distance from the waterline, forward offset, skinning, tint,
            # amount of orbital complexion blended into the margin.
            if edge > 0:
                samples = [
                    (-0.55, 0.11, 1.00, 0x28171A, 0),
                    (-0.22, 1.52, 1.00, 0x221819, 0),
                    (0.41, 1.69, 1.00, 0x35201E, 0),
                    (0.99, 1.55, 0.98, 0x864A3A, 0),
                    (1.94, 1.31, 0.91, 0xB9745A, 0.15),
                    (3.32, 1.22, 0.55, 0xB76A52, 0.34),
                    (4.17, 1.09, 0.34, 0x743E32, 0.17),
                    (4.65, 1.25, 0.21, 0x8B5343, 0.16),
                    (6.35, 1.41, 0.09, 0xBF8465, 0.73),
                    (9.70, -0.25, 0.00, 0xC0876A, 1),
                ]
            else:
                samples = [
                    (-0.17, 0.09, 1.00, 0x793D39, 0),
                    (0.17, 1.33, 1.00, 0xAD6857, 0),
                    (0.54, 1.51, 1.00, 0xD09273, 0),
                    (0.86, 1.52, 0.96, 0x794337, 0),
                    (1.36, 1.45, 0.92, 0xA36554, 0.16),
                    (2.98, 1.37, 0.48, 0xC28567, 0.52),
                    (5.34, 1.18, 0.12, 0xB07057, 0.64),
                    (6.47, 1.14, 0.05, 0x9C634F, 0.73),
                    (7.87, 0.29, 0.03, 0xCC9277, 0.92),
                    (10.1, -0.26, 0.00, 0xD59871, 1),
                ]
            for t, front, influence, color, mix in samples:
                row = []
                for i in range(-12, 13):
                    u = i/12
                    h = max(0, 1-u*u) ** 0.72
                    lash = 122 + 1.58*u + h * (4.95 - 1.12*u if edge > 0 else -3.64 + 0.42*u)
                    x = s * (34 + 16.8*u + max(0, t) * u * 0.11)
                    y = lash + edge*t*(0.59+0.41*h)
                    ramp = min(1, max(0, (t-6.5)/3.2))
                    conformance = ramp*ramp * (3.0 - 2*ramp)
                    z = (1-conformance)*(vault(x)+max(1.02,front)) + conformance*(surface(x,y)+front)
                    if t < 0:
                        z = vault(x) + front
                    n = art.part.vertex(Vector((x, y, z)))
                    blend = max(mix, abs(u)**5 * 0.91)
                    colors[n] = tuple(c*(1-blend)+tone*blend for c,tone in zip(art.rgb(color), complexion(x,y)))
                    weights[n] = influence
                    row.append(n)
                rows.append(row[::edge*s])
            grid(rows, lambda i,j: col(0xAE7158))
    # Slim lashes follow the temporal portion of the upper margin.
    for s, _ in SIDES:
        for j in range(27):
            u = -0.48 + j*0.053
            line = []
            for v,f in [(u,0), (u+0.032,0), (u+0.08,1)]:
                h = max(0,1-v*v)**0.72
                x = s * (34 + 16.8*v)
                y = 122+1.58*v+h*(4.95-1.12*v) + f*(0.87+0.5*sin(j*54))
                n = art.part.vertex(Vector((x,y,vault(x)+1.71+1.44*f)))
                weights[n] = 1.0
                colors[n] = art.rgb(0x3E2823 if j%3 else 0x211918)
                line.append(n)
            art.part.face(line[::s],ink,True)
    shaded("Lids", colors, weights)

    begin()
    colors = {}
    for s, _ in SIDES:
        # Radial fibres flicker between a dark limbal ring and a honey
        # crescent below the pupil. The catch lights sit on the cornea.
        rows = []
        for radius, color in [(6.07,0x20191A),(5.43,0x39211C),(4.81,0x694132),
                              (3.86,0x674030),(2.92,0x55321F),(2.44,0x191216),(2.13,0x0F1014),(0.04,0x0D0E11)]:
            row = []
            for i in range(32):
                a = i*tau/32
                x = 33.91*s + cos(a)*radius
                y = 122.24 + sin(a)*radius
                z = 123.07 - 0.022*s*cos(a)*radius - 0.016*radius*radius
                n = art.part.vertex(Vector((x,y,z)))
                fibres = 1 + (0.32*sin(11*a) + 0.22*cos(15*a)) * int(2.5<radius<5.8)
                colors[n] = tuple(v*fibres*(1-0.46*sin(a)) for v in art.rgb(color)[:3])
                row.append(n)
            rows.append(row+[row[0]])
        grid(rows, lambda i,j: ink)
        for dx,dy,r,color in [(-1.54,1.97,0.78,0xFAF7DE),(1.59,-2.04,0.32,0xD6E6F0)]:
            cx = 33.91*s + dx
            cy = 122.24 + dy
            centre = art.part.vertex(Vector((cx,cy,123.24)))
            colors[centre] = art.rgb(color)
            rim = []
            for i in range(9):
                a = tau*i/9
                n = art.part.vertex(Vector((cx+r*1.31*cos(a),cy+r*sin(a),123.19)))
                colors[n] = tuple(0.45*c for c in art.rgb(color)[:3])
                rim.append(n)
            for i in range(9):
                art.part.face((rim[i-1], rim[i], centre), strip, True)
    shaded("Iris", colors)
    # Taper both ends. Individual guard hairs break up the upper edge.
    for s, _ in SIDES:
        begin()
        colors = {}
        rows = []
        def at(t, k):
            x = s * (12.7 + t*48 + (1-k)*1.15)
            y = 135 - 0.81*t + 2.64*sin(pi*t*1.11) + 1.03*t*s + k * (0.11 + 5.17*sin(pi*t**0.78)**0.65)
            z = surface(x,y) + 1.24 + 0.58*sin(k*pi) - 0.34*t*t
            return Vector((x,y,z))
        for j in range(6):
            row = []
            for i in range(21):
                t = i/20
                p = at(t,j/5)
                n = art.part.vertex(p)
                strength = (0.97-0.066*j + 0.11*sin(i*21+j)) * min(1,10*t+.47,(1-t)*9+.25)
                colors[n] = tuple(c * strength + k * (1-strength) for c,k in zip(art.rgb(0x291C1B),complexion(p.x,p.y)))
                row.append(n)
            rows.append(row[::s])
        grid(rows, lambda i,j: ink)
        for j in range(45):
            t = (j+1)/52
            k = 0.17 + 0.68*cos(8.47*j)**2
            line = []
            for u,v in [(t,k), (t+0.006,k-.081), (t+0.039+0.063*t,k+0.07+0.18*cos(j*11)**2)]:
                p = at(u,v)
                p.z += 0.82
                n = art.part.vertex(p)
                colors[n] = art.rgb(0x241F20 if j%4 else 0x48342B)
                line.append(n)
            art.part.face(line[::s], ink, True)
        shaded("BrowA" if s < 0 else "BrowB",colors)


def helmet_shell():
    # Sweep the front lip upward. Fade that offset as the crown closes
    # so the cap doesn't form a point at the pole. Mould a pair of ribs
    # into the shell on either side of the centre channel.
    sections = [
        (139, 119, 139, -6, 13), (149, 124, 144, -6, 13),
        (179, 123, 141, -6, 13), (183, 123, 141, -6, 13),
        (188, 122, 140, -6, 13), (194, 121, 139, -6, 13),
        (203, 120, 138, -7, 13), (212, 117, 136, -7, 13),
        (224, 111, 130, -8, 12), (230, 107, 126, -8, 12),
        (237, 102, 121, -9, 11), (243, 96, 116, -9, 10),
        (250, 89, 110, -9, 9), (256, 80, 102, -10, 8),
        (262, 70, 93, -11, 7), (268, 56, 76, -12, 6),
        (274, 40, 57, -13, 4), (277, 24, 32, -14, 2),
        (279, 9, 12, -14, 0.64),
    ]
    prev = None
    count = 96
    for i, (y, w, d, center, lift) in enumerate(sections):
        row = []
        for j in range(count):
            a = tau * j / count
            x = sin(a) * w
            rise = min(1, max(0, (y - 208) / 36))
            channel = 5.1 * exp(-((abs(x) - 39) / 8) ** 2) - 2.4 * exp(-((abs(x) - 25) / 4.8) ** 2)
            f = rise * channel
            z = center + (d + (1 - rise) * f) * cos(a)
            row.append(art.part.vertex(Vector((x, y + lift * cos(a) + f, z))))
        if prev:
            for j in range(count):
                # Recessed vents stop short of the reinforcing rib. The
                # dark gasket and bright upper lip share the shell UVs.
                arc = abs((j - 0.5 + count / 2) % count - count / 2)
                vent = 22 < arc < 26 or 27 < arc < 31 or 32 < arc < 36
                surface = ink if vent and i == 10 else seam if vent and i == 11 else dye
                art.part.face((prev[j - 1], prev[j], row[j], row[j - 1]), surface, True)
        else:
            art.part.face(row[::-1], dye)
        prev = row
    art.part.face(prev, dye)


def head():
    begin()
    # Fire-resistant hood, high-cut rescue helmet, folded lip and helmet lamp.
    loft(
        rubber,
        [
            (-29, 74, 78),
            (6, 82, 83),
            (39, 89, 94),
            (85, 99, 106),
            (150, 97, 117, -3),
            (208, 104, 108, -9),
            (241, 84, 81, -12),
        ],
        28,
        1,
    )
    loft(
        seam,
        [(121, 109, 126, -8), (128, 117, 135, -6), (152, 119, 138, -6), (168, 115, 131, -6)],
        32,
        sweep=24,
    )
    helmet_shell()
    loft(strip, [(160, 124, 144, -6), (177, 124, 143, -6)], 32, sweep=21)
    loft(seam, [(137, 121, 139, -5), (142, 125, 145, -5), (150, 125, 146, -5)], 32, sweep=24, brim=23)
    seal()
    for s, frame in SIDES:
        panel(seam, (109 * s, 119, -3), frame, 87, 76, 20, 20, 6)
        panel(pad, (121 * s, 119, -3), frame, 65, 65, 12, 14, 5)
        stud(trim, (130 * s, 119, 0), frame, 21, 8, 14, 2)
        stud(ink, (134 * s, 119, 0), frame, 15, 6, 14, 2)
        panel(web, (116 * s, 202, -19), frame, 91, 35, 19, 6, 4)
        for v in range(-2, 3):
            panel(ink, (126 * s, 202, -19 + 15 * v), frame, 8, 17, 3, 1)
    cable(seam, [(-127, 104, 5), (-136, 71, 17), (-129, 39, 96), (-90, 18, 148), (-44, 12, 157)], 4)
    panel(rubber, (-41, 12, 157), BACK, 31, 18, 23, 5, 5)
    finish("CrewHelmet")
    begin()
    panel(rubber, (0, 220, 131), BACK, 86, 51, 33, 12, 4)
    panel(alloy, (0, 220, 150), BACK, 74, 36, 10, 9, 2)
    panel(ink, (0, 220, 156), BACK, 66, 30, 6, 7, 2)
    for x in (-19, 0, 19):
        spin(trim,(x,220,159), BACK, [(0,8.7), (2,8.2), (3,7.6), (2,6.9), (0,5.4)], 14)
        stud(glass,(x,220,160.5), BACK, 6.66, 1.3, 16)
        stud(strip,(x,220,161.6), BACK, 4.13, 1.1, 12)
    for s in (-1, 1):
        for h in (-1, 1):
            stud(trim, (34*s, 220+13*h, 155), BACK, 1.8, 2.54, 8)
            panel(seam, (34*s, 220+13*h,156.5), BACK, 2.5, 0.85, 1)

    finish("CrewLamp")
    begin()
    # Half-face respirator with two angled screw-in P3 cartridges.
    loft(pad, [(-6, 33, 30, 82), (12, 58, 48, 84), (49, 85, 59, 81), (74, 76, 54, 82), (108, 27, 33, 95)], 20)
    # Bellows around the voice diaphragm with a perforated outer grille.
    spin(rubber, (0, 45, 125), BACK, [(10,31.5), (13,33), (17,33), (18,30)], 24)
    spin(seam, (0, 45, 125), BACK, [(0, 30), (15, 32), (22, 28), (23, 0)], 16)
    stud(web, (0, 45, 149), BACK, 25, 5, 10, 1)
    stud(ink, (0,45,152), BACK, 19, 2, 18)
    spin(trim, (0,45,153), BACK, [(-0.5,21), (0.4,20.7), (0.6,20), (0.3,19.5)], 24)
    for i in range(-3, 4):
        panel(pad, (0,45 + 5*i,154), BACK, 37-1.65*i*i,2,3)
    for s in [-1,1]:
        panel(web, (s*5,45,155), BACK, 2,37,2)
        stud(boot, (s*24,45,151), BACK, 2.4, 4, 8)
        stud(trim, (s*24,45,153), BACK, 1.6, 1, 6)
        panel(ink, (s*24,45,154), BACK, 1.9,0.6,1)
    for s, frame in SIDES:
        f = (Vector((0.8, 0, -0.6 * s)), Y, Vector((0.6 * s, 0, 0.8)))
        p = (66 * s, 47, 95)
        spin(rubber, p, f, [(-8, 32), (10, 37), (15, 36), (20, 34), (23, 0)], 22)
        stud(orange, offset(p, f, 0, 0, 23), f, 34, 11, 18, 2)
        stud(pad, offset(p, f, 0, 0, 30), f, 33, 12, 18, 2)
        stud(ink, offset(p,f,0,0,36), f, 26, 3, 18)
        for i in range(-4, 5):
            panel(web, offset(p, f, 0, 5.5 * i, 38), f, 54 - 1.47 * i * i, 2.65, 4)
        for k in range(4):
            theta = (k+0.5)*pi/2
            stud(boot, offset(p,f,29*sin(theta),29*cos(theta),37), f, 2.0,4,7)
            stud(alloy, offset(p,f,29*sin(theta),29*cos(theta),39), f, 1.32,1,6)
    finish("CrewVoice")


def torso():
    begin()
    loft(
        dye,
        [
            (-42, 176, 136),
            (-17, 189, 142),
            (13, 176, 132),
            (41, 190, 140),
            (86, 164, 125),
            (114, 168, 139),
            (140, 160, 122),
            (177, 181, 131),
            (259, 194, 144),
            (326, 207, 140),
            (402, 222, 140),
            (437, 224, 129),
            (467, 209, 113),
            (497, 172, 92),
            (522, 115, 75),
        ],
        32,
        4.1,
    )
    loft(pad, [(473, 137, 96), (511, 128, 111), (535, 122, 109), (562, 104, 97)], 28, 3.2, -12)
    loft(seam, [(516, 85, 84), (575, 82, 87), (602, 78, 82)], 20, 1.6)
    loft(web, [(-23, 185, 151), (3, 185, 153), (56, 179, 147), (66, 172, 142)], 28)
    loft(seam, [(105, 187, 152), (269, 213, 164), (362, 218, 162), (411, 210, 148), (429, 183, 133)], 32, 1.3)
    loft(pad, [(117, 188, 155), (264, 216, 168), (356, 220, 165), (402, 216, 153)], 32, 1.1)
    for y in (202, 247):
        f = (y - 202) * 0.125
        loft(strip, [(y, 209 + f, 166 + f), (y + 26, 212 + f, 168 + f)], 32)
    panel(boot, (0, 241, 163), BACK, 23, 341, 18, 4, 3)
    panel(alloy, (0, 232, 174), BACK, 4, 317, 4)
    panel(trim, (0, 369, 179), BACK, 11, 41, 6, 2, 1)
    panel(ink, (0, 30, 155), BACK, 103, 56, 26, 5, 6)
    panel(trim, (0, 30, 169), BACK, 79, 36, 8, 5, 1)
    panel(web, (0, 30, 175), BACK, 59, 23, 6, 3)
    for s, frame in SIDES:
        x = 136 * s
        for side in (1, -1):
            panel(web, (x, 404, side * 116), BACK, 68, 223, 46, 13, 8, -s * 0.129)
            panel(strip, (x, 398, side * 141), BACK, 37, 199, 8, 2, 2, -s * 0.129)
            panel(ink, (x + s * 5, 450, side * 145), BACK, 68, 36, 11, 4, 3, -s * 0.129)
            panel(web, (x + s * 5, 450, side * 151), BACK, 45, 18, 6, 1, 1, -s * 0.129)
        panel(pad, (x, 485, 0), TOP, 74, 251, 56, 24, 14)
        panel(ink, (s * 114, 118, 137), BACK, 146, 120, 90, 18, 13)
        panel(web, (s * 114, 151, 176), BACK, 148, 61, 25, 11, 6)
        panel(seam, (s * 114, 128, 190), BACK, 36, 85, 11, 5, 3)
        stud(trim, (s * 114, 110, 197), BACK, 8, 6, 10)
        panel(rubber, (s * 182, 70, -2), frame, 123, 139, 57, 13, 9)
        for y in (48, 95):
            panel(web, (s * 207, y, -2), frame, 130, 29, 13, 3, 3)
    panel(strip, (0, 353, -169), REAR, 229, 81, 13, 7, 2)
    stamp(ink, (0, 353, -177), REAR, "RESCUE", 34)
    finish("CrewVest")
    begin()
    panel(web, (78, 364, 164), BACK, 92, 139, 48, 9, 6)
    panel(seam, (78, 364, 190), BACK, 84, 126, 15, 8, 3)
    for i in range(6):
        panel(trim, (78, 330 + 8 * i, 199), BACK, 64, 3, 3)
    panel(col(0x78D4C3), (78, 399, 199), BACK, 49, 17, 5, 1)
    stud(rubber, (105, 467, 169), TOP, 7, 101, 10)
    stud(orange, (54, 432, 173), TOP, 11, 17, 10)
    finish("CrewRadio")
    begin()
    panel(strip, (-78, 354, 168), BACK, 114, 79, 12, 3, 2)
    stamp(seam, (-78, 370, 175), BACK, "SEOUL", 15)
    stamp(seam, (-78, 340, 175), BACK, "04", 26)
    finish("CrewBadge")
    begin()
    loft(pad, [(-108, 141, 101), (-74, 175, 129), (18, 177, 130), (90, 167, 112)], 24, 3)
    finish("CrewBelt")


# A relaxed glove is modelled flat in sleeve space. Break the first two
# finger joints and the thumb saddle out for the key, radio and rail grips.
# All four fingers can then share each bend without 20 joints per hand.
def glove():
    hide = col(0x4C4440)
    edge = col(0x806853)
    begin()
    loft(rubber, [(-341, 18, 39), (-332, 24, 47), (-313, 27, 51), (-291, 29, 48),
                  (-272, 31, 43), (-249, 27, 38), (-241, 19, 31)], 18, 0.9)
    loft(web, [(-277, 33, 44), (-262, 36, 46), (-251, 31, 42)], 16)
    panel(pad, (30, -267, 4), RIGHT, 51, 18, 14, 5, 2)
    panel(hide, (-24, -311, -1), LEFT, 73, 49, 9, 15, 4)
    panel(boot, (26, -307, 2), RIGHT, 78, 43, 9, 11, 3)
    panel(pad, (31, -307, 2), RIGHT, 57, 31, 6, 6, 2)
    # Folded cuff and two bartacks where the glove takes the key's weight.
    panel(orange, (38, -264, 18), RIGHT, 7, 13, 2)
    for z in (-17, -10, -3):
        panel(trim, (38, -264, z), RIGHT, 2.6, 8, 1)
    for z in (-29, 33):
        for i in range(4):
            panel(edge, (30, -319+8*i, z), RIGHT, 1.25, 4.5, 1.4)
    for s in (-1, 1):
        panel(trim, (34, -307 + s * 4, 2), RIGHT, 23, 2, 2)
    for j in range(4):
        z = 34 - j * 22
        stud(ink, (21, -327, z), RIGHT, 11, 9, 8, 2)
        stud(web, (26, -327, z), RIGHT, 8.4, 5, 8, 1.6)
    finish("CrewPalm")

    begin()
    for j in range(4):
        z = 34 - j * 22
        loft(rubber, [(-372, 7, 7, z, 3), (-367, 11, 10, z, 5), (-361, 12, 11, z, 6),
                      (-348, 13, 11, z, 7), (-334, 15, 12, z, 9), (-320, 10, 10, z, 7)], 8)
        panel(pad, (18, -348, z), RIGHT, 16, 21, 7, 6, 2)
        panel(hide, (-5, -347, z), LEFT, 14, 21, 8, 5, 2)
        panel(edge, (17, -362, z), RIGHT, 14, 3, 3)
    finish("CrewFingers")

    begin()
    for j in range(4):
        z = 34 - j * 22
        end = (-397, -405, -398, -387)[j]
        loft(boot, [(end, 4, 4, z, -3), (end + 5, 10, 9, z, -1), (end + 11, 11, 10, z, 0),
                    (-374, 11.5, 10.5, z, 4), (-360, 12, 11, z, 6), (-351, 7, 7, z, 7)], 8)
        panel(hide, (-8, end + 12, z), LEFT, 16, 19, 8, 4, 2)
        for y in (-366, -370):
            panel(web, (16, y, z), RIGHT, 15, 2.5, 4)
    finish("CrewTips")

    begin()
    loft(rubber, [(-349, 6, 5, 50, -35), (-342, 12, 10, 54, -34), (-328, 14, 12, 56, -32),
                  (-311, 16, 14, 55, -29), (-299, 19, 17, 46, -23), (-286, 18, 17, 36, -18),
                  (-272, 10, 10, 24, -14)], 12)
    panel(hide, (-35, -334, 44), REAR, 16, 22, 8, 5, 2)
    panel(pad, (-25, -313, 67), BACK, 17, 23, 6, 5, 2)
    panel(edge, (-27, -329, 66), BACK, 15, 4, 3)
    finish("CrewThumb")


def limbs():
    # Left and right share the same mesh. Reflect before skin binding.
    begin()
    loft(
        dye,
        [
            (-304, 65, 66),
            (-270, 64, 69),
            (-256, 69, 76),
            (-223, 59, 70),
            (-197, 67, 77),
            (-186, 61, 67),
            (-125, 76, 84),
            (-54, 80, 88),
            (-5, 82, 92),
            (39, 74, 83),
            (65, 59, 69),
            (79, 34, 46),
            (84, 12, 24),
        ],
        22,
        3.5,
    )
    loft(strip, [(-162, 72, 83), (-127, 81, 88)], 22, 2)
    panel(pad, (73, -55, 3), RIGHT, 93, 113, 23, 20, 7)
    panel(orange, (86, -49, 3), RIGHT, 72, 69, 5, 10, 2)
    for a, b in [(45, 13), (13, 45)]:
        panel(strip, (89, -49, 3), RIGHT, a, b, 3)
    finish("CrewArm")
    begin()
    loft(
        dye,
        [
            (-246, 47, 53),
            (-197, 51, 54),
            (-184, 59, 60),
            (-160, 52, 57),
            (-141, 59, 66),
            (-115, 58, 70),
            (-86, 69, 74),
            (-49, 65, 66),
            (-25, 72, 76),
            (9, 65, 65),
            (41, 47, 48),
            (57, 20, 20),
        ],
        20,
        3,
    )
    loft(pad, [(-268, 40, 46), (-242, 53, 56), (-205, 56, 61), (-191, 58, 64)], 20, 2)
    loft(rubber, [(-255, 54, 58), (-229, 57, 61)], 20)
    loft(boot, [(-265, 38, 42), (-248, 41, 47)], 16)
    finish("CrewSleeve")
    begin()
    loft(
        pad,
        [
            (-442, 68, 76),
            (-387, 77, 83),
            (-341, 71, 74),
            (-302, 82, 91),
            (-244, 80, 92),
            (-193, 91, 107),
            (-153, 84, 97),
            (-64, 98, 115),
            (50, 87, 92),
        ],
        20,
        4,
    )
    panel(web, (83, -201, -5), RIGHT, 133, 166, 45, 18, 9)
    panel(rubber, (105, -156, -5), RIGHT, 135, 67, 12, 8, 4)
    panel(seam, (0, -403, 68), BACK, 118, 144, 38, 27, 12)
    panel(web, (0, -403, 90), BACK, 103, 110, 21, 23, 7)
    finish("CrewThigh")
    trousers()
    rescue_boot()


# The transfer shot shows the boots at the ramp. Mirror one leg at bind:
# +X is the lateral wall, and the sole contact plane is 94 mm below Foot.
outsole = [
    (0, 198), (37, 191), (61, 174), (72, 141), (74, 106), (69, 69),
    (60, 26), (61, -21), (56, -57), (38, -80), (0, -88),
    (-38, -80), (-56, -57), (-59, -21), (-52, 26), (-59, 69),
    (-69, 106), (-72, 141), (-65, 174), (-40, 193),
]
hide, grain, foxing, piping, tread, lace = map(
    col, (0x353837, 0x464641, 0x292D2D, 0x675845, 0x1D2223, 0xA08E77)
)


def wrap(rows):
    # Stitched sections have shared vertices; a second UV island is
    # unnecessary because the sole and upper use the existing weave.
    lower = None
    for colour, loop in rows:
        ring = [art.part.vertex(Vector(p)) for p in loop]
        if lower is None:
            art.part.face(ring[::-1], colour)
        else:
            for j in range(len(loop)):
                surface = colour(j) if callable(colour) else colour
                art.part.face((lower[j-1], lower[j], ring[j], ring[j-1]), surface, True)
        lower = ring
    art.part.face(lower, colour)


def sole():
    # The inside edge draws in at the arch. Lift the toe and cant the
    # heel to carry through a stride without lowering the contact plane.
    def welt(y, size):
        loop = []
        for x, z in outsole:
            rise = max(0, z - 163) * .17 + max(0, -z - 65) * .13
            rise += (10 if x < 0 else 5) * exp(-((z-26) / 33) ** 2)
            loop.append((size*x, y + rise, 55 + size*(z-55)))
        return loop

    wrap([
        (ink, welt(-85, .961)), (tread, welt(-82, .988)),
        (foxing, welt(-74, 1)), (ink, welt(-71, .984)),
        (piping, welt(-68, .99)), (web, welt(-66, .976)),
        (rubber, welt(-64, .936)),
    ])

    # Heel brake, split chevrons, water channels and outboard cleats.
    # Exposed grousers seat against the raised arch on both flanks.
    for s in [-1, 1]:
        def lug(poly):
            if s < 0:
                poly = poly[::-1]
            lower, upper = [], []
            for x, z in poly:
                lower.append(art.part.vertex(Vector((s*x, -94, z))))
                upper.append(art.part.vertex(Vector((s*x, -73, z))))
            art.part.face(lower, tread)
            for j in range(len(poly)):
                art.part.face((lower[j], lower[j-1], upper[j-1], upper[j]), tread, True)

        lug([(4, -79), (31, -75), (50, -54), (40, -43), (4, -53)])
        lug([(4, -45), (31, -36), (27, -20), (4, -26)])
        lug([(51, -46), (56, -29), (55, -7), (40, -1), (36, -30)])
        lug([(5, -18), (33, -12), (31, 2), (7, 5)])
        for j, z in enumerate((54, 90, 127)):
            w = (56, 67, 66)[j]
            lug([(4, z), (32, z+9), (37, z+30), (5, z+19)])
            lug([(38, z+4), (w-6, z-3), (w, z+18), (47, z+27)])
        lug([(4, 156), (39, 165), (55, 160), (49, 174), (22, 186), (4, 186)])


def rescue_boot():
    begin()
    sole()
    # Blend from the asymmetric last into the circular ankle bellows.
    # The moulded toe curls up over the welt and the heel counter rises
    # up the back of the shoe.
    def upper(y, weight, wide, long, center=0):
        loop = []
        for j, (x, z) in enumerate(outsole):
            a = j * tau / len(outsole)
            tx = (1-weight) * x * .935 + weight * wide * sin(a)
            tz = (1-weight) * (55 + .96 * (z-55)) + weight * (center + long * cos(a))
            loop.append((tx, y + (1-weight) * max(0, z-163) * .15, tz))
        return loop

    def reinforcement(j):
        return foxing if j in (0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 18, 19) else hide

    wrap([
        (rubber, upper(-70, 0, 0, 0)), (rubber, upper(-56, 0, 0, 0)),
        (reinforcement, upper(-40, .12, 62, 97, 29)), (reinforcement, upper(-32, .17, 58, 77, 21)),
        (grain, upper(-25, .26, 53, 76, 21)), (hide, upper(-21, .52, 53, 70, 18)),
        (hide, upper(-10, .77, 56, 81, 12)), (seam, upper(5, .88, 59, 71, 5)),
        (boot, upper(24, 1, 61, 71)), (hide, upper(43, 1, 59, 67)),
        (rubber, upper(55, 1, 55, 58)), (boot, upper(61, 1, 46, 49)),
    ])
    # Two vulcanised overlays. Curl the margins into the last rather
    # than ending in a flat plate at the heel or a floating seam.
    def guard(indices, layers):
        lower = None
        for row, distance, colour in layers:
            ring = []
            for j in indices:
                a = j * tau / len(outsole)
                n = Vector((sin(a), 0, cos(a)))
                lift = -.8 if j in (indices[0], indices[-1]) else distance
                ring.append(art.part.vertex(Vector(row[j]) + n * lift))
            if lower:
                for i in range(1, len(indices)):
                    art.part.face((lower[i-1], lower[i], ring[i], ring[i-1]), colour, True)
            lower = ring

    guard(range(-4, 5), [
        (upper(-63, 0, 0, 0), -2, ink), (upper(-61, 0, 0, 0), 2.5, foxing),
        (upper(-54, 0, 0, 0), 2.8, boot), (upper(-40, .12, 62, 97, 29), 3.6, rubber),
        (upper(-34, .16, 59, 81, 22), 3.7, foxing),
        (upper(-32, .17, 58, 77, 21), 3, grain),
        (upper(-29, .20, 55, 75, 20), -4, ink),
    ])
    guard(range(6, 15), [
        (upper(-66, 0, 0, 0), -1, ink), (upper(-63, 0, 0, 0), 3, boot),
        (upper(-45, .08, 62, 97, 29), 3, boot),
        (upper(-32, .17, 58, 77, 21), 4, foxing),
        (upper(-21, .52, 53, 70, 18), 5.7, tread),
        (upper(-10, .77, 56, 81, 12), 5, foxing),
        (upper(3, .88, 59, 71, 5), 4, grain),
        (upper(4, .88, 59, 71, 5), -3, ink),
    ])

    # Thin abrasions follow the front facet. They catch the station
    # lights without projecting through the opposite side of the cap.
    def score(x, y, length, tilt):
        coords = []
        for u, v in [(x, y), (x + length * .2, y + 1.3), (x + length, y + length * tilt)]:
            k = (v + 49) / 14
            z = 195.7 - 6.57 * k - abs(u) * .18
            coords.append(art.part.vertex(Vector((u, v, z))))
        art.part.face(coords[::-1], col(0x756D5F))

    for x, y, length in [(-27, -46, 19), (-25, -48, 13), (-8, -42, 7), (13, -47, 11)]:
        score(x, y, length, .22)

    # The tongue lies under two folded facings. Route each lace through
    # a brass eyelet and alternate the high crossing from row to row.
    normal = Vector((0, .733, .68)).normalized()
    frame = (X, normal.cross(X), normal)
    foot = (0, -21, 137)

    def at(x, distance, height):
        return offset(foot, frame, x, distance, height)

    panel(seam, at(0, 32, -11), frame, 54, 91, 25, 10, 4)
    for s in (-1, 1):
        # The quarters curve all the way down to the instep seam.
        lower = None
        for d, fold in [(-12, -14), (-8, -2), (-5, 0), (29, 0), (67, 0), (71, -6), (75, -22)]:
            row = []
            for x, h in [(20, -7), (22, 2), (37, 3), (45, -1), (53, -10), (56, -27), (44, -44)]:
                row.append(art.part.vertex(at(x*s, d, h+fold)))
            if lower:
                for i, colour in enumerate((rubber, hide, foxing, grain, hide, boot), 1):
                    quad = (lower[i-1], lower[i], row[i], row[i-1])
                    art.part.face(quad[::s], colour, True)
            lower = row
        for i in range(4):
            spin(brass, at(s*31, 20*i, 3), frame, [(-1, 6), (2, 5), (2, 3.5), (-1, 3.5)], 6)
        for i in range(3):
            d = i*20
            h = 13 if (s == 1) == (i % 2 == 0) else 6.9
            tube([at(31*s, d, 2), at(27*s, d+1, 7), at(0, d+10, h),
                  at(-27*s, d+19, 7), at(-31*s, d+20, 2)], 2.65, lace, steps=5)
    tube([at(-31, 0, 3), at(-27, -4, 7), at(0, -7, 6), at(27, -4, 7),
          at(31, 0, 3)], 2.65, lace, steps=5)
    # A short lace keeper holds the bight against the padded tongue.
    tube([at(-31, 60, 2), at(-22, 65, 9), at(0, 62, 8),
          at(22, 64, 9), at(31, 60, 2)], 2.7, lace, steps=5)
    panel(web, at(0, 63, 8), frame, 15, 17, 9, 3)
    # Two short anti-abrasion ribs follow the different contours
    # of the inner and outer sidewalls.
    for s in (-1, 1):
        inset = 6 if s < 0 else 0
        for j in (0, 1):
            z = 27 + j * 23
            x = s * (59 - inset + j * 3.1)
            tube([(x - s * 6, -65, z - 10), (x, -56, z - 5), (x + s * 3, -42, z + 8),
                  (x + s * 3, -33, z + 15), (x - s * 6, -28, z + 19)], 2.8, grain, steps=4)
    finish_gear("CrewBoot")


def trousers():
    begin()
    # Bias-cut cloth pinched at the knee and over the collar. Creases
    # change direction at each dart, fading underneath the reflector.
    sections = [
        (-336, 50, 56, -5, 1, seam), (-294, 63, 71, -5, 4, pad),
        (-279, 71, 76, -6, 5, pad), (-268, 64, 68, -5, 4, seam),
        (-259, 67, 74, -2, 2, pad), (-254, 68, 76, -2, 1, seam),
        (-251, 69, 77, -2, 1, web), (-226, 70, 78, -2, 1, col(0xD8D6BF)),
        (-222, 68, 74, -2, 1, seam), (-213, 70, 76, -3, 3, pad),
        (-202, 65, 69, -3, 4, pad), (-181, 70, 79, -6, 5, pad),
        (-153, 69, 80, -10, 5, pad), (-124, 73, 87, -13, 4, pad),
        (-101, 73, 87, -10, 4, pad), (-79, 66, 74, -9, 6, pad),
        (-61, 73, 76, -6, 5, pad), (-49, 68, 71, -7, 4, pad),
        (-29, 74, 77, -3, 3, pad), (25, 65, 61, 0, 2, pad),
    ]
    rows = []
    for i, (y, w, depth, z, fold, colour) in enumerate(sections):
        ring = []
        for j in range(16):
            t = j * tau / 16
            wrinkle = fold * (.75*sin(5*t + i*.42) + .51*sin(t*7-i*.28))
            bias = fold * (sin(t*2+.4) + .51*sin(t*3 + i*.51))
            ring.append(((w+wrinkle)*sin(t), y+bias, z+(depth+wrinkle)*cos(t)))
        rows.append((colour, ring))
    wrap(rows)

    # Padded boot shaft, cinched below a rolled leather edge.
    rows = []
    for y, w, d, colour in [
        (-407, 55, 61, ink), (-393, 63, 72, boot), (-379, 67, 75, boot), (-365, 70, 78, hide),
        (-355, 69, 76, rubber), (-353, 73, 80, ink),
        (-328, 74, 81, seam), (-325, 70, 77, ink), (-309, 73, 81, hide),
        (-301, 73, 81, foxing), (-294, 68, 76, grain), (-293, 60, 68, boot),
    ]:
        rows.append((colour, [(w*sin(j*tau/16), y + 6*cos(j*tau/16), d*cos(j*tau/16))
                              for j in range(16)]))
    wrap(rows)
    # Anti-snag ankle strap with a brushed steel adjuster on the outside.
    buckle = Vector((.86, 0, .51)).normalized()
    frame = (Y.cross(buckle), Y, buckle)
    p = (60, -337, 40)
    panel(web, p, frame, 59, 25, 12, 4, 2)
    panel(trim, offset(p, frame, 0, 0, 6), frame, 40, 32, 8, 5, 2)
    panel(ink, offset(p, frame, 0, 0, 10), frame, 33, 24, 4, 3)
    panel(hide, offset(p, frame, 5, 0, 12), frame, 36, 15, 4, 2)
    stud(anodized, offset(p, frame, 16, 0, 14), frame, 4, 3, 7)
    # A short webbing loop arches away from the collar at the top.
    lower = None
    for y, z, colour in [(-379, -70, ink), (-370, -82, seam), (-298, -89, web),
                         (-286, -86, piping), (-282, -77, web), (-302, -68, seam)]:
        row = [art.part.vertex(Vector((x, y, z))) for x in (14, -14)]
        if lower:
            art.part.face((lower[0], lower[1], row[1], row[0]), colour)
        lower = row
    panel(piping, (0, -334, -86), REAR, 17, 75, 5, 2)
    panel(chalk, (0, -322, -89), REAR, 18, 16, 4, 2)
    panel(seam, (0, -359, -90), REAR, 34, 18, 5, 3)
    finish_gear("CrewShin")


# Removable equipment. Helmet and vest parts share the uniform atlas and
# bind origins so a field kit stays in the same draw as the wearer.
bronze, anodized, chalk, porcelain, petrol, alert, border, brass, rope = map(
    col, (0xA76525, 0x465054, 0xCFD4C3, 0xF1EFCB, 0x12636C, 0xC43D25, 0x6B2922, 0xDBA451, 0xE9A442)
)


def finish_gear(name):
    # The uniform uses a tiled 69 mm weave. Move machined corners by a
    # whole number of tiles to mark them for the metal shader at bind time.
    parts = {alloy, trim, bronze, anodized, brass}
    parts.update(art.brighter(surface, 1.24) for surface in tuple(parts))
    mesh = finish(name).data
    uv = mesh.uv_layers.active.data
    for face, surface in zip(mesh.polygons, art.part.surfaces):
        if surface in parts:
            for corner in face.loop_indices:
                uv[corner].uv.x += 32


def tube(path, radius, colour, closed=False, steps=6):
    # Sweep with a transported frame. Shared rings keep coils affordable.
    coords = [Vector(p) for p in path]
    up = Z.copy()
    rings = []
    for k, pt in enumerate(coords):
        before = coords[k-1] if k or closed else pt
        after = coords[(k+1) % len(coords)] if k+1 < len(coords) or closed else pt
        forward = (after-before).normalized()
        right = forward.cross(up).normalized()
        up = right.cross(forward).normalized()
        loop = []
        for i in range(steps):
            a = i*tau/steps
            loop.append(art.part.vertex(pt + radius * (up * cos(a) + right * sin(a))))
        rings.append(loop)
    for k in range(0 if closed else 1, len(rings)):
        for j in range(steps):
            c = colour(k, j) if callable(colour) else colour
            prev = rings[k-1]
            row = rings[k]
            art.part.face((prev[j-1], prev[j], row[j], row[j-1]), c, True)
    if not closed:
        art.part.face(rings[0][::-1], colour(0, 0) if callable(colour) else colour)
        art.part.face(rings[-1], colour(0, 0) if callable(colour) else colour)


def loop_hold(x, y, z, direction):
    # Forged asymmetrical carabiner, two knurls on the screw gate.
    axis = art.rotated(BACK, direction)
    p = (x, y, z)
    path = [offset(p, axis, i, j, 0) for i, j in
            [(-21, 34), (-17, 46), (-9, 51), (13, 54), (25, 48),
             (30, 36), (8, -39), (2, -47), (-9, -50), (-19, -48), (-26, -38)]]
    tube(path, 5.8, alloy, True, 8)
    delta = (path[6]-path[5]).normalized()
    frame = (Z, delta.cross(Z), delta)
    spin(orange, (path[6]+path[5])*0.5, frame, [(-25, 6),(-22, 9),(-2, 9),(2, 8),(19, 8),(23, 6)], 9)
    for n in (-16, -8):
        stud(anodized, (path[6]+path[5])*0.5+delta*n, frame, 9.55, 3, 9)
    stud(ink, path[5]+Z*5, BACK, 3, 4, 8)


def shell_window():
    # Parking hinges carry a curved shield above the brow. The coloured
    # laminate inherits the moving reflection of the overhead lighting.
    cuts = 22
    for layer in (0, 1, 2):
        inner = [(-50, 0),(-46, 3),(-42, 3),(-41, 1),
                 (38, 1),(40, 4),(43, 4),(46, 1)]
        if layer:
            f = (42 if layer == 1 else -46)
            inner = [(f, 3),(f+1, 4.5),(f+3, 4.5)]
        rows = []
        def surface(j, dy, extra):
            t = (j/cuts-0.5)*2
            a = t*1.445
            # Slight backwards rake and an arched bottom seal for the nose.
            depth = 159 + extra - dy*0.28
            relief = max(0, 1-dy/16) * 3.8 * exp(-t*t*26)
            return Vector(((144+extra)*sin(a),
                           230+dy*(1-0.45*abs(t)**3)+relief-27*t*t,
                           depth*cos(a)-17))

        for k, (dy, extra) in enumerate(inner):
            arcs = [art.part.vertex(surface(j, dy, extra)) for j in range(cuts+1)]
            if rows:
                for j in range(1, cuts+1):
                    material = bronze if layer else [rubber, pad, seam, glass, seam, pad, rubber][k-1]
                    art.part.face((rows[-1][j-1], rows[-1][j], arcs[j], arcs[j-1]), material, True)
            rows.append(arcs)
        if layer == 0:
            # Surface scores taper and track the same ruled arc as the shield.
            def scratch(u, v):
                i = int(u)
                bottom = surface(i, -41, 2).lerp(surface(i+1, -41, 2), u-i)
                top = surface(i, 38, 2).lerp(surface(i+1, 38, 2), u-i)
                return art.part.vertex(bottom.lerp(top, v))

            for u, v, span in [(8.8, .75, .8), (13.2, .37, 1.4), (13.4, .41, 1.1),
                               (13.8, .43, .55), (5.2, .27, 1.1), (17.6, .2, .75)]:
                art.part.face((scratch(u, v), scratch(u+span, v+span*.12),
                               scratch(u+.1, v+.017)), col(0x637B7D))
    for s, frame in SIDES:
        cable(pad, [(s*132, 154, 0), (s*143, 188, 8), (s*144, 207, 7)], 11, 7)
        stud(ink, (s*144, 203, 6), frame, 27, 13, 12, 2)
        stud(bronze, (s*152, 203, 6), frame, 19, 8, 12, 2)
        stud(ink, (s*157, 203, 6), frame, 10, 4, 6)
        panel(chalk, (s*148, 203, 45), frame, 27, 26, 7, 4, 2)


def technical():
    begin()
    shell_window()
    # Low profile battery pack on the back.
    panel(pad, (0, 196, -146), REAR, 107, 53, 32, 10, 5)
    panel(orange, (0, 194, -163), REAR, 88, 15, 4, 3, 1)
    finish_gear("CrewTechHead")
    begin()
    # Webbing and two steel locking gates anchored to the chest roll.
    panel(web, (-83, 352, 164), BACK, 107, 124, 16, 15, 5, -0.13)
    for j, direction in enumerate((0.27, -0.12)):
        x = -117+56*j
        panel(orange, (x, 394, 179), BACK, 26, 55, 12, 5, 3, -0.19)
        panel(seam, (x, 403, 186), BACK, 22, 18, 4, 1)
        loop_hold(x, 331+16*j, 188+5*j, direction)
    # Rope bights are restrained at the pack saddle and at the bottom.
    panel(boot, (0, 304, -182), REAR, 264, 384, 81, 39, 16)
    for i in range(6):
        path = []
        for j in range(32):
            a = j*tau/32
            x = (-45+18*i) + (77 + i*2)*sin(a)
            y = 353 + (183+5*i)*cos(a)
            z = -226 - i*5 - 6*cos(a+3*i)
            path.append((x, y, z))
        tube(path, 8.4, lambda k, j: (ink if (k*5+j+i)%13==1 else rope), True)
    for y in [219, 453]:
        panel(anodized, (0, y, -244), REAR, 291, 41, 72, 13, 8)
        panel(orange, (0, y, -281), REAR, 101, 28, 4, 3)
        panel(rubber, (0, y, -284), REAR, 50, 22, 7, 4)
    finish_gear("CrewTechVest")


def command():
    begin()
    # Embossed white dual ridge follows the actual shell, above the lamp.
    for s in (-1,1):
        line = [(s*28, y, z) for y,z in [
            (238,115),(248,108),(260,94),(268,78),(273,60),
            (277,35),(280,10),(279,-17),(277,-40),(270,-75),(249,-104),(219,-127),(186,-141)]]
        tube(line, 9, porcelain, False, 8)
        tube([(x+11*s, y-4, z) for x,y,z in line], 4, bronze)
    # Removable helmet camera. Its faceplate, mic and lens have separate recesses.
    panel(ink, (129, 198, -11), RIGHT, 71, 40, 23, 6, 3)
    panel(pad, (154, 204, 2), RIGHT, 91, 51, 43, 9, 4)
    x, y = 154, 204
    stud(ink, (x, y, 51), BACK, 24, 13, 12, 3)
    stud(bronze, (x, y, 59), BACK, 18, 5, 14)
    stud(seam, (x, y, 63), BACK, 15, 6, 14)
    stud(glass, (x, y, 66), BACK, 11, 3, 14)
    stud(chalk, (x-4, y+5, 68), BACK, 2.4, 2, 8)
    for i in range(4):
        panel(boot, (176, 204, -29+i*10), RIGHT, 5, 25, 4)
    panel(alert, (177, 204, 23), RIGHT, 12, 9, 5, 2)
    cable(ink, [(154, 204, -41),(152, 207, -64),(102, 204, -91),(49, 211, -135)], 4, 6)
    panel(rubber, (0, 201, -132), REAR, 99, 38, 42, 8, 4)
    panel(chalk, (0, 199, -154), REAR, 78, 19, 4, 2)
    for x in (-21,0,21):
        panel(ink, (x, 199, -157), REAR, 11, 21, 4, 1)
    finish_gear("CrewLeadHead")
    begin()
    for s in [-1,1]:
        # Raised brass leader chevrons, clear of the centre lock.
        panel(ink, (116*s, 393, 147), BACK, 55, 71, 12, 8, 3, -s*0.129)
        for i in range(2):
            for j in (-1,1):
                panel(brass, (116*s+10*j, 382+i*21, 155), BACK, 26, 10, 5, 2, 1, -j*0.51)
    # Flexible laminated route wallet on the lower back.
    panel(ink, (0, 221, -173), REAR, 258, 128, 56, 18, 8)
    panel(pad, (0, 234, -201), REAR, 246, 74, 17, 10, 5)
    for s in [-1,1]:
        panel(web, (s*91, 222, -207), REAR, 35, 106, 14, 6, 2)
        stud(brass, (s*91, 190, -217), REAR, 9, 4, 9)
    stamp(strip, (0, 235, -211), REAR, "LEAD", 27)
    finish_gear("CrewLeadVest")


def first_aid():
    begin()
    # Hard, blue-green enamel shield. Keep the white relief high enough to
    # read between the red scanner pulses and the ceiling fluorescent lights.
    panel(seam, (0, 224, 129), BACK, 93, 83, 32, 21, 6)
    panel(chalk, (0, 224, 145), BACK, 91, 83, 9, 20, 3)
    panel(petrol, (0, 224, 150), BACK, 84, 76, 8, 20, 2)
    for a in (0, pi/3, -pi/3):
        panel(porcelain, (0, 224, 155+0.41*a), BACK, 60, 14, 3, 3, 1, a)
    for s, frame in SIDES:
        panel(petrol, (128*s, 202, -19), frame, 98, 41, 9, 7, 2)
        for w,h in [(27,9),(9,27)]:
            panel(porcelain,(134*s,202,-19),frame,w,h,4)
        panel(ink, (s*122, 204, 36), BACK, 27, 26, 47, 6, 3)
        stud(anodized, (s*122, 204, 61), BACK, 13, 11, 10, 2)
        stud(glass, (s*122, 204, 68), BACK, 11, 5, 12)
        stud(strip, (s*122, 204, 71), BACK, 7, 4, 12)
    finish_gear("CrewMedicHead")
    begin()
    # A compact split trauma satchel replaces both chest tools. Buckles
    # and ties run below the neck seal to leave room to bend.
    panel(border, (0, 355, 168), BACK, 249, 134, 42, 17, 7)
    panel(alert, (0, 355, 189), BACK, 225, 124, 26, 14, 8)
    panel(ink, (0, 355, 203), BACK, 110, 91, 8, 11, 2)
    panel(porcelain, (0, 355, 208), BACK, 99, 83, 4, 6, 1)
    for w,h in [(59,20),(20,59)]:
        panel(petrol, (0, 355, 212), BACK, w, h, 5, 2, 1)
    for s in [-1, 1]:
        panel(web, (s*87, 354, 202), BACK, 28, 125, 12, 2, 1)
        panel(ink, (s*87, 354, 209), BACK, 39, 47, 13, 5, 3)
        panel(trim, (s*87, 354, 218), BACK, 22, 30, 6, 4, 2)
    # Moulded protection around the sterile pack. The trauma shears
    # slide under the webbing, away from the guiding hand and elbow.
    for x in [-108, 108]:
        cable(border, [(x, 303, 204), (x, 409, 204)], 3, 5)
        for y in (314, 396):
            stud(brass, (x, y, 208), BACK, 3.4, 3.1, 8)
    panel(border, (0, 292, 187), BACK, 204, 18, 15, 6, 2)
    panel(ink, (0, 292, 195), BACK, 163, 4, 4, 1)
    cable(rope, [(45, 293, 198), (73, 275, 212), (76, 267, 211), (45, 290, 196)], 2.7, 6)
    for x in [-19, 19]:
        cable(alloy, [(x, 430, 180), (-x, 393, 175)], 3.4, 6)
        spin(orange if x > 0 else rubber, (x, 443, 182), BACK,
             [(-5, 11), (-5, 15), (-3, 17), (4, 17), (6, 14), (6, 11), (4, 10), (-5, 11)], 16)
    stud(alloy, (0, 414, 186), BACK, 4, 6, 12)
    for s in [-1, 1]:
        # Keep a narrow slot visible between the buckle and nylon.
        panel(ink, (s * 87, 354, 222), BACK, 14, 18, 3, 2)
        panel(trim, (s * 87, 353, 224), BACK, 4, 24, 3, 1)
        for i in range(6):
            panel(col(0x8C8772), (s * (79 + 3 * i), 402, 209), BACK, 1.4, 4, 1)
    # Insulated medical rucksack with a welded perimeter, compression
    # straps, padded lid and grab loop high on the shoulder line.
    panel(border, (0, 306, -187), REAR, 304, 419, 124, 39, 17)
    panel(alert, (0, 318, -243), REAR, 288, 377, 65, 33, 12)
    panel(seam, (0, 304, -269), REAR, 262, 296, 21, 18, 8)
    panel(alert, (0, 325, -280), REAR, 255, 242, 21, 16, 7)
    panel(petrol, (0, 347, -291), REAR, 114, 112, 11, 19, 3)
    for w,h in [(83,25),(25,83)]:
        panel(porcelain, (0, 347, -299), REAR, w, h, 6)
    for s in [-1,1]:
        panel(seam, (s*91, 312, -284), REAR, 31, 371, 24, 5, 3)
        panel(chalk, (s*91, 433, -298), REAR, 18, 75, 3, 2)
        panel(ink, (s*91, 240, -302), REAR, 45, 52, 15, 5, 3)
        panel(trim, (s*91, 237, -310), REAR, 27, 27, 6, 4)
    loop = [(83*cos(pi*j/14), 490+54*sin(pi*j/14), -223) for j in range(15)]
    tube(loop, 11, rubber)
    panel(chalk, (0, 188, -294), REAR, 251, 29, 6, 5, 1)
    finish_gear("CrewMedicVest")



def workshop(path, target, camera):
    for mat in [m for m in bpy.data.materials if m.users]:
        graph = mat.node_tree
        bsdf = graph.nodes.get("Principled BSDF")
        if not bsdf:
            continue
        color = graph.nodes.new("ShaderNodeVertexColor")
        color.layer_name = "Color"
        graph.links.new(color.outputs[0], bsdf.inputs["Base Color"])
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Dawn")
    scene.world.color = (0.11, 0.15, 0.21)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.render.resolution_x, scene.render.resolution_y = 1152, 1152

    def aim(data, pos):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
        return obj

    for pos, power, tint in [
        ((-2, -2, 3), 220, (0.6, 0.82, 1)),
        ((1, 1, 2), 140, (1, 0.57, 0.23)),
        ((2, -3, 3), 155, (1, 0.94, 0.89)),
    ]:
        lamp = bpy.data.lights.new("Softbox", "AREA")
        lamp.energy, lamp.color, lamp.size = power, tint, 1.6
        aim(lamp, pos)
    scene.camera = aim(bpy.data.cameras.new("Inspection"), camera)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.shading.color_type = "VERTEX"
            area.spaces.active.overlay.show_overlays = False
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


if __name__ == "__main__":
    head()
    portrait()
    torso()
    limbs()
    glove()
    technical()
    command()
    first_aid()
    art.export_model(dest / "responders.glb")
    if "--" in sys.argv:
        for name, h in [("Helmet", 1.511), ("Vest", 0.95), ("Belt", 0.89)]:
            bpy.data.objects["Crew" + name].location = (0, -0.025 if name == "Helmet" else 0, h)
        for name in ("Voice", "Face", "BrowA", "BrowB", "Lids", "Iris"):
            bpy.data.objects["Crew" + name].location = bpy.data.objects["CrewHelmet"].location
        for name, w, h in [
            ("Arm", 0.203, 1.385),
            *((n, 0.203, 1.084) for n in ("Sleeve", "Palm", "Fingers", "Tips", "Thumb")),
            ("Thigh", 0.097, 0.89),
            ("Shin", 0.097, 0.466),
            ("Boot", 0.097, 0.054),
        ]:
            obj = bpy.data.objects["Crew" + name]
            obj.location = (w, 0, h)
            other = obj.copy()
            bpy.context.collection.objects.link(other)
            other.location.x = -w
            other.scale.x = -1
        # The GLB contains the common suit once. Keep three fitted variants
        # side-by-side in the editable file for silhouette and fit reviews.
        bpy.data.objects["CrewLamp"].location = bpy.data.objects["CrewHelmet"].location
        for name in ("Radio", "Badge"):
            bpy.data.objects["Crew" + name].location = bpy.data.objects["CrewVest"].location

        variants = ("Tech", "Lead", "Medic")
        colours = (0x2B6183, 0xE9C839, 0xAD5538)
        common = list(bpy.context.collection.objects)
        for index, role in enumerate(variants):
            collection = bpy.data.collections.new(role)
            bpy.context.scene.collection.children.link(collection)
            for source in common:
                special = next((r for r in variants if source.name.startswith("Crew"+r)), None)
                if special and special != role:
                    continue
                if source.name == "CrewLamp" and role != "Lead":
                    continue
                if source.name == "CrewBadge" or (source.name == "CrewRadio" and role != "Tech"):
                    continue
                obj = source.copy()
                obj.data = source.data.copy()
                collection.objects.link(obj)
                if special:
                    obj.location = bpy.data.objects["CrewHelmet" if source.name.endswith("Head") else "CrewVest"].location
                obj.location.x += (index-1)*0.82
                tint = art.rgb(0xDEDAC5 if source.name == "CrewHelmet" and role == "Medic" else colours[index])
                for corner in obj.data.color_attributes.active_color.data:
                    r,g,b,a = corner.color
                    if r > 0.01 and g == 0 and b == 0:
                        corner.color = (r*tint[0], r*tint[1], r*tint[2], a)
        # Retain modular undyed sources, including the original station badge.
        sources = bpy.data.collections.new("Source meshes")
        bpy.context.scene.collection.children.link(sources)
        sources.hide_render = True
        sources.hide_viewport = True
        for original in common:
            sources.objects.link(original)
            bpy.context.collection.objects.unlink(original)
        workshop(Path(sys.argv[sys.argv.index("--")+1]).resolve(), (0, 0, 1.13), (0.57, -3.95, 1.94))

"""Original AR-08 rescue carbine and optic for Seoul Blackout.

Build from the repository root:
    blender --background --factory-startup --python-exit-code 1 --python scripts/blackout-art/rifle.py

The two nodes are rigid subassemblies. Keep the origin of the body at the
viewmodel rig and the origin of the optic at the eye. The game animates
the separate magazine, action, attachments and hands. Dimensions here are
in the same local millimetres as those parts, with the muzzle toward -Z.
"""

from math import cos, pi, sin, sqrt, tau
from pathlib import Path
from random import Random

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/ar08.glb"
rng = Random(813)
bpy.ops.wm.read_factory_settings(use_empty=True)


def to_linear(value):
    value /= 255
    return value / 12.92 if value < .04045 else ((value + .055) / 1.055) ** 2.4


def rgb(code):
    return tuple(to_linear(code >> i & 255) for i in (16, 8, 0)) + (1,)


def bitmap(name, color, data):
    height, width = color.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=False, is_data=data)
    rgba = np.concatenate((color, np.ones_like(color[..., :1])), -1)
    image.pixels.foreach_set(np.float32(rgba).ravel())
    image.pack()
    return image


def grain():
    """Tileable bead blast, abrasion and polish from the same height field."""
    size = 160
    rand = np.random.default_rng(421)
    a = rand.normal(.5, .028, (size, size))
    tarnish = np.zeros_like(a)
    for scale, power in ((2, .03), (6, .052), (18, .045)):
        layer = rand.normal(size=a.shape)
        # Wrapping diffusion gives continuous wear across UV repeat seams.
        for gap in range(1, scale, 2):
            for axis in (0, 1):
                layer = .25*(np.roll(layer, gap, axis)+2*layer+np.roll(layer, -gap, axis))
        tarnish += power * (layer-layer.mean()) / layer.std()
    for _ in range(132):
        x, y = rand.uniform(0, size, 2)
        angle = rand.normal(0, .48)
        steps = np.arange(rand.integers(3, 39))
        col = np.int32(x + steps * cos(angle)) % size
        row = np.int32(y + steps * sin(angle)) % size
        cut = np.sin(steps*pi/len(steps))
        a[row, col] -= cut * rand.uniform(.02, .15)
        tarnish[row, col] += cut * rand.uniform(-.41, .27)
    dx = np.roll(a, 1, 1) - np.roll(a, -1, 1)
    dy = np.roll(a, 1, 0) - np.roll(a, -1, 0)
    z = np.ones_like(a)
    normal = np.stack((dx, dy, z), -1) / np.sqrt(dx ** 2 + dy ** 2 + 1)[..., None]
    grime = np.clip(.88 + tarnish + (a-.5)*1.63, .44, 1)
    rough = np.clip(.72 - tarnish*.88 + (a-.5)*1.3, .32, 1)
    return (bitmap("Bead blast", normal * .5 + .5, True),
            bitmap("Patina", np.stack((grime, grime, grime), -1), False),
            bitmap("Satin", np.stack((z, rough, z), -1), True))


texture, patina, satin = grain()


def material(name, color, metal, rough, bump):
    mat = bpy.data.materials.new("AR08_" + name)
    mat.use_backface_culling = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgb(color)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    if bump:
        diffuse = nodes.new("ShaderNodeTexImage")
        diffuse.image = patina
        product = nodes.new("ShaderNodeMix")
        product.data_type = "RGBA"
        product.blend_type = "MULTIPLY"
        product.inputs[0].default_value = 1
        product.inputs[6].default_value = rgb(color)
        links.new(diffuse.outputs["Color"], product.inputs[7])
        links.new(product.outputs[2], bsdf.inputs["Base Color"])
        wear = nodes.new("ShaderNodeTexImage")
        wear.image = satin
        split = nodes.new("ShaderNodeSeparateColor")
        links.new(wear.outputs["Color"], split.inputs["Color"])
        mult = nodes.new("ShaderNodeMath")
        mult.operation = "MULTIPLY"
        mult.inputs[1].default_value = rough/.72
        links.new(split.outputs[1], mult.inputs[0])
        links.new(mult.outputs[0], bsdf.inputs["Roughness"])
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = texture
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = bump
        links.new(tex.outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


coat = material("Coating", 0x575f61, .30, .42, .64)
steel = material("Alloy", 0xffffff, .56, .33, .47)
composite = material("Composite", 0xffffff, .10, .61, 1.22)
print_ink = material("Inlay", 0xffffff, .16, .38, 0)

# The body paint remains a colour factor for user-selectable finishes.
shell = coat, 0xffffff
flank = coat, 0xd3d4d6
boss = coat, 0xefefef
black = steel, 0x15191e
iron = steel, 0x30363c
slate = steel, 0x454e53
smoke = steel, 0x63696c
titanium = steel, 0x969893
chrome = steel, 0xbeb9aa
bronze = steel, 0x856c50
oxide = steel, 0xae8558
rubber = composite, 0x212326
carbon = composite, 0x343939
groove = composite, 0x0e1013
amber = print_ink, 0xff9632
orange = print_ink, 0xd46b25
ivory = print_ink, 0xe2dfce
ink = print_ink, 0x9fa499
glass = print_ink, 0x4b6873

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
LEFT = (Z, Y, -X)
RIGHT = (-Z, Y, X)
BACK = (X, Y, Z)
TOP = (X, -Z, Y)


def rotated(frame, a):
    u, v, n = frame
    return u * cos(a) + v * sin(a), v * cos(a) - u * sin(a), n


def offset(p, frame, u, v, h):
    return Vector(p) + frame[0] * u + frame[1] * v + frame[2] * h


def occlusion(tree, p, n):
    """Bake contact darkening into the corners without a runtime AO pass."""
    side = n.orthogonal().normalized()
    up = n.cross(side)
    p += n * .24
    visible = 0
    samples = 21
    for i in range(samples):
        a = 2.399963 * i
        t = (i + .5) / samples
        ray = n*sqrt(1-t) + (side*cos(a) + up*sin(a))*sqrt(t)
        _, _, _, hit = tree.ray_cast(p, ray, 17)
        visible += 1 if hit is None else sqrt(hit/17)
    return .31 + .78 * (visible / samples)**1.4


class Assembly:
    """Batch hundreds of machined details into a few material draws."""
    def __init__(self):
        self.points = []
        self.faces = []
        self.surfaces = []
        self.smooth = []

    def vertex(self, p):
        self.points.append((p.x, -p.z, p.y))
        return len(self.points) - 1

    def face(self, indices, surface, smooth=False):
        self.faces.append(indices)
        self.surfaces.append(surface)
        self.smooth.append(smooth)

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        mesh.polygons.foreach_set("use_smooth", self.smooth)
        mesh.update()
        tree = BVHTree.FromPolygons(self.points, self.faces)
        ao = {}
        uv = mesh.uv_layers.new(name="Detail")
        colors = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        mesh.color_attributes.active_color = colors
        mats = list(dict.fromkeys(mat for mat, _ in self.surfaces))
        for mat in mats:
            mesh.materials.append(mat)
        # Hard edges use plane-projected brush marks. Project each lathe
        # sector along its dominant normal to keep close-up density even.
        for face, (mat, color) in zip(mesh.polygons, self.surfaces):
            face.material_index = mats.index(mat)
            tint = rgb(color)
            axis = max(range(3), key=lambda k: abs(face.normal[k]))
            for i in face.loop_indices:
                point = mesh.loops[i].vertex_index
                x, y, z = self.points[point]
                u, v = ((y, z), (x, z), (x, y))[axis]
                uv.data[i].uv = (u+.32*v) / 69, (v-.32*u) / 69
                if mat == print_ink:
                    colors.data[i].color = tint
                    continue
                n = mesh.corner_normals[i].vector
                key = point, tuple(n)
                if key not in ao:
                    ao[key] = occlusion(tree, Vector((x, y, z)), n)
                colors.data[i].color = tuple(min(1, c*ao[key]) for c in tint[:3]) + (1,)
        model = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(model)
        print(name, len(mesh.vertices), "vertices,", sum(len(f) - 2 for f in self.faces), "triangles")


def inset(poly, bevel):
    """Intersect neighbouring inset lines to bevel a convex or concave plate."""
    result = []
    for j, b in enumerate(poly):
        a, c = poly[j - 1], poly[(j + 1) % len(poly)]
        back, forward = (b - a).normalized(), (c - b).normalized()
        normal = back + forward
        result.append(b + Vector((-normal.y, normal.x)) * (bevel / max(.15, 1 + back.dot(forward))))
    return result


def brighter(surface, factor):
    mat, value = surface
    # Exposed edges catch light even in the dark station. This tint is
    # separate from the normal and roughness response to the moving lamps.
    if mat == coat:
        return surface
    code = sum(min(255, int(((value >> i) & 255) * factor)) << i for i in (16, 8, 0))
    return mat, code


def plate(surface, p, frame, profile, depth, bevel=0):
    """Extrude an outlined plate, with a machined 45 degree perimeter."""
    half = depth / 2
    bevel = min(bevel, half * .94)
    poly = list(map(Vector, profile))
    if sum(a.x * b.y - b.x * a.y for a, b in zip(poly, poly[1:] + poly[:1])) < 0:
        poly.reverse()
    n = len(poly)
    levels = [(poly, -half + bevel), (poly, half - bevel)]
    if bevel:
        inner = inset(poly, bevel)
        levels = [(inner, -half)] + levels + [(inner, half)]
    rings = []
    for path, h in levels:
        rings.append([part.vertex(offset(p, frame, q.x, q.y, h)) for q in path])
    part.face(rings[0][::-1], surface)
    for k, (low, high) in enumerate(zip(rings, rings[1:])):
        side = brighter(surface, 1.24) if bevel and k != 1 else surface
        for a in range(n):
            b = (a + 1) % n
            part.face((low[a], low[b], high[b], high[a]), side)
    part.face(rings[-1], surface)


def panel(surface, p, frame, w, h, d, cut=0, bevel=0, rotation=0):
    x, y = w / 2, h / 2
    if cut:
        c = min(cut, .98 * min(x, y))
        outline = [(-x+c, -y), (x-c, -y), (x, -y+c), (x, y-c),
                   (x-c, y), (-x+c, y), (-x, y-c), (-x, -y+c)]
    else:
        outline = [(-x, -y), (x, -y), (x, y), (-x, y)]
    plate(surface, p, rotated(frame, rotation), outline, d, bevel)


def spin(surface, p, frame, section, sides=32, smooth=True, knurl=0):
    """Turn a closed section around an axis. Zero radius creates a solid cap."""
    if sum(a[1] * b[0] - b[1] * a[0] for a, b in zip(section, section[1:] + section[:1])) < 0:
        section = section[::-1]
    rings = []
    for distance, radius in section:
        if radius == 0:
            rings.append([part.vertex(offset(p, frame, 0, 0, distance))] * sides)
            continue
        ring = []
        for j in range(sides):
            a = tau * j / sides
            r = radius + (knurl if j % 4 in (1, 2) else 0)
            ring.append(part.vertex(offset(p, frame, r * cos(a), r * sin(a), distance)))
        rings.append(ring)
    for i, curr in enumerate(rings):
        prev = rings[i-1]
        # Every fluted grip sleeve encloses a continuous barrel. Drop the
        # inward-facing wall of the sleeve, which can never be seen.
        if knurl and i == 0:
            continue
        if prev[0] == prev[1] and curr[0] == curr[1]:
            continue
        flat = abs(section[i-1][0] - section[i][0]) < .001
        for j in range(sides):
            verts = tuple(dict.fromkeys([prev[j-1], prev[j], curr[j], curr[j-1]]))
            part.face(verts, surface, smooth and not flat and not knurl)


def stud(surface, p, frame, radius, length, sides=16, bevel=0):
    t = length / 2
    if bevel:
        profile = [(-t, 0), (-t, radius), (t-bevel, radius), (t, radius-bevel), (t, 0)]
    else:
        profile = [(-t, 0), (-t, radius), (t, radius), (t, 0)]
    spin(surface, p, frame, profile, sides, sides >= 12)


def fastener(p, frame, r=4, finish=smoke):
    p = Vector(p)
    # Embed the recess, bevel and socket into a single visible surface.
    rings = []
    for depth, radius in ((-.2, 1.28), (.10, 1.28), (.10, 1), (.26, 1),
                          (.42, .83), (.42, .52), (.24, .52)):
        count = 6 if radius == .52 else 12
        rings.append([part.vertex(offset(p, frame, r*radius*cos(tau*j/count),
                                         r*radius*sin(tau*j/count), r*depth)) for j in range(count)])
    for k, surface in enumerate((groove, groove, finish, brighter(finish, 1.33), finish, iron)):
        outer, inner = rings[k:k+2]
        stride = len(outer) // len(inner)
        for j in range(len(inner)):
            indices = [outer[(j-1)*stride + t] for t in range(stride+1)]
            part.face((*indices, inner[j], inner[j-1]), surface, k in (0, 2, 3))
    part.face(rings[-1], black)


# Compact stencil alphabet, drawn as inlaid strokes rather than transparent
# decals. The stamping remains sharp when magnified on the workbench.

alphabet = {
    "0": "13971", "1": "428 79", "2": "136479", "3": "1397 46", "4": "146 39",
    "5": "314697", "6": "317964", "7": "137", "8": "13971 46", "9": "793146",
    "A": "7139 46", "B": "71364 4697", "C": "3179", "D": "71268 87",
    "E": "3179 46", "F": "317 46", "G": "317965", "H": "17 39 46", "I": "13 28 79",
    "K": "17 349", "L": "179", "M": "71539", "N": "7193", "O": "13971", "P": "71364",
    "R": "71364 59", "S": "314697", "T": "13 28", "U": "1793", "V": "183",
    "W": "17593", "X": "19 37", "Y": "153 58", "Z": "1379",
    "-": "46", "/": "73", "+": "46 28",
}
glyphs = {str(i + 1): ((i % 3) * .5, 1 - i // 3 * .5) for i in range(9)}


def stamp(surface, p, frame, text, height, width=.64):
    # Half-stroke overlap at corners prevents light leaking through glyphs.
    pen = height * .066
    step = (width + .31) * height
    for k, letter in enumerate(text):
        x = (k + .5 - len(text)/2) * step
        for stroke in alphabet.get(letter, "").split():
            for left, right in zip(stroke, stroke[1:]):
                a, b = Vector(glyphs[left]), Vector(glyphs[right])
                delta = b - a
                delta.x *= width
                if not delta.length:
                    continue
                along = delta.normalized() * pen
                across = Vector((-along.y, along.x))
                def pt(at, edge, sign):
                    v = Vector(((at.x-.5)*width, at.y-.5))*height + along*edge + across*sign
                    return part.vertex(offset(p, frame, x + v.x, v.y, 0))
                part.face((pt(a, -1, -1), pt(b, 1, -1), pt(b, 1, 1), pt(a, -1, 1)), surface)


def tick(surface, p, frame, w, h, angle=0):
    frame = rotated(frame, angle)
    part.face(tuple(part.vertex(offset(p, frame, w*i/2, h*j/2, 0))
                    for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))), surface)


def receiver():
    # Five-sided upper channel. The narrow bright metal lip under the rail
    # wraps onto the rear shoulder where it catches the emergency lights.
    plate(shell, (0, 0, -41), BACK,
          [(-26, -96), (-26, -74), (-16, -62), (16, -62),
           (26, -74), (26, -96), (19, -106), (-19, -106)], 282, 2.0)
    plate(iron, (0, 0, 0), LEFT,
          [(-181, -94), (96, -94), (96, -123), (61, -148), (31, -148),
           (20, -155), (-75, -155), (-75, -168), (-174, -168), (-181, -127)], 46, 3)
    plate(boss, (0, 0, 0), LEFT,
          [(-178, -106), (96, -106), (93, -120), (59, -142),
           (17, -142), (7, -149), (-73, -149), (-85, -142), (-172, -142)], 49, 1.7)
    panel(flank, (0, -143, -125), LEFT, 91, 66, 52, 5, 3.1, -.09)
    panel(iron, (0, -171, -128), LEFT, 97, 13, 56, 2, 1.7, -.09)
    panel(slate, (0, -177, -128.5), LEFT, 96, 4, 55, 1, .8, -.09)
    for side, basis in [(-1, LEFT), (1, RIGHT)]:
        def face(x, y, z):
            return side * x, y, z
        panel(slate, face(24, -102, -41), basis, 264, 7, 4, 2, .8)
        panel(iron, face(25, -68, -49), basis, 233, 3, 2.4, .6, .45)
        panel(titanium, face(26, -67, -50), basis, 221, .75, .85)
        panel(flank, face(26, -84, 33), basis, 112, 25, 3, 5, 1.1)
        # Deep track behind the movable action on the left. The right
        # carries a recessed dust shield and its pressed raised ribs.
        panel(iron, face(26.1, -84, -94), basis, 151, 22, 2.7, 4, 1)
        panel(groove, face(27.3, -84, -94), basis, 143, 17, 1, 3)
        if side == 1:
            panel(slate, face(28, -85, -103), basis, 124, 14, 3, 2, 1)
            for d in (-3, 3):
                panel(iron, face(29.5, -85+d, -100), basis, 91, 2, 1, .9)
            panel(iron, face(28.1, -95.3, -103), basis, 108, 5, 7.5, 1, .8)
        for z in (80, -13, -174):
            fastener(face(27.58, -84, z), basis, 4.2)
        for z in (51, -69):
            fastener(face(24.5, -118, z), basis, 5.8, slate)
        for i in range(7):
            panel(iron, face(27.5, -84, 64 - 6*i), basis, 3.4, 16, 1.6,
                  1.5, .45, .35*side)
        panel(black, face(27.8, -84, 5), basis, 27, 15, 1.7, 3, .5)
        for i in (-1, 0, 1):
            tick(amber if i == -1 else orange, face(28.8, -84, 5+i*7), basis, 4, 10, -.39)
        # Magwell and moulded side release.
        for i in range(5):
            panel(iron, face(26, -151, -157+i*9), basis, 4.5, 21, 2, 2, .52, .31*side)
        panel(iron, face(26, -122, -113), basis, 92, 19, 3, 4, .9)
        panel(slate, face(28, -122, -91), basis, 35, 15, 6, 4, 1.3)
        for i in range(6):
            panel(black, face(31, -122, -101+i*4), basis, 1.4, 9, .6)
        fastener(face(27.4, -122, -146), basis, 5.1)
        name = face(25, -124, -35)
        panel(iron, name, basis, 53, 24, 3, 1.9, .9)
        stamp(ivory, face(26.6, -120, -35), basis, "AR-08", 8.1)
        stamp(ink, face(26.6, -130, -35), basis, "SEOUL / 417-B", 2.95, .71)
        for i in range(5):
            tick(ink, face(24.65, -140, -57+2.6*i), basis, 1.1, 5)
        # Selector, central pin and painted witness.
        stud(black, face(25, -131, 9), basis, 11, 6, 24, .9)
        stud(slate, face(29, -131, 9), basis, 8.2, 5, 20, .8)
        panel(iron, face(31.6, -128, 22), basis, 37, 11, 6, 3, 1.3, -.26*side)
        fastener(face(34.5, -131, 9), basis, 3.1)
        tick(amber, face(34.7, -129, 17), basis, 8, 2, -.26*side)
        for i in range(4):
            panel(smoke, face(34.6, -127+i*.84, 26+3*i), basis, 1.2, 7, .85,
                  .3, .25, -.26*side)
        stamp(ink, face(24.7, -114, 10), basis, "S", 4.4)
        stamp(orange, face(24.7, -141, -3), basis, "F", 4.4)
        # Small scratches crossing the raised metal.
        for _ in range(20):
            tick(smoke, face(26.13, -102+rng.uniform(-2, 2), rng.uniform(-150, 67)),
                 basis, rng.uniform(.7, 6), rng.uniform(.08, .35), rng.uniform(-.4, .45))


def grip():
    plate(iron, (0, 0, 0), LEFT,
          [(-80, -144), (-69, -144), (-69, -162), (-64, -178), (-56, -185),
           (10, -189), (10, -198), (-59, -194), (-68, -191), (-74, -184), (-79, -161)],
          17, 1.9)
    plate(oxide, (0, 0, 0), LEFT,
          [(-42, -147), (-26, -147), (-23, -153), (-23, -162), (-26, -170),
           (-36, -178), (-43, -179), (-44, -177), (-36, -170), (-33, -163), (-35, -155)],
          9, 1.1)
    base = Vector((0, -200, 17))
    frame = rotated(LEFT, .29)
    at = lambda *p: offset(base, frame, *p)
    plate(rubber, base, frame,
          [(-27, -62), (27, -62), (27, 30), (36, 50), (54, 58),
           (54, 67), (-29, 67), (-31, 47), (-24, 32)], 37, 5.8)
    panel(iron, at(0, -60, 0), frame, 59, 16, 40, 5, 2.4)
    panel(carbon, at(0, -66, 0), frame, 57, 7, 38, 2.1, 1.4)
    for sign, side in [(-1, RIGHT), (1, LEFT)]:
        panel(carbon, at(0, -8, 18*sign), frame, 43, 86, 3, 7, 1.1)
        for i in range(13):
            panel(rubber, at(0, -43+5.7*i, 19.7*sign), frame, 35, 3.3, 1.4, 1, 0, -.10)
        fastener(at(0, 43, 18.5*sign), side, 4)


def stock():
    spin(iron, (0, -98, 0), BACK,
         [(86, 0), (86, 26), (102, 29), (123, 29), (128, 23),
          (221, 23), (221, 0)], 24)
    panel(black, (0, -101, 104), LEFT, 17, 64, 56, 3, 1.9)
    panel(slate, (0, -77, 96), LEFT, 23, 17, 70, 3, 2)
    panel(iron, (0, -100, 158), LEFT, 110, 70, 51, 10, 4)
    plate(flank, (0, 0, 0), LEFT,
          [(177, -68), (330, -68), (362, -88), (362, -145),
           (326, -145), (296, -120), (210, -120), (177, -103)], 54, 5)
    plate(carbon, (0, 0, 0), LEFT,
          [(136, -71), (141, -66), (150, -62), (164, -60), (304, -60),
           (318, -62), (330, -66), (339, -73), (339, -90), (333, -95),
           (179, -95), (163, -91), (136, -89)], 59, 5)
    plate(iron, (0, 0, 0), LEFT,
          [(167, -113), (204, -111), (222, -126), (344, -178),
           (357, -181), (357, -205), (336, -202), (178, -137)], 40, 3.8)
    panel(iron, (0, -132, 357), LEFT, 31, 155, 51, 12, 5, -.08)
    plate(rubber, (0, -130, 377), rotated(LEFT, -.08),
          [(-9, 79), (3, 79), (10, 73), (11, 64), (7, 30), (5, 1), (7, -30),
           (11, -64), (10, -73), (3, -79), (-9, -79)], 53, 3.2)
    for i in range(14):
        z = 383-.8*(i-6.5)+.142*(i-6.5)**2
        panel(carbon, (0, -65-10*i, z), LEFT, 5.1, 5.6, 48, 1, 0, -.08)
    for side, frame in [(-1, LEFT), (1, RIGHT)]:
        for z in (105, 338):
            fastener((28*side, -100, z), frame, 6.5)
        fastener((25.4*side, -164, 356), frame, 7)
        panel(rubber, (27*side, -108, 249), frame, 119, 15, 3.3, 5, .8)
        panel(slate, (28*side, -108, 224), frame, 58, 8, 4, 3.5, 1)
        for i in range(10):
            tick(amber if i == 2 else ink, (29.68*side, -85, 210+11*i), frame,
                 2.3 if i == 2 else 1.2, 8 if i % 2 == 0 else 4)
        stamp(ink, (29.7*side, -75, 259), frame, "HANEUL    /    R-008", 4.1)
        panel(black, (25.4*side, -112, 153), frame, 77, 24, 2, 4, .9)
        for i in range(6):
            panel(slate, (26.2*side, -112, 124+11*i), frame, 7, 15, 2, 1.6, .66, .35*side)
        for i in range(6):
            panel(carbon, (20*side, -140-8*i, 211+i*19), frame,
                  13, 13, 2, 2, .8, .40*side)


def vent(p, frame, trim):
    # A real opening, with the dark shroud visible behind the cut edge.
    # Keep the outer perimeter rectangular to tile each row into one flat.
    def rim(x, y, c, z):
        points = [(-x+c, -y), (x-c, -y), (x, -y+c), (x, y-c),
                  (x-c, y), (-x+c, y), (-x, y-c), (-x, -y+c)]
        return [part.vertex(offset(p, frame, a, b, z)) for a, b in points]
    border = [(-18, -15.31), (18, -15.31), (18, 15.31), (-18, 15.31)]
    edge = [part.vertex(offset(p, frame, x, y, 0)) for x, y in border]
    lip = rim(15.7, 7.3, 3.8, 0)
    hole = rim(14.5, 6.1, 3.1, -1.2)
    bottom = rim(14.5, 6.1, 3.1, -6)
    for i in range(4):
        a, b = i*2, i*2+1
        part.face((edge[i], edge[(i+1)%4], lip[b], lip[a]), trim)
        part.face((edge[i], lip[a], lip[a-1]), trim)
    for j in range(8):
        part.face((lip[j-1], lip[j], hole[j], hole[j-1]), smoke)
        part.face((hole[j-1], hole[j], bottom[j], bottom[j-1]), iron)


def handguard():
    axis = (0, -100, 0)
    spin(black, axis, BACK, [(-443, 0), (-443, 25), (-432, 32), (-187, 32),
                             (-180, 27), (-170, 27), (-170, 0)], 24)
    for z, length in ((-439, 19), (-204, 22)):
        spin(flank, axis, BACK, [(z, 23), (z, 37), (z+3, 40),
                                 (z+length-2, 40), (z+length, 37), (z+length, 23)], 8, False)
    for z in (-442, -426, -418, -201, -184):
        spin(iron, axis, BACK, [(z-3.3, 34), (z-3.3, 40), (z-2, 41.5),
                                (z+2, 41.5), (z+3.3, 40), (z+3.3, 34)], 8, False)
    for i in range(8):
        angle = (i+.5) * tau/8
        n = X*cos(angle) + Y*sin(angle)
        frame = Z, n.cross(Z), n
        base = Vector(axis) + n * (40*cos(pi/8))
        for j in range(6):
            vent(base + Z*(-400+36*j), frame, shell if i % 2 else boss)
        if i in (0, 3, 4, 7):
            fastener(base-Z*431, frame, 3.7, slate)
            fastener(base-Z*192, frame, 3.7, slate)
            for j in range(3):
                panel(iron, offset(base, frame, -384+72*j, -11, 0), frame, 59, 4, 1.8, 1, .5)
    spin(slate, axis, BACK, [(-516, 0), (-516, 13), (-489, 13), (-484, 15), (-436, 15),
                             (-436, 0)], 24)
    spin(iron, axis, BACK, [(-481, 14), (-481, 16), (-479, 19), (-461, 19),
                            (-460, 22), (-443, 22), (-441, 20), (-441, 14)], 20, False)
    spin(black, axis, BACK, [(-473, 18), (-473, 21), (-466, 21), (-466, 18)], 40, False, 1.2)


def rail():
    plate(iron, (0, 0, -175), BACK,
          [(-10, -67), (10, -67), (15, -62), (15, -60), (11, -57),
           (-11, -57), (-15, -60), (-15, -62)], 531, .7)
    for j in range(48):
        z = 84 - 11*j
        plate(slate, (0, 0, z), BACK, [(-11, -59), (11, -59), (14.5, -55.2),
                                      (11.5, -52), (-11.5, -52), (-14.5, -55.2)], 6, .62)
        # Worn edges nearest the camera get patchy broken paint.
        if j < 9 or j % 4 == 0:
            for _ in range(3):
                tick(titanium if j % 2 else smoke,
                     (rng.uniform(-8, 8), -51.96, z+rng.uniform(1.55, 2.33)),
                     TOP, rng.uniform(1, 5), rng.uniform(.36, .53), rng.uniform(-.17, .17))
        if j < 8 and j % 2 == 1:
            stamp(ink, (0, -51.95, z), TOP, "T" + str(j+1), 2.85)
    for side, frame in [(-1, LEFT), (1, RIGHT)]:
        for i in range(8):
            tick(amber if i == 7 else ink, (15.09*side, -61, 73-i*11), frame, 3.8, 1.65)
    panel(iron, (0, -69, 92), BACK, 42, 12, 10, 3, 1)
    for i in (-1, 1):
        fastener((i*13, -69, 97), BACK, 2.9)
    stamp(ivory, (0, -69, 97.1), BACK, "08", 5.4)


def light():
    axis = (-57, -88, 0)
    panel(iron, (-40, -88, -410), LEFT, 43, 23, 36, 6, 3)
    spin(iron, axis, BACK, [(-470, 0), (-470, 17), (-468, 20), (-438, 20), (-430, 15),
                            (-365, 15), (-358, 12), (-358, 0)], 32)
    spin(slate, axis, BACK, [(-467, 19), (-467, 20), (-464, 21.5), (-438, 21.5),
                             (-435, 20), (-435, 18)], 32)
    for z in (-459, -443, -438, -420, -401):
        r = 22.7 if z < -430 else 17
        spin(black, axis, BACK, [(z-1.5, r-3), (z-1.5, r), (z+1.5, r), (z+1.5, r-3)], 24)
    # Dark optical gasket, turned reflector and a recessed LED emitter.
    spin(black, axis, BACK, [(-472, 14.8), (-472, 17.4), (-468, 19.5), (-468, 14.8)], 32)
    spin(titanium, axis, BACK, [(-471.6, 14.4), (-471.6, 15.1), (-469.1, 15.1),
                                 (-469.1, 5.4)], 32)
    stud(glass, (-57, -88, -470), BACK, 9, .5, 24)
    stud(chrome, (-57, -88, -470.45), BACK, 5.5, .7, 16)
    stud(ivory, (-57, -88, -470.68), BACK, 4.3, .6, 16)
    spin(black, axis, BACK, [(-392, 14), (-392, 15.5), (-367, 15.5), (-367, 14)], 56, False, 1.3)
    spin(orange, axis, BACK, [(-366, 14), (-366, 16), (-364, 16), (-364, 14)], 28)
    stud(rubber, (-57, -88, -358), BACK, 11.5, 4, 28, 1.3)
    stud(carbon, (-57, -88, -356), BACK, 8.5, 1, 24)
    stamp(ink, (-57, -88, -355.4), BACK, "+", 8)


def collar(surface, start, end, outer, inner, sides=60):
    spin(surface, (0, 0, 0), BACK,
         [(start, inner), (start, outer), (end, outer), (end, inner)], sides)


def dial(frame, index):
    axis = (0, 0, -69)
    def at(x, y, z):
        return offset(axis, frame, x, y, z)
    spin(iron, axis, frame, [(34, 0), (34, 21.5), (42, 21.5), (44, 20),
                             (44, 17), (48, 17), (48, 0)], 40)
    spin(oxide, axis, frame, [(44, 16), (44, 18), (46.5, 18), (46.5, 16)], 32)
    spin(slate, axis, frame, [(47, 0), (47, 18), (49, 19.3), (59, 19.3),
                              (61, 18), (62, 16.5), (62, 0)], 40)
    spin(iron, axis, frame, [(50, 17), (50, 19.6), (59, 19.6), (59, 17)], 96, False, 1.1)
    spin(titanium, axis, frame, [(60.5, 17), (60.5, 18.53), (60.8, 18.29), (60.8, 17)], 40)
    stud(black, at(0, 0, 62.1), frame, 15.7, .8, 36, .3)
    stud(smoke, at(0, 0, 62.8), frame, 10.6, 1.8, 32, .65)
    panel(iron, at(0, 0, 63.9), frame, 17.6, 3.2, .6, 1.1, .15, .42)
    tick(black, at(0, 0, 64.26), frame, 15.8, 1.8, .42)
    for i in range(24):
        angle = i*tau/24
        mark = amber if i == index else ivory if i % 6 == 0 else ink
        tick(mark, at(13.45*cos(angle), 13.45*sin(angle), 62.62), frame,
             3.2 if i % 3 == 0 else 1.55, 1.0, angle)
        if i % 3 == 0:
            radial = frame[0]*cos(angle)+frame[1]*sin(angle)
            basis = frame[2], radial.cross(frame[2]), radial
            panel(mark, at(20.1*cos(angle), 20.1*sin(angle), 54.6), basis, 6.8, 1.7, 1.8)
    stamp(black, at(0, 5, 63.8), frame, "+", 3.2)
    stamp(black, at(0, -5, 63.8), frame, "-", 3.2)


def scope():
    # Single continuous field of view. The glass, markings and illuminated
    # reticle remain separate transparent layers that animate in the game.
    axis = (0, 0, 0)
    spin(black, axis, BACK,
         [(-122, 35), (-122, 41), (-120, 43), (-112, 43), (-109, 41),
          (-98, 41), (-96, 39), (-32, 39), (-27, 41), (-2, 41),
          (-2, 35.9), (-4, 35)], 76)
    spin(slate, axis, BACK, [(-118, 40), (-118, 43.4), (-116, 44.6),
                              (-111, 44.6), (-109, 43), (-109, 40)], 60)
    collar(iron, -112, -110, 44.6, 43)
    collar(bronze, -106, -104, 41.6, 40)
    collar(slate, -96, -41, 40.8, 37)
    for z in (-96, -45):
        spin(iron, axis, BACK, [(z, 39), (z, 42), (z+1.5, 43.5),
                                 (z+4.8, 43.5), (z+6, 42), (z+6, 39)], 52)
        collar(smoke, z+4.71, z+5.1, 43.57, 42)
    spin(slate, axis, BACK, [(-38, 38), (-38, 40), (-36, 42),
                              (-25, 42), (-23, 41), (-23, 38)], 60)
    for j in range(36):
        angle = tau*j/36
        n = X*cos(angle)+Y*sin(angle)
        frame = n.cross(Z), -Z, n
        # u cross v gives n. These are flat witness marks following the tube.
        tick(amber if j in (9, 18) else ivory if j % 3 == 0 else ink, n*42.12-Z*29, frame,
             2.7 if j % 9 == 0 else 1.25, 7 if j % 3 == 0 else 3.5)
    # The eyepiece has its own raised ribbing, thin copper spacer and
    # shallow stepped recess, so it reads well at ADS magnification.
    collar(amber, -24.6, -22.65, 42.0, 40)
    spin(iron, axis, BACK, [(-22, 37), (-22, 43.2), (-19, 44.8),
                             (-4, 44.8), (-1, 43.8), (0, 42.8), (0, 35.6),
                             (-1.4, 35), (-4.7, 35)], 88)
    spin(iron, axis, BACK, [(-19, 43), (-19, 45.1), (-5, 45.1), (-5, 43)], 176, False, 1.7)
    collar(smoke, -20.8, -20.1, 44.43, 43)
    collar(black, -5.1, -3.5, 45.5, 44)
    collar(oxide, -3.58, -2.2, 45.22, 44.1)
    collar(groove, -.1, .03, 41.95, 36.5, 88)
    collar(titanium, -.65, .25, 42.65, 42, 88)
    collar(smoke, -.31, .13, 36.7, 36, 88)
    collar(chrome, -.32, .16, 35.5, 35.05, 88)
    for i in range(8):
        a = tau * i/8
        if i in (0, 4):
            fastener((39.38*cos(a), 39.38*sin(a), .02), BACK, 1.97, smoke)
        else:
            tick(amber if i == 2 else titanium, (39.3*cos(a), 39.3*sin(a), .25),
                 BACK, 4, 2.3 if i == 2 else 1.35, a)
    for i in range(30):
        angle = rng.uniform(0, tau)
        tick(smoke if i % 4 else titanium, (42.8*cos(angle), 42.8*sin(angle), .10),
             BACK, rng.uniform(.2, .55), rng.uniform(.55, 3.5), angle+rng.uniform(-.3, .3))
    # Cast dial bosses and a facing logo plate on the opposite side.
    panel(iron, (-38, 0, -69), LEFT, 50, 33, 8, 8, 1.6)
    panel(iron, (0, 38, -69), TOP, 33, 50, 8, 8, 1.6)
    panel(black, (39, 0, -69), RIGHT, 42, 15, 6, 3, 1.2)
    stamp(ink, (42.1, 0, -69), RIGHT, "SBL-09", 5.4)
    dial(LEFT, 0)
    dial(TOP, 18)


def mount():
    panel(iron, (0, -42, -63), LEFT, 123, 14, 38, 4, 1.8)
    panel(slate, (0, -49, -63), LEFT, 146, 14, 50, 2.8, 1.8)
    # A sloping open cantilever and separate clamping shoes.
    plate(iron, (0, 0, 0), LEFT,
          [(-131, -53), (-125, -62), (-93, -76), (9, -76), (9, -68),
           (-1, -54), (-17, -54), (-8, -65), (-82, -65), (-99, -53)], 39, 1.5)
    panel(black, (0, -71, -46), LEFT, 114, 15, 45, 4, 1.75)
    for side, frame in [(-1, LEFT), (1, RIGHT)]:
        for z in (-119, -18):
            fastener((25*side, -49, z), frame, 4.92)
        panel(iron, (25*side, -49, -67), frame, 78, 9.8, 2.4, 1.5, .65)
        stamp(ivory, (26.36*side, -49, -66), frame, "HANEUL / OPTICS", 4.0)
        panel(slate, (23*side, -71, -44), frame, 88, 13, 7, 2, .9)
        for z in (-74, -15):
            fastener((26.5*side, -71, z), frame, 4.2)
    panel(black, (0, -49, 10.3), BACK, 42, 10, 1.8, 1.5, .42)
    for i in range(-6, 7):
        tick(amber if i == 0 else ink, (i*3, -49, 11.28), BACK,
             1.5 if i == 0 else .72, 6.9 if i % 3 == 0 else 3.4)
    panel(iron, (0, -71, 10.6), BACK, 41, 12, 4, 2, .9)
    for x in (-15, 15):
        fastener((x, -71, 12.65), BACK, 2.5)
    for i in (-1, 0, 1):
        tick(amber if i == -1 else orange, (i*5, -71, 12.75), BACK, 3, 6, -.39)


def begin():
    """Start a rigid node using the shared Haneul material palette."""
    global part
    part = Assembly()
    return part


def export_model(destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(destination), export_meshopt_compression_enable=True,
                              export_format="GLB", export_yup=True, export_animations=False,
                              export_vertex_color="ACTIVE", export_texcoords=True, export_tangents=False)
    print(destination.name, destination.stat().st_size, "bytes")


if __name__ == "__main__":
    begin()
    receiver()
    grip()
    stock()
    handguard()
    rail()
    light()
    part.finish("AR08_Body")

    begin()
    scope()
    mount()
    part.finish("AR08_Optic")
    export_model(DEST)

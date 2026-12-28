"""Build the abandoned canvas satchel on the first bench.
Run with blender -b --factory-startup --python scripts/blackout-art/satchel.py
"""
import math
from pathlib import Path
import bpy
from mathutils import Vector

out = Path(__file__).resolve().parents[2] / 'public/games/seoul-blackout/models/satchel.glb'
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, colors = [], [], []
pi, sin, cos = math.pi, math.sin, math.cos
clay, red, rust = 0xB54421, 0xE6632B, 0x7E2D14
navy, trim, seam = 0x192531, 0x364453, 0xD98850
nickel, canvas, gold = 0xABB9BE, 0xFFEDC5, 0xFFC32F


def vtx(p, color, light=1):
    x, y, z = p
    verts.append((x / 1000, -z / 1000, y / 1000))
    # Curvature tint and baked-in contact at the seat and backrest.
    occlusion = (.56 + .44 * min(1, y / 49)) * (.68 + .32 * min(1, (z + 120) / 105))
    colors.append(tuple((((color >> k) & 255) / 255) ** 2.2 * light * occlusion for k in (16, 8, 0)) + (1.,))
    return len(verts) - 1


def join(a, b):
    for i in range(len(a)):
        faces.append((a[i-1], a[i], b[i], b[i-1]))


def curve(a, n):
    return math.copysign(abs(a)**n, a)


def panel(x, y, z, width, height, depth, color, exponent=.36, cloth=False, sides=14):
    # Rounded sections taper at the crown. Small correlated displacements
    # fold the fabric where the side panels are stitched into the base.
    prev = None
    count = sides//2
    for j in range(count + 1):
        t = (j / count - .5) * (pi - .0001)
        r, s = curve(cos(t), exponent), curve(sin(t), exponent)
        ring = []
        for i in range(sides):
            a = 2*pi*i/sides
            u, v = curve(cos(a), exponent), curve(sin(a), exponent)
            fold = (sin(16*s + 2*u)*.018 + sin(22*s-3*u)*.012) * abs(u)**3 if cloth else 0
            radius = r * (1 + fold - (.09*max(s, 0)**1.7 if cloth else 0))
            ring.append(vtx((x+width*.5*u*radius, y+height*.5*s, z+depth*.5*v*radius),
                            color, .92 + fold*5 + .08*s))
        if prev:
            join(ring, prev)
        else:
            faces.append(tuple(ring))
        prev = ring
    faces.append(tuple(reversed(prev)))


def piping(path, radius, color, sides=6):
    prev = None
    for i, p in enumerate(path):
        t = (Vector(path[min(i+1, len(path)-1)]) - Vector(path[max(i-1, 0)])).normalized()
        n = t.cross(Vector((0, 0, 1))).normalized()
        b = t.cross(n)
        ring = [vtx(Vector(p)+radius*(n*cos(2*pi*k/sides)+b*sin(2*pi*k/sides)), color) for k in range(sides)]
        if prev:
            join(prev, ring)
        prev = ring


# The modeller's origin is the bottom centre of the padded back.
panel(0, 224, 0, 360, 448, 211, clay, .54, True, 48)
panel(0, 51, 11, 370, 102, 232, navy, .48, True, 32)
panel(1, 34, 113, 258, 9, 10, trim)
for side in (-1, 1):
    panel(139*side, 227, -68, 48, 342, 78, navy, .54)
    panel(179*side, 118, 0, 43, 153, 154, rust, .5, True)
    panel(179*side, 186, 0, 48, 24, 165, navy)
    panel(139*side, 233, 100, 24, 105, 14, rust)
    panel(139*side, 230, 110, 28, 37, 12, navy)
    panel(139*side, 230, 116, 15, 14, 3, trim)
# Zipper tape rolls over the crown with two offset welts.
for z, radius, color in ((6, 6, navy), (-4, 3, rust), (19, 2, seam)):
    piping([(174*curve(cos(a), .58)*(1-.078*sin(a)), 205+243*curve(sin(a), .54), z)
            for a in (i*pi/42 for i in range(43))], radius, color)
for z in (-32, -22):
    piping([(74*cos(i*pi/18), 436+56*sin(i*pi/18), z) for i in range(19)], 8, navy)
panel(-176, 254, -3, 67, 175, 69, 0x479396, .45)
panel(-176, 344, -3, 59, 27, 60, nickel, .53)
panel(-176, 362, -3, 40, 19, 43, navy, .53)
panel(-176, 300, 30, 29, 10, 3, canvas)
# Reflective band and stitched front pocket.
panel(0, 156, 116, 303, 213, 86, red, .42, True, 36)
panel(0, 223, 156, 275, 11, 12, rust)
panel(0, 218, 160, 260, 6, 6, navy)
panel(0, 128, 160, 281, 22, 6, gold)
panel(0, 130, 164, 280, 7, 3, canvas)
for i in range(-12, 13):
    panel(i*10, 106, 160, 5, 1.8, 2, seam, .4, sides=8)
panel(-79, 171, 161, 76, 34, 5, navy)
for i in range(3):
    panel(-98+i*17, 169+i*2, 164, 8, 11+i*5, 2, 0xDFE6CE, sides=8)
panel(0, 329, 105, 103, 53, 9, rust)
panel(0, 329, 111, 97, 46, 6, canvas)
for j, w in enumerate((58, 40, 50)):
    panel(-28+w*.5, 338-9*j, 115, w, 3, 2, trim, sides=8)
# A rabbit keychain hangs from the brass slider.
panel(88, 215, 166, 17, 15, 10, nickel)
piping([(88, 218, 171), (92, 198, 181), (83, 189, 184)], 3, gold)
for i in (-1, 1):
    panel(83+i*10, 177, 187, 11, 34, 10, canvas, .94)
    panel(83+i*10, 181, 192, 5, 15, 3, 0xF2A684, .93)
panel(83, 158, 190, 48, 41, 37, canvas, .99)
for i in (-1, 1):
    panel(83+i*10, 160, 207, 5, 6, 4, navy, 1., sides=12)
panel(83, 154, 209, 5, 3, 2, rust, .97, sides=12)

mesh = bpy.data.meshes.new('Canvas')
mesh.from_pydata(verts, [], faces)
mesh.update()
attr = mesh.color_attributes.new(name='Dye', type='BYTE_COLOR', domain='POINT')
for datum, ink in zip(attr.data, colors):
    datum.color = ink
for face in mesh.polygons:
    face.use_smooth = True
fabric = bpy.data.materials.new('Twilight Canvas')
fabric.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = .77
fabric.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (1., 1., 1., 1.)
fabric.use_backface_culling = True
mesh.materials.append(fabric)
bpy.context.collection.objects.link(bpy.data.objects.new('Lost property', mesh))
bpy.ops.export_scene.gltf(export_meshopt_compression_enable=True, filepath=str(out), export_format='GLB', export_yup=True,
                          export_vertex_color='ACTIVE', export_animations=False)
print(len(verts), 'vertices,', out.stat().st_size, 'bytes')

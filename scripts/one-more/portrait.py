"""Sculpt and rig the night technician. Uses Blender 4.5 LTS in background mode.

    blender -b --factory-startup --python scripts/one-more/portrait.py
    # or python scripts/one-more/portrait.py with the official bpy module
    # ONE_MORE_FACE_BLEND optionally saves the editable shape keys and studio.

The profile and landmarks below are in millimetres. The origin is the jaw
pivot on the worker rig, looking along +Z in glTF space.
"""
import os
from math import sin, cos, sqrt, pi, exp
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector


BASE = Path(__file__).resolve().parents[2]
OUT = BASE / 'public/games/one-more/portrait.glb'
PLATE = BASE / 'docs/one-more/portrait.png'
if not bpy.app.background:
    raise RuntimeError('Build the portrait in a fresh background Blender process.')
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(7338)
tau = 2 * pi


def saturate(x):
    return min(max(x, 0), 1)


def smooth(x, low, high):
    u = saturate((x - low) / (high - low))
    return u * u * (3 - 2 * u)


def lerp(a, b, t):
    return a + (b - a) * t


def vec(p):
    x, y, z = p
    return Vector((x * .001, -z * .001, y * .001))


def tint(srgb, gain=1):
    return tuple(gain * ((v / 255 + .055) / 1.055) ** 2.4 for v in bytes.fromhex(srgb)) + (1.,)


def material(name, rough, use_plate=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    p = tree.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = rough
    p.inputs['Base Color'].default_value = (1, 1, 1, 1)
    if use_plate:
        b = tree.nodes.new('ShaderNodeTexImage')
        b.location = -520, 210
        b.image = bpy.data.images.load(str(PLATE), check_existing=True)
        if not b.image.packed_file:
            b.image.pack()
        tree.links.new(b.outputs['Color'], p.inputs['Base Color'])
    return m


class Sculpt:
    def __init__(self, label, mat):
        self.label = label
        self.mat = mat
        self.pos, self.uv, self.rgba, self.quads = [], [], [], []
        self.morph = {}

    def point(self, p, rgba, uv=(0, 0)):
        self.pos.append(vec(p))
        self.uv.append(uv)
        self.rgba.append(rgba)

    def patch(self, cols, rows, fn, closed=False, flipped=False):
        start = len(self.pos)
        stride = cols if closed else cols + 1
        for j in range(rows + 1):
            for i in range(stride):
                fn(i / cols, j / rows, i, j)
                if j == rows or i == cols:
                    continue
                a = start + j * stride + i
                b = a - i + (i + 1) % stride
                q = (a, b, b + stride, a + stride)
                self.quads.append(q[::-1] if flipped else q)

    def finish(self):
        m = bpy.data.meshes.new(self.label)
        m.from_pydata(self.pos, [], self.quads)
        m.update()
        m.materials.append(self.mat)
        for f in m.polygons:
            f.use_smooth = True
        if any(uv != (0, 0) for uv in self.uv):
            uv = m.uv_layers.new(name='Registration')
            for loop in m.loops:
                uv.data[loop.index].uv = self.uv[loop.vertex_index]
        color = m.color_attributes.new(name='Pigment', type='FLOAT_COLOR', domain='POINT')
        for i, rgba in enumerate(self.rgba):
            color.data[i].color = rgba
        obj = bpy.data.objects.new(self.label, m)
        bpy.context.collection.objects.link(obj)
        if self.morph:
            obj.shape_key_add(name='Basis')
            for name, delta in self.morph.items():
                key = obj.shape_key_add(name=name, from_mix=False)
                for i, position in enumerate(self.pos):
                    key.data[i].co = position + delta[i]
        return obj


# Jaw, zygoma, brow and cranial vault. Each section gives the elevation,
# half breadth, occiput centre and front radius in the midsagittal plane.
PROFILE = [
    (0, 1, 64, 3), (2, 14, 62, 14), (5, 22, 56, 25), (11, 34, 45, 40),
    (20, 45, 27, 59), (30, 54, 17, 66), (38, 59.5, 10, 72),
    (47, 63, 5, 77), (56, 65, 2, 80),
    (74, 69, -2, 82), (92, 73, -5, 86), (105, 76, -8, 91), (120, 76, -10, 93),
    (135, 75, -10, 96), (150, 75, -9, 99), (167, 74, -10, 97),
    (182, 71, -11, 90), (197, 64, -14, 79), (209, 53, -15, 66),
    (218, 36, -16, 45), (224, 15, -17, 23), (226, .1, -18, .1),
]


def section(y):
    for a, b in zip(PROFILE, PROFILE[1:]):
        if y <= b[0]:
            return tuple(lerp(l, r, (y - a[0]) / (b[0] - a[0])) for l, r in zip(a[1:], b[1:]))
    return PROFILE[-1][1:]


def oval(x, y, w, h):
    return exp(-((x / w)**2 + (y / h)**2))


def relief(x, y):
    """Overlapping anatomical volumes, with sharper minima at folds."""
    d = abs(x)
    # Nasal radix, bridge, domes, columella and alar creases.
    z = 10 * oval(x, y-116, 11, 29) + 6 * oval(x, y-98, 13, 20)
    z += 14.5 * oval(x, y-94, 12, 10) + 7 * oval(x, y-86, 5, 5)
    z += 12.6 * oval(d-13, y-91, 6.1, 7) - 3 * oval(d-18.8, y-92, 2.8, 8)
    z -= 4.7 * oval(d-9, y-87, 4, 2.5)
    # Eye sockets and lids, orbital rim and the zygomatic arch.
    z -= 7.7 * oval(d-31, y-126, 23, 12.5)
    z += 5.6 * oval(d-32, y-126, 12.8, 6.9)
    z += 3.1 * oval(d-32, y-118, 14, 4.1)
    z += 6.4 * oval(d-26, y-140, 23, 7.6)
    z += 7 * oval(d-42, y-103, 20, 14)
    z -= 3.3 * oval(d-49, y-67, 15, 27)
    # Orbicularis oris and nasolabial fold, philtrum, vermilion, mentalis.
    z += 7.2 * oval(x, y-65, 29, 22)
    z -= 1.9 * oval(d-28+.33*(y-64), y-72, 3.4, 16)
    z += 1.6 * oval(d-5, y-74, 2.3, 9)
    z += 4.3 * oval(x, y-61, 19, 4.2) + 5.1 * oval(x, y-51, 17, 4.2)
    z -= 2.4 * oval(x, y-56, 22, 1.8) + 2.3 * oval(d-23, y-54, 4, 4)
    z -= 3.2 * oval(x, y-39, 17, 5)
    return z


def face():
    mesh = Sculpt('Taegyeong', material('Complexion', .7, True))
    mesh.morph = {'Lids': [], 'Jaw': [], 'Brow': [], 'Glance': [], 'Purse': []}
    heights = [0, 1, 2, 4, 6, 8, 11, 14, 17, 20, 24, 28, 32, 35, 38, 42, 45,
               47, 49, 51, 53, 55, 55.94, 56.06, 57, 59, 61, 63, 65, 67, 69, 71,
               74, 77, 80, 82, 84, 86, 87, 88, 89, 90, 92, 94, 96, 98, 100, 103, 106,
               109, 112, 115, 117, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129,
               130, 131, 132, 133, 134, 136, 138, 140, 142, 145, 148, 152, 156, 161,
               166, 171, 177, 184, 191, 198, 205, 211, 216, 220, 223, 225, 226]
    # Concentrate vertices around paired features and the central axis.
    angles = [i * pi / 164 for i in range(-46, 47)]
    angles += [s * (.882 + i * .077) for i in range(1, 10) for s in (-1, 1)]
    angles.sort()

    def front(u, v, i, j):
        a, h = angles[i], heights[j]
        width, center, length = section(h)
        x = sin(a) * width
        d = abs(x)
        y = h + (d - 31) * .075 * oval(d-31, h-126, 23, 13)
        y -= 2.2 * smooth(d, 7, 26) * oval(d-14, h-56, 21, 10)
        z = center + length * cos(a)
        # A flatter frontal plane rounds out at the temples.
        z += length * .12 * sin(2*a)**2 * smooth(h, 10, 54)
        z += relief(x, y) * (1 - smooth(abs(a), 1.04, 1.53))
        uv = registration(x, y, width)
        shade = (1 - .52 * smooth(abs(a), 1.06, 1.56)) * (.58 + .42 * smooth(y, 0, 15))
        inner = 1 - smooth(d, 19, 23)
        opening = inner if h in (55.94, 56.06) else 0
        z -= opening * 2.2
        mesh.point((x, y, z), tint('ffffff', shade * (1 - .97 * opening)), uv)
        # Lower the upper eyelid through most of the fissure. The lower lid
        # travels a much smaller distance. Closed lids meet without crossing.
        dy = h - 126
        w = (1 - smooth(abs(d-31), 9, 18)) * (1 - smooth(abs(dy), 5.4, 13.5))
        seam = -1.5 - 1.75*oval(d-31, 0, 9.5, 1)
        mesh.morph['Lids'].append(vec((0, (seam - .92*dy) * w, -1.15*w)))
        eye = (1-smooth(abs(d-31), 4.4, 13)) * (1-smooth(abs(dy), 2.4, 5.4))
        mesh.morph['Glance'].append(vec((2.1*eye, -.52*eye, 0)))
        pivot = (1 - smooth(h, 18, 83)) * (1 - smooth(abs(a), .54, 1.45))
        weight = .71 * pivot + .57 * oval(x, h-51, 17, 12) * (h < 56)
        mesh.morph['Jaw'].append(vec((-.03*x*weight, -9*weight, -2*weight - 3*opening)))
        brow = oval(d-18, h-141, 16, 7)
        lid = oval(d-31, h-118, 16, 5)
        crease = 2.7 * oval(d-22, h-55, 6, 11)
        mesh.morph['Brow'].append(vec(((-1 if x > 0 else 1)*1.7*brow,
                                       (3.2 if x > 0 else 2.1)*brow + lid - crease, brow)))
        mouth = oval(x, h-56, 26, 12)
        mesh.morph['Purse'].append(vec((-.23*x*mouth, .1*(h-56)*mouth, 3.6*mouth)))
    mesh.patch(len(angles)-1, len(heights)-1, front)
    mesh.finish()

    side = Sculpt('Temples', mesh.mat)

    def back(u, v, i, j):
        a = angles[-1] + (tau-2*angles[-1]) * u
        h = heights[j]
        width, center, length = section(h)
        fade = 1 - smooth(h, 146, 184)
        shade = lerp(.045, .48, fade) * (1 - .75*smooth(-cos(a), 0, .95))
        side.point((sin(a)*width, h, center + length*cos(a)), tint('ffffff', shade),
                   registration(sin(a)*width, h, width))
    side.patch(14, len(heights)-1, back)
    for s in (-1, 1):
        def ear(u, v, i, j):
            a, r = tau*u, v
            x = s * (78 + r*9.5*cos(a) + r*2 + 2*sin(a))
            y = 99 + r*(30 + 3*cos(a))*sin(a)
            z = 1 - (y-99)*.2 + 8*exp(-((r-.84)/.128)**2) + 3.8*exp(-((r-.46)/.148)**2) - 7*r**10
            z -= 15*r*cos(a)
            uv = ((633 + s*(362 + 31*r*cos(a) + 9*r*sin(a)))/1254, 1 - (696-108*r*sin(a))/1254)
            side.point((x, y, z), tint('ffffff', .4 + .15*v + z*.013), uv)
        side.patch(26, 10, ear, True, s > 0)
    side.finish()


def hair():
    """A tightly fitted crown, broad layered locks, then tapered loose hairs."""
    locks = Sculpt('Hair', material('WetHair', .68, True))

    def minimum(a):
        return max(38, 90 + 84*cos(a) - 6.4*sin(4*a) - 4*cos(9*a-.3))

    def scalp(a, y, lift, pigment):
        # Cupped nape, rounded upper skull, flatter section in front.
        f = sqrt(max(.0001, 1 - abs((y-115)/124)**2.49))
        k = 1 + .02*sin(9*a+y*.025) + .016*sin(12*a-y*.025)
        x = sin(a)*(87*f*k + lift) - 6.5*smooth(y, 165, 239)
        z = cos(a)*((117-23*smooth(y, 117, 42))*f*k + lift) - 10
        # Let the central part run into the original fringe. Side locks
        # follow the temples rather than projecting beyond the hairline.
        u = x * (4.6 - .52*smooth(abs(x), 76, 93))
        top = 22 + .00136*u*u
        bottom = 188 + .00221*u*u
        py = lerp(top, bottom, saturate((239-y)/(239-minimum(a)+16)))
        tuft = sin(7*a + y*.042) + 1.49*sin(11*a + y*.018)
        y += (tuft + .64*lift) * smooth(y, 175, 222) * smooth(y, 239, 229)
        locks.point((x, y, z), pigment, ((624+u)/1254, 1-py/1254))

    def base(u, v, i, j):
        a = tau * u
        y = lerp(minimum(a), 239, v)
        scalp(a, y, -.8, tint('ffffff', .6 + .15*cos(29*a+y*.063)))
    locks.patch(90, 20, base, True)

    palette = ['f1f1f1', 'e8e8e8', 'd1d1d1', 'ffffff']
    for i in range(760):
        wispy = i >= 128
        a = i * 2.399963
        front = max(0, cos(a))
        # The fringe breaks off into single hairs and does not cover the eyes.
        bottom = max(26, minimum(a) - rng.uniform(-6, 32 if wispy else 9) - 3*front)
        if front > .47:
            bottom = max(bottom, rng.uniform(129, 136))
        start = rng.uniform(.02, .65) if wispy else rng.uniform(.03, .44)
        width = rng.uniform(.003, .019) if wispy else rng.uniform(.014, .091)
        lift = rng.uniform(1, 12) if wispy else rng.uniform(1, 6)
        slope = .51*sin(a+.27) + rng.uniform(-.22,.22)
        color = rng.choice(palette)
        waviness = rng.uniform(3, 8)

        def strand(u, v, k, j):
            t = lerp(1, start, v)
            cross = sin(pi*v**.61)
            theta = a + (u-.5)*width*cross + slope*(1-t) + .044*cos(a+waviness*t)
            y = lerp(239, bottom, t)
            r = lift * sin(pi*t*.925) + .6*cross*sin(pi*u) + 1.36*sin(v*8+a)
            depth = .73 + .37*sin(pi*u) + .51*rng.random()
            scalp(theta, y, r, tint(color, depth))
        locks.patch(1 if wispy else 3, 7 if wispy else 10, strand)
    locks.finish()


def studio(path):
    """Pack the albedo, shape keys, viewing camera and neutral portrait lights."""
    scene = bpy.context.scene
    for m in bpy.data.materials:
        if not m.use_nodes or 'Principled BSDF' not in m.node_tree.nodes:
            continue
        tree = m.node_tree
        source = tree.nodes.new('ShaderNodeVertexColor')
        source.layer_name = 'Pigment'
        source.location = (-635, -125)
        base = tree.nodes['Principled BSDF'].inputs['Base Color']
        if base.links:
            multiply = tree.nodes.new('ShaderNodeMixRGB')
            multiply.blend_type = 'MULTIPLY'
            multiply.location = (-310, 162)
            multiply.inputs[0].default_value = 1
            tree.links.new(source.outputs[0], multiply.inputs[1])
            tree.links.new(base.links[0].from_socket, multiply.inputs[2])
            tree.links.new(multiply.outputs[0], base)
        else:
            tree.links.new(source.outputs[0], base)

    def aim(data, position):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (Vector((0., 0., .117))-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj
    scene.camera = aim(bpy.data.cameras.new('Closeup'), (.091, -.95, .118))
    scene.camera.data.lens = 109
    for name, xyz, size, energy, color in [
        ('Key', (-.35, -.28, .58), .43, 5.8, (1.,.95,.92)),
        ('Softbox', (.34, -.55, .27), .48, 4.3, (.85,.96,1.)),
        ('Rim', (.14,.34,.48), .28, 8.2, (.81,.93,1.)),
    ]:
        data = bpy.data.lights.new(name, 'AREA')
        data.color, data.energy, data.size = color, energy, size
        aim(data, xyz)
    scene.render.resolution_x = scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                v = area.spaces.active
                v.overlay.show_overlays = False
                v.region_3d.view_perspective = 'CAMERA'
                v.shading.color_type = 'TEXTURE'
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


def registration(x, y, width):
    # Eye line, nasal tip, vermilion border and chin in the 1254px reference.
    anchors = [
        (0, 1097, 634), (18, 1034, 640), (56, 879, 642),
        (85, 747, 641), (94, 688, 639), (126, 541, 634),
        (146, 438, 631), (180, 285, 629), (226, 61, 627)
    ]
    for a, b in zip(anchors, anchors[1:]):
        if y <= b[0]:
            t = saturate((y-a[0])/(b[0]-a[0]))
            cy = lerp(a[1], b[1], t)
            cx = lerp(a[2], b[2], t)
            # Ease the projection into the sideburns at grazing angles.
            sx = 4.86 - .54*smooth(abs(x)/width, .64, 1) - .11*smooth(y, 70, 20)
            return (cx + x*sx)/1254, 1 - (cy - .104*x*oval(x,y-126,76,38))/1254


if __name__ == '__main__':
    face()
    hair()
    OUT.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format='GLB', export_animations=False,
        export_vertex_color='ACTIVE', export_image_format='JPEG', export_jpeg_quality=93,
        export_morph=True, export_morph_normal=False, export_try_sparse_sk=True, export_yup=True,
        export_normals=True, export_texcoords=True)
    print(f'Saved {OUT}, {OUT.stat().st_size:,} bytes')
    if blend := os.getenv('ONE_MORE_FACE_BLEND'):
        studio(Path(blend).resolve())

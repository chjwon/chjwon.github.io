"""Original Dongho E-07 pulse canister. Run Blender -b -P scripts/blackout-art/emp.py.
Set EMP_BLEND to save an editable scene. Local units are viewmodel millimetres.
"""
import os
from pathlib import Path
from math import tau, pi, sqrt, cos, sin, copysign
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import numpy as np


bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/emp.glb"
out.parent.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(172)
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


def material(name, metallic, roughness, patina=None, relief=None):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)

    def tile(data, normal=False):
        if isinstance(data, bpy.types.Image):
            img = data
        else:
            n = data.shape[0]
            img = bpy.data.images.new(name + (" height" if normal else " pigment"), width=n, height=n, alpha=False)
            if normal:
                img.colorspace_settings.name = "Non-Color"
            data = np.concatenate([data, np.ones((n, n, 1))], axis=-1)
            img.pixels.foreach_set(np.clip(data, 0, 1).astype("f").ravel())
        img.pack()
        t = nodes.new("ShaderNodeTexImage")
        t.image = img
        return t.outputs["Color"]

    if patina is not None:
        data = np.stack([patina] * 3, axis=-1) if isinstance(patina, np.ndarray) else patina
        links.new(tile(data), bsdf.inputs["Base Color"])
    if relief is not None:
        dx = np.roll(relief, 1, 1) - np.roll(relief, -1, 1)
        dy = np.roll(relief, 1, 0) - np.roll(relief, -1, 0)
        norm = 0.5 / np.sqrt(1 + dx * dx + dy * dy)
        n = nodes.new("ShaderNodeNormalMap")
        links.new(tile(np.stack((0.5 + dx * norm, 0.5 + dy * norm, 0.5 + norm), axis=-1), True), n.inputs["Color"])
        links.new(n.outputs["Normal"], bsdf.inputs["Normal"])
    return m


py, px = np.mgrid[:64, :64]
grain = rng.normal(0, 0.065, px.shape)
scratches = np.zeros_like(grain)
for _ in range(29):
    a, b = rng.integers(0, 62, 2)
    scratches[a, b : b + rng.integers(3, 21)] = rng.uniform(-0.31, 0.29)
powder = 0.97 + grain + scratches + 0.035 * np.sin(px * 0.33 + py * 0.16)
metal = material("Brushed alloy", 0.58, 0.32, powder, grain * 0.5 + scratches * 0.5)
grip = material("Textured nitrile", 0.04, 0.61, powder, grain * 1.55 + scratches * 0.27)
paint = material("Coated magnesium", 0.24, 0.42, powder, grain * 0.56 + scratches * 0.4)

led = material("Armed", 0, 0.26)
mats = [metal, grip, paint, led]
iron, tin, chrome, black, rubber = 0x5A686E, 0x9FACAC, 0xF5FAF5, 0x182226, 0x282E33
verts, faces, uvs, colors, slots = [], [], [], [], []


def point(p, c, uv=None, shade=1):
    x, y, z = p
    verts.append((x, -z, y))
    uvs.append(uv if uv is not None else ((x + 0.73 * z) / 64, (y + 0.31 * z) / 64))
    colors.append(tuple((((c >> k) & 255) / 255) ** 2.2 * shade for k in (16, 8, 0)))
    return len(verts) - 1


def face(ids, mat):
    faces.append(ids)
    slots.append(mat)


def skin(rows, mat, caps=True):
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            face([a[i], a[i + 1], b[i + 1], b[i]], mat)
    if caps:
        face(rows[0][-2::-1], mat)
        face(rows[-1][:-1], mat)


def arc(path, r, c, mat=0, sides=8, shape=1, width=X, ry=None):
    path = [V(p) for p in path]
    rows = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        v = t.cross(width).normalized()
        u = v.cross(t)
        row = []
        for j in range(sides):
            a = tau * j / sides
            dx = copysign(abs(cos(a)) ** shape, cos(a))
            dy = copysign(abs(sin(a)) ** shape, sin(a))
            row.append(point(p + u * (dx * r) + v * (dy * (ry or r)), c))
        rows.append(row + [row[0]])
    skin(rows, mat)


def corner_ring(a, b, r, count):
    for i in range(4):
        for j in range(count):
            t = (i + j / (count - 1)) * pi * 0.5
            yield ((1 if i in [0, 3] else -1) * (a - r) + r * cos(t), (1 if i < 2 else -1) * (b - r) + r * sin(t))


def panel(center, size, c, mat=0, bevel=4, radius=6, normal=Z, u=X, steps=2):
    origin = V(center)
    v = normal.cross(u)
    w, h, d = [k * 0.5 for k in size]
    if normal == Y:
        h, d = d, h
    r = min(radius, w - 0.1, h - 0.1)
    edge = min(bevel, d * 0.96, r * 0.96)
    rows = []
    for z, offset, k in [(-d, edge, 0.62), (-d + edge, 0, 0.8), (d - edge, 0, 0.93), (d, edge, 1.08)]:
        row = [
            point(origin + u * x + v * y + normal * z, c, shade=k)
            for x, y in corner_ring(w - offset, h - offset, r - offset, steps)
        ]
        rows.append(row + [row[0]])
    skin(rows, mat)


def bake(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for mat in mats:
        mesh.materials.append(mat)
    for p, index in zip(mesh.polygons, slots):
        p.use_smooth = len(p.vertices) == 4
        p.material_index = index
    uv = mesh.uv_layers.new(name="Stamp")
    uv.data.foreach_set("uv", np.array([uvs[l.vertex_index] for l in mesh.loops], dtype="f").ravel())
    # Contact shade between the ridged bumper, grip and inset labels.
    tree = BVHTree.FromPolygons(verts, faces)
    samples = 16
    rays = []
    for i in range(samples):
        a = i * 2.39996
        t = (i + 0.5) / samples
        rays.append((cos(a) * sqrt(t), sin(a) * sqrt(t), sqrt(1 - t)))
    dye = mesh.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
    for vertex, col in zip(mesh.vertices, colors):
        n = vertex.normal
        u = n.orthogonal().normalized()
        v = n.cross(u)
        origin = vertex.co + n * 0.24
        occ = 0
        for x, y, z in rays:
            d = tree.ray_cast(origin, u * x + v * y + n * z, 23)[3]
            if d is not None:
                occ += 1 - d / 23
        shade = (1 - 0.70 * occ / samples) * (1 + 0.05 * min(1, vertex.co.z / 68))
        dye.data[vertex.index].color = tuple(k * shade for k in col) + (1,)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    verts.clear()
    faces.clear()
    colors.clear()
    slots.clear()
    uvs.clear()



case, shadow = 0x475662, 0x10191F


def rotate(x, z, profile, c, slot=0, count=32):
    rows = []
    for h, r in profile:
        row = [point((x + r * cos(tau * i / count), h, z - r * sin(tau * i / count)), c) for i in range(count)]
        rows.append(row + [row[0]])
    skin(rows, slot)


orange, gold, shell, navy = 0xFB7824, 0xFFD475, 0x657988, 0x314551


def lathe(profile, c, slot=0):
    rotate(0, 0, profile, c, slot, 36)


def ring(centre, r, wire, colour, arc0=0, stop=tau, lift=0):
    centre = V(centre)
    rows = []
    for j in range(33):
        a = arc0 + (stop - arc0) * j / 32
        n = X * cos(a) + Y * sin(a)
        row = []
        for k in range(8):
            b = tau * k / 8
            row.append(point(centre + n * (r + wire * cos(b)) - Z * (wire * sin(b) + lift * j / 32), colour))
        rows.append(row + [row[0]])
    skin(rows, 0)


# Two rubber bumpers protect the encapsulated coil. An exposed amber strip
# runs around the shoulders so a tumbling canister stays readable in flight.
lathe([(-59, 27), (-56, 34), (-52, 36), (46, 36), (50, 35), (57, 30), (59, 23)], navy, 2)
lathe([(-58, 31), (-56, 35), (-53, 38), (-46, 38), (-43, 36)], rubber, 1)
lathe([(-59, 20), (-58, 29), (-55, 29)], iron)
lathe([(-60, 12), (-59, 16)], black)
lathe([(-52, 38), (-51.5, 38.45), (-49, 38.45), (-48.5, 38)], tin)
lathe([(-43, 35), (-42, 37.4), (-36, 37.4), (-35, 35)], orange, 2)
lathe([(-33, 35), (-31, 37), (20, 37), (23, 35)], shell, 2)
lathe([(22, 36), (23, 38), (27, 38), (28, 36)], rubber, 1)
lathe([(28, 36), (29, 37), (33, 37), (34, 36)], tin)
lathe([(34, 36), (35, 37.5), (41, 37.5), (43, 35)], orange, 2)
lathe([(43, 36), (44, 38), (47, 38), (49, 36)], black, 1)
lathe([(49, 33), (50, 36), (56, 31), (59, 24)], iron)
lathe([(59, 22), (60, 24), (65, 24), (66, 22)], rubber, 1)
lathe([(66, 21), (68, 21), (70, 19)], tin)
for j in range(24):
    t = tau * j / 24
    axis = X * sin(t) + Z * cos(t)
    u = Y.cross(axis)
    if 4 <= j <= 20:
        for y in [-18, 8]:
            panel(axis * 36.4 + y * Y, (6.5, 23, 3), rubber, 1, 1.2, 2, axis, u)
            panel(axis * 37.9 + y * Y, (4, 17, 0.75), iron, 1, 0.35, 1, axis, u)
    if j % 2 == 0:
        panel(axis * 35.4 + Y * 38, (5.2, 10, 5.1), black, 1, 1, 1.8, axis, u)
        panel(axis * 22.7 + Y * 62, (5, 6, 3.9), case, 2, 0.7, 1.2, axis, u)
        panel(axis * 34 + Y * 53, (6, 8, 1.6), black, 1, 0.7, 1.5, (axis + Y * 0.83).normalized(), u)
    if j % 2:
        panel(axis * 37.5 - 51 * Y, (4.6, 11, 2), iron, 1, 0.8, 1.3, axis, u)

# Ceramic identification and shallow engraving.
panel((0, -4, 33), (50, 51, 13), black, 1, 1, 7, steps=5)
panel((0, -4, 39), (46, 47, 3), chrome, 2, 0.9, 6, steps=5)
panel((0, 5.5, 40), (42, 23, 2), navy, 2, 0.5, 3, steps=4)
for j in range(21):
    panel((-11 + j * 1.1, -23, 40.51), (0.34 + ((j * 7) % 4) * 0.15, 3, 0.28), black, 2, 0.06, 0.16)
for x in [-18, 18]:
    arc([(x, -22, 40.3), (x, -22, 41.1)], 2.05, iron, sides=12)
    arc([(x, -22, 41), (x, -22, 41.2)], 1.13, shadow, sides=6)


def title(text, size, y, z, colour):
    label = bpy.data.curves.new("stamp", "FONT")
    label.body = text
    label.align_x = 'CENTER'
    label.align_y = 'CENTER'
    label.resolution_u = 4
    label.size = size
    label.offset = size * 0.012
    obj = bpy.data.objects.new("type", label)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ids = [point((v.co.x, y + v.co.y, z), colour) for v in mesh.vertices]
    for p in mesh.polygons:
        face([ids[i] for i in p.vertices], 2)
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    bpy.data.curves.remove(label)


title("EMP", 18, 6.5, 41.16, gold)
title("R S C   /   0 7", 6, -10, 40.61, navy)
title("DONGHO  RESCUE", 3.75, -17, 40.61, navy)
# Switch housing, fasteners and external split pull loop.
panel((1, 74, 0), (41, 19, 31), shell, 0, 2, 5, steps=4)
panel((1, 76, 12), (31, 14, 10), black, 1, 1, 5, steps=4)
for x in [-11, 13]:
    arc([(x, 76, 13), (x, 76, 18)], 3.1, tin, sides=12)
    arc([(x, 76, 18), (x, 76, 18.3)], 1.6, black, sides=6)
arc([(3, 76, 11), (3, 76, 22), (2, 77, 25), (-2, 77, 25), (-5, 74, 25), (-5, 70, 25), (-1, 68, 25), (4, 71, 24), (3, 76, 22)], 1.6, tin, width=V((0.7,0,0.7)))
ring((-9, 86, 25), 15.5, 1.5, chrome, 0.3, 2.6*pi, 3.5)
bake("PulseBody")
lathe([(35.9, 37.55), (39.8, 37.55)], 0xFFB646, 3)
lathe([(-41, 37.51), (-39, 37.51)], 0xFFB646, 3)
panel((3, 76, 16), (13, 4, 3), 0xFFA547, 3, 0.6, 1.5, steps=3)
bake("PulseLED")
# Hinged lever is exported independently for the throw animation.
arc([(-18,84,0), (-11,87,0), (18,87,0), (24,85,0), (38,63,0), (42,52,0), (42,4,0), (41,-10,0)], 9, iron, 0, 16, 0.4, Z, 2.2)
panel((43, 23, 0), (18, 53, 4), orange, 2, 1.2, 3.8, X, -Z, 4)
for y in range(3,48,7):
    panel((45, y, 0), (14, 2, 1.5), gold, 0, 0.5, 0.9, X, -Z)
for z in [-12,12]:
    panel((-15, 81, z), (13, 15, 4), iron, 0, 1.2, 4, steps=4)
arc([(-15,80,-17),(-15,80,17)], 4.2, tin, sides=16)
bake("PulseLever")

if os.getenv("EMP_BLEND"):
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.getenv("EMP_BLEND"))
bpy.ops.export_scene.gltf(
    filepath=str(out), export_format="GLB", export_yup=True, export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True, export_animations=False,
)
print(out, out.stat().st_size)

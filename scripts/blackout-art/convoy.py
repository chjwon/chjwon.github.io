"""Manufacturing tools for the two Gangnam pickups. Work in millimetres,
Y up. Convert to Blender coordinates once at the mesh boundary. Each baked
component has one node with one primitive per used surface treatment.
"""
from pathlib import Path
from math import cos, sin, tau, pi, copysign, sqrt
import os
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
import numpy as np


bpy.ops.wm.read_factory_settings(use_empty=True)
mats = []
white = 0xFFFFFF
chrome, black = 0xC6CBC8, 0x161C22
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


verts, faces, uvs, colors, slots = [], [], [], [], []


def point(p, c, uv=None, shade=1):
    x, y, z = p
    verts.append((x, -z, y))
    uvs.append(uv if uv is not None else ((x + 0.73 * z) / 821, (y + 0.31 * z) / 821))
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
    profile = [(-d, 0, 0.64), (d, edge, 1.08)] if d <= 11 else [(-d, 0, 0.63), (d - edge, 0, 0.92), (d, edge, 1.08)]
    for z, offset, k in profile:
        row = [
            point(origin + u * x + v * y + normal * z, c, shade=k)
            for x, y in corner_ring(w - offset, h - offset, r - offset, steps)
        ]
        rows.append(row + [row[0]])
    skin(rows, mat)


def bolt(p, normal=Z, r=9):
    p = V(p)
    arc([p, p + normal * 6], r, chrome, sides=6, width=Y)
    arc([p + normal * 6, p + normal * 6.8], r * 0.5, black, sides=4, width=Y)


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
    # Short-range contact between sheet folds, fasteners and welds.
    tree = BVHTree.FromPolygons(verts, faces)
    samples = 10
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
        origin = vertex.co + n * 0.7
        occ = 0
        for x, y, z in rays:
            d = tree.ray_cast(origin, u * x + v * y + n * z, 105)[3]
            if d is not None:
                occ += 1 - d / 105
        shade = (1 - 0.78 * occ / samples) * (0.77 + 0.23 * max(0, min(1, vertex.co.z / 360)))
        dye.data[vertex.index].color = tuple(k * shade for k in col) + (1,)
    for vertex in mesh.vertices:
        vertex.co *= 0.001
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    verts.clear()
    faces.clear()
    colors.clear()
    slots.clear()
    uvs.clear()


def save(name):
    out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models" / (name + ".glb")
    if os.getenv("CONVOY_BLEND"):
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(os.getenv("CONVOY_BLEND")) / (name + ".blend")))
    bpy.ops.export_scene.gltf(
        filepath=str(out),
        export_format="GLB",
        export_yup=True,
        export_vertex_color="ACTIVE",
        export_meshopt_compression_enable=True,
        export_animations=False,
    )
    print(out, out.stat().st_size)


def finish():
    # Wet metallic paint. Long wipe marks and vertical streaks in body space
    # share the same map as the pitting and small flecks in the clearcoat.
    py, px = np.mgrid[:128, :128]
    grain = rng.normal(0, 0.032, px.shape)
    scratch = np.zeros_like(grain)
    for _ in range(194):
        a, b = rng.integers(0, 127, 2)
        scratch[a, b : b + rng.integers(2, 44)] = rng.uniform(-0.25, 0.21)
    for _ in range(55):
        a, b = rng.integers(0, 127, 2)
        scratch[a : a + rng.integers(8, 71), b : b + 2] = rng.uniform(-0.12, 0.05)
    silt = 0.04 * np.cos(0.02 * px + 0.12 * py) * np.sin(0.05 * px + 0.09 * py)
    powder = 0.92 + grain + scratch + silt
    mats.extend(
        [
            material("Alloy", 0.65, 0.28, powder, grain * 0.71 + scratch * 0.5),
            material("Lacquer", 0.16, 0.33, powder, grain * 0.36 + scratch * 0.28),
            material("Signal", 0.21, 0.26),
        ]
    )


def decal(center, w, h, normal, u, uv, slot=3):
    a, b, c, d = uv
    v = normal.cross(u)
    row = []
    for x, y in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
        tex = ((a if x < 0 else c) / 1024, 1 - (b if y > 0 else d) / 1024)
        row.append(point(V(center) + u * w * 0.5 * x + v * h * 0.5 * y, white, tex))
    face(row, slot)

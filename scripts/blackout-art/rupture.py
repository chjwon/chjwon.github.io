"""Seoul Blackout | W-03 induction feed, shroud and quick release.

blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/rupture.py -- /tmp/rupture.blend

Each origin is a centre of rotation. Assemble the three parts in metres in
the inspection scene, then mount on the duct tangent in the game. Artwork
is shared by both turbines, including the warning chevrons.
"""

from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from rifle import (
    BACK, RIGHT, TOP, begin, black, chrome, export_model, fastener, iron,
    panel, plate, slate, smoke, spin, steel, stud, tick, titanium,
)
from drone import TAIL, conduit

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/rupture.glb"
steel.name = "W03_Emergency"
steel.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .33
gunmetal = steel, 0x343e4c
ceramic = steel, 0xe7e2d6
warning = steel, 0xffab19
copper = steel, 0xdf7738
signal = steel, 0xcf331e
insulator = steel, 0x141722
hot = steel, 0xff2408


def feed():
    # The concave saddle clamps onto the outside of the intake, clear of
    # the central rotor. Its outer flange captures the sacrificial bolts.
    panel(gunmetal, (0, 0, -46), BACK, 927, 633, 246, 109, 34)
    panel(black, (0, 0, 63), BACK, 953, 724, 81, 112, 21)
    panel(iron, (0, 0, 104), BACK, 846, 685, 64, 74, 18)
    for s in (-1, 1):
        p = (s*432, 0, 65)
        panel(smoke, p, BACK, 141, 752, 180, 50, 19)
        for j in (-1, 1):
            fastener((432*s, j*291, 155), BACK, 40, titanium)
    # Two porcelain standoffs with exposed orange high current terminals.
    # Fully red copper carries the thermal mask in the vertex colours.
    for x in (-268, 267):
        p = (x, -66, 131)
        spin(black, p, BACK, [(0, 0), (0, 122), (47, 132), (50, 99), (60, 83), (79, 0)], 14)
        for h in (186, 214, 242):
            stud(ceramic, (x, -66, h), BACK, 82, 21, 12, 6)
        stud(copper, (x, -66, 236), BACK, 62, 76, 10, 5)
        stud(hot, (x, -66, 278), BACK, 51, 21, 12, 7)
        fastener((x, -66, 287), BACK, 27, iron)
        panel(black, (x, 220, 162), BACK, 174, 148, 119, 31, 11)
        stud(copper, (x, 218, 220), BACK, 70, 26, 8, 5)
        conduit(hot, [(x, 218, 222), (x, 207, 256), (x*.7, 189, 277),
                      (x*.45, 102, 277), (x*.53, 35, 262), (x, -66, 210)], 34)
    # Rail and upper elbow remain readable after the intake turns 90°.
    for side in (-1, 1):
        panel(black, (side*192, 346, 105), TOP, 135, 201, 94, 22, 12)
        stud(smoke, (side*192, 392, 103), TOP, 68, 25, 8, 4)
    conduit(hot, [(-192, 328, 103), (-192, 422, 103), (-155, 475, 103),
                  (-85, 485, 103), (113, 485, 103), (185, 450, 103), (192, 335, 103)], 38)
    for x in (-105, 105):
        stud(iron, (x, 485, 103), RIGHT, 54, 32, 10, 7)
    for i in range(-2, 3):
        panel(slate, (0, 65*i, 175), BACK, 166, 52, 84, 13, 9)
        tick(hot, (0, 65*i, 221), BACK, 128, 22)
    for h in (-269, -185):
        conduit(copper if h < -204 else hot, [(-410, -175, 144), (-303, h, 185),
                                               (138, h, 216), (253, h+16, 223),
                                               (401, h+147, 150)], 26)
    for x in (-127, 135):
        panel(black, (x, -222, 205), BACK, 46, 187, 83, 10, 9)


def cowl():
    # Tailored, stepped intake armour. Return flanges on the back and the
    # reinforcing ribs become visible as the part tumbles off the mount.
    outline = [(-561, -277), (-390, -445), (355, -445), (573, -194), (573, 236),
               (358, 415), (-434, 415), (-561, 277)]
    plate(gunmetal, (0, 0, -14), BACK, outline, 139, 43)
    plate(ceramic, (0, 0, 47), BACK, [(x*.97, y*.962) for x, y in outline], 105, 32)
    for x in (-469, 466):
        panel(black, (x, 0, -138), BACK, 89, 556, 146, 25, 11)
        for y in (-156, 156):
            fastener((x, y, -211), TAIL, 27, titanium)
    for s in (-1, 1):
        panel(slate, (104*s, -8, -100), BACK, 84, 808, 48, 18, 8, .62*s)
    # Bold, asymmetric rescue livery and a downward jettison arrow.
    plate(signal, (0, 0, 102), BACK,
          [(137, 366), (333, 366), (496, -213), (364, -365), (319, -365)], 11, 3)
    plate(iron, (0, 0, 103), BACK,
          [(46, 360), (98, 360), (286, -367), (234, -367)], 12)
    for dy in (0, 120):
        plate(ceramic, (273+dy*.22, 208-dy, 111), BACK,
              [(-68, 44), (0, -7), (70, 44), (70, -12), (0, -64), (-68, -12)], 9)
    panel(black, (-86, 0, 104), BACK, 288, 537, 42, 72, 10, .25)
    for j in range(-2, 3):
        panel(slate if j != -2 else warning, (-85-25*j, j*89, 134), BACK, 211, 46, 54, 11, 7, .25)
    for x, y in [(-428, 292), (-424, -256), (425, 190), (461, -113)]:
        fastener((x, y, 101), BACK, 30, titanium)
    # Structural tie bar under the latch, plus the two bare mounting holes.
    panel(gunmetal, (-345, 4, 115), BACK, 197, 504, 82, 39, 13)
    for y in (-186, 178):
        stud(black, (-345, y, 159), BACK, 58, 26, 12)


def latch():
    panel(black, (0, 0, -8), BACK, 154, 483, 104, 54, 16)
    panel(warning, (0, 0, 29), BACK, 152, 457, 102, 47, 16)
    panel(black, (0, 0, 81), BACK, 94, 187, 30, 21, 5)
    for y in (-42, 0, 42):
        tick(titanium, (0, y, 97), BACK, 70, 13)
    for y in (-166, 166):
        fastener((0, y, 80), BACK, 37, black)
        stud(chrome, (0, y, -101), BACK, 32, 133, 8, 6)
    panel(iron, (0, 0, -89), BACK, 85, 151, 96, 14, 11)


def build():
    for name, draw in (("Feed", feed), ("Cowl", cowl), ("Latch", latch)):
        batch = begin()
        draw()
        batch.points = [tuple(v/10 for v in p) for p in batch.points]
        batch.surfaces = [(steel, tint) for _, tint in batch.surfaces]
        batch.finish(name)
        bpy.data.objects[name].data.transform(Matrix.Scale(.01, 4))
    export_model(DEST)


def studio(destination):
    # These keyframes are a workbench inspection of the assembly in Blender.
    # In the game the parts leave moving turbines with angular momentum.
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Daybreak")
    scene.world.color = (.046, .062, .097)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1472, 928
    scene.frame_start, scene.frame_end = 1, 90
    for key, closed, opened in [
        ("Cowl", (0, -.46, 0), (1.41, -.42, .1)),
        ("Latch", (-.345, -.68, 0), (2.04, -.76, .71)),
    ]:
        obj = bpy.data.objects[key]
        for t, position in [(1, closed), (14 if key == "Cowl" else 3, closed), (53, opened), (90, opened)]:
            obj.location = position
            obj.keyframe_insert(data_path="location", frame=t)
    scene.frame_set(53)
    nodes, links = steel.node_tree.nodes, steel.node_tree.links
    socket = nodes["Principled BSDF"].inputs["Base Color"]
    source = socket.links[0].from_socket
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    product = nodes.new("ShaderNodeMix")
    product.data_type = "RGBA"
    product.blend_type = "MULTIPLY"
    product.inputs[0].default_value = 1
    links.new(source, product.inputs[6])
    links.new(color.outputs["Color"], product.inputs[7])
    links.new(product.outputs[2], socket)

    def aim(data, where):
        obj = bpy.data.objects.new(data.name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = where
        obj.rotation_euler = (Vector((.8, -.5, .1))-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    for name, where, tint, power in (
        ("Softbox", (-3, -4, 3), (.77, .92, 1), 385),
        ("Rim", (2, 4, 1), (.51, .8, 1), 275),
        ("Sun", (4, -2, -.8), (1, .55, .25), 175),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.energy, light.color, light.size = power, tint, 3.7
        aim(light, where)
    camera = bpy.data.cameras.new("W-03 shroud exploded")
    camera.lens = 67
    scene.camera = aim(camera, (-.2, -6.6, 1.9))
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)


if __name__ == '__main__':
    build()
    if '--' in sys.argv:
        studio(Path(sys.argv[sys.argv.index('--')+1]).resolve())

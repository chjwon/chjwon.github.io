"""Dongho C | a reversible manual route selector for Seoul Blackout.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/turnout.py

Optional: append -- /tmp/turnout.blend for the editable Blender scene.
The sign recesses accommodate runtime language plates at Z +/- .438 m.
"""

import sys
from pathlib import Path
from math import cos, sin, tau

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import rifle as art
from rifle import (
    BACK, TOP, LEFT, RIGHT, X, Y, Z, begin, black, bronze, chrome, export_model,
    iron, material, offset, oxide, panel, plate, slate, smoke, spin, stamp,
    stud, tick, titanium,
)

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/turnout.glb"
TAIL = (-X, Y, -Z)
FACES = ((1, BACK), (-1, TAIL))
paint = material("Enamel", 0xffffff, .24, .47, .52)
paint.name = "Turnout_Enamel"
art.steel.name = "Turnout_Steel"
art.print_ink.name = "Turnout_Lens"
slate_blue = paint, 0x475b62
face = paint, 0x667b7e
rim = paint, 0x8e9c9b
chalk = paint, 0xe5dfc9
orange = paint, 0xf4831e
vermillion = paint, 0xe75112
red = paint, 0xb82f16
yellow = paint, 0xe5ad32
shadow = paint, 0x161d21
rubber = paint, 0x252727
lamp = art.print_ink, 0xffffff
# Small details use the same material texture set at a lower texel density.
for image in (art.texture, art.patina, art.satin):
    image.scale(96, 96)
    image.pack()


def finish(name):
    batch = art.part
    batch.points = [tuple(c/5 for c in p) for p in batch.points]
    batch.finish(name)
    obj = bpy.data.objects[name]
    obj.data.transform(Matrix.Scale(.005, 4))
    return obj


def nut(p, frame, radius=14):
    stud(iron, p, frame, radius*1.28, 8, 10)
    stud(titanium, offset(p, frame, 0, 0, 6), frame, radius, 11, 6, 3)


def cabinet():
    # Plinth, inset gasket, bent sheet body, seal and a cast zinc cap.
    panel(iron, (0, 84, 0), TOP, 1100, 820, 168, 69, 16)
    panel(black, (0, 174, 0), TOP, 1034, 766, 76, 48, 8)
    panel(slate_blue, (0, 705, 0), TOP, 1060, 778, 1020, 69, 17)
    panel(iron, (0, 1223, 0), TOP, 1068, 785, 41, 56, 6)
    panel(rim, (0, 1268, 0), TOP, 1100, 820, 64, 49, 11)
    for s, frame in FACES:
        def at(u, y, z):
            return s*u, y, s*z
        panel(iron, at(0, 703, 388), frame, 946, 923, 28, 37, 7)
        panel(face, at(0, 703, 399), frame, 929, 908, 31, 33, 9)
        panel(iron, at(0, 951, 417), frame, 900, 334, 22, 17, 6)
        panel(slate, at(0, 951, 428), frame, 872, 303, 14, 10, 3)
        for k in (-1, 1):
            nut(at(k*415, 1117, 415), frame)
            nut(at(k*415, 313, 415), frame)
            panel(slate, at(k*453, 653, 402), frame, 45, 110, 32, 6, 5)
        # Rolled steel louvers with recessed dark air gaps.
        panel(slate_blue, at(0, 531, 416), frame, 743, 335, 15, 36, 5)
        for i in range(5):
            y = 398+i*65
            tick(black, at(0, y, 425), frame, 630, 28)
            plate(rim, at(0, y, 426), LEFT,
                  [(s*x, v) for x, v in [(-5, 1), (13, 1), (17, 9),
                                         (12, 19), (5, 24), (-5, 24)]], 640)
        panel(black, at(0, 80, 410), frame, 918, 78, 9, 16)
        for i in range(-5, 6):
            tick(yellow, at(i*78, 80, 416), frame, 37, 61, -.53)
    for s, frame in ((-1, LEFT), (1, RIGHT)):
        panel(slate_blue, (s*532, 720, 0), frame, 483, 773, 18, 44, 7)
        panel(iron, (s*542, 956, 0), frame, 282, 112, 12, 10)
        stamp(chalk, (s*549, 970, 0), frame, "DH-03", 49)
        stamp(orange, (s*549, 925, 0), frame, "HANEUL", 18)
        for i in range(5):
            panel(iron, (s*539, 595, -145+i*72), frame, 35, 287, 20, 15)
        for z in (-296, 296):
            nut((s*530, 1134, z), frame, 16)
            nut((s*530, 280, z), frame, 16)


def yoke():
    # Recessed quadrants and two stepped trunnions straddle the crank.
    panel(iron, (0, 1298, 0), TOP, 633, 306, 32, 43, 8)
    panel(black, (0, 1313, 0), TOP, 578, 146, 13, 31, 5)
    for s, frame in FACES:
        def at(u, y, z):
            return s*u, y, s*z
        plate(slate_blue, at(0, 1307, 129), frame,
              [(-169, 0), (-139, 40), (-94, 85), (-71, 120), (-48, 136),
               (0, 143), (48, 136), (71, 120), (94, 85), (139, 40), (169, 0)],
              87, 9)
        p = at(0, 1360, 174)
        stud(black, p, frame, 77, 28, 24, 9)
        stud(smoke, at(0, 1360, 191), frame, 59, 22, 24, 6)
        stud(oxide, at(0, 1360, 206), frame, 43, 16, 16, 5)
        stud(iron, at(0, 1360, 214), frame, 28, 18, 8, 4)
        tick(titanium, at(0, 1360, 224), frame, 30, 6, .68)
        panel(slate, at(0, 1304, 305), TOP, 425, 102, 13, 14, 3)
        top = (X*s, -Z*s, Y)
        stamp(chalk, at(0, 1312, 299), top, "C-03", 42)
        for k in (-1, 1):
            for i in range(3):
                tick(yellow, at(k*(124+i*24), 1312, 303), top, 12, 47, .36*k)
            nut(at(k*462, 1301, 332), TOP, 18)
            nut(at(k*230, 1315, 111), TOP, 13)
    # Two black stops with brass contact plates.
    for s in (-1, 1):
        panel(black, (s*173, 1330, 0), BACK, 73, 49, 105, 10, 6)
        panel(bronze, (s*173, 1358, 0), BACK, 63, 15, 92, 5, 3)
    panel(iron, (-373, 1300, -138), TOP, 224, 181, 17, 14, 5)
    stamp(chalk, (-373, 1310, -155), TOP, "SEOUL", 29)
    stamp(chalk, (-373, 1310, -98), TOP, "SIGNAL", 22)
    tick(yellow, (-373, 1310, -200), TOP, 153, 12)
    # Lamp socket leaves space through the entire throw of the handle.
    p = (370, 1300, -158)
    spin(iron, p, TOP, [(-8, 0), (-8, 104), (13, 104), (21, 96),
                        (24, 80), (40, 80), (48, 71), (48, 0)], 24)
    spin(titanium, p, TOP, [(27, 76), (27, 84), (35, 84), (35, 76)], 24)
    for i in range(4):
        a = tau*i/4+.5
        stud(slate, (370+71*cos(a), 1393, -158+71*sin(a)), TOP, 5.5, 130, 6)
    stud(iron, (370, 1453, -158), TOP, 76, 14, 24, 4)
    stud(titanium, (370, 1461, -158), TOP, 23, 8, 10)


def handle():
    # Independent shaft and forged connecting arm, rotating around local Z.
    stud(smoke, (0, 0, 0), BACK, 44, 264, 24)
    stud(iron, (0, 0, 0), BACK, 68, 134, 24, 6)
    plate(smoke, (0, 0, 0), BACK,
          [(-53, 10), (-48, 79), (-29, 131), (-25, 308), (-37, 363),
           (37, 363), (25, 308), (29, 131), (48, 79), (53, 10)], 63, 7)
    for s, frame in FACES:
        panel(iron, (0, 210, s*31), frame, 23, 205, 6, 11, 2)
        tick(orange, (0, 213, s*35), frame, 11, 156)
        stud(bronze, (0, 48, s*66), frame, 16, 12, 8)
    stud(iron, (0, 346, 0), TOP, 46, 65, 16, 5)
    stud(chrome, (0, 343, 0), TOP, 48, 10, 20)
    panel(red, (0, 391, 0), BACK, 102, 94, 104, 18, 8)
    # Rounded vermilion handle with inset ribbing and end stops.
    p = (0, 406, 0)
    spin(vermillion, p, RIGHT, [(-175, 0), (-175, 39), (-167, 51), (-153, 57),
                               (153, 57), (167, 51), (175, 39), (175, 0)], 24)
    for s, frame in ((-1, LEFT), (1, RIGHT)):
        stud(rubber, (s*169, 406, 0), frame, 54, 19, 20, 6)
        stud(orange, (s*178, 406, 0), frame, 32, 9, 20, 3)
        spin(orange, p, frame, [(117, 55), (117, 59), (142, 59), (142, 55)], 20)
        for i in range(3):
            v = 57+i*18
            spin(red, p, frame, [(v, 52), (v, 59), (v+8, 59), (v+8, 52)], 16)
    panel(red, (0, 406, 0), BACK, 89, 88, 118, 17, 7)
    for s, frame in FACES:
        stamp(chalk, (0, 406, s*60), frame, "C", 49, .73)


def build():
    begin()
    cabinet()
    yoke()
    finish("TurnoutBody")
    begin()
    handle()
    crank = finish("TurnoutLever")
    crank.location.z = 1.36
    begin()
    spin(lamp, (370, 1300, -158), TOP,
         [(37, 0), (37, 65), (53, 70), (127, 70), (145, 61), (145, 0)], 32)
    finish("TurnoutLamp")
    export_model(DEST)


def workshop(path):
    """After export, pose the switch and light a Blender inspection scene."""
    bpy.data.objects["TurnoutLever"].rotation_euler.y = .78
    # Recreate the engine's vertex tint multiplication in the material graph.
    for mat in (paint, art.steel):
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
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
    glass = art.print_ink.node_tree.nodes["Principled BSDF"]
    glass.inputs["Base Color"].default_value = art.rgb(0xf28509)
    glass.inputs["Emission Color"].default_value = art.rgb(0xff6a02)
    glass.inputs["Emission Strength"].default_value = 1.84
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Workshop")
    scene.world.color = (.047, .062, .078)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 10
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 1152
    scene.render.resolution_percentage = 100

    def aim(data, pos):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (Vector((0, 0, .91))-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    for name, position, tint, power in (
        ("Window", (-2.6, -3.4, 3.7), (.82, .94, 1), 400),
        ("Rim", (1.3, 1.6, 2.5), (.5, .77, 1), 260),
        ("Emergency", (2.3, -2.1, 1.54), (1, .48, .25), 140),
    ):
        source = bpy.data.lights.new(name, 'AREA')
        source.energy, source.color, source.size = power, tint, 2
        aim(source, position)
    camera = bpy.data.cameras.new("C-03")
    camera.lens = 59
    scene.camera = aim(camera, (-1.57, -3.01, 2.23))
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


if __name__ == "__main__":
    build()
    if "--" in sys.argv:
        workshop(Path(sys.argv[sys.argv.index("--")+1]).resolve())

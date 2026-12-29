"""Seoul Blackout | Salvo, the W-03 Warden's flying signal flares.

blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/salvo.py -- /tmp/salvo.blend

One rigid +Y glTF part in metres, pivot at the centre of the flight effect.
The optional Blender scene is an inspection orbit from eye to exhaust.
"""
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import rifle as art
from drone import blackout, chalk, gold, ivory, orange, origin, pale, rubber, slate_blue
from rifle import (
    TOP, Y, begin, black, bronze, chrome, export_model, fastener, iron, material,
    offset, oxide, panel, plate, rotated, smoke, stamp, stud, tick, titanium,
)

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/salvo.glb"
enamel = material("Salvo", 0xffffff, .29, .37, 0)
enamel.name = "Salvo_Enamel"
navy = enamel, 0x273548
vermillion = enamel, 0xdc3817
sunset = enamel, 0xff8027
blueglass = enamel, 0x435c70
# Unambiguous pure-red vertices survive occlusion, meshopt and instancing.
# The shader colours these three intensities by position in the flare.
core = art.print_ink, 0xff0000
corona = art.print_ink, 0xc50000
pilot = art.print_ink, 0x8e0000


def sweep(start, bands, sides=32, angle=0, arc=tau):
    """Paint a continuous turned shell. Omit hidden backs and inner walls.

    Each entry gives the new axial station, radius, and paint for the
    intervening strip. Entries run from the tail towards the eye.
    """
    full = arc == tau

    def ring(y, radius):
        if radius == 0:
            return [art.part.vertex(Y*y)] * (sides+1)
        points = [art.part.vertex(offset(origin, TOP, radius*cos(a), radius*sin(a), y))
                  for a in (angle + arc*i/sides for i in range(sides + int(not full)))]
        if full:
            points.append(points[0])
        return points

    a = ring(*start)
    previous = start[0]
    for y, r, paint in bands:
        b = ring(y, r)
        for j in range(sides):
            corners = tuple(dict.fromkeys((a[j], a[j+1], b[j+1], b[j])))
            art.part.face(corners, paint, y != previous)
        previous, a = y, b


def painted_stripe(a, y, radius, width, height, lean):
    """Curve the ink with the orange collar instead of floating a decal."""
    last = None
    for i in range(5):
        t = width*(i/4-.5)
        pair = []
        for v in (-height/2, height/2):
            u = t*cos(lean)-v*sin(lean)
            h = t*sin(lean)+v*cos(lean)
            axis = rotated(TOP, a+u/radius)[0]
            pair.append(art.part.vertex(axis*radius+Y*(y+h)))
        if last:
            art.part.face((last[0], pair[0], pair[1], last[1]), navy)
        last = pair


def eye():
    # Segmented lighthouse hood. The orange ceramic petals open onto a
    # dark mirrored inner shell with glowing seams at oblique angles.
    sweep((367, 144), [
        (398, 144, blueglass), (452, 141, rubber), (470, 144, pilot),
        (490, 145, rubber), (567, 138, navy), (686, 114, blueglass),
        (740, 98, black), (743, 100, bronze), (750, 100, gold),
        (756, 94, oxide), (779, 86, rubber), (789, 81, blueglass),
        (789, 70, blackout), (777, 69, black), (777, 0, rubber),
    ])
    for j in range(8):
        a = j*tau/8
        sweep((438, 140), [
            (438, 146, rubber), (446, 156, sunset), (469, 156, orange),
            (478, 150, vermillion), (542, 148, orange), (670, 124, orange),
            (717, 107, vermillion), (730, 102, sunset), (730, 94, navy),
        ], 4, a+.018, tau/8-.036)
        # White lock-tabs alternate with inset light strips around the crown.
        if j % 2 == 0:
            sweep((510, 147), [
                (526, 152, pale), (555, 152, chalk), (595, 144, ivory),
                (617, 136, pale), (619, 130, navy),
            ], 3, a+.21, .36)
        else:
            sweep((513, 147), [(526, 152, iron), (561, 151, black),
                                (607, 142, pilot), (631, 133, navy)], 2, a+.29, .20)
        sweep((747, 96), [(757, 100, smoke), (795, 84, navy), (800, 78, titanium),
                          (800, 72, iron), (784, 72, black)], 3, a+.065, .655)
    # Fresnel rings and a raised signal eye. Three concentric brightness
    # levels keep the centre legible when the flare is coming straight at us.
    sweep((779, 63), [
        (791, 66, iron), (797, 68, chrome), (804, 68, bronze), (810, 63, gold),
        (810, 60, corona), (807, 58, black), (815, 56, rubber),
        (831, 49, pilot), (835, 44, corona), (835, 39, navy),
        (833, 36, black), (838, 34, gold), (840, 30, corona),
        (842, 28, core), (845, 0, core)
    ])
    for j in range(3):
        a = j*tau/3
        sweep((804, 62), [(814, 62, iron), (827, 56, titanium),
                          (835, 44, rubber), (834, 39, blackout)], 4, a-.24, .48)
        sweep((815, 61), [(822, 59, blackout), (830, 54, ivory),
                          (832, 50, gold)], 2, a-.095, .19)


def body():
    sweep((-409, 150), [
        (-386, 165, rubber), (-355, 167, navy), (-355, 174, titanium),
        (-344, 179, sunset), (-240, 178, orange), (-230, 171, vermillion),
        (-222, 171, gold), (-217, 163, oxide), (-175, 162, rubber),
        (-173, 169, smoke), (-151, 169, navy), (-146, 161, blackout),
        (-141, 166, pale), (-118, 166, ivory), (-117, 166, navy),
        (-112, 166, iron), (-111, 166, pale), (180, 157, ivory),
        (187, 155, pale), (187, 151, rubber), (198, 151, smoke),
        (198, 155, titanium), (214, 156, pale), (241, 155, ivory),
        (241, 154, navy), (255, 159, black), (273, 159, gold),
        (309, 158, orange), (317, 158, sunset), (323, 151, bronze),
        (337, 151, iron), (342, 158, titanium), (359, 158, slate_blue),
        (367, 151, navy), (367, 144, rubber)
    ])
    for j in range(8):
        a = j*tau/8
        radial, tangent, _ = rotated(TOP, a)
        side = tangent, Y, radial
        at = lambda y, r: radial*r + Y*y
        # The Warden's blue steel crown surrounds a warning light.
        panel(navy, at(399, 142), side, 89, 77, 21, 11, 4)
        panel(blackout, at(397, 154), side, 66, 30, 6, 7)
        tick(corona if j%2 else pilot, at(397, 158), side, 49, 15)
        # Narrow vent cuts in the orange belt and a tarnished gold fillet.
        sweep((-207, 160), [(-204, 166, bronze), (-196, 166, oxide),
                            (-193, 160, black)], 3, a-.28, .56)
        if j % 2 == 0:
            panel(navy, at(29, 156), side, 45, 247, 26, 12, 5)
            panel(blueglass, at(39, 170), side, 37, 159, 7, 8, 2)
            for k in range(4):
                tick(blackout, at(72-k*28, 174), side, 25, 11, .28)
            fastener(at(-69, 169), side, 7, titanium)
            for y in (-315, -285, -255):
                painted_stripe(a, y, 180, 55, 11, .22)
            continue
        # Turn the serial along the flight axis. This raised escutcheon
        # bridges the curved skin so the strokes never sink into the body.
        label = Y, -tangent, radial
        panel(chalk, at(38, 155), side, 119, 251, 22, 15, 4)
        stamp(navy, at(61, 167), label, "W-03", 54, .58)
        tick(vermillion, at(-63, 167), label, 17, 82)
        tick(vermillion, at(-43, 167), label, 7, 82)
        for k, w in enumerate((4, 9, 5, 3, 7, 3, 9, 5)):
            tick(navy, at(15+12*k, 167)-tangent*44, label, w, 14)
        stamp(navy, at(29, 167)+tangent*43, label, "SALVO", 14)
        for k in range(3):
            painted_stripe(a+(k-1)*.174, -293, 180, 18, 62, -.38)


def wings():
    # Four swept split vanes. The open triangular gaps cast a second
    # distinct silhouette against the sky even in a distant rear view.
    for j in range(4):
        radial, tangent, _ = rotated(TOP, j*tau/4)
        side = tangent, Y, radial
        blade = radial, Y, -tangent
        panel(iron, radial*164-Y*390, side, 69, 246, 43, 17, 6)
        plate(navy, origin, blade, [
            (151, -252), (174, -251), (297, -417), (295, -453),
            (246, -423), (177, -346), (153, -361)
        ], 29, 5)
        plate(slate_blue, origin, blade, [
            (155, -361), (182, -369), (286, -484), (298, -583),
            (267, -583), (180, -493), (153, -485)
        ], 25, 4)
        plate(orange, origin, blade, [
            (289, -404), (312, -424), (320, -582), (289, -605), (276, -599)
        ], 31, 4)
        for sign in (-1, 1):
            face = radial*sign, Y, -tangent*sign
            def tile(color, depth, points):
                art.part.face([art.part.vertex(radial*x+Y*y+face[2]*depth)
                               for x,y in points[::sign]], color)

            tile(ivory, 15, [(212,-370), (232,-396), (249,-388), (228,-357)])
            tile(rubber, 13, [(195,-482), (259,-552), (255,-475), (196,-410)])
            tile(blueglass, 13.5, [(202,-476), (244,-523), (240,-467), (202,-425)])
            tile(ivory, 16, [(289,-513), (314,-508), (313,-478), (292,-483)])
            stud(black, radial*198-Y*322+face[2]*14, face, 17, 6, 10)
            stud(titanium, radial*198-Y*322+face[2]*17, face, 10, 4, 6)
        for y in (-451, -392):
            fastener(radial*185+Y*y, side, 7, chrome)


def tail():
    # Alternating reflective and luminous heat shields.
    sweep((-607, 0), [
        (-607, 36, core), (-596, 54, corona), (-600, 63, pilot),
        (-610, 68, oxide), (-614, 77, black), (-636, 80, corona),
        (-660, 96, vermillion), (-667, 97, gold), (-670, 99, chrome),
        (-670, 110, iron), (-663, 115, titanium), (-644, 118, navy),
        (-638, 114, black), (-625, 111, rubber), (-617, 115, oxide),
        (-598, 119, bronze), (-591, 119, pilot), (-583, 119, black),
        (-580, 130, iron), (-564, 141, blueglass), (-511, 154, iron),
        (-479, 159, navy), (-430, 161, rubber), (-409, 150, smoke),
    ])
    for j in range(12):
        a = j*tau/12
        sweep((-608, 33), [(-617, 50, pilot), (-623, 64, navy),
                           (-626, 73, gold), (-629, 82, vermillion)], 2, a, .23)
        sweep((-630, 111), [(-612, 123, blueglass), (-597, 123, iron),
                            (-590, 118, black)], 2, a+.046, .43)
        sweep((-578, 123), [(-565, 147, titanium), (-486, 170, slate_blue),
                            (-476, 170, smoke), (-450, 161, navy),
                            (-433, 156, black)], 2, a+.078, .37)
        sweep((-568, 138), [(-558, 150, black), (-499, 166, rubber),
                            (-489, 163, black)], 2, a+.175, .17)


def build():
    batch = begin()
    body()
    eye()
    wings()
    tail()
    # Scale the common contact-shadow bake to this prop. Keep pure red
    # exact, then collapse the two paint groups into one instanced draw.
    batch.points = [tuple(v/4.5 for v in p) for p in batch.points]
    batch.surfaces = [(art.print_ink if m == art.print_ink else enamel, tint)
                      for m, tint in batch.surfaces]
    batch.finish("Salvo")
    mesh = bpy.data.objects["Salvo"].data
    mesh.transform(Matrix.Scale(.0045, 4))
    mesh.materials.pop(index=mesh.materials.find(art.print_ink.name))
    mesh.uv_layers.remove(mesh.uv_layers.active)
    export_model(DEST)


def studio(path):
    """Inspect the shell, eye and rear light without adding to the GLB."""
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Cloud deck")
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.016, .028, .049, 1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1600, 960
    scene.render.resolution_percentage = 100
    scene.render.fps = 30
    scene.frame_start, scene.frame_end = 1, 96
    for f, label in ((1, 'Approach'), (51, 'W-03'), (96, 'Afterglow')):
        scene.timeline_markers.new(label, frame=f)

    nodes, links = enamel.node_tree.nodes, enamel.node_tree.links
    bsdf = nodes['Principled BSDF']
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = 'Color'
    links.new(color.outputs[0], bsdf.inputs['Base Color'])
    isolate = nodes.new('ShaderNodeSeparateColor')
    links.new(color.outputs[0], isolate.inputs[0])
    threshold = nodes.new('ShaderNodeMath')
    threshold.operation = 'LESS_THAN'
    threshold.inputs[1].default_value = .0005
    links.new(isolate.outputs[1], threshold.inputs[0])
    energy = nodes.new('ShaderNodeMath')
    energy.operation = 'MULTIPLY'
    links.new(threshold.outputs[0], energy.inputs[0])
    links.new(isolate.outputs[0], energy.inputs[1])
    power = nodes.new('ShaderNodeMath')
    power.operation = 'MULTIPLY'
    links.new(energy.outputs[0], power.inputs[0])
    power.inputs[1].default_value = 9
    links.new(power.outputs[0], bsdf.inputs['Emission Strength'])
    bsdf.inputs['Emission Color'].default_value = (1, .13, .022, 1)

    def place(name, data, position):
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    for name, p, hue, watts, size in (
        ('Cloud', (-1.41, -1.49, 2.1), (.82,.91,1), 105, 1.45),
        ('Horizon', (1.62, 1.08, 1.55), (.59,.8,1), 167, 1.2),
        ('Sun', (1.32, .84, -1.3), (1,.42,.13), 146, .83),
        ('Bounce', (-1.35, .28, -.86), (.45,.66,1), 42, .68),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.energy, light.color, light.size = watts, hue, size
        place(name, light, p)
    camera = bpy.data.cameras.new("Salvo orbit")
    camera.lens = 65
    obj = place("Salvo orbit", camera, (-2, -2, 1))
    obj.rotation_mode = 'QUATERNION'
    scene.camera = obj
    # Sample the sphere so Bezier handles cannot move the focal point
    # off-axis during the rapid roll from broadside to tail.
    previous = None
    for f in range(1, 97):
        t = (f-1)/95
        travel = t*t*(3-2*t)
        tilt = 1.40 - 2.78 * travel**1.77
        yaw = .39 + 1.04*travel
        dist = 2.38 + 1.06*cos(tilt) + .52*max(0, -sin(tilt))
        ray = Vector((-sin(yaw)*cos(tilt), -cos(yaw)*cos(tilt), sin(tilt)))
        obj.location = ray*dist + Vector((0, 0, .044))
        rot = (-ray).to_track_quat('-Z', 'Y') @ Quaternion((0,0,1), 1.23)
        if previous:
            rot.make_compatible(previous)
        previous = rot
        obj.rotation_quaternion = rot
        obj.keyframe_insert(data_path='location', frame=f)
        obj.keyframe_insert(data_path='rotation_quaternion', frame=f)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    scene.frame_set(51)
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


if __name__ == '__main__':
    build()
    if '--' in sys.argv:
        studio(Path(sys.argv[sys.argv.index('--') + 1]).resolve())

"""Seoul Blackout | B-04 flywheel and spring-loaded ceramic jaws.

blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/breach.py -- /tmp/breach.blend

Draw in millimetres. Export rigid parts in metres with +Z facing the target.
The game instances a single jaw and a single talon around the shaft. Frames
1–96 of the optional Blender file illustrate the same mechanical linkage.
"""
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True

import rifle as art
from drone import TAIL, blackout, ceramic, conduit, gold, ivory, origin, rubber, slate_blue
from rifle import (
    BACK, LEFT, RIGHT, TOP, X, Z, begin, black, bronze, chrome, export_model,
    fastener, iron, offset, oxide, panel, plate, rotated, slate, smoke,
    spin, stamp, stud, tick, titanium,
)

DEST = Path(__file__).resolve().parents[2] / 'public/games/seoul-blackout/models/breach.glb'
ceramic.name = "B04_Sintered"
ceramic.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .28
vermilion = ceramic, 0xdc3d16
pearl = ceramic, 0xfdf7ee
copper = ceramic, 0xcb713d
# Pure red encodes self-lit areas. Intensity distinguishes glass, ballast
# and warning lights without separate texture lookups or material draws.
flare = art.print_ink, 0xff0000
ember = art.print_ink, 0xc10000
pilot = art.print_ink, 0x890000


def shell():
    spin(slate_blue, origin, BACK, [
        (-218, 0), (-218, 152), (-194, 182), (-135, 239), (-106, 248),
        (66, 244), (119, 226), (162, 192), (162, 0)
    ], 24)
    # Armoured nose, annular magnet, thermal breaks and forward contact.
    spin(black, origin, TAIL, [(100, 242), (113, 254), (148, 240), (159, 208)], 24)
    spin(chrome, origin, TAIL, [(116, 249), (121, 255), (129, 255), (133, 244)], 24)
    spin(oxide, origin, TAIL, [(170, 202), (180, 205), (207, 175), (207, 161)], 24)
    spin(blackout, origin, TAIL, [(201, 0), (201, 157), (213, 166), (238, 127), (238, 0)], 24)
    spin(ember, origin, TAIL, [(221, 147), (224, 151), (231, 143), (231, 130)], 24)
    spin(smoke, origin, TAIL, [(235, 115), (239, 124), (246, 113), (246, 100)], 28)
    spin(flare, origin, TAIL, [(236, 0), (236, 104), (248, 92), (254, 54), (255, 0)], 28)
    for j in range(8):
        f = rotated(TAIL, tau*j/8)
        panel(ivory if j % 2 else vermilion, offset(origin, f, 192, 0, 167), f, 54, 54, 49, 11, 6)
        stud(black, offset(origin, f, 192, 0, 192), f, 13, 4, 10)
        stud(chrome, offset(origin, f, 192, 0, 194), f, 9, 5, 6)
    # Bands surrounding the side vents. The ribbed core also reads in profile.
    spin(iron, origin, BACK, [(-91, 229),(-86, 254), (65, 254), (69, 239)], 24)
    for z in (-20, 46):
        spin(ember, (0, 0, z), BACK, [(-6, 251), (-5, 257), (5, 257), (6, 251)], 32)
    spin(rubber, origin, BACK, [(61, 232), (64, 247), (81, 242), (115, 211)], 28)
    for index in range(4):
        frame = rotated(BACK, tau*(index+.5)/4)
        center = offset(origin, frame, 279, 0, -65)
        pivot = (-Z, frame[0], -frame[1])
        panel(slate_blue, center, frame, 98, 124, 44, 18, 8)
        for side in (-1, 1):
            p = center+frame[1]*(side*55)
            panel(iron, p, frame, 86, 32, 100, 9, 7)
            stud(black, p, pivot, 46, 39, 14)
        stud(black, center, pivot, 27, 133, 16)
        # Inset cooling slots, flanked by looped copper pipework and
        # weather seals on the four faces between the carrier knuckles.
        radial = rotated(BACK, tau*index/4)
        f = (-Z, radial[1], radial[0])
        at = lambda x, y, z: offset(origin, radial, x, y, z)
        panel(black, at(250, 0, -6), f, 175, 161, 32, 19, 5)
        panel(slate, at(264, 0, -6), f, 156, 142, 16, 15, 4)
        panel(blackout, at(271, 0, -6), f, 134, 122, 12, 12)
        for j in range(-2, 3):
            panel(ember if j % 2 else flare, at(278, 0, j*23-6), f, 13, 98, 7, 4)
        for side in (-1, 1):
            conduit(copper, [at(204, side*88, -154), at(259, side*88, -72),
                             at(264, side*88, 41), at(187, side*79, 139)], 9, 6)
            panel(ivory, at(250, side*87, -7), f, 38, 41, 54, 7)
            stud(iron, at(277, side*87, -7), f, 10, 5, 8)


def rotor():
    # Twelve machined vanes. The flywheel is concentric with the hot lens
    # and is free to counter-rotate while the outer shell opens.
    spin(blackout, origin, BACK, [
        (108, 0), (108, 228), (119, 233), (175, 199), (182, 184), (182, 0),
    ], 36)
    spin(ember, origin, BACK, [(99, 218), (102, 235), (114, 235), (121, 228)], 36)
    spin(chrome, origin, BACK, [(125, 222), (130, 236), (137, 234), (146, 214)], 36)
    spin(iron, origin, BACK, [(152, 151), (154, 205), (173, 208), (186, 166)], 28)
    for j in range(12):
        f = rotated(BACK, tau*(j+.5)/12)
        panel(slate if j % 3 else vermilion, offset(origin, f, 187, 0, 170), f,
              94, 46, 39, 10, 4, .46)
        tick(pilot if j % 3 else pearl, offset(origin, f, 192, 2, 190), f,
             57, 15, .46)
    spin(oxide, origin, BACK, [(174, 149), (184, 166), (194, 159), (194, 139)], 36)
    spin(blackout, origin, BACK, [(170, 0), (170, 152), (193, 148), (201, 136), (201, 0)], 36)
    spin(flare, origin, BACK, [(198, 116), (202, 134), (208, 132), (209, 120)], 36)
    spin(iron, origin, BACK, [(194, 87), (198, 115), (210, 114), (221, 103), (221, 83)], 36)
    spin(chrome, origin, BACK, [(218, 94), (222, 101), (225, 100), (225, 89)], 32)
    spin(ember, origin, BACK, [(196, 0), (196, 90), (219, 91), (231, 75), (236, 0)], 32)
    spin(flare, origin, BACK, [(229, 0), (232, 71), (239, 56), (244, 35), (245, 0)], 32)
    for j in range(12):
        f = rotated(BACK, tau*j/12)
        tick(black, offset(origin, f, 151, 0, 194.5), f, 20, 8)
        stud(titanium, offset(origin, f, 105, 0, 218), f, 4, 5, 6)


def claw():
    # The proximal arm turns around Y. The laminated tip has its own
    # spindle, 203 mm from this one. Both pivots remain visible in profile.
    stud(iron, origin, TOP, 47, 82, 24, 5)
    panel(black, (3, 0, 107), RIGHT, 193, 118, 44, 20, 10)
    panel(iron, (20, 0, 104), RIGHT, 204, 130, 48, 24, 9)
    for side in (-1, 1):
        hinge = TOP if side == 1 else (-TOP[0], TOP[1], -TOP[2])
        for z, y, r in ((0, 75, 34), (203, 67, 24)):
            stud(oxide, (0, side*y, z), hinge, r, 21, 14, 4)
            fastener((0, side*(y+11), z), hinge, r*.56, titanium)
        panel(iron, (8, side*50, 192), RIGHT, 94, 30, 66, 9)
        panel(black, (0, side*43, 172), LEFT, 96, 42, 34, 10, 4)
        conduit(copper, [(0, side*65, 23), (20, side*77, 65),
                         (20, side*77, 118), (0, side*62, 174)], 7)
    # A ceramic apron on the pressure frame, with a black rubber reveal.
    outline = [(-114,-31),(-79,-77),(68,-77),(111,-38),(111,44),
               (78,77),(-76,77),(-114,43)]
    plate(black, (38, 0, 103), RIGHT, outline, 45, 10)
    plate(ivory, (47, 0, 103), RIGHT, outline, 39, 9)
    plate(vermilion, (67, 0, 103), RIGHT, [(-64,-69),(-22,-69),(-44,69),(-86,54)], 2)
    tick(black, (68, 0, 136), RIGHT, 11, 143, .16)
    stamp(iron, (67.6, 21, 73), RIGHT, 'B-04', 27)
    for x in (16, 32, 58, 65, 78):
        tick(slate, (68, -25, 121-x), RIGHT, 4, 22)
    for s in (-1, 1):
        fastener((66.5, s*37, 12), RIGHT, 8, smoke)
        stud(titanium, (67, s*26, 194), RIGHT, 6, 4, 8)
    panel(black, (-18, 0, 108), LEFT, 112, 78, 9, 12, 2)
    for j in range(-2, 3):
        tick(pilot, (-23, j*13, 99), LEFT, 76, 6)


def tooth():
    stud(slate, origin, TOP, 34, 82, 16, 7)
    stud(oxide, origin, TOP, 19, 144, 14)
    blade = [(35, -15),(38, 18),(8, 67),(-73,112),(-155,129),
             (-197,115),(-154,92),(-95,78),(-55,36),(-19,-16)]
    cross = X, Z, -TOP[2]
    plate(black, origin, cross, blade, 85, 8)
    plate(oxide, origin, cross, [(6, 22),(-48,76),(-113,105),(-178,112),
                                  (-200,109),(-166,97),(-92,65),(-37,13)], 31, 5)
    for s in (-1, 1):
        for i in range(3):
            x = -63-31*i
            z = 77+13*i
            panel(titanium, (x, s*42, z), TOP, 18, 27, 7, 4, 2, -.5)
    panel(ivory, (-98, 0, 112), BACK, 114, 93, 25, 20, 6, -.05)
    for i in (-1, 0, 1):
        tick(iron, (-98+i*25, 0, 125), BACK, 14, 78, .34)
    panel(vermilion, (-25, 0, 66), BACK, 65, 87, 36, 14, 6)
    panel(blackout, (-24, 0, 84), BACK, 34, 58, 7, 6, 2)
    tick(ember, (-24, 0, 88), BACK, 16, 43)
    for i in range(4):
        # Teeth visible between the insulated shoe and the distal point.
        plate(chrome, origin, cross, [(-162-i*7, 115-i*4),
                                      (-183-i*7, 116-i*4),(-160-i*7, 126-i*4)], 29)


def build():
    for name, draw in (('BreachShell', shell), ('BreachRotor', rotor),
                       ('BreachClaw', claw), ('BreachTooth', tooth)):
        batch = begin()
        draw()
        batch.points = [tuple(v/4.5 for v in p) for p in batch.points]
        batch.surfaces = [(art.print_ink if m == art.print_ink else ceramic, tint) for m, tint in batch.surfaces]
        batch.finish(name)
        obj = bpy.data.objects[name]
        obj.data.transform(Matrix.Scale(.0045, 4))
        # Preserve exact light markers through the AO pass, then use a
        # single shared material for self-lit and painted parts.
        obj.data.materials.pop(index=obj.data.materials.find(art.print_ink.name))
    export_model(DEST)

def studio(path):
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new('Hangar')
    scene.world.color = (.044, .062, .098)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1440, 960
    scene.render.resolution_percentage = 100
    scene.render.fps = 30
    scene.frame_start, scene.frame_end = 1, 96
    for frame, label in ((1, 'Cradle'), (13, 'Release'), (45, 'Magnetic brake'),
                         (50, 'Spring stop'), (82, 'Armed')):
        scene.timeline_markers.new(label, frame=frame)

    def link(name, data=None):
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        return obj

    # Blender +Z is vertical while the glTF's +Z points along Blender -Y.
    # The original four meshes remain individually editable, with linked
    # copies for each repeated assembly only in this preview file.
    housing = bpy.data.objects['BreachShell']
    rotor = bpy.data.objects['BreachRotor']
    rotor.parent = housing
    for frame, spin_angle in ((1, 0), (13, 0), (29, pi), (45, tau), (96, tau)):
        housing.rotation_euler.y = -spin_angle
        housing.keyframe_insert(data_path='rotation_euler', index=1, frame=frame)
    for frame, spin_angle in ((1, 0), (13, 0), (45, 18), (72, 26), (96, 37)):
        rotor.rotation_euler.y = spin_angle
        rotor.keyframe_insert(data_path='rotation_euler', index=1, frame=frame)
    for j in range(4):
        angle = (j+.5) * tau / 4
        axle = link(f'Spindle {j+1}')
        axle.parent = housing
        axle.empty_display_size = .03
        axle.location = .279*cos(angle), .065, .279*sin(angle)
        axle.rotation_euler.y = -angle
        arm = bpy.data.objects['BreachClaw']
        tooth_link = bpy.data.objects['BreachTooth']
        if j:
            arm = link(f'Jaw {j+1}', arm.data)
            tooth_link = link(f'Talon {j+1}', tooth_link.data)
        arm.parent = axle
        tooth_link.parent = arm
        tooth_link.location = 0, -.203, 0
        delay = (j%2)*1.35
        for f, turn in ((1, 0), (41, 0), (50, 1.21), (53, 1.09), (96, 1.09)):
            arm.rotation_euler.z = turn
            arm.keyframe_insert(data_path='rotation_euler', index=2, frame=f+delay)
        for f, turn in ((1, 0), (44, 0), (51, -.61), (55, -.42), (96, -.42)):
            tooth_link.rotation_euler.z = turn
            tooth_link.keyframe_insert(data_path='rotation_euler', index=2, frame=f+delay)

    nodes, links = ceramic.node_tree.nodes, ceramic.node_tree.links
    bsdf = nodes['Principled BSDF']
    base = bsdf.inputs['Base Color']
    sample = base.links[0].from_socket
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = 'Color'
    blend = nodes.new('ShaderNodeMix')
    blend.data_type = 'RGBA'
    blend.blend_type = 'MULTIPLY'
    blend.inputs[0].default_value = 1
    links.new(sample, blend.inputs[6])
    links.new(color.outputs['Color'], blend.inputs[7])
    links.new(blend.outputs[2], base)
    isolate = nodes.new('ShaderNodeSeparateColor')
    links.new(color.outputs['Color'], isolate.inputs[0])
    threshold = nodes.new('ShaderNodeMath')
    threshold.operation = 'LESS_THAN'
    threshold.inputs[1].default_value = .0005
    links.new(isolate.outputs[1], threshold.inputs[0])
    energy = nodes.new('ShaderNodeMath')
    energy.operation = 'MULTIPLY'
    links.new(threshold.outputs[0], energy.inputs[0])
    links.new(isolate.outputs[0], energy.inputs[1])
    output = nodes.new('ShaderNodeMath')
    output.operation = 'MULTIPLY'
    links.new(energy.outputs[0], output.inputs[0])
    for f, k in ((1, .38), (13, .38), (18, .86), (44, 1.2), (45, 4.5),
                 (52, 2.35), (63, 2.35), (64, 5), (70, 2.5), (86, 2.6),
                 (87, 5.75), (96, 2.75)):
        output.inputs[1].default_value = k
        output.inputs[1].keyframe_insert(data_path='default_value', frame=f)
    links.new(output.outputs[0], bsdf.inputs['Emission Strength'])
    bsdf.inputs['Emission Color'].default_value = (1, .034, .008, 1)

    def aim(name, data, where):
        obj = link(name, data)
        obj.location = where
        obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    for name, place, hue, power, size in (
        ('Bank', (-1.46,-1.36,2.1), (.81,.91,1), 126, 1.4),
        ('Rim', (1.23,1.12,1.71), (.44,.73,1), 245, 1.2),
        ('Kicker', (1.82,-.25,-.71), (1,.48,.22), 96, .6),
        ('Bounce', (-1.15,-.03,-.81), (.41,.56,.78), 48, .85),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.energy, light.color, light.size = power, hue, size
        aim(name, light, place)
    camera = bpy.data.cameras.new('B04 inspection')
    camera.lens = 65
    obj = aim('B04 inspection', camera, (0, -2.77, 1))
    scene.camera = obj
    for f, yaw, h in ((1,-.49,.43), (41,.1,.22), (73,.74,.62), (96,1.29,.85)):
        obj.location = (2.91*sin(yaw), -2.91*cos(yaw), h)
        obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
        obj.keyframe_insert(data_path='location', frame=f)
        obj.keyframe_insert(data_path='rotation_euler', frame=f)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False
            view.region_3d.view_perspective = 'CAMERA'
    scene.frame_set(70)
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


if __name__ == '__main__':
    build()
    if '--' in sys.argv:
        studio(Path(sys.argv[sys.argv.index('--') + 1]).resolve())

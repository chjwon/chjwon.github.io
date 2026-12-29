"""Seoul Blackout | Haetae 07, folding breach capsule launch rack.

blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/carrier.py -- /tmp/carrier.blend

The centre of the airframe is the reference point. In the game, the
forward axis is +Z and the ejection socket is at (0, -.76, .25) metres.
The aircraft and its ammunition are separate assets. The .blend includes
the live hinge origins and an inspection cycle, the game runs these from
the attack clock. One PBR surface per rigid part.
"""
from math import pi
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from rifle import (
    BACK, LEFT, RIGHT, TOP, X, Y, Z, begin, export_model, fastener,
    material, panel, plate, spin, stamp, stud, tick,
)
from drone import TAIL, conduit

DEST = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models/carrier.glb"
BOTTOM = X, Z, -Y
coat = material("Drop", 0xffffff, .37, .39, .58)
coat.name = "HK_Ceramic"
ebony = coat, 0x121924
graphite = coat, 0x35404c
rubber = coat, 0x080e15
satin = coat, 0x566878
titanium = coat, 0x99a4aa
chalk = coat, 0xece7d9
hazard = coat, 0xffb02d
persimmon = coat, 0xec5514
copper = coat, 0xb76437
# Pure red in the vertex colours marks the ceramic emitters in carrier.ts.
hot = coat, 0xff0000
HINGE = 483, -487, 0


def saddle():
    # Structural keel, isolator pads and shutter over the ejection ram.
    panel(ebony, (0, -391, -185), TOP, 617, 473, 144, 78, 22)
    panel(satin, (0, -456, -190), TOP, 714, 435, 53, 49, 16)
    panel(graphite, (0, -508, -197), TOP, 584, 386, 76, 30, 19)
    panel(ebony, (0, -561, -209), TOP, 424, 324, 67, 32, 12)
    panel(ebony, (0, -651, -136), TAIL, 429, 307, 168, 75, 20)
    # A ribbed dark well is exposed after the projectile leaves.
    p = 0, -733, -126
    spin(graphite, p, BACK, [(0,0),(0,202),(29,217),(58,216),(70,196),
                               (70,145),(74,145),(74,0)], 20)
    spin(satin, p, BACK, [(64,172),(76,172),(76,182),(64,185)], 18)
    spin(rubber, p, BACK, [(71,0),(71,142),(75,146),(80,141),(80,0)], 18)
    for i in range(-3, 4):
        panel(copper if i else hot, (0, -733+i*29, -43), BACK,
              210-abs(i)*18, 12, 11, 4, 2, .1)
    # Ejection accumulator with a red ceramic service panel and vents.
    panel(satin, (0, -665, -271), TAIL, 482, 239, 156, 56, 22)
    panel(persimmon, (0, -650, -360), TAIL, 461, 185, 59, 40, 17)
    panel(ebony, (0, -655, -390), TAIL, 254, 146, 24, 22, 9)
    for i in range(5):
        panel(satin, (0, -702+24*i, -404), TAIL, 192, 13, 19, 4, 4)
    for s, face in ((-1, LEFT), (1, RIGHT)):
        # Torque fork joins two gimbal rails. Its centre sleeve runs
        # between two rings that turn with the lower cage.
        x = s * HINGE[0]
        profile = [(218, -514), (228, -318), (398,-311), (508,-363),
                   (551,-408), (553,-524), (494,-568), (319,-566)]
        plate(graphite, (0, 0, -97), BACK,
              [(s*a,b) for a,b in profile], 304, 24)
        plate(satin, (0, 0, 72), BACK, [(s*a,b) for a,b in
              [(313,-369),(443,-367),(525,-430),(525,-509),(445,-535),(325,-493)]], 135, 16)
        spin(ebony, (x, -487, 0), BACK, [(-231,0),(-231,75),(-62,74),
              (-47,87),(321,87),(356,66),(356,0)], 16)
        for z in (43, 325):
            stud(titanium, (x, -487, z), BACK, 77, 27, 16, 8)
        # Cooler shield facing aft and insulated current return.
        panel(ebony, (s*310, -568, -221), face, 284, 173, 159, 46, 19)
        panel(satin, (s*371, -627, -194), face, 289, 167, 87, 24, 18)
        panel(graphite, (s*411, -621, -194), face, 206, 91, 19, 15, 7)
        for dz in (-54,-18,18,54):
            tick(hazard, (s*422, -621, -194+dz), face, 14, 68, s*.28)
        conduit(ebony, [(s*186,-677,-323),(s*306,-758,-304),
                 (s*391,-768,-244),(s*462,-692,-176),(s*490,-598,-146),
                 (s*490,-515,-117)], 26)
        conduit(persimmon, [(s*168,-666,-312),(s*285,-744,-298),
                 (s*357,-757,-221),(s*435,-671,-155),(s*455,-547,-128)], 14)
        stud(graphite, (s*173,-660,-388), TAIL, 34, 33, 12, 4)
        stud(hot, (s*173,-660,-405), TAIL, 19, 9, 12)
        fastener((x, -487, -227), TAIL, 27, titanium)


def jaw(s):
    """Armoured cradle with two jaws built around the stored round."""
    face = RIGHT if s > 0 else LEFT
    x = HINGE[0]*s
    def shell(col, z, depth, bevel, outline):
        plate(col, (0, 0, z), BACK, [(s*a,b) for a,b in outline], depth, bevel)

    # Trunnion, bronze bushing and pinned torque arm.
    for z in (116, 366):
        stud(graphite, (x,-487,z), BACK, 105, 107, 18, 13)
        stud(copper, (x,-487,z-51), BACK, 92, 25, 16, 6)
    stud(satin, (x,-487,421), BACK, 91, 44, 16, 8)
    stud(ebony, (x,-487,449), BACK, 59, 24, 16, 6)
    fastener((x,-487,458), BACK, 32, titanium)
    shell(graphite, 238, 387, 21, [
        (401,-507),(545,-474),(562,-494),(572,-581),(542,-923),
        (448,-1041),(300,-1102),(260,-1072),(375,-900)])
    # The saddle clears the projectile at all angles. A pair of forged
    # ribs run from each rotating shoulder to a latch on the centre seam.
    for z in (108, 401):
        shell(ebony, z, 86, 14, [(381,-890),(472,-974),(338,-1126),
              (125,-1194),(19,-1191),(19,-1117),(233,-1047)])
        shell(satin, z+40, 29, 8, [(386,-941),(422,-964),(317,-1100),
              (176,-1143),(166,-1116),(270,-1062)])
    # Laminated cheek backed by a shock gasket. The swept lower corner
    # becomes a forked wing tip when the clam rotates away from the eye.
    shell(ebony, 446, 108, 14, [(424,-522),(562,-539),(578,-657),
          (541,-910),(451,-1019),(268,-1126),(215,-1083),(372,-824)])
    shell(chalk, 498, 75, 18, [(431,-542),(551,-552),(581,-665),
          (532,-887),(431,-1005),(268,-1091),(238,-1061),(365,-888)])
    shell(persimmon, 537, 11, 3, [(382,-771),(563,-715),
          (536,-837),(328,-903)])
    for j in range(3):
        a=404+48*j
        shell(chalk, 544, 5, 0, [(a,-791+j*15),(a+20,-785+j*15),
              (a-10,-829+j*15),(a-29,-835+j*15)])
    # Recessed transmitter. The short bars stay visible when the claws
    # swing apart, even when the longer strip is edge-on to the viewer.
    panel(rubber, (s*485,-639,533), BACK, 108, 107, 32, 26, 8, -.18*s)
    for j in range(3):
        tick(hot, (s*(489-5*j), -616-24*j, 550), BACK, 68, 13, -.18*s)
    shell(rubber, 538, 18, 4, [(391,-884),(505,-852),(421,-972),
          (301,-1044),(297,-1014)])
    shell(hot, 548, 7, 1, [(410,-895),(466,-878),(403,-958),
          (313,-1026),(350,-960)])
    for a,b in ((441,-730),(521,-707),(278,-1055)):
        fastener((s*a,b,535), BACK, 11, graphite)
    # Flame guard and individual heat fins on the outside.
    panel(ebony, (s*534,-719,236), face, 346, 308, 67, 43, 13)
    panel(persimmon, (s*562,-716,236), face, 310, 289, 51, 27, 12)
    panel(graphite, (s*587,-721,236), face, 258, 168, 35, 38, 9)
    for j in range(5):
        panel(satin, (s*609,-721,156+j*40), face, 22, 119, 25, 8, 4, -.31*s)
    conduit(copper, [(s*552,-833,410),(s*581,-878,392),
             (s*596,-912,351),(s*596,-912,164),(s*563,-877,86),
             (s*536,-824,77)], 16)
    # Split skid shoe and tapered jaws around the nose. The inverted
    # hazard markings read from below when the heavy flies overhead.
    panel(graphite, (s*128,-1148,312), BOTTOM, 238, 540, 119, 37, 23)
    panel(hazard, (s*121,-1197,262), BOTTOM, 205, 412, 58, 31, 16)
    for i in range(4):
        tick(rubber, (s*122,-1227,143+i*76), BOTTOM, 155, 36, .3*s)
    shell(ebony, 576, 94, 21, [(11,-876),(89,-909),(253,-966),
          (304,-1061),(218,-1186),(9,-1201)])
    shell(satin, 620, 44, 13, [(14,-919),(253,-998),
          (273,-1054),(191,-1170),(17,-1175)])
    shell(graphite, 644, 15, 6, [(16,-945),(236,-1010),
          (249,-1058),(180,-1150),(19,-1152)])
    stamp(chalk, (s*113,-1081,653), BACK, "07" if s > 0 else "HK", 78)
    shell(hot, 656, 8, 2, [(18,-967),(218,-1023),(211,-1043),(18,-997)])


def build():
    for name,s in (('HK_Saddle',0), ('HK_Port',-1), ('HK_Starboard',1)):
        batch=begin()
        if s:
            jaw(s)
        else:
            saddle()
        # Joint space in Blender is (X,-Z,Y). Baked detail texel density
        # matches the existing aircraft, while exported transforms use m.
        pivot=(s*HINGE[0], 0, HINGE[1] if s else 0)
        batch.points=[tuple((a-b)/4.5 for a,b in zip(v,pivot)) for v in batch.points]
        batch.surfaces=[(coat, tint) for _,tint in batch.surfaces]
        batch.finish(name)
        o=bpy.data.objects[name]
        o.data.transform(Matrix.Scale(.0045,4))
        o.location=Vector(pivot)*.001
    export_model(DEST)


def inspection(destination):
    scene=bpy.context.scene
    scene.world=bpy.data.worlds.new("Night hangar")
    scene.world.color=(.099,.13,.18)
    scene.render.engine='CYCLES'
    scene.cycles.samples=12
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y=1240,856
    scene.frame_start,scene.frame_end=1,108
    scene.render.fps=30
    for name,s in [('HK_Port',-1),('HK_Starboard',1)]:
        obj=bpy.data.objects[name]
        for frame,angle in [(1,0),(7,0),(16,.16),(27,.16),(53,1.71),
                            (58,1.66),(63,1.66),(66,1.77),(73,1.65),(104,0)]:
            obj.rotation_euler.y=-s*angle
            obj.keyframe_insert(data_path='rotation_euler',frame=frame)
    nodes,links=coat.node_tree.nodes,coat.node_tree.links
    bsdf=nodes['Principled BSDF']
    base=bsdf.inputs['Base Color']
    paint=nodes.new('ShaderNodeVertexColor')
    paint.layer_name='Color'
    mix=nodes.new('ShaderNodeMix')
    mix.data_type='RGBA'
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1.
    links.new(base.links[0].from_socket,mix.inputs[6])
    links.new(paint.outputs['Color'],mix.inputs[7])
    links.new(mix.outputs[2],base)
    scene.frame_set(39)

    def aim(data,where):
        obj=bpy.data.objects.new(data.name,data)
        bpy.context.collection.objects.link(obj)
        obj.location=where
        obj.rotation_euler=(Vector((0,0,-.739))-obj.location).to_track_quat('-Z','Y').to_euler()
        return obj

    for name,pos,color,energy in (
        ('Softbox',(-2.7,-2.6,2),(.91,.94,1),226),
        ('Edge',(1.1,1.9,1.8),(.29,.61,1),173),
        ('Fill',(2.3,-1.5,-1.4),(1,.55,.28),130),
    ):
        lamp=bpy.data.lights.new(name,'AREA')
        lamp.energy,lamp.color,lamp.size=energy,color,2.1
        aim(lamp,pos)
    camera=bpy.data.cameras.new('Drop rack 07')
    camera.lens=59
    scene.camera=aim(camera,(-1.8,-4.35,-1.23))
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.shading.color_type='VERTEX'
            view.overlay.show_overlays=False
            view.region_3d.view_perspective='CAMERA'
    for frame,label in [(1,'Latched'),(16,'Safety clear'),(53,'Open'),(63,'Release'),(104,'Reset')]:
        scene.timeline_markers.new(label,frame=frame)
    destination.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True)


if __name__ == '__main__':
    build()
    if '--' in sys.argv:
        inspection(Path(sys.argv[sys.argv.index('--')+1]))

"""West Shelter 04, Dongho station. Dimensions in mm in local bay space.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/aidroom.py -- /tmp/aidroom.blend

The common origin sits on the rear wall. The web camera looks along local -Z. The battery cabinet stands on the
public side of the wall, clear of both moving doors.
PulseMonitor includes the inset lid. The moving instrument sits on the
recessed face. It has enough clearance for mesh quantisation at export.
"""
from pathlib import Path
from math import sin, cos, pi, tau
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from turnout import (
    art, begin, finish, BACK, RIGHT, TOP, panel, spin, stamp, stud, tick, plate,
    paint, export_model,
)
from drone import conduit

DEST = Path(__file__).resolve().parents[2]/"public/games/seoul-blackout/models/aidroom.glb"
paint.name = "Shelter_PowderCoat"
pale = paint, 0xc3c4b8
light = paint, 0xe3e0ca
liner = paint, 0x6a7975
steel = paint, 0x8c9695
blue = paint, 0x256466
trim = paint, 0x2b464d
graphite = paint, 0x1c272c
tyre = paint, 0x1a1d1e
black = paint, 0x090e0f
amber = paint, 0xffb851
red = paint, 0xbb4234
label = paint, 0xd6d4bc
beacon = paint, 0xffee6c


def box(col, xyz, size, cut=0, bevel=0, side=BACK):
    w, h, d = size
    panel(col, xyz, side, w, h, d, cut, bevel)


def trolley():
    # Castors. The forks turn independently of the double wheels.
    for x in (-248, 248):
        for z in (503, 913):
            u = x+24 if z > 710 else x-24
            stud(tyre, (u, 51, z), BACK, 50, 37, 12, 5)
            stud(liner, (u, 51, z+20), BACK, 32, 7, 10)
            panel(steel, (x, 92, z + 25), BACK, 28, 113, 6, 4, 0, .57 if z > 710 else -.57)
            stud(graphite, (u, 51, z+33), BACK, 14, 10, 8)
            stud(trim, (x, 136, z), TOP, 18, 51, 8)
    # Moulded bumpers, recessed runners and anodised corner channels.
    panel(graphite, (0, 182, 705), TOP, 668, 561, 74, 37, 12)
    panel(blue, (0, 224, 705), TOP, 656, 556, 46, 37, 8)
    box(trim, (0, 582, 704), (588, 741, 495))
    for s in (-1, 1):
        x = 283*s
        box(pale, (x, 587, 709), (49, 705, 504), 8, 7)
        box(liner, (x, 603, 964), (15, 653, 8))
        box(steel, (s*315, 579, 675), (22, 463, 61))
    for i, (y, h) in enumerate(((362, 218), (570, 174), (735, 144), (871, 106))):
        box(blue if i==3 else pale, (0, y, 947), (505, h, 42), 8, 4)
        box(blue if i<3 else graphite, (0, y+.5*h-31, 976), (316, 27, 26), 8, 4)
        if i != 3:
            tick(steel, (-147, y-19, 969), BACK, 133, 51)
            tick(label, (-147, y-19, 970), BACK, 121, 40)
            stamp(graphite, (-148, y-19, 971), BACK, ("IV", "BP", "O2")[i], 21)
        else:
            tick(red, (-175, y-13, 969), BACK, 69, 14)
            tick(red, (-175, y-13, 970), BACK, 14, 66)
            stud(steel, (190, y, 973), BACK, 19, 14, 10, 3)
    panel(light, (0, 955, 710), TOP, 677, 563, 61, 26, 7)
    panel(liner, (0, 987, 710), TOP, 609, 501, 4, 12)
    conduit(steel, [(-295, 980, 565), (-338, 980, 565), (-389, 930, 565),
                    (-389, 930, 894), (-338, 980, 894), (-295, 980, 894)], 15)
    art.part.points=[(a-97,b,c) for a,b,c in art.part.points]
    # Low pressure cylinders with protected regulators on mobile rack.
    for j, x in enumerate((1518, 1793)):
        col = 0x436a75 if j else 0x557967
        spin((paint, col), (x, 0, 517), TOP,
             [(0, 0), (0, 114), (17, 120), (53, 117), (886+204*j, 117),
              (947+204*j, 108), (999+204*j, 75), (1022+204*j, 44), (1022+204*j, 0)], 14)
        for y in (55, 742):
            stud(graphite, (x, y, 517), TOP, 123, 53, 14)
        h = 1028+204*j
        stud(steel, (x, h, 517), TOP, 42, 73, 10)
        stud(liner, (x, h+59, 514), TOP, 66, 26, 12)
        stud(amber, (x, h+46, 596), BACK, 26, 69, 8)
        stud(trim, (x, h+112, 636), BACK, 52, 34, 12)
        stud(pale, (x, h+112, 656), BACK, 44, 9, 12)
        tick(black, (x, h+112, 663), BACK, 49, 5, j*.61-1)
        tick(light, (x, 540, 636), BACK, 93, 181)
        stamp(blue, (x, 560, 637), BACK, "O2", 37)
    conduit(amber, [(1793, 1302, 636), (1834, 1222, 671), (1801, 689, 699), (1762, 664, 717),
                    (1690, 705, 678), (1641, 1100, 572), (1581, 1410, 293), (1582, 1466, 173)], 9, 6)
    # Fluids stand, hangered bag, capped bottle and recessed flow valve.
    x, z = -671, 903
    for i in range(4):
        a = (.125+i*.5)*pi
        xx, zz = x+195*sin(a), z+195*cos(a)
        conduit(liner, [(x, 115, z), (xx, 63, zz), (xx, 33, zz)], 17, 6)
        stud(tyre, (xx, 29, zz), BACK, 28, 39, 8)
    stud(steel, (x, 750, z), TOP, 17, 1398, 8)
    stud(steel, (x, 1700, z), TOP, 9, 899, 8)
    for y in (148, 1144, 1441):
        stud(trim, (x, y, z), TOP, 23, 63, 8)
    for sign in (-1, 1):
        conduit(liner, [(x, 2150, z), (x+148*sign, 2146, z), (x+171*sign, 2120, z),
                        (x+158*sign, 2099, z), (x+132*sign, 2104, z)], 8, 7)
    box(blue, (x, 1368, z+30), (139, 194, 109), 17, 6)
    box(pale, (x, 1381, z+78), (129, 165, 39), 7, 5)
    tick(trim, (x, 1419, z+98), BACK, 107, 65)
    for n in range(3):
        stud(blue if n<2 else amber, (x-31+31*n, 1353, z+99), BACK, 12, 7, 8)
    for j in (-1, 1):
        dx = x+j*146
        conduit(pale, [(dx-32, 2037, z), (dx, 2112, z), (dx+31, 2037, z)], 6, 5)
        profile = [(-30, 2036), (-76, 1992), (-73, 1821), (-25, 1783),
                   (31, 1788), (74, 1822), (69, 1995), (28, 2035)]
        plate((paint, 0xb9ccbd if j==-1 else 0xbed1d8), (dx, 0, z), BACK, profile, 63, 16)
        tick(label, (dx, 1914, z+33), BACK, 84, 108)
        tick(blue if j==1 else red, (dx, 1953, z+34), BACK, 84, 12)
        for k in (0, 1, 2):
            tick(trim, (dx, 1922-k*14, z+34), BACK, 65-k*8, 6)
        stud(liner, (dx, 1777, z), TOP, 12, 61, 7)
        stud(pale, (dx, 1708, z), TOP, 15, 80, 7)
        conduit(pale, [(dx, 1670, z), (dx+6, 1592, z+9), (x+53*j, 1421, z+23),
                        (x+60*j, 1289, z+64), (x+32*j, 1119, z+96),
                        (x+10*j, 1106, z+81), (x-13*j, 1130, z+81), (x-25*j, 1288, z+70)], 4, 5)


def monitor():
    # Edge bumpers, inset glass, carrying handle, rotary control and leads.
    offset = 48
    for x in (-141, 151):
        box(graphite, (x+offset, 1010, 733), (72, 36, 193), 6)
    box(blue, (offset, 1188, 717), (453, 354, 226), 44, 17)
    box(light, (offset, 1188, 776), (442, 331, 151), 34, 11)
    box(graphite, (offset, 1188, 833), (414, 311, 72), 23, 8)
    # Inner screen bounds U [-.138, .179] before trolley shift, V [1.07, 1.308].
    box(black, (20, 1189, 870), (329, 248, 4), 3)
    conduit(trim, [(-102, 1343, 706), (-102, 1411, 709),
                   (-74, 1437, 709), (163, 1437, 709), (191, 1411, 709), (191, 1343, 710)], 14)
    for j in range(4):
        stud([pale, pale, red, beacon][j], (216, 1189+j*37, 874), BACK, 12, 12, 9)
    stud(blue, (216, 1112, 876), BACK, 28, 28, 12, 6)
    stud(liner, (216, 1112, 895), BACK, 19, 12, 12)
    stamp(pale, (-34, 1322, 870), BACK, "D H - 0 4", 12)
    for j, c in enumerate((amber, red, trim)):
        h = 1085 + j*51
        stud(c, (264, h, 733), RIGHT, 18, 37, 8)
        conduit(c, [(275,h,733), (327,h-21,777), (383,972,884), (417+23*j,665,867),
                     (434+j*33,474-j*35,842), (462+j*34,442-j*36,772),
                     (473+j*32,497-j*31,639), (425,788,605), (304,863,631)], 8, 6)


def storage():
    # Concentrate sockets, cabinets and the rollover light above the work
    # surface, preserving the dark recess for the silhouette at the door.
    # Wall rack beneath the two sliding cupboards, gas manifold and light.
    for x in (771, 1667):
        box(trim, (x, 2036, 79), (886, 568, 325), 11, 9)
        for j in (-1, 1):
            dx = x + j*214
            box(liner if x<1000 else (paint, 0x81908b), (dx, 2043, 244), (422, 529, 20), 6, 3)
            box(trim, (dx, 2043, 257), (345, 442, 9), 4)
            for h in (1996, 2161):
                tick(liner, (dx, h, 266), BACK, 342, 9)
            for i in range(4):
                px = dx-119+78*i
                tick((paint, (0x426561,0x34484b,0x765746,0x71827a)[(i+x+j)%4]),
                     (px, 2060, 266), BACK, 54, 109)
            tick(liner, (dx, 1993, 267), BACK, 316, 8)
            box(graphite, (dx - j*184, 1860, 275), (23, 102, 42), 6)
    box(black, (1187, 1747, 78), (1781, 62, 389), 14)
    box(beacon, (1590, 1717, 163), (742, 32, 123))
    box(graphite, (971, 1472, 84), (1921, 183, 142), 7)
    box(liner, (965, 1472, 149), (1885, 154, 46), 5)
    for j in range(7):
        x=187+j*244
        stud(graphite, (x, 1469, 173), BACK, 52, 27, 10)
        stud((red, light, amber, blue)[j%4], (x, 1469, 201), BACK, 39, 35, 10)
        stud(black, (x, 1469, 218), BACK, 23, 8, 8)
    box(trim, (780, 585, 231), (1105, 1130, 585), 24, 14)
    box(liner, (794, 1148, 219), (1170, 71, 618), 12, 7)
    for x in (529, 1034):
        box((paint, 0x516867), (x, 566, 537), (478, 1029, 68), 7)
        box(graphite, (x, 941, 581), (264, 23, 45), 7)
    for j in range(5):
        x=827+j*87
        h=136+83*(j%2)
        stud((pale, blue, liner)[j%3], (x, 1186+h/2, 396), TOP, 30, h, 9)
        stud((red, blue, light)[j%3], (x, 1188+h, 396), TOP, 26, 31, 8)
    # Emergency battery stand. Keep the two warm tubes off the face line.
    x = -1622
    box(graphite, (x, 1213, 45), (821, 2020, 270), 30, 8)
    box(blue, (x, 1213, 174), (759, 1961, 71), 17, 8)
    for h in (572, 973, 1374, 1775):
        box(liner, (x, h, 212), (760, 9, 22))
        box(pale, (x, h+47, 251), (262, 24, 92))
    tick(light, (x, 1991, 214), BACK, 48, 179)
    tick(light, (x, 1991, 215), BACK, 179, 48)


    # A fixed lamp projects over the headboard. Two articulated stays are
    # bolted to the wall. Their cable follows the hinge rather than spanning
    # the aisle. The diffuser is lit from below in the game.
    rack_start = len(art.part.points)
    for x in (-225, 88):
        box(trim, (x, 2206, 19), (131, 332, 257), 15, 7)
        for h in (2096, 2313):
            stud(steel, (x, h, 155), BACK, 16, 24, 6, 2)
        conduit(trim, [(x, 2226, 143), (x, 2144, 382), (x, 2161, 768),
                       (x, 2039, 940)], 29, 6)
        for z,h in ((160,2220), (755,2160)):
            stud(liner, (x,h,z), RIGHT, 61, 88, 10)
            stud(steel, (x+51,h,z), RIGHT, 28, 15, 6)
    box(graphite, (-68, 2058, 965), (695, 117, 216), 43, 12)
    box(steel, (-68, 2011, 987), (724, 67, 226), 23, 6)
    box(beacon, (-68, 1974, 982), (684, 52, 198), 17, 8)
    conduit(tyre, [(75, 2220, 168), (130, 2154, 307), (152, 2075, 520),
                   (171, 2078, 674), (122, 2062, 940)], 8, 6)

    # Lamp clears the top of each bag, and the gurney can still roll
    # out beneath the fully extended bracket.
    art.part.points[rack_start:] = [(x, y, z+234) for x, y, z in art.part.points[rack_start:]]

    # Wall protection, supply dispenser, communications panel and the
    # sidewall rail carrying the shelter number.
    for side in (-1, 1):
        for h in (126, 1067):
            box(trim, (2427*side, h, 2190), (46, 157, 4111))
            box((paint, 0x6e827e), (2395*side, h, 2190), (37, 123, 4120), 8, 6)
        for j in (756, 1619, 2392, 3378, 4042):
            box(graphite, (2381*side, 1065, j), (35, 145, 61), 11, 4)
        box(steel, (2410*side, 2585, 1734), (68, 315, 2175))
        for j in range(7):
            box(trim, (2367*side, 2474+j*37, 1720), (46, 23, 2067))
    left=(-art.Z, art.Y, art.X)
    box(trim, (-2390, 1696, 2826), (120, 811, 582), 26, 11)
    box(light, (-2295, 1696, 2826), (128, 765, 524), 22, 14)
    box(blue, (-2227, 1696, 2826), (24, 671, 445))
    tick(label, (-2213, 1801, 2826), left, 81, 245)
    tick(label, (-2212, 1801, 2826), left, 245, 81)
    stamp(light, (-2212, 1526, 2826), left, "04", 163)
    # Wall handset with a coiled cord, an amber call key and a small
    # shelf for the field telephone's spare battery.
    right=(art.Z, art.Y, -art.X)
    box(liner, (2396, 1524, 2910), (96, 535, 385), 23, 8)
    box(trim, (2328, 1520, 2910), (65, 534, 359), 24, 9)
    box(pale, (2245, 1520, 2814), (102, 417, 86), 28, 9)
    for y in (1350, 1690):
        box(pale, (2242, y, 2814), (151, 93, 131), 32, 14)
    for i in range(8):
        tick(liner, (2294, 1614+14*i, 2984), right, 136, 6)
    stud(amber, (2282, 1451, 2984), right, 46, 70, 10)
    stamp(light, (2294, 1346, 2984), right, "119", 42)
    conduit(tyre, [(2231, 1312, 2812), (2263, 1119, 2812), (2264, 947, 2833),
                   (2266, 869, 2876), (2266, 850, 2956), (2268, 891, 3014),
                   (2274, 983, 3055), (2344, 1268, 3017)], 9, 7)


def curtain():
    # Stitched fabric in a continuous hanging sheet. The hem spreads
    # out towards the floor and each suspension ring pinches a fold.
    from rifle import part
    x=-964
    panel(steel, (x, 2790, 2169), RIGHT, 2515, 48, 46, 8, 5)
    for i in (0, 5, 10):
        stud(steel, (x, 2892, 990+i*228), TOP, 16, 246, 8)
    for i in range(11):
        z = 990 + i*228
        stud(trim, (x, 2791, z), BACK, 41, 19, 8)
        conduit(steel, [(x, 2761, z), (x, 2686, z), (x+21, 2655, z),
                        (x+36, 2664, z), (x+40, 2707, z)], 6, 5)
    rows=[(0, 0x336765),(32, 0x628f85),(728, 0x7aa99f),(1255, 0x669589),
          (1410,0xb2cdc1),(1429,0x426960),(1444,0xa5c2ba),
          (1488,0x76a798),(1590,0x7dab9e),(2051,0x82b2a7),(2152,0x82b2a7),
          (2310,0x82b2a7),(2338,0x477d77),(2361,0x82b2a7)]
    strips=[]
    for h, shade in rows:
        t=h/2361
        verts=[]
        for j in range(121):
            a=tau*j/12.
            h0=315+21*sin(a*.27+1.3)+9*cos(a)
            y=h0*(1-t)+t*(2679-7*(1-cos(a)))
            l=sin(a+.27*sin(a*.41)*(1-t))
            q=cos(a+.5*sin(t*pi+a*.14)*(1-t))
            dx=(66+16*sin(a*.37+2.1*t))*(q+.18*sin(2*a+.9))
            z=990+19*j+9*l+18*sin(t*pi)*cos(a*.26)+96*(1.-t)*(j/120-.4)
            verts.append(part.vertex(Vector((x+dx-28*t,y,z))))
        strips.append(verts)
    for k,(a,b) in enumerate(zip(strips,strips[1:])):
        for i in range(len(a)-1):
            col=art.brighter((paint,rows[k][1]),.85+.15*cos(tau*(i+.5)/12.))
            part.face((a[i],b[i],b[i+1],a[i+1]),col,True)


def signal():
    # Recessed steel receiver beside the guide pipes, 96 mm away from
    # the moving leaf. The power line continues to the header overhead.
    x, y = 3100, 1690
    for s in (-1, 1):
        w=x+s*307
        box(graphite, (w, y, 4960), (116, 777, 368), 6, 5)
        for h in (y-361, y+361):
            stud(steel, (w, h, 5145), BACK, 17, 21, 6, 3)
    for i in (0, 1):
        u=x+245+i*76
        stud(steel, (u, 2698, 5051), TOP, 18, 1378, 8)
        for h in (2220, 2744, 3143):
            box(trim, (u, h, 4976), (81, 73, 209))
    box(trim, (x, y, 5191), (992, 752, 183), 64, 16)
    box(liner, (x, y, 5279), (955, 712, 104), 41, 9)
    box(graphite, (x, y, 5335), (875, 633, 55), 21, 8)
    box(black, (x, y, 5362), (829, 598, 7), 11)
    box(trim, (x, y+370, 5265), (1024, 29, 276), 8, 7)
    box(steel, (x, y+349, 5379), (1005, 28, 55), 7)
    for sign in (-1, 1):
        for h in (y-293, y+293):
            stud(steel, (x+455*sign, h, 5338), BACK, 12, 9, 6)
    for j in range(12):
        tick(tyre, (x-366+j*26, y-333, 5332), BACK, 11, 22)
    stamp(light, (x+287,y-335,5332), BACK, 'UPS 04', 25)


def build():
    for name, draw in (("AidCart", trolley), ("PulseMonitor", monitor),
                       ("ServiceRail", storage), ("BayCurtain", curtain), ("ShelterSignal", signal)):
        begin()
        draw()
        # Keep the screen clear of the patient's profile on the close shot.
        if name == "PulseMonitor":
            art.part.points=[(x-97,y,z) for x,y,z in art.part.points]
        obj=finish(name)
        if name == 'BayCurtain':
            cloth=paint.copy()
            cloth.name='Shelter_Twill'
            cloth.use_backface_culling=False
            socket=cloth.node_tree.nodes['Principled BSDF'].inputs
            socket['Roughness'].default_value=.97
            socket['Metallic'].default_value=.04
            obj.data.materials[0]=cloth
    export_model(DEST)


def studio(path):
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=10
    scene.render.resolution_x, scene.render.resolution_y = 1500, 980
    scene.world=bpy.data.worlds.new("East Spill")
    scene.world.color=(.046,.061,.072)
    # The public side of the wall sits behind the inspection camera.
    bpy.data.objects["ShelterSignal"].hide_render = True
    for mat in {o.active_material for o in scene.objects if o.type=='MESH'}:
        nodes,links=mat.node_tree.nodes,mat.node_tree.links
        socket=nodes['Principled BSDF'].inputs["Base Color"]
        tex=socket.links[0].from_socket
        tint=nodes.new('ShaderNodeVertexColor')
        tint.layer_name="Color"
        m=nodes.new('ShaderNodeMix')
        m.data_type='RGBA'
        m.blend_type='MULTIPLY'
        m.inputs[0].default_value=1.
        links.new(tex,m.inputs[6])
        links.new(tint.outputs['Color'],m.inputs[7])
        links.new(m.outputs[2],socket)
    def aim(data, pos):
        o=bpy.data.objects.new(data.name, data)
        bpy.context.collection.objects.link(o)
        o.location=pos
        o.rotation_euler=(Vector((0,-1.25,1.33))-o.location).to_track_quat('-Z','Y').to_euler()
        return o
    for name,pos,hue,w in (("Emergency",(-2,-3,4),(.64,.96,1),300),("Inspection",(2.3,-2,3.5),(1,.75,.47),180),
                           ("Spill",(-.3,-4.,2.9),(.61,.72,.89),112)):
        light=bpy.data.lights.new(name,"AREA")
        light.color=hue
        light.energy=w
        light.size=2.
        aim(light,pos)
    lens=bpy.data.cameras.new("Clinic")
    lens.lens=42
    scene.camera=aim(lens,(2.99,-7.9,2.6))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(path))


if __name__ == '__main__':
    build()
    if '--' in sys.argv:
        studio(sys.argv[sys.argv.index('--')+1])

"""Northbound evacuation skyline for the Gangnam and Han River stages.

    blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/namsan.py

A single distant draw, Y up in game, in metres. UV.x selects a facade,
illumination circuit or terrain. UV.y carries a constant seed per building.
The same geometry catches the last city lights and then the eastern sun.
"""
from math import cos, exp, pi, sin, tau
from pathlib import Path
from random import Random

import bpy
import numpy as np

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(19801015)
out = Path(__file__).resolve().parents[2]/"public/games/seoul-blackout/models/namsan.glb"
positions, facets, inks, tags = [], [], [], []
WALL, FLATS, GLASS, LIGHT, BEACON, SHAFT, TREES, DECK = range(8)
STEEL, CONCRETE, INK = 0x74828c, 0xaaa297, 0x1b2736
WHITE, SODIUM, RED = 0xe0dcd4, 0xffbd6a, 0xff4021


def point(x, y, z):
    positions.append((x, -z, y))
    return len(positions)-1


def face(corners, rgb, tag=WALL, phase=0):
    facets.append(tuple(corners))
    inks.append(tuple(((rgb >> j & 255)/255)**2.2 for j in (16, 8, 0))+(1,))
    tags.append((tag, phase))


def block(x, y, z, width, height, depth, rgb, tag=WALL, phase=0, yaw=0, rake=0):
    def corner(u, v, h):
        return point(x+u*cos(yaw)+v*sin(yaw), h+rake*u, z+v*cos(yaw)-u*sin(yaw))
    rings = [[corner(u*width/2, v*depth/2, t) for u, v in [(-1,1),(1,1),(1,-1),(-1,-1)]]
             for t in (y, y+height)]
    a, b = rings
    for i in range(4):
        face([a[i-1],a[i],b[i],b[i-1]], rgb, tag, phase)
    face(b, rgb)
    if y>0:
        face(a[::-1], rgb)


def drum(x, y, z, radius, h, top, color, tag=WALL, n=18):
    def ring(r, level):
        return [point(x+r*sin(i*tau/n), level, z+r*cos(i*tau/n)) for i in range(n)]
    a, b = ring(radius, y), ring(top, y+h)
    face(a[::-1], color)
    for i in range(n):
        face((a[i-1],a[i],b[i],b[i-1]), color, tag)
    face(b, color)


def observation():
    # Namsan crown, service plinth and tapered concrete stem. The viewing
    # gallery has two warm window bands between dark cantilevered decks.
    block(0,227,0,66,15,43,0x51585c)
    block(-7,240,-4,43,8,31,STEEL,GLASS)
    block(26,231,14,29,10,14,CONCRETE,FLATS)
    block(0,233,23,62,2.65,3,SODIUM,LIGHT)
    drum(0,236,0,13,15,8,CONCRETE,SHAFT)
    drum(0,251,0,8,93,6,0xe7d9c1,SHAFT)
    drum(0,344,0,6,10,14,CONCRETE,SHAFT)
    # The slight overhang below each ring reads at a few pixels wide.
    for y, radius, h, top, colour, style in [
        (354,14,4,22,STEEL,WALL), (358,22,3,22,INK,WALL),
        (361,21,6,21,SODIUM,DECK), (367,24,3,24,INK,WALL),
        (370,22,8,24,0xffeec1,DECK), (378,25,3,25,INK,WALL),
        (381,22,4,16,WHITE,WALL), (385,15,6,15,STEEL,GLASS),
        (391,13,4,10,CONCRETE,WALL), (395,9,14,8,0xb5b6b6,SHAFT),
        (409,10,4,10,INK,WALL), (413,8,9,6,STEEL,WALL),
    ]:
        drum(0,y,0,radius,h,top,colour,style,24)
    for i in range(8):
        a = i*tau/8
        drum(sin(a)*9,395,cos(a)*9,1.6,13,1.6,WHITE,SHAFT,6)
    for i in range(9):
        radius = 4.7-i*.35
        drum(0,422+i*6,0,radius,6,radius-.35,0xf37652 if i%2 else WHITE,SHAFT,8)
    drum(0,476,0,1.8,9,1.4,INK,WALL,6)
    block(0,485,0,5,4,5,RED,BEACON)
    for x in (-23,23):
        block(x,380,0,3,2.8,3,RED,BEACON)
    # Secondary radio masts stop at the shoulders of the hill.
    for x, h in [(-100,79),(-88,56),(137,68),(162,42)]:
        y = hill(x,0)-6
        drum(x,y,0,3,h,1.26,STEEL,WALL,6)
        for j in [1,2]:
            block(x,y+h-17*j,0,9,2.35,4,INK)
        block(x,y+h,0,3,3,3,RED,BEACON)


def hill(x, z):
    # Multiple granite shoulders give the flanks different profiles.
    radius = (x+.31*z)**2/105000 + z*z/69000
    rise = 201*exp(-radius)+49*exp(-((x-260)**2/67000+(z+121)**2/58000))
    rise += 87*exp(-((x+345)**2/62000+(z-68)**2/48000))
    rise += 19+7*cos(x*.036+z*.017)+5*sin(x*.024-z*.046)
    return rise


def foothills():
    sections = []
    for j in range(12):
        z = -231 + j*42
        row = []
        for k in range(84):
            x = (k-42)*18+rng.uniform(-4,4)
            y = hill(x,z)+rng.uniform(-6,6)
            if abs(x)<44 and abs(z)<35:
                y = 232
            row.append(point(x, y, z))
        sections.append(row)
    # The lower wooded spur reaches the embankment. Continue below the
    # waterline so no sky can leak between apartment blocks on a side look.
    sections.append([point((k-42)*18, -8, 362) for k in range(84)])
    for i, (a,b) in enumerate(zip(sections,sections[1:])):
        for k in range(1,len(a)):
            hue = rng.choice((0x25333b,0x27383c,0x1a3139,0x253440))
            face((a[k-1],b[k-1],b[k]), hue,TREES)
            face((a[k-1],b[k],a[k]), hue,TREES)
    for index in (0,-1):
        for a,b in zip(sections, sections[1:]):
            x, z, _ = positions[a[index]]
            u, v, _ = positions[b[index]]
            strip = (a[index], b[index], point(u,-12,-v), point(x,-12,-z))
            face(strip if index < 0 else strip[::-1], 0x1a3139, TREES)
    # A broken canopy line, not a solid sawtooth. Keep the crown clear.
    for j in range(345):
        x = rng.uniform(-670,640)
        z = rng.uniform(-69,174)
        if abs(x)<40:
            continue
        y = hill(x,z)
        w, h = rng.uniform(4,15),rng.uniform(5,13)
        face([point(x-w,y-7,z),point(x+w,y-7,z),point(x+3,y+h,z),point(x-4,y+.78*h,z)],
             rng.choice((0x182f32,0x233733,0x26393b)),TREES)
    # A dotted access road follows the elevation contours across the wood.
    for k in range(74):
        x = -368 + k*10
        z = 158+42*sin(x*.011)
        if k%8!=1:
            block(x,hill(x,z)+5,z,2.8,2.8,3.2,SODIUM,LIGHT)


def apartments():
    # Apartment bars on the lower slopes. A few occupied floors remain
    # where the grid is still running. Roof penthouses break the parapet.
    for j in range(3):
        x = -1140
        while x < 1000:
            w = rng.uniform(28,65)
            z = 184+84*j+rng.uniform(-31,31)
            y = max(-4, hill(x,z)-58) if abs(x)<600 else -5
            h = rng.uniform(39,87)-j*9
            yaw = rng.uniform(-.46,.65)
            seed = rng.random()
            c = rng.choice([0x65707b,0x59616f,0x444f5a,0x939195])
            block(x,-5,z,w,h+y+5,21,c,FLATS,seed,yaw)
            block(x,y+h,z,.46*w,5,14,STEEL,WALL,0,yaw)
            if seed>.52:
                block(x,y+h+5,z,1.9,10,2.1,INK)
            x += w+rng.uniform(8,21)
    # Expressway stacked over the river embankment with a warm safety line.
    block(0,-18,385,2180,36,37,0x1f3039)
    block(0,15,405,2180,8,16,0x555d64)
    block(0,16,416,2180,3,6,INK)
    for i in range(94):
        x = -1080+23*i
        block(x,20,416,9 if i%4 else 4,1.85,2,0xffc177,LIGHT)
        if i%3==0:
            block(x,-9,414,13,26,8,0x25303f)


def financial():
    # A stepped group of curtain-wall offices at the west end of the
    # district. Facades use city-scale coordinates, not stretched UVs.
    for index,(x,z,h,w) in enumerate([
        (-902,192,161,66),(-789,293,109,67),(-703,127,194,43),(-660,83,176,38),
        (-541,196,239,55),(-468,120,184,52),(-410,183,132,40),(-342,216,113,60),
        (320,228,106,44),(398,230,138,38),(464,198,159,40),
        (717,187,133,65),(778,227,99,39),(859,282,176,57),(943,303,208,56),
        (1035,258,142,61),
    ]):
        tint = rng.choice((0x294255,0x604f51,0x425565,0x394c60))
        angle = rng.choice((.24,-.33,.49,-.44))
        phase = rng.random()
        block(x,0,z,w,h,46,tint,GLASS,phase,angle)
        block(x,h,z,w*.88,7,41,INK,WALL,0,angle)
        for sign in [-1,1]:
            u = sign*(w*.5-2.3)
            block(x+u*cos(angle)+24*sin(angle),4,z-u*sin(angle)+24*cos(angle),
                  3.8,h+6,4,STEEL,WALL,0,angle)
        if index in (4,5,13,14):
            block(x,h+6,z,w*.73,14,31,STEEL,GLASS,phase,angle,.25)
            block(x,h+20,z,w*.79,3,33,0xffda96,LIGHT,0,angle,.25)
            block(x,h+17,z,2.5,23,2.5,INK)
            block(x,h+40,z,3,3,3,RED,BEACON)
        else:
            block(x,h+7,z,w*.51,9,28,STEEL,WALL,0,angle)


def export():
    mesh = bpy.data.meshes.new("Hills above the Han")
    mesh.from_pydata(positions, [], facets)
    mesh.update()
    mat = bpy.data.materials.new("District / dawn")
    mat.use_backface_culling = True
    mesh.materials.append(mat)
    uv = mesh.uv_layers.new(name="Circuit")
    rgb = mesh.color_attributes.new(name="Dawn", type="BYTE_COLOR", domain="CORNER")
    mesh.color_attributes.active_color = rgb
    owners = [i for i,f in enumerate(facets) for _ in f]
    rgb.data.foreach_set("color",np.array(inks,dtype="f")[owners].ravel())
    uv.data.foreach_set("uv",np.array(tags,dtype="f")[owners].ravel())
    mesh.update()
    obj = bpy.data.objects.new("Namsan_Horizon",mesh)
    bpy.context.collection.objects.link(obj)
    print(len(positions),"vertices,",sum(len(f)-2 for f in facets),"triangles")
    bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",export_yup=True,
                              export_meshopt_compression_enable=True,export_vertex_color="ACTIVE",
                              export_texcoords=True,export_animations=False)
    print(out.name,out.stat().st_size,"bytes")


foothills()
observation()
apartments()
financial()
export()

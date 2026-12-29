"""Chapter 2 emergency shelter, split steel leaves, stretcher, rescue kit.
Run Blender in background with --python scripts/blackout-art/dongho.py.
DONGHO_BLEND_DIR optionally points to an existing directory for .blend sources.
Axes in millimetres before export. The driver rotates the portal onto the west wall.
"""
import os
import sys
from pathlib import Path
from math import sin, cos, pi
import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from turnout import (art, finish, begin, BACK, TOP, RIGHT, X, Y, Z, panel, stud,
                     iron, rubber, slate_blue, orange, yellow, chalk, titanium,
                     paint, shadow, red, rim, stamp, tick, export_model)

out = Path(__file__).resolve().parents[2] / "public/games/seoul-blackout/models"
green = paint, 0x1f7063
teal = paint, 0x72a293
claret = paint, 0x962d1d
ivory = paint, 0xd1cbb4
cloth = paint, 0x447480
frost = paint, 0xafd3c9


def save(stem):
    export_model(out / (stem + ".glb"))
    if os.getenv("DONGHO_BLEND_DIR"):
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(os.environ["DONGHO_BLEND_DIR"]) / (stem + ".blend")))
    for obj in list(bpy.context.scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def slab(color, x, y, z, w, h, d, cut=6, bevel=3, angle=0):
    panel(color, (x, y, z), BACK, w, h, d, cut, bevel, angle)


def bolt(x, y, z, size=13):
    stud(titanium, (x, y, z), BACK, size, 10, 6, 2)
    stud(shadow, (x, y, z+6), BACK, size*.46, 4, 6)


def cross(x,y,z,d):
    slab(chalk, x,y,z,d*.32,d,5)
    slab(chalk, x,y,z,d,d*.32,6)


def door(side):
    begin()
    slab(iron,0,1230,98,1192,2445,94,25,12)
    slab(rim,0,1232,146,1136,2342,16,36,4)
    slab(slate_blue,0,1222,154,1092,2290,12,28,4)
    slab(green,side*42,1630,166,863,1132,19,42,6)
    slab(teal,side*42,1630,175,803,1062,12,39,4)
    slab(shadow,side*42,1672,183,679,716,14,55,5)
    slab(green,side*42,1672,191,613,643,14,44,3)
    cross(side*42,1672,201,365)
    stamp(white,(side*42,1427,201),BACK,"MED  04",46)
    slab(iron,side*25,566,165,871,742,24,37,7)
    slab(rubber,side*25,615,181,758,469,18,21,5)
    for k in range(9):
        slab(rim,side*25,411+49*k,198,712,23,25,3,3)
    slab(yellow,side*25,278,180,784,47,15)
    for j in range(-5,6):
        slab(shadow,side*25+j*68,278,189,29,49,5,1,1,-.29)
    slab(iron,-side*475,1200,162,154,784,39,32,9)
    for y in (936,1464):
        slab(rim,-side*475,y,208,84,76,125,12,6)
    stud(titanium,(-side*475,1200,255),TOP,28,573,12)
    stud(rubber,(-side*475,1200,255),TOP,32,422,12)
    for x in (-522,522):
        for y in (143,682,2133,2322):
            bolt(x,y,163)
    slab(iron,0,86,151,1134,104,20)
    slab(orange,-side*562,1228,159,18,2314,12)
    finish("ShelterWest" if side<0 else "ShelterEast")


white = art.print_ink, 0xf0eacc
begin()
for side in (-1,1):
    x=side*1397
    slab(shadow,x,1300,72,404,2600,176)
    slab(rim,x,1300,182,386,2591,96,18,11)
    slab(iron,x,1282,238,308,2518,48)
    slab(slate_blue,x,1273,263,258,2461,26)
    for y in (92,680,2040,2396):
        slab(titanium,x,y,278,317,70,47)
        for j in (-1,1):
            bolt(x+j*109,y,303,14)
    for j in range(5):
        slab(yellow,x,186+j*103,279,232,60,11,2,1,-.22)
    slab(shadow,x,1391,275,224,555,58)
    for j in range(6):
        slab(rim,x,1278+25*j,303,162,10,9,2,1)
    slab(green,x,1561,310,172,107,25)
    slab(chalk,x,1561,325,130,27,8)
    stud(red,(x,1170,315),BACK,49,47,16,5)
    for j in (-1,1):
        stud(titanium,(x+j*88,1878,273),TOP,21,328,10)
    slab(iron,x,2520,285,386,179,73)
    slab(orange,x,2520,328,307,57,24)
slab(shadow,0,2783,4,3630,632,244)
slab(titanium,0,2790,165,3468,587,115,49,9)
slab(iron,0,2790,236,3381,518,55)
slab(iron,0,2461,118,3334,78,117)
for s in (-1,1):
    for i in range(9):
        slab(rim,s*1431,2596+i*46,269,300,23,22)
    for y in (2576,3013):
        bolt(s*1626,y,275,20)
finish("ShelterPortal")
door(-1)
door(1)
save("dongho-clinic")

# Wheeled triage trolley with telescopic safety bars and X-frame braces.
begin()
for side in (-1,1):
    z=side*372
    slab(iron,0,266,z,1870,69,62,19,7)
    for x in (-793,793):
        stud(shadow,(x,111,z),BACK,108,72,18,8)
        stud(rim,(x,111,z),BACK,67,84,14,4)
        stud(rubber,(x,111,z),BACK,31,96,12)
        for t in (-1,1):
            slab(titanium,x,170,z+t*49,66,162,18,9,4)
        stud(iron,(x,251,z),TOP,59,54,12)
    for d in (-1,1):
        slab(orange,0,505,z+d*27,1450,74,45,17,7,d*.329)
    stud(titanium,(0,505,z),BACK,71,132,14,5)
    stud(shadow,(0,505,z),BACK,32,148,12)
    slab(iron,0,752,side*455,2074,111,73,20,9)
    slab(yellow,0,752,side*494,1993,51,8)
    for x in (-673,-312,312,673):
        stud(titanium,(x,934,side*489),TOP,20,340,10,2)
    for y in (904,1087):
        stud(titanium,(0,y,side*489),RIGHT,22,1411,12,2)
    slab(green,0,961,side*492,514,248,35,40,9)
    cross(0,961,side*514,174)
for x in (-958,958):
    slab(rubber,x,845,0,159,251,912,26,10)
    slab(yellow,x,977,0,127,42,939)
panel(iron,(0,746,0),TOP,2056,961,91,50,12)
panel(cloth,(0,862,0),TOP,1907,884,173,89,35)
# Rumpled blanket with a drooping lower edge and narrow stitched hems.
grid=[]
for i in range(36):
    row=[]
    for j in range(29):
        u,v=i/35,j/28
        x=-544+1307*u+11*sin(v*12)
        z=(.5-v)*943
        p=abs(v-.5)*2
        y=1003-117*p**9+12*sin(20*u+2*v)+19*sin(14*v+4*u)+6*cos(69*u+7*v)
        row.append(art.part.vertex(art.Vector((x,y,z))))
    grid.append(row)
for i in range(35):
    for j in range(28):
        art.part.face((grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]),frost if i in (1,33) else cloth,True)
panel(ivory,(-705,1013,0),TOP,431,733,124,67,41,-.056)
finish("AidStretcher")

# Transport case, dual latches and canvas emergency kit under black straps.
begin()
for i in range(2):
    y=191+i*382
    panel(iron,(0,y,0),TOP,1060,900,379,75,24)
    slab(slate_blue,0,y,0,1038,292,910,26,11)
    for s in (-1,1):
        slab(orange,0,y+110,s*456,973,25,15)
        for j in (-1,1):
            x=j*367
            slab(shadow,x,y+85,s*462,120,158,23)
            slab(rim,x,y+85,s*479,89,102,27)
            slab(rubber,x,y+76,s*496,61,44,9)
        slab(shadow,0,y,s*466,372,154,33,17,7)
        slab(titanium,0,y,s*492,319,29,31)
panel(claret,(8,935,0),TOP,866,682,341,89,47)
for side in (-1,1):
    slab(red,0,932,side*342,691,224,64,27,12)
    slab(shadow,side*255,941,0,60,369,765,9,4)
    slab(orange,side*255,997,side*386,53,42,12)
    slab(shadow,side*121,1139,0,34,72,54)
    cross(0,943,side*381,139)
slab(rubber,0,1174,0,268,32,51,11,6)
finish("AidCache")
save("dongho-rescue")

"""Haejin lighting junction L17. Millimetres along the crossbeam.
The origin is the hinge axis. The service hatch drops away from +X.
Use CONVOY_BLEND as the directory for the editable inspection scene.
"""
from pathlib import Path
import sys
from math import cos, sin, tau

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from convoy import arc, panel, point, face, material, mats, Z, X, Y, bake, save

# A single finish per articulated part. Bake the stamped surfaces, copper
# and striped paint into the corner colours so the kit needs no texture.
mats.append(material("Zinc / smoke deposits", .32, .51))
iron, steel, tin = 0x434D53, 0x899697, 0xCCCEBA
seal, black, gold = 0x2C302D, 0x0F1719, 0xE9AD33
oxide, wax, copper = 0xAE4527, 0xF2E3BD, 0xCF7640

def box(x,y,z,w,h,d,c):
    panel((x,y,z),(w,h,d),c,bevel=3,radius=6)

def screw(x,y,z):
    arc([(x,y,z),(x,y,z+7)],13,black,width=X,sides=9)
    arc([(x,y,z+6),(x,y,z+19)],10,tin,width=X,sides=6)

def tape(x,y,z,w,h,n):
    # Diagonal clipped stripes on a white-edged enamel decal.
    box(x,y,z-2,w+9,h+7,3,black)
    box(x,y,z,w,h,2,gold)
    for i in range(n):
        u=x-w*.5+(i+.1)*w/n
        face([point((u+a*w/n,y+b*h,z+1.5),seal) for a,b in
              [(0,-.5),(.46,-.5),(.80,.5),(.34,.5)]],0)

# Roof bracket, trunking and isolator with compression glands at each end.
box(999,146,0,2084,118,535,iron)
box(999,203,0,2096,24,553,steel)
box(1002,76,0,2070,42,520,seal)
box(992,104,257,2100,52,40,tin)
for x in [34,542,1450,1992]:
    box(x,150,0,44,145,550,steel)
    box(x,172,279,32,45,10,iron)
    screw(x,172,284)
    for z in [-245,245]:
        box(x,72,z,67,131,32,steel)
for x in [74,376,1212,1926]:
    for k in range(6):
        box(x+k*19,158,270,10,46,9,black)
for z in [-194,190]:
    arc([(-326,110,z),(-103,115,z),(-39,115,z)],36,black,width=Z)
    for i in range(4):
        x=-46-23*i
        arc([(x-11,115,z),(x-3,115,z)],43,steel,width=Z)
tape(1007,165,269,429,65,6)
box(1670,151,271,227,62,8,tin)
for k,w in enumerate([148,185,152,102]):
    box(1579+w/2,171-k*13,277,w,6,4,iron)
# Ceramic terminals, contactors and the blackened fuse socket.
for i in range(8):
    x=1505+61*i
    box(x,58,139,45,52,141,wax if i<4 else seal)
    box(x,28,142,33,10,107,oxide if i<4 else copper)
    arc([(x,63,82),(x,26,23),(x,37,-160)],8,black,width=X)
for x in [282,642,1016]:
    box(x,58,0,303,60,358,iron)
    for dz in [-100,0,100]:
        arc([(x-136,38,dz),(x+136,38,dz)],31,seal,width=Z)
        for dx in [-111,-76,76,111]:
            arc([(x+dx-8,38,dz),(x+dx+8,38,dz)],34,copper,width=Z)
bake('Junction')

# The hinge stays at the origin. The riveted lower pan carries a rigid
# guard, a braided earth bond and two metal eyes for the safety sling.
box(990,-38,0,2012,85,524,steel)
box(980,-83,0,1957,17,506,iron)
for z in [-222,222]:
    box(966,-91,z,1921,30,32,tin)
box(990,-47,261,1960,83,11,seal)
box(990,-76,269,1962,11,15,tin)
tape(1587,-39,269,662,55,9)
for x in range(123,1930,294):
    box(x,-47,0,36,102,536,iron)
    screw(x,-47,271)
    box(x,-98,0,32,14,490,tin)
for i in range(4):
    z=-264+136*i
    arc([(0,0,z),(0,0,z+126)],43,steel,width=X,sides=12)
arc([(0,0,-302),(0,0,302)],28,seal,sides=12)
for z in [-241,241]:
    box(1780,-13,z,73,87,40,iron)
    arc([(1780,0,z-32),(1780,0,z+32)],23,gold,width=X,sides=8)
# Three-pin emergency supply and two dangling, heat-warped wires.
for j,c in enumerate([gold,oxide,black]):
    z=122-57*j
    arc([(1529,-26,z),(1702,24,z),(1921,32,z),(2025,17,z),(2046,-33-j*34,z),
         (2045+j*33,-103-j*49,z)],12,c,width=Z)
    arc([(2045+j*33,-103-j*49,z),(2051+j*34,-132-j*49,z)],6,copper,width=Z)
for x in [122,540,821]:
    for j in range(5):
        box(x+j*34,-45,270,15,38,9,black)
bake('Cutout')
save('ballast')

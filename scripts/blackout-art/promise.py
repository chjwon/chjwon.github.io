"""Seojin's left hand against the passenger window. Millimetres, +Z toward camera.
blender -b --factory-startup --python-exit-code 1 -P scripts/blackout-art/promise.py -- /tmp/promise.blend
"""
import sys
from pathlib import Path
from math import sin, cos, pi

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from hands import (
    X, Y, Z, V, FABRIC, GUARD, HIDE, INSET, RUBBER, STRIPE, CUFF, TRIM,
    CORDURA, SEAM, SUEDE, LEATHER, SILVER, bone, cord, sweep, sleeve,
    topstitch, panel, emit, vertices,
)

dest = Path(__file__).resolve().parents[2] / 'public/games/seoul-blackout/models/promise.glb'
root = bone("Palm07", (0, 0, 0))
sleeve(V((-22, -42, 76)), (-.42, -.56, .714), root, "Wrist07", True)
# Compressed thenar and heel on the plane of the window. The upper
# knuckles trace an arc, with a lower socket at the base of the pinky.
sweep([
    (-19, -46, 68, 36, 31),
    (-15, -33, 56, 34, 30),
    (-12, -24, 43, 33, 27),
    (-9, -15, 34, 34, 25),
    (-6, -8, 27, 36, 24),
    (-4, 0, 24, 37, 23),
    (-3, 12, 22, 41, 21),
    (-3, 18, 21, 43, 21),
    (-3, 29, 20, 46, 19),
    (-4, 42, 20, 48, 18),
    (-3, 55, 19, 48, 16),
    (-3, 72, 16, 47, 15),
    (-1, 82, 15, 46, 14),
    (2, 91, 14, 41, 13),
    (4, 98, 13, 30, 11),
    (8, 101, 13, 22, 8),
], X, lambda i, t: LEATHER if sin(t) > 0 else CORDURA, FABRIC, root, 26, .75,
    warp=lambda p, r, axis, i, t: V((p.x+r.x,p.y+r.y+(.163*r.x if i>10 else 0),max(.35,p.z+r.z))),
    shade=lambda i, t: .72 if i in [2, 5, 6, 13] else 1)

# Raised piping, armour cradle, impact knuckles and a reflective service tab.
for s in (-1,1):
    seam = [(s*kn + x, y, z) for x,y,z,kn in [
        (-11,-19,59,14),(-4,0,45,22),(-3,22,39,32),(-3,53,33,36),(-3,65,31,38)]]
    cord(seam,1.31,TRIM,root)
    topstitch([(x-s*2.6,y,z+.58) for x,y,z in seam],root,4.3,.45)
panel((-3,42,36),X,(0,.21,1),(58,37,2.1),CUFF,root,HIDE,5)
for j in range(4):
    panel((-3,32+6.5*j,40.6-1.39*j),X,(0,.21,1),(45+j,3.5,1.6),TRIM,root,FABRIC,1.5)
for x in [-23,14]:
    panel((x,14,44),X,(0,.25,1),(12,6.5,1.4),STRIPE,root,radius=1.1)
panel((-3,15,44.8),X,(0,.25,1),(17,7,1.3),SILVER,root,radius=1)
panel((-1,78,29),(1,.135,0),(0,.15,1),(89,30,3),TRIM,root,HIDE,7)
for k in range(4):
    x=-34+22*k
    y=72+(.149*(x+34))
    panel((x,y,32),X,(.007*x,.12,1),(21,24,4),RUBBER,root,radius=6)
    panel((x,y,35),X,(.007*x,.1,1),(17,20,3.6),CUFF,root,radius=5)
    for j in range(3):
        panel((x,y-4+4*j,38.5-j*.4),X,(.007*x,.1,1),(11,1.1,.54),INSET,root,radius=.42)

# Three flexion joints per finger. The fingertip and heel pads are pressed
# into the same tangent plane, with tendons and seams on the dorsal side.
digits=[
    ('Index', (31,95), (52,184), 11.8),
    ('Middle',(9,96), (13,196),12.1),
    ('Ring',(-14,92),(-22,184),11.65),
    ('Little',(-35,82),(-55,158),10.3),
    ('Thumb',(26,25),(88,107),14.35)
]
for label,(x0,y0),(x1,y1),r in digits:
    thumb = label=='Thumb'
    delta=V((x1-x0,y1-y0,0))
    axis=V((delta.y,-delta.x,0)).normalized()
    def center(f):
        curve = 6.0*sin(f*pi) if thumb else 1.8*sin(f*pi)
        return V((x0,y0,0))+delta*f+axis*curve+Z*(r*(1.035-f*.25)+(3.4 if thumb else 2.1)*(1-f))
    mcp=bone(label,center(0),root)
    pip=bone(label+'Mid',center(.42),mcp)
    dip=bone(label+'Tip',center(.725),pip)
    rows=[(-.18,1.11),(-.062,1.07),(0,1.04),(.055,1),(.13,.94),(.27,.91),(.315,.94),(.342,.86),(.363,.91),(.389,.86),(.42,.91),(.46,.92),(.49,.87),(.55,.86),(.65,.845),(.684,.78),(.72,.836),(.76,.824),(.79,.81),(.84,.82),(.897,.8),(.937,.72),(.98,.47),(.999,.24),(1,.09)]
    def influence(i,angle):
        f=rows[i][0]
        for pivot,prev,j in [(0,root,mcp),(.42,mcp,pip),(.725,pip,dip)]:
            if f < pivot-.095: return prev
            if f < pivot+.095:
                v=(f-pivot+.095)/.19
                return {prev:1-v,j:v}
        return dip
    def fabric(i,t):
        if i>20 or (i>16 and sin(t)>.13): return TRIM
        if i in [7,9,15]: return (45,44,40)
        if sin(t)>.19: return LEATHER
        return SUEDE
    def surface(p,rad,ax,i,t):
        v=p+rad
        v.z=max(.15,v.z)
        return v
    sweep([(*center(f),size*r,size*r*1.042) for f,size in rows],axis,fabric,HIDE,influence,14,.78,surface)
    for i,(lo,hi,j) in enumerate([(.07,.29,mcp),(.49,.65,pip),(.79,.905,dip)]):
        a,b=center(lo),center(hi)
        z=r*(.944-.11*i)
        panel((a+b)/2+Z*z,axis,(0,.069,1),(r*1.51,(b-a).length,1.7),RUBBER,j,radius=3.1)
        if i==0:
            for k in (-1,0,1):
                panel((a+b)/2+Z*(z+1.8)+(b-a)*(.242*k),axis,Z,(r*1.12,1.56,.75),TRIM,j,radius=.7)
        for s in [-1,1]:
            shift=axis*(r*(.835-.093*i)*s)+Z*(z*.53)
            cord([a+shift,b+shift],.71,CUFF,j)
            topstitch([a+shift+Z,b+shift+Z],j,4.5,.39,SEAM)
# Reinforced thumb saddle stretches across the web, with a rolled
# goatskin edge against the weave. Flex follows the first thumb joint.
saddle = {root: .69, "Thumb": .31}
sweep([
    (21, 13, 21, 19, 13),
    (32, 28, 17, 20, 15),
    (41, 39, 16, 22, 14),
    (47, 52, 14, 22, 13),
    (50, 62, 14, 19, 11),
    (51, 68, 14, 16, 9),
    (52, 73, 14, 11, 7),
    (53, 77, 14, 8, 4),
    (52, 82, 14, 3, 2),
], X, LEATHER, HIDE, saddle, 16, .91)
seam = [(29,15,39),(35,26,34),(40,38,32),(44,49,29),(49,61,26),(54,71,22),(61,77,21)]
cord(seam,1.5,TRIM,saddle,7)
topstitch([(x+2.7,y,z+.19) for x,y,z in seam],saddle,3.9,.46)
# High-visibility twin chevrons are stitched to a fabric backing.
for k in range(2):
    for direction in (-1,1):
        n = V((0,.21,1)).normalized()
        axis=V((1,-.6*direction,.126*direction))
        panel((-3+direction*5,40+7*k,40.8-1.5*k),axis,n,(12.5,2.6,1.03),
              STRIPE if k else SILVER,root,radius=.43)
# No glove vertex may be on the other side of the window at contact.
assert min(-v[1] for v in vertices) > -1, min(-v[1] for v in vertices)
emit(dest,"Promise","SignalGlove")
if '--' in sys.argv:
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene.unit_settings.scale_length=.001
    rig=bpy.data.objects['Promise']
    scene.frame_start,scene.frame_end=1,72
    for i,(label,*_) in enumerate(digits):
        for k,name in enumerate((label,label+"Mid",label+"Tip")):
            finger=rig.pose.bones[name]
            finger.rotation_mode='XYZ'
            for frame,f in [(1,1),(19+i*2,.54),(33+i*2,0),(58,0),(72,.26)]:
                finger.rotation_euler[0]=-f*[.18,.37,.24][k]
                finger.keyframe_insert(data_path='rotation_euler',frame=frame)
    scene.frame_set(49)
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1])),compress=True)

"""Seojin's rail-service radio. +Z is the glass normal. Coordinates in mm.
The back of the saddle follows the radius of the left jacket sleeve.
CONVOY_BLEND can point at a directory for the editable inspection scene.
"""
import sys
from pathlib import Path
from math import cos, sin, pi, tau

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from convoy import arc, panel, face, point, X, Y, Z, finish, bake, mats, save

finish()
mats[:] = [mats[1],mats[0]]
seal, boot, key, case, rail = 0x0b1012,0x20232A,0x38434A,0x47524F,0x717976
yellow, red, nickel, linen = 0xFFAD34,0xD44322,0xADAEA3,0xCCD4BC

def plate(x,y,z,w,h,d,c,r=2,metal=0):
    panel((x,y,z),(w,h,d),c,metal,bevel=min(.23*d,.56*r),radius=r,steps=3 if r>=2 else 2)

def screw(x,y,z,r):
    for lift,rad,tone in [(0,1.28,seal),(.15,1,rail),(.4,.84,nickel),(.5,.53,boot)]:
        arc([(x,y,z-.31),(x,y,z+lift)],r*rad,tone,1,sides=6 if lift>.46 else 14)
    arc([(x,y,z+.41),(x,y,z+.55)],.19*r,rail,1,sides=6)

# Woven straps, raised edging and a double staggered line of topstitches.
for x in (-43,43):
    r=73 if x<0 else 65
    for i in range(2):
        path=[]
        for j in range(43):
            t=j*tau/42
            path.append((x,r*sin(t),-r+1+(r-1)*cos(t)))
        if i==0:
            arc(path,9.5,0x303634,shape=.31,width=X,ry=2.8)
        else:
            for side in (-1,1):
                arc([(u+side*8.5,v,w) for u,v,w in path],1.18,0x161F1D,width=X)
                for j in range(12):
                    t=(.55+.068*j)*side
                    arc([(x+side*6.6,(r+3)*sin(a),-r+1+(r+2)*cos(a)) for a in [t,t+.042*side]],.44,0x928967,sides=5)
    for s in (-1,1):
        plate(x,s*39,-6,29,13,12,boot,4)
        plate(x,s*41,0,26,7,5,case)
        arc([(x-10,s*42,2),(x+10,s*42,2)],1.5,rail,1,sides=10,width=Z)
        for a in range(5):
            plate(x+(a-2)*3.6,s*42,3.5,2.6,2.1,1,seal,.6)

# Layered gasket stack. A narrow chamfer catches the station's red key.
plate(0,0,1,139,83,20,boot,13)
plate(0,0,7,143,85,14,seal,12)
plate(0,0,11,137,81,11,case,9,1)
plate(-2,0,14,125,72,8,key,6)
plate(-3,0,16,113,66,6,rail,5,1)
plate(-3,0,17.4,111,64,5,seal,5)
plate(-3,0,19.5,104,57,2,0x0C1C21,3)
for side in (-1,1):
    for sy in (-1,1):
        x,y=side*64,sy*31
        plate(x,y,13.5,16,24,13,boot,5)
        plate(x,y,17,13,20,8,key,4)
        screw(x,y+sy*2,21,2.7)
        for j in (-1,0,1):
            plate(x+4*j,y-5*sy,21,2,4,.7,boot,.5)
    # Knurled dial axle and side switch guards.
    plate(side*70,0,8,8,40,13,seal,2)
    for i in [-1,1]:
        plate(side*73,17*i,10,6,5,15,case,2)
for x in (-34,21):
    plate(x,-35,16,23,3.7,1.2,seal,.8)
    for k in range(-3,4):
        plate(x+3*k,-35,16.8,1.69,2.8,.7,rail,.42)
for i in range(9):
    plate(-45+3*i,35,16.7,1.84,2.5,.9,yellow if i<3 else boot,.35)
# Recessed push-to-talk bar. A scalloped aluminium volume wheel sits
# between two rubber ears. The lacquer line rotates with the thumbwheel.
plate(-73,0,11,6,26,9,red)
for j in range(7):
    plate(-73.4,3.2*(j-3),15.6,5,1.5,1,yellow,.5)
arc([(68,0,8),(76,0,8)],10,rail,1,width=Y,sides=24)
for i in range(28):
    a=tau*i/28
    arc([(72,10*sin(a),8+10*cos(a)),(76,10*sin(a),8+10*cos(a))],.9,boot,width=Z,sides=6)
for i in range(9):
    plate(60,(i-4)*3.6,17,6.7,1.6,2,seal,.65)
for i in range(3):
    plate(-64,(i-1)*10,16,6.2,8.8,5,seal,2)
    plate(-64,(i-1)*10,18,4.4,6,2,yellow if i==2 else key,1)
for y in (-36,36):
    for x in (-53,45):
        screw(x,y,16.4,1.7)
for i in range(5):
    plate(-15+i*2.6,-35,16.7,1.18,3,1,linen if i<2 else case,.24)
# Cast-in calibration ticks and engraved translucent function keys.
for i in range(9):
    plate(11+i*3,35,16.73,1 if i%4 else 2,1.8 if i%4 else 3.3,1,linen if i%4==0 else rail,.24)
for y in (-10,0,10):
    plate(-64,y,19.12,2.6,.63,.56,seal if y==10 else linen,.18)
plate(-64,10,19.15,.63,2.6,.58,seal,.18)
bake('SignalCase')
save('receiver')

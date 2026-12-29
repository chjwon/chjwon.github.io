"""Breakaway road divider. Millimetres, +Y up, nominal 1700 × 1300 × 1200.
Run with CONVOY_BLEND set to an existing directory to retain the .blend.
Four clipped shields, two rails and two flat anchor shoes part at the pins.
"""
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import X, Y, Z, panel, arc, bolt, bake, save, finish, mats, face, point

finish()
# A single weathered surface for the instanced assemblies.
mats[:] = [mats[1]]
black, trim, cold = 0x161D23, 0x37404A, 0x9098A0
amber, orange, rust = 0xFFB339, 0xE95923, 0x9A3214
white, red = 0xF8F4DE, 0xEC3722

for s in [-1, 1]:
    x = 690 * s
    panel((x, 36, 0), (304, 72, 1197), black, normal=Y, radius=59, bevel=12, steps=4)
    panel((x, 81, 0), (268, 25, 1083), trim, normal=Y, radius=45, bevel=8)
    for side in [-1, 1]:
        panel((x, 96, side * 441), (170, 16, 114), cold, normal=Y, radius=14)
        arc([(x,102,side*445),(x,128,side*445)],33,cold,sides=6)
        panel((x, 39, side * 600), (165, 34, 9), white, normal=side * Z)
bake("Shoes")

# The ties buckle towards the road on release. Each has a forked end,
# captive pin, recessed reflector and its own lifting shackle.
for j, y in enumerate([153, 1218]):
    panel((0, y, 0), (1690, 133, 1045), rust, normal=Y, bevel=32, radius=72, steps=4)
    panel((0, y+3, 0), (1692, 84, 1100), orange, normal=Y, bevel=12, radius=57, steps=4)
    for s in [-1, 1]:
        n = Z * s
        for x in [-680, 680]:
            panel((x,y,550*s), (205,65,11), black, normal=n)
            panel((x,y,557*s), (165,41,8), red, normal=n)
            for dx in [-40,0,40]:
                panel((x+dx,y+5,s*562), (32,26,5), amber, normal=n)
        for dx in [-742,742]:
            arc([(dx,y+64,0),(dx,y+78,0)],46,cold,sides=6)
        if j:
            x = s * 495
            panel((x, y+62, 0),(252, 15, 112), black, normal=Y, radius=17)
            arc([(x + k * 89, y+71, 0) for k in [-1, 1]], 11, cold, sides=8, width=Y)
        for x in [-232, 232]:
            panel((x,y,s*550),(295,54,14), trim, normal=n)
            for r in [-1,1]:
                bolt((x+r*121,y,s*557),n,13)
    bake('LowerTie' if j == 0 else 'UpperTie')

for side in [-1, 1]:
    n = Z * side
    for part in [-1, 1]:
        x = 416 * part
        panel((x,683,side*444),(826,971,151),orange,normal=n,radius=52,bevel=26,steps=3)
        # Inward folds form the transverse stiffeners. They remain
        # attached to the shoulders when the top retaining pin releases.
        panel((part*769,683,side*191),(372,949,78),orange,normal=part*X,u=Z,radius=27,bevel=17)
        for a in [387,669,949]:
            panel((part*812,a,side*182),(78,96,84),rust,normal=part*X,u=Z,radius=25,bevel=12)
            bolt((part*854,a,side*182),part*X,23)
        # The inside is visible when a panel pitches forwards.
        panel((x,689,side*363),(717,748,23),rust,normal=-n,bevel=7,radius=34)
        for i in [-1,0,1]:
            panel((x+212*i,681,side*346),(45,868,47),orange,normal=-n,radius=14)
        for y in [278,1074]:
            panel((x,y,side*529),(713,121,35),rust,normal=n,radius=39,bevel=13,steps=3)
            panel((x,y+4,side*548),(642,70,15),black,normal=n,radius=24,steps=3)
            for i in [-1,1]:
                bolt((x+i*295,y+3,side*556),n,16)
            for i in range(-4,5):
                panel((x+54*i,y+3,side*560),(26,64,17),trim,normal=n,radius=3)
        panel((x,723,side*531),(775,449,53),trim,normal=n,radius=29,bevel=12,steps=3)
        panel((x,723,side*557),(744,420,10),white,normal=n,radius=20,steps=3)
        # White retroreflective chevrons cross the seam between the two halves.
        for delta in [-141, 127]:
            indices=[]
            for dx,dy in [(-171,-196),(-28,-196),(171,196),(28,196)]:
                indices.append(point((x+delta+dx*part,723+dy,side*564),orange))
            face(indices if side==part else indices[::-1],0)
        for i in [-1,1]:
            for j in [-1,1]:
                bolt((x+345*i,723+174*j,side*564),n,12)
            panel((x+165*i,416,side*522),(258,59,27),rust,normal=n,bevel=10,radius=29)
            panel((x+165*i,416,side*533),(229,30,11),black,normal=n,radius=11)
        bake(('Front' if side>0 else 'Rear')+('L' if part<0 else 'R'))
save('roadblock')

"""Rescue 07, with the rear doors open at Dongho exit 4.

The sill is at local Z=-30 mm, the floor 590 mm above the concourse.
The game mounts this assembly and the existing RampRails together at -30 m.
Set CONVOY_BLEND for an editable copy before the compressed export.
"""
from pathlib import Path
from math import sin, cos, tau, sqrt, copysign
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import arc, bake, material, panel, save, X, Y, Z, V, mats, verts, uvs
import numpy as np


def treatments():
    # Smooth, washed enamel above the belt and directional hairline marks
    # on the hardware. Keep the old rescue fleet's material names.
    rng = np.random.default_rng(7219)
    v, u = np.mgrid[:128, :128]
    grain = rng.normal(0, 1, v.shape)
    brushed = rng.normal(0, .014, (128, 1)) + .016*grain
    streaks = .017*np.cos(3*tau*u/128 + .8*np.sin(2*tau*v/128))
    streaks += .014*np.cos((u+v)*tau/128) * np.sin((u-v)*tau/64)
    for _ in range(42):
        x, y = rng.integers(0, 128, 2)
        reach = rng.integers(3, 28)
        brushed[y, (x+np.arange(reach)) % 128] -= np.sin(np.linspace(0, tau/2, reach))*.17

    # Directional, pressed lozenges in the non-slip rubber. The bevels
    # belong to the normal map so they stay under the planted soles.
    row = v // 16
    a = ((u+16*(row % 2)) % 32)-15.5
    b = (v % 16)-7.5
    rib = np.clip((6-np.abs(a)*.43-np.abs(b))*.54, 0, 1)
    mats.extend([
        material("Alloy", .71, .34, .92+brushed, brushed*.51),
        material("Lacquer", .13, .39, .92+.013*grain+streaks, grain*.006),
        material("WardLamps", .21, .26),
        material("Tread", .03, .67, .69+.23*rib+grain*.041, .23*rib+.017*grain),
    ])


treatments()
grip = 3
coal, seal, rubber = 0x0D171E, 0x1B292F, 0x28373E
steel, nickel, mica = 0x839294, 0xC6C8BE, 0x535F62
shell, ivory, bone = 0xE4E2D8, 0xF4F1DE, 0xADAFA8
red, crimson, orange, gold = 0xCF3123, 0x741910, 0xFF5621, 0xEFA932
leather, teal, slate, glass = 0x314951, 0x207075, 0x455A63, 0x132430
blue, cyan, warm = 0x287BFF, 0x66EBDF, 0xFFDEAC
sides = [-1, 1]
led = 2


def plate(p, size, color, r=8, mat=1, n=Z, u=X):
    panel(p, size, color, mat, min(r * .53, 6), r, n, u, 4 if r > 18 else 2)


def front(x, y, z, w, h, d, color, r=8, mat=1):
    plate((x, y, z), (w, h, d), color, r, mat)


def shelf(x, y, z, w, h, d, color, r=8, mat=1):
    plate((x, y, z), (w, h, d), color, r, mat, Y)


def lining(x, y, z, w, h, d, color, r=8, mat=1):
    # Face the aisle. The long dimension is measured along the wall.
    s = copysign(1, x)
    plate((x, y, z), (w, h, d), color, r, mat, -s * X, s * Z)


def screw(x, y, z, rad=6, color=nickel):
    arc([(x, y, z-3), (x, y, z+3)], rad, color, 0, 6)


# Recessed destination blinds. Actual lettering and medical insignia
# come from the hall's Korean sign atlas and stay live on a failed load.
front(0, 2666, 13, 2474, 375, 220, shell, 111)
front(0, 2661, 136, 1612, 284, 74, seal, 49)
front(0, 2661, 181, 1511, 245, 36, coal, 22)
front(0, 2661, 207, 1416, 225, 20, mica, 18, 0)
front(0, 2489, 141, 1401, 58, 57, rubber, 15)
for i in range(10):
    front((i-4.5)*132, 2488, 171, 126, 30, 11, warm, 6, led)
for s in sides:
    x = s*1125
    front(x, 1529, 19, 297, 2336, 237, shell, 94)
    front(s*991, 1546, 89, 35, 1931, 112, coal, 14)
    arc([(s*990, 856, 155), (s*892, 942, 204), (s*892, 1698, 204),
         (s*990, 1784, 155)], 19, gold, 1, 10, width=X)
    for y in [856,1784]:
        screw(s*991, y, 158, 23, steel)
    front(s*1022, 1541, 132, 23, 1842, 42, nickel, 7, 0)
    front(x, 573, 97, 286, 492, 139, rubber, 44)
    front(x, 471, 181, 224, 71, 37, steel, 19, 0)
    front(x, 1260, 144, 207, 1346, 71, seal, 61)
    front(x, 1287, 180, 163, 1216, 25, crimson, 42)
    for i in range(9):
        y = 718 + i*107
        front(x, y, 200, 144, 85, 22, red, 24)
        for j in range(3):
            front(x, y-25+j*25, 215, 129, 16, 13, 0xFF270C if i < 7 else orange, 5, led)
    front(x, 1738, 201, 139, 112, 16, mica, 24, 0)
    for j in range(4):
        front(x, 1698+j*24, 213, 118, 12, 11, ivory, 5)
    front(x, 2334, 126, 165, 218, 92, coal, 31)
    for i in range(5):
        front(x, 2262+i*36, 177, 129, 23, 19, steel, 5, 0)
    # Lens blocks physically separated by black internal baffles.
    front(s*804, 2871, -174, 812, 108, 358, rubber, 42)
    front(s*825, 2953, -159, 733, 126, 246, coal, 37)
    for i in range(6):
        front(s*(544+111*i), 2954, -17, 97, 87, 96, blue if s > 0 else 0xFF250A, 13, led)
    front(s*879, 2653, 125, 126, 72, 59, red, 31)
    front(s*879, 2652, 157, 98, 44, 16, 0xFF4423, 15, led)
    # Open leaf, weatherstrip, window rebate, demister tracks and pull.
    x = s*1760
    front(x, 1591, 38, 1001, 2134, 138, rubber, 88)
    front(x, 1593, 116, 944, 2079, 55, shell, 71)
    front(x, 1966, 155, 829, 1026, 52, seal, 79)
    front(x, 1966, 182, 791, 973, 32, steel, 67, 0)
    front(x, 1966, 203, 764, 945, 28, glass, 59, 1)
    for j in range(10):
        front(x, 1593+j*82, 220, 729, 3.3, 3.6, 0x886749, 1, 0)
    front(x, 1910, 232, 385, 385, 22, coal, 89)
    front(x, 1910, 246, 359, 359, 7, 0x253642, 73)
    front(x, 1086, 155, 945, 466, 43, red, 14)
    front(x, 1086, 195, 915, 410, 29, ivory, 7)
    front(x, 702, 151, 839, 208, 45, steel, 39, 0)
    for i in range(4):
        front(x, 642+i*39, 178, 724, 19, 11, mica, 7, 0)
    for dx in [-385, 385]:
        for y in [645, 758, 1391, 2513]:
            screw(x+dx, y, 174 if y < 800 else 145)
    front(x+s*168, 1400, 153, 338, 95, 37, coal, 29)
    front(x+s*168, 1409, 181, 289, 42, 32, nickel, 12, 0)
    for y in [731, 1525, 2130, 2521]:
        front(s*1291, y, 132, 171, 57, 49, mica, 8, 0)
        arc([(s*1274, y-61, 163), (s*1274, y+61, 163)], 23, steel, 0, 10)
    # Clamp the ends of the heating ribbon under the window seal.
    for dx in [-363, 363]:
        front(x+dx, 1962, 220, 8, 765, 6, 0x625144, 2, 0)
        front(x+dx, 1572, 223, 23, 46, 15, rubber, 5)
    # Door stay with a damper and ball joint.
    arc([(s*1207, 2528, 134), (s*1519, 2549, 181)], 16, seal, 1, 8, width=Y)
    arc([(s*1519, 2549, 181), (s*1801, 2534, 154)], 9, nickel, 0, 8, width=Y)
    screw(s*1801, 2534, 166, 18)
bake('BayDoors')


# Follow the collision profile in hall-steps.ts. All depths are measured
# along the face normal; a negative face sits below a planted shoe.
rise = 590 / 1630
up = V((0, 1, rise)).normalized()
length = sqrt(1630**2 + 590**2)
scale = length / 1630


def stamp(start, tangent):
    # True millimetre coordinates keep the same pitch at the change of slope.
    for i in range(start, len(verts)):
        x, minus_z, y = verts[i]
        uvs[i] = (x/194, tangent.dot(V((x, y, -minus_z)))/194)


def deck(x, run, w, span, depth, face, color, mat=0, r=5):
    p = V((x, run*rise, 1600-run)) + up * (face-depth/2)
    start = len(verts)
    panel(p, (w, span, depth), color, mat, 2, r, up, X, 2)
    if mat == grip:
        stamp(start, up.cross(X))


# Continuous grit seal prevents light leaking through the fold and sill.
deck(0, 815, 1490, length+12, 9, -1.65, seal, 1)
# Folding aluminium leaves. The piano hinge sits just below the pads,
# the two light rails have a dark return lip and recessed diffusers.
for i in [0, 1]:
    mid = 442 + i*770
    deck(0, mid, 1660, 765*scale, 56, -7, mica)
    for s in sides:
        deck(s*350, mid, 559, 754*scale, 10, -0.82, 0x41505A, grip, 10)
        for x in [61, 640]:
            deck(s*x, mid, 12, 746*scale, 10, 0, steel)
        deck(s*802, mid, 72, 761*scale, 93, 13, gold, 1)
        deck(s*805, mid, 21, 748*scale, 14, 19, ivory, 1)
        deck(s*765, mid, 15, 740*scale, 13, 6, coal)
        deck(s*716, mid, 55, 746*scale, 13, -2, coal)
        for j in [-1, 0, 1]:
            deck(s*716, mid+226*j, 39, 141, 6, .3, warm, led)
        for j in range(5):
            deck(s*665, mid+148*(j-2), 24, 99, 9, 0, gold, 1)
        # Replaceable transverse wear bars, with bevel on the leading edge.
        for j in range(11):
            deck(s*350, mid-340+68*j, 541, 14, 6, 0, 0x7B8990)
    deck(0, mid, 97, 742*scale, 11, -1.15, mica)
    for j in range(8):
        deck(0, mid-322+92*j, 50, 24, 3, 0, seal, 1, 12)
for s in sides:
    for run in [80, 210, 382, 630, 731, 900, 1169, 1370, 1550]:
        p = V((s*803, run*rise, 1600-run)) + 19*up
        arc([p-3*up, p+3*up], 12, seal, 0, 9)
        arc([p+2*up, p+7*up], 8, nickel, 0, 6)
    # Two clamped brackets carry the handrail sockets in crew-kit.glb.
    for z in [344, 1295]:
        deck(s*815, 1600-z, 111, 144, 51, 21, 0x6D787E)
        deck(s*815, 1600-z, 96, 99, 7, 23, rubber, 1)
    for run in [827, 1618]:
        y, z = run*rise-22, 1600-run
        arc([(s*764,y,z), (s*854,y,z)], 33, seal, 1, 12, width=Y)
        arc([(s*854,y,z), (s*865,y,z)], 24, nickel, 0, 10, width=Y)
        arc([(s*865,y,z), (s*869,y,z)], 13, mica, 0, 6, width=Y)
for i in range(17):
    x = (i-8)*89
    y, z = 827*rise-7, 1600-827-2.6
    arc([(x-43,y,z),(x+43,y,z)], 7, steel if i%2 else mica, 0, 8, width=Y)

# Slim toe plate and transition into the flat interior. Deck nosings are
# tangent to the ramp, avoiding a 50 mm overlap with the old cabin slab.
deck(0, 26, 1659, 66*scale, 8, -.88, steel)
deck(0, 33, 1644, 17, 5, 0, gold, 1)
deck(0, 1619, 1517, 22*scale, 9, 0, nickel)
for s in sides:
    front(s*864, 411, 41, 251, 206, 149, rubber, 32)
    front(s*858, 436, 117, 164, 45, 18, gold)
    shelf(s*895, 528, 127, 202, 23, 328, nickel, 9, 0)
shelf(0, 578, -87, 1450, 21, 114, mica, 3, 0)
for i in range(4):
    shelf(0, 587, -46-27*i, 1410, 6, 21, gold if i==1 else nickel, 2, 1 if i==1 else 0)
bake('FoldingDeck')


# Crew entrance. Seat fittings, oxygen wall and lockers stay outside the
# 1.42 m aisle. The full floor length continues behind the driver screen.
shelf(0, 464, -3425, 2480, 248, 6790, rubber, 16)
shelf(0, 2782, -3400, 2490, 235, 6840, shell, 91)
front(0, 1593, -6643, 2331, 2213, 123, slate, 71)
front(0, 1663, -6523, 1241, 1929, 138, seal, 83)
front(0, 1636, -6451, 1103, 1831, 38, bone, 66)
front(0, 2064, -6411, 977, 723, 63, seal, 52)
front(0, 2064, -6373, 898, 660, 29, glass, 46, 0)
front(0, 2239, -6357, 774, 27, 9, cyan, 6, led)
front(0, 1352, -6416, 396, 391, 67, teal, 59)
for w,h in [(267,83), (83,267)]:
    front(0, 1352, -6378, w,h,15, ivory, 9)
for i in range(7):
    start = len(verts)
    shelf(0, 584, -589-i*890, 1301, 12, 888, 0x566369, 5, grip)
    stamp(start, -Z)
    shelf(0, 2642, -549-i*904, 2267, 44, 886, bone, 31)
    shelf(0, 2611, -435-i*904, 275, 46, 379, rubber, 23)
    for j in range(5):
        shelf(0, 2586, -544-i*904+j*53, 243, 11, 29, mica, 6, 0)
for s in sides:
    x = s*1192
    lining(x, 1587, -3450, 6762, 2287, 135, shell, 61)
    lining(s*1264, 1160, -3450, 6660, 371, 31, red, 14)
    lining(s*1121, 2052, -3415, 6409, 757, 79, seal, 48)
    lining(s*1106, 1479, -3480, 6409, 117, 64, steel, 14, 0)
    lining(s*1062, 1479, -3468, 6331, 26, 32, coal)
    # Lighting troughs and continuous handholds, with hangers clamped
    # to transverse roof ribs. A pair of kick lights under each seat.
    shelf(s*531, 2602, -3491, 218, 83, 6279, seal, 28)
    arc([(s*737, 2378, -616), (s*737, 2378, -6215)], 23, nickel, 0, 12)
    for i in range(6):
        z = -837-i*1017
        shelf(s*531, 2549, z, 137, 47, 972, warm, 18, led)
        shelf(s*642, 2583, z, 18, 37, 995, steel, 5, 0)
        shelf(s*664, 586, z, 19, 8, 981, gold, 1)
        lining(s*1081, 2092, z, 922, 609, 41, glass, 59, 0)
        lining(s*1056, 2099, z, 863, 53, 22, 0x384B4C, 6, 0)
        lining(s*1088, 2031, z+491, 53, 1265, 70, ivory, 15)
        arc([(s*737, 2362, z), (s*737, 2667, z)], 19, nickel, 0, 8)
        arc([(s*737, 2362, z), (s*737, 2449, z)], 28, teal, 1, 9)
        shelf(s*936, 769, z, 375, 352, 1012, coal, 17)
        for j in range(2):
            lining(s*745, 691, z+283*(2*j-1), 113, 41, 27, cyan, 7, led)
            shelf(s*932, 963, z+251*(2*j-1), 421, 144, 488, leather, 58)
            lining(s*1069, 1213, z+251*(2*j-1), 468, 483, 116, teal, 51)
            lining(s*999, 1248, z+251*(2*j-1), 419, 321, 57, leather, 49)
            # Retractors, safety webbing and red buckle tongues.
            lining(s*965, 1232, z+251*(2*j-1)+123, 51, 433, 29, seal, 8)
            shelf(s*864, 1053, z+251*(2*j-1)+123, 203, 46, 48, seal, 9)
            shelf(s*794, 1057, z+251*(2*j-1)+123, 55, 56, 52, red, 9)
    for z in [-1221, -5118]:
        arc([(s*1035, 446, z), (s*1310, 446, z)], 442, coal, 1, 24, width=Y)
        arc([(s*1286, 446, z), (s*1323, 446, z)], 245, steel, 0, 16, width=Y)
    # A split row of glazed ceiling cabinets. Visible at the reverse
    # angle in the last shot, behind the medic's shoulders.
    for i in range(5):
        z = -901-i*1220
        lining(s*989, 2437, z, 1193, 358, 307, slate, 23)
        lining(s*831, 2437, z, 1141, 305, 39, ivory, 29)
        lining(s*805, 2444, z, 970, 169, 31, teal, 21)
        lining(s*779, 2401, z, 246, 26, 34, nickel, 5, 0)
        for j in [-1, 1]:
            lining(s*766, 2401, z+j*114, 28, 63, 31, seal)
    # Hinged rail anchor plates and yellow grab poles.
    front(s*971, 2234, -363, 232, 113, 76, seal, 22)
    arc([(s*961, 2447, -341), (s*855, 2215, -341), (s*855, 751, -341),
         (s*1044, 671, -341)], 25, gold, 1, 10, width=Z)
    for y in [751, 2193]:
        arc([(s*855, y-48, -341), (s*855, y+48, -341)], 33, steel, 0, 10)
# The neighbouring crew-kit supplies cylinders and a red trauma bag.
# Keep their gauges and access flaps visible from inside the doorway.
front(922, 1818, -419, 333, 299, 93, mica, 29)
front(922, 1818, -364, 311, 280, 35, seal, 22)
front(922, 1851, -342, 260, 174, 19, glass, 8)
for i in range(2):
    y = 1821+65*i
    arc([(810+x, y+h, -326) for x,h in [(0,0),(41,0),(54,7),(68,-20),(74,34),(91,-8),
       (102,3),(112,0),(159,0),(165,7),(183,-18),(190,24),(197,0),(224,0)]],
        3, cyan if i else gold, led, 4, width=Z)
for i in range(6):
    screw(814+i*41, 1723, -336, 11, steel)
front(796, 1748, -338, 23, 11, 16, cyan, 4, led)
bake('CareCabin')
# Screened transfer bay behind the roller shutter. Keep equipment out of
# the passenger lanes. The broken paint marks where the ramp must unfold.
for s in sides:
    shelf(s*1780, 1, -925, 92, 4, 9480, bone, 2)
    shelf(s*1570, 1, -2930, 65, 4, 5100, gold, 2)
    shelf(s*1059, 1, 881, 63, 4, 1890, gold, 2)
    shelf(s*1422, 1, 1867, 781, 4, 63, gold, 2)
    for j in range(8):
        plate((s*1388, 2, 85+226*j), (375, 4, 78), gold, 2, 1, Y, V((s, 0, 0.76)).normalized())
    # Protective bollards with two broad reflective tape bands.
    for z in [-3720, -1960, -200, 1560]:
        x = s*3215
        shelf(x, 37, z, 351, 74, 253, rubber, 19)
        arc([(x, 39, z), (x, 844, z)], 75, gold, 1, 10)
        for y in [177, 650]:
            arc([(x, y, z), (x, y+118, z)], 77, coal, 1, 10)
        arc([(x, 809, z), (x, 852, z)], 79, nickel, 0, 10)
        front(x, 753, z+81, 53, 57, 7, orange, 4)
    # Ventilated storage and service ducts, carried on overhead trapezes.
    for z in [-5080, -2050, 990, 3820]:
        lining(s*5765, 1478, z, 1700, 2785, 435, 0x46535F, 66)
        for dx in [-404, 404]:
            lining(s*5512, 1492, z+dx, 778, 2451, 92, steel, 22)
            lining(s*5459, 1507, z+dx, 710, 2278, 34, 0x31404A, 13)
            for k in range(5):
                lining(s*5431, 2366-k*64, z+dx, 520, 33, 29, coal, 5)
            lining(s*5415, 1437, z+dx*.4, 67, 273, 60, nickel, 9, 0)
    lining(s*5253, 748, -1107, 11620, 211, 123, crimson if s < 0 else teal, 16)
    lining(s*5249, 572, -1107, 11620, 84, 133, rubber, 9)
    for j,c in enumerate([0x864039, steel, coal]):
        x=s*(2610+j*214)
        arc([(x,3211,-6350),(x,3211,4550)], 90-12*j, c, 1, 8, width=Y)
        for z in [-4866, -1980, 480, 3170]:
            arc([(x,3211,z),(x,3211,z+91)], 104-12*j, mica, 0, 8, width=Y)
            if j == 0:
                front(s*2809,3074,z+47, 829, 64, 108, steel, 11, 0)
                for edge in [-1, 1]:
                    front(s*2809+368*edge, 3265, z+48, 37, 390, 43, steel, 4, 0)

# Stretcher supplies in the ready bay, with stacked embossed lids,
# swing catches and green straps. The adjacent bay remains clear.
for j in range(3):
    x, y = 4292-58*j, 258+j*483
    front(x, y, -1272, 1252, 470, 926, seal, 64)
    front(x, y, -1211, 1217, 416, 853, 0x395250, 36)
    front(x, y+86, -1200, 1245, 29, 875, coal, 6)
    for d in [-1, 1]:
        front(x+419*d, y+31, -780, 76, 201, 33, steel, 16, 0)
        front(x+419*d, y+79, -757, 54, 62, 31, rubber, 9)
        front(x+306*d, y, -1215, 53, 483, 894, 0x518472, 17)
    for w,h in [(172,57),(57,172)]:
        front(x, y-48, -771, w, h, 14 if w > h else 17, bone, 4)
# A spare collapsible stretcher rests in the left bay. All four casters
# stay behind the bollards. Two independent straps hold the rolled pad.
cx, cz = -4050, -4490
shelf(cx, 1, cz, 1892, 4, 768, seal, 12)
for dx in [-757,757]:
    shelf(cx+dx, 4, cz, 112, 6, 736, coal, 12)
for s in sides:
    z = cz+s*274
    for edge in sides:
        x = cx+edge*757
        arc([(x, 104, z-26), (x, 104, z+26)], 97, coal, 1, 14)
        arc([(x, 104, z-31), (x, 104, z+31)], 58, steel, 0, 12)
        arc([(x, 104, z-39), (x, 104, z+39)], 24, seal, 0, 8)
        front(x, 183, z, 72, 153, 80, mica, 12, 0)
        arc([(x, 216, z), (cx-edge*658, 763, z)], 28, nickel, 0, 8, width=Z)
    screw(cx, 507, z+32, 47, steel)
    for y in [233, 767]:
        front(cx, y, z, 1731, 61, 59, seal, 14)
    # Curved retaining rails wrap around the flanks of the bed.
    arc([(cx+dx, y, z) for dx,y in [(-419,767),(-419,1020),(-371,1068),
        (371,1068),(419,1020),(419,767)]], 19, nickel, 0, 8, width=Z)
    front(cx, 975, z, 772, 76, 51, gold, 16)
shelf(cx, 798, cz, 1930, 65, 593, seal, 47)
shelf(cx, 874, cz, 1822, 112, 515, 0xBB4227, 63)
for s in sides:
    shelf(cx+576*s, 877, cz, 53, 134, 532, coal, 8)
    front(cx+576*s, 884, cz+279, 71, 39, 23, nickel, 6, 0)
shelf(cx-707, 960, cz, 299, 62, 436, bone, 51)

bake('Dock')


def export_deck():
    # The rib-to-rubber step is smaller than a default shared exponent
    # position quantum. Keep the extra precision local to this export.
    try:
        from io_scene_gltf2.io.exp import meshopt
        bits = meshopt.EXP_FILTER_BITS
    except (ImportError, AttributeError):
        import warnings
        warnings.warn("Check the rib clearances after encoding with this version of Blender.")
        save('boarding')
        return
    try:
        meshopt.EXP_FILTER_BITS = max(bits, 15)
        save('boarding')
    finally:
        meshopt.EXP_FILTER_BITS = bits


export_deck()

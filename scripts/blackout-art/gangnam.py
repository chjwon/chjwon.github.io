"""Street 4. Run Blender in background with -P scripts/blackout-art/gangnam.py.
Set CONVOY_BLEND to save the source art. The wheel and illuminated taxi sign
are reusable instances. Y up in millimetres, bonnet towards -Z.
"""
from pathlib import Path
import sys
from math import sin, cos, pi, tau
from random import Random

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from convoy import X, Y, Z, V, panel, point, face, arc, skin, bake, save, mats, material

for name, metal, rough in (("Steel", .61, .31), ("BodyColour", .24, .21),
                           ("RunningLights", .19, .25), ("SafetyGlass", .18, .12)):
    mats.append(material(name, metal, rough))
paint, lens, glass = 1, 2, 3
body, coal, black, rubber = 0xeceeea, 0x31353a, 0x111721, 0x20232a
metal, zinc, silver, chrome = 0x505862, 0x81929e, 0xb9c5ca, 0xe9ebed
red, rust, ice = 0xe32413, 0x48322d, 0xcdefff
random = Random(14)


def sheet(rows, mat, reverse=False):
    for a, b in zip(rows, rows[1:]):
        for i in range(len(a) - 1):
            ids = [a[i], a[i+1], b[i+1], b[i]]
            face(ids[::-1] if reverse else ids, mat)


def end(x, y, z, w, h, d, c, r=12, m=0, slope=0):
    sign = 1 if z > 0 else -1
    n = V((slope, 0, sign)).normalized()
    panel((x,y,z), (w,h,d), c, m, min(d*.28, r*.75), r, n, Y.cross(n))


def side(s, x,y,z, w,h,d, c,r=9,m=0):
    panel((x*s,y,z), (d,h,w), c, m, min(w*.28,r*.74), r, X*s, -Z*s)


def wheel():
    # Rounded tread, groove, raised sidewall and recessed rotor.
    profile = [(-120,0,black), (-120,298,rubber), (-96,338,rubber),
               (-75,347,black), (-11,350,rubber), (0,343,black), (9,350,rubber),
               (54,349,rubber), (73,344,black), (82,331,rubber), (91,314,coal),
               (98,277,rubber), (95,259,black), (92,245,rubber), (89,236,zinc),
               (93,232,silver), (93,221,zinc), (71,216,metal), (27,211,black),
               (28,199,black), (33,187,metal), (34,110,metal), (34,0,black)]
    rows = []
    for x,r,c in profile:
        row = [point((x,r*cos(i*tau/20),r*sin(i*tau/20)),c) for i in range(20)]
        rows.append(row + [row[0]])
    skin(rows,0,False)
    arc([(40,0,0),(104,0,0)],69,zinc,0,12,width=Y)
    arc([(104,0,0),(112,0,0)],39,black,0,12,width=Y)
    arc([(112,0,0),(114,0,0)],24,chrome,0,6,width=Y)
    for j in range(5):
        a=j*tau/5
        up=Y*cos(a)+Z*sin(a)
        tilt=X.cross(up)
        for s in (-1,1):
            p = up*59 + tilt*(s*14)
            q = up*219 + tilt*(s*49+11)
            arc([p+X*73,q+X*81],13,zinc,0,6,.65,X,23)
            arc([p+X*86,q+X*94],4,silver,0,4,.54,X,14)
        arc([up*53+X*102,up*53+X*108],10,coal,0,6,width=Y)
    bake("SedanWheel")


def shell(fire):
    # Two arched cutouts in each quarter. The lower body turns in beneath
    # the sills, flaring around each tyre. The old car has a buckled apron.
    zlist = [-2235,-2145,-1950]
    for axle in (-1410,1410):
        zlist.extend(axle+dz for dz in [-450,-408,-380,-335,-270,-168,0,168,270,335,380,408,450])
        if axle < 0:
            zlist.extend([-816,-608,-170,30,109,560,880])
    zlist.extend([1960,2145,2235])
    for s in (-1,1):
        rows = []
        arches = [[],[]]
        for z in zlist:
            wheel = abs(abs(z)-1410)
            arch = wheel <= 408
            a = max(0,1-(wheel/408)**2)**.5
            low = 350+396*a if arch else 207
            w = 950 - .00016*max(0,abs(z)-1450)**2 + 23*a
            top = 940+z*.028-.000082*max(0,abs(z)-1550)**2
            if fire and z < -1300:
                top += 58*sin(z*.018+s)+42*s
            y = min(top-100,low+133)
            shape = [(w-162,low+7,0x3e4549), (w-17,low-3,0x939497),
                     (w+2,low+23,0xdddddd),(w+5,y,body),(w+1,top-97,body),
                     (w+1,top-70,0xfffefc),(w-16,top-36,body),(w-56,top,body),
                     (831,top+2,body)]
            rows.append([point((s*x,h,z),c) for x,h,c in shape])
            if arch or wheel==450:
                arches[int(z>0)].append((s*(w+2),low+4,z))
        sheet(rows,paint,s<0)
        for path in arches:
            arc(path,14,coal,0,5)
        for t in (-1,1):
            side(s,765,456,1410*t,36,624,878,black,132)
        side(s,925,206,0,69,86,1960,coal,29)
        side(s,959,245,0,20,25,1870,zinc)
        # Stamped shut lines follow the door skins, interrupted by the arch.
        for z,bottom in [(-925,218),(99,218),(1105,702)]:
            arc([(s*x,h,z+dz) for x,h,dz in [(959,bottom,0),(962,813,0),
                 (957,865,4),(934,903+z*.028,10),(887,942+z*.028,12)]],5,black,0,4)
        for z in (-59,908):
            side(s,955,796+z*.029,z,14,48,211,metal,19)
            side(s,968,807+z*.029,z,30,31,162,silver,11)
        arc([(s*957,821,-847),(s*957,867,872)],5,silver,0,4)
        if not fire or s<0:
            arc([(s*862,958,-848),(s*991,997,-841)],32,black,0,6,width=Y)
            side(s,983,1022,-824,158,119,188,black,50)
            side(s,986,1045,-838,170,78,199,body,35,paint)
            side(s,1069,1018,-862,7,15,110,chrome)
    panel((0,277,0),(1550,165,4226),black,0,28,143,Y)
    # Hatch, waistline and roof are continuous across the car. Each station
    # in the longitudinal loft also fixes the top edge of the side glass.
    profile = [(-1256,913),(-1150,983),(-865,1196),(-571,1398),(-454,1455),
               (-282,1497),(-74,1510),(439,1507),(697,1471),(880,1403),
               (1112,1258),(1502,1002),(1611,984)]
    def sidepoint(s,z,y,deep=0):
        return (s*(904-(y-912)*.32+deep),y,z)
    roof=[]
    for i,(z,y) in enumerate(profile):
        strip=[]
        for k in [-1,-.872,-.8,-.55,-.22,0,.24,.55,.8,.872,1]:
            x=sidepoint(1,z,y)[0]
            crown=(1-k*k)*(52 if i in (0,12) else 39)
            dent=0
            if fire and 4<=i<=8:
                dent=142*max(0,1-abs(k-.32))*sin((i-4)*pi/4)
            strip.append(point((x*k,y+crown-dent,z),(body if abs(k)>.8 else 0xcfe0eb)))
        roof.append(strip)
    for i, (a,b) in enumerate(zip(roof,roof[1:])):
        for j in range(len(a)-1):
            face([a[j],b[j],b[j+1],a[j+1]],glass if (i<4 or 8<i<11) and 1<=j<=8 else paint)
    for s in (-1,1):
        rows = []
        for z,y in profile:
            low=939+z*.028
            rows.append([point(sidepoint(s,z,h),c) for h,c in
                     [(low-17,0x424f57),(low+12,0x536771),(max(low+16,y-10),0x183d55),(y,0x596775)]])
        sheet(rows,glass,s<0)
        arc([sidepoint(s,z,y,4) for z,y in profile],24,body,paint,6)
        arc([sidepoint(s,z,y-25,5) for z,y in profile[1:-1]],11,black,0,5)
        arc([sidepoint(s,z,945+z*.028,6) for z in (-1256,0,1600)],13,zinc,0,6)
        for z0,y0,z1,y1,r,c in [(102,933,240,1513,59,black),(1129,970,915,1373,17,coal),
                                  (1405,968,1044,1295,74,body),(-1125,903,-516,1408,27,body)]:
            arc([sidepoint(s,z0,y0,1),sidepoint(s,z1,y1,1)],17,c,paint if c==body else 0,8,.45,X,r)
        arc([sidepoint(s,z,y,6) for z,y in profile[5:9]],7,zinc,0,5)
    # Curved bonnet and boot. The folded bonnet leaves the engine visible.
    for t in (-1,1):
        rows=[]
        start = 1242 if t<0 else 1500
        for i in range(6):
            z=t*(start+(2228-start)*i/5)
            pts=[]
            for j in range(-4,5):
                u=j/4
                w=902-.00016*max(0,abs(z)-1450)**2
                h=941+z*.028-.000082*max(0,abs(z)-1550)**2+65*(1-u*u)
                if fire and t<0:
                    h+=[0,52,166,302,342,169][i]+i*(15*sin(j*1.4+i*.31)+12*u)
                    pz=z+312*(i/5)**2+27*sin(i+j)
                else:
                    pz=z
                    if t<0:
                        h-=min(1,i/5)**3*40*(1-u*u)
                pts.append(point((u*w,h,pz),body if abs(j)!=3 else 0xc4c8cc))
            rows.append(pts)
        sheet(rows,paint,t>0)
        if fire and t<0:
            # The bonnet has folded above the radiator. A rolled hem and
            # two exposed ribs make the separated edge read as steel.
            for rib in (-1,1):
                arc([(rib*321,932,-1258),(rib*335,995,-1463),(rib*348,1144,-1663),
                     (rib*340,1191,-1820),(rib*312,932,-1908)],17,metal,0,5)
            arc([(j*191,1001+51*sin(1.4*j+1.55)+14*j,-1923+27*sin(5+j))
                 for j in range(-4,5)],13,coal,0,5,width=Y)
    for x in (-360,355):
        arc([(x-215,931,-1253),(x-84,975,-1211),(x+142,1011,-1166)],11,black,0,5,width=Y)
        arc([(x-270,972,-1172),(x,1001,-1167),(x+265,990,-1161)],9,rubber,0,5,width=Y)
    end(0,518,2173,1751,633,222,body,110,paint)
    end(0,835,2209,1630,208,125,body,67,paint)
    end(0,248,2234,1648,173,135,coal,58)
    end(0,394,2279,1528,21,18,chrome)
    end(0,757,2282,1624,143,51,0x481722,49)
    end(0,782,2310,1528,21,6,red,9,lens)
    end(0,769,2317,127,57,11,zinc)
    end(0,772,2325,94,23,9,coal)
    end(0,534,2284,578,162,36,black)
    end(0,951,2169,1638,41,127,body,18,paint)
    end(0,976,2157,1550,22,131,metal)
    for s in (-1,1):
        for k in range(5):
            end(s*(450+k*67),731,2311,43,42+k*4,8,red,9,lens)
        end(s*665,345,2283,241,47,23,0x99222b)
        end(s*628,233,2304,272,95,32,zinc,32)
        end(s*628,233,2323,234,67,11,black,22)
    # Lower grille and split running lamps. Removed lights reveal a heat
    # exchanger, split wiring looms and accessory drive on the burned car.
    if fire:
        end(0,348,-2091,1637,305,141,coal,38)
        end(-88,531,-2074,1302,518,111,black)
        for k in range(12):
            end(-89,350+36*k,-2132,1182,14,21,zinc if k%3 else metal,4)
        for j in (-1,1):
            arc([(j*568,307,-2184),(j*551,608,-2144),(j*532,769,-2150)],33,rust,0,7)
            arc([(j*773,417,-2172),(j*730,309,-2281),(j*477,243,-2320),
                 (j*361,122,-2226),(j*255,181,-2139)],14,black,0,5)
            arc([(j*763,724,-1900),(j*678,863,-1833),(j*403,874,-1805),
                 (j*354,704,-1882)],37,coal,0,6)
            end(j*713,654,-2142,218,123,162,metal)
        arc([(-867,387,-2208),(-432,376,-2220),(238,277,-2201),(816,123,-2219)],
            67,zinc,0,6,.42,Y)
        for i in range(4):
            arc([(-283+i*136,637,-2067),(-261+i*134,822,-2006),(-259+i*124,823,-1920)],
                52,rust,0,8)
        damage()
    else:
        end(0,488,-2196,1733,565,147,body,94,paint)
        end(0,807,-2196,1581,98,122,body,31,paint)
        end(0,823,-2236,1492,15,63,coal,5)
        end(0,202,-2242,1598,28,129,metal)
        end(0,215,-2270,977,21,89,black)
        end(0,232,-2234,1688,69,134,coal)
        end(0,503,-2262,1109,440,74,zinc,108)
        end(0,503,-2288,1064,396,34,black,84)
        for j in range(8):
            end(0,342+45*j,-2307,982-abs(j-3)*26,13,8,metal,4)
        end(0,553,-2317,558,143,16,coal)
        end(0,712,-2305,182,92,25,chrome,44)
        end(0,715,-2322,147,51,14,black,24)
        end(0,714,-2333,98,12,10,chrome)
        for s in (-1,1):
            x=s*643
            end(x,733,-2241,459,147,87,black,55,0,s*.265)
            end(x,802,-2262,416,15,56,zinc,55,0,s*.19)
            for k in (-1,1):
                xx=x+s*k*86
                arc([(xx,730,-2265),(xx,730,-2299+k*12)],53,zinc,0,12)
                arc([(xx,730,-2297+k*12),(xx,730,-2307+k*12)],39,ice,lens,12)
            end(x,783,-2297,412,26,17,ice,12,lens,s*.173)
            end(x+s*172,746,-2267,27,83,24,ice,9,lens,s*.173)
            arc([(s*829,706,-2194),(s*863,711,-2172),(s*924,746,-1924)],14,0xf18426,0,6)
            end(x+s*165,684,-2288,78,17,13,0xf8a33b)
            end(701*s,397,-2260,249,167,45,coal,57)
            end(701*s,366,-2287,178,21,11,chrome)
            end(701*s,412,-2287,162,35,11,ice,11,lens)
    bake("SedanBurn" if fire else "SedanShell")


def damage():
    # Safety-glass starbursts lie on the curved front and rear screens.
    for cx,cy,span in ((.22,.55,.4),(-.57,.62,.19)):
        def screen(x,t):
            y=932+t*481
            return (x*(870-t*153),y+53*(1-x*x),-1264+t*685)
        for j in range(14):
            theta=j*tau/14
            path=[screen(cx,cy)]
            for k in (1,2,3,4):
                t=span*k*.25
                a=theta+random.uniform(-.23,.23)
                path.append(screen(cx+t*cos(a),cy+t*sin(a)))
            arc(path,random.uniform(1.9,4.6),0xc8d2d2,0,3,width=Y)
    for j in range(10):
        x=random.randint(-618,610)
        z=random.randint(-830,-451)
        arc([(x,1133,z),(x-125,1046,z-99),(x-186,1004,z-31)],6,coal,0,4)


def traffic():
    """Retain the authored silhouette when car width falls beneath ~85 px.
    The waistline, arches, windscreen angles and luminous inserts use the
    hero's dimensions. Lamp clusters and wheels are part of the same node.
    """
    def quad(coords, tint, mat=0):
        face([point(p,tint) for p in coords],mat)

    def ribbon(z, x0,x1, y0,y1, tint, mat=0):
        quad([(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)],tint,mat)

    sections=[(-2235,850,849),(-1850,936,882),(-1610,954,893),(-1410,968,901),
              (-1200,960,906),(-992,945,913),(0,937,940),(981,945,965),
              (1200,960,974),(1410,968,978),(1610,954,982),(1850,936,985),(2235,850,970)]
    roof=[(-1256,913,904),(-571,1398,746),(-282,1497,715),(439,1507,715),
          (880,1403,746),(1502,1002,878)]
    for s in (-1,1):
        strips=[]
        for z,w,h in sections:
            edge=abs(abs(z)-1410)
            low=199 if edge>408 else (757 if edge<100 else 694)
            strips.append([point((s*x,y,z),c) for x,y,c in [
               (w-12,low,0x7d8386),(w,h-78,body),(w-47,h,body)]])
        sheet(strips,paint,s<0)
        sheet([[point((s*w,y,z),0x4e6573),point((s*904,928+.028*z,z),0x556670)]
               for z,y,w in roof],glass,s>0)
        for at in (-51,912):
            h = 816 + at*.028
            quad([(s*967,h-14,at-89),(s*967,h-14,at+89),
                  (s*967,h+18,at+89),(s*967,h+18,at-89)],silver)
        quad([(s*963,814,-881),(s*963,821,-881),(s*963,877,948),(s*963,870,948)],zinc)
        quad([(s*915,949,-1246),(s*916,967,-1246),(s*901,997,1470),(s*903,984,1470)],zinc)
        quad([(s*910,987,1351),(s*762,1362,907),(s*775,1292,1153),(s*903,977,1532)],body,paint)
        quad([(s*909,941,64),(s*910,942,197),(s*731,1505,252),(s*728,1505,118)],black)
        quad([(s*910,963,-836),(s*1049,992,-880),(s*1049,1088,-838),(s*866,1055,-794)],coal)
        quad([(s*947,203,-990),(s*947,203,990),(s*948,264,990),(s*948,264,-990)],coal)
        for axle in (-1410,1410):
            # Subpixel spokes become a shaded rotor and one bright rim.
            rings=[]
            for x,r,c in [(738,345,black),(912,349,rubber),(955,295,rubber),
                          (954,229,zinc),(954,212,coal),(956,58,black)]:
                ring=[point((s*x,349+r*cos(i*tau/12),axle+r*sin(i*tau/12)),c) for i in range(12)]
                rings.append(ring+[ring[0]])
            skin(rings if s>0 else rings[::-1],0)
            for j in range(5):
                a=j*tau/5
                quad([(s*960,349+r*cos(a+u),axle+r*sin(a+u))
                      for u,r in [(-.34,47),(.34,47),(.103,219),(-.103,219)]],chrome)
        x=s*642
        ribbon(-2275,x-223,x+223,652,805,coal)
        ribbon(-2283,x-210,x+210,769,797,ice,lens)
        for k in (-86,86):
            ribbon(-2281,x+k-36,x+k+36,697,766,ice,lens)
        ribbon(-2281,x-103,x+103,313,468,coal)
        ribbon(-2283,x-76,x+76,391,425,ice,lens)
        ribbon(-2283,x-85,x+85,355,373,zinc)
        for k in range(-2,3):
            ribbon(2303,x+65*k-21,x+65*k+21,708,756,red,lens)
        ribbon(2303,x-130,x+130,187,269,zinc)
        ribbon(2307,x-113,x+113,199,251,black)
        quad([(s*835,706,-2254),(s*848,748,-2254),(s*924,777,-1919),
              (s*924,733,-1919)],0xdda035)
    # The dark chassis behind the four wheels also closes the floor.
    panel((0,428,0),(1560,518,4484),black,0,5,91,Y)
    ribbon(-2266,-851,851,205,857,body,paint)
    ribbon(-2271,-532,532,302,705,black)
    ribbon(-2275,-506,506,683,708,zinc)
    for k in range(8):
        ribbon(-2272,-469,469,342+k*45,354+k*45,metal)
    ribbon(-2301,-76,76,682,755,silver)
    ribbon(-2305,-62,62,696,738,coal)
    ribbon(-2307,-45,45,707,723,chrome)
    ribbon(-2295,-280,280,474,629,coal)
    ribbon(-2291,-786,786,187,239,black)
    ribbon(2282,-851,851,189,969,body,paint)
    ribbon(2291,-829,829,194,331,coal)
    ribbon(2295,-807,807,680,824,0x531e1a)
    ribbon(2301,-762,762,768,793,red,lens)
    ribbon(2302,-78,78,751,809,zinc)
    ribbon(2295,-288,288,452,611,coal)
    ribbon(2294,-771,771,384,405,zinc)
    ribbon(2291,-801,801,933,962,metal)
    ring=[]
    for z,y,w in [(-2266,851,851),*roof,(2282,967,851)]:
        ring.append([point((w*k,y+41*(1-k*k),z),0xb4bab9 if abs(k)>.85 else 0xcfe0eb)
                     for k in (-1,-.915,0,.915,1)])
    for i,(a,b) in enumerate(zip(ring,ring[1:])):
        for j in range(4):
            face([a[j],b[j],b[j+1],a[j+1]],glass if i in (1,5) and j in (1,2) else paint)
    bake("SedanTraffic")


wheel()
shell(False)
shell(True)
panel((0,1538,29),(595,61,249),black,0,17,68,Y)
panel((0,1614,29),(544,141,214),0xffc66e,lens,28,33,Y)
for t in (-1,1):
    end(0,1614,29+t*108,481,102,11,0xf1da81,8,lens)
for s in (-1,1):
    side(s,961,684,0,12,81,1900,0xecdec2)
    for i in range(18):
        side(s,968,684+(-20 if i%2 else 20),i*93-791,5,39,65,coal)
    side(s,964,511,-341,10,173,344,0xffbe41,44)
bake("SedanTaxi")
traffic()
save("gangnam-wrecks")

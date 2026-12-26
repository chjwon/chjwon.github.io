"""ONE MORE prop library. Run with Blender 4.5 LTS in background mode.

    blender -b --factory-startup --python scripts/one-more/blender.py
    # Or use the official bpy 4.5.6 Python module:
    python scripts/one-more/blender.py
    # To also save the editable, arranged Blender scene, set ONE_MORE_BLEND
    # to a .blend destination before running either command.

Dimensions in metres, in the game's right-handed Y-up basis. Convert to
Blender's basis once per mesh. No source images or external add-ons needed.
"""
from pathlib import Path
import math
import os
from math import sin, cos, pi
from functools import lru_cache
import random

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


OUT = Path(__file__).resolve().parents[2] / 'public/games/one-more/props.glb'
OUT.parent.mkdir(parents=True, exist_ok=True)
if not bpy.app.background:
    raise RuntimeError('Run this asset generator in a new Blender background process.')
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(8473)
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
O = (0, 0, 0)
TAU = 2 * pi
DARK, GRAPHITE, STEEL, CHROME = '161715', '262724', '78796e', 'b3ad96'
PAINT, LEATHER, PLASTIC = '626c60', '723d33', 'c0af87'


def patina():
    """A seamless paint grain, with corrosion islands, hairlines and flecks."""
    rnd = np.random.default_rng(1054)
    n = 1024
    def grain(u, v):
        field = rnd.normal(size=(u, v)).astype('f')
        def resize(a):
            t = np.arange(n) * len(a) / n
            i = t.astype(int)
            w = (t - i).astype('f')[:, None]
            w = w * w * (3 - 2 * w)
            return a[i] * (1 - w) + a[(i + 1) % len(a)] * w
        return resize(resize(field).T)
    broad = grain(9, 9)
    spot = grain(37, 37)
    speck = grain(127, 127)
    fine = grain(543, 543)
    grit = rnd.normal(size=(n, n)).astype('f')
    worn = broad * .35 + spot * .39 + speck * .55 + fine * .37 + grit * .24
    base = .88 + broad * .041 + spot * .04 + speck * .034 + fine * .042 + grit * .057
    base += .02 * grain(10, 840)
    for _ in range(460):
        x, y = rnd.integers(n, size=2)
        a = rnd.uniform(0, TAU)
        steps = np.arange(rnd.exponential(14))
        xx = (x + cos(a) * steps).astype(int) % n
        yy = (y + sin(a) * steps).astype(int) % n
        base[xx, yy] -= rnd.uniform(0, .38)
        base[xx, (yy+1) % n] += .16
    rust = np.clip((worn - .99) * 2.8, 0., .8)
    color = np.ones((n, n, 4), dtype='f')
    for channel, w in enumerate((.51, .72, .86)):
        color[:, :, channel] = np.clip(base - w * rust, .10, 1) ** 2.2
    def tile(name, pixels):
        size = len(pixels)
        tex = bpy.data.images.new(name, width=size, height=size, alpha=False)
        tex.pixels.foreach_set(pixels.ravel())
        tex.pack()
        return tex
    # Porous stock and vinyl collect dirt without the enamel's pitting.
    fiber = np.ones((256, 256, 4), dtype='f')
    fiber[:,:,:3] = np.clip(.46 + .54*base[::4,::4,None], .5, 1) ** 2.2
    return tile('Baked enamel', color), tile('Paper grain', fiber)


finish, fiber = patina()


@lru_cache(maxsize=None)
def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = name != 'paper'
    tree = m.node_tree
    p = tree.nodes.get('Principled BSDF')
    metal, rough = {
        'paint': (.26, .47), 'steel': (.71, .33), 'ivory': (.02, .53),
        'rubber': (.02, .63), 'vinyl': (.05, .30), 'paper': (0., .81),
        'bulb': (0., .18), 'pilot': (.03, .20), 'crtGlass': (.16, .15),
    }[name]
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if name in ('steel', 'paint', 'ivory', 'vinyl', 'paper'):
        image = tree.nodes.new('ShaderNodeTexImage')
        image.image = fiber if name in ('paper', 'vinyl') else finish
        tree.links.new(image.outputs['Color'], p.inputs['Base Color'])
    glow = {'bulb': (1., .61, .18, 1.), 'pilot': (1., .004, .002, 1.)}
    if name in glow:
        p.inputs['Emission Color'].default_value = glow[name]
        p.inputs['Emission Strength'].default_value = 2.5
    return m


def rotation(axis, theta):
    return Matrix.Rotation(theta, 3, axis)


@lru_cache(maxsize=None)
def bevel_box(dims, bevel, cuts):
    # Chamfering on true dimensions keeps consistent radii on thin panels.
    mesh = bmesh.new()
    bmesh.ops.create_cube(mesh, size=1.)
    bmesh.ops.scale(mesh, vec=Vector(dims), verts=mesh.verts[:])
    if bevel:
        bmesh.ops.bevel(mesh, geom=mesh.edges[:], offset=min(bevel, min(dims) * .49),
                        segments=cuts, affect='EDGES', clamp_overlap=True)
    mesh.verts.index_update()
    vs = [v.co[:] for v in mesh.verts]
    faces = [[v.index for v in f.verts] for f in mesh.faces]
    mesh.free()
    return vs, faces


class Asset:
    def __init__(self, name):
        self.name = name
        self.verts, self.polys, self.shades = [], [], []
        self.parts, self.smooth = [], []

    def piece(self, vs, fs, center, color, kind, rot=None, smooth=False):
        start = len(self.verts)
        c = Vector(center)
        for v in vs:
            co = c + (rot @ Vector(v) if rot else Vector(v))
            self.verts.append(Vector((co.x, -co.z, co.y)))
        self.polys.extend([[start + i for i in f] for f in fs])
        srgb = tuple(v / 255. for v in bytes.fromhex(color))
        self.shades.extend([srgb] * len(vs))
        self.parts.extend([kind] * len(fs))
        self.smooth.extend([smooth] * len(fs))

    def box(self, p, size, color, radius=0., kind='paint', rot=None, cuts=2):
        vs, fs = bevel_box(tuple(size), radius, cuts)
        self.piece(vs, fs, p, color, kind, rot)

    def lathe(self, center, profile, color, axis=Y, n=16, kind='steel', cap=True):
        """Turn a radial profile of (height, radius) pairs around an axis."""
        vs, faces = [], []
        for y, r in profile:
            vs.extend([(cos(TAU*i/n)*r, y, sin(TAU*i/n)*r) for i in range(n)])
        for base in range(0, len(vs)-n, n):
            for i in range(n):
                a, b = base + i, base + (i+1)%n
                faces.append([a, a+n, b+n, b])
        if cap:
            faces.extend([list(range(n)), list(reversed(range(len(vs)-n, len(vs))))])
        self.piece(vs, faces, center, color, kind, Vector(Y).rotation_difference(Vector(axis).normalized()).to_matrix(), True)
        if cap:
            self.smooth[-2:] = [False, False]

    def cyl(self, p, r, d, color, axis=Y, n=16, kind='steel'):
        self.lathe(p, [(-d/2, r), (d/2, r)], color, axis, n, kind)

    def pipe(self, a, b, radius, color, kind='steel', n=10):
        v = Vector(b) - Vector(a)
        self.cyl((Vector(a) + Vector(b)) * .5, radius, v.length, color, v, n, kind)

    def wire(self, points, r, color, kind='rubber', n=8, ripples=0.):
        vs, fs = [], []
        pts = [Vector(p) for p in points]
        right = Vector(Z)
        for i, p in enumerate(pts):
            t = (pts[min(i+1, len(pts)-1)] - pts[max(0, i-1)]).normalized()
            if abs(t.dot(right)) > .98:
                right = Vector(X)
            up = t.cross(right).normalized()
            right = up.cross(t)
            for j in range(n):
                a = TAU * j/n
                vs.append(p + (1 - (i % 2)*ripples) * r * (cos(a)*right + sin(a)*up))
                if i:
                    k, l = i*n+j, i*n+(j+1)%n
                    fs.append([k-n, l-n, l, k])
        self.piece(vs, fs, O, color, kind, smooth=True)

    def screw(self, p, r=.005, normal=Y):
        v = Vector(normal)
        self.cyl(p, r*1.15, r*.24, '30271b', v, 10)
        self.cyl(Vector(p) + v*r*.18, r, r*.30, CHROME, v, 10)
        angle = rotation(v, rng.random()*pi)
        align = Vector(Y).rotation_difference(v).to_matrix()
        self.box(Vector(p) + v*r*.33, (r*1.55, r*.07, r*.27), DARK, kind='rubber', rot=angle @ align)

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts, [], self.polys)
        mesh.update()
        types = list(dict.fromkeys(self.parts))
        for k in types:
            mesh.materials.append(material(k))
        uv = mesh.uv_layers.new(name='UVMap')
        for face, kind, smooth in zip(mesh.polygons, self.parts, self.smooth):
            face.material_index = types.index(kind)
            face.use_smooth = smooth
            # Project worn finish in metres, changing projection by face.
            axis = max(range(3), key=lambda i: abs(face.normal[i]))
            scale = 1 / (.7 if kind == 'paint' else .47)
            for li in face.loop_indices:
                v = self.verts[mesh.loops[li].vertex_index]
                if kind == 'crtGlass':
                    uv.data[li].uv = (.5 + v.x/.42, .5+(v.z-.244)/.282)
                else:
                    uv.data[li].uv = (v[(axis+1)%3]*scale, v[(axis+2)%3]*scale)
        # Local ambient occlusion. Bake into vertex colors for cheap mobile shading.
        bvh = BVHTree.FromPolygons(self.verts, self.polys)
        directions = [Vector((cos(2.4*i)*math.sqrt(1-(i/15)**2),
                              sin(2.4*i)*math.sqrt(1-(i/15)**2), i/15)) for i in range(1, 16)]
        colors = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
        mesh.color_attributes.active_color_index = 0
        for i, v in enumerate(mesh.vertices):
            norm = v.normal
            pt = v.co + norm * .0004
            rot = Vector(Z).rotation_difference(norm)
            ao = 0
            for d in directions:
                dist = bvh.ray_cast(pt, rot @ d, .105)[3]
                if dist is not None:
                    ao += 1 - dist/.105
            luminance = min(1.13, 1.075 - .032 * ao + .024 * norm.z + rng.uniform(-.018, .018))
            colors.data[i].color_srgb = tuple(min(1., c*luminance) for c in self.shades[i]) + (1.,)
        ob = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(ob)
        print(f'{self.name}: {len(mesh.vertices):,} vertices, {len(mesh.materials)} materials', flush=True)


def frame(m, x, y, z, w, h, trim, depth, color, radius=.002, kind='paint'):
    for s in (-1, 1):
        m.box((x+s*(w-trim)/2, y, z), (trim, h, depth), color, radius, kind)
        m.box((x, y+s*(h-trim)/2, z), (w-2*trim, trim, depth), color, radius, kind)


def fasteners(m, x, y, z, w, h, r=.005):
    for dx in (-w/2, w/2):
        for dz in (-h/2, h/2):
            m.screw((x+dx, y, z+dz), r)


def knob(m, center, r, axis=Y):
    m.lathe(center, [(-.001,r*1.10), (.002,r*1.1), (.003,r*.91), (.013,r), (.017,r*.98),
                      (.018,r*.8)], '282924', axis, 20, 'vinyl')
    up = Vector(axis)
    direction = rotation(up, rng.uniform(-1.4, 1.4)) @ Vector(X)
    m.pipe(Vector(center)+.018*up, Vector(center)+.018*up + r*.77*direction, .0008, 'ededcc', n=5)


def label(m, p, size, text, ink='211e1a'):
    """Graphite marks on the cassette labels, drawn as pen strokes."""
    x, y, z = p
    m.box(p, size, 'd6c198', .0004, 'paper')
    if text == 'A':
        lines = [[(-.46,.45), (.03,-.47), (.45,.47)], [(-.27,.11), (.27,.095)]]
    else:
        lines = [[(-.34,-.45), (-.26,.47)], [(-.39,-.39), (.06,-.49), (.28,-.43),
                    (.32,-.28), (.23,-.13), (-.26,.025), (.12,-.045), (.41,.09),
                    (.42,.26), (.23,.38), (-.3,.46)]]
    for stroke in lines:
        for (a,b), (c,d) in zip(stroke,stroke[1:]):
            m.pipe((x+a*.029, y+.00042, z+b*.027), (x+c*.029, y+.00042, z+d*.027),
                   .00112, ink, 'rubber', 6)


def console():
    m = Asset('desk')
    for x in (-.88, .88):
        m.box((x,.40,0), (.43,.77,.74), '555f54', .018)
        m.box((x,.041,0), (.39,.082,.70), '272d2a', .008)
        for i in range(3):
            y = .213 + i*.211
            m.box((x,y,.373), (.395,.206,.018), '454b42', .003)
            m.box((x,y,.385), (.389,.20,.019), '6c776b', .005)
            m.box((x,y+.046,.403), (.136,.022,.03), STEEL, .005, 'steel')
            m.box((x,y+.036,.409), (.111,.004,.019), DARK, .001, 'rubber')
            frame(m,x,y+.001,.397,.069,.030,.003,.006,'9a8c62',.001,'steel')
            m.box((x,y+.001,.396), (.066,.026,.002), 'baad8f', kind='paper')
        for i in range(11):
            m.box((1.096 if x>0 else -1.096,.68-i*.014,0), (.004,.006,.29), GRAPHITE, kind='rubber')
    m.box((0,.414,-.323), (1.52,.712,.073), '465047', .012)
    m.box((0,.766,0), (2.225,.092,.785), '3b453f', .012)
    m.box((0,.806,0), (2.242,.020,.813), '292c27', .007)
    m.box((0,.830,0), (2.25,.040,.82), PAINT, .012, cuts=3)
    m.box((0,.846,-.394), (2.23,.036,.023), '384039', .004)
    for x, z, w, d in [(-.05,.026,.503,.325), (.313,-.07,.21,.22), (.514,-.07,.178,.22), (.848,-.07,.482,.22)]:
        m.box((x,.851,z),(w,.004,d), '20231e', .002, 'rubber')
        m.box((x,.853,z),(w-.005,.004,d-.005), '6a7264',.0018)
        fasteners(m,x,.855,z,w-.027,d-.027,.004)
    # Recessed, labelled receiving trays under the two removable cassettes.
    for x, letter in [(-.175, 'A'), (.047, 'B')]:
        m.box((x,.857,.045),(.207,.004,.124), '2d2d26',.001,'rubber')
        m.box((x,.858,.045),(.20,.0018,.115), '545445',.0008,'paint')
        label(m,(x,.8594,.045),(.055,.0007,.033),letter)
        for s in (-1,1):
            m.box((x+.102*s,.859,.045),(.003,.006,.12), STEEL,.001,'steel')
            m.box((x+.06*s,.861,-.019),(.036,.011,.007), GRAPHITE,.001,'rubber')
            for j in range(4):
                m.box((x+(.048+j*.008)*s,.8592,.045),(.003,.0006,.038), '23241f',kind='rubber')
        m.box((x,.856,.141),(.128,.003,.032), '21231f',.001,'rubber')
        m.box((x,.86,.141),(.107,.009,.024), '676858',.002,'paint')
        m.box((x,.8648,.146),(.014,.0008,.002),'e4dcc4',kind='paper')
        m.piece([(-.007,0,.002),(.007,0,.002),(0,0,-.006)], [[0,1,2]],
                (x,.8648,.14),'e4dcc4','paper')
    for x in (.254,.31,.366):
        m.box((x,.859,-.063), (.045,.013,.049), DARK, .003, 'rubber')
        m.box((x,.868,-.063), (.034,.009,.038), 'e1c591' if x<.34 else 'db2415',
              .003,'ivory' if x<.34 else 'pilot')
    for x in (.28,.35):
        m.lathe((x,.855,-.128), [(0,.011),(.009,.010),(.011,.008)], GRAPHITE, Y, 12, 'vinyl')
        m.lathe((x,.866,-.128), [(0,.007),(.004,.0065),(.006,.0045),(.007,.001)], 'd6281a', Y, 12,'pilot')
    # Perforations are only visible from above. A single flat octagon each.
    for i in range(11):
        for j in range(12):
            ring = [(.452+i*.012+.003*cos(a*pi/4),.85525,-.137+j*.012+.003*sin(a*pi/4)) for a in range(8)]
            m.piece(ring,[list(reversed(range(8)))], O,DARK,'rubber')
    for x in (.669, .745, .946, 1.026):
        m.box((x,.856,-.063), (.056,.002,.066), '454b3e',.001)
        knob(m,(x,.857,-.063),.019)
        for i in range(7):
            angle = .38+i*.4
            m.cyl((x+.025*cos(angle),.857,-.063-.025*sin(angle)),.0013,.0006, 'd5c8ae',Y,6,'paper')
    m.box((.844,.86,-.063), (.036,.009,.059), DARK,.003,'rubber')
    m.box((.844,.865,-.063), (.025,.017,.041), GRAPHITE,.002,'vinyl',rotation(X,.21))
    # Edge chips, including the long front lip where operators rest their wrists.
    for _ in range(215):
        x, z = rng.uniform(-1.08,1.08), .394 - .025*rng.random()**4
        m.box((x,.8501,z), (rng.uniform(.002,.027),.00027,rng.uniform(.0005,.003)),
              rng.choice(['493f31','98866a','313229','866f48']), kind='steel',
              rot=rotation(Y,rng.uniform(-.28,.28)))
    for x in (-.55,.55):
        m.screw((x,.769,.393),.008, Z)
    m.build()


def contour(w,h,r,z):
    # Clockwise corner ordering in screen coordinates, CCW in world XY.
    for i, (sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for j in range(7):
            a = pi/2*(i+j/6)
            yield (sx*(w/2-r)+r*cos(a), sy*(h/2-r)+r*sin(a), z)


def bezel(m, rows, color, kind='ivory'):
    verts, faces = [], []
    for row in rows:
        verts.extend(contour(*row))
    for offset in range(0,len(verts)-28,28):
        for j in range(28):
            a,b = offset+j,offset+(j+1)%28
            faces.append([a,b,b+28,a+28])
    m.piece(verts, faces, (0,.244,0), color, kind, smooth=True)


def monitor():
    m = Asset('crt')
    for x in (-.17,.17):
        for z in (-.142,.14):
            m.cyl((x,.009,z),.028,.018,DARK,kind='rubber')
    m.box((0,.203,-.031),(.495,.373,.342), 'a49774',.034,'ivory',cuts=4)
    m.box((0,.23,-.129),(.411,.307,.180), 'ab9b77',.031,'ivory',cuts=3)
    m.box((0,.214,.137),(.503,.389,.028), GRAPHITE,.013,'rubber')
    m.box((0,.214,.162),(.52,.415,.046), PLASTIC,.015,'ivory',cuts=3)
    m.box((0,.049,.185),(.505,.072,.045),'b7a77f',.009,'ivory')
    m.box((0,.089,.188),(.48,.005,.03),'645c47',.002,'rubber')
    bezel(m,[(.518,.344,.015,.17),(.519,.343,.015,.209),(.515,.339,.016,.217),
             (.505,.333,.015,.219),(.449,.300,.022,.219),(.439,.293,.025,.212),
             (.426,.282,.037,.191)], PLASTIC)
    bezel(m,[(.428,.285,.037,.193),(.416,.278,.039,.191),(.398,.265,.043,.193)], '292821','vinyl')
    # The curved phosphor face has one dedicated material for the live readout.
    verts, fs = [], []
    cols, rows = 32, 24
    for j in range(rows+1):
        y = .141*(j/rows*2 - 1)
        for i in range(cols+1):
            x = .21*(i/cols*2 - 1)
            z = .192 + .011*(1-(x/.21)**2) * (1-(y/.141)**2)
            verts.append((x,.244+y,z))
            if j and i:
                k = j*(cols+1)+i
                fs.append((k-cols-2,k-cols-1,k,k-1))
    m.piece(verts,fs,O,'212721','crtGlass',smooth=True)
    for sign in (-1,1):
        for i in range(25):
            y=.103+i*.0098
            m.box((.2474*sign,y,.044),(.002,.0046,.131), '463e2d',kind='rubber')
            m.box((.248*sign,y-.002,.044),(.002,.001,.131),'cabea4',kind='ivory')
        for i in range(8):
            m.box((sign*(.168+i*.0066),.39,.021),(.003,.002,.107),'423b2f',kind='rubber')
    for x in (.103,.151,.202):
        knob(m,(x,.047,.208),.012,Z)
    m.cyl((.068,.048,.21),.0036,.004,'eb3212',Z,10,'pilot')
    m.box((-.159,.052,.209), (.113,.018,.004), '8f815d', .001, 'steel')
    m.box((-.159,.052,.212), (.107,.012,.002), '504a3e', kind='rubber')
    for i in range(9):
        m.box((-.198+i*.008,.052,.213), (.003,.006,.001), STEEL,kind='steel')
    m.build()


def cassette(letter):
    m = Asset('vhs'+letter)
    m.box((0,.012,0),(.196,.024,.112),'1d1e1b',.0025,'rubber')
    m.box((0,.019,-.047),(.194,.016,.018),'191a17',.002,'vinyl')
    m.box((0,.023,.008),(.194,.004,.092),'272724',.001,'rubber')
    for x in (-.056,.056):
        m.box((x,.025,.004),(.064,.0013,.049),'0b0c0b',.0004,'vinyl')
        m.cyl((x,.0258,.004),.023,.0014,'494437',n=28,kind='rubber')
        m.cyl((x,.0263,.004),.022,.0009,'201e1b',n=28,kind='vinyl')
        m.cyl((x,.0268,.004),.011,.0011,'bdb097',n=20,kind='ivory')
        m.cyl((x,.0274,.004),.008,.0007,'777165',n=12)
        for i in range(6):
            a=i*pi/3
            m.cyl((x+.006*sin(a),.0278,.004+.006*cos(a)),.0012,.00035,'d1c4a1',n=6,kind='ivory')
    for i in range(47):
        for z in (-.03,.043):
            m.box((-.09+i*.0039,.02557,z),(.0009,.001,.013),'171813',kind='rubber')
    for i in range(8):
        m.box((0,.026,.023-.006*i),(.037,.001,.0012),'171812',kind='rubber')
    fasteners(m,0,.0255,.007,.182,.084,.0017)
    label(m,(0,.027,.041),(.082,.0011,.029),letter)
    m.build()


def videotape_deck():
    m = Asset('deck')
    m.box((0,.047,0),(.544,.094,.422), '938664',.009,'ivory')
    m.box((0,.047,.211),(.527,.081,.013), '535348',.005,'paint')
    m.box((0,.047,.219),(.519,.077,.006), '73766b',.002,'paint')
    for i,x in enumerate((-.136,.068)):
        m.box((x,.059,.223),(.201,.035,.006), DARK,.002,'rubber')
        m.box((x,.058,.225),(.194,.028,.005),GRAPHITE,.002,'vinyl')
        m.box((x,.061,.228),(.181,.019,.002), '30302a',kind='rubber')
        for j in range(4):
            m.box((x-.078+j*.029,.027,.226),(.025,.012,.009),STEEL,.001,'steel')
        m.box((x+.048,.027,.224),(.066,.014,.004),DARK,.001,'vinyl')
        m.cyl((x+.09,.027,.226),.0023,.003,'cd331b',Z,10,'pilot')
    knob(m,(.212,.044,.223),.033,Z)
    for i in range(12):
        a=TAU*i/12
        m.cyl((.212+.024*cos(a),.044+.024*sin(a),.241),.0016,.001, DARK,Z,6,'rubber')
    for s in (-1,1):
        for i in range(12):
            m.box((s*.272,.047,.126-i*.009),(.002,.046,.005),GRAPHITE,kind='rubber')
    m.build()


def swivel():
    m = Asset('chair')
    for i in range(5):
        a = i*TAU/5+.21
        arm = Vector((cos(a),0,sin(a)))
        m.pipe((0,.123,0),arm*.317+Vector((0,.081,0)),.016,'878c86','steel')
        m.cyl(arm*.315+Vector((0,.069,0)),.010,.037,'98978c',Y,10)
        m.cyl(arm*.315+Vector((0,.028,0)),.028,.043,DARK,arm,12,'rubber')
        m.cyl(arm*.338+Vector((0,.028,0)),.012,.004,GRAPHITE,arm,12,'vinyl')
    m.lathe(O,[(.086,.035),(.163,.036),(.169,.03),(.225,.028),(.232,.034),(.239,.033),
               (.24,.022),(.397,.022),(.398,.057),(.425,.062)],CHROME)
    m.box((0,.406,0),(.355,.038,.341),GRAPHITE,.016,'paint')
    m.pipe((.07,.403,0),(.239,.349,.028),.007,STEEL)
    m.pipe((.202,.36,.021),(.255,.345,.034),.013,DARK,'rubber')
    # Upholstered leather with raised piping around the cushion edges.
    for y,w,h,d,c in [(.435,.488,.065,.452,'5d3026'), (.467,.491,.087,.458,LEATHER)]:
        m.box((0,y,0),(w,h,d),c,.041,'vinyl',cuts=5)
    seam = [(x,.45,z) for x,z,_ in contour(.488,.456,.042,0)]
    m.wire(seam + seam[:1],.003,'8a493b','vinyl',6)
    for side in (-1,1):
        x=side*.195
        m.wire([(x,.425,-.05),(x,.415,-.20),(x,.425,-.268),(x,.439,-.286),
                (x,.715,-.314),(x,.77,-.316)],.0125,CHROME,'steel',10)
    back=rotation(X,-.125)
    m.box((0,.718,-.252),(.464,.338,.093),LEATHER,.046,'vinyl',back,6)
    seam = [Vector((0,.718,-.252)) + back @ Vector(p) for p in contour(.464,.338,.046,-.002)]
    m.wire(seam + seam[:1],.003,'8a493b','vinyl',6)
    for x in (-.195,.195):
        m.screw((x,.743,-.326),.008,(0,0,-1))
    tear=[(.12,.858,-.221),(.104,.817,-.216),(.113,.808,-.216),(.083,.773,-.213)]
    m.wire(tear,.004,'a48760','rubber',5)
    m.wire([tuple(Vector(p)+Vector((.004,0,0))) for p in tear],.002,'281f19','rubber',5)
    m.build()


def lamp():
    m = Asset('lamp')
    m.lathe(O, [(0,.079),(.009,.084),(.024,.082),(.032,.079),(.04,.059),(.044,.013),
                (.051,.014),(.071,.013)],'6c624b',n=32)
    m.lathe((-.032,.04,.028), [(0,.009),(.007,.008),(.01,.007)],GRAPHITE,kind='vinyl')
    points=[]
    for i in range(85):
        t=i/84
        points.append((.102*t**2.65, .068+.261*sin(1.46*t), .067*t**2))
    m.wire(points,.0085,'797467','steel',10,.16)
    m.pipe(points[-1],(.115,.329,.079),.011,STEEL)
    axis = Vector((-.35,.909,-.162)).normalized()
    origin = Vector((.146,.24,.097))
    # Continuous hood, a rolled edge, and a warm porcelain inside.
    profile = [(-.002,.079),(.003,.081),(.006,.079),(.013,.078),(.036,.072),
               (.052,.064),(.066,.05),(.079,.029),(.081,.023),(.094,.023),
               (.115,.021),(.119,.012),(.125,.012),(.128,.005)]
    m.lathe(origin,profile,'736b5e',axis,32,'steel',False)
    m.lathe(origin,[(y,r-.002) for y,r in reversed(profile[:8])],'dfd9af',axis,32,'ivory',False)
    m.lathe(origin,[(-.003,.078),(-.002,.081),(.002,.081)],CHROME,axis,32,'steel',False)
    m.lathe(origin,[(-.013,.003),(-.011,.016),(0,.025),(.013,.027),(.036,.016),(.048,.013)],'ffde96',axis,24,'bulb')
    for i in range(8):
        side = axis.cross(Vector(Z)).normalized()
        u = rotation(axis,i*pi*.25) @ side * .021
        m.pipe(origin+u+axis*.091,origin+u+axis*.11,.0025,DARK,'rubber',6)
    m.wire([(0,.009,-.071),(-.014,.008,-.128),(-.063,.009,-.144),
            (-.106,.008,-.162),(-.114,.009,-.202)],.0034,DARK)
    m.build()


def notebook():
    m = Asset('ledger')
    m.box(O,(.263,.010,.348),'54402b',.005,'vinyl')
    m.box((.001,.007,.003),(.243,.006,.328),'b5986b',.002,'paper')
    m.box((.002,.011,.004),(.242,.002,.325),'dfcfaa',.0008,'paper')
    for i in range(24):
        m.box((0,.01225,-.11+i*.011),(.211,.0003,.00064 if i in (0,1,23) else .00036),
              '585346',kind='paper')
    for x in (-.105,-.083,-.043,.011,.033,.055,.077,.105):
        m.box((x,.01230,.0165),(.00062,.0003,.253), '564e42',kind='paper')
    for i in range(5):
        m.box((-.027+i*.013,.01226,-.127),(.007,.0003,.005),'4e493d',kind='paper')
    for i in range(8):
        start=-.071+i*.011
        for j in range(rng.randint(2,6)):
            m.pipe((-.077+j*.004,.01265,start),(-.075+j*.004,.01265,start+rng.uniform(.001,.005)),.00055,'473d30','paper',5)
    # A page rolled backwards over the spine.
    anchor=(.0,.038,-.143)
    m.cyl(anchor,.026,.242,'e0d1ae',X,28,'paper')
    for x in (-.013,-.039,-.081,.013,.039,.081):
        m.cyl((x,.038,-.143),.0262,.00048,'675f51',X,28,'paper')
    for x in (-.1212,.1212):
        m.cyl((x,.038,-.143),.024,.0007,'65533d',X,24,'paper')
    for i in range(7):
        a = .36*i
        m.pipe((-.119,.038+.0262*sin(a),-.143+.0262*cos(a)),
               (.119,.038+.0262*sin(a),-.143+.0262*cos(a)),.00034,'7d735e','paper',4)
    axis = Vector((1,0,-.65)).normalized()
    center=Vector((.034,.0175,.062))
    m.lathe(center,[(-.078,.0004),(-.070,.0024),(-.066,.0035),(-.058,.0047),(-.052,.0053),
                    (.03,.0056),(.031,.006),(.036,.006),(.062,.0056),(.067,.0029)],'252828',axis,12,'vinyl')
    for d,r,l in [(-.069,.0037,.009),(-.056,.0055,.003),(.031,.0064,.002),(.064,.0049,.004)]:
        m.cyl(center+d*axis,r,l,CHROME,axis,12)
    m.pipe(center+.006*Vector(Y)+.058*axis,center+.007*Vector(Y)+.025*axis,.00125,CHROME)
    m.build()


def access_door():
    m = Asset('frame')
    for d in (-1,1):
        m.box((d*.535,1.103,0),(.068,2.206,.14),'48514d',.006)
        m.box((d*.522,1.076,.071),(.015,2.152,.013),'606962',.002)
        m.box((d*.518,1.07,-.049),(.062,2.14,.016), '353d39',.003)
    m.box((0,2.175,0),(1.029,.069,.14),'47504c',.004)
    m.box((0,2.165,.071),(1.033,.015,.013),'606962',.002)
    m.box((0,.005,0),(1.018,.010,.135),STEEL,.003,'steel')
    m.build()

    m = Asset('door')
    m.box((0,1.074,0),(.999,2.126,.064),'717d73',.005)
    for i in range(3):
        y=.226+i*.85
        m.cyl((-.498,y,.042),.017,.125,'737668',Y,12)
        m.cyl((-.498,y,.042),.0178,.014,GRAPHITE,Y,12)
    for d in (-1,1):
        frame(m,0,1.594,d*.039,.464,.376,.027,.035,'5d6358',.003)
        frame(m,0,1.594,d*.055,.422,.333,.008,.006,'989584',.001,'steel')
        m.box((0,1.594,d*.035),(.415,.327,.005),'17211f',.002,'vinyl')
        # Wired safety-glass insert.
        for slope in (1,-1):
            for k in range(-7,8):
                h = k*.047
                a,b=max(-.204,-.161-h),min(.204,.161-h)
                m.pipe((a,1.594+slope*(a+h),d*.039),(b,1.594+slope*(b+h),d*.039),
                       .0017, '5e6862','steel',5)
        m.box((.423,.96,d*.039),(.082,.201,.017),'949383',.007,'steel')
        m.cyl((.423,.97,d*.064),.022,.048,CHROME,Z)
        m.pipe((.42,.97,d*.088),(.294,.97,d*.092),.014,CHROME)
        m.cyl((.421,.904,d*.049),.014,.009,GRAPHITE,Z)
        m.screw((.421,1.027,d*.049),.005,(0,0,d))
        m.screw((.421,.883,d*.049),.005,(0,0,d))
    m.box((-.327,2.076,.068),(.228,.076,.072),'6c7167',.006,'steel')
    m.cyl((-.392,2.12,.065),.018,.061,CHROME)
    m.pipe((-.392,2.134,.065),(-.23,2.16,.136),.009,STEEL)
    m.pipe((-.23,2.16,.136),(-.041,2.168,.07),.008,STEEL)
    for _ in range(95):
        x,y = rng.uniform(-.49,.49),.04+.48*rng.random()**2
        m.box((x,y,.0322), (rng.uniform(.003,.041), rng.uniform(.001,.003),.0006),
              rng.choice(['545848','686256','989d8d']),kind='paint',rot=rotation(Z,rng.uniform(-.6,.6)))
    m.build()


def paper_cup():
    m=Asset('cup')
    m.lathe(O, [(0,.026),(.004,.026),(.087,.037),(.089,.039),(.091,.038),
                (.091,.036),(.087,.035),(.007,.025)],'e1d9bb',Y,24,'paper')
    m.cyl((0,.038,0),.029,.003,'332117',kind='vinyl')
    m.lathe(O, [(.036,.0308),(.057,.0335)],'64736c',Y,24,'paper',False)
    m.build()


def save_project(path):
    """Lay out a separate editable review scene after the origin-centred export."""
    scene = bpy.context.scene
    placement = {
        'desk': (0, 0, 0, 0), 'crt': (-.735, .009, .944, .49),
        'deck': (-.747, -.004, .85, .338), 'lamp': (-.432, .225, .85, 0),
        'vhsA': (-.175, -.045, .859, .012), 'vhsB': (.047, -.045, .859, .028),
        'ledger': (.675, -.163, .856, -.18), 'cup': (.988, .264, .85, 0),
        'door': (-.68, 2.6, 0, 0), 'frame': (-.68, 2.6, 0, 0),
        'chair': (1.02, 1.28, 0, -.38),
    }
    for name, (x, y, height, yaw) in placement.items():
        obj = bpy.data.objects[name]
        obj.location = (x, y, height)
        obj.rotation_euler.z = yaw
    cup = bpy.data.objects['cup'].copy()
    cup.location = (.836, .257, .85)
    scene.collection.objects.link(cup)
    # Three multiplies COLOR_0 by base color. Recreate this in Blender too.
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        tree = m.node_tree
        bsdf = tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        vertex = tree.nodes.new('ShaderNodeVertexColor')
        vertex.layer_name = 'Color'
        vertex.location = (-710, 270)
        base = bsdf.inputs['Base Color']
        if base.links:
            source = base.links[0].from_node
            source.location = (-710, 30)
            multiply = tree.nodes.new('ShaderNodeMixRGB')
            multiply.blend_type = 'MULTIPLY'
            multiply.inputs[0].default_value = 1
            multiply.location = (-405, 280)
            tree.links.new(vertex.outputs[0], multiply.inputs[1])
            tree.links.new(source.outputs[0], multiply.inputs[2])
            tree.links.new(multiply.outputs[0], base)
        else:
            tree.links.new(vertex.outputs[0], base)
    # Camera and lighting are only for previewing the library. Neither is
    # exported in the GLB, as the game sets up the lighting for each room.
    preview = bpy.data.collections.new('Preview rig')
    scene.collection.children.link(preview)
    def rig(data, pos, target):
        ob = bpy.data.objects.new(data.name, data)
        preview.objects.link(ob)
        ob.location = pos
        ob.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        return ob
    scene.camera = rig(bpy.data.cameras.new('Prop overview'), (1.51, -3.32, 2.1), (0, .76, .92))
    scene.camera.data.lens = 41
    for name, position, energy, size, rgb in [
        ('Ceiling', (-.84, 1.78, 3.3), 165, 1.75, (.82, 1., .91)),
        ('Desk', (-.274, .117, 1.052), 4, .097, (1., .56, .21)),
        ('Fill', (1.7, -1.84, 2.2), 78, 1.24, (.88, 1., .93)),
    ]:
        light = bpy.data.lights.new(name, 'AREA')
        light.energy, light.size, light.color = energy, size, rgb
        rig(light, position, (0, 0, .81))
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.shading.color_type = 'VERTEX'
                space.overlay.show_overlays = False
                space.region_3d.view_perspective = 'CAMERA'
    path.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


if __name__ == '__main__':
    console()
    monitor()
    lamp()
    cassette('A')
    cassette('B')
    videotape_deck()
    notebook()
    access_door()
    swivel()
    paper_cup()
    bpy.ops.export_scene.gltf(
        filepath=str(OUT), export_format='GLB', export_animations=False,
        export_vertex_color='ACTIVE', export_image_format='JPEG', export_jpeg_quality=88,
        export_yup=True, export_normals=True, export_texcoords=True)
    print(f'Wrote {OUT} ({OUT.stat().st_size:,} bytes)')
    if dest := os.getenv('ONE_MORE_BLEND'):
        save_project(Path(dest).resolve())

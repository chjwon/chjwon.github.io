"""Blender 4.5 LTS. Rebuild the ONE MORE hand rig in a clean, background process.

    blender -b --factory-startup --python scripts/one-more/hands.py
    ONE_MORE_HANDS_BLEND=.local/onemore/hands.blend python scripts/one-more/hands.py

Lengths in the sculpt below are millimetres. Looking into the right palm,
+X runs toward the thumb, +Y toward the fingertips, +Z toward the viewer.
"""
from pathlib import Path
from math import sin, cos, exp, pi, sqrt, radians
import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

if not bpy.app.background:
    raise RuntimeError('Run this generator in a new Blender background process.')
bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[2]/'public/games/one-more/hands.glb'
out.parent.mkdir(parents=True, exist_ok=True)
tau = 2*pi
X, Y, Z = Vector((1,0,0)), Vector((0,1,0)), Vector((0,0,1))


def point(v):
    return Vector((v[0], -v[2], v[1]))*.001


def world(v):
    return Vector((v.x, v.z, -v.y))*1000


def clamp(v):
    return max(0, min(1, v))


def ease(v):
    t = clamp(v)
    return t*t*(3-2*t)


def signed_pow(x, n):
    return abs(x)**n * (1 if x > 0 else -1)


def bump(x, width):
    return exp(-(x/width)**2)


def mesh_object(name, verts, polygons):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([point(v) for v in verts], [], polygons)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def select(obj):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def tube(verts, polys, curve, count, sides):
    base = len(verts)
    for j in range(count):
        for i in range(sides):
            verts.append(curve(j, tau*i/sides))
            if j == count-1:
                continue
            a = base+j*sides+i
            b = base+j*sides+(i+1)%sides
            polys.append((a,b,b+sides,a+sides))
    polys.append(tuple(base+i for i in reversed(range(sides))))
    polys.append(tuple(base+(count-1)*sides+i for i in range(sides)))


# MCP joint, length to tip, proximal width, abduction, opposition.
digits = [
    ('Index', (29,88,0), 92,10.2, 9,0),
    ('Middle',(8.5,90,-1),98,10.3,1.4,0),
    ('Ring',(-12,86,0),92,9.6,-6,0),
    ('Little',(-30,78,2),79,8.5,-16,0),
    ('Thumb',(24,29,9),87,12.1,43,13),
]


def basis(d):
    name, start, length, r, az, pitch = digits[d]
    a, p = radians(az), radians(pitch)
    axis = Vector((sin(a)*cos(p),cos(a)*cos(p),sin(p)))
    radial = Vector((cos(a),-sin(a),0))
    # A thumbnail faces outward as well as toward the back of the hand.
    if d == 4:
        radial = radial*cos(1.15) + radial.cross(axis)*sin(1.15)
    return Vector(start), axis, radial, radial.cross(axis)


bases = [basis(i) for i in range(5)]
splits = [(.445,.729),(.45,.73),(.45,.731),(.45,.723),(.399,.69)]


def radii(d, t):
    a,b = splits[d]
    # Swelling over the joints, asymmetric pad thickness and a rounded fingertip.
    r = digits[d][3]
    taper = 1-.245*t+.038*bump(t-.877,.067)
    if d == 4:
        taper += .63*bump(t-.08,.208)
    width = taper + .078*bump(t-a,.063)+.058*bump(t-b,.052)
    depth = taper + .062*bump(t-a,.068)+.032*bump(t-b,.066)
    radius = sqrt(max(.001, 1-max(0,(t-.909)/.091)**2))
    return r*width*radius, r*depth*radius*1.034


def digit_point(d,t,a):
    o,y,x,z = bases[d]
    width, depth = radii(d,t)
    pad = 1.6*bump(t-.87,.104)+.71*bump(t-.255,.15)+.69*bump(t-.6,.09)
    return (o + y*(t*digits[d][2]) + x*(width*signed_pow(sin(a),.916)) +
            z*(depth*signed_pow(cos(a),.955)+pad+.76*t))


def sculpt():
    verts, polys = [], []
    # At the thenar bulge the broad muscle occupies the heel; a hollow
    # separates it from the hypothenar mass along the little finger.
    rows = [(-30,32,22,0,0),(-8,31,22,0,0),(6,31,21,0,0),
            (19,34,20,1,1),(30,40,20.5,2,4),(43,44,19.9,2,5),
            (54,44,18,1,3),(62,42.5,17.2,0,1),(72,42.2,16.5,0,0),
            (80,42.5,16,0,0),(87,42,15.1,0,0),(95,41,12,0,0),
            (100,38,8,0,0),(104,33,4,1,1),(105,26,1,1,2)]

    def outline(j,a):
        y,w,h,z,offset = rows[j]
        x = w*signed_pow(sin(a),.89)+offset
        c = signed_pow(cos(a),.74)
        top = ease((y-54)/45)
        run = y-(max(0,-x)*.32+max(0,x)*.107)*top
        heel = 6*bump(x-22,16)*bump(y-41,29)+4*bump(x+24,15)*bump(y-39,36)
        hollow = 5*bump(x-2,18)*bump(y-51,24)
        arch = 3.9*bump(x+35,16)*ease(y/45)
        return (x,run,z+arch+h*c+max(c,0)*(heel-hollow))
    tube(verts,polys,outline,len(rows),64)
    sections = [-.078,.013,.055,.107,.18,.27,.328,.389,.439,.47,.52,.61,.685,
                .711,.739,.78,.82,.862,.898,.923,.944,.967,.983,.994,.9999]
    for d in range(5):
        tube(verts,polys,lambda j,a:digit_point(d,sections[j],a),len(sections),24)
    # Web between index and thumb.
    web = [(32,43,20,10),(35,48,20,11),(37,53,19,11),(38,57,18,10),
           (39,60,17,9),(39,63,16,8),(39,65,15,7),(39,67,13,6),
           (38,69,10,5),(37,71,8,4),(36,74,6,3),(35,78,4,2),(34,80,2,1)]
    def membrane(j,a):
        x,y,w,h=web[j]
        return (x+w*sin(a),y,6+.41*w*sin(a)+h*cos(a))
    tube(verts,polys,membrane,len(web),32)
    ob = mesh_object('Skin',verts,polys)
    select(ob)
    ob.data.remesh_voxel_size = .00122
    ob.data.use_remesh_preserve_volume = True
    bpy.ops.object.voxel_remesh()
    for op, props in [('SMOOTH',dict(iterations=7,factor=.82)),('DECIMATE',dict(ratio=.285))]:
        mod = ob.modifiers.new(op,op)
        for k,v in props.items():
            setattr(mod,k,v)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Extensor tendons converge under the cuff. Only displace the dorsal side.
    for v in ob.data.vertices:
        x,y,z = world(v.co)
        amount = ease((-z-2)/8)
        if not amount:
            continue
        shift = 0
        for _,(u,h,_),*_ in digits[:4]:
            shift += 1.28*bump(x-u*(.315+y*.0078),3.12)*bump(y-51,35)
            shift += 3.48*bump(x-u,6.3)*bump(y-h,6.9)
        v.co.y += .001*amount*shift
    ob.data.update()
    for poly in ob.data.polygons:
        poly.use_smooth = True
    return ob


def bind_rig():
    data = bpy.data.armatures.new('Phalanges')
    rig = bpy.data.objects.new('Hand',data)
    bpy.context.collection.objects.link(rig)
    select(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    wrist = data.edit_bones.new('Carpus')
    wrist.head = point((0,-24,0))
    wrist.tail = point((0,18,0))
    wrist.align_roll(point(Z))
    for d,(name,_,length,*_) in enumerate(digits):
        o,y,x,z = bases[d]
        parent = wrist
        start = 0
        for k,t in enumerate((*splits[d],1)):
            bone = data.edit_bones.new(name+str(k))
            bone.head = point(o+y*length*start)
            bone.tail = point(o+y*length*t)
            bone.align_roll(point(z))
            bone.parent = parent
            bone.use_connect = k != 0
            start,parent = t,bone
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def bind(rig,ob,nail_ids=None):
    groups = {b.name:ob.vertex_groups.new(name=b.name) for b in rig.data.bones}
    for v in ob.data.vertices:
        if nail_ids is not None:
            groups[digits[nail_ids[v.index]][0]+'2'].add([v.index],1,'REPLACE')
            continue
        p = world(v.co)
        d = min(range(5),key=lambda i: ((p-bases[i][0]).cross(bases[i][1]).length +
                                       max(0,-(p-bases[i][0]).dot(bases[i][1]))))
        name,_,length,*_ = digits[d]
        o,y,x,z = bases[d]
        t = (p-o).dot(y)/length
        a,b = splits[d]
        k = ease((t+.104)/.246) if d != 4 else ease((t-.04)/.48)*ease((p.x-21)/25)
        if d != 4:
            k *= ease((p.y-66)/21)
        j1,j2 = ease((t-a+.119)/.238),ease((t-b+.095)/.19)
        weights = (1-k,k*(1-j1),k*(j1-j2),k*j2)
        for n,w in zip(('Carpus',name+'0',name+'1',name+'2'),weights):
            if w > .00001:
                groups[n].add([v.index],w,'REPLACE')
    mod = ob.modifiers.new('Articulation','ARMATURE')
    mod.object = rig
    ob.parent = rig


def mat(name,rough,texture=None,metal=.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    tree = m.node_tree
    p = tree.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if texture:
        image = tree.nodes.new('ShaderNodeTexImage')
        image.image = texture
        tree.links.new(image.outputs['Color'],p.inputs['Base Color'])
    return m


def image(name,array):
    h,w,_ = array.shape
    rgba = np.ones((h,w,4),dtype='f')
    rgba[:,:,:3] = np.clip(array,0,1)
    tex = bpy.data.images.new(name,width=w,height=h,alpha=False)
    tex.pixels.foreach_set(rgba.ravel())
    tex.pack()
    return tex


def nails(rig,skin):
    verts,polys,colors,ids = [],[],[],[]
    tree = BVHTree.FromPolygons([v.co for v in skin.data.vertices],[p.vertices[:] for p in skin.data.polygons])
    for d in range(5):
        o,y,x,z = bases[d]
        base = len(verts)
        for j in range(15):
            for i in range(15):
                u,v = i/7-1,j/14
                t = .79+.164*v+u*u*(.028-.044*v)
                w = digits[d][3]*(.54 if d!=4 else .60)
                p = o+y*(digits[d][2]*t)+x*(u*w*(1-.24*(v-.57)**2-.1*abs(2*v-1)**7))
                hit = tree.ray_cast(point(p-z*23),point(z).normalized(),.025)[0]
                if hit is None:
                    hit = point(p-z*radii(d,t)[1])
                verts.append(world(hit)-z*(.11+.26*(1-u*u)+.16*v**3))
                ids.append(d)
                rim = ease((v+.014*cos(u*pi)-.827)/.05)
                moon = ease((.23-u*u*.21-v)*12)
                shade = (1-.18*u*u)*(1-.16*bump(v,.079))
                colors.append(tuple(shade*c for c in (.711+rim*.092+moon*.038,
                                                       .481+rim*.156+moon*.063,.421+rim*.169+moon*.089)))
                if i<14 and j<14:
                    a=base+15*j+i
                    polys.append((a,a+15,a+16,a+1))
    ob=mesh_object('NailBeds',verts,polys)
    ob.data.materials.append(mat('Keratin',.52))
    tint(ob,colors)
    bind(rig,ob,ids)


def tint(ob,colors):
    layer=ob.data.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    ob.data.color_attributes.active_color_index=0
    for row,col in zip(layer.data,colors):
        row.color_srgb=(*col,1)


def skin_map():
    # Two opposing orthographic projections with a shared colour at the seam.
    # Millimetre coordinates let the knuckle creases follow the skeleton.
    rng = np.random.default_rng(2216)
    n = 768
    y,x = np.mgrid[0:n,0:n].astype('f')
    x = x*(206/n)-95
    y = y*(240/n)-35

    def field(w,h):
        values = rng.normal(size=(w,h)).astype('f')
        def interp(a):
            f = np.arange(n,dtype='f')*(len(a)-1)/n
            i = f.astype(int)
            f = (f-i).astype('f')[:,None]
            f = f*f*(3-2*f)
            return a[i]+(a[i+1]-a[i])*f
        return interp(interp(values).T)

    slow = field(17,13)
    patch = field(42,38)
    pore = field(235,242)
    dust = rng.normal(size=(n,n)).astype('f')
    oil = field(104,96)
    X = x+.17*oil+.05*dust
    Y = y+.12*oil+.075*dust

    def g(t,r):
        return np.exp(-np.minimum(50,(t/r)**2))

    def line(h,v,w):
        return g(h,w)*v

    result = []
    for palm in [False,True]:
        col = np.zeros((n,n,3),dtype='f')
        col[:] = [.689,.482,.397] if not palm else [.718,.515,.427]
        pink = .023*slow+.011*patch+.014*oil
        shade = 1+.023*patch+.019*oil+.023*pore+.025*dust+.016*slow
        shade -= .029*np.maximum(.0,(-dust-1.53))**2
        shade -= .022*g(.78*np.sin(X*3.1+Y*.42+patch)+.35*dust,.13)
        if palm:
            # Three principal flexion folds, branching transverse and radial folds.
            a = Y-(69-.18*X+.005*X**2)
            b = Y-(53+.31*X+.0019*X**2)
            c = X-(4+.012*(Y-27)**2)
            f = Y-(7+.017*X+.0021*X*X)
            for h,w,l in [(a,g(X+16,29),.26),(b,g(X-8,28),.29),(c,g(Y-39,26),.3),(f,g(X,26),.35),
                          (c+3,g(Y-22,13),.17),(a-2.8,g(X-4,14),.19),(a+1.28,g(X+16,12),.14),
                          (b+3.6,g(X-15,15),.22),(X+.23*Y-4,g(Y-41,28),.18),
                          (Y-33-X*.71,g(X+18,12),.22),(f+5,g(X+1,23),.26)]:
                shade += w*(-.158*g(h,l)-.071*g(h,1.24)+.055*g(h+.66,.5))
            shade += .047*g(X+17,17)*g(Y-42,18)
            shade -= .13*g(X-38,11)*g(Y-77,14)
            for _ in range(93):
                a = rng.uniform(-1.32,1.32)
                rx,ry = X-rng.uniform(-36,36),Y-rng.uniform(3,94)
                h,w = rx*sin(a)-ry*cos(a),rx*cos(a)+ry*sin(a)
                shade -= line(h+.003*w*w,g(w,rng.uniform(3,14)),.19)*rng.uniform(.019,.068)
        else:
            # Translucent veins, tendons, stronger pigmentation over the joints.
            paths = [(18+.25*Y+.8*np.sin(Y*.53),37,37),(-1+.125*Y+1.6*np.sin(Y*.24),58,21),
                     (10-.17*Y+1.13*np.sin(Y*.31),23,17),(-31+.33*Y+1.9*np.sin(Y*.25),28,36),
                     (29-.53*Y+1.5*np.sin(Y*.31),28,16),(-12-.023*Y+1.7*np.sin(Y*.41),35,23)]
            for a,b,w in paths:
                mask = g(Y-b,w)
                vein = mask*g(X-a,1.45)
                shade += mask*(.048*g(X-a+.83,.56)-.049*g(X-a-1.2,.74))
                col[:,:,0] -= .059*vein
                col[:,:,2] += .014*vein
            shade -= .17*g(X-37,11)*g(Y-75,14)
            shade -= .064*g(X-22,7)*g(Y-59,22)
            for _ in range(45):
                a = X-rng.uniform(-34,31)
                b = Y-rng.uniform(-2,93)
                shade -= .065*g(a+.19*b+.012*b*b,.14)*g(b,rng.uniform(2,5))
        for d,(_,base,L,r,*_) in enumerate(digits):
            o,y0,x0,z0 = bases[d]
            relx,rely=X-base[0],Y-base[1]
            u = ((relx*y0.y-rely*y0.x)/r)
            v = (relx*y0.x+rely*y0.y)/L
            roll = g(u,.78)
            shade -= .061*g(abs(u)-.95,.19)*g(v-.24,.36)
            pink += .102*g(v-.91,.138)*roll
            if not palm:
                shade += .061*g(u,.29)*g(v+.29,.30)
                shade -= .086*g(u+.48,.22)*g(v+.28,.23)
                pink += .126*g(v,.106)*roll
                shade -= .097*g(v,.135)*roll
                shade += .093*g(v+.021,.039)*g(u,.34)
                shade -= .136*g(v-.85,.134)*g(u,.67)
            for j,a in enumerate((.162 if palm else .007,*splits[d])):
                curl = v-a+.015*u**2+.004*np.sin(7*u+d)+.001*oil
                cut = g(u,.73 if palm else .56)
                width = .0044 if palm else .0039
                pink += .091*g(curl,.081)*roll
                count = 2 if palm else 4
                for i in range(count):
                    h = curl+.013*(i-(count-1)*.5)+.006*u*cos(j*5+d*11+i)
                    shade -= cut*(.119*g(h,width)+.054*g(h,.011))
                    shade += cut*.056*g(h+.006,width)
        col += pink[:,:,None]*np.array([.14,-.29,-.23],dtype='f')
        col *= shade[:,:,None]
        result.append(col)
    return image('Palmar and dorsal skin',np.concatenate(result,axis=1))


def finish_skin(ob):
    mesh = ob.data
    mesh.materials.append(mat('Dermis',.66,skin_map()))
    uv = mesh.uv_layers.new(name='Surface')
    for face in mesh.polygons:
        palm = int(face.normal.y<0)
        for li in face.loop_indices:
            x,y,_ = world(mesh.vertices[mesh.loops[li].vertex_index].co)
            uv.data[li].uv = ((palm+(x+95)/206)/2, (y+35)/240)
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
    colors = []
    for v in mesh.vertices:
        n = v.normal
        q = Vector((0,0,1)).rotation_difference(n)
        energy = 0
        for i in range(1,13):
            phi = i*2.399963
            r=sqrt(1-(i/12)**2)
            vec=q @ Vector((cos(phi)*r,sin(phi)*r,i/12))
            dist=tree.ray_cast(v.co+.0003*n,vec,.025)[3]
            if dist:
                energy+=1-dist/.025
        occlusion = (1-.036*energy)*(.71+.29*ease(v.co.z*40+.08))
        colors.append((occlusion,)*3)
    tint(ob,colors)


def sleeve():
    # Navy drill cuff, rolled brass press stud and stitched reflective tape.
    verts, faces, shades = [],[],[]
    navy = (.19,.26,.32)
    dark = (.106,.151,.204)
    tape = (.80,.79,.683)
    hems = [(-409,71,navy),(-330,73,navy),(-275,69,navy),(-233,68,navy),(-225,73,navy),
            (-206,72,navy),(-191,62,navy),(-184,66,navy),(-163,72,navy),(-147,64,navy),
            (-130,62,navy),(-129,64,dark),(-128,65,tape),(-126,65,tape),
            (-109,62,tape),(-107,62,tape),(-106,61,dark),(-104,60,navy),
            (-95,59,navy),(-83,54,navy),(-72,61,navy),(-64,57,navy),(-53,51,navy),
            (-44,55,navy),(-37,58,navy),(-30,49,navy),(-26,42,dark),(-24,44,navy),
            (-22,45,navy),(-19,44,navy),(-17,44,navy),(-8,43,navy),(-6,44,navy),
            (-4,44,navy),(-2,42,dark),(-2,36,dark),(-8,30,dark)]

    def hoop(j,a):
        y,r,c=hems[j]
        amp = .18+.82*ease((-y-24)/18)
        folds = amp*(.07*sin(7*a+.023*y)+.044*cos(4*a-.046*y)+.025*sin(11*a-.029*y))
        slant = amp*(7*sin(a+.04*y)+4*cos(3*a-.019*y))
        seam = bump(a-3.64,.064)
        r *= 1+folds+seam*.045
        lum = (.66 if j in [11,16,26,35] else .98)*(1+2*folds+.13*seam)
        shades.append(tuple(clamp(v*lum) for v in c))
        return r*sin(a)+.11*y,y+slant,r*cos(a)*.83-.095*y

    tube(verts,faces,hoop,len(hems),56)
    n = len(faces)
    cap = [(9,-32,.48),(9,-36,.71),(8,-38,1.29),(6.7,-38.4,.84),
           (6,-38.2,.45),(5.2,-38.7,.79),(.07,-38.9,1)]
    def snap(j,a):
        r,z,u = cap[j]
        shades.append((.421*u,.394*u,.34*u))
        return (r*sin(a)+1,-14+r*cos(a),z)
    tube(verts,faces,snap,len(cap),24)
    ob = mesh_object('Cuff',verts,faces)
    weave = np.random.default_rng(993).normal(.92,.053,(96,96))
    y,x = np.mgrid[0:96,0:96]
    weave += .05*np.cos((x+y)*pi/2)+.034*np.sin(x*pi)
    ob.data.materials.append(mat('Drill',.8,image('Drill weave',weave[:,:,None])))
    ob.data.materials.append(mat('Press stud',.39,None,.56))
    uv = ob.data.uv_layers.new(name='Drill')
    for p in ob.data.polygons:
        p.material_index = int(p.index>=n)
        for li in p.loop_indices:
            x,y,z = world(ob.data.vertices[ob.data.loops[li].vertex_index].co)
            uv.data[li].uv = ((x+.688*z)/36,y/36)
    tint(ob,shades)


def project(path,rig):
    # Retain an editable preview action; JS drives the same joint channels
    # with varying phase offsets, contact timing and device poses at runtime.
    for frame,curl in [(1,.66),(16,.88),(34,.24),(44,0),(75,0),(103,.66)]:
        for d, (name,*_) in enumerate(digits):
            for i,deg in enumerate((31,57,28)):
                b = rig.pose.bones[name+str(i)]
                b.rotation_mode = 'XYZ'
                b.rotation_euler.x = radians(deg*curl*(.56 if d==4 else 1))
                b.rotation_euler.z = radians((digits[d][4]-.5)*curl if i==0 else 0)
                b.keyframe_insert('rotation_euler',frame=frame+d)
    scene = bpy.context.scene
    scene.frame_end = 107
    scene.frame_set(59)
    ob = bpy.data.objects.new('Preview camera',bpy.data.cameras.new('Close up'))
    ob.location = point((0,48,624))
    ob.rotation_euler = (point((0,42,0))-ob.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.collection.objects.link(ob)
    ob.data.lens = 72
    scene.camera = ob
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                view=area.spaces.active
                view.overlay.show_overlays=False
                view.shading.color_type='TEXTURE'
                view.region_3d.view_perspective='CAMERA'
    path.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)


if __name__ == '__main__':
    rig = bind_rig()
    ob = sculpt()
    print('Remeshed vertices',len(ob.data.vertices),flush=True)
    bind(rig,ob)
    nails(rig,ob)
    finish_skin(ob)
    sleeve()
    bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=False,
        export_vertex_color='ACTIVE',export_image_format='JPEG',export_jpeg_quality=93,
        export_yup=True,export_normals=True,export_texcoords=True)
    print('Wrote',out, out.stat().st_size,flush=True)
    if dest := os.getenv('ONE_MORE_HANDS_BLEND'):
        project(Path(dest).resolve(),rig)

import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { mainReflection } from './floor-reflection'
import { Tile } from './mall-art'
import { mallBank } from './station-irradiance'

export type V3 = [number, number, number]
type Face = 'x' | '-x' | 'z' | '-z' | 'y' | '-y'

// All static surfaces, fluorescent tubes and baked shop windows share one draw.
export class Surfaces {
  private xyz: number[] = []
  private st: number[] = []
  private albedo: number[] = []
  private indices: number[] = []
  private color = new T.Color()

  quad(a: V3, b: V3, c: V3, d: V3, tint: number, art = Tile.Metal, emission = 0) {
    const i = this.xyz.length / 3
    this.xyz.push(...a, ...b, ...c, ...d)
    const u = (art % 4) * 0.25,
      v = 1 - Math.floor(art / 4) * 0.125
    this.st.push(u + 0.002, v - 0.123, u + 0.248, v - 0.123, u + 0.248, v - 0.002, u + 0.002, v - 0.002)
    const { r, g, b: blue } = this.color.setHex(tint)
    const s = emission === 0 && a[1] !== c[1] ? 0.64 : 1
    this.albedo.push(
      r * s,
      g * s,
      blue * s,
      emission,
      r * s,
      g * s,
      blue * s,
      emission,
      r,
      g,
      blue,
      emission,
      r,
      g,
      blue,
      emission,
    )
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  face(
    axis: Face,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    art: Tile,
    color = 0xffffff,
    light = 0,
  ) {
    const w = width * 0.5,
      h = height * 0.5,
      k = axis[0] === '-' ? -1 : 1
    const a = k * w,
      b = k * h
    if (axis === 'x' || axis === '-x')
      this.quad([x, y - h, z + a], [x, y - h, z - a], [x, y + h, z - a], [x, y + h, z + a], color, art, light)
    else if (axis === 'z' || axis === '-z')
      this.quad([x - a, y - h, z], [x + a, y - h, z], [x + a, y + h, z], [x - a, y + h, z], color, art, light)
    else this.quad([x - w, y, z + b], [x + w, y, z + b], [x + w, y, z - b], [x - w, y, z - b], color, art, light)
  }
  box(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    tint: number,
    light = 0,
    art = Tile.Metal,
  ) {
    this.face('x', x + width * 0.5, y, z, depth, height, art, tint, light)
    this.face('-x', x - width * 0.5, y, z, depth, height, art, tint, light)
    this.face('y', x, y + height * 0.5, z, width, depth, art, tint, light)
    this.face('-y', x, y - height * 0.5, z, width, depth, art, tint, light)
    this.face('z', x, y, z + depth * 0.5, width, height, art, tint, light)
    this.face('-z', x, y, z - depth * 0.5, width, height, art, tint, light)
  }
  // Six-sided beveled conduit in a single buffer, also used for wiring.
  pipe(from: V3, to: V3, r: number, tint: number, light = 0) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to)
    const v = b.clone().sub(a).normalize()
    const q = new T.Vector3(0, Math.abs(v.y) > 0.94 ? 0 : 1, Math.abs(v.y) > 0.94 ? 1 : 0).cross(v).normalize()
    const u = v.clone().cross(q)
    const at = (p: T.Vector3, i: number): V3 =>
      p
        .clone()
        .addScaledVector(q, r * Math.cos((i * Math.PI) / 3))
        .addScaledVector(u, r * Math.sin((i * Math.PI) / 3))
        .toArray()
    for (let i = 0; i < 6; i++) this.quad(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), tint, Tile.Metal, light)
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry()
    g.setIndex(this.indices)
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.st, 2))
    g.setAttribute('pigment', new T.Float32BufferAttribute(this.albedo, 4))
    g.computeVertexNormals()
    return new T.Mesh(g, material)
  }
}

// R = contact shadows, G = occluder height, B = puddles, A = grit.
function surfaceMap(cover: number[][], random: () => number) {
  const w = 320,
    h = 1536
  const pixels = new Uint8Array(w * h * 4)
  const noise = Float32Array.from({ length: w * h }, random)
  const lerp = T.MathUtils.lerp
  function sample(x: number, y: number, size: number) {
    const i = Math.floor(x / size),
      j = Math.floor(y / size),
      dx = x / size - i,
      dy = y / size - j
    const a = i + j * w
    return lerp(lerp(noise[a], noise[a + 1], dx), lerp(noise[a + w], noise[a + w + 1], dx), dy)
  }
  for (let i = 0; i < w * h; i++) {
    const x = i % w,
      y = Math.floor(i / w)
    pixels[i * 4] = 255
    pixels[i * 4 + 2] =
      255 * (sample(x, y, 47) * 0.46 + sample(x, y, 19) * 0.31 + sample(x, y, 7) * 0.16 + noise[i] * 0.07)
    pixels[i * 4 + 3] = noise[i] * 255
  }
  for (const [x, z, breadth, height, depth] of cover) {
    const left = Math.max(0, Math.floor(((x - breadth / 2 + 7) * w) / 18)),
      right = Math.min(w, Math.ceil(((x + breadth / 2 + 11) * w) / 18))
    const top = Math.max(0, Math.floor(((z - depth / 2 + 41) * h) / 86)),
      bottom = Math.min(h, Math.ceil(((z + depth / 2 + 45) * h) / 86))
    for (let j = top; j < bottom; j++)
      for (let i = left; i < right; i++) {
        const index = (j * w + i) * 4
        const u = Math.max(0, Math.abs(((i + 0.5) / w) * 18 - 9 - x) - breadth * 0.5)
        const v = Math.max(0, Math.abs(((j + 0.5) / h) * 86 - 43 - z) - depth * 0.5)
        const d = Math.sqrt(u * u + v * v)
        pixels[index] *= 1 - 0.48 * Math.exp(-d * 12) - 0.48 * Math.exp((-d * 4) / height)
        if (!d) pixels[index + 1] = (height / 4) * 255
      }
  }
  const texture = new T.DataTexture(pixels, w, h)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

export const common = `
  uniform sampler2D environmentMap,relief;
  uniform sampler2D lightMap;
  uniform float door;
  uniform float frontage;

  uniform vec3 eye;
  uniform vec3 direction;
  uniform vec4 state; // torch, flash, time, relays
  uniform vec2 bank;
  uniform vec3 mist;
  varying vec3 world;
  vec2 coordinates(vec2 p){return p/vec2(18.,86.)+.5;}
  float mains(float z){
    float zone=mix(bank.y,bank.x,smoothstep(-3.,3.,z));
    // Relays wake the tubes in short groups from their respective panels.
    float travel=.019*abs(z-(z>0.?15.:-14.));
    float a=smoothstep(travel,travel+.153,zone);
    float pulse=1.-smoothstep(.094,.235,abs(zone-travel-.265));
    return a*(1.-.68*pulse);
  }
  vec3 fixture(vec3 p) {
    vec2 a=vec2(-6.8,15.),b=vec2(6.6,-14.);
    float da=length(p.xz-a),db=length(p.xz-b);
    float falloff=exp(-min(da,db)*1.33-abs(.93-p.y)*.72);
    float on=da<db?bank.x:bank.y;
    return mix(vec3(1.,.38,.036),vec3(.084,1.,.71),on)*falloff;
  }
  vec3 shopHue(float z) {
    return mix(vec3(.55,.68,.71),vec3(.89,.69,.42),smoothstep(-4.,5.,z))*.55;
  }
  // Warm battery lamps stay on while the cold fluorescent banks are out.
  vec3 tubeLight(float z) {
    float backup=1.-smoothstep(2.36,3.14,abs(mod(z,18.)-9.));
    return mix(vec3(.72,.88,.85)*mains(z),vec3(.97,.68,.39),backup);
  }
  vec3 illumination(vec3 p) {
    vec3 light=texture2D(lightMap,coordinates(p.xz)).rgb;
    float distanceToShop=abs(8.86-abs(p.x));
    float side=exp(-distanceToShop*.83);
    float roof=exp(-abs(p.y-3.74)*1.26);
    float exit=exp(-abs(p.z+43.)*.45);
    float lower=exp(-abs(p.y)*1.52);
    float dz=mod(p.z,6.)-3.;
    float arch=1.-smoothstep(2.33,3.,abs(dz));
    float tube=exp(-abs(abs(p.x)-2.46)*.97);
    vec3 led=tubeLight(p.z)*(.15+roof*1.35)*tube;
    led+=shopHue(p.z)*side*arch*exp(-abs(p.y-2.53)*1.84)*.9;
    led+=vec3(.33,.19,.065)*side*lower*arch;
    led+=vec3(1.,.62,.23)*exit*(.29+door*1.27)*exp(-abs(p.x)*.36);
    led+=vec3(.15,.11,.087)*roof*exp(-abs(mod(p.z+6.,12.)-6.)*.94);
    vec3 field=light*(.98-.56*roof);
    vec3 medical=p-vec3(-8.43,2.87,-20.);
    float treatment=exp(-length(medical*vec3(.65,.57,.77)));
    vec3 adjacent=p-vec3(4.2,2.3,29.67);
    float notice=exp(-length(adjacent*vec3(1.12,.69,.98)));
    vec3 ward=vec3(.25,.88,.71)*treatment*(.83+1.35*bank.y);
    // The battery lamps cast a warm strip over the last notices and tile.
    if(p.z>22.9 || p.z< -35.){
      bool books=p.z>0.;
      vec3 lamp=p-(books?vec3(-2.5,1.73,23.61):vec3(4.13,2.44,-42.88));
      lamp.x=max(0.,abs(lamp.x)-(books?1.27:1.42));
      float falloff=exp(-length(lamp*vec3(1.52,.69,1.04)));
      ward+=vec3(.87,.43,.11)*falloff*(books?.63:1.14);
    }
    if(p.z>16.&&p.z<30.){
      vec3 lamp=p-(p.x< -4.?vec3(-8.95,1.64,21.3):vec3(2.97,2.06,26.35));
      vec3 lampColor=p.x< -4.?mix(vec3(1.,.36,.07),vec3(.89,.63,.32),bank.x):vec3(.23,.7,.59);
      lamp.z=max(0.,abs(lamp.z)-(p.x< -4.?1.92:.76));
      ward+=lampColor*frontage*exp(-length(lamp*vec3(1.19,.81,1.44)))*.97;
    }
    ward+=vec3(.42,.74,.72)*(1.-smoothstep(-11.,-9.15,p.x))*smoothstep(-23.,-22.,p.z)*(1.-smoothstep(-18.,-17.,p.z));
    float pulse=1.+.043*sin(1.91*state.z+p.z);
    return led*.84+field*(.79+.24*mains(p.z))+vec3(.019,.028,.042)+vec3(.134,.22,.269)*mains(p.z)+fixture(p)*1.37
      +ward+vec3(.92,.39,.11)*notice*.56*pulse;
  }
  // Short ray test against furniture height prevents the torch from washing
  // through shutters or lighting the far side of a kiosk in reflections.
  vec3 torch(vec3 p,vec3 normal){
    vec3 ray=p-eye;
    float distanceToLight=length(ray);
    vec3 dir=ray/max(.01,distanceToLight);
    float c=dot(direction,dir);
    float spot=smoothstep(.877,.959,c)*.11+smoothstep(.951,.99,c)*.57+smoothstep(.984,.999,c)*.72;
    spot+=.11*exp(-abs(c-.968)*530.);
    // Flashlight reflector rings disperse gradually with distance.
    spot+=.16*exp(-abs(c-.991)*928.)+.35*smoothstep(.995,.999,c);
    float energy=state.x*spot*max(0.,2.51/(1.+.023*dot(ray,ray))-.061);
    float visibility=1.;
    if(energy>.036){
      for(int i=1;i<9;i++){
        vec3 v=eye+ray*float(i)/9.;
        float ceiling=texture2D(environmentMap,coordinates(v.xz)).g*4.;
        visibility=min(visibility,smoothstep(-.22,.08,v.y-ceiling));
      }
    }
    float angle=.22+.78*max(0.,dot(normal,-dir));
    vec3 light=vec3(.91,.91,.86)*energy*visibility*angle;
    return light+vec3(1.,.49,.19)*state.y*max(0.,6./(1.+dot(ray,ray))-.05);
  }
  vec3 haze(vec3 value){
    vec3 delta=world-cameraPosition;
    float f=exp(-.00091*dot(delta,delta));
    float air=state.x*smoothstep(.91,.991,dot(normalize(delta),direction));
    vec3 led=texture2D(lightMap,coordinates(world.xz),1.65).rgb;
    float undulation=sin(world.x*1.8+world.z*.43+state.z*.31+sin(world.y*2.-state.z*.43));
    float green=exp(-abs(world.z+20.)*.45-abs(world.x+8.44)*.58);
    vec3 fog=mist+led*.046+vec3(.016,.054,.056)*green;
    return mix(fog,value,f)+vec3(.024,.042,.062)*air*(1.-f)*(1.+.13*undulation);
  }
`

export function mallMaterials(art: T.Texture, cover: number[][], random: () => number) {
  const map = surfaceMap(cover, random)
  const neutral = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
  neutral.needsUpdate = true
  const uniforms = {
    atlas: { value: art },
    relief: { value: neutral as T.Texture },
    environmentMap: { value: map },
    lightMap: { value: mallBank(cover) },
    door: { value: 0 },
    frontage: { value: 0 },
    call: { value: new T.Vector2(-1, 0) },
    eye: { value: new T.Vector3() },
    direction: { value: new T.Vector3() },
    mist: { value: new T.Color(0x10191e) },
    state: { value: new T.Vector4() },
    bank: { value: new T.Vector2() },
  }
  let disposed = false
  const ready = new T.TextureLoader()
    .loadAsync('/games/seoul-blackout/models/surfaces.png')
    .then((t) => {
      if (disposed) {
        t.dispose()
        return
      }
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      uniforms.relief.value = t
    })
    .catch(() => {
      /* Procedural grain remains available when offline. */
    })
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec4 pigment;
      varying vec4 ink; varying vec2 coord; varying vec3 world; varying vec3 n;
      void main(){
        ink=pigment;
        coord=uv;
        n=mat3(modelMatrix)*normal;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      ${common}
      uniform sampler2D atlas;
      uniform vec2 call;
      varying vec4 ink; varying vec2 coord; varying vec3 n;
      void main(){
        vec3 diffuse=texture2D(atlas,coord).rgb*ink.rgb;
        vec2 face=vec2(mix(world.x,world.z,abs(n.x)),mix(world.y,world.z,abs(n.y)));
        vec2 cell=floor(coord*vec2(4.,8.));
        float id=cell.x+4.*(7.-cell.y);
        float reliefWeight=(1.-step(8.,id))*(1.-smoothstep(.12,.56,abs(ink.a)));
        vec3 tooth=texture2D(relief,face*.76).rgb-.5;
        vec3 drips=texture2D(relief,face*vec2(.344,.049)).rgb;
        float worn=smoothstep(.27,.64,drips.b+.27*tooth.b);
        vec3 tangent=vec3(1.-abs(n.x),0.,abs(n.x));
        vec3 bitangent=vec3(0.,1.-abs(n.y),abs(n.y));
        float corrugated=float(id==6.);
        vec2 bump=tooth.rg*.119;
        bump.y+=corrugated*.19*sin(coord.y*1429.77);
        vec3 detail=normalize(n+(tangent*bump.x+bitangent*bump.y)*reliefWeight);
        diffuse*=mix(vec3(1.),mix(vec3(.69,.624,.56),vec3(1.07),worn)*(.99+tooth.b*.75),reliefWeight);
        vec3 light=illumination(world);
        float occlusion=.27+.73*smoothstep(0.,1.,world.y);
        float facing=dot(detail,normalize(vec3(8.86*sign(world.x)-world.x,2.83-world.y,.5)));
        float shading=.46+.22*n.y+.29*max(0.,facing)+.13*n.z;
        vec3 tint=light*shading*occlusion;
        // Compress hot spots on pale paper without losing the dark ink.
        vec3 spot=torch(world,detail);
        vec3 response=spot/(1.+spot*1.08);
        float lit=ink.a;
        if(lit>10.){
          // Three independent call lights in the same surface batch,
          // visible even before the detailed cabinet has downloaded.
          float remaining=step(floor(call.x),13.-floor(lit+.5));
          if(call.x<0.) lit=.17;
          else if(call.x<3.){
            diffuse=vec3(1.,.52,.086)*(.048+.952*remaining);
            lit=.052+remaining*1.89;
          }else{ diffuse*=.061+.939*call.y;lit=.039+call.y*2.54; }
        }
        if(lit<0.) lit=-lit*mains(world.z);
        vec3 color=diffuse*(tint+lit*(.79+smoothstep(.38,1.3,lit)*.33))+response*(diffuse+.014);
        float s=smoothstep(7.46,8.89,abs(world.x));
        float roll=exp(-abs(world.y-.23)*4.)*s;
        color+=vec3(.022,.013,.005)*roll;
        color*=1.-.24*s*exp(-abs(world.y-2.42)*2.);
        color*=1.-.46*smoothstep(2.13,3.27,world.y)*exp(-abs(sin(world.z*.37))*6.)*(1.-mains(world.z));
        // Project the reflected viewing ray back onto the light strips.
        // Ribbon highlights follow the eye down the edges of the kiosks.
        vec3 viewDir=normalize(cameraPosition-world);
        float f=pow(clamp(1.-dot(detail,viewDir),0.,1.),3.);
        vec3 reflected=reflect(-viewDir,detail);
        vec3 glint=light*.24;
        if(reflected.y>.02){
          vec2 ceiling=world.xz+reflected.xz*(3.34-world.y)/reflected.y;
          vec3 color=tubeLight(ceiling.y);
          glint+=color*exp(-abs(abs(ceiling.x)-2.46)*5.);
        }
        if(abs(reflected.x)>.07) {
          vec2 hit=world.yz+reflected.yz*(sign(reflected.x)*8.71-world.x)/reflected.x;
          glint+=shopHue(hit.y)*exp(-abs(hit.x-2.65)*3.26);
        }
        float varnish=reliefWeight*(.45+.55*worn);
        color+=glint*(.012+.169*f)*occlusion*(1.+varnish);
        float joint=exp(-abs(mod(world.z+1.5,3.)-1.5)*4.3);
        color*=1.-.35*joint*smoothstep(3.37,3.79,world.y);
        color+=fixture(world)*.086+light*.006;
        if(world.x< -9.18 && abs(world.z+20.)<2.62 && world.y<3.12){
          vec3 bay=vec3(-20.-world.z,world.y,14.+world.x);
          // A dim start, a tight pool beneath the examination lamp,
          // and blue grazing spill from each overhead tube.
          float tube=exp(-abs(abs(bay.x)-1.06)*1.74-abs(bay.y-2.91)*1.37);
          vec3 local=vec3(.16,.21,.24)+vec3(.38,.85,.94)*tube;
          float floorPool=exp(-length((bay.xz-vec2(.28,2.27))*vec2(1.1,.57)));
          float task=exp(-length((bay-vec3(-.06,1.81,.49))*vec3(2.4,1.33,1.63)));
          float occluded=exp(-2.4*abs(bay.x-.55)-2.3*abs(bay.z-2.78));
          local+=vec3(1.28,.62,.23)*(task+.32*floorPool);
          color*=mix(local,vec3(1.),smoothstep(.15,1.32,lit))*(1.-.86*occluded);
          color+=vec3(1.,.68,.46)*task*.037;
        }
        // Cap reflected beam response before the bloom threshold.
        vec3 excess=max(color-.57,vec3(0.));
        color-=excess*excess/(excess+.4);
        gl_FragColor=vec4(haze(color),1.);
        #include <colorspace_fragment>
      }`,
  })
  const floor = new Reflector(new T.PlaneGeometry(18, 86), {
    textureWidth: 672,
    textureHeight: 378,
    multisample: 0,
    clipBias: 0.002,
    shader: {
      uniforms: {
        color: { value: null },
        textureMatrix: { value: new T.Matrix4() },
        tDiffuse: { value: null },
        live: { value: true },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 mirror;
        varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          mirror=textureMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader: `
        ${common}
        uniform bool live;
        uniform sampler2D tDiffuse;
        varying vec4 mirror;
        void main(){
          vec2 p=world.xz;
          vec4 weather=texture2D(environmentMap,coordinates(p));
          vec3 stone=texture2D(relief,p*.57).rgb;
          vec3 mud=texture2D(relief,p.yx*.173).rgb;
          float pool=.77*weather.b+.17*mud.b+.06*stone.b;
          float wet=smoothstep(.487,.57,pool);
          float edge=4.*wet*(1.-wet);
          float ao=weather.r*smoothstep(0.,1.2,9.-abs(p.x));
          float grit=weather.a;
          vec2 tile=p/vec2(.74,1.1);
          vec2 pixel=max(vec2(.0002),fwidth(tile));
          vec2 local=fract(tile)-.5;
          vec2 grout=smoothstep(.494-pixel*.5,.499+pixel*.5,abs(local))*min(vec2(1.),.019/pixel);
          float gap=max(grout.x,grout.y);
          float variance=texture2D(environmentMap,coordinates(floor(tile)*.5)).a;
          vec3 light=illumination(world);
          vec3 color=vec3(.102,.119,.136)*(light+torch(world,vec3(0.,1.,0.)))*(.62+.5*grit+.31*variance);
          float rail=abs(abs(p.x)-4.09);
          // Ribbed guidance strips with worn brass crests and interrupted
          // transverse joints. Distance-filter the grooves in the long view.
          float line=abs(rail-.123);
          if(rail<.184){
            float crest=1.-smoothstep(.024,.038,min(abs(rail-.049),line));
            float crossJoint=1.-smoothstep(.443,.484,abs(fract(p.y*1.33)-.5));
            float ridge=mix(.53,crest,1.-smoothstep(.02,.09,pixel.x))*crossJoint;
            color*=mix(vec3(1.55,1.24,.69),vec3(4.1,2.82,1.34),ridge);
            color*=.72+.5*mud.b;
            wet*=.51;
          }
          color+=vec3(.081,.044,.014)*exp(-abs(9.-abs(p.x))*1.7)*(.52+.48*cos(p.y*1.047));
          color+=fixture(world)*.56;
          vec2 tooth=(stone.rg-.5)*.85+(mud.rg-.5)*.25;
          vec2 skew=(tooth*.041+vec2(grit-.5,weather.b-.5)*.012)*(1.-.9*wet)+grout*sign(local)*.017;
          color*=.76+.41*stone.b+.07*mud.r;
          color+=vec3(.018,.062,.057)*exp(-distance(p,vec2(-8.55,-20.))*.627);
          vec3 reflection;
          if(live){
            vec2 uv=mirror.xy/mirror.w+skew;
            vec2 blur=vec2(.004,.017)*(1.-wet*.76);
            reflection=texture2D(tDiffuse,uv).rgb*.38;
            reflection+=(texture2D(tDiffuse,uv+blur).rgb+texture2D(tDiffuse,uv-blur).rgb)*.205;
            reflection+=(texture2D(tDiffuse,uv+blur.yx).rgb+texture2D(tDiffuse,uv-blur.yx).rgb)*.105;
          }else{
            vec2 hit=p+(p-eye.xz)*3.5/eye.y+skew*13.;
            float bars=exp(-abs(abs(hit.x)-2.43)*5.);
            reflection=illumination(vec3(p.x,3.,p.y))*(bars+.18);
          }
          float grazing=1.-normalize(eye-world).y;
          float shine=(.105+.5*wet+.11*edge)*(.52+grazing*grazing);
          vec2 strip=p+(p-eye.xz)*3.32/eye.y+skew*11.;
          vec3 spill=tubeLight(strip.y);
          float rim=exp(-abs(abs(strip.x)-2.46)*3.21);
          reflection+=spill*rim*.37;
          float glimmer=exp(-length((strip-vec2(-8.74,-20.))*vec2(.9,.53)));
          reflection+=vec3(.18,.83,.69)*glimmer*(.54+bank.y);
          vec3 result=color*ao*(1.-.45*wet)+reflection*shine*mix(.13,1.,ao);
          gl_FragColor=vec4(haze(result*(1.-.69*gap)),1.);
          #include <colorspace_fragment>
        }`,
    },
  })
  floor.rotation.x = -Math.PI / 2
  floor.getRenderTarget().texture.type = T.UnsignedByteType
  const floorMaterial = floor.material as T.ShaderMaterial
  Object.assign(floorMaterial.uniforms, uniforms)
  const draw = mainReflection(floor)
  return {
    ready,
    surface,
    uniforms,
    floor,
    setReflections(enabled: boolean) {
      floorMaterial.uniforms.live.value = enabled
      floor.onBeforeRender = enabled ? draw : () => {}
    },
    dispose() {
      disposed = true
      if (uniforms.relief.value !== neutral) uniforms.relief.value.dispose()
      neutral.dispose()
      floor.dispose()
      floor.geometry.dispose()
      surface.dispose()
      art.dispose()
      map.dispose()
      uniforms.lightMap.value.dispose()
    },
  }
}

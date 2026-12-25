import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { Tile } from './mall-art'
import { mallBank } from './station-irradiance'

export type V3 = [number, number, number]
type Face = 'x' | '-x' | 'z' | '-z' | 'y' | '-y'

// All static surfaces, neon tubes and baked shop windows share one draw.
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

const common = `
  uniform sampler2D environmentMap;
  uniform sampler2D lightMap;
  uniform float door;

  uniform vec3 eye;
  uniform vec3 direction;
  uniform vec4 state; // torch, flash, time, relays
  uniform vec2 bank;
  uniform vec3 mist;
  varying vec3 world;
  vec2 coordinates(vec2 p){return p/vec2(18.,86.)+.5;}
  float mains(float z){return mix(bank.y,bank.x,smoothstep(-3.,3.,z));}
  vec3 fixture(vec3 p) {
    vec2 a=vec2(-6.8,15.),b=vec2(6.6,-14.);
    float da=length(p.xz-a),db=length(p.xz-b);
    float falloff=exp(-min(da,db)*1.33-abs(.93-p.y)*.72);
    float on=da<db?bank.x:bank.y;
    return mix(vec3(1.,.38,.036),vec3(.084,1.,.71),on)*falloff;
  }
  vec3 signColor(float row) {
    if(row<.5)return vec3(.084,.92,.81);
    if(row<1.5)return vec3(.84,.27,1.);
    if(row<2.5)return vec3(.24,.59,1.);
    return vec3(1.,.42,.14);
  }
  vec3 shopHue(float z) {
    // Blend between the adjacent signs at the edge of each bay.
    float row=mod(z/6.+6.5,4.);
    return mix(signColor(floor(row)),signColor(mod(floor(row)+1.,4.)),smoothstep(.16,.84,fract(row)));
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
    float purple=1.-smoothstep(2.,3.6,abs(mod(p.z,18.)-9.));
    vec3 jade=vec3(.064,.89,.79),violet=vec3(.56,.16,.94);
    vec3 ceiling=mix(jade*mains(p.z),violet,purple);
    vec3 led=ceiling*(.23+roof*1.8)*tube;
    led+=shopHue(p.z)*side*arch*exp(-abs(p.y-2.53)*1.84)*2.3;
    led+=vec3(1.,.29,.052)*side*lower*arch;
    led+=vec3(1.,.62,.23)*exit*(.29+door*1.27)*exp(-abs(p.x)*.36);
    led+=vec3(.32,.18,.037)*roof*exp(-abs(mod(p.z+6.,12.)-6.)*.94);
    vec3 field=light*(.98-.56*roof);
    return led+field+vec3(.032,.054,.097)+vec3(.17,.37,.4)*mains(p.z)+fixture(p)*2.53;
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
    float energy=state.x*spot*max(0.,3.29/(1.+.023*dot(ray,ray))-.061);
    float visibility=1.;
    if(energy>.036){
      for(int i=1;i<9;i++){
        vec3 v=eye+ray*float(i)/9.;
        float ceiling=texture2D(environmentMap,coordinates(v.xz)).g*4.;
        visibility=min(visibility,smoothstep(-.22,.08,v.y-ceiling));
      }
    }
    float angle=.22+.78*max(0.,dot(normal,-dir));
    vec3 light=vec3(.79,.92,1.)*energy*visibility*angle;
    return light+vec3(1.,.49,.19)*state.y*max(0.,6./(1.+dot(ray,ray))-.05);
  }
  vec3 haze(vec3 value){
    vec3 delta=world-cameraPosition;
    float f=exp(-.00091*dot(delta,delta));
    float air=state.x*smoothstep(.91,.991,dot(normalize(delta),direction));
    vec3 led=texture2D(lightMap,coordinates(world.xz),1.65).rgb;
    float undulation=sin(world.x*1.8+world.z*.43+state.z*.31+sin(world.y*2.-state.z*.43));
    return mix(mist+led*.089,value,f)+vec3(.047,.084,.13)*air*(1.-f)*(1.+.13*undulation);
  }
`

export function mallMaterials(art: T.Texture, cover: number[][], random: () => number) {
  const map = surfaceMap(cover, random)
  const uniforms = {
    atlas: { value: art },
    environmentMap: { value: map },
    lightMap: { value: mallBank(cover) },
    door: { value: 0 },
    eye: { value: new T.Vector3() },
    direction: { value: new T.Vector3() },
    mist: { value: new T.Color(0x16273a) },
    state: { value: new T.Vector4() },
    bank: { value: new T.Vector2() },
  }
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
      varying vec4 ink; varying vec2 coord; varying vec3 n;
      void main(){
        vec3 diffuse=texture2D(atlas,coord).rgb*ink.rgb;
        vec3 light=illumination(world);
        float occlusion=.27+.73*smoothstep(0.,1.,world.y);
        float facing=dot(n,normalize(vec3(8.86*sign(world.x)-world.x,2.83-world.y,.5)));
        float shading=.46+.22*n.y+.29*max(0.,facing)+.13*n.z;
        vec3 tint=light*shading*occlusion;
        vec3 response=torch(world,n);
        float lit=ink.a;
        if(lit<0.) lit=-lit*mains(world.z);
        vec3 color=diffuse*(tint+lit*(1.+smoothstep(.38,1.3,lit)*.53))+response*(diffuse+.053);
        float s=smoothstep(7.46,8.89,abs(world.x));
        float roll=exp(-abs(world.y-.23)*4.)*s;
        color+=vec3(.11,.037,.008)*roll;
        color*=1.-.24*s*exp(-abs(world.y-2.42)*2.);
        color*=1.-.46*smoothstep(2.13,3.27,world.y)*exp(-abs(sin(world.z*.37))*6.)*(1.-mains(world.z));
        // Project the reflected viewing ray back onto the light strips.
        // Ribbon highlights follow the eye down the edges of the kiosks.
        vec3 viewDir=normalize(cameraPosition-world);
        float f=pow(max(0.,1.-dot(n,viewDir)),3.);
        vec3 reflected=reflect(-viewDir,n);
        vec3 glint=light*.24;
        if(reflected.y>.02){
          vec2 ceiling=world.xz+reflected.xz*(3.34-world.y)/reflected.y;
          float purple=1.-smoothstep(2.46,3.01,abs(mod(ceiling.y,18.)-9.));
          vec3 color=mix(vec3(.081,1.,.87)*mains(ceiling.y),vec3(.73,.18,1.),purple);
          glint+=color*exp(-abs(abs(ceiling.x)-2.46)*5.);
        }
        if(abs(reflected.x)>.07) {
          vec2 hit=world.yz+reflected.yz*(sign(reflected.x)*8.71-world.x)/reflected.x;
          glint+=shopHue(hit.y)*exp(-abs(hit.x-2.65)*3.26);
        }
        color+=glint*(.018+.124*f)*occlusion;
        color+=fixture(world)*.086+light*.006;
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
          float wet=smoothstep(.436,.588,weather.b);
          float ao=weather.r*smoothstep(0.,1.2,9.-abs(p.x));
          float grit=weather.a;
          vec2 tile=p/vec2(.74,1.1);
          vec2 grout=smoothstep(vec2(.488)-fwidth(tile)*.5,vec2(.5),abs(fract(tile)-.5));
          float gap=max(grout.x,grout.y);
          float variance=texture2D(environmentMap,coordinates(floor(tile)*.5)).a;
          vec3 light=illumination(world);
          vec3 color=vec3(.102,.119,.136)*(light+torch(world,vec3(0.,1.,0.)))*(.62+.5*grit+.31*variance);
          float rail=abs(abs(p.x)-4.09);
          if(rail<.044 || abs(rail-.13)<.016)color*=vec3(4.,2.7,1.4);
          color+=vec3(.22,.079,.01)*exp(-abs(9.-abs(p.x))*1.7)*(.52+.48*cos(p.y*1.047));
          color+=fixture(world)*.56;
          vec2 skew=vec2(grit-.5,weather.b-.5)*(.019-.016*wet)+gap*.011;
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
          float shine=(.14+.56*wet)*(.51+grazing*grazing);
          vec2 strip=p+(p-eye.xz)*3.32/eye.y+skew*11.;
          float purple=1.-smoothstep(2.54,3.,abs(mod(strip.y,18.)-9.));
          vec3 spill=mix(vec3(.09,.83,1.)*mains(strip.y),vec3(.61,.23,1.),purple);
          float rim=exp(-abs(abs(strip.x)-2.46)*3.21);
          reflection+=spill*rim*.35;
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
  const draw = floor.onBeforeRender
  return {
    surface,
    uniforms,
    floor,
    setReflections(enabled: boolean) {
      floorMaterial.uniforms.live.value = enabled
      floor.onBeforeRender = enabled ? draw : () => {}
    },
    dispose() {
      floor.dispose()
      floor.geometry.dispose()
      surface.dispose()
      art.dispose()
      map.dispose()
      uniforms.lightMap.value.dispose()
    },
  }
}

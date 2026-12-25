import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { Tile } from './mall-art'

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
  uniform vec3 eye;
  uniform vec3 direction;
  uniform vec4 state; // torch, flash, time, relays
  uniform vec2 bank;
  uniform vec3 mist;
  varying vec3 world;
  vec2 coordinates(vec2 p){return p/vec2(18.,86.)+.5;}
  float mains(float z){return mix(bank.y,bank.x,smoothstep(-3.,3.,z));}
  vec3 illumination(vec3 p) {
    float dz=mod(p.z+3.,6.)-3.;
    float lattice=mod(p.z+6.,12.)-6.;
    float side=exp(-abs(8.86-abs(p.x))*.87);
    float roof=exp(-abs(p.y-3.74)*1.26);
    float ends=exp(-abs(p.z+43.)*.39);
    float lower=exp(-abs(p.y)*1.52);
    vec3 jade=vec3(.026,.89,.69), purple=vec3(.39,.11,.87);
    float k=.5+.5*sin(p.z*.52+p.x*.25);
    vec3 color=mix(jade,purple,k);
    vec3 led=color*(.082+.64*side+.21*roof);
    float pool=exp(-abs(abs(p.x)-2.43)*.68)*(.58+.42*cos(p.z*1.047));
    led+=vec3(.18,.64,.74)*pool*(.29+mains(p.z));
    led+=vec3(.83,.27,.038)*side*lower*exp(-abs(dz)*.31);
    led+=vec3(.41,.21,.038)*ends;
    led+=vec3(.3,.19,.05)*roof*exp(-abs(lattice)*.73);
    return led*.71+vec3(.031,.042,.067)+vec3(.22,.33,.36)*mains(p.z);
  }
  // Short ray test against furniture height prevents the torch from washing
  // through shutters or lighting the far side of a kiosk in reflections.
  vec3 torch(vec3 p,vec3 normal){
    vec3 ray=p-eye;
    float distanceToLight=length(ray);
    vec3 dir=ray/max(.01,distanceToLight);
    float c=dot(direction,dir);
    float spot=smoothstep(.906,.959,c)*.19+smoothstep(.952,.988,c)*.52+smoothstep(.992,.999,c)*.37;
    spot+=.096*exp(-abs(c-.963)*498.);
    float energy=state.x*spot*max(0.,2.33/(1.+.023*dot(ray,ray))-.061);
    float visibility=1.;
    if(energy>.036){
      for(int i=1;i<9;i++){
        vec3 v=eye+ray*float(i)/9.;
        float ceiling=texture2D(environmentMap,coordinates(v.xz)).g*4.;
        visibility=min(visibility,smoothstep(-.22,.08,v.y-ceiling));
      }
    }
    float angle=.22+.78*max(0.,dot(normal,-dir));
    vec3 light=vec3(.84,.95,1.)*energy*visibility*angle;
    return light+vec3(1.,.49,.19)*state.y*max(0.,6./(1.+dot(ray,ray))-.05);
  }
  vec3 haze(vec3 value){
    vec3 delta=world-cameraPosition;
    float f=exp(-.00091*dot(delta,delta));
    float air=state.x*smoothstep(.91,.991,dot(normalize(delta),direction));
    return mix(mist,value,f)+vec3(.042,.061,.071)*air*(1.-f);
  }
`

export function mallMaterials(art: T.Texture, cover: number[][], random: () => number) {
  const map = surfaceMap(cover, random)
  const uniforms = {
    atlas: { value: art },
    environmentMap: { value: map },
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
        float shading=.78+n.y*.16+n.x*.11+n.z*.17;
        vec3 tint=light*shading*occlusion;
        vec3 response=torch(world,n);
        float lit=ink.a;
        if(lit<0.) lit=-lit*mains(world.z);
        vec3 color=diffuse*(tint+lit)+response*(diffuse+.071);
        float s=smoothstep(7.46,8.89,abs(world.x));
        float roll=exp(-abs(world.y-.23)*4.)*s;
        color+=vec3(.11,.037,.008)*roll;
        color*=1.-.24*s*exp(-abs(world.y-2.42)*2.);
        color*=1.-.46*smoothstep(2.13,3.27,world.y)*exp(-abs(sin(world.z*.37))*6.)*(1.-mains(world.z));
        // Narrow grazing highlights and a cool specular band on glass trim.
        vec3 viewDir=normalize(cameraPosition-world);
        float f=pow(max(0.,1.-dot(n,viewDir)),3.);
        vec3 reflected=reflect(-viewDir,n);
        float strip=exp(-abs(reflected.y-.28)*14.);
        color+=(.032+strip*.091)*light*f;
        gl_FragColor=vec4(haze(color),1.);
        #include <colorspace_fragment>
      }`,
  })
  const floor = new Reflector(new T.PlaneGeometry(18, 86), {
    textureWidth: 576,
    textureHeight: 324,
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
          vec3 color=vec3(.079,.09,.114)*(light+torch(world,vec3(0.,1.,0.)))*(.73+.34*grit+.28*variance);
          float rail=abs(abs(p.x)-4.09);
          if(rail<.044 || abs(rail-.13)<.016)color*=vec3(4.,2.7,1.4);
          color+=vec3(.22,.079,.01)*exp(-abs(9.-abs(p.x))*1.7)*(.52+.48*cos(p.y*1.047));
          color+=vec3(.039,.19,.16)*exp(-abs(p.x+6.6)*1.8-abs(p.y-15.)*.67);
          vec2 skew=vec2(grit-.5,weather.b-.5)*(.023-.018*wet)+gap*.014;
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
          float shine=(.135+.44*wet)*(.44+grazing*grazing);
          vec3 result=color*ao*(1.-.45*wet)+reflection*shine*mix(.16,1.,ao);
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
    },
  }
}

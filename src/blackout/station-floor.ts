import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { mainReflection } from './floor-reflection'
import { powerShader, type PowerUniforms } from './station-lighting'
import { crates, relays, radio, supplies, turnout } from './mission'

// Bake the actual collision footprints once. Only the small neighborhood
// affected by each footprint needs to be evaluated.
function contactShadows() {
  const w = 256,
    h = 1024
  const data = new Uint8Array(w * h * 2).fill(255)
  function paint(x: number, z: number, width: number, depth: number, height: number) {
    const left = Math.max(0, Math.floor(((x - width * 0.5 - 2 + 9) * w) / 18))
    const right = Math.min(w, Math.ceil(((x + width * 0.5 + 2 + 9) * w) / 18))
    const start = Math.max(0, Math.floor(((z - depth * 0.5 - 2 + 43) * h) / 86))
    const end = Math.min(h, Math.ceil(((z + depth * 0.5 + 2 + 43) * h) / 86))
    for (let j = start; j < end; j++)
      for (let i = left; i < right; i++) {
        const px = ((i + 0.5) * 18) / w - 9 - x,
          pz = ((j + 0.5) * 86) / h - 43 - z
        const dx = Math.max(0, Math.abs(px) - width * 0.5),
          dz = Math.max(0, Math.abs(pz) - depth * 0.5)
        const d = Math.sqrt(dx * dx + dz * dz)
        const contact = 0.52 * Math.exp(-d * 11)
        const penumbra = 0.47 * Math.exp((-d * 2.8) / height)
        data[(i + j * w) * 2] *= 1 - contact - penumbra
      }
  }
  for (const [x, z, width, height, depth] of crates) paint(x, z, width, depth, height)
  for (const p of relays) paint(p.x, p.z, 1.14, 0.82, 1.85)
  for (const p of supplies) paint(p.x, p.z, 0.59, 0.41, 0.41)
  paint(turnout.x, turnout.z, 1.14, 0.86, 1.28)
  paint(radio.x, radio.z, 1, 0.7, 1.1)
  for (let z = -36; z <= 36; z += 12) for (const x of [-4.5, 4.5]) paint(x, z, 1.03, 1.03, 2.26)
  // The second channel records water tracked in from the open doors.
  // Trace parallel trolley wheels once along the cross-platform routes.
  for (const [endX, endZ, startZ] of [
    [-1.9, 27.1, 33],
    [-6.8, 14.2, 15],
    [2.5, -8.2, -9],
    [-4, -31.6, -33],
  ]) {
    for (let i = 0; i <= 360; i++) {
      const t = i / 360
      const x = 7.94 + (endX - 7.94) * t
      const z = startZ + (endZ - startZ) * t * t * (3 - 2 * t)
      const dx = 6 * t * (1 - t) * (endZ - startZ)
      const length = Math.hypot(dx, endX - 7.94)
      for (const side of [-0.29, 0.29]) {
        const col = Math.round(((x - (side * dx) / length + 9) * w) / 18)
        const row = Math.round(((z + (side * (endX - 7.94)) / length + 43) * h) / 86)
        const k = 2 * (row * w + col) + 1
        data[k] = Math.min(data[k], 48 + t * 193)
      }
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGFormat)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// Multi-scale, seamless grit and wet patches. This texture is generated once,
// avoiding per-fragment procedural noise in both quality modes.
function wetSurface(rng: () => number) {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  const noise = Float32Array.from({ length: n * n }, rng)
  function sample(x: number, y: number, d: number) {
    const u = x / d,
      v = y / d,
      i = Math.floor(u),
      j = Math.floor(v)
    const tile = n / d
    const read = (x: number, y: number) => noise[(x % tile) + (y % tile) * n]
    const mix = THREE.MathUtils.lerp
    return mix(mix(read(i, j), read(i + 1, j), u - i), mix(read(i, j + 1), read(i + 1, j + 1), u - i), v - j)
  }
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = i >> 8
    data[i * 4] = 255 * noise[i]
    data[i * 4 + 1] = 255 * (0.6 * sample(x, y, 2) + 0.4 * sample(x, y, 4))
    data[i * 4 + 2] =
      255 * (0.44 * sample(x, y, 64) + 0.28 * sample(x, y, 32) + 0.18 * sample(x, y, 8) + 0.1 * sample(x, y, 4))
    data[i * 4 + 3] = 255
  }
  const texture = new THREE.DataTexture(data, n, n)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.needsUpdate = true
  return texture
}

const wetShader = {
  uniforms: {
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    color: { value: null },
    surface: { value: null },
    relief: { value: null },
    shadows: { value: null },
    live: { value: true },
    trainLight: { value: 0 },
    doorLight: { value: 0 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 mirror;
    varying vec3 worldPos;
    void main(){
      worldPos=(modelMatrix*vec4(position,1.)).xyz;
      mirror=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
    }`,
  fragmentShader: `
    varying vec4 mirror;
    varying vec3 worldPos;
    ${powerShader}
    uniform sampler2D shadows;
    uniform sampler2D surface,relief;
    uniform sampler2D tDiffuse;
    uniform bool live;
    uniform float trainLight;
    uniform float doorLight;
    uniform vec3 splashes[6];
    uniform int waveCount;
    // Low quality replaces the second scene pass with reflected ceiling
    // strips and storefronts, projected along the viewing ray.
    vec3 strips(vec3 ray) {
      vec2 hit=worldPos.xz+(4.7/ray.y)*ray.xz;
      float x=abs(hit.x);
      float line=min(abs(x-2.7),abs(x-6.8));
      float tube=exp(-line*4.)*smoothstep(.1,1.2,abs(mod(hit.y,6.)-3.));
      float panel=exp(-abs(mod(hit.y+6.,12.)-6.)*2.5)*float(x<2.3);
      vec3 result=vec3(.03,.065,.081)+vec3(.5,.93,1.)*tube*tubeAt(hit)+vec3(.65,.27,.08)*panel;
      if(x>9.){
        float z=worldPos.z+ray.z*(sign(hit.x)*9.-worldPos.x)/ray.x;
        result+=(hit.x>0.?vec3(.35,.07,.03):vec3(.1,.32,.4))*exp(-abs(mod(z+3.,6.)-3.)*.8);
      }
      return result;
    }
    // Ring fronts roll out across a few centimetres of standing water.
    // Keep every pulse inside its cell so it never breaks across a seam.
    vec3 ripple(vec2 cell,float time) {
      vec2 seed=textureLod(surface,(floor(cell)+.5)/256.,0.).rg;
      vec2 d=fract(cell)-.5+(seed-.5)*.33;
      float age=fract(time*(.7+.49*seed.y)+seed.x*11.);
      float r=length(d);
      float front=r-.296*sqrt(age);
      float envelope=smoothstep(0.,.047,age)*(1.-age)*exp(-abs(front)*40.);
      float crest=sin(front*153.)*envelope;
      return vec3(d*crest/max(.028,r),abs(crest));
    }
    void main(){
      vec3 delta=worldPos-cameraPosition;
      float dist=length(delta);
      vec3 ray=reflect(delta/dist,vec3(0.,1.,0.));
      vec2 p=worldPos.xz;
      vec2 state=powerAt(p);
      vec3 grit=texture2D(surface,p*.57).rgb;
      vec3 noise=texture2D(surface,p*.117).rgb;
      vec3 stone=texture2D(relief,p*.54).rgb;
      vec3 sediment=texture2D(relief,(p.yx+vec2(p.x,-p.y)*.34)*.154).rgb;
      // Each slab has a small change in pitch and a worn, light-catching
      // lip. Estimate coverage analytically instead of widening distant seams.
      vec2 tile=p/vec2(1.02,.82);
      vec2 local=fract(tile)-.5;
      vec2 edge=.5-abs(local);
      vec2 pixel=max(vec2(.0004),fwidth(tile));
      vec2 joints=(1.-smoothstep(.002-pixel*.5,.0065+pixel*.5,edge))*min(vec2(1.),.026/pixel);
      float seam=max(joints.x,joints.y);
      vec2 lips=(1.-smoothstep(vec2(.003),.013+pixel*.4,edge))*sign(local)*min(vec2(1.),.026/pixel);
      vec2 slope=textureLod(surface,(floor(tile)+.5)/256.,0.).rg-.5;
      float platform=smoothstep(4.74,8.65,p.x);
      vec2 trace=texture2D(shadows,p/vec2(18.,86.)+.5).rg;
      float shade=trace.r;
      float track=(1.-trace.g)*(.7+.6*stone.b);
      float moisture=noise.b*.698+grit.b*.207+sediment.b*.095+.114*platform+.098*track;
      moisture+=.065*(1.-shade)-.025*abs(slope.x)+.012*stone.r;
      float wet=smoothstep(.498,.554,moisture);
      float margin=wet*(1.-wet)*4.;
      float pits=1.-smoothstep(.14,.49,stone.b);
      vec2 tooth=(stone.rg-.5)*.79+(sediment.rg-.5)*.32;
      vec2 normal=tooth*(1.-wet*.92)+slope*.145*(1.-wet*.88)+lips*.43*(1.-wet*.62);
      normal+=margin*(grit.rg-.5)*.35;
      float drop=0.;
      if(p.x>4.74&&wet>.02&&arcs>0.&&dist<16.){
        vec3 wave=ripple(p*1.86,circuit.w*1.33);
        wave+=ripple(p*2.85+vec2(4.7,1.2),circuit.w*1.91)*.54;
        wave*=wet*platform*(1.-smoothstep(7.,16.,dist));
        normal+=wave.xy*1.85;
        drop=wave.z;
      }
      // Distort the actual mirror image with a dispersive wake. Each
      // pulse has a steep front and slower ripples falling in behind it.
      float foam=0.;
      if(waveCount>0 && p.x>5.18 && dist<18.){
        for(int i=0;i<waveCount;i++){
          vec3 hit=splashes[i];
          vec2 d=p-hit.xy;
          float r=length(d);
          float age=circuit.w-hit.z;
          float wave=r-.81*sqrt(max(.0001,age))+(.5-grit.b)*.031;
          float fade=1.-smoothstep(.05,.93,age);
          float crest=exp(-wave*wave*1840.);
          float packet=exp(-abs(wave+.08)*9.)*sin(86.*wave);
          float intensity=fade*(.48+.52*wet)*(1.-smoothstep(7.,16.,dist));
          normal+=d/max(.002,r)*intensity*(.61*crest+.7*packet);
          foam+=intensity*(crest+.32*packet);
        }
      }
      vec2 offset=(normal*.046+(noise.rg-.5)*.004)*vec2(.69,1.);
      vec3 reflection;
      if(live){
        vec2 uv=mirror.xy/mirror.w+offset;
        float blur=.0018+.022*(1.-wet)*(.81+stone.b*.4);
        reflection=texture2D(tDiffuse,uv).rgb*.38;
        reflection+=(texture2D(tDiffuse,uv+vec2(0.,blur)).rgb+
          texture2D(tDiffuse,uv-vec2(0.,blur)).rgb)*.22;
        reflection+=(texture2D(tDiffuse,uv+vec2(blur*.6,0.)).rgb+
          texture2D(tDiffuse,uv-vec2(blur*.6,0.)).rgb)*.09;
      }else{
        reflection=strips(normalize(ray+vec3(offset.x,0.,offset.y)*3.))*(.01+state.x+state.y*.24);
        vec2 imagePos=p+3.65*ray.xz/ray.y+offset*30.;
        vec2 redLamp=vec2(abs(imagePos.x)-3.64,mod(imagePos.y+6.,12.)-6.);
        reflection+=state.y*vec3(.63,.078,.022)*exp(-length(redLamp)*1.4);
      }
      float occlusion=shade;
      occlusion*=smoothstep(-9.,-7.6,p.x);
      vec3 field=stationField(p,state);
      float outside=sideLight(worldPos);
      vec3 sky=vec3(.032,.071,.09)*outside;
      vec3 base=vec3(.006,.013,.019)*state.x*mix(.34,1.,tubePool(p))+vec3(.002,.005,.010)*state.y;
      base+=field*vec3(.181,.203,.214)+sky*(.46*state.x+state.y);
      base+=vec3(.54,.35,.23)*headlamp(worldPos);
      base+=vec3(.31,.79,1.)*(arcGlow(worldPos)*state.y+fault(worldPos));
      // The wet tile lobe catches the ceiling tubes and emergency beacons
      // even when their reflected geometry is sub-pixel at grazing angles.
      vec2 imagePos=p+ray.xz*(3.64/ray.y)+offset*13.;
      vec2 redLamp=vec2(abs(imagePos.x)-3.64,mod(imagePos.y+6.,12.)-6.);
      vec2 tubes=p+ray.xz*(4.42/ray.y)+offset*16.;
      float tubeDist=min(abs(abs(tubes.x)-2.7),abs(abs(tubes.x)-6.8));
      float bulb=exp(-abs(redLamp.x)*2.64-redLamp.y*redLamp.y*.15);
      float silk=exp(-tubeDist*3.77)*smoothstep(.06,1.45,abs(mod(tubes.y,6.)-3.));
      vec3 glints=(tubes.x>5.?vec3(1.,.69,.32):vec3(.69,.83,.86))*silk*state.x*tubeAt(tubes);
      glints+=vec3(1.,.132,.028)*state.y*bulb*.81;
      base+=glints*(.049+.223*wet+.041*margin)*(.6+grit.g)*smoothstep(.06,.23,ray.y);
      base+=vec3(.22,.35,.41)*drop*(state.x+state.y*.57)*(.46+outside);
      base+=vec3(.16,.36,.47)*(state.x+state.y)*outside*(.029+margin*.07);
      base+=flare(worldPos)*vec3(.44,.206,.074);
      base+=trainLight*vec3(.55,.10,.02)*exp(-abs(p.x-8.76)*1.26);
      base+=doorLight*vec3(.1,.54,.57)*exp(-length(vec2(p.x-8.98,p.y+33.)));
      float grain=.79+.22*sediment.b+.42*(stone.b-.51)+.22*(grit.r-.5);
      vec3 tone=mix(vec3(.79,.88,.93),vec3(1.2,1.08,.99),slope.x+.5);
      base*=grain*tone*(1.-pits*.32)*(1.-wet*.43)*(1.-track*.37);
      float rim=pow(max(0.,1.-ray.y),3.);
      float strength=(.083+.57*wet+.086*noise.r+.109*margin)*(.57+.79*rim);
      vec3 result=base*occlusion+reflection*strength*mix(.1,1.,occlusion);
      result+=vec3(.093,.165,.215)*foam*(.4+grit.b);
      result*=1.-(.81-.29*wet)*seam;
      result*=1.+dot(lips,vec2(.14,.29))*(1.-wet*.78);
      // Drain slots between the tactile paving and the yellow safety
      // line. Fade subpixel spacing to the average metal coverage.
      float drain=abs(p.x-8.422);
      if(drain<.075){
        float rim=smoothstep(.05,.062,drain);
        float slat=1.-smoothstep(.18,.35,abs(fract(p.y*16.)-.5));
        float slot=mix(.53,slat,1.-smoothstep(.01,.06,pixel.y));
        vec3 metal=(base*.59+reflection*.25)*(rim+.36+(1.-rim)*slot);
        result=mix(metal,result,smoothstep(.067,.075,drain));
      }
      result=mix(result,hazeColor,1.-exp(-.00032*dist*dist));
      gl_FragColor=vec4(result,1.);
      #include <colorspace_fragment>
    }`,
}

export function createFloor(scene: THREE.Scene, rng: () => number, grid: PowerUniforms) {
  const floor = new Reflector(new THREE.PlaneGeometry(18, 86), {
    textureWidth: 672,
    textureHeight: 378,
    multisample: 0,
    clipBias: 0.002,
    shader: wetShader,
  })
  // The LDR pass needs no float framebuffer extensions on mobile GPUs.
  floor.getRenderTarget().texture.type = THREE.UnsignedByteType
  const surface = wetSurface(rng)
  // Share the packed Blender relief with the architecture. Keep the
  // procedural map until decoding completes or if the asset is unavailable.
  const relief = { value: surface as THREE.Texture }
  let disposed = false
  const ready = new THREE.TextureLoader()
    .loadAsync('/games/seoul-blackout/models/surfaces.png')
    .then((texture) => {
      if (disposed) {
        texture.dispose()
        return
      }
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = 4
      relief.value = texture
    })
    .catch(() => {
      // The same shader can sample the procedural fallback offline.
    })
  const material = floor.material as THREE.ShaderMaterial
  Object.assign(material.uniforms, grid)
  const shadows = contactShadows()
  material.uniforms.shadows.value = shadows
  material.uniforms.surface.value = surface
  material.uniforms.relief = relief
  const waves: THREE.Vector3[] = Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, -10))
  material.uniforms.splashes = { value: waves }
  material.uniforms.waveCount = { value: 0 }
  const render = mainReflection(floor)
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  return {
    ready,
    relief,
    splash(x: number, z: number, time: number) {
      const wave = waves.pop()!
      waves.unshift(wave.set(x, z, time))
    },
    clearWaves() {
      for (const wave of waves) wave.z = -10
    },
    update(time: number, approaching: boolean, open: number) {
      let count = 0
      for (const wave of waves) {
        if (time - wave.z > 0.94 || time < wave.z) break
        count++
      }
      material.uniforms.waveCount.value = count
      material.uniforms.trainLight.value = approaching ? 0.56 + 0.44 * Math.cos(time * 6) : 0
      material.uniforms.doorLight.value = open
    },
    setReflections(enabled: boolean) {
      floor.onBeforeRender = enabled ? render : () => {}
      material.uniforms.live.value = enabled
    },
    dispose() {
      scene.remove(floor)
      disposed = true
      if (relief.value !== surface) relief.value.dispose()
      surface.dispose()
      shadows.dispose()
      floor.dispose()
      floor.geometry.dispose()
    },
  }
}

import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { powerShader, type PowerUniforms } from './station-lighting'
import { crates, relays, radio, supplies } from './mission'

// Bake the actual collision footprints once. Only the small neighborhood
// affected by each footprint needs to be evaluated.
function contactShadows() {
  const w = 256,
    h = 1024
  const data = new Uint8Array(w * h).fill(255)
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
        const contact = 0.58 * Math.exp(-d * 12)
        const penumbra = 0.4 * Math.exp((-d * 3.5) / height)
        data[i + j * w] *= 1 - contact - penumbra
      }
  }
  for (const [x, z, width, height, depth] of crates) paint(x, z, width, depth, height)
  for (const p of relays) paint(p.x, p.z, 1.14, 0.82, 1.85)
  for (const p of supplies) paint(p.x, p.z, 0.59, 0.41, 0.41)
  paint(radio.x, radio.z, 1, 0.7, 1.1)
  for (let z = -36; z <= 36; z += 12) for (const x of [-4.5, 4.5]) paint(x, z, 1.03, 1.03, 2.26)
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat)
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
    uniform sampler2D surface;
    uniform sampler2D tDiffuse;
    uniform bool live;
    uniform float trainLight;
    uniform float doorLight;
    // Low quality replaces the second scene pass with reflected ceiling
    // strips and storefronts, projected along the viewing ray.
    vec3 strips(vec3 ray) {
      vec2 hit=worldPos.xz+(4.7/ray.y)*ray.xz;
      float x=abs(hit.x);
      float line=min(abs(x-2.7),abs(x-6.8));
      float tube=exp(-line*4.)*smoothstep(.1,1.2,abs(mod(hit.y,6.)-3.));
      float panel=exp(-abs(mod(hit.y+6.,12.)-6.)*2.5)*float(x<2.3);
      vec3 result=vec3(.03,.065,.081)+vec3(.5,.93,1.)*tube+vec3(.65,.27,.08)*panel;
      if(x>9.){
        float z=worldPos.z+ray.z*(sign(hit.x)*9.-worldPos.x)/ray.x;
        result+=(hit.x>0.?vec3(.35,.07,.03):vec3(.1,.32,.4))*exp(-abs(mod(z+3.,6.)-3.)*.8);
      }
      return result;
    }
    void main(){
      vec3 delta=worldPos-cameraPosition;
      float dist=length(delta);
      vec3 ray=reflect(delta/dist,vec3(0.,1.,0.));
      vec2 p=worldPos.xz;
      vec2 state=powerAt(p);
      vec3 grit=texture2D(surface,p*.57).rgb;
      vec3 noise=texture2D(surface,p*.117).rgb;
      float wet=smoothstep(.38,.66,noise.b*.8+grit.b*.2+grit.r*.04);
      vec2 tile=vec2(p.x/1.2,p.y/.8);
      vec2 gap=abs(fract(tile)-.5);
      vec2 bevel=smoothstep(vec2(.492)-fwidth(tile)*.6,vec2(.5),gap);
      float seam=max(bevel.x,bevel.y);
      // Clear puddles keep a glossier edge. Raindrop rings are restricted to
      // the exposed track side and disturb the reflection, never the geometry.
      vec2 offset=(grit.rg-.5)*.007+(noise.rg-.5)*.015*(1.-wet*.82)+seam*.012;
      if(p.x>5.1&&wet>.15){
        vec2 cell=p*2.6;
        vec2 seed=texture2D(surface,(floor(cell)+.5)/256.).rg;
        vec2 r=fract(cell)-.21-seed*.58;
        float age=fract(circuit.w*.91+seed.x*7.);
        float d=length(r)-age*.31;
        float wave=sin(d*124.)*exp(-abs(d)*23.)*(1.-age)*wet*smoothstep(5.1,8.6,p.x);
        offset+=r*wave*.12;
      }
      vec3 reflection;
      if(live){
        vec2 uv=mirror.xy/mirror.w+offset;
        float blur=.004+.013*(1.-wet);
        reflection=texture2D(tDiffuse,uv).rgb*.38;
        reflection+=(texture2D(tDiffuse,uv+vec2(0.,blur)).rgb+
          texture2D(tDiffuse,uv-vec2(0.,blur)).rgb)*.22;
        reflection+=(texture2D(tDiffuse,uv+vec2(blur*.6,0.)).rgb+
          texture2D(tDiffuse,uv-vec2(blur*.6,0.)).rgb)*.09;
      }else{
        reflection=strips(normalize(ray+vec3(offset.x,0.,offset.y)*3.))*(.01+state.x+state.y*.24);
        vec2 imagePos=p+3.65*ray.xz/ray.y+offset*30.;
        vec2 redLamp=vec2(abs(imagePos.x)-3.64,mod(imagePos.y+6.,12.)-6.);
        reflection+=state.y*vec3(1.,.045,.014)*exp(-length(redLamp)*1.4);
      }
      vec2 column=vec2(abs(p.x)-4.5,mod(p.y+6.,12.)-6.);
      float occlusion=texture2D(shadows,p/vec2(18.,86.)+.5).r;
      occlusion*=smoothstep(-9.,-7.6,p.x);
      vec3 field=stationField(p,state);
      float outside=sideLight(worldPos);
      vec3 sky=vec3(.038,.133,.177)*outside;
      vec3 base=vec3(.006,.013,.019)*state.x+vec3(.002,.005,.010)*state.y;
      base+=field*vec3(.209,.249,.263)+sky*(.46*state.x+state.y);
      base+=vec3(.54,.35,.23)*headlamp(worldPos);
      base+=vec3(.31,.79,1.)*arcGlow(worldPos)*state.y;
      // The wet tile lobe catches the ceiling tubes and emergency beacons
      // even when their reflected geometry is sub-pixel at grazing angles.
      vec2 imagePos=p+ray.xz*(3.64/ray.y)+offset*4.;
      vec2 redLamp=vec2(abs(imagePos.x)-3.64,mod(imagePos.y+6.,12.)-6.);
      vec2 tubes=p+ray.xz*(4.42/ray.y)+offset*5.;
      float tubeDist=min(abs(abs(tubes.x)-2.7),abs(abs(tubes.x)-6.8));
      float bulb=exp(-abs(redLamp.x)*2.64-redLamp.y*redLamp.y*.15);
      float silk=exp(-tubeDist*3.77)*smoothstep(.06,1.45,abs(mod(tubes.y,6.)-3.));
      vec3 glints=(tubes.x>5.?vec3(1.,.69,.32):vec3(.48,.87,1.))*silk*state.x;
      glints+=vec3(1.,.043,.009)*state.y*bulb*1.55;
      base+=glints*(.037+.169*wet)*(.42+grit.g)*smoothstep(.06,.23,ray.y);
      base+=flare(worldPos)*vec3(.44,.206,.074);
      base+=trainLight*vec3(.55,.10,.02)*exp(-abs(p.x-8.76)*1.26);
      base+=doorLight*vec3(.1,.54,.57)*exp(-length(vec2(p.x-8.98,p.y+33.)));
      base*=.56+grit.r*.48+grit.b*.34;
      base*=mix(.86,1.16,texture2D(surface,(floor(tile)+.5)/256.).r);
      base*=1.-wet*.37;
      float strength=(.073+.47*wet+.087*noise.r)*(.54+pow(1.-ray.y,2.));
      vec3 result=(base*occlusion+reflection*strength*mix(.14,1.,occlusion))*(1.-.72*seam);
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
  const material = floor.material as THREE.ShaderMaterial
  Object.assign(material.uniforms, grid)
  const shadows = contactShadows()
  material.uniforms.shadows.value = shadows
  material.uniforms.surface.value = surface
  const render = floor.onBeforeRender
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  return {
    update(time: number, approaching: boolean, open: number) {
      material.uniforms.trainLight.value = approaching ? 0.56 + 0.44 * Math.cos(time * 6) : 0
      material.uniforms.doorLight.value = open
    },
    setReflections(enabled: boolean) {
      floor.onBeforeRender = enabled ? render : () => {}
      material.uniforms.live.value = enabled
    },
    dispose() {
      scene.remove(floor)
      surface.dispose()
      shadows.dispose()
      floor.dispose()
      floor.geometry.dispose()
    },
  }
}

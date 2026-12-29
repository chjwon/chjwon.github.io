import * as THREE from 'three'
import { tubeShader } from './station-fixtures'
import { crates, relays, radio, supplies, stationTubes } from './mission'
import { stationBanks } from './station-irradiance'

// One clock for the fixtures, their haze, reflected light and the floor.
// X = intro progress, Y/Z = elapsed recovery time per relay, W = game time.
export function powerUniforms(fog: THREE.Color) {
  const solids = [
    ...crates,
    ...relays.map((p) => [p.x, p.z, 1.14, 1.85, 0.82]),
    ...supplies.map((p) => [p.x, p.z, 0.59, 0.42, 0.41]),
    [radio.x, radio.z, 1, 1.1, 0.7],
  ]
  for (let z = -36; z <= 36; z += 12) for (const x of [-4.5, 4.5]) solids.push([x, z, 1.03, 5.6, 1.03])
  return {
    ...stationBanks(solids),
    tubePower: { value: new Float32Array(stationTubes.length).fill(1) },
    damagedTubes: { value: false },
    carriage: { value: -115 },
    arcs: { value: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1 },
    circuit: { value: new THREE.Vector4(1, -1, -1, 0) },
    muzzleLight: { value: new THREE.Vector4(0, 0, 0, 0) },
    hazeColor: { value: fog },
  }
}
export type PowerUniforms = ReturnType<typeof powerUniforms>

export const powerShader =
  tubeShader +
  `
  uniform vec4 circuit;
  uniform float carriage;
  uniform float arcs;
  // The exposed conductors at the low point of each tray momentarily
  // ionise the air. The same clock drives the emitter, walls and floor.
  // Intro fault in the live tube above the first patrol. A single
  // discharge, then cooling copper, timed to the second shot at 4.4 s.
  float fuseAge(){return (circuit.x-.326)*(4.4/.53);}
  float fault(vec3 p){
    float t=fuseAge();
    if(t<0. || t>.59)return 0.;
    vec3 d=p-vec3(-2.68,4.34,17.62);
    float arc=smoothstep(0.,.042,t)*exp(-t*8.);
    return arcs*arc*max(0.,7./(1.+dot(d,d)*.64)-.064);
  }
  float arcAge(float z){
    return mod(circuit.w+(29.-z)*.276,6.8);
  }
  float arcGlow(vec3 p){
    float z=p.z>17.?29.:p.z>-3.?6.:p.z>-22.?-12.:-32.;
    float t=arcAge(z);
    vec3 d=p-vec3(-5.47,3.48,z);
    float burst=smoothstep(0.,.077,t)*(1.-smoothstep(.09,.46,t));
    return arcs*burst*max(0.,1./(1.+dot(d,d)*.58)-.031);
  }
  uniform sampler2D stationNormal,stationBackup;
  vec3 stationField(vec2 p,vec2 state){
    vec2 uv=p/vec2(18.,86.)+.5;
    return texture2D(stationNormal,uv).rgb*state.x*tubePool(p)+texture2D(stationBackup,uv).rgb*state.y;
  }
  // Cold light entering between the canopy and the passing train. Use
  // the same oblique projection for the air, surfaces and glazed tiles.
  float sideLight(vec3 p) {
    float u=p.x-p.y*1.92;
    float z=p.z+p.y*.35;
    float strip=mod(z-1.5,12.)-3.;
    float window=exp(-strip*strip*.156)*smoothstep(-1.5,4.,u);
    float rib=1.-.63*exp(-abs(strip+.95)*9.);
    float train=smoothstep(46.,48.5,abs(carriage-z));
    return window*rib*train;
  }
  float headlamp(vec3 p){
    vec3 v=p-vec3(10.05,.63,carriage+48.45);
    vec2 q=v.xy/(.76+.22*max(0.,v.z));
    return exp(-dot(q,q)-abs(v.z)*.091)*smoothstep(-1.,1.,v.z);
  }
  uniform vec4 muzzleLight;
  uniform vec3 hazeColor;
  // Independent six-metre bays trip in sequence as the fault reaches the
  // player. Each relay then feeds a separate bank from its own position.
  vec2 powerAt(vec2 xz){
    float bay=floor(xz.y/6.)*6.+3.;
    float trip=.20+clamp((bay+39.)/78.,0.,1.)*.13;
    float initial=1.-smoothstep(trip,trip+.027,circuit.x);
    float wake=.52+.12*clamp((33.-bay)/72.,0.,1.);
    float emergency=smoothstep(wake,wake+.10,circuit.x);
    float a=abs(bay-13.)*.014;
    float b=abs(bay+16.)*.014;
    float left=smoothstep(a,a+.23,circuit.y);
    float right=smoothstep(b,b+.23,circuit.z);
    float mains=max(initial,mix(left,right,smoothstep(-1.85,1.85,xz.x)));
    return vec2(mains,emergency*(1.-mains));
  }
  float flare(vec3 p){
    vec3 d=p-muzzleLight.xyz;
    return muzzleLight.w*max(0.,3.6/(1.+dot(d,d))-.065);
  }
`

// Camera-facing shafts with a world-space vertical axis. A single indexed
// draw covers all lamps, including the additive halos and anamorphic streaks.
export function emergencyLamps(uniforms: PowerUniforms) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    mode: number[] = []
  function quad(x: number, y: number, z: number, kind: number) {
    const i = position.length / 3
    index.push(i, i + 1, i + 2, i, i + 2, i + 3)
    for (let j = 0; j < 4; j++) {
      position.push(x, y, z)
      uv.push(j === 0 || j === 3 ? -1 : 1, j < 2 ? 0 : 1)
      mode.push(kind)
    }
  }
  for (let z = -36; z <= 36; z += 12) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) quad(3.64 * side, 3.61, z, k)
      for (const dz of [-3, 3]) {
        quad(side * 2.7, 4.35, z + dz, 3)
        quad(side * 6.8, 4.35, z + dz, 3)
      }
    }
  }
  for (let z = -32; z <= 40; z += 12) quad(8.68, 4.31, z - 0.95, 4)
  for (const z of [-32, -12, 6, 29]) quad(-5.47, 3.48, z, 5)
  quad(-2.68, 4.34, 17.78, 6)
  const g = new THREE.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('kind', new THREE.Float32BufferAttribute(mode, 1))
  const m = new THREE.ShaderMaterial({
    uniforms,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      ${powerShader}
      attribute float kind;
      varying vec2 xy;
      varying vec3 tint;
      varying float beam;
      varying vec3 pos3;
      void main(){
        vec2 grid=powerAt(position.xz);
        vec3 p=position;
        xy=uv;
        float f=1.-uv.y;
        float d=length(cameraPosition-p);
        float visibility=smoothstep(1.,3.1,d)*exp(-d*d*.0008);
        bool strip=kind>2.5;
        beam=kind==0.||strip?1.:0.;
        float gain=strip?grid.x*.092*tubeAt(p.xz):grid.y*(.26+.051*sin(circuit.w*1.43+p.z));
        vec3 color=strip?(position.x>6.?vec3(1.,.68,.29):vec3(.68,.83,.87)):vec3(1.,.119,.029);
        tint=color*gain*visibility;
        pos3=p;
        if(kind>4.5){
          beam=0.;
          xy.y=uv.y*2.-1.;
          tint=vec3(.68,1.45,1.99)*(kind>5.5?fault(p):arcGlow(p)*grid.y)*visibility;
          vec4 pos=viewMatrix*vec4(p,1.);
          pos.xyz*=1.-clamp(.07/max(.01,-pos.z),0.,.09);
          pos.xy+=xy*.91;
          gl_Position=projectionMatrix*pos;
        }else if(kind>3.5){
          // Project a fan of light inward from the open side of the platform.
          beam=2.;
          float visible=smoothstep(46.,48.5,abs(carriage-position.z));
          tint=vec3(.14,.64,.96)*visible*visibility*(grid.y+grid.x*.74);
          p.y*=uv.y;
          p.x-=f*8.28;
          p.z+=uv.x*(1.07+f*1.33)+f*1.505;
          pos3=p;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        } else if(beam>.5){
          vec2 side=normalize(vec2(viewMatrix[0][0],viewMatrix[2][0])+vec2(.00001));
          p.xz+=side*uv.x*((strip?.66:.22)+f*1.93);
          if (!strip) p.x-=sign(position.x)*f*.89;
          p.y-=f*position.y;
          pos3=p;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        } else {
          xy.y=uv.y*2.-1.;
          vec4 pos=viewMatrix*vec4(p,1.);
          pos.xyz*=1.-clamp(.44/max(.01,-pos.z),0.,.18);
          pos.xy+=xy*(kind<1.5?vec2(2.38):vec2(2.68,.087));
          gl_Position=projectionMatrix*pos;
        }
      }`,
    fragmentShader: `
      varying vec2 xy;
      varying vec3 tint;
      varying float beam;
      varying vec3 pos3;
      uniform vec4 circuit;
      void main(){
        float density=pow(max(0.,1.-length(xy)),3.);
        if(beam>.5){
          float lateral=1.-xy.x*xy.x;
          float drift=sin(dot(pos3,vec3(1.,1.14,1.9))-circuit.w*.65);
          float smoke=.92+.1*drift+.09*sin(dot(pos3,vec3(1.7,2.1,1.))+.81*circuit.w);
          float fade=smoothstep(0.,.12,1.-xy.y)*smoothstep(0.,.16,xy.y);
          density=lateral*lateral*(.034+xy.y*.23)*fade*smoke;
          if(beam>1.5) {
            float ray=1.-.72*exp(-abs(xy.x+.37)*25.);
            density=lateral*lateral*(.029+.129*xy.y)*ray*fade*smoke;
          }
          density*=smoothstep(.7,2.4,distance(cameraPosition,pos3));
        }
        gl_FragColor=vec4(tint,density);
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(g, m)
}

// A single batch of line segments follows ballistic arcs. Sparks near the
// wire glow blue, then fade to amber as they cool.
export function cableSparks(uniforms: PowerUniforms, rng: () => number) {
  const points: number[] = [],
    velocity: number[] = []
  for (const z of [-32, -12, 6, 29, 17]) {
    const fault = z === 17
    for (let i = 0; i < (fault ? 156 : 46); i++) {
      const a = Math.PI * 2 * rng(),
        r = 0.27 + rng() * 2.35
      const speed = [Math.cos(a) * r, rng() * 2.1 - 0.77, Math.sin(a) * r, rng() * 0.31]
      for (let j = 0; j < 2; j++) {
        points.push(fault ? -2.7 : -5.47, fault ? 4.37 : 3.48, z)
        velocity.push(...speed)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setAttribute('velocity', new THREE.Float32BufferAttribute(velocity, 4))
  const m = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      ${powerShader}
      attribute vec4 velocity;
      varying vec3 hue;
      void main(){
        bool fault=position.z==17.;
        float t=(fault?fuseAge():arcAge(position.z))-velocity.w;
        float h=clamp(t-float(gl_VertexID%2)*.027,0.,1.28);
        vec3 p=position+velocity.xyz*h;
        if(fault){
          // Debris leaving the hot leads inherits the tray displacement
          // at its birth time. Part of the spray stays at the fixed lug.
          float u=velocity.w/.47;
          float a=step(0.,velocity.x)*.79*u*u*(1.033-.033*u*u);
          p+=vec3(.02+2.*(cos(a)-1.),-.03-2.*sin(a)-2.08*h,.64);
        }
        p.y-=h*h*4.9;
        if(fault && p.y<.015)p.y=.015-min(p.y,0.)*.24*exp(p.y*.68);
        float fade=(fault?1.:powerAt(position.xz).y)*arcs*step(.001,t)*(1.-smoothstep(.55,1.16,t))*step(.014,p.y);
        hue=mix(vec3(.81,1.55,2.8),vec3(1.9,.54,.084),smoothstep(.12,.48,h))*fade;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 hue;
      void main(){
        gl_FragColor=vec4(hue,1.);
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.LineSegments(g, m)
}

// Only suspended droplets inside a shaft, near a headlamp or directly in
// the muzzle flash are bright enough to resolve. Use world positions so
// the floor reflector and sight camera see the same particles.
export function suspendedMist(grid: PowerUniforms, rng: () => number) {
  const positions = new Float32Array(2700 * 3)
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = rng() * 17 - 8.5
    positions[i + 1] = rng() * 4.25
    positions[i + 2] = rng() * 84 - 42
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const m = new THREE.ShaderMaterial({
    uniforms: grid,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      ${powerShader}
      varying vec3 light;
      void main(){
        float t=circuit.w;
        vec3 p=position;
        float seed=p.x+p.z*1.81;
        p.y=mod(p.y-t*.14+.08*sin(t*1.4+seed),4.25);
        p.x+=.26*sin(seed+t*.78);
        p.z+=.35*cos(p.x+t*.4);
        vec2 state=powerAt(p.xz);
        float d=length(p-cameraPosition);
        float fade=(1.-smoothstep(6.,18.,d))*smoothstep(.28,1.24,d);
        float glint=.63+.34*sin(seed+t*1.88);
        vec3 color=vec3(.29,.64,1.)*sideLight(p)*(.12+state.y+.67*state.x);
        color+=vec3(.64,.81,.91)*.18*state.x*tubePool(p.xz);
        color+=vec3(1.,.46,.18)*(flare(p)+headlamp(p)+.12*state.y);
        color+=vec3(.43,.69,.99)*fault(p);
        light=color*glint*fade;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp(10./max(.7,d),1.5,6.);
      }`,
    fragmentShader: `
      varying vec3 light;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float h=max(0.,1.-dot(q,q));
        gl_FragColor=vec4(light,h*h*.69);
      }`,
  })
  return new THREE.Points(g, m)
}

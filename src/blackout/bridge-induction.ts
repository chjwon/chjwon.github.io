import * as T from 'three'
import { streamers } from './bridge-wave'
import {
  clamp,
  collapseCover,
  districts,
  roadSections,
  waveClearance,
  waveLead,
  waveSpeed,
  type Mission,
} from './mission'

// The wave passes through cover. Ground the discharge on each intact piece
// so players behind a barrier see the leading edge. The three safe landings
// and the rescue bus are isolated and must never act as collectors.
const concrete = districts[5].cover.filter((_, i) => !roadSections[5].includes(i))

// A short view-facing ribbon and its ejected droplets share one draw.
// Instance columns carry the two world-space contacts, time and intensity.
export function induction(scene: T.Object3D) {
  const flash = streamers(scene)
  const positions: number[] = [],
    indices: number[] = []
  const strand = (kind: number, count: number) => {
    let start = positions.length / 3
    for (let i = 0; i <= count; i++) {
      for (const side of [-1, 1]) positions.push(i / count, side, kind)
      if (i < count) indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2)
      start += 2
    }
  }
  strand(0, 25)
  strand(1, 17)
  for (let i = 0; i < 36; i++) strand(i + 2, 1)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  const shader = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `
      varying vec2 uv0;
      varying float alpha;
      varying float spray;
      float hash(float a){return fract(sin(a*97.05)*2376.347);}
      float jitter(float a,float t){
        float k=floor(t);
        return mix(hash(a+k),hash(a+k+1.),fract(t))-.5;
      }
      void main(){
        vec3 a=instanceMatrix[3].xyz;
        vec3 b=instanceMatrix[0].xyz;
        vec3 state=instanceMatrix[1].xyz;
        float age=state.x;
        float seed=state.z;
        float u=position.x,edge=position.y;
        float type=position.z;
        uv0=vec2(u,edge);
        spray=step(1.5,type);
        vec4 eye;
        if(type<1.5){
          float h=4.*u*(1.-u);
          float bend=state.y;
          float path=seed+u*14.+type*36.;
          vec3 p=mix(a,b,u);
          float random=jitter(path,age*28.);
          float twist=jitter(path+21.,age*31.);
          p.y+=h*(bend*(1.-type*.48)+.26*random+.065*sin(path*1.4+age*31.));
          p.xz+=h*vec2(.23*twist,.18*jitter(path+31.,age*29.));
          vec3 v=mat3(modelViewMatrix)*(b-a);
          vec2 normal=vec2(-v.y,v.x)/max(.1,length(v.xy));
          eye=modelViewMatrix*vec4(p,1.);
          eye.xy+=normal*edge*(.116+.058*h)*(1.-.43*type);
          alpha=instanceMatrix[2].x*(1.-type*.59)*(.8+.34*random);
        }else{
          float id=type+seed;
          float t=age-.16*hash(id*1.21);
          float yaw=hash(id+31.)*6.283;
          float launch=1.3+4.*hash(id+12.);
          float spread=1.+3.61*hash(id*2.);
          vec3 vel=vec3(sin(yaw)*spread,launch,cos(yaw)*spread);
          vec3 p=mix(a,b,hash(id))+vel*t;
          p.y-=8.6*t*t;
          vel.y-=17.2*t;
          eye=modelViewMatrix*vec4(p,1.);
          vec3 tangent=mat3(modelViewMatrix)*vel;
          vec2 normal=vec2(-tangent.y,tangent.x)/max(.01,length(tangent.xy));
          eye.xy+=edge*normal*(.009+.009*hash(id+23.))+(u-.5)*tangent.xy*.038;
          alpha=smoothstep(.0,.026,t)*(1.-smoothstep(.06,.46,t))*.89;
        }
        alpha*=smoothstep(.45,2.,-eye.z);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 uv0;
      varying float alpha;
      varying float spray;
      void main(){
        float k=abs(uv0.y);
        vec3 blue=vec3(.028,.34,1.1),ice=vec3(.86,1.,1.);
        vec3 corona=blue*exp(-k*3.4)+ice*(1.-smoothstep(.037,.15,k))*2.;
        vec3 spark=mix(blue,ice,.61)*(1.-k)*(1.-abs(uv0.x*2.-1.))*1.45;
        gl_FragColor=vec4(mix(corona,spark,spray),alpha);
      }`,
  })
  shader.forceSinglePass = true
  const discharge = new T.InstancedMesh(geo, shader, 24)
  discharge.frustumCulled = false
  discharge.instanceMatrix.setUsage(T.DynamicDrawUsage)
  discharge.renderOrder = 5
  scene.add(discharge)
  const matrix = new T.Matrix4()
  let front = 0
  function bridge(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    bend: number,
    age: number,
    strength: number,
  ) {
    if (age < 0 || age > 0.62 || discharge.count >= discharge.instanceMatrix.count) return
    matrix.set(dx, age, strength, x, dy, bend, 0, y, dz, x - z, 0, z, 0, 0, 0, 1)
    discharge.setMatrixAt(discharge.count++, matrix)
  }
  function strike(x: number, z: number, w: number, h: number, d: number) {
    const t = (front - z + d * 0.51 + 2.4) / waveSpeed
    if (t < 0 || t > 0.62) return
    const y = h + 0.047
    const at = z + T.MathUtils.clamp(front - z, -d * 0.51, d * 0.51)
    const life = clamp(t * 9) * (1 - T.MathUtils.smoothstep(t, 0.21, 0.35))
    bridge(x - w * 0.44, y, at, x + w * 0.44, y, at, 0.36, t, life)
  }
  return (m: Mission, reduced: boolean) => {
    discharge.count = 0
    discharge.visible = false
    front = (m.waveZ ?? -49) + waveLead
    flash(!reduced && m.waveZ !== null, front, m.time)
    if (m.waveZ === null || reduced) return
    for (const [x, z, w, h, d] of concrete) strike(x, z, w, h, d)
    if (m.bossPhase === 2) for (const [x, z, w, h, d] of collapseCover) strike(x, z, w, h, d)
    for (const { bounds: b, broken } of m.barriers)
      if (!broken) strike((b.x1 + b.x2) / 2, (b.z1 + b.z2) / 2, b.x2 - b.x1, b.y2, b.z2 - b.z1)
    // Arcs up the steel arch launch a shower back onto the shoulder.
    for (let z = -42; z <= 42; z += 6) {
      const t = (front - z + 3) / waveSpeed
      if (t < 0 || t > 0.62) continue
      const life = clamp(t * 8) * (1 - T.MathUtils.smoothstep(t, 0.2, 0.38))
      for (const side of [-1, 1]) {
        bridge(9.41 * side, waveClearance, front, 10.43 * side, 2.83, z, 0.38, t, life)
      }
    }
    discharge.visible = discharge.count > 0
    if (discharge.visible) discharge.instanceMatrix.needsUpdate = true
  }
}

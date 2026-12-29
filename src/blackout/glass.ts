import * as T from 'three'
import { model, stationFinish } from './asset'
import { sequence } from './bridge-mesh'
import { common, type mallMaterials } from './mall-scene'
import { mallWindows, type Mission, type Point } from './mission'

type Pane = (typeof mallWindows)[number]
type Uniforms = ReturnType<typeof mallMaterials>['uniforms']
const { clamp } = T.MathUtils

// +Z is always towards the player. Use the simulation's rectangles for
// the glass, so an oblique round and its fracture meet at the same place.
function local(pane: Pane, p: Point) {
  const x = Math.abs(pane.x) === 9 ? Math.sign(pane.x) * (p.z - pane.z) : p.x - pane.x
  return new T.Vector2(x, p.y - pane.y)
}

// Grow a web from the true contact point to a jittered subdivision of
// all four edges. Adjacent cells share vertices until the sheet lets go.
// The second impact ejects these same pieces instead of re-cutting them.
function cut(pane: Pane, index: number, hit?: T.Vector2, blast?: T.Vector2) {
  const random = sequence(1983 + 31 * index)
  const x = pane.w / 2,
    y = pane.h / 2
  const corners = [new T.Vector2(-x, -y), new T.Vector2(x, -y), new T.Vector2(x, y), new T.Vector2(-x, y)]
  const xyz: number[] = [],
    edge: number[] = [],
    strength: number[] = []
  const pivot: number[] = [],
    impulse: number[] = []
  const ring = [0, 0.036, 0.1, 0.19, 0.35, 0.55, 0.74, 0.88, 1]
  function cell(poly: T.Vector2[], level: number, outer = true) {
    const center = new T.Vector2()
    for (const v of poly) center.add(v)
    center.divideScalar(poly.length)
    const seed = random()
    const root = outer && level === ring.length - 1 && seed < 0.69
    const delta = blast ? center.clone().sub(blast) : new T.Vector2()
    const distance = delta.length()
    const energy = 0.56 + 2.4 / (1 + distance * 2.6)
    delta.normalize().multiplyScalar(energy * (0.28 + random() * 0.97))
    const vx = delta.x * 0.68 + (random() - 0.5) * 1.18
    const vy = delta.y * 0.74 + random() * 1.54
    const vz = energy * (0.39 + random() * 1.1)
    const delay = 0.039 * distance + 0.07 * seed
    // Each edge carries a coverage weight. Suppress triangulation seams
    // inside the quads and leave some radial branches almost invisible.
    const radial = level === 0 ? 0 : 0.17 + 0.78 * random()
    const cross = level === 0 ? 0 : level < 3 ? 0.86 : random() > 0.56 ? 0.33 : 0.05
    for (let k = 1; k < poly.length - 1; k++) {
      const points = [poly[0], poly[k], poly[k + 1]]
      for (let j = 0; j < 3; j++) {
        xyz.push(points[j].x, points[j].y, 0)
        edge.push(+(j === 0), +(j === 1), +(j === 2))
        strength.push(
          k === 1 ? cross : radial,
          k + 2 === poly.length ? (k === 1 ? radial : cross) : 0,
          k === 1 ? radial : 0,
        )
        pivot.push(center.x, center.y, seed)
        impulse.push(vx, vy, vz, root || !blast ? -1 : delay)
      }
    }
  }

  if (hit) {
    const origin = new T.Vector2(clamp(hit.x, -x + 0.008, x - 0.008), clamp(hit.y, -y + 0.008, y - 0.008))
    const paths: T.Vector2[][] = []
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i],
        b = corners[(i + 1) % 4]
      for (let j = 0; j < 8; j++) {
        const f = (j + (j ? 0.62 * (random() - 0.5) : 0)) / 8
        const ray = [origin]
        for (let k = 1; k < ring.length; k++) {
          const r = ring[k]
          const jitter = r === 1 ? 0 : random() - 0.5
          const tip = a.clone().lerp(b, clamp(f + jitter * 0.052, 0, 1))
          ray.push(origin.clone().lerp(tip, r + jitter * Math.min(r, r - ring[k - 1]) * 0.85))
        }
        paths.push(ray)
      }
    }
    for (let i = 0; i < paths.length; i++) {
      const a = paths[i],
        b = paths[(i + 1) % paths.length]
      cell([origin, a[1], b[1]], 1)
      for (let k = 2; k < ring.length; k++) {
        const quad = [a[k - 1], a[k], b[k], b[k - 1]]
        if (random() < 0.37) {
          cell(quad.slice(0, 3), k)
          cell([quad[0], quad[2], quad[3]], k, false)
        } else cell(quad, k)
      }
    }
  } else cell(corners, 0)

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('edge', new T.Float32BufferAttribute(edge, 3))
  g.setAttribute('strength', new T.Float32BufferAttribute(strength, 3))
  g.setAttribute('pivot', new T.Float32BufferAttribute(pivot, 3))
  g.setAttribute('impulse', new T.Float32BufferAttribute(impulse, 4))
  if (blast) g.boundingSphere = new T.Sphere(new T.Vector3(0, -0.53, 0.9), 4.7)
  return g
}

const vertexShader = `
  attribute vec3 edge, strength, pivot;
  attribute vec4 impulse;
  uniform vec4 impact;
  uniform vec3 sheet;
  varying vec3 world, bary, weight;
  varying vec2 pane;
  varying float seed, falling;
  mat2 turn(float r){float c=cos(r),s=sin(r);return mat2(c,-s,s,c);}
  void main(){
    pane=position.xy; bary=edge; weight=strength;
    seed=pivot.z; falling=0.;
    vec3 p=position;
    if(impulse.w>=0. && impact.z>impulse.w){
      // Ballistic arc, inelastic first bounce, then lie flat. Point
      // motion and angular phase are functions of simulation time, so
      // they remain deterministic through pauses and checkpoint restores.
      float age=impact.z-impulse.w;
      float h=pivot.y+sheet.z;
      float speed=sqrt(impulse.y*impulse.y+19.62*h);
      float touch=(impulse.y+speed)/9.81;
      float t=min(age,touch);
      float rebound=speed*(.08+.21*seed);
      float flight=2.*rebound/9.81;
      float after=clamp(age-touch,0.,flight);
      float lift=max(0.,h+(impulse.y-4.905*t)*t)+(rebound-4.905*after)*after;
      float settle=smoothstep(touch*.78,touch+flight,age);
      vec3 q=vec3((position.xy-pivot.xy)*(1.-.12*settle),0.);
      q.xy=turn((t+after*.37)*(seed-.5)*31.)*q.xy;
      float omega=3.+seed*9.;
      float resting=1.5707963+3.14159265*floor(touch*omega/3.14159265);
      q.yz=turn(mix(t*omega,resting,settle))*q.yz;
      q.xz=turn((t+after*.62)*(.5-seed)*21.)*q.xz;
      vec2 shift=impulse.xz*(t+.46*after);
      p=vec3(pivot.x+shift.x,max(.006, lift+q.y+.007+seed*.009)-sheet.z,max(.04,shift.y+q.z))+vec3(q.x,0.,0.);
      falling=1.+settle;
    }
    world=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`

const fragmentShader = `
  ${common}
  uniform vec4 impact;
  uniform vec3 sheet;
  varying vec3 bary, weight;
  varying vec2 pane;
  varying float seed, falling;
  void main(){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 v=normalize(cameraPosition-world);
    vec3 grain=texture2D(relief,pane*vec2(1.4,.25)).rgb;
    vec2 edgeDistance=sheet.xy*.5-abs(pane);
    float rim=exp(-75.*min(edgeDistance.x,edgeDistance.y));
    float dist=length(pane-impact.xy);
    float broken=step(1.5,impact.w);
    float reveal=step(.5,impact.w)*smoothstep(-.08,.025,impact.z*17.-dist+broken*4.);
    vec3 facets=(1.-smoothstep(vec3(.0),max(fwidth(bary),vec3(.0001))*(1.1+.35*broken),bary));
    vec3 s=facets*mix(weight,step(vec3(.001),weight),broken);
    float crack=max(s.x,max(s.y,s.z))*reveal;
    float crush=(1.-smoothstep(.002,.068,dist))*reveal*(1.-broken);
    float chip=max(0.,falling-1.);
    vec3 r=reflect(-v,normalize(n+vec3(grain.rg-.5,0.)*.035+(seed-.5)*reveal*vec3(.023,.031,.022)));
    float f=pow(max(0.,1.-dot(n,v)),3.);
    vec3 sky=vec3(.056,.13,.157);
    if(r.y>.01){
      vec2 hit=world.xz+r.xz*(3.45-world.y)/r.y;
      float strip=exp(-abs(abs(hit.x)-2.46)*9.);
      float grid=exp(-abs(mod(hit.y+3.,6.)-3.)*9.);
      sky+=tubeLight(hit.y)*(1.28*strip+.4*grid+.027);
    }
    if(abs(r.x)>.04){
      vec2 hit=world.yz+r.yz*(sign(r.x)*8.78-world.x)/r.x;
      sky+=shopHue(hit.y)*(.16+exp(-abs(hit.x-2.59)*14.));
    }
    float beam=state.x*pow(max(0.,dot(-v,direction)),89.);
    float flare=pow(max(0.,dot(v,r)),93.)*(beam+.21*state.y);
    float light=.48+.34*mains(world.z)+beam*.36;
    float glint=mix(1.,.3+seed*.52+f*.22,broken);
    float edge=max(rim*.67,max(crack*glint,crush));
    float dust=.16*grain.b+rim*.13;
    vec3 tint=mix(sky*light+vec3(.5,.65,.67)*flare,vec3(.66,.9,1.)*light,edge);
    tint+=vec3(.74,.9,1.)*(f*falling*.38+crush*.82);
    tint*=1.-(1.-smoothstep(.006,.012,dist))*reveal*(1.-broken);
    tint*=1.-.42*chip;
    float opacity=.18+dust+f*.5+edge*.71+falling*.19+flare*.41;
    gl_FragColor=vec4(haze(tint),clamp(opacity,0.,.95));
    #include <colorspace_fragment>
  }`

export function shopWindows(group: T.Group, probe: T.Texture | null, backup: T.Mesh, uniforms: Uniforms) {
  group.add(backup)
  const ready = model(group, 'glass', (kit) => {
    stationFinish(kit, probe)
    const glass = kit.getObjectByName('ArcadeFrame')!
    const lights = new T.MeshBasicMaterial({ vertexColors: true })
    kit.traverse((o) => {
      if (o instanceof T.Mesh && o.material.name === 'Diffuser') o.material = lights
    })
    for (const [i, name] of ['Optician', 'Vinyl', 'Studio'].entries()) {
      const display = kit.getObjectByName(name)!
      const frame = i === 0 ? glass : glass.clone()
      const { x, z } = mallWindows[i * 3 + 1]
      for (const unit of [frame, display]) {
        unit.rotation.y = (-Math.sign(x) * Math.PI) / 2
        unit.position.set(x, 0, z)
        group.add(unit)
      }
    }
    backup.visible = false
  })
  const panes = mallWindows.map((pane, i) => {
    const sheet = new T.Vector3(pane.w, pane.h, pane.y)
    const impact = new T.Vector4(0, 0, 0, 0)
    const material = new T.ShaderMaterial({
      uniforms: { ...uniforms, sheet: { value: sheet }, impact: { value: impact } },
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    })
    material.forceSinglePass = true
    const mesh = new T.Mesh(cut(pane, i), material)
    mesh.name = 'DisplayGlass' + i
    mesh.position.set(pane.x, pane.y, pane.z)
    if (Math.abs(pane.x) === 9) mesh.rotation.y = (-Math.sign(pane.x) * Math.PI) / 2
    group.add(mesh)
    return { mesh, impact, birth: 0 }
  })
  let previous: Mission | undefined
  function update(m: Mission) {
    const reset = previous !== m
    for (const [i, part] of panes.entries()) {
      const hit = m.crackedWindows.get(i)
      const burst = m.brokenWindows.get(i)
      const phase = burst ? 2 : hit ? 1 : 0
      if (part.impact.w !== phase || (reset && phase)) {
        const pane = mallWindows[i]
        const at = hit ?? burst
        const source = at && local(pane, at)
        part.mesh.geometry.dispose()
        part.mesh.geometry = cut(pane, i, source, burst && local(pane, burst))
        part.birth = reset ? m.time - 3 : m.time
        part.impact.set(source?.x ?? 0, source?.y ?? 0, 0, phase)
      }
      part.impact.z = m.time - part.birth
    }
    previous = m
  }
  return { ready, update }
}

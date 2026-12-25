import * as T from 'three'
import type { Mission } from './mission'
import { Batch, finish, lamps } from './bridge-mesh'

const steel = 0x525d68,
  black = 0x101620,
  graphite = 0x273340,
  silver = 0x92989e,
  bone = 0xd8d2c6
const vermilion = 0xdb3219,
  caution = 0xff9b21,
  plasma = 0xff2c08,
  tau = Math.PI * 2

function armor(hull: Batch, lit: Batch) {
  // Counter-rotating turbines are carried on articulated swept nacelles.
  hull.box(0, 0.036, -0.409, 2.71, 1.787, 2.19, graphite, 0, true)
  hull.box(0, 0.375, -0.71, 2.27, 1.414, 2.256, bone, 0, true)
  hull.box(0, -0.73, -0.28, 1.997, 0.894, 2.57, black, 0, true)
  hull.box(0, -1.094, -0.15, 1.77, 0.46, 1.969, graphite, 0, true)
  hull.box(0, -1.249, 0.02, 1.33, 0.234, 1.387, steel, 0, true)
  hull.box(0, 1.03, -0.76, 1.246, 0.29, 1.423, black, 0, true)
  for (let i = -4; i <= 4; i++) hull.box(i * 0.122, 1.194, -0.748, 0.06, 0.044, 1.029, steel)
  hull.box(0, 0.16, -1.828, 1.826, 1.26, 0.269, black, 0, true)
  for (let k = 0; k < 8; k++) hull.box(0, 0.057 + k * 0.079, -1.989, 1.6, 0.034, 0.086, steel)
  lit.box(0, -0.231, -2, 1.38, 0.071, 0.027, plasma)
  const cylinder = (paint: number, z: number, r: number, back: number, d: number, n = 24) => {
    hull.part(new T.CylinderGeometry(r, back, d, n), paint, 0, 0, z, [Math.PI / 2, 0, 0])
  }
  cylinder(graphite, 0.334, 1.06, 1.333, 1.73, 12)
  cylinder(steel, 1.087, 1.048, 1.135, 0.157)
  cylinder(black, 1.23, 1.001, 1.049, 0.263, 32)
  cylinder(steel, 1.338, 0.938, 0.951, 0.072, 32)
  cylinder(black, 1.354, 0.899, 0.905, 0.076, 40)
  for (let k = 0; k < 32; k++) {
    const a = (k * tau) / 32
    hull.box(1.049 * Math.cos(a), 1.049 * Math.sin(a), 1.166, 0.15, 0.106, 0.324, k % 4 ? graphite : bone, a)
    lit.part(new T.RingGeometry(0.858, 0.887, 5, 1, a, 0.149), plasma, 0, 0, 1.402)
  }
  for (const side of [-1, 1]) {
    const x = side * 1.17
    // Layered ballistic cheeks and bolted jaw.
    hull.box(0.721 * side, 1.054, 0.532, 1.536, 0.413, 1.407, bone, 0.209 * side, true)
    hull.box(0.637 * side, 0.976, 0.772, 1.281, 0.17, 1.139, black, 0.209 * side, true)
    hull.box(0.856 * side, 1.126, 1.248, 0.224, 0.33, 0.034, vermilion, 0.209 * side)
    hull.box(0.55 * side, 1.068, 1.247, 0.078, 0.342, 0.031, vermilion, 0.209 * side)
    hull.box(x, 0.027, 0.649, 0.498, 1.68, 1.118, graphite, -0.213 * side, true)
    hull.box(x, 0.08, 0.961, 0.322, 1.324, 0.567, bone, -0.213 * side, true)
    hull.box(1.178 * side, 0.14, 1.251, 0.194, 0.696, 0.046, black, -0.213 * side)
    for (let k = -2; k <= 2; k++) {
      hull.box((1.174 + k * 0.026) * side, 0.124 + 0.103 * k, 1.296, 0.165, 0.048, 0.039, steel, -0.213 * side)
    }
    lit.box(1.267 * side, 0.544, 1.268, 0.142, 0.057, 0.072, plasma, -0.213 * side)
    hull.box(0.706 * side, -1.026, 0.641, 1.214, 0.378, 0.78, graphite, -0.181 * side, true)
    lit.box(0.681 * side, -0.97, 1.042, 0.777, 0.064, 0.043, plasma, -0.181 * side)
    // Stabiliser fins, external bracing, ram air intakes.
    hull.box(x, 1.081, -1.022, 0.175, 1.34, 1.02, steel, -0.42 * side, true)
    hull.box(side * 1.374, 1.593, -1.014, 0.206, 0.124, 1.041, caution, -0.42 * side)
    hull.box(side * 1.613, 0.09, -0.481, 0.814, 1.303, 2.38, black, 0, true)
    hull.box(side * 1.681, 0.303, -0.16, 0.911, 0.956, 1.681, steel, 0, true)
    hull.box(side * 1.681, 0.292, 0.689, 0.573, 0.603, 0.12, black)
    for (let j = -2; j <= 2; j++) hull.box(side * 1.681, 0.271 + j * 0.109, 0.764, 0.552, 0.044, 0.057, graphite)
    hull.box(side * 2.105, 0.442, -0.344, 1.059, 0.473, 2.183, bone, 0.39 * side, true)
    hull.box(side * 2.25, 0.496, -0.413, 0.165, 0.498, 2.194, vermilion, 0.39 * side)
    hull.beam([side * 1.26, 0.61, -0.91], [side * 2.81, 1.02, -1.187], 0.192, 0.28, graphite)
    hull.beam([side * 1.23, -0.81, -0.19], [side * 2.387, 0.315, 0.253], 0.156, 0.179, silver)
    // Twin rotary cannons below the armoured nacelles.
    const mx = side * 1.68,
      my = -0.795
    hull.box(mx, my, -0.008, 0.891, 0.743, 1.726, graphite, 0, true)
    hull.box(mx + side * 0.346, my, 0.03, 0.327, 0.689, 1.524, bone, 0, true)
    hull.box(mx + side * 0.367, my, 0.331, 0.334, 0.723, 0.147, vermilion)
    for (const [z, r, d, paint] of [
      [0.764, 0.404, 0.364, black],
      [0.98, 0.362, 0.126, steel],
      [1.081, 0.308, 0.141, graphite],
      [1.48, 0.31, 0.18, black],
      [1.574, 0.28, 0.052, steel],
    ]) {
      hull.part(new T.CylinderGeometry(r, r, d, 12), paint, mx, my, z, [Math.PI / 2, 0, 0])
    }
    for (let j = 0; j < 6; j++) {
      const angle = (j * tau) / 6
      const bx = mx + 0.168 * Math.sin(angle),
        by = my + 0.168 * Math.cos(angle)
      hull.part(new T.CylinderGeometry(0.081, 0.081, 0.633, 8), graphite, bx, by, 1.36, [Math.PI / 2, 0, 0])
      lit.part(new T.CircleGeometry(0.049, 8), plasma, bx, by, 1.685)
    }
  }
}

function turbine() {
  const cowl = new Batch(),
    vents = new Batch(),
    blades = new Batch()
  cowl.part(new T.CylinderGeometry(1.043, 1.135, 0.56, 32, 1, true), graphite, 0, 0, 0)
  cowl.part(new T.CylinderGeometry(1.117, 1.163, 0.244, 32, 1, true), bone, 0, -0.038, 0)
  cowl.part(new T.CylinderGeometry(0.878, 0.854, 0.571, 32, 1, true), black, 0, 0, 0)
  for (const side of [-1, 1]) {
    cowl.part(new T.RingGeometry(0.858, side === 1 ? 1.052 : 1.146, 32), steel, 0, 0.28 * side, 0, [
      (-side * Math.PI) / 2,
      0,
      0,
    ])
    vents.part(new T.RingGeometry(0.892, 0.924, 32), plasma, 0, 0.292 * side, 0, [(-side * Math.PI) / 2, 0, 0])
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    cowl.part(new T.BoxGeometry(0.14, 0.481, 0.164), graphite, Math.sin(a) * 1.092, 0.025, Math.cos(a) * 1.092, [
      0,
      a,
      0,
    ])
    vents.part(new T.BoxGeometry(0.099, 0.098, 0.027), plasma, Math.sin(a) * 1.182, 0.007, Math.cos(a) * 1.182, [
      0,
      a,
      0,
    ])
    blades.part(
      new T.BoxGeometry(0.166, 0.071, 0.713),
      j % 2 ? silver : steel,
      Math.sin(a) * 0.477,
      0.002,
      Math.cos(a) * 0.477,
      [0, a, 0.482],
    )
  }
  cowl.part(new T.CylinderGeometry(0.187, 0.264, 0.912, 14), graphite, 0, 0.016, 0)
  cowl.part(new T.CylinderGeometry(0.13, 0.183, 0.107, 14), silver, 0, 0.489, 0)
  vents.part(new T.CylinderGeometry(0.273, 0.21, 0.086, 16), plasma, 0, -0.368, 0)
  cowl.box(0, -0.201, 0, 1.762, 0.133, 0.095, black)
  cowl.box(0, -0.201, 0, 0.095, 0.133, 1.762, black)
  const joint = new T.Group()
  const shell = cowl.mesh(finish())
  shell.material.side = T.DoubleSide
  const fan = blades.mesh(finish())
  joint.add(shell, vents.mesh(lamps(2.4)), fan)
  return { joint, fan }
}

function energy() {
  // Concentric plasma channels accelerate as the emitter charges.
  const eye = new T.Mesh(
    new T.CircleGeometry(0.85, 56),
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, charge: { value: 0 } },
      vertexShader: `varying vec2 v;
    void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec2 v;uniform float t,charge;
      void main(){
        float r=length(v),a=atan(v.y,v.x);
        float shutter=sin(a*34.+t*3.+r*2.5)*.5+.5;
        float iris=exp(-abs(r-.819)*39.)*shutter+exp(-abs(r-.583)*72.);
        float core=exp(-r*r*(18.-charge*9.));
        float volts=pow(.5+.5*cos(a*11.+t*4.-r*23.),4.);
        vec3 c=vec3(.32,.006,.002)+vec3(1.,.076,.009)*(iris+.7*volts+1.69*core);
        c+=vec3(1.,.37,.058)*(2.4*core+charge*volts);
        c+=vec3(1.,.95,.784)*pow(core,2.35)*4.;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  eye.position.z = 1.405
  const field = new T.Mesh(
    new T.SphereGeometry(1, 64, 40),
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, impact: { value: 0 }, intensity: { value: 1 } },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `varying vec3 localPos;varying float fresnel;
      void main(){
        localPos=position;
        vec4 p=modelViewMatrix*vec4(position,1.);
        fresnel=1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec3 localPos;varying float fresnel;uniform float t,impact,intensity;
      void main(){
        vec2 coord=vec2(atan(localPos.x,localPos.z),asin(localPos.y)*.77)*8.;
        vec2 cell=vec2(1.,1.73205);
        vec2 a=mod(coord,cell)-cell*.5,b=mod(coord-cell*.5,cell)-cell*.5;
        vec2 id=abs(dot(a,a)<dot(b,b)?a:b);
        float edge=smoothstep(.439,.496,max(id.x,dot(id,vec2(.5,.866))));
        float sweep=pow(max(.0,cos(localPos.y*5.-t*2.1)),14.);
        float rim=pow(fresnel,2.1);
        float factor=.019+rim*.54+(.079+.38*rim+.24*sweep)*edge+.23*sweep*rim;
        gl_FragColor=vec4(vec3(.094,.704,1.),intensity*factor+impact*.26);
      }`,
    }),
  )
  field.scale.set(4.87, 2.91, 3.18)
  const glow = new T.Mesh(
    new T.PlaneGeometry(7, 5.2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { charge: { value: 0 } },
      vertexShader: `varying vec2 uvLight;
      void main(){uvLight=uv*2.-1.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `
      varying vec2 uvLight;uniform float charge;
      void main(){
        float spike=exp(-abs(uvLight.y)*128.-abs(uvLight.x)*3.);
        float halo=exp(-length(uvLight)*5.4);
        gl_FragColor=vec4(vec3(1.,.097+charge*.31,.014),(halo+.77*spike)*(1.29+charge*2.76));
      }`,
    }),
  )
  glow.position.z = 1.942
  return { eye, field, glow }
}

export function createCarrier(scene: T.Scene) {
  const body = new Batch(),
    lights = new Batch()
  armor(body, lights)
  const shell = body.mesh(finish())
  const lampsMesh = lights.mesh(lamps(2.3))
  const rig = new T.Group(),
    frame = new T.Group()
  const { field, eye, glow } = energy()
  frame.add(shell, lampsMesh, eye, glow)
  rig.add(frame, field)
  scene.add(rig)
  const fans = [-1, 1].map((side) => {
    const { joint, fan } = turbine()
    joint.position.set(side * 3.232, 0.757, -0.337)
    joint.rotation.set(0.287, 0, 0.315 * side)
    frame.add(joint)
    return { joint, fan, side }
  })
  const emitter = new T.PointLight(0xff5228, 1, 8)
  emitter.position.set(0, 0, 2.08)
  frame.add(emitter)
  let spin = 0
  return (m: Mission, dt: number, camera: T.PerspectiveCamera) => {
    const foe = m.boss ?? m.wreck?.body
    rig.visible = !!foe
    if (!foe) return
    rig.position.copy(foe)
    rig.rotation.y = foe.yaw
    const fall = m.wreck?.age ?? 0
    frame.rotation.z = 0.044 * Math.sin(1.76 * m.time) + 0.035 * foe.damage - 0.52 * fall
    frame.position.z = -foe.flash * 0.146
    // Damaged engines overspeed, and the cooling fins glow between shots.
    const phase = m.bossPhase / 2
    const unstable = phase * (0.42 + 0.58 * Math.sin(m.time * 9) ** 2)
    spin = (spin + dt * (19 + phase * 7)) % tau
    for (const { joint, fan, side } of fans) {
      fan.rotation.y = spin * side
      joint.rotation.x = 0.298 + 0.092 * Math.sin(m.time * 2.4 + side) + 0.123 * foe.charge
    }
    const heat = m.wreck ? 1.4 * Math.cos(fall * 23) ** 2 : foe.charge ** 2 + foe.flash * 0.8 + 0.17 * unstable
    lampsMesh.material.color.setRGB(2.3 + unstable * 5, 2.3 + heat * 8, 2.3)
    frame.rotation.x = 0.021 * Math.sin(m.time * 2.7) + unstable * 0.038 + 0.62 * fall
    emitter.intensity = 1.27 + heat * 6.34
    shell.material.emissive.setRGB(
      0.009 + foe.damage * 0.76 + unstable * 0.082,
      0.012 + foe.damage * 0.173,
      0.019 + 0.04 * foe.damage,
    )
    eye.material.uniforms.t.value = m.time
    eye.material.uniforms.charge.value = glow.material.uniforms.charge.value = heat
    field.visible = m.power < 2 && camera.position.distanceTo(rig.position) > 2.81
    field.material.uniforms.t.value = m.time
    field.material.uniforms.impact.value = foe.damage
    field.material.uniforms.intensity.value =
      m.rebootPylon >= 0 ? 0.78 + Math.sin(m.time * 5) * 0.16 : m.power === 0 ? 0.8 : 0.54
  }
}

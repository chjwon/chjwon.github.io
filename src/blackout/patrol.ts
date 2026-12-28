import * as T from 'three'
import { model } from './asset'
import { patrolLensDepth, patrolPitch, type Enemy, type Point } from './mission'

const { clamp, smoothstep, damp } = T.MathUtils

// The glass, iris blades and the ring behind them have different depths.
// Bend the view vector in the convex cover so the pupil shifts under glass.
function cameraLens() {
  const u = {
    drive: { value: new T.Vector4() },
    fracture: { value: new T.Vector3() },
    tint: { value: new T.Color() },
  }
  const material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `
      varying vec2 q;varying vec3 eye;
      void main(){
        q=uv*2.-1.;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=normalize(-p.xyz)*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 q;varying vec3 eye;
      uniform vec4 drive;
      uniform vec3 tint,fracture;
      float band(float x,float w){return 1.-smoothstep(w,w+max(.008,fwidth(x)),abs(x));}
      void main(){
        float power=drive.x,lock=drive.y,t=drive.z;
        vec3 v=normalize(eye);
        float radius=length(q);
        vec2 g=q*(.88+.12*radius*radius)+v.xy*.21;
        float r=length(g);
        float a=atan(g.y,g.x);
        float aperture=.045+power*(.23-.115*lock);
        float sector=6.283185/9.;
        float leaf=mod(a+aperture*2.1+r*.85,sector)-.5*sector;
        float edge=aperture/max(.1,cos(leaf));
        float groove=band(r-edge,.009)+.42*band(r-.5,.012)+.12*band(r-.6,.004);
        float blades=.055+.028*leaf+.02*cos(a*9.+r*4.);
        vec3 metal=vec3(.55,.77,.85)*blades*(.31+.69*power);
        float stop=1.-smoothstep(edge-.006,edge+.012,r);
        vec3 color=metal+vec3(.13,.22,.29)*groove;
        color*=1.-.8*band(leaf,.009);
        color=mix(color,vec3(.002,.005,.008),stop);
        float arc=atan(q.y,q.x);
        float ticks=step(-.26,cos(arc*44.));
        float gauge=band(radius-.878,.026)*step(.25,abs(sin(arc*3.+.23)));
        float hot=exp(-3.*r*r/max(.002,edge*edge));
        float focus=.5+.5*cos(arc-t*1.63);
        float index=band(radius-.773,.023)*ticks*(.18+pow(focus,11.));
        color+=power*tint*(.07+stop*1.65+groove*.42+gauge*1.8+index+.77*exp(-r*r*4.));
        color+=vec3(1.,.86,.64)*power*(hot*4.+lock*.74*stop);
        // Distinct soft window and tube highlights stay in the cold glass
        // when power is cut. They follow the eye rather than the HUD.
        vec2 reflection=q+.53*v.xy;
        float stripe=reflection.y-.54+.26*reflection.x+.29*dot(reflection,reflection);
        float glint=exp(-abs(stripe)*34.)+.47*exp(-abs(stripe-.12)*37.);
        color+=vec3(.42,.68,1.)*(glint*(1.-smoothstep(.02,.53,q.x))+.055*radius*radius)*(.42+.58*drive.w);
        color+=vec3(.023,.055,.075)*band(radius-.95,.009);
        if(fracture.z>.5){
          vec2 delta=q-fracture.xy;
          float f=length(delta);
          float angle=atan(delta.y,delta.x);
          float grain=sin(angle*7.+1.8)*.93+sin(angle*3.)*.57;
          float crack=angle*6.+grain+sin(f*14.+grain*13.)*.18+sin(f*40.+angle)*.062;
          float edge=abs(sin(crack));
          float seam=(1.-smoothstep(.008,.036+fwidth(f),edge*f))*(1.-smoothstep(.25,1.54,f));
          float star=1.-smoothstep(.035,.176,f+.019*grain);
          color*=1.-.89*star-.31*seam;
          color+=vec3(.47,.73,.88)*(.86*seam+.39*star)*(.86+.45*glint);
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
  const lens = new T.Mesh(new T.CircleGeometry(0.172, 56), material)
  lens.position.z = patrolLensDepth
  return { lens, u }
}

function mountPatrol(source: T.Group, heavy: boolean, probe: T.Texture | null) {
  const craft = source.clone(true)
  craft.visible = true
  const head = craft.getObjectByName('Patrol_Gimbal')!
  const armor = craft.getObjectByName('Patrol_Armor')!
  armor.visible = heavy
  const { lens, u } = cameraLens()
  head.add(lens)
  const lights = new T.MeshBasicMaterial({ fog: false })
  craft.getObjectByName('Patrol_Lights')!.traverse((part) => {
    if (part instanceof T.Mesh) part.material = lights
  })
  // Geometry and maps stay shared across the pool. Keep only damage
  // emission and local environment intensity unique to this airframe.
  const layers = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
  craft.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    let copy = layers.get(o.material)
    if (!copy) {
      copy = o.material.clone()
      copy.envMap = probe
      layers.set(o.material, copy)
    }
    o.material = copy
  })
  const ducts = ['Left', 'Right'].map((name, i) => {
    const duct = craft.getObjectByName('Patrol_' + name)!
    if (heavy) duct.position.x *= 1.08
    return { duct, side: i ? 1 : -1, rotor: craft.getObjectByName('Rotor_' + name)!, rest: duct.quaternion.clone() }
  })
  let spin = 0,
    bank = 0,
    pitch = 0,
    last = -1
  const previous = new T.Vector3()
  const tilt = new T.Quaternion()
  const turn = new T.Euler()
  function update(e: Enemy, p: Point, t: number, dt: number, boot: number, level: number, reduceMotion: boolean) {
    const { charge, flash, damage, stun } = e
    const power = boot * (1 - smoothstep(stun, 0, 0.24))
    const hit = damage * damage
    const heat = charge * charge
    const phase = t + e.id * 1.7
    // A new occupant of a pool slot must not inherit the previous pilot's
    // velocity. Calculate body roll and pitch from its actual local travel.
    if (last !== e.id || dt <= 0 || dt > 0.12) {
      bank = pitch = 0
      previous.copy(e)
      last = e.id
    }
    const dx = (e.x - previous.x) / Math.max(dt, 0.001),
      dz = (e.z - previous.z) / Math.max(dt, 0.001)
    previous.copy(e)
    const c = Math.cos(e.yaw),
      s = Math.sin(e.yaw)
    bank = damp(bank, reduceMotion ? 0 : clamp((dx * c - dz * s) * -0.087, -0.28, 0.28), 8, dt)
    pitch = damp(pitch, reduceMotion ? 0 : clamp((dz * c + dx * s) * 0.051, -0.15, 0.17), 6, dt)
    const shiver = reduceMotion ? 0 : Math.sin(damage * 7) * damage
    craft.rotation.set(pitch - 0.08 * shiver + 0.16 * stun, 0, bank + 0.09 * shiver)
    const scan = reduceMotion ? 0 : Math.sin(phase * 2.08) * 0.082 * (1 - charge)
    head.rotation.set(
      patrolPitch(e, p) - pitch + 0.17 * stun + 0.22 * (1 - power),
      scan - (e.impactSide ?? 0) * 0.18 * damage,
      -bank,
      'YXZ',
    )
    spin = (spin + dt * (heavy ? 39 : 51) * (1 + 0.32 * charge) * (0.35 + 0.65 * power)) % (2 * Math.PI)
    for (const { rotor, duct, side, rest } of ducts) {
      rotor.rotation.y = side * spin
      turn.set(
        -pitch * 1.3 + flash * 0.12,
        0.065 * side * charge,
        -bank * 0.66 + side * (0.21 * (1 - power) - 0.11 * charge),
      )
      duct.quaternion.copy(rest).multiply(tilt.setFromEuler(turn))
    }
    u.fracture.value.set(e.lensHit?.x ?? 0, e.lensHit?.y ?? 0, e.lensHit ? 1 : 0)
    u.drive.value.set(power, heat, t, level)
    u.tint.value.setRGB(1.25 + heat, 0.014 + 0.18 * heat, 0.004 + 0.015 * heat)
    lights.color.copy(u.tint.value).multiplyScalar(power * 1.65)
    for (const layer of layers.values()) {
      layer.emissive
        .setRGB(0.012 + hit * 0.77 + 0.11 * heat, 0.016 + hit * 0.17, 0.025 + hit * 0.045)
        .multiplyScalar(0.24 + 0.76 * level)
      layer.envMapIntensity = 0.08 + 0.65 * level
    }
  }
  return { craft, head, update }
}

export function patrolLibrary(scene: T.Scene, probe: T.Texture | null) {
  let source: T.Group | undefined
  const ready = model(scene, 'patrol', (asset) => {
    for (const name of [
      'Patrol_Hull',
      'Patrol_Gimbal',
      'Patrol_Armor',
      'Patrol_Lights',
      'Patrol_Left',
      'Patrol_Right',
      'Rotor_Left',
      'Rotor_Right',
    ]) {
      if (!asset.getObjectByName(name)) throw Error('Missing patrol part ' + name)
    }
    source = asset
    source.visible = false
    scene.add(source)
  })
  return { ready, mount: (heavy: boolean) => (source ? mountPatrol(source, heavy, probe) : undefined) }
}
export type PatrolLibrary = ReturnType<typeof patrolLibrary>

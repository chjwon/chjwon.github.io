import * as T from 'three'
import { ductDamage, fitArmor, fractureGlass, glassDamage, mountKick } from './airframe-damage'
import { specialistLibrary } from './drone-specialists'
import { model } from './asset'
import { patrolLensDepth, type Enemy, type Point } from './mission'

const { clamp, smoothstep, damp } = T.MathUtils

// The glass, iris blades and the ring behind them have different depths.
// Bend the view vector in the convex cover so the pupil shifts under glass.
function cameraLens() {
  const u = {
    signal: { value: 1 },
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
      ${fractureGlass}
      uniform vec4 drive;
      uniform float signal;
      uniform vec3 tint,fracture;
      float band(float x,float w){return 1.-smoothstep(w,w+max(.008,fwidth(x)),abs(x));}
      void main(){
        float power=drive.x,lock=drive.y,t=drive.z;
        vec3 v=normalize(eye);
        float radius=length(q);
        vec2 g=q*(.88+.12*radius*radius)+v.xy*.21;
        // The iris can scan behind its cover without moving the weak point.
        g.x+=.1*sin(2.08*t)*(1.-lock)*power;
        float r=length(g);
        float a=atan(g.y,g.x);
        float shock=max(0.,fracture.z-1.);
        float aperture=.045+power*(.23-.115*lock)*(1.-.78*shock);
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
        // Arcs align with the cardinal marks as the shutters latch.
        // Lock follows the mission, even when playback is paused.
        float travel=smoothstep(.01,.66,lock);
        float tooth=cos(arc*4.-(1.-travel)*2.65*step(.001,t));
        float warning=band(radius-.68,.035)*smoothstep(.84,.96,tooth+travel*.83);
        float hot=exp(-3.*r*r/max(.002,edge*edge));
        float focus=.5+.5*cos(arc-t*1.63);
        float index=band(radius-.773,.023)*ticks*(.18+pow(focus,11.));
        color+=power*tint*(.07+stop*1.65+groove*.42+gauge*1.8+index+.77*exp(-r*r*4.));
        color+=power*vec3(2.3,.27+.95*travel,.047+.22*travel)*warning*travel*signal;
        color+=vec3(1.,.86,.64)*power*(hot*4.+lock*.74*stop);
        // Distinct soft window and tube highlights stay in the cold glass
        // when power is cut. They follow the eye rather than the HUD.
        vec2 reflection=q+.53*v.xy;
        float stripe=reflection.y-.54+.26*reflection.x+.29*dot(reflection,reflection);
        float glint=exp(-abs(stripe)*34.)+.47*exp(-abs(stripe-.12)*37.);
        color+=vec3(.42,.68,1.)*(glint*(1.-smoothstep(.02,.53,q.x))+.055*radius*radius)*(.42+.58*drive.w);
        color+=vec3(.023,.055,.075)*band(radius-.95,.009);
        color=fractureGlass(color,q,fracture,glint);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
  const lens = new T.Mesh(new T.CircleGeometry(0.172, 56), material)
  lens.position.z = patrolLensDepth
  return { lens, u }
}

// Both dust seals swing clear of the projectors, then latch outwards.
// Each door covers a glowing ring at rest, so the first sign
// of a lock survives in silhouette, even with flashes disabled.
function projectorDoors(craft: T.Group) {
  const pivots = ['Left', 'Right'].map((name, i) => {
    const gate = craft.getObjectByName('Patrol_Shutter_' + name)!
    return { gate, side: i ? 1 : -1, depth: gate.position.z, rest: gate.quaternion.clone() }
  })
  const axis = new T.Vector3(0, 0, 1)
  let released = -1
  let charge = 0
  return (e: Enemy, t: number, reset: boolean, reduced: boolean) => {
    // A hit or EMP can cancel a lock between frames. Retract from the
    // actual opening rather than replaying the rest of the charge.
    if (reset || t < released) {
      charge = 0
      released = -1
    }
    if (e.charge) {
      charge = e.charge
      released = -1
    } else if (e.flash > 0) {
      // The sim resets charge before drawing the shot. Derive recoil
      // time from its 1/12 s flash so late frames land mid-stroke.
      charge = 1
      released = t - (1 - e.flash) / 12
    } else if (released < 0) released = t
    const age = Math.max(0, t - released)
    const shot = charge === 1
    const hold = released < 0 ? 1 : 1 - smoothstep(age, shot ? 0.095 : 0, shot ? 0.354 : 0.232)
    const kick = shot && !reduced ? smoothstep(age, 0, 0.035) * (1 - smoothstep(age, 0.035, 0.14)) : 0
    const unseal = smoothstep(charge, 0.04, 0.12)
    const open = smoothstep(charge, 0.12, 0.43)
    const latch = smoothstep(charge, 0.58, 0.79)
    const angle = reduced
      ? 2.046 * smoothstep(charge, 0, 0.79)
      : 0.096 * unseal +
        1.42 * open +
        0.53 * latch +
        0.056 * open * (1 - smoothstep(charge, 0.43, 0.52)) +
        0.048 * latch * (1 - smoothstep(charge, 0.79, 0.86))
    const slide = reduced ? 0 : 0.036 * unseal - 0.013 * open + 0.009 * latch
    for (const { gate, side, depth, rest } of pivots) {
      // A mirrored glTF transform may include a 180° rotation. Spin
      // around the airframe axis before applying its original basis.
      gate.quaternion.setFromAxisAngle(axis, side * (angle * hold + 0.154 * kick)).multiply(rest)
      gate.position.z = depth + slide * hold - 0.034 * kick
    }
  }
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
    return {
      duct,
      side: i ? 1 : -1,
      spin: 0,
      rotor: craft.getObjectByName('Rotor_' + name)!,
      rest: duct.quaternion.clone(),
      depth: duct.position.z,
    }
  })
  const armorDamage = fitArmor(craft)
  const doors = projectorDoors(craft)
  let pitch = 0,
    last = -1
  const previous = new T.Vector3()
  const tilt = new T.Quaternion()
  const turn = new T.Euler()
  function update(
    e: Enemy,
    _viewer: Point,
    t: number,
    dt: number,
    boot: number,
    level: number,
    reduceMotion: boolean,
    reducedFlashes = false,
  ) {
    const { charge, flash, damage, stun } = e
    armorDamage(e, reducedFlashes)
    const power = boot * (1 - smoothstep(stun, 0, 0.24))
    const hit = damage * damage * (reducedFlashes ? 0.04 : 0.27)
    const heat = charge * charge
    const phase = t + e.id * 1.7
    doors(e, t, last !== e.id, reduceMotion)
    // A new occupant of a pool slot must not inherit the previous pilot's
    // velocity. Pitch follows local travel, roll is shared with hit tests.
    if (last !== e.id || dt <= 0 || dt > 0.12) {
      pitch = 0
      previous.copy(e)
      last = e.id
    }
    const dx = (e.x - previous.x) / Math.max(dt, 0.001),
      dz = (e.z - previous.z) / Math.max(dt, 0.001)
    previous.copy(e)
    const c = Math.cos(e.yaw),
      s = Math.sin(e.yaw)
    const bank = e.bank ?? 0
    pitch = damp(pitch, reduceMotion ? 0 : clamp((dz * c + dx * s) * 0.051, -0.15, 0.17), 6, dt)
    const shiver = reduceMotion ? 0 : Math.sin(damage * 7) * damage
    craft.rotation.set(pitch - 0.08 * shiver + 0.16 * stun, 0, 0.09 * shiver)
    const travel = dt * (heavy ? 39 : 51) * (1 + 0.32 * charge) * (0.35 + 0.65 * power)
    for (const joint of ducts) {
      const { rotor, duct, side, rest } = joint
      const bent = ductDamage(e, side, reduceMotion)
      const kick = reduceMotion ? 0 : mountKick(e, side)
      duct.position.z = joint.depth - 0.143 * kick
      const wobble = reduceMotion ? 0 : 0.038 * Math.sin(phase * 15) * bent
      joint.spin = (joint.spin + travel * (1 - 0.72 * bent)) % (2 * Math.PI)
      rotor.rotation.y = side * joint.spin
      turn.set(
        -pitch * 1.3 + flash * 0.12,
        side * (0.065 * charge + 0.36 * kick),
        -bank * 0.66 + side * (0.21 * (1 - power) - 0.11 * charge - 0.32 * bent - 0.21 * kick + wobble),
      )
      duct.quaternion.copy(rest).multiply(tilt.setFromEuler(turn))
    }
    glassDamage(e, u.fracture.value, reducedFlashes || reduceMotion)
    u.signal.value = reducedFlashes ? 0.32 : 1
    u.drive.value.set(power, heat, reduceMotion ? 0 : t, level)
    u.tint.value.setRGB(1.25 + heat, 0.014 + 0.18 * heat, 0.004 + 0.015 * heat)
    lights.color.copy(u.tint.value).multiplyScalar(power * 1.65)
    const armed = smoothstep(charge, 0.42, 0.82)
    lights.color.g += power * armed * (reducedFlashes ? 0.14 : 0.83)
    lights.color.b += power * armed * (reducedFlashes ? 0.04 : 0.23)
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
      'Patrol_Shutter_Left',
      'Patrol_Shutter_Right',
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
  const specialists = specialistLibrary(scene, probe)
  return {
    ready: Promise.all([ready, specialists.ready]),
    mount: (heavy: boolean, role?: Enemy['role']) =>
      role ? specialists.mount(role) : source ? mountPatrol(source, heavy, probe) : undefined,
  }
}
export type PatrolLibrary = ReturnType<typeof patrolLibrary>

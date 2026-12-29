import * as T from 'three'
import { ductDamage, fitArmor, fractureGlass, glassDamage } from './airframe-damage'
import { model } from './asset'
import { brakeAngle, specialistArm, type Enemy, type Point } from './mission'

type Role = 'interceptor' | 'sniper'
const { smoothstep } = T.MathUtils

// The optical warning lives in the wing and the sight itself. Use the
// same sweep at both detail levels. A damaged motor cuts its own bank
// of lights only. The eye remains on the independent firing circuit.
function signal(state: T.Vector4, e: Enemy, power: number, reduced: boolean) {
  const mask = e.motorDamage ?? 0
  const q = Math.min(1, e.charge / (e.role === 'sniper' ? 0.93 : 0.45))
  const light = power * (reduced ? 0.34 : 1)
  state.set(q, light, mask & 1 ? 0 : 1, mask & 2 ? 0 : 1)
}

const diffuser = `
  uniform vec4 bank;
  float prism(float level, float side) {
    float live = mix(bank.z,bank.w,step(0.,side));
    float ramp = smoothstep(max(0.,level-.216),level,bank.x);
    return bank.y * live * ramp;
  }`

// The dial stays centred on the critical sphere at both detail levels.
// A 196 mm lens sits just inside the 205 mm critical radius.
export function specialistSight(sniper: boolean) {
  const state = { value: new T.Vector4() }
  const fracture = { value: new T.Vector3() }
  const bank = { value: new T.Vector4() }
  const dial = new T.Mesh(
    new T.CircleGeometry(0.196, 48),
    new T.ShaderMaterial({
      uniforms: { state, fracture, marksman: { value: sniper } },
      vertexShader: `
        varying vec2 v;
        varying vec3 eye;
        void main(){
          v=2.*uv-1.;
          vec4 p=modelViewMatrix*vec4(position,1.);
          eye=normalize(-p.xyz)*mat3(modelViewMatrix);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `
        ${fractureGlass}
        uniform vec3 fracture;
        uniform vec4 state;
        uniform bool marksman;
        varying vec2 v;
        varying vec3 eye;
        float edge(float x,float w){
          return 1.-smoothstep(w,w+max(.004,fwidth(x)),abs(x));
        }
        void main(){
          float time=state.x, charge=state.y, power=state.z, flash=state.w;
          float radius=length(v);
          vec2 inner=v*(.916+.084*radius*radius)+eye.xy*.107;
          float r=length(inner);
          float a=atan(inner.y,inner.x);
          float angle=atan(v.x,v.y);
          float heat=charge*charge;
          float arm=marksman?smoothstep(.63,.98,charge):smoothstep(.31,.48,charge);
          vec3 tint=marksman?vec3(.008,.39,1.2):vec3(1.34,.25,.004);
          vec3 paint=vec3(.018,.031,.048);
          // Each half of the rim fills from the top, readable even if
          // the player has colour vision deficiency or motion reduction.
          float f=abs(angle)/3.14159;
          float grad=1.-smoothstep(charge-.014,charge+.014,f);
          float count=edge(radius-.861,.056)*step(.11,fract(f*12.));
          float glow=.29*edge(radius-.96,.014)+count*(.064+grad*2.09);
          float blades=.5+.5*cos(a*11.+r*8.-3.1*arm);
          float rim=edge(radius-.76,.019)*step(.41,fract(f*19.));
          paint+=vec3(.093,.13,.16)*rim;
          paint+=vec3(.017,.027,.032)*blades*(1.-smoothstep(.36,.79,r));
          float aperture=.334-.125*arm;
          glow+=edge(r-aperture,.018)*(.76+.41*blades);
          glow+=.41*edge(r-.697,.012)*step(.15,cos(a*24.));
          if(marksman){
            // A travelling double reticle converges on the marksman's pupil.
            vec2 q=abs(inner);
            float axis=min(q.x,q.y);
            float reach=max(q.x,q.y);
            float bar=edge(axis,.014)*smoothstep(.118,.18,reach)*(1.-smoothstep(.61,.72,reach));
            float gate=edge(reach-(.57-.317*charge),.022)*step(axis,.093);
            glow+=1.39*bar+1.68*gate+.26*edge(r-.59,.021);
          }else{
            // Interceptor blades close at 48% charge, when the mission
            // actually commits the dive to the locked position.
            float axis=abs(fract(a*3./6.283185+.38+arm*.375)-.5);
            float tip=(.473-.208*arm)+axis*.93;
            glow+=edge(r-tip,.048)*(.83+.82*arm)*(1.-smoothstep(.17,.23,axis));
            glow+=.53*edge(r-.58,.012)*step(.47,cos(a*9.+time));
          }
          float hot=exp(-r*r*(38.-heat*12.));
          glow+=hot*(1.13+heat)+.116*exp(-3.*r*r);
          paint+=tint*(glow+.02*arm+flash)*power;
          paint+=vec3(1.,.94,.86)*pow(hot,2.39)*(2.1+heat*2.6+flash)*power;
          float bevel=abs(v.y-.48+.16*v.x+.29*radius*radius+.296*eye.y);
          float spec=exp(-bevel*27.)+.4*exp(-abs(bevel-.075)*40.);
          paint+=vec3(.43,.74,.93)*spec*(1.-smoothstep(-.26,.37,v.x))*.67;
          gl_FragColor=vec4(fractureGlass(paint,v,fracture,spec),1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  dial.position.z = 0.54 * 0.71
  return {
    dial,
    // The backup chassis has no moving wing joints. Bake each cell
    // into its existing indicator mesh and light it per vertex.
    lamps(material: T.MeshBasicMaterial) {
      const dye = sniper ? new T.Color(0.09, 0.79, 2.24) : new T.Color(3.69, 0.65, 0.012)
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { bank, dye: { value: dye } })
        shader.vertexShader = diffuser + '\nuniform vec3 dye;\n' + shader.vertexShader.replace(
          '#include <color_vertex>',
          `#include <color_vertex>
            if(color.r+color.g<.002){
              vColor.rgb = dye * prism(color.b,position.x);
            }`,
        )
      }
    },
    track(e: Enemy, reducedMotion: boolean, reducedFlashes: boolean) {
      glassDamage(e, fracture.value, reducedMotion || reducedFlashes)
      signal(bank.value, e, state.value.z, reducedFlashes)
    },
    update(t: number, charge: number, power: number, flash: number) {
      state.value.set(t, charge, power, flash)
    },
  }
}

const nodes = [
  'Kite_Hull', 'Kite_Spar', 'Kite_Brake', 'Heron_Hull', 'Heron_Pylon', 'Heron_Rangefinder', 'Heron_Shade', 'Impulse_Rotor',
] as const
type Hardware = Record<(typeof nodes)[number], T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>

function mount(parts: Hardware, role: Role, probe: T.Texture | null) {
  const sniper = role === 'sniper'
  const craft = new T.Group()
  const head = craft
  const material = parts.Kite_Hull.material.clone()
  material.envMap = probe
  const drive = { value: new T.Vector4() }
  const tint = { value: new T.Color() }
  const fault = { value: new T.Vector2() }
  const bank = { value: new T.Vector4() }
  // Blender reserves pure green vertices for diodes. Their values are
  // activation thresholds, letting a whole outrigger use one PBR draw.
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { drive, tint, fault, bank })
    s.fragmentShader =
      diffuser + '\nuniform vec4 drive;uniform vec3 tint;uniform vec2 fault;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float lamp=step(.012,vColor.g)*(1.-step(.002,vColor.r+vColor.b));
        float bar=step(.072,vColor.g);
        // Blue-only vertices mark the diffusers in specialists.glb.
        // Keep the unlit face dark, including the bank on a dead motor.
        if(vColor.b>.05 && vColor.r+vColor.g<.002){
          diffuseColor.rgb=vec3(.012,.016,.022);
          roughnessFactor=.51;
          totalEmissiveRadiance+=tint*prism(vColor.b,panel.x)*3.04;
        }
        // Pure red identifies the copper stator. Assembly coordinates from
        // fitArmor keep left and right distinct even on mirrored instances.
        float stator=step(.8,vColor.r)*(1.-step(.002,vColor.g+vColor.b));
        float heat=mix(fault.x,fault.y,step(0.,panel.x));
        float wing=step(.33,abs(panel.x));
        float live=1.-wing*step(.001,heat)*.95;
        if(heat>.001){
          // Keep the burn seated on the motor even when it droops or the
          // oldest impact is recycled. The outer enamel catches the soot.
          vec3 duct=vec3(abs(panel.x),panel.yz)-vec3(.49,.174,-.088);
          float d=length(duct);
          float grain=sin(dot(duct,vec3(197.,73.,141.)))*sin(dot(duct,vec3(79.,251.,41.)));
          float burn=1.-smoothstep(.17,.307,d+.023*grain);
          diffuseColor.rgb*=1.-burn*vec3(.51,.68,.76);
          roughnessFactor=mix(roughnessFactor,.86,burn);
        }
        float lit=smoothstep(vColor.g-.11,vColor.g+.005,drive.x);
        float gain=mix(1.47,.042+2.81*lit,bar);
        diffuseColor.rgb*=1.-lamp;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.071,.024),stator);
        totalEmissiveRadiance+=lamp*tint*drive.y*live*(gain+.42*drive.z+2.*drive.w);
        totalEmissiveRadiance+=stator*(
          .44*tint*(.43+drive.x)*drive.y*live+heat*vec3(2.6,.39,.053));
        `,
      )
  }
  const add = (key: keyof Hardware, parent: T.Object3D) => {
    const obj = parts[key].clone()
    obj.material = material
    parent.add(obj)
    return obj
  }
  add(sniper ? 'Heron_Hull' : 'Kite_Hull', craft)
  const sensor = sniper ? add('Heron_Rangefinder', craft) : undefined
  if (sensor) sensor.position.y = -0.414
  const shades = sensor && [-1, 1].map((side) => {
    const shade = add('Heron_Shade', sensor)
    if (side < 0) shade.rotation.z = Math.PI
    shade.position.set(0, -0.009 + side * 0.052, 0.244)
    return { shade, side }
  })
  const arms = [-1, 1].map((side) => {
    const mount = new T.Group()
    mount.scale.x = side
    mount.position.set(side * 0.244, 0.093, -0.054)
    craft.add(mount)
    const arm = add(sniper ? 'Heron_Pylon' : 'Kite_Spar', mount)
    const rotor = add('Impulse_Rotor', arm)
    if (sniper) rotor.position.set(0.241, 0.086, -0.031)
    else rotor.position.set(0.251, 0.075, -0.035)
    rotor.rotation.x = sniper ? -0.63 : -0.86
    const brake = sniper ? undefined : add('Kite_Brake', arm)
    if (brake) {
      brake.position.set(0.306, -0.315, 0.104)
      brake.rotation.set(brakeAngle(0), 0, -0.458, 'ZXY')
    }
    return { arm, rotor, side, brake, spin: 0 }
  })
  const armorDamage = fitArmor(craft)
  function update(
    e: Enemy,
    viewer: Point,
    t: number,
    dt: number,
    boot: number,
    level: number,
    reduceMotion: boolean,
    reducedFlashes = false,
  ) {
    const { charge, damage, flash } = e
    armorDamage(e, reducedFlashes)
    const power = boot * (1 - smoothstep(e.stun, 0, 0.24))
    const wind = smoothstep(charge, 0.02, sniper ? 0.68 : 0.39)
    const commit = sniper ? smoothstep(charge, 0.68, 1) : smoothstep(charge, 0.39, 0.54)
    const recoil = reduceMotion ? 0 : flash
    signal(bank.value, e, power, reducedFlashes)
    const travel = dt * (sniper ? 33 : 48 + commit * 29) * (0.17 + 0.83 * power)
    for (const joint of arms) {
      const { arm, rotor, brake, side } = joint
      const bent = ductDamage(e, side, reduceMotion)
      const failed = (e.motorDamage ?? 0) & (side < 0 ? 1 : 2)
      const phase = t * 17 + side * 1.13 + e.id
      // A fractured bearing slips under load. The stator remains
      // visibly hot in reduced motion without any flicker or blade wobble.
      const flutter = failed && !reduceMotion ? Math.sin(phase) : 0
      const pulse = reducedFlashes ? 0 : 0.21 * flutter
      fault.value.setComponent(side < 0 ? 0 : 1, failed ? 0.73 + pulse : 0)
      joint.spin = (joint.spin + travel * (1 - 0.74 * bent) * (1 + 0.46 * flutter)) % (2 * Math.PI)
      rotor.rotation.z = joint.spin
      rotor.rotation.y = 0.065 * flutter
      const pose = specialistArm(e, side, t, reduceMotion)
      arm.rotation.set(pose.x, pose.y, pose.z)
      if (brake) brake.rotation.x = brakeAngle(charge)
    }
    if (sensor && shades) {
      // Narrow the receiver to a horizontal slit as the reticle converges.
      // Animate from charge so a disrupted shot immediately releases it.
      const gap = 0.052 - 0.045 * smoothstep(charge, 0.63, 0.98)
      for (const { shade, side } of shades) shade.position.y = -0.009 + side * gap
      sensor.position.set(0, -0.414 - 0.122 * wind, 0.042 * wind - 0.068 * recoil)
      const target = e.target ?? viewer
      const distance = Math.hypot(target.x - e.x, target.z - e.z)
      sensor.rotation.x = T.MathUtils.clamp(Math.atan2(e.y + sensor.position.y - target.y, distance), -0.25, 0.34)
    }
    const heat = charge * charge
    if (sniper) tint.value.setRGB(0.05 + 0.13 * heat, 0.58 + 0.22 * heat, 1.24)
    else tint.value.setRGB(1.29, 0.265 + 0.26 * heat, 0.006)
    drive.value.set(charge, power, heat, reducedFlashes ? 0 : flash)
    material.envMapIntensity = 0.28 + 0.66 * level
    const hit = damage * (reducedFlashes ? 0.04 : 0.27)
    material.emissive.setRGB(0.009 + 0.69 * hit + 0.037 * heat, 0.013 + 0.162 * hit, 0.018 + 0.03 * hit)
  }
  return { craft, head, update }
}

export function specialistLibrary(scene: T.Scene, probe: T.Texture | null) {
  let parts: Hardware | undefined
  const ready = model(scene, 'specialists', (asset) => {
    const hardware = {} as Hardware
    for (const name of nodes) {
      const obj = asset.getObjectByName(name)
      if (!(obj instanceof T.Mesh) || !(obj.material instanceof T.MeshStandardMaterial))
        throw Error('Missing specialist part ' + name)
      hardware[name] = obj
    }
    parts = hardware
    asset.visible = false
    scene.add(asset)
  })
  return { ready, mount: (role: Role) => (parts ? mount(parts, role, probe) : undefined) }
}

import * as T from 'three'
import { model } from './asset'
import { breachContact } from './breach-contact'
import { podBeats, type BreachPod, type Mission } from './mission'

const { smoothstep: ease, lerp } = T.MathUtils
const tau = Math.PI * 2
export type Hardware = {
  material: T.MeshStandardMaterial
  shell: T.BufferGeometry
  rotor: T.BufferGeometry
  claw: T.BufferGeometry
  tooth: T.BufferGeometry
}

// A failed download still shows a rotating core and four independently
// opening jaws. These use the same pivot offsets as the Blender assembly.
function fallback(): Hardware {
  function paint(g: T.BufferGeometry, value: number) {
    const attr = g.getAttribute('position')
    const color = new T.Color(value)
    const rgb = new Float32Array(attr.count * 3)
    for (let i = 0; i < attr.count; i++) color.toArray(rgb, i * 3)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    return g
  }
  return {
    material: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.32 }),
    shell: paint(new T.CylinderGeometry(0.216, 0.248, 0.342, 12).rotateX(Math.PI / 2), 0x40495a),
    rotor: paint(new T.SphereGeometry(1, 16, 10).scale(0.171, 0.171, 0.24), 0xff0000),
    claw: paint(new T.BoxGeometry(0.064, 0.134, 0.249).translate(0.015, 0, 0.106), 0xe8dfc9),
    tooth: paint(new T.BoxGeometry(0.2, 0.085, 0.063).rotateY(0.57).translate(-0.064, 0, 0.061), 0xe5551f),
  }
}

// Only pure red vertices on the exported model are lamps. The rest of
// the finish keeps the baked occlusion, scratches and probe reflection.
function finish(m: T.MeshStandardMaterial, probe: T.Texture | null, energy: { value: number }) {
  m.envMap = probe
  m.envMapIntensity = 0.54
  m.customProgramCacheKey = () => 'breach-filament'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.podEnergy = energy
    shader.vertexShader =
      'varying vec3 podLocal;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n podLocal = position;')
    shader.fragmentShader =
      'uniform float podEnergy; varying vec3 podLocal;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        float mask = step(.19,vColor.r) * step(vColor.g+vColor.b,.0005);
        float light = vColor.r * mask;
        float rim = 1. - clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
        float activeLamp = smoothstep(.22,.51,podEnergy);
        float rangeGain = smoothstep(3.,11.,length(vViewPosition)) * activeLamp;
        vec3 podLight = vec3(1.,.012,.005) * light * (.82+podEnergy*2.4);
        #ifndef USE_INSTANCING
          // Recessed condenser behind a red annular reflector. Keep the
          // dark break around the pupil as the clear aperture opens up.
          float r = length(podLocal.xy) * (podLocal.z > 0. ? 11.1 : 9.6);
          if (abs(podLocal.z)>.214 && light>.25 && r<1.01) {
            float aperture = .23 + .11 * activeLamp + .43 * rangeGain;
            float pupil = 1. - smoothstep(aperture-.085,aperture+.04,r);
            float ring = smoothstep(.64,.74,r) - smoothstep(.83,.92,r);
            float line = 1. - smoothstep(.007,.024,abs(r-.54));
            float lens = 1. - smoothstep(.01,.24,length(podLocal.xy*11.-vec2(-.36,.29)));
            podLight = vec3(1.,.012,.004) * (.7+podEnergy*2.6) * (.012+.018*r+ring+.44*line)
                     + vec3(1.,.38,.068) * pupil * podEnergy * (4.8+rangeGain*7.)
                     + vec3(.76,.88,1.) * lens*lens*2.6;
            outgoingLight *= .047;
          }
          // The five etched side vents stay visible from the service
          // lane where both axial lamps are hidden behind the armour.
          vec2 radial = abs(podLocal.xy);
          #ifndef USE_MAP
            // No downloaded assembly. Etch the same five channels into
            // the untextured proxy instead of adding mesh primitives.
            float edge = min(radial.x,radial.y);
            float z = abs(podLocal.z+.006);
            if (max(radial.x,radial.y)>.19 && edge<.075 && z<.078) {
              outgoingLight *= .12;
              float grille = 1. - smoothstep(.005,.009,abs(mod(z+.0115,.023)-.0115));
              light = grille * (1. - smoothstep(.049,.053,edge)) * (1. - smoothstep(.054,.061,z));
              podLight += vec3(1.,.012,.005) * light;
            }
          #endif
          if (max(radial.x,radial.y)>.19 && abs(podLocal.z+.006)<.06 && light>.25) {
            podLight += vec3(1.,.43,.08) * light * light * podEnergy * (4. + 4.*rangeGain);
          }
        #endif
        outgoingLight += podLight + diffuseColor.rgb * (vec3(.2,.23,.3) + vec3(.8,.31,.14) * rim*rim * podEnergy);
        if (vColor.b < 0.) {
          float glow = vColor.r * (.06 + vColor.g);
          outgoingLight = vec3(13.,4.1*glow,1.2*glow*glow) * glow;
        }
        #include <opaque_fragment>
      `)
  }
}

// Instance each hinge type. Four draws per moving pod, four more for the
// closed reference attached to a carrier. A carrier's glow stays independent.
function build(parts: Hardware, material: T.MeshStandardMaterial) {
  const root = new T.Group()
  const housing = new T.Mesh(parts.shell, material)
  const rotor = new T.Mesh(parts.rotor, material)
  const arms = new T.InstancedMesh(parts.claw, material, 4)
  const tips = new T.InstancedMesh(parts.tooth, material, 4)
  arms.frustumCulled = tips.frustumCulled = false
  housing.layers.enable(7)
  root.add(housing, rotor, arms, tips)

  const arm = new T.Matrix4()
  const local = new T.Matrix4()
  let last = -Infinity
  function unfold(t: number) {
    // Flight and the armed hold are rigid. Don't stream eight identical
    // transforms on every frame outside the brief opening movement.
    t = T.MathUtils.clamp(t, -0.135, 0.39)
    if (t === last) return
    last = t
    for (let i = 0; i < 4; i++) {
      // Opposite pairs release together, with a slight spring overshoot.
      const a = (i + 0.5) * tau / 4
      const phase = t - (i % 2) * 0.045
      const release = ease(phase, -0.135, 0.158)
      const stop = ease(phase, 0.158, 0.282)
      const splay = 1.21 * release - 0.12 * stop
      const curl = -0.61 * ease(phase, -0.035, 0.215) + 0.19 * ease(phase, 0.215, 0.34)
      arm.makeRotationZ(a)
      arm.multiply(local.makeRotationY(splay).setPosition(0.279, 0, -0.065))
      arms.setMatrixAt(i, arm)
      arm.multiply(local.makeRotationY(curl).setPosition(0, 0, 0.203))
      tips.setMatrixAt(i, arm)
    }
    arms.instanceMatrix.needsUpdate = tips.instanceMatrix.needsUpdate = true
  }
  unfold(-1)
  return { root, rotor, unfold }
}

// Match the exact audio cue times. Reduced flashes retain a steady ramp
// and the mechanical movements without a second pulse train.
function current(p: BreachPod, reducedFlashes: boolean) {
  const t = p.age - p.flight
  const progress = Math.max(0, t / p.fuse)
  let energy = 0.51 + 0.52 * ease(t, -0.08, 0.15) + progress * 0.66
  if (!reducedFlashes && t >= 0) {
    let delta = t
    for (const beat of podBeats) {
      if (beat > progress) break
      delta = t - beat * p.fuse
    }
    energy += 0.92 * (1 - ease(delta, 0.012, 0.16))
  }
  return energy
}

export function createBreachPods(scene: T.Scene, probe: T.Texture | null) {
  const group = new T.Group()
  group.name = 'BreachPods'
  scene.add(group)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  function install(parts: Hardware) {
    const fixed = parts.material.clone()
    finish(fixed, probe, { value: 0.22 })
    const slots = [0, 1].map(() => {
      const energy = { value: 0 }
      const material = parts.material.clone()
      finish(material, probe, energy)
      const rig = build(parts, material)
      const weld = breachContact(material, parts.shell.getAttribute('color').itemSize)
      rig.root.visible = false
      group.add(rig.root, weld.mesh)
      return { ...rig, energy, weld }
    })
    return { slots, parts, payload: () => build(parts, fixed).root }
  }
  let kit: ReturnType<typeof install> | undefined
  // Avoid compiling the proxy's shaders alongside the full assembly when
  // the download finished before the first carrier came into view.
  const equipment = () => (kit ??= install(fallback()))
  const ready = model(group, 'breach', (asset) => {
    const [shell, rotor, claw, tooth] = ['Shell', 'Rotor', 'Claw', 'Tooth'].map((name) => {
      const part = asset.getObjectByName('Breach' + name)
      if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial))
        throw Error('Missing pod part ' + name)
      return part as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    })
    clear()
    kit = install({
      material: shell.material,
      shell: shell.geometry,
      rotor: rotor.geometry,
      claw: claw.geometry,
      tooth: tooth.geometry,
    })
  })

  const axis = new T.Vector3()
  function update(m: Mission, _dt: number, reducedFlashes: boolean) {
    if (!m.pods.length && !kit) return
    const { slots } = equipment()
    for (let i = 0; i < slots.length; i++) {
      const view = slots[i]
      const p = m.pods[i]
      view.root.visible = !!p
      if (!p) {
        view.weld.mesh.visible = false
        continue
      }
      const u = Math.min(p.age / p.flight, 1)
      const t = p.age - p.flight
      const motionScale = motion.matches ? 0.28 : 1
      // Centre stays on the collision sphere. When braking, turn toward
      // the bus flank or the crew so both nose and stern remain readable.
      axis.subVectors(p.to, p.from).normalize()
      const flightYaw = Math.atan2(axis.x, axis.z)
      const dockYaw = Math.atan2(-p.to.x, p.aim === 'bus' ? 0 : -p.to.z)
      const angle = dockYaw - flightYaw
      const pivot = ease(t, -0.32, 0.075)
      const yaw = flightYaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * pivot
      const pitch = lerp(-Math.asin(T.MathUtils.clamp(axis.y, -1, 1)), 0, pivot)
      const turns = u * (1 + u * (1 - u))
      const roll = tau * turns * motionScale + (motion.matches ? 0 : 0.035 * Math.sin(7 * Math.max(t, 0)))
      view.root.position.copy(p)
      view.root.rotation.set(pitch, yaw, roll, 'YXZ')
      view.rotor.rotation.z = -(p.age * 6 + turns * 11 + Math.max(0, t) ** 2 * 3) * motionScale
      view.unfold(t)
      view.energy.value = current(p, reducedFlashes)
      view.weld.update(p, m.player, reducedFlashes || motion.matches)
    }
  }
  function clear() {
    if (kit) for (const slot of kit.slots) slot.root.visible = slot.weld.mesh.visible = false
  }
  return { group, ready, payload: () => equipment().payload(), hardware: () => equipment().parts, update, clear }
}

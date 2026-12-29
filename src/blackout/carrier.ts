import * as T from 'three'
import { model, stationFinish } from './asset'
import { carrierDrop, mountedPod, type Enemy, type Mission } from './mission'

const { smoothstep: ease, damp } = T.MathUtils
type Host = { root: T.Group }

// A compact cradle is available even before the delivery model arrives.
// Dimensions here and the hinges in carrier.py are in metres.
function proxyRack() {
  const rack = new T.Group()
  const shell = new T.MeshPhongMaterial({ color: 0x43515f, specular: 0x9cabae, emissive: 0x10141b })
  const safety = new T.MeshPhongMaterial({ color: 0xe7741a, emissive: 0x551105 })
  const hub = new T.Mesh(new T.BoxGeometry(1.02, 0.19, 0.4), shell)
  hub.position.set(0, -0.445, -0.18)
  rack.add(hub)
  for (const sign of [-1, 1]) {
    const jaw = new T.Group()
    jaw.name = sign < 0 ? 'HK_Port' : 'HK_Starboard'
    jaw.position.set(sign * 0.483, -0.487, 0)
    const rail = new T.Mesh(new T.BoxGeometry(0.145, 0.607, 0.388), shell)
    rail.position.set(-0.081 * sign, -0.231, 0.245)
    rail.rotation.z = -0.32 * sign
    const latch = new T.Mesh(new T.BoxGeometry(0.33, 0.126, 0.42), safety)
    latch.position.set(-0.249 * sign, -0.584, 0.269)
    latch.rotation.z = 0.39 * sign
    jaw.add(rail, latch)
    rack.add(jaw)
  }
  return rack
}

function hardware(asset: T.Group) {
  const left = asset.getObjectByName('HK_Port')
  const right = asset.getObjectByName('HK_Starboard')
  if (!left || !right) throw Error('Missing launch hinges')
  const temperature = { value: 0 }
  const saddle = asset.getObjectByName('HK_Saddle')
  if (saddle instanceof T.Mesh && saddle.material instanceof T.MeshStandardMaterial) {
    const finish = saddle.material.clone()
    finish.envMapIntensity = 0.53
    finish.customProgramCacheKey = () => 'HK-launch'
    finish.onBeforeCompile = (s) => {
      s.uniforms.hkHeat = temperature
      // Only the insulated ceramic windows are pure red. Derive the mask
      // from vertex colour before the wear map or lighting darkens them.
      s.fragmentShader =
        'uniform float hkHeat;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          float heater = step(.16, vColor.r) * (1. - step(.003, vColor.g + vColor.b));
          vec3 heat = vec3(1., .035 + hkHeat*.16, .003);
          totalEmissiveRadiance += heater * heat * (.16 + hkHeat * 3.4);
          totalEmissiveRadiance += diffuseColor.rgb * (.13 + .09*hkHeat);
          `,
        )
    }
    asset.traverse((part) => {
      if (part instanceof T.Mesh) part.material = finish
    })
  }
  return { asset, left, right, temperature }
}

function carriage(parent: T.Group) {
  const anchor = new T.Group()
  const rotation = new T.Quaternion()
  const fallback = hardware(proxyRack())
  let detailed: ReturnType<typeof hardware> | undefined
  let capsule: T.Group | undefined
  let occupant: Enemy | undefined
  let angle = 0
  let release = 0
  anchor.name = 'HK_Launch'
  anchor.visible = false
  anchor.add(fallback.asset)
  parent.add(anchor)
  return {
    retire() {
      occupant = undefined
      anchor.visible = false
    },
    mount(source: T.Group) {
      detailed = hardware(source.clone(true))
      detailed.asset.visible = true
      anchor.add(detailed.asset)
      fallback.asset.visible = false
    },
    follow(e: Enemy, host: Host | undefined, payload: () => T.Group, t: number, dt: number, reduce: boolean) {
      const since = t - (e.podLaunch ?? -Infinity)
      const aiming = e.carrier && e.target && (e.attacksHostages || e.attacksBus)
      const load = aiming ? e.charge : 0
      const kick = ease(since, 0, 0.05) * (1 - ease(since, 0.05, 0.24))
      const alignment = Math.max(ease(load, 0.32, 0.87), 1 - ease(since, 0.09, 0.42))
      // The rack follows the hull's actual pitch and bank until the
      // gimbal levels out. At release its socket meets the simulated
      // trajectory, including when a larger frame crosses launch time.
      anchor.visible = host?.root.visible ?? true
      anchor.rotation.set(0, e.yaw, 0)
      const mount = host?.root.getObjectByName('Patrol_Hull')?.parent
      const frame = mount?.visible ? mount : host?.root.children[0]
      if (frame && alignment < 1) {
        frame.getWorldQuaternion(rotation)
        if (e.carrier) anchor.quaternion.rotateTowards(rotation, 0.11 * (1 - alignment))
        else anchor.quaternion.slerp(rotation, 1 - alignment)
      }
      // Articulate around the round, never around the eye. A player
      // shooting the stored capsule gets the same hit at every bank angle.
      if (e.carrier) {
        anchor.position.copy(mountedPod(e))
        anchor.translateY(carrierDrop)
        anchor.translateZ(-0.25)
      } else {
        // Once empty, the hinges roll with the stunned body.
        anchor.position.copy(e)
        anchor.translateZ(-0.056 * kick)
      }
      if (e.carrier && !capsule) {
        capsule = payload()
        capsule.position.set(0, -carrierDrop, 0.25)
        anchor.add(capsule)
      }
      if (capsule) capsule.visible = !!e.carrier
      // A short unlatch, a pause at the stops and then the long
      // deployment. Interrupts release spring tension over several frames.
      const armed = 0.16 * ease(load, 0.03, 0.2) + 1.5 * ease(load, 0.32, 0.86)
      if (e.carrier || occupant !== e) release = e.carrier ? armed : 0
      const thrown = e.stun > 0 && since < 0.13 ? ease(since, 0, 0.13) : 1
      const spent = T.MathUtils.lerp(release, 1.66, thrown) * (1 - ease(since, 0.29, 1.11)) + 0.11 * kick
      if (!aiming && e.carrier && occupant === e) angle = damp(angle, 0, 11, dt)
      else angle = armed + spent
      occupant = e
      const rack = detailed ?? fallback
      rack.left.rotation.z = -angle
      rack.right.rotation.z = angle
      rack.temperature.value = e.stun > 0 ? 0 : (e.carrier ? 0.19 + load * load : kick) * (reduce ? 0.32 : 1)
    },
  }
}

export function createCarriers(scene: T.Scene, probe: T.Texture | null, payload: () => T.Group) {
  const group = new T.Group()
  group.name = 'Carriers'
  scene.add(group)
  const pool = [carriage(group)]
  let source: T.Group | undefined
  const ready = model(group, 'carrier', (asset) => {
    stationFinish(asset, probe)
    for (const item of pool) item.mount(asset)
    // Keep the neutral template off the shader preparation queue. The
    // mounted copies already own its shared geometry and texture maps.
    source = asset
  })
  function update(m: Mission, dt: number, reducedFlashes: boolean, heavy?: Host[]) {
    let index = 0
    let active = 0
    for (const e of m.enemies) {
      if (e.kind !== 'heavy') continue
      const host = heavy?.[index++]
      if (e.carrier == null) continue
      if (active === pool.length) {
        const item = carriage(group)
        if (source) item.mount(source)
        pool.push(item)
      }
      pool[active++].follow(e, host, payload, m.time, dt, reducedFlashes)
    }
    for (let i = active; i < pool.length; i++) pool[i].retire()
  }
  return { group, ready, update, clear: () => pool.forEach((slot) => slot.retire()) }
}

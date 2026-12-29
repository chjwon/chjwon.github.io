import * as T from 'three'
import { model } from './asset'
import type { Fit } from './bridge-warden'
import { districts, type Mission } from './mission'

const { smoothstep: ease } = T.MathUtils
type Part = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
type Jet = { origin: T.Vector3; normal: T.Vector3 }

// The fan rotates inside the duct. Attach to the non-spinning inlet, so
// the exposed bus bars follow its full quarter turn during the dive.
export function turbineFailures(scene: T.Scene, probe: T.Texture | null, fit: Fit) {
  const sockets: T.Group[] = []
  const mount: Fit = (part, pivot, ...proxy) => {
    fit(part, pivot, ...proxy)
    if (part !== 'Turbine') return
    const socket = new T.Group()
    socket.rotation.y = 0.54
    socket.translateZ(1.216)
    pivot.add(socket)
    sockets.push(socket)
  }
  const airborne = new T.Group()
  scene.add(airborne)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const spray = discharge(airborne)
  const ducts: ReturnType<typeof install>[] = []
  const ready = model(airborne, 'rupture', (asset) => {
    const parts = ['Feed', 'Cowl', 'Latch'].map((name) => {
      const part = asset.getObjectByName(name)
      if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) {
        throw Error('Missing turbine fitting ' + name)
      }
      part.material.envMap = probe
      part.material.envMapIntensity = 0.82
      return part as Part
    })
    for (const [i, socket] of sockets.entries()) ducts.push(install(socket, parts, i ? 1 : -1))
  })

  function install(socket: T.Group, parts: Part[], side: number) {
    const [feed, cowl, latch] = parts.map((o) => o.clone())
    const heat = { value: 0 }
    feed.material = feed.material.clone()
    feed.material.onBeforeCompile = (shader) => {
      shader.uniforms.ruptureHeat = heat
      shader.fragmentShader =
        'uniform float ruptureHeat;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // The baked red enamel identifies the copper conductors only.
          float wire = step(.19, vColor.r)*step(vColor.g, .062);
          diffuseColor.rgb *= 1. - min(.69, ruptureHeat*.85);
          totalEmissiveRadiance += vec3(1., .19, .014) * ruptureHeat * (wire * 3.7 + .07);`,
        )
    }
    socket.add(feed)
    airborne.add(cowl, latch)
    const cover = release(cowl, side, false)
    const catchPin = release(latch, side, true)
    const vent = new T.Vector3()
    const normal = new T.Vector3()
    const jets = Array.from({ length: 4 }, () => ({ origin: new T.Vector3(), normal: new T.Vector3() }))
    let bursts = 0
    return (age: number, m: Mission, calm: boolean) => {
      socket.updateWorldMatrix(true, false)
      vent.set(0, 0.05, 0.312).applyMatrix4(socket.matrixWorld)
      normal.set(0, 0, 1).transformDirection(socket.matrixWorld)
      const t = age - 0.145
      const slow = motion.matches
      cover(socket, t, slow)
      catchPin(socket, age - 0.035, slow)
      if (t < 0) {
        heat.value = 0
        bursts = 0
        return
      }
      const wave = calm || slow ? 0 : Math.sin(m.time * 16.7 + side) * 0.18
      const pressure = 1 - ease(t, 0.08, 0.94)
      heat.value = (0.95 + pressure * 2.5 + wave) * (calm ? 0.41 : 1) * ease(t, 0, 0.086)
      // The command link dies first. Let the hot terminals dim while
      // the unpowered wreck trails vapour down to the deck.
      if (m.wreck) heat.value *= 1 - ease(m.wreck.age, 0, 0.78)
      if (m.boss && !slow && !calm) spray.arc(socket, m.time, t, side)
      if (m.boss && t < 0.94 && !slow) {
        while (bursts < 4 && bursts * 12 * 0.0043 <= t) {
          jets[bursts].origin.copy(vent)
          jets[bursts++].normal.copy(normal)
        }
        spray.shower(t, jets, calm)
      }
      spray.vent(m.time, t, vent, normal, side, calm, slow)
    }
  }

  function update(m: Mission, calm: boolean) {
    airborne.visible = true
    spray.reset(m)
    if (ducts.length) {
      ducts[0](m.bossPhase > 0 ? m.time - m.breachAt : -1, m, calm)
      ducts[1](m.collapseAge, m, calm)
    }
    spray.commit()
  }
  return { mount, ready, update, hide: () => (airborne.visible = false) }
}

// Once a pin shears its centre of mass is no longer parented to a turning
// engine. Evaluate position from mission time, not from the number of draws.
function release(mesh: Part, side: number, pin: boolean) {
  const local = pin ? new T.Vector3(-0.345, 0, 0.68) : new T.Vector3(0, 0, 0.46)
  const start = new T.Vector3()
  const velocity = new T.Vector3()
  const axis = new T.Vector3(0.79, 0.34 * side, -0.51 * side).normalize()
  const spin = new T.Quaternion()
  const first = new T.Quaternion()
  const rest = new T.Quaternion()
  const spread = new T.Vector3()
  // Lying face up, the back edge in local Z touches the road.
  mesh.geometry.computeBoundingBox()
  const radius = 0.002 - mesh.geometry.boundingBox!.min.z
  const lip = pin ? 0.09 : 0.36
  mesh.material = mesh.material.clone()
  mesh.material.alphaHash = true
  let lastTime = -Infinity
  let dropped = false
  let land = 0
  let floor = 0

  function place(t: number) {
    mesh.position.copy(start).addScaledVector(velocity, t)
    mesh.position.y -= 4.905 * t * t
  }
  return (socket: T.Group, t: number, slow: boolean) => {
    mesh.visible = t < 2.8
    if (!mesh.visible) {
      dropped = false
      lastTime = -Infinity
      return
    }
    mesh.material.opacity = 1 - ease(t, 2, 2.8)
    if (!dropped || t < 0) {
      socket.matrixWorld.decompose(start, first, mesh.scale)
      start.copy(local).applyMatrix4(socket.matrixWorld)
      if (lastTime < 0 && t >= 0 && t - lastTime < 0.1) {
        const rewind = t / (t - lastTime)
        start.lerp(mesh.position, rewind)
        first.slerp(mesh.quaternion, rewind)
      }
      lastTime = t
      mesh.position.copy(start)
      mesh.quaternion.copy(first)
      dropped = t >= 0
      if (!dropped) return
      velocity
        .set((pin ? -0.26 : 0.15) * mesh.scale.x, 0, 1)
        .applyQuaternion(first)
        .normalize()
      velocity.multiplyScalar((slow ? 0.67 : 1) * (pin ? 7.7 : 4.6))
      velocity.y = slow ? -0.4 : pin ? 2.35 : 0.61
      floor = radius
      const impact = (y: number) => (velocity.y + Math.sqrt(velocity.y ** 2 + 19.62 * Math.max(0, start.y - y))) / 9.81
      land = impact(floor)
      // A casing can land on a concrete median instead of the asphalt.
      for (const [x, z, w, h, d] of districts[5].cover) {
        const high = h + radius
        const at = impact(high)
        place(at)
        if (
          Math.abs(mesh.position.x - x) < w / 2 + lip &&
          Math.abs(mesh.position.z - z) < d / 2 + lip &&
          high > floor
        ) {
          land = at
          floor = high
        }
      }
      rest.setFromEuler(new T.Euler(-Math.PI / 2, side * 0.84, 0, 'YXZ'))
    }
    const bounce = Math.max(0, t - land)
    place(Math.min(land, t))
    const speed = (slow ? 1.5 : pin ? 13 : 7.9) * (t - 0.082 * (1 - Math.exp(-t / 0.082)))
    spin.setFromAxisAngle(axis, speed)
    mesh.quaternion.multiplyQuaternions(spin, first).slerp(rest, ease(t, land * 0.65, land))
    if (bounce > 0) {
      const skip = Math.min(bounce, 0.24)
      mesh.position.y = floor + 4.905 * skip * (0.24 - skip)
      spread.copy(velocity)
      spread.y = 0
      mesh.position.addScaledVector(spread, floor > 1 ? 0 : 0.08 * (1 - Math.exp(-bounce * 4)))
      mesh.rotateX(0.09 * Math.sin((Math.PI * skip) / 0.24))
    }
  }
}

// Short copper jets and lingering vapour use two small batches for both
// sides combined. Keep the effect clocks deterministic across frame rates.
function discharge(group: T.Group) {
  const flecks = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    2 * (48 + 8),
  )
  const clouds = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 v;
        varying vec3 tint;
        void main(){
          vec4 p=modelViewMatrix*instanceMatrix[3];
          p.xy+=mat2(instanceMatrix)*position.xy;
          gl_Position=projectionMatrix*p;
          v=uv*2.-1.;
          tint=instanceColor;
        }`,
      fragmentShader: `
        varying vec2 v;
        varying vec3 tint;
        float hash(vec2 p) {
          vec3 q=fract(p.xyx*vec3(.1177,.1019,.1282));
          q+=dot(q,q.yzx+19.73);
          return fract((q.x+q.y)*q.z);
        }
        float noise(vec2 p) {
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                     mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        void main(){
          vec2 q=v*3.6+tint.z*2.;
          float n=.59*noise(q)+.32*noise(q*2.3)+.09*noise(q*6.);
          float r=length(v)+(.5-n)*.43;
          vec3 soot=mix(vec3(.019,.028,.042),vec3(.24,.226,.21),n*n);
          vec3 hot=vec3(2.9,.64,.061)*max(0.,1.-r);
          gl_FragColor=vec4(mix(soot,hot,tint.y),tint.x*(1.-smoothstep(.12,.79,r))*(.57+n));
        }`,
    }),
    32,
  )
  const color = new T.Color()
  const pose = new T.Object3D()
  const aim = new T.Vector3()
  const gravity = new T.Vector3(0, -4.905, 0)
  for (const mesh of [flecks, clouds]) {
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0, color)
    mesh.renderOrder = mesh === clouds ? 3 : 4
    group.add(mesh)
  }

  // Bridge the two ceramic posts in the same draw as the copper spray.
  const start = new T.Vector3()
  const end = new T.Vector3()
  function arc(socket: T.Group, time: number, age: number, side: number) {
    const phase = age < 1 ? age : (time + side * 0.89) % 2.85
    const glow = ease(phase, 0.08, 0.19) * (1 - ease(phase, 0.24, 0.47))
    if (!glow) return
    const power = (age < 1 ? 7.1 : 3.8) * glow
    color.setRGB(power * 0.72, power * 0.83, power)
    start.set(-0.268, -0.066, 0.3).applyMatrix4(socket.matrixWorld)
    for (let i = 1; i <= 8; i++) {
      const bow = Math.sin((i * Math.PI) / 8)
      const angle = time * 33 + i * 4.53
      end
        .set(
          i * 0.067 - 0.268,
          -0.066 + bow * (0.1 + 0.077 * Math.cos(angle)),
          0.3 + bow * (0.15 + 0.074 * Math.sin(angle + i)),
        )
        .applyMatrix4(socket.matrixWorld)
      pose.position.lerpVectors(start, end, 0.5)
      pose.lookAt(end)
      pose.scale.set(0.019, 0.019, start.distanceTo(end) + 0.009)
      pose.updateMatrix()
      flecks.setMatrixAt(flecks.count, pose.matrix)
      flecks.setColorAt(flecks.count++, color)
      start.copy(end)
    }
  }

  function shower(age: number, jets: Jet[], calm: boolean) {
    for (let i = 0; i < (calm ? 14 : 48); i++) {
      const t = age - 0.0043 * i
      const life = 0.31 + 0.4 * ((0.393 * i) % 1)
      if (t < 0 || t > life) continue
      const { origin, normal } = jets[Math.floor(i / 12)]
      const a = i * 2.39996
      const v = 2.06 + 3.95 * ((i * 0.738) % 1)
      aim.copy(normal).multiplyScalar(5.26 + (i % 4))
      aim.x += Math.cos(a) * v
      aim.y += 1.07 + Math.sin(a) * v
      aim.z -= 0.37 * v
      pose.position
        .copy(origin)
        .addScaledVector(aim, t)
        .addScaledVector(gravity, t * t)
      if (pose.position.y < 0.11) continue
      aim.addScaledVector(gravity, 2 * t).add(pose.position)
      pose.lookAt(aim)
      const f = 1 - t / life
      const size = (0.008 + (i % 3) * 0.004) * f
      pose.scale.set(size, size, (0.1 + 0.058 * (i % 4)) * f)
      pose.updateMatrix()
      flecks.setMatrixAt(flecks.count, pose.matrix)
      const k = (calm ? 0.57 : 4) * f
      flecks.setColorAt(flecks.count++, color.setRGB(1.28 * k, k * f * 0.53, k * f * f * 0.137))
    }
  }

  // Leave each cloud where its vent was when it escaped. No smoke pinned
  // to the armour sliding sideways when the carrier changes direction.
  const trail = Array.from({ length: 32 }, () => ({
    cycle: -Infinity,
    at: new T.Vector3(),
    direction: new T.Vector3(),
  }))
  function vent(
    time: number,
    age: number,
    origin: T.Vector3,
    normal: T.Vector3,
    side: number,
    calm: boolean,
    slow: boolean,
  ) {
    for (let i = 0; i < (slow ? 5 : 16); i++) {
      const offset = side < 0 ? i : 16 + i
      const sample = trail[offset]
      const period = 1.24
      const phase = time / period + offset * 0.6875
      const cycle = Math.floor(phase)
      const t = (phase - cycle) * period
      if (age < t) continue
      if (cycle !== sample.cycle) {
        sample.cycle = cycle
        sample.at.copy(origin)
        sample.direction.copy(normal)
      }
      const force = 1 - ease(age - t, 0.05, 0.6)
      const swirl = cycle * 2.94 + offset
      const life = t / period
      pose.position.copy(sample.at).addScaledVector(sample.direction, (force * 1.72 + 0.9) * (1 - Math.exp(-t * 3)))
      pose.position.y += t * (1.36 + 0.49 * Math.cos(swirl))
      pose.position.x += (0.95 + Math.sin(swirl) * 0.64) * t
      pose.rotation.set(0, 0, swirl + side * t)
      pose.scale.setScalar((0.36 + 1.62 * t) * (force * 0.7 + 0.94))
      pose.updateMatrix()
      clouds.setMatrixAt(clouds.count, pose.matrix)
      const density = (0.45 + 0.36 * force) * ease(t, 0, 0.045) * (1 - ease(life, 0.23, 1))
      const thermal = (calm ? 0.21 : 1) * (1 - ease(t, 0, 0.63)) * (0.21 + force * 0.79)
      clouds.setColorAt(clouds.count++, color.setRGB(density, thermal, life))
    }
  }

  let previous: Mission | undefined
  return {
    arc,
    shower,
    vent,
    reset(m: Mission) {
      if (previous !== m) {
        for (const sample of trail) sample.cycle = -Infinity
        previous = m
      }
      flecks.count = clouds.count = 0
    },
    commit() {
      for (const mesh of [flecks, clouds]) {
        if (!mesh.count) continue
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true
      }
    },
  }
}

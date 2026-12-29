import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Hardware } from './breach-pod'
import type { PodBreak } from './mission'
import { model, stationFinish } from './asset'
import { clamp, platformObstacles, type Breakup, type Mission, type Point } from './mission'

const parts = ['Motor', 'Lens', 'Plate', 'Core', 'Kite_Skid', 'Heron_Aerial', 'Haetae_Guard'] as const
const impactNames = ['motor', 'lens', 'plate', 'core', 'plate', 'plate', 'plate', 'plate', 'motor', 'plate'] as const
const budget = 60
const up = new T.Vector3(0, 1, 0)
const half = Math.PI * 0.5
const right = new T.Vector3(1, 0, 0)
type Piece = {
  part: number
  p: T.Vector3
  v: T.Vector3
  q: T.Quaternion
  axis: T.Vector3
  rest: T.Quaternion
  spin: number
  size: number
  age: number
  floor: number
  settled: boolean
  bounced: boolean
  nextSmoke: number
  hot: boolean
}
type Smoke = (at: Point, hot: boolean, size: number) => void
type Touchdown = (at: Point, velocity: Point, strength: number, core: boolean) => void

// A part starts on its actual side of the airframe. Model axes are expressed
// in the pose it comes to rest in, so the optical glass starts facing forward.
const guards = {
  scout: [2, 0.21, 0.15, -0.06, 0],
  interceptor: [4, 0.55, -0.12, 0.08, half],
  sniper: [5, 0.31, 0.33, -0.02, half],
  heavy: [6, 0.334, 0.03, 0.32, half],
}

// Collect each contact candidate once, ignoring seams duplicated for
// normals, UVs and paint. The 48-bit key resolves 16 µm over each metre.
function contactPoints(g: T.BufferGeometry) {
  const xyz = g.getAttribute('position')
  const points: number[] = []
  const seen = new Set<number>()
  for (let i = 0; i < xyz.count; i++) {
    const x = xyz.getX(i),
      y = xyz.getY(i),
      z = xyz.getZ(i)
    const key = (Math.round(x * 65536) * 65536 + Math.round(y * 65536)) * 65536 + Math.round(z * 65536)
    if (seen.has(key)) continue
    seen.add(key)
    points.push(x, y, z)
  }
  return new Float32Array(points)
}

export function createWreck(
  scene: T.Scene,
  probe: T.Texture | null,
  smoke: Smoke,
  touchdown: Touchdown,
  installChips: (asset: T.Group) => void,
) {
  const group = new T.Group()
  scene.add(group)
  const pieces: Piece[] = []
  const batches: T.InstancedMesh[] = []
  const bounds: T.Vector3[] = []
  const vertices: Float32Array[] = []
  const down = new T.Vector3()
  function contactHeight(b: Piece) {
    down.set(0, -1, 0).applyQuaternion(rotation.copy(b.q).conjugate())
    let reach = 0
    const p = vertices[b.part]
    for (let i = 0; i < p.length; i += 3) reach = Math.max(reach, down.x * p[i] + down.y * p[i + 1] + down.z * p[i + 2])
    return reach * b.size
  }
  const root = new T.Quaternion(),
    rotation = new T.Quaternion(),
    scale = new T.Vector3()
  const matrix = new T.Matrix4(),
    color = new T.Color()
  let clang = 0
  let thud = 0
  const ready = model(group, 'wreckage', (asset) => {
    const components = parts.map((name) => {
      const mesh = asset.getObjectByName(name)
      if (!(mesh instanceof T.Mesh)) throw Error('Missing wreckage ' + name)
      return mesh
    })
    stationFinish(asset, probe)
    installChips(asset)
    // The red channel of the instance multiplier carries cooling age. Use
    // the copper and exposed connectors of the original vertex paint as a
    // thermal mask, so insulation and ceramic stay dark between the leads.
    const metal = components[0].material
    if (metal instanceof T.MeshStandardMaterial)
      metal.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying float liveMetal;\n' +
          shader.vertexShader.replace(
            '#include <color_vertex>',
            `#include <color_vertex>
          float heat=max(0.,(instanceColor.r-.94)/3.);
          float wire=smoothstep(.025,.23,color.r-color.b);
          liveMetal=heat*heat*(.07+wire*(.39+1.67*color.g));`,
          )
        shader.fragmentShader =
          'varying float liveMetal;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
          totalEmissiveRadiance+=vec3(1.,.165,.011)*liveMetal;`,
          )
      }
    for (const mesh of components) register(mesh.geometry, mesh.material, mesh.name)
  })
  function register(g: T.BufferGeometry, material: T.Material, name: string, capacity = 20) {
    g.computeBoundingBox()
    bounds.push(g.boundingBox!.getSize(new T.Vector3()).multiplyScalar(0.5))
    vertices.push(contactPoints(g))
    const batch = new T.InstancedMesh(g, material, capacity)
    batch.name = 'Wreck_' + name
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batch.setColorAt(0, color)
    batch.count = 0
    batch.frustumCulled = false
    group.add(batch)
    batches.push(batch)
    return batch
  }
  // Reuse the actual pod surfaces. Bake a folded hinge for each severed
  // claw, then put the housing and turbine on their flat resting faces.
  function attachPod(hardware: Hardware) {
    if (batches.length !== parts.length) return
    const metal = hardware.material.clone()
    metal.envMap = probe
    metal.envMapIntensity = 0.46
    const tip = hardware.tooth.clone().rotateY(-0.42).translate(0, 0, 0.203)
    const jaw = mergeGeometries([hardware.claw, tip])
    tip.dispose()
    if (!jaw) {
      metal.dispose()
      return
    }
    const shell = register(hardware.shell.clone().rotateX(half), metal, 'BreachShell')
    register(hardware.rotor.clone().rotateX(half), metal, 'BreachRotor')
    register(jaw.center(), metal, 'BreachClaw', 40)
    return shell
  }
  function scatterPod(at: Point, cause: PodBreak) {
    if (batches.length < parts.length + 3) return
    if (pieces.length + 6 > budget) pieces.splice(0, 6)
    root.setFromAxisAngle(up, cause.yaw)
    const force = cause.safe ? 1 : 1.96
    for (let i = 0; i < 6; i++) {
      const jaw = i >= 2
      const phi = (i - 1.5) * half
      const radius = jaw ? (cause.released ? 0.384 : 0.29) : 0
      const p = new T.Vector3(Math.cos(phi) * radius, Math.sin(phi) * radius, i === 0 ? -0.04 : 0.08)
      p.applyQuaternion(root).add(at)
      const q = root.clone()
      if (jaw) {
        q.multiply(rotation.setFromAxisAngle(new T.Vector3(0, 0, 1), phi))
        q.multiply(rotation.setFromAxisAngle(up, cause.released ? 1.09 : 0))
      } else q.multiply(rotation.setFromAxisAngle(right, -half))
      const v = jaw
        ? new T.Vector3(Math.cos(phi) * 2.8, Math.sin(phi) * 2.2, 0.45 * Math.cos(i * 4))
        : new T.Vector3(i ? 0.7 : -0.45, i ? 1.4 : 0, i ? 1.89 : -0.97)
      v.applyQuaternion(root).multiplyScalar(force)
      v.y += 0.69
      const axis = new T.Vector3(Math.sin(i + 1), Math.sin(i * 3.12), Math.cos(i * 5)).normalize()
      pieces.push({
        part: parts.length + Math.min(2, i), p, v, q, axis, rest: new T.Quaternion(),
        spin: (i === 0 ? 5.8 : i === 1 ? 26 : i * 2.3 + 8) * force, size: 1,
        age: 0, floor: 0, settled: false, bounced: false, nextSmoke: cause.safe ? Infinity : 0, hot: !cause.safe,
      })
    }
  }
  function scatter(at: Point, cause: Breakup) {
    if (!batches.length) return false
    root.setFromAxisAngle(up, cause.yaw)
    const flight = new T.Vector3().copy(cause.flight)
    const impulse = new T.Vector3().copy(cause.impulse)
    // Keep the debris trajectory stable across render rates. Spray, plume and
    // audio sampling must not change how the next airframe breaks apart.
    let seed = Math.floor(1000 * (at.x + at.z * 37 + at.y * 97 + cause.yaw * 79))
    const rnd = (a: number, b: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return a + (b - a) * (seed / 4294967296)
    }
    const [panel, dx, dy, dz, roll] = guards[cause.variant] ?? guards.scout
    const specialist = cause.variant === 'interceptor' || cause.variant === 'sniper'
    const wing = cause.variant === 'heavy' ? 0.59 : specialist ? 0.49 : 0.55
    const sockets = [
      [0, -wing, 0.08, 0, 0],
      [0, wing, 0.08, 0, 0],
      [1, 0, 0.013, 0.295, half],
      [panel, -dx, dy, dz, roll],
      [panel, dx, dy, dz, roll],
      [3, 0, -0.03, -0.085, 0],
    ]
    // Evict in groups of six, keeping at most ten complete wrecks.
    // This caps each paired part at twenty and each claw batch at forty.
    if (pieces.length + sockets.length > budget) pieces.splice(0, sockets.length)
    for (const [part, x, y, z, tilt] of sockets) {
      const motor = part === 0
      const lens = part === 1
      const core = part === 3
      const size = cause.size * (specialist && motor ? 0.79 : 1)
      const exposed = cause.critical ? lens : x * cause.side > 0.05
      const offset = new T.Vector3(x, y, z).applyQuaternion(root)
      const p = new T.Vector3().copy(at).addScaledVector(offset, cause.size)
      const force = core ? 0.69 : motor ? rnd(1.18, 2.23) : lens ? 1.44 : rnd(1.74, 2.36)
      const v = offset.normalize().multiplyScalar((force + (exposed ? 0.94 : 0)) / Math.sqrt(cause.size))
      v.addScaledVector(flight, 0.69).addScaledVector(impulse, (core ? 0.69 : 0.46) / size)
      v.y += core ? 0.47 : lens && exposed ? 1.98 : rnd(0.7, 1.95)
      const q = root.clone().multiply(rotation.setFromAxisAngle(right, tilt))
      const axis = new T.Vector3(rnd(-1, 1), motor ? Math.sign(x) * 1.32 : rnd(-0.8, 0.8), rnd(-1, 1)).normalize()
      const spin = ((motor ? rnd(24, 34) : core ? rnd(4, 8) : rnd(9, 17)) * (exposed ? 1.3 : 1)) / size
      pieces.push({
        part,
        p,
        v,
        q,
        axis,
        rest: new T.Quaternion(),
        spin,
        size,
        age: 0,
        floor: 0,
        settled: false,
        bounced: false,
        nextSmoke: 0,
        hot: exposed || core,
      })
    }
    return true
  }
  function shock(at: Point) {
    for (const b of pieces) {
      const dist = b.p.distanceTo(at)
      if (dist > 4.8) continue
      const strength = ((1 - dist / 4.8) * (b.part === 3 ? 2.5 : 4.3)) / b.size
      const force = new T.Vector3(b.p.x - at.x, Math.max(0.45, b.p.y - at.y + 0.78), b.p.z - at.z)
      b.v.addScaledVector(force.normalize(), strength)
      b.spin += strength * 3
      b.settled = b.bounced = false
    }
  }
  function integrate(b: Piece, dt: number, m: Mission) {
    const { p, v, q } = b
    const extent = bounds[b.part]
    const radius = Math.max(extent.x, extent.z) * b.size * 0.9
    const x = p.x,
      y = p.y,
      z = p.z
    v.y -= 9.81 * dt
    p.addScaledVector(v, dt)
    q.premultiply(rotation.setFromAxisAngle(b.axis, b.spin * dt))
    const station = m.chapter === 1
    let floor = !station || p.x < 9 ? 0 : -1.17
    const roof = station ? 4.72 : m.chapter === 2 ? 3.61 : m.chapter === 3 ? 10.9 : Infinity
    if (p.y > roof - radius) {
      p.y = roof - radius
      v.y = -Math.abs(v.y) * 0.4
    }
    if (station) {
      if (Math.abs(p.z) > 42.85 - radius) {
        p.z = Math.sign(p.z) * (42.85 - radius)
        v.z *= -0.42
      }
      if (p.x < -8.78 + radius) {
        p.x = -8.78 + radius
        v.x = Math.abs(v.x) * 0.43
      }
      if (
        m.train > 0 &&
        m.train < 2 &&
        Math.abs(p.z - (m.train - 1) * 115) < 48 &&
        p.x > 9.3 - radius &&
        x <= 9.3 - radius
      ) {
        p.x = 9.3 - radius
        v.x = -Math.abs(v.x) * 0.43
      }
    }
    for (const wall of station ? platformObstacles : m.obstacles) {
      if (p.x < wall.x1 - radius || p.x > wall.x2 + radius || p.z < wall.z1 - radius || p.z > wall.z2 + radius) continue
      if (y >= wall.y2 - 0.005) {
        if (p.x >= wall.x1 && p.x <= wall.x2 && p.z >= wall.z1 && p.z <= wall.z2) floor = Math.max(floor, wall.y2)
      } else if (x <= wall.x1 - radius || x >= wall.x2 + radius) {
        p.x = x < wall.x1 ? wall.x1 - radius : wall.x2 + radius
        v.x *= -0.46
      } else if (z <= wall.z1 - radius || z >= wall.z2 + radius) {
        p.z = z < wall.z1 ? wall.z1 - radius : wall.z2 + radius
        v.z *= -0.46
      }
    }
    b.floor = floor
    if (p.y > floor + extent.length() * b.size) return
    const support = contactHeight(b)
    if (p.y <= floor + support) {
      const speed = -v.y
      p.y = floor + support
      if (!b.bounced && speed > 2.1) {
        b.bounced = true
        const core = b.part === 3
        const strength = clamp(speed / 7)
        if ((core ? thud <= 0 : clang <= 0) && p.distanceToSquared(m.player) < 20 * 20) {
          m.events.push({
            type: 'sound',
            name: 'clatter',
            at: { x: p.x, y: p.y, z: p.z },
            part: impactNames[b.part],
            strength,
          })
          if (core) thud = 0.065
          clang = 0.12
        }
        if (floor >= 0 && (core || b.hot || b.part === 0))
          touchdown({ x: p.x, y: floor + 0.023, z: p.z }, v, strength, core)
        else smoke(p, false, 0.17)
      }
      const heavy = b.part === 3 || b.part === 6
      v.y = Math.max(0, speed) * (heavy ? 0.2 : b.part === 1 ? 0.3 : 0.37)
      v.x *= heavy ? 0.59 : 0.76
      v.z *= heavy ? 0.59 : 0.76
      b.spin *= heavy ? 0.51 : 0.62
      if (speed < 1.05 && b.spin < 4) {
        // Keep the yaw and nearest landing face. Never rotate through
        // the ground to present a clean front side after a hard landing.
        down.copy(up).applyQuaternion(q)
        if (down.y < 0) down.negate()
        b.rest.setFromUnitVectors(down, up).multiply(q)
        v.set(0, 0, 0)
        b.spin = 0
        b.settled = true
      }
    }
  }
  function update(
    m: Mission,
    dt: number,
    shadow: (at: Point, floor: number, size: number) => void,
    reducedFlashes: boolean,
  ) {
    if (!batches.length) return
    clang -= dt
    thud -= dt
    const steps = Math.ceil(dt * 120)
    for (const mesh of batches) mesh.count = 0
    for (let i = pieces.length - 1; i >= 0; i--) {
      const b = pieces[i]
      b.age += dt
      if (b.age >= 30) {
        pieces.splice(i, 1)
        continue
      }
      // A bus can drive away and a barrier under a sleeping part can break.
      if (
        m.chapter >= 4 &&
        b.settled &&
        b.floor > 0 &&
        !m.obstacles.some(
          (wall) => wall.y2 === b.floor && b.p.x >= wall.x1 && b.p.x <= wall.x2 && b.p.z >= wall.z1 && b.p.z <= wall.z2,
        )
      )
        b.settled = false
      let j = 0
      for (; j < steps && !b.settled; j++) integrate(b, dt / steps, m)
      if (b.settled && j < steps && !b.q.equals(b.rest)) {
        // Only integrate the fraction left after the first floor contact.
        // Resting on the tilted support must never bury the high corner.
        b.q.slerp(b.rest, 1 - Math.exp((-16 * dt * (steps - j)) / steps))
        if (Math.abs(b.q.dot(b.rest)) > 1 - 1e-9) b.q.copy(b.rest)
        b.p.y = b.floor + contactHeight(b)
      }
      const core = b.part === 3,
        burning = core ? 3.25 : b.hot ? 1.86 : b.part === 0 ? 0.94 : 0.4
      const heat = (b.nextSmoke === Infinity ? 0 : clamp(1 - b.age / burning)) * (reducedFlashes ? 0.18 : 1)
      if (heat > 0 && b.age >= b.nextSmoke) {
        b.nextSmoke = b.age + (core ? 0.075 : 0.137)
        smoke(b.p, core || b.age < 0.41, (0.21 + 0.19 * heat) * b.size)
      }
      const mesh = batches[b.part],
        size = b.size * clamp((30 - b.age) * 2)
      if (b.p.y - b.floor < 0.52 && b.floor >= 0) {
        const width = Math.max(bounds[b.part].x, bounds[b.part].z) * 3.5
        shadow(b.p, b.floor, width * size * clamp(1.35 - (b.p.y - b.floor) * 2.7))
      }
      matrix.compose(b.p, b.q, scale.setScalar(size))
      if (size < b.size) matrix.elements[13] = b.floor + (b.p.y - b.floor) * (size / b.size)
      mesh.setMatrixAt(mesh.count, matrix)
      mesh.setColorAt(mesh.count++, color.setRGB(0.94 + heat * 3, 0.94 + 0.13 * heat, 0.94 - 0.57 * heat))
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }
  function clear() {
    clang = thud = pieces.length = 0
    for (const mesh of batches) {
      mesh.count = 0
      mesh.visible = false
    }
  }
  return { ready, scatter, scatterPod, attachPod, shock, update, clear, batches }
}

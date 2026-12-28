import * as T from 'three'
import { model, stationFinish } from './asset'
import { clamp, platformObstacles, type Breakup, type Mission, type Point } from './mission'

const parts = ['Motor', 'Lens', 'Plate', 'Core'] as const
const up = new T.Vector3(0, 1, 0)
const half = Math.PI * 0.5
const rnd = T.MathUtils.randFloat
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
}
type Smoke = (at: Point, hot: boolean, size: number) => void

// A part starts on its actual side of the airframe. Model axes are expressed
// in the pose it comes to rest in, so the optical glass starts facing forward.
const sockets = [
  [0, -0.52, 0.018, 0, 0],
  [0, 0.52, 0.018, 0, 0],
  [1, 0, 0.013, 0.295, half],
  [2, -0.21, 0.15, -0.06, 0],
  [2, 0.21, 0.15, -0.06, 0],
  [3, 0, -0.03, -0.085, 0],
]

// Resolve contact at 120 Hz, even if the renderer skips frames. The horizontal
// footprint is round. The vertical support changes as the part tumbles.
export function createWreck(scene: T.Scene, probe: T.Texture | null, smoke: Smoke) {
  const group = new T.Group()
  scene.add(group)
  const pieces: Piece[] = []
  const batches: T.InstancedMesh[] = []
  const bounds: T.Vector3[] = []
  const root = new T.Quaternion(),
    rotation = new T.Quaternion(),
    scale = new T.Vector3()
  const matrix = new T.Matrix4(),
    color = new T.Color()
  let clang = 0
  const ready = model(group, 'wreckage', (asset) => {
    const components = parts.map((name) => {
      const mesh = asset.getObjectByName(name)
      if (!(mesh instanceof T.Mesh)) throw Error('Missing wreckage ' + name)
      return mesh
    })
    stationFinish(asset, probe)
    for (const mesh of components) {
      const g = mesh.geometry
      g.computeBoundingBox()
      bounds.push(g.boundingBox!.getSize(new T.Vector3()).multiplyScalar(0.5))
      const batch = new T.InstancedMesh(g, mesh.material, 20)
      batch.name = 'Wreck_' + mesh.name
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      batch.setColorAt(0, color)
      batch.count = 0
      batch.frustumCulled = false
      group.add(batch)
      batches.push(batch)
    }
  })
  function scatter(at: Point, cause: Breakup) {
    if (!batches.length) return false
    root.setFromAxisAngle(up, cause.yaw)
    const flight = new T.Vector3().copy(cause.flight)
    const impulse = new T.Vector3().copy(cause.impulse)
    for (const [part, x, y, z, tilt] of sockets) {
      const size = cause.size,
        motor = part === 0,
        core = part === 3
      const offset = new T.Vector3(x, y, z).applyQuaternion(root)
      const p = new T.Vector3().copy(at).addScaledVector(offset, size)
      const v = offset
        .clone()
        .normalize()
        .multiplyScalar(core ? 0.69 : motor ? rnd(1.18, 2.23) : part === 1 ? 1.44 : rnd(1.74, 2.36))
      v.addScaledVector(flight, 0.69).addScaledVector(impulse, (core ? 0.69 : 0.46) / size)
      v.y += core ? 0.47 : part === 1 && cause.critical ? 1.98 : rnd(0.7, 1.95)
      const q = root.clone().multiply(rotation.setFromAxisAngle(new T.Vector3(1, 0, 0), tilt))
      const axis = new T.Vector3(rnd(-1, 1), motor ? Math.sign(x) * 1.32 : rnd(-0.8, 0.8), rnd(-1, 1)).normalize()
      const rest = new T.Quaternion().setFromAxisAngle(up, rnd(-Math.PI, Math.PI))
      const spin = (motor ? rnd(25, 37) : core ? rnd(4, 8) : rnd(9, 17)) / size
      pieces.push({
        part,
        p,
        v,
        q,
        axis,
        rest,
        spin,
        size,
        age: 0,
        floor: 0,
        settled: false,
        bounced: false,
        nextSmoke: 0,
      })
    }
    // Ten complete airframes, oldest first. Persistent pieces don't
    // participate in gameplay collision or block the next shot.
    if (pieces.length > 60) pieces.splice(0, pieces.length - 60)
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
    const cosine = Math.abs(1 - 2 * (q.x * q.x + q.z * q.z))
    const support = extent.y * b.size * cosine + radius * Math.sqrt(Math.max(0, 1 - cosine * cosine))
    let floor = p.x < 9 ? 0 : -1.17
    if (p.y > 4.72 - radius) {
      p.y = 4.72 - radius
      v.y = -Math.abs(v.y) * 0.4
    }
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
    for (const wall of platformObstacles) {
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
    if (p.y <= floor + support) {
      const speed = -v.y
      p.y = floor + support
      if (!b.bounced && speed > 2.1) {
        b.bounced = true
        if (clang <= 0 && p.distanceToSquared(m.player) < 20 * 20) {
          m.events.push({ type: 'sound', name: 'clatter', at: { x: p.x, y: p.y, z: p.z } })
          clang = 0.116
        }
        smoke(p, false, 0.17)
      }
      v.y = Math.max(0, speed) * (b.part === 3 ? 0.22 : 0.38)
      v.x *= 0.76
      v.z *= 0.76
      b.spin *= 0.62
      if (speed < 1.05 && b.spin < 4) b.settled = true
    }
  }
  function update(m: Mission, dt: number, shadow: (at: Point, floor: number, size: number) => void) {
    if (!batches.length) return
    clang -= dt
    const steps = Math.ceil(dt * 120)
    for (const mesh of batches) mesh.count = 0
    for (let i = pieces.length - 1; i >= 0; i--) {
      const b = pieces[i]
      b.age += dt
      if (b.age >= 30) {
        pieces.splice(i, 1)
        continue
      }
      for (let j = 0; j < steps && !b.settled; j++) integrate(b, dt / steps, m)
      if (b.settled) {
        b.q.slerp(b.rest, 1 - Math.exp(-16 * dt))
        b.p.y = T.MathUtils.damp(b.p.y, b.floor + bounds[b.part].y * b.size, 16, dt)
      }
      const core = b.part === 3,
        burning = core ? 3.25 : b.part === 0 ? 1.25 : 0.57
      const heat = clamp(1 - b.age / burning)
      if (heat > 0 && b.age >= b.nextSmoke) {
        b.nextSmoke = b.age + (core ? 0.075 : 0.137)
        smoke(b.p, core || b.age < 0.41, (0.21 + 0.19 * heat) * b.size)
      }
      const mesh = batches[b.part],
        size = b.size * clamp((30 - b.age) * 2)
      if (b.p.y - b.floor < 0.45 && b.floor >= 0)
        shadow(b.p, b.floor, 0.82 * size * clamp(1.3 - (b.p.y - b.floor) * 2.7))
      matrix.compose(b.p, b.q, scale.setScalar(size))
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
    clang = pieces.length = 0
    for (const mesh of batches) mesh.count = 0
  }
  return { ready, scatter, shock, update, clear }
}

import * as T from 'three'
import { clamp, stationTubes, type Event } from './mission'

const tau = Math.PI * 2
const rnd = T.MathUtils.randFloat
const up = new T.Vector3(0, 1, 0)
const forward = new T.Vector3(0, 0, 1)
type Hit = Extract<Event, { type: 'mark' }>
type Chip = {
  p: T.Vector3
  v: T.Vector3
  axis: T.Vector3
  q: T.Quaternion
  scale: T.Vector3
  age: number
  life: number
  bounce: number
  kind: number
  color: T.Color
}

// A torn metal lip catches a thin sliver of light. Glazed tile loses flakes
// first, leaving an irregular pit with radial fractures and powder around it.
function scar(metal: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  c.translate(128, 128)
  const falloff = c.createRadialGradient(0, 0, 8, 0, 0, 123)
  falloff.addColorStop(0, '#070605e8')
  falloff.addColorStop(0.36, metal ? '#201713a6' : '#83776699')
  falloff.addColorStop(1, '#11111300')
  c.fillStyle = falloff
  c.fillRect(-128, -128, 256, 256)
  const sectors = metal ? 43 : 21
  const rim = Array.from({ length: sectors }, (_, i) => {
    const r = rnd(metal ? 27 : 19, metal ? 33 : 46)
    return [Math.cos((i * tau) / sectors) * r, Math.sin((i * tau) / sectors) * r]
  })
  function layer(s: number, x: number, y: number, color: string) {
    c.beginPath()
    for (const [px, py] of rim) c.lineTo(px * s + x, py * s + y)
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  if (!metal) {
    for (let j = 0; j < 10; j++) {
      c.save()
      c.rotate(j * 2.4)
      const n = Math.floor(rnd(4, 9))
      const steps = Array.from({ length: n }, (_, i) => [i * 15, rnd(-5, 5) + i * 1.6])
      for (const side of [-1, 1]) {
        c.beginPath()
        for (const [x, y] of steps) c.lineTo(x, y + side * 0.9)
        c.lineWidth = 1.3
        c.strokeStyle = side === 1 ? '#9da4a87d' : '#030406eb'
        c.stroke()
      }
      c.restore()
    }
  }
  layer(1.12, -2, 1, metal ? '#161612' : '#232024')
  layer(1.02, 1, 3, metal ? '#93918b' : '#89837a')
  layer(0.88, 2, 5, metal ? '#535963' : '#343337')
  for (let i = 0; i < 370; i++) {
    const a = rnd(0, tau),
      d = 19 + Math.random() ** 2 * 90
    const w = rnd(1, 6) * (1 - d / 118)
    c.fillStyle = i % 4 ? '#201c1a6e' : '#c7c6ba94'
    c.fillRect(Math.cos(a) * d, Math.sin(a) * d, w, w * 1.2)
  }
  layer(0.72, 2, 0, '#111116')
  layer(0.59, 0, 1, '#050608')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1.5,
  })
  return new T.InstancedMesh(new T.PlaneGeometry(), material, 72)
}

function shardGeometry() {
  // Triangular slivers with unequal ends, flat normals and a bright bevel.
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.52, 0, 0.34, 0.26, 0, 0.41, 0.43, 0, -0.5, -0.37, 0, -0.26, 0.1, 0.13, 0.02], 3),
  )
  g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4, 0, 3, 2, 2, 1, 0])
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}

export function createSurfaceDamage(scene: T.Scene, probe: T.Texture | null) {
  const decals = [scar(false), scar(true)]
  const cursor = [0, 0]
  const shards = new T.InstancedMesh(
    shardGeometry(),
    new T.MeshStandardMaterial({
      envMap: probe,
      envMapIntensity: 0.64,
      metalness: 0.41,
      roughness: 0.22,
      side: T.DoubleSide,
    }),
    240,
  )
  shards.setColorAt(0, new T.Color())
  const chips: Chip[] = []
  const t = new T.Object3D(),
    spin = new T.Quaternion(),
    normal = new T.Vector3(),
    color = new T.Color()
  const batches = [...decals, shards]
  for (const mesh of batches) {
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }
  function add(hit: Hit) {
    const { at, surface, tube } = hit
    normal.copy(hit.normal)
    const glass = surface === 'glass',
      wet = surface === 'puddle',
      metal = surface === 'metal'
    if (tube === undefined && !hit.transient && !wet) {
      const index = metal ? 1 : 0
      const mesh = decals[index]
      t.position.copy(at).addScaledVector(normal, 0.005)
      t.quaternion.setFromUnitVectors(forward, normal)
      t.rotateZ(rnd(0, tau))
      t.scale.setScalar((metal ? 0.116 : 0.186) * rnd(0.88, 1.19))
      t.updateMatrix()
      mesh.setMatrixAt(cursor[index]++ % mesh.instanceMatrix.count, t.matrix)
      mesh.count = Math.min(mesh.instanceMatrix.count, cursor[index])
      mesh.visible = true
      mesh.instanceMatrix.needsUpdate = true
    }
    const lamp = tube == null ? null : stationTubes[tube]
    for (let j = 0; j < (glass ? 84 : metal ? 5 : wet ? 24 : 13); j++) {
      const p = new T.Vector3().copy(at).addScaledVector(normal, 0.013)
      const v = new T.Vector3().randomDirection()
      const speed = glass ? rnd(0.23, 3.12) : wet ? rnd(0.63, 3.79) : rnd(0.65, 4.28)
      v.addScaledVector(normal, Math.max(0.24, -v.dot(normal) + 0.17)).multiplyScalar(speed)
      if (glass && lamp) {
        p.z = T.MathUtils.clamp(at.z + rnd(-2.65, 2.65), lamp.z - 2.1, lamp.z + 2.1) + rnd(-0.036, 0.036)
        p.x = lamp.x + (j % 2 ? 0.095 : -0.095)
        v.y = -Math.abs(v.y) - 0.14
      }
      if (wet) v.y = Math.abs(v.y) * 0.84 + 0.47
      const w = glass ? rnd(0.017, 0.074) : wet ? rnd(0.007, 0.019) : rnd(0.009, 0.032)
      const tone = glass ? 0xb0d0d4 : metal ? 0x817363 : wet ? 0x87dbfe : 0xcebf9f
      const scale = new T.Vector3(w, w * 0.61, w * (glass ? rnd(1.28, 3.89) : wet ? 2.78 : 1.35))
      chips.push({
        p,
        v,
        scale,
        age: 0,
        life: glass ? rnd(8, 18) : wet ? 0.56 : rnd(1, 3.8),
        q: new T.Quaternion().random(),
        axis: new T.Vector3().randomDirection(),
        bounce: 0,
        kind: glass ? 1 : wet ? 2 : 0,
        color: new T.Color(tone).multiplyScalar(rnd(0.28, 1.14)),
      })
    }
    if (chips.length > 240) chips.splice(0, chips.length - 240)
  }
  function update(dt: number) {
    shards.count = 0
    for (let i = chips.length - 1; i >= 0; i--) {
      const b = chips[i],
        { p, v, q } = b
      b.age += dt
      if (b.age > b.life) {
        chips.splice(i, 1)
        continue
      }
      if (b.bounce < 3) {
        v.y -= dt * 9.81
        p.addScaledVector(v, dt)
        q.multiply(spin.setFromAxisAngle(b.axis, dt * (17 - 4 * b.bounce)))
        if (p.y < 0.013) {
          if (b.kind === 2) {
            chips.splice(i, 1)
            continue
          }
          p.y = 0.013
          v.y = Math.abs(v.y) * 0.24
          v.x *= 0.62
          v.z *= 0.62
          if (++b.bounce === 3 || v.y < 0.23) {
            b.bounce = 3
            q.setFromAxisAngle(up, rnd(0, tau))
            p.y = 0.007
          }
        }
      }
      const glint =
        b.kind === 1 && !b.bounce ? 1.2 + 5 * Math.pow(Math.max(0, Math.cos(q.w * 32)), 12) : b.kind === 2 ? 2.3 : 0.58
      t.position.copy(p)
      t.quaternion.copy(q)
      t.scale.copy(b.scale).multiplyScalar(clamp((b.life - b.age) * 5))
      t.updateMatrix()
      shards.setMatrixAt(shards.count, t.matrix)
      shards.setColorAt(shards.count++, color.copy(b.color).multiplyScalar(glint))
    }
    shards.visible = shards.count > 0
    if (shards.visible) {
      shards.instanceMatrix.needsUpdate = true
      if (shards.instanceColor) shards.instanceColor.needsUpdate = true
    }
  }
  function clear() {
    for (const mesh of batches) mesh.count = 0
    chips.length = cursor[0] = cursor[1] = 0
  }
  return { add, update, clear, batches }
}

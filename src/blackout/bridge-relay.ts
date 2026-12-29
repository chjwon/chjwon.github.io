import * as T from 'three'
import { artwork, Batch, canvas, finish } from './bridge-mesh'
import type { Mission } from './mission'

const rest = 1.552
const raised = 2.846

// Preprint the three cabinet states. Only the UV offset changes in combat.
// The sleeve and screen have independent pivots and need no extra texture
// upload when a distant relay takes over from the main feed.
function dial(id: string) {
  const ctx = canvas(384, 1152)
  ctx.textAlign = 'center'
  for (const [state, label] of ['차단 완료', '전력 차단', '비상 전원'].entries()) {
    ctx.save()
    ctx.translate(0, 384 * state)
    const light = ['#a1adac', '#aff6ff', '#ffbd52'][state]
    ctx.fillStyle = '#07111b'
    ctx.fillRect(0, 0, 384, 384)
    ctx.fillStyle = light
    for (const x of [16, 318]) for (const y of [16, 361]) ctx.fillRect(x, y, 50, 7)
    ctx.font = 'bold 238px Arial'
    ctx.fillText(id, 192, 229)
    ctx.fillRect(49, 261, 286, 79)
    ctx.fillStyle = '#081324'
    ctx.font = 'bold 51px sans-serif'
    ctx.fillText(label, 192, 319)
    ctx.restore()
  }
  const map = artwork(ctx)
  map.repeat.y = 1 / 3
  return map
}

function lampFace(id: string) {
  const ctx = canvas(320, 384)
  ctx.fillStyle = '#151009'
  ctx.fillRect(0, 0, 320, 384)
  ctx.fillStyle = '#ffae37'
  ctx.fillRect(0, 0, 320, 242)
  ctx.fillStyle = '#18100a'
  ctx.font = 'bold 283px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(id, 160, 223)
  ctx.fillStyle = '#ffb439'
  ctx.beginPath()
  ctx.moveTo(14, 262)
  ctx.lineTo(160, 321)
  ctx.lineTo(306, 262)
  ctx.lineTo(306, 311)
  ctx.lineTo(160, 371)
  ctx.lineTo(14, 311)
  ctx.fill()
  // The micro-louvres disappear into the mip chain at street distances.
  ctx.fillStyle = '#38100833'
  for (let i = 0; i < 384; i += 8) ctx.fillRect(0, i, 320, 2)
  return artwork(ctx)
}

// Opaque geometry would hide a target in the otherwise clear space over
// the cabinet. Feather just the lifting assembly around the line of fire
// when a sight is raised or a drone crosses behind it.
function sight(m: Mission, x: number, z: number, top: number) {
  const p = m.player
  const dx = x - p.x, dz = z - p.z
  const sx = Math.sin(m.yaw), sz = -Math.cos(m.yaw)
  const distance = dx * sx + dz * sz
  if (distance <= 0) return 1
  const side = dx * sz - dz * sx
  const slope = Math.tan(m.pitch)
  const y = p.y + slope * distance
  const edge = Math.max(Math.abs(side) - 0.31, 1.85 - y, y - top)
  if (edge >= 0.25) return 1
  const behind = (target: Mission['enemies'][number]) => {
    const rx = target.x - p.x, rz = target.z - p.z
    const d = rx * sx + rz * sz
    if (d <= distance) return 0
    const radius = target.radius
    const miss = Math.hypot(rx * sz - rz * sx, p.y + d * slope - target.y)
    return 1 - T.MathUtils.smoothstep(miss - radius, 0.12, 0.72)
  }
  let weight = Math.max(m.aim, m.boss ? behind(m.boss) : 0)
  for (const enemy of m.enemies) weight = Math.max(weight, behind(enemy))
  return 1 - weight * (1 - T.MathUtils.smoothstep(edge, 0, 0.25))
}

// A segmented access stencil keeps the cool service and amber backup
// circuits distinct from missile impact circles on the same road.
export function serviceRing() {
  const stencil = new Batch()
  for (let j = 0; j < 8; j++) {
    const a = (Math.PI * j) / 4
    const arc = new T.RingGeometry(1.14, 1.19, 8, 1, a + 0.11, Math.PI / 4 - 0.22)
    stencil.part(arc, 0xb1babf, 0, 0, 0, [-Math.PI / 2, 0, 0])
    for (const side of [-1, 1]) {
      const x = 1.19 * Math.cos(a) + side * 0.085 * Math.sin(a)
      const z = -1.19 * Math.sin(a) + side * 0.085 * Math.cos(a)
      const stroke = new T.PlaneGeometry(0.063, 0.216).rotateX(-Math.PI / 2).rotateY(a + side * 0.51)
      stencil.part(stroke, 0xffffff, x, 0, z)
    }
  }
  return stencil.mesh(new T.MeshBasicMaterial({ vertexColors: true }))
}

export function relayLamp(scene: T.Scene, x: number, z: number, index: number) {
  const id = index ? 'B' : 'A'
  const screen = dial(id)
  const plate = new Batch()
  const sign = new T.PlaneGeometry(0.638, 0.638)
  for (const side of [1, -1])
    plate.part(sign, 0xffffff, 0, 1.207, side * 0.309, [0, side > 0 ? 0 : Math.PI, 0])
  const cabinet = plate.mesh(new T.MeshBasicMaterial({ map: screen }))
  cabinet.name = 'RelayPanel' + id
  cabinet.position.set(x, 0, z)
  const lift = new T.Group()
  lift.name = 'RelayRam' + id
  lift.visible = false
  const proxy = new Batch()
  proxy.box(0, -0.834, 0, 0.093, 1.162, 0.093, 0x808683)
  proxy.box(0, 0, 0, 0.41, 0.52, 0.41, 0x29343b)
  for (const dir of [1, -1]) proxy.box(0, dir * 0.247, 0, 0.45, 0.051, 0.45, 0xe7a035)
  const backup = proxy.mesh(finish())
  backup.material.transparent = true
  backup.name = 'RelayProxy'
  const panels = new Batch()
  const face = new T.PlaneGeometry(0.354, 0.414)
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 2
    panels.part(face, 0xffffff, Math.sin(a) * 0.208, 0, Math.cos(a) * 0.208, [0, a, 0])
  }
  const lamps = panels.mesh(new T.MeshBasicMaterial({ map: lampFace(id), transparent: true }))
  lamps.name = 'RelayFaces'
  lamps.renderOrder = 1
  lift.add(backup, lamps)
  scene.add(cabinet, lift)
  let body: T.Mesh<T.BufferGeometry, T.Material> = backup
  let last = -1, stroke = 0, down = -1, disengage = 0

  return {
    install(asset: T.Group) {
      const lantern = asset.getObjectByName('Relay_Lantern')
      if (!(lantern instanceof T.Mesh) || !(lantern.material instanceof T.MeshStandardMaterial)) return
      lantern.material = lantern.material.clone()
      lantern.material.transparent = true
      lantern.position.set(0, 0, 0)
      backup.visible = false
      body = lantern
      lift.add(lantern)
    },
    update(m: Mission, on: boolean, emergency: boolean, reducedFlashes: boolean) {
      screen.offset.y = emergency ? 0 : on ? 1 / 3 : 2 / 3
      cabinet.material.color.setScalar(on ? emergency && !reducedFlashes ? 1.6 : 1 : 0.18)
      const reduced = m.reducedMotion
      if (emergency) {
        // Sample the breach clock rather than frame delta. Re-entering a
        // checkpoint restores the feed already latched, with no replay.
        const elapsed = index ? m.collapseAge : m.time - m.breachAt
        const t = reduced ? 1 : T.MathUtils.smoothstep(elapsed, 0.04, 0.54)
        stroke = t + (reduced ? 0 : 0.016 * Math.sin(Math.PI * T.MathUtils.smoothstep(elapsed, 0.54, 0.68)))
        down = -1
      } else if (stroke && !reduced && m.time >= last) {
        if (down < 0) {
          down = m.time
          disengage = stroke
        }
        stroke = disengage * (1 - T.MathUtils.smoothstep(m.time - down, 0, 0.41))
      } else stroke = 0
      last = m.time
      lift.visible = stroke > 0
      if (!lift.visible) return
      const y = T.MathUtils.lerp(rest, raised, stroke)
      lift.position.set(x, y, z)
      // A cam turns the head toward the central lane only after the
      // square bezel has cleared the roof socket. Reverse on stow.
      lift.rotation.y = -(index ? 0.49 : 0.24) * T.MathUtils.smoothstep(stroke, 0.46, 0.99)
      const alpha = sight(m, x, z, y + 0.3)
      lift.visible = alpha > 0.01
      lamps.material.opacity = body.material.opacity = alpha
      lamps.material.depthWrite = body.material.depthWrite = alpha === 1
      const light = reducedFlashes ? 1.1 : 2.8 + 0.43 * Math.sin(m.time * 3.8)
      lamps.material.color.setScalar(emergency ? light : 0.07)
    },
  }
}

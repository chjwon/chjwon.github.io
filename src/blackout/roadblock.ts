import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type StageParts, model, stationFinish } from './asset'
import { barrierStrength, clamp, type Mission, type Barrier } from './mission'

const parts = ['Shoes', 'LowerTie', 'UpperTie', 'FrontL', 'FrontR', 'RearL', 'RearR']
const up = new T.Vector3(0, 1, 0)
// Centres in metres match the inspection layout in roadblock.py so
// distant fragments follow the same arcs even before the GLB arrives.
const anchors = [
  new T.Vector3(0, 0.066, 0),
  new T.Vector3(0, 0.16, 0),
  new T.Vector3(0, 1.225, 0),
  ...[-1, 1].flatMap((z) => [-1, 1].map((x) => new T.Vector3(x * 0.435, 0.683, z * 0.28))),
]
const fragmentSizes = [
  new T.Vector3(1.63, 0.128, 1.15),
  new T.Vector3(1.69, 0.134, 1.1),
  new T.Vector3(1.69, 0.134, 1.1),
  new T.Vector3(0.81, 0.96, 0.54),
]
const fragmentTints = [0x222325, 0x9a3214, 0xe95923, 0xbb4321].map((color) => new T.Color(color))

// One inexpensive draw for distant dividers, also available on the very
// first frame and if the detail model is unavailable.
function simpleShell() {
  const boxes: T.BufferGeometry[] = []
  function block(x: number, y: number, z: number, w: number, h: number, d: number, hex: number, roll = 0) {
    const g = new T.BoxGeometry(w, h, d).rotateZ(roll).translate(x, y, z)
    const color = new T.Color(hex)
    const a = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < a.count; i++) a.setXYZ(i, color.r, color.g, color.b)
    g.setAttribute('color', a)
    boxes.push(g)
  }
  block(0, 0.674, 0, 1.665, 1.22, 1.05, 0xd44e22)
  block(0, 0.074, 0, 1.63, 0.148, 1.161, 0x282627)
  for (const side of [-1, 1]) {
    for (const y of [0.26, 1.075]) block(0, y, 0.532 * side, 1.47, 0.075, 0.03, 0x402c24)
    block(0, 0.723, 0.537 * side, 1.595, 0.431, 0.041, 0xece6d4)
    for (const s of [-1, 1])
      for (const off of [0.28, 0.56]) block(s * off, 0.723, 0.559 * side, 0.14, 0.404, 0.023, 0xd94b1c, -s * 0.47)
  }
  return mergeGeometries(boxes)
}

function punctures() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  c.translate(128, 128)
  for (let i = 0; i < 17; i++) {
    c.rotate(2.4)
    c.beginPath()
    c.moveTo(10, -2)
    c.lineTo(43 + (i % 5) * 4, -4)
    c.lineTo(47 + (i % 5) * 4, 4)
    c.lineTo(74 + 40 * Math.sin(i * 4), 4)
    c.strokeStyle = i % 2 ? '#280c06c9' : '#ffd7a795'
    c.lineWidth = 2.8
    c.stroke()
  }
  for (const [i, color] of ['#541c09cc', '#fde1ad', '#641e04', '#0c1012'].entries()) {
    c.beginPath()
    for (let j = 0; j < 43; j++) {
      const a = (j * 2 * Math.PI) / 43,
        r = (i === 0 ? 59 : 48 - i * 7) + 9 * Math.cos(j * 39)
      c.lineTo(r * Math.cos(a), r * Math.sin(a) + i * 3)
    }
    c.fillStyle = color
    c.fill()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

export function createRoadblocks(scene: T.Scene, probe: T.Texture | null, stage?: StageParts) {
  const batches: T.InstancedMesh[] = []
  const work = new T.Object3D()
  const tint = new T.Color()
  const axis = new T.Vector3()
  const middle = new T.Vector3()
  const size = new T.Vector3()
  function batch(g: T.BufferGeometry, material: T.Material, max = 12, shadow = true) {
    const mesh = new T.InstancedMesh(g, material, max)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    if (shadow) mesh.layers.enable(7)
    scene.add(mesh)
    batches.push(mesh)
    return mesh
  }
  const proxy = batch(
    simpleShell(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, envMap: probe, envMapIntensity: 0.32 }),
  )
  const fragments = batch(new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: 0.67 }), 12 * parts.length)
  const scratchColor = new T.Color()
  const scars = batch(new T.PlaneGeometry(), punctures(), 12 * barrierStrength, false)
  const ground = batch(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      color: 0x060600,
      opacity: 0.38,
    }),
    12,
    false,
  )
  const pieces: T.InstancedMesh[] = []
  const pivots: T.Vector3[] = []
  let fitted = false
  const ready = model(scene, 'roadblock', (root) => {
    const objects = parts.map((name) => root.getObjectByName(name))
    if (!objects.every((o) => o instanceof T.Mesh && !Array.isArray(o.material)))
      throw Error('Missing divider hardware')
    stationFinish(root, probe)
    for (const o of objects as T.Mesh<T.BufferGeometry, T.Material>[]) {
      const g = o.geometry
      g.computeBoundingBox()
      const pivot = g.boundingBox!.getCenter(new T.Vector3())
      pivots.push(pivot)
      g.translate(-pivot.x, -pivot.y, -pivot.z)
      const panel = batch(g, o.material)
      // Allocate the instance colour before linking the tinted variant.
      if (stage) panel.setColorAt(0, tint)
      pieces.push(panel)
    }
    if (stage) stage(pieces, () => { fitted = true })
    else fitted = true
  })

  function put(mesh: T.InstancedMesh) {
    work.updateMatrix()
    mesh.setMatrixAt(mesh.count++, work.matrix)
  }

  function pose(panel: Barrier, i: number, id: number, age: number, detailed: boolean) {
    const mesh = detailed ? pieces[i] : fragments
    const pivot = pivots[i] ?? anchors[i]
    work.scale.copy(size)
    work.position.copy(pivot).multiply(size).add(middle)
    work.quaternion.identity()
    if (panel.broken && i !== 0) {
      // The two tie bars fall flat. The clipped shells separate from the
      // centre and tip onto their outside faces. Evaluate on simulation
      // time so a checkpoint can bring back rubble without a second blast.
      const { direction } = panel.broken
      const phase = id * 37.2 + i * 14.61
      const side = Math.sign(pivot.z)
      const hand = Math.sign(pivot.x)
      const shell = i >= 3
      const t = Math.min(2, age)
      const launch = panel.broken.blast ? 1.68 : 0.62
      const spread = 1 - Math.exp(-2.6 * t)
      const flip = 1 - (1 - clamp(t * 1.65)) ** 2
      const yaw = flip * (0.24 * Math.sin(phase) + hand * side * 0.21)
      work.position.x += spread * (direction.x * launch * 0.48 + hand * 0.39 + 0.08 * Math.sin(phase))
      work.position.z += spread * (direction.z * launch * 0.66 + (shell ? side * 1.03 : i === 2 ? -0.25 : 0.21))
      work.rotation.set(
        shell ? side * Math.PI * 0.5 * flip : Math.sin(flip * Math.PI) * 0.38,
        yaw,
        0.27 * Math.sin(flip * Math.PI) * Math.sin(phase),
        'YXZ',
      )
      const v = (shell ? 1.36 : i === 2 ? 1.84 : 0.61) * launch
      const ground = (shell ? 0.287 : i === 2 ? 0.218 : 0.08) * size.y
      const fall = Math.sqrt(v * v + 19.62 * Math.max(0, pivot.y * size.y - ground))
      const contact = (v + fall) / 9.81
      const bounce = Math.max(0, t - contact)
      const lift =
        t < contact
          ? work.position.y + v * t - 4.905 * t * t
          : ground + Math.max(0, bounce * (fall * 0.23 - 4.905 * bounce))
      work.position.y = Math.max(ground, lift)
    }
    if (detailed) mesh.setColorAt(mesh.count, tint)
    else {
      const kind = Math.min(i, 3)
      work.scale.multiply(fragmentSizes[kind])
      mesh.setColorAt(mesh.count, scratchColor.copy(fragmentTints[kind]).multiply(tint))
    }
    put(mesh)
  }

  let previous: Mission | undefined
  const detailLevels: boolean[] = []
  const damage: number[] = []
  let moving = false
  function update(m: Mission, camera: T.Camera, detail: number) {
    // Only resend transforms when a damage state, detail level or pose
    // changes. Settle on the final frame before freezing the batch.
    let dirty = previous !== m || moving
    moving = false
    const reach = detail * (m.aim > 0.6 ? 1.7 : 1)
    for (let i = 0; i < m.barriers.length; i++) {
      const { bounds: b, hits, broken } = m.barriers[i]
      middle.set((b.x1 + b.x2) * 0.5, 0, (b.z1 + b.z2) * 0.5)
      const active = !!broken && m.time - broken.at < 2
      const radius = reach + (previous === m && detailLevels[i] ? 2 : 0)
      const detailed = fitted && (active || middle.distanceToSquared(camera.position) < radius * radius)
      const state = broken ? barrierStrength : hits.length
      if (detailLevels[i] !== detailed || damage[i] !== state) dirty = true
      detailLevels[i] = detailed
      damage[i] = state
      if (active) moving = true
    }
    if (!dirty && !moving) return
    previous = m
    for (const mesh of batches) mesh.count = 0
    for (const [id, panel] of m.barriers.entries()) {
      const { bounds: b, hits, broken } = panel
      middle.set((b.x1 + b.x2) * 0.5, 0, (b.z1 + b.z2) * 0.5)
      size.set((b.x2 - b.x1) / 1.7, b.y2 / 1.3, (b.z2 - b.z1) / 1.2)
      const near = detailLevels[id]
      const age = broken ? Math.max(0, m.time - broken.at) : 0
      if (near || broken) {
        tint.setScalar((0.93 + 0.07 * Math.cos(id * 1.326)) * (1 - hits.length * 0.095))
        for (let i = 0; i < parts.length; i++) pose(panel, i, id, age, near)
      } else {
        work.position.copy(middle)
        work.scale.copy(size)
        work.quaternion.identity()
        put(proxy)
      }
      work.position.copy(middle)
      work.position.y = 0.018
      work.scale.set(1.82 * size.x, 1, 1.32 * size.z)
      work.quaternion.identity()
      put(ground)
      if (broken) continue
      for (const hit of hits) {
        work.position.copy(hit)
        if (Math.abs(hit.y - b.y2) < 0.001) axis.copy(up)
        else if (Math.abs(hit.x - b.x1) < 0.001 || Math.abs(hit.x - b.x2) < 0.001)
          axis.set(Math.sign(hit.x - middle.x), 0, 0)
        else axis.set(0, 0, Math.sign(hit.z - middle.z))
        work.position.addScaledVector(axis, 0.003)
        if (axis.z)
          work.position.z = middle.z + axis.z * size.z * (hit.y / b.y2 > 0.36 && hit.y / b.y2 < 0.735 ? 0.568 : 0.537)
        work.quaternion.setFromUnitVectors(forward, axis)
        work.rotateZ(hit.x * 3 + hit.y * 5)
        work.scale.setScalar(0.23 + hits.length * 0.037)
        put(scars)
      }
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  const forward = new T.Vector3(0, 0, 1)
  // All seven pieces share the same finish. Zooming in can switch from
  // the proxy to detailed panels in a single frame. Prepare the tinted
  // instancing variant before that happens, without drawing a dummy panel.
  function previewFinish() {
    const sample = pieces[0]
    if (sample && !sample.instanceColor) sample.setColorAt(0, tint)
    return sample
  }
  return { update, ready, previewFinish }
}

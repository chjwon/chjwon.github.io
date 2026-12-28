import * as THREE from 'three'
import { model, stationFinish } from './asset'
import { detailRadio } from './station-detail'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { crates, stationLift, relays, districts, radio, type Chapter, type Mission } from './mission'

const black = 0x0a141a,
  steel = 0x748890,
  trim = 0x40525a,
  white = 0xffffff
const enum Surface {
  Paint,
  Freight,
  Stripe,
  Vents,
  Alpha,
  Bravo,
  Medical,
  HighVoltage,
}

function propAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 512
  const c = canvas.getContext('2d')!
  const rect = (color: string, x = 0, y = 0, w = 512, h = 256) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const cell = (id: Surface, color: string) => {
    c.setTransform(1, 0, 0, 1, (id % 4) * 512, Math.floor(id / 4) * 256)
    rect(color)
  }
  const text = (str: string, x: number, y: number, size: number, color: string, max = 480) => {
    c.font = `900 ${size}px Arial,"Apple SD Gothic Neo",sans-serif`
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.fillStyle = color
    c.fillText(str, x, y, max)
  }
  cell(Surface.Paint, '#fafcfc')
  for (let i = 0; i < 22000; i++) rect('#00000024', Math.random() * 512, Math.random() * 256, 1, 1)
  for (let i = 0; i < 115; i++) rect('#48505c10', Math.random() * 512, Math.random() * 256, 3 + Math.random() * 15, 1)
  const dark = '#07131a',
    ice = '#d1e0df'
  cell(Surface.Freight, dark)
  rect(ice, 6, 6, 500, 244)
  rect('#192f39', 14, 14, 484, 77)
  text('해진역    시설관리', 256, 57, 51, ice, 431)
  text('08', 109, 178, 147, dark)
  text('HAEJIN   /   METRO', 352, 133, 26, dark, 262)
  for (let x = 223; x < 484; x += 7) rect(dark, x, 161, (x % 5) + 1, 57)
  cell(Surface.Stripe, '#19252a')
  c.save()
  c.beginPath()
  c.rect(0, 0, 512, 256)
  c.clip()
  for (let x = -85; x < 512; x += 128) {
    c.fillStyle = '#ffb44b'
    c.beginPath()
    c.moveTo(x, 256)
    c.lineTo(x + 93, 0)
    c.lineTo(x + 157, 0)
    c.lineTo(x + 64, 256)
    c.fill()
  }
  c.restore()
  cell(Surface.Vents, dark)
  for (let x = 19; x < 512; x += 32) {
    rect('#4f646b', x, 10, 19, 236)
    rect('#2d4048', x + 4, 14, 15, 232)
  }
  for (const [index, name] of ['A', 'B'].entries()) {
    cell(index ? Surface.Bravo : Surface.Alpha, '#111819')
    rect('#ffffff', 7, 7, 498, 242)
    rect('#111719', 12, 12, 488, 232)
    text(name, 104, 141, 239, 'white', 159)
    text('전력 제어', 341, 86, 55, 'white', 253)
    text('POWER RELAY', 341, 149, 32, 'white', 249)
    for (let x = 220; x < 470; x += 27) rect('white', x, 187, 20, 26)
    for (let y = 0; y < 256; y += 5) rect('#07151c29', 0, y, 512, 1)
  }
  cell(Surface.Medical, '#06b792')
  rect('white', 88, 46, 53, 164)
  rect('white', 32, 102, 164, 53)
  text('구급함', 349, 96, 71, 'white', 217)
  text('FIRST AID', 349, 177, 36, 'white', 214)
  cell(Surface.HighVoltage, '#f5ab38')
  rect(dark, 11, 11, 490, 234)
  rect('#f5ab38', 17, 17, 478, 222)
  text('⚠', 120, 136, 171, dark, 162)
  text('고전압', 350, 100, 69, dark)
  text('DANGER', 350, 179, 39, dark)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Store lit gradients in the vertices. One opaque draw covers all freight
// cases, cabinet housings and their signage in both the direct and mirror pass.
class Hardware {
  private geometries: THREE.BufferGeometry[] = []
  constructor(private readonly material: THREE.MeshBasicMaterial) {}
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, bevel = 0, art = Surface.Paint) {
    const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d).toNonIndexed()
    const uv = g.getAttribute('uv'),
      normals = g.getAttribute('normal'),
      positions = g.getAttribute('position')
    const color = new THREE.Color(tint)
    const colors = new Float32Array(positions.count * 3)
    for (let i = 0; i < positions.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      uv.setXY(i, ((art % 4) + 0.015 + u * 0.97) / 4, (1 - Math.floor(art / 4) + 0.02 + v * 0.96) / 2)
      const light = 0.82 + 0.39 * normals.getY(i) + 0.16 * normals.getX(i) + 0.11 * normals.getZ(i)
      const shadow = 0.91 + (0.29 * positions.getY(i)) / h
      const gain = art === Surface.Paint ? light * shadow : 1
      colors[i * 3] = color.r * gain
      colors[i * 3 + 1] = color.g * gain
      colors[i * 3 + 2] = color.b * gain
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.geometries.push(g.translate(x, y, z))
  }
  mesh() {
    const mesh = new THREE.Mesh(mergeGeometries(this.geometries), this.material)
    this.geometries.length = 0
    return mesh
  }
}

// The double-sided bench and lockers fill the same cover volumes as freight.
// Back panels are continuous to match the line-of-sight check during combat.
function bench(b: Hardware, x: number, z: number, w: number, h: number, d: number) {
  const count = Math.round(w / 0.57),
    span = (w - 0.07) / count
  const frame = 0x718183
  b.box(x, 0.32, z, w - 0.35, 0.14, d * 0.62, trim, 0.027)
  b.box(x, h * 0.55, z, w - 0.06, h * 0.9, 0.132, frame, 0.043)
  b.box(x, h - 0.03, z, w, 0.06, 0.18, 0xadb2aa, 0.025)
  for (const s of [-1, 1]) {
    const post = x + s * (w * 0.5 - 0.31)
    b.box(post, 0.2, z, 0.16, 0.4, d - 0.26, trim, 0.027)
    b.box(post, 0.045, z, 0.23, 0.09, d - 0.19, black, 0.02)
    const seat = s > 0 ? 0x4b6468 : 0x596b71
    for (let i = 0; i < count; i++) {
      const cx = x + span * (i + 0.5 - count * 0.5)
      const tint = i === 0 && z < 0 ? 0x844a45 : seat
      b.box(cx, 0.45, z + s * d * 0.27, span - 0.019, 0.113, d * 0.45, tint, 0.04)
      b.box(cx, 0.57 + (h - 0.7) * 0.5, z + s * 0.103, span - 0.019, h - 0.7, 0.106, tint, 0.042)
      b.box(cx, 0.526, z + s * 0.163, span - 0.053, 0.022, 0.032, black)
      for (const y of [0.73, 0.89, 1.05]) b.box(cx, y, z + s * 0.156, span - 0.1, 0.009, 0.007, trim)
    }
    for (let i = 0; i <= count; i += 2) {
      const ax = x + span * (i - count * 0.5)
      b.box(ax, 0.534, z + s * 0.44, 0.033, 0.299, 0.044, frame)
      b.box(ax, 0.69, z + s * 0.29, 0.049, 0.056, 0.379, frame, 0.022)
    }
  }
}

// Keep the same cover bounds at each platform position. The three benches
// share geometry and materials, but the newspaper and coffee belong to the
// first one only. The existing platform and muzzle lights shade the PBR mesh.
const seats = [crates[0], crates[2], crates[8]]
function passengerSeats(scene: THREE.Scene, material: THREE.MeshBasicMaterial, contact: THREE.MeshBasicMaterial) {
  const fallback = new Hardware(material)
  for (const [x, z, w, h, d] of seats) bench(fallback, x, z, w, h, d)
  const proxy = fallback.mesh()
  scene.add(proxy)
  return model(proxy, 'bench', (root) => {
    const shell = root.getObjectByName('HaejinBench')
    if (!shell) throw new Error('Missing passenger bench')
    root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material.map) o.material.map.anisotropy = 4
    })
    seats.forEach(([x, z, w, h, d], i) => {
      const assembly = i ? shell.clone() : root
      assembly.position.set(x, 0, z)
      assembly.scale.set(w / 2.9, h / 1.28, d / 1.2)
      scene.add(assembly)
    })
    // Follow the slight rise of the vinyl under the newspaper and drink.
    const paper = new THREE.PlaneGeometry(0.49, 0.37)
      .rotateZ(-0.19)
      .rotateX(-Math.PI / 2 - 0.037)
      .translate(-0.057, 0.513, 0.381)
    const cup = new THREE.PlaneGeometry(0.119, 0.12).rotateX(-Math.PI / 2 - 0.037).translate(0.179, 0.516, 0.372)
    root.add(new THREE.Mesh(mergeGeometries([paper, cup]), contact))
    proxy.visible = false
  })
}

// Keep the small proxy until the canvas bag is available. The anchor and
// cushion follow the bench width and seat spacing, including in reflections.
function schoolBag(scene: THREE.Scene, b: Hardware, footprints: THREE.BufferGeometry[]) {
  const [x, z, w] = crates[0]
  const cx = x + (w - 0.07) / Math.round(w / 0.57)
  footprints.push(new THREE.PlaneGeometry(0.59, 0.45).rotateX(-Math.PI / 2 - 0.037).translate(cx, 0.512, z + 0.316))
  b.box(cx, 0.73, z + 0.31, 0.35, 0.46, 0.227, 0x97411f, 0.083)
  b.box(cx, 0.668, z + 0.448, 0.304, 0.244, 0.115, 0xb85727, 0.046)
  b.box(cx, 0.707, z + 0.504, 0.263, 0.018, 0.005, 0xffcf79)
  b.box(cx, 0.985, z + 0.283, 0.154, 0.028, 0.047, black, 0.01)
  for (const s of [-1, 1]) b.box(cx + s * 0.07, 0.95, z + 0.283, 0.022, 0.08, 0.046, black)
  const proxy = b.mesh()
  scene.add(proxy)
  return model(proxy, 'satchel', (root) => {
    root.position.set(cx, 0.507, z + 0.293)
    root.rotation.y = -0.091
    scene.add(root)
    proxy.visible = false
  })
}

function lift(b: Hardware) {
  const [x, z, w, h, d] = stationLift
  const front = z + d / 2
  b.box(x, h / 2, z, w - 0.11, h, d - 0.12, 0x2a3235)
  const panel = 0x65706d
  for (const s of [-1, 1]) {
    const side = x + s * (w / 2 - 0.02)
    for (let i = 0; i < 5; i++) {
      const at = z + ((i - 2) * d) / 5
      b.box(side, 1.25, at, 0.04, 2.44, d / 5 - 0.02, i % 2 ? 0x495251 : 0x50595a)
      b.box(side, 3.71, at, 0.03, 2.39, d / 5 - 0.024, 0x213037)
      b.box(side, 1.36, at, 0.071, 0.11, d / 5 - 0.01, 0x6e4531)
    }
    b.box(x + s * 0.49, 1.16, front - 0.046, 0.969, 2.31, 0.046, 0x868a82)
    b.box(x + s * 0.49, 1.16, front - 0.02, 0.93, 0.037, 0.012, 0x87422b)
    b.box(x + s * 1.05, 1.18, front - 0.02, 0.12, 2.36, 0.06, steel)
    b.box(x + s * 1.41, 1.25, front - 0.018, 0.54, 2.5, 0.055, panel)
    b.box(x + s * 1.34, 3.75, front - 0.015, 0.68, 2.48, 0.05, panel)
    b.box(x + s * 1.27, 2.5, z - d / 2 + 0.009, 0.09, h, 0.074, steel)
    for (const y of [0.12, 2.49, 3.53, 4.92]) b.box(side, y, z, 0.085, 0.092, d, trim)
    b.box(x, 0.14, z + s * (d / 2 - 0.011), w, 0.16, 0.068, trim)
    b.box(x, 2.45, z + s * (d / 2 - 0.02), w, 0.12, 0.07, steel)
    b.box(x, 3.5, z + s * (d / 2 - 0.02), w, 0.09, 0.07, steel)
  }
  b.box(x, 3.01, front - 0.03, 1.94, 0.84, 0.06, 0x1e272b, 0, Surface.Vents)
  b.box(x, 2.27, front - 0.01, 2.07, 0.23, 0.049, trim)
  b.box(x, 2.27, front + 0.016, 0.46, 0.15, 0.014, black)
  b.box(x, 2.27, front + 0.026, 0.18, 0.023, 0.008, 0xdc5938)
  b.box(x + 1.36, 1.16, front + 0.027, 0.163, 0.44, 0.055, 0x222b2f, 0.014)
  for (const y of [1.06, 1.2]) b.box(x + 1.36, y, front + 0.06, 0.079, 0.08, 0.02, steel, 0.009)
  b.box(x, 1.64, z - d / 2 - 0.01, 1.65, 0.77, 0.03, 0x939899, 0, Surface.Freight)
}

function lockers(b: Hardware, x: number, z: number, w: number, h: number, d: number) {
  const count = Math.floor(w / 0.47),
    width = (w - 0.11) / count
  b.box(x, h * 0.5, z, w - 0.06, h, d - 0.16, trim, 0.03)
  b.box(x, h - 0.041, z, w, 0.082, d, steel, 0.018)
  b.box(x, 0.095, z, w, 0.19, d - 0.023, black, 0.016)
  for (const s of [-1, 1]) {
    const f = z + s * (d * 0.5 - 0.059)
    for (let i = 0; i < count; i++) {
      const cx = x + width * (i + 0.5 - count * 0.5)
      const rows = i === count - 1 ? 2 : 3,
        height = (h - 0.3) / rows
      for (let j = 0; j < rows; j++) {
        const y = 0.2 + height * (j + 0.5)
        b.box(cx, y, f, width - 0.013, height - 0.014, 0.056, i === 0 ? 0x876842 : 0x89948b)
        b.box(cx + width * 0.33 * s, y, f + 0.039 * s, 0.074, 0.117, 0.033, black)
        b.box(cx + width * 0.33 * s, y + 0.032, f + 0.057 * s, 0.054, 0.021, 0.005, 0xacc8af)
        b.box(cx - width * 0.3 * s, y + height * 0.34, f + 0.031 * s, 0.102, 0.045, 0.01, 0x414843)
        for (let k = 0; k < 3; k++)
          b.box(cx, y - height * 0.32 + k * 0.021, f + 0.029 * s, width * 0.36, 0.009, 0.006, trim)
      }
    }
  }
}

function freight(b: Hardware, x: number, z: number, w: number, h: number, d: number, paint: number) {
  const half = w / 2,
    side = d / 2
  b.box(x, h * 0.49, z, w - 0.1, h - 0.12, d - 0.1, paint, 0.055)
  b.box(x, 0.11, z, w - 0.04, 0.13, d - 0.04, black, 0.025)
  b.box(x, h - 0.16, z, w - 0.03, 0.145, d - 0.03, black, 0.018)
  b.box(x, h - 0.105, z, w - 0.01, 0.119, d - 0.01, trim, 0.028)
  b.box(x, h - 0.048, z, w - 0.12, 0.05, d - 0.11, paint, 0.016)
  if (w > 1.5) {
    b.box(x, h - 0.021, z, 0.252 * w, 0.007, 0.25 * d, black)
    b.box(x, h - 0.014, z, 0.249 * w, 0.01, 0.212 * d, trim)
  }
  for (const s of [-1, 1]) {
    const fx = x + s * (half - 0.05),
      fz = z + s * (side - 0.05)
    b.box(fx, h * 0.5, z, 0.014, h * 0.46, d * 0.65, white, 0, Surface.Vents)
    b.box(fx, h - 0.28, z, 0.033, 0.106, d * 0.53, black)
    b.box(fx + s * 0.02, h - 0.285, z, 0.052, 0.033, d * 0.38, steel)
    b.box(x, h * 0.55, fz, 0.29 * w, 0.145 * w, 0.014, 0xb7c9ce, 0, Surface.Freight)
    if (w > 1.5) {
      for (const t of [-1, 1]) {
        // Recessed grip on each side of the freight label.
        const p = x + t * w * 0.314
        b.box(p, h * 0.52, fz, 0.13 * w, 0.182, 0.015, black)
        b.box(p, h * 0.553, fz + 0.016 * s, 0.119 * w, 0.051, 0.042, trim, 0.009)
        b.box(p, h * 0.553 + 0.02, fz + 0.037 * s, 0.113 * w, 0.01, 0.005, steel)
        if (h > 1.5) b.box(p, h * 0.32, fz, 0.13 * w, 0.263, 0.014, white, 0, Surface.Vents)
      }
    }
    b.box(x, h - 0.095, fz + s * 0.044, w * 0.32, 0.082, 0.014, 0xccc8bd, 0, Surface.Stripe)
    for (const t of [-1, 1]) {
      b.box(x + t * (half - 0.089), h * 0.5, fz, 0.151, h, 0.099, trim, 0.022)
      b.box(x + t * (half - 0.089), h - 0.13, fz, 0.159, 0.13, 0.11, steel)
      b.box(x + t * (half - 0.089), 0.14, fz, 0.16, 0.168, 0.11, black)
      b.box(x + t * w * 0.205, h * 0.51, fz, 0.086, h - 0.42, 0.038, black)
      b.box(x + t * w * 0.205, h * 0.51, fz + s * 0.014, 0.061, h - 0.431, 0.042, trim)
      b.box(x + t * w * 0.302, h - 0.21, fz + s * 0.027, 0.146, 0.233, 0.038, black, 0.012)
      b.box(x + t * w * 0.302, h - 0.18, fz + s * 0.045, 0.098, 0.137, 0.029, steel, 0.01)
      b.box(x + t * w * 0.302, h - 0.13, fz + s * 0.054, 0.103, 0.041, 0.028, 0xd69949)
    }
    b.box(x + s * w * 0.205, h - 0.021, z, 0.085, 0.042, d - 0.048, trim)
  }
}

function cabinet(b: Hardware, signs: Hardware, led: Hardware, x: number, z: number, index: number) {
  b.box(x, 0.925, z, 1.06, 1.85, 0.76, 0x354751, 0.054)
  b.box(x, 0.12, z, 1.12, 0.24, 0.81, black, 0.02)
  b.box(x, 1.76, z, 1.14, 0.14, 0.82, steel, 0.016)
  for (const s of [-1, 1]) {
    b.box(x + s * 0.51, 0.98, z, 0.085, 1.47, 0.8, steel, 0.018)
    b.box(x + s * 0.553, 0.61, z, 0.012, 0.47, 0.43, white, 0, Surface.Vents)
    b.box(x, 1.28, z + s * 0.381, 0.936, 0.6, 0.052, black)
    led.box(x, 1.28, z + s * 0.408, 0.845, 0.46, 0.013, white, 0, index ? Surface.Bravo : Surface.Alpha)
    led.box(x + s * 0.555, 1.19, z, 0.02, 0.89, 0.057, white)
    led.box(x, 1.772, z + s * 0.412, 0.96, 0.06, 0.02, white)
    b.box(x, 0.6, z + s * 0.372, 0.85, 0.63, 0.04, 0x748381)
    signs.box(x + 0.19, 0.635, z + s * 0.409, 0.338, 0.173, 0.008, white, 0, Surface.HighVoltage)
    b.box(x - 0.19, 0.62, z + s * 0.394, 0.25, 0.42, 0.03, black)
    b.box(x - 0.19, 0.57, z + s * 0.411, 0.189, 0.079, 0.041, 0xe98536, 0.015)
    signs.box(x, 0.184, z + s * 0.41, 0.793, 0.075, 0.012, white, 0, Surface.Stripe)
  }
}

function supplyCase(b: Hardware) {
  b.box(0, 0.213, 0, 0.73, 0.41, 0.396, 0xc9dadd, 0.036)
  b.box(0, 0.195, 0, 0.735, 0.015, 0.403, trim)
  b.box(0, 0.45, 0, 0.29, 0.059, 0.08, black, 0.018)
  b.box(0, 0.425, 0.109, 0.31, 0.014, 0.115, 0x20d7ad)
  for (const s of [-1, 1]) {
    b.box(0.31 * s, 0.213, 0, 0.062, 0.423, 0.416, trim, 0.016)
    b.box(0, 0.2, s * 0.203, 0.5, 0.246, 0.016, white, 0, Surface.Medical)
    b.box(0.36 * s, 0.21, 0, 0.023, 0.236, 0.328, 0x12cd9f)
    b.box(0.373 * s, 0.21, 0, 0.006, 0.173, 0.053, white)
    b.box(0.373 * s, 0.21, 0, 0.006, 0.053, 0.173, white)
  }
}

function receiver(b: Hardware) {
  const { x, z } = radio
  b.box(x, 0.943, z, 0.215, 0.348, 0.133, black, 0.022)
  b.box(x, 0.945, z, 0.228, 0.262, 0.114, 0x4e6269, 0.015)
  b.box(x - 0.061, 1.25, z, 0.022, 0.302, 0.022, black)
  b.box(x + 0.042, 1.13, z, 0.05, 0.05, 0.05, steel)
  b.box(x, 1.047, z, 0.18, 0.066, 0.142, 0x69f7ff)
  for (let i = 0; i < 6; i++)
    b.box(x - 0.07 + i * 0.014, 1.033 + i * 0.002, z, 0.01, 0.009 + i * 0.005, 0.144, 0x164a5e)
  b.box(x + 0.056, 1.043, z, 0.044, 0.024, 0.144, 0x063649)
  b.box(x + 0.051, 1.043, z, 0.029, 0.013, 0.145, 0x77ffff)
  for (let i = 0; i < 5; i++) b.box(x, 0.883 + i * 0.018, z, 0.145, 0.009, 0.143, 0x3d484f)
  b.box(x + 0.079, 1.093, z, 0.027, 0.023, 0.139, 0xffae37)
}

function fieldRadio(scene: THREE.Scene, body: Hardware, contact: THREE.MeshBasicMaterial, probe: THREE.Texture | null) {
  receiver(body)
  const proxy = body.mesh()
  detailRadio(proxy)
  const pickup = new THREE.Group()
  pickup.add(proxy)
  scene.add(pickup)
  let screen: THREE.MeshStandardMaterial | undefined
  let indicator: THREE.MeshStandardMaterial | undefined
  const ready = model(pickup, 'radio', (root) => {
    const display = root.getObjectByName('RadioScreen')
    const led = root.getObjectByName('RadioLED')
    if (!root.getObjectByName('RadioBody') || !display || !led) throw Error('Missing radio parts')
    stationFinish(root, probe)
    display.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        screen = o.material
        screen.emissiveMap = screen.map
        screen.emissive.setRGB(0.69, 1, 1)
      }
    })
    led.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        indicator = o.material
        indicator.emissive.setRGB(1, 0.17, 0.015)
      }
    })
    const base = new THREE.PlaneGeometry(0.46, 0.33).rotateX(-Math.PI / 2)
    root.add(new THREE.Mesh(base.translate(0, 0.004, 0), contact))
    root.position.set(radio.x, 0.795, radio.z)
    root.rotation.y = 0.14
    pickup.add(root)
    proxy.visible = false
  })
  return {
    ready,
    update(m: Mission, transmission: number) {
      pickup.visible = !m.recovered
      // Open the squelch in sync with the medic's radio cue, then leave
      // the set in standby until the player recovers it.
      const receive =
        THREE.MathUtils.smoothstep(transmission, 0.025, 0.073) * (1 - THREE.MathUtils.smoothstep(transmission, 0.9, 1))
      if (screen) screen.emissiveIntensity = 0.26 + receive * 0.86
      if (indicator) indicator.emissiveIntensity = 0.24 + 4.5 * receive + 1.7 * Math.exp(-7 * (m.time % 2.5))
    },
  }
}

export function createProps(scene: THREE.Scene, chapter: Chapter = 1, probe: THREE.Texture | null = null) {
  const { supplies } = districts[chapter]
  const material = new THREE.MeshBasicMaterial({ map: propAtlas(), vertexColors: true })
  const muzzlePos = { value: new THREE.Vector3() }
  const flash = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.muzzlePos = muzzlePos
    shader.uniforms.shot = flash
    shader.vertexShader =
      'varying vec3 wp;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n wp=(modelMatrix*vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      'varying vec3 wp;uniform vec3 muzzlePos;uniform float shot;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float occlusion=.54+.46*smoothstep(.02,1.25,wp.y);
      vec3 delta=wp-muzzlePos;
      float dist2=dot(delta,delta);
      diffuseColor.rgb*=occlusion+vec3(1.,.55,.22)*shot*15./(1.+dist2);`,
      )
  }
  const body = new Hardware(material)
  supplyCase(body)
  const kit = body.mesh()
  const items = supplies.map(({ x, z }) => {
    const m = kit.clone()
    m.position.set(x, 0, z)
    return m
  })
  scene.add(...items)
  function pickups(m: Mission) {
    for (let i = 0; i < items.length; i++) items[i].visible = !m.collected.has(i)
  }
  if (chapter !== 1) return { update: pickups }
  const footprints: THREE.BufferGeometry[] = []
  const bagReady = schoolBag(scene, body, footprints)
  function shadow(x: number, z: number, w: number, d: number) {
    footprints.push(new THREE.PlaneGeometry(w * 1.61, d * 1.68).rotateX(-Math.PI / 2).translate(x, 0.009, z))
  }
  const paints = [0x586265, 0x58685c, 0x677582, 0x83674a]
  crates.forEach((item, i) => {
    const [x, z, w, h, d] = item
    shadow(x, z, w, d)
    if (seats.includes(item)) return
    if (item === stationLift) lift(body)
    else if (i === 1 || i === 5 || i === 10 || i === 12) lockers(body, x, z, w, h, d)
    else freight(body, x, z, w, h, d, paints[i % paints.length])
  })
  const cabinets = new Hardware(material)
  const switches = relays.map(({ x, z }, i) => {
    const led = new Hardware(material.clone())
    cabinet(cabinets, body, led, x, z, i)
    shadow(x, z, 1.14, 0.82)
    return led.mesh()
  })
  const proxy = cabinets.mesh()
  scene.add(proxy)
  const levers: { handle: THREE.Object3D; base: number }[] = []
  const relayReady = model(proxy, 'relay', (root) => {
    if (!root.getObjectByName('RelayCabinet') || !root.getObjectByName('RelayHandle'))
      throw Error('Missing relay parts')
    stationFinish(root, probe)
    relays.forEach(({ x, z }, i) => {
      const unit = i ? root.clone() : root
      unit.position.set(x, 0, z)
      const handle = unit.getObjectByName('RelayHandle')!
      levers.push({ handle, base: handle.position.y })
      scene.add(unit)
    })
    proxy.visible = false
  })
  freight(body, radio.x, radio.z, 1, 0.795, 0.7, 0x7b6547)
  shadow(radio.x, radio.z, 1, 0.7)
  scene.add(body.mesh(), ...switches)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')!
  c.filter = 'blur(8px)'
  c.fillRect(20, 20, 88, 88)
  const contact = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  })
  scene.add(new THREE.Mesh(mergeGeometries(footprints), contact))
  const handset = fieldRadio(scene, body, contact, probe)
  const ready = Promise.all([bagReady, passengerSeats(scene, material, contact), handset.ready, relayReady])
  const engaged = relays.map(() => -1)
  return {
    ready,
    update(m: Mission, light = 1, muzzle?: THREE.Vector3, transmission = -1) {
      if (muzzle) muzzlePos.value.copy(muzzle)
      flash.value = m.flash
      material.color.setRGB(light * 0.68, light * 0.67, light * 0.64)
      for (let i = 0; i < switches.length; i++) {
        const online = m.power > i
        if (!online) engaged[i] = -1
        else if (engaged[i] < 0) engaged[i] = m.time
        const lever = levers[i]
        if (lever) {
          const slide = online ? THREE.MathUtils.smoothstep(m.time - engaged[i], 0, 0.17) : 0
          lever.handle.position.y = lever.base + 0.12 * slide
        }
        const color = switches[i].material.color
        color.setHex(online ? 0x59ffe0 : 0xffb14b)
        if (!online && m.power === i) color.multiplyScalar(1.2 + 0.27 * Math.sin(m.time * 4))
      }
      pickups(m)
      handset.update(m, transmission)
    },
  }
}

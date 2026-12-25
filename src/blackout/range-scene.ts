import * as T from 'three'
import { rangeTargets, bladeTarget, type Mission } from './mission'

const bays = [-3, -7, -11, -15, -19, -22]
const lamps = [-7.2, -3.7, -1.32, 1.32, 3.7, 7.2]

type Paint = CanvasRenderingContext2D
const ink = (w: number, h: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')!
}
function finish(c: Paint, grit = 0) {
  if (grit) {
    const pixels = c.getImageData(0, 0, c.canvas.width, c.canvas.height)
    const p = pixels.data
    let seed = 37
    for (let i = 0; i < p.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const d = ((seed >>> 24) / 255 - 0.5) * grit
      p[i] += d
      p[i + 1] += d
      p[i + 2] += d
    }
    c.putImageData(pixels, 0, 0)
  }
  const map = new T.CanvasTexture(c.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function pool(c: Paint, x: number, y: number, w: number, h: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, 'transparent')
  c.fillStyle = gradient
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

// The shooting line is fixed. Project the rows of ceiling fixtures and
// target faces onto the scuffed floor once, without a second camera pass.
function floorMap() {
  const c = ink(1600, 2080)
  c.setTransform(80, 0, 0, 80, 800, 1840)
  c.fillStyle = '#1b252c'
  c.fillRect(-10, -23, 20, 26)
  for (let i = -6; i <= 6; i++) {
    const x = i * 1.6
    for (let j = 0; j < 17; j++) {
      const z = 1.6 - j * 1.6
      c.fillStyle = (i + j) % 2 ? '#263039' : '#232c31'
      c.fillRect(x - 0.79, z, 1.58, 1.58)
      c.fillStyle = '#0e1116'
      c.fillRect(x - 0.8, z, 0.018, 1.6)
      c.fillRect(x - 0.8, z, 1.6, 0.02)
      c.fillStyle = '#485059'
      c.fillRect(x - 0.78, z + 0.02, 1.56, 0.01)
    }
  }
  for (const sign of [-1, 1]) {
    for (const rail of [1.57, 4.78, 7.98]) {
      c.fillStyle = '#77786a'
      c.fillRect(sign * rail, -23, 0.035, 26)
      for (let i = 0; i < 22; i++) {
        c.fillStyle = '#6b7473'
        c.fillRect(sign * rail, -i, sign * (i % 5 ? 0.105 : 0.24), 0.04)
      }
    }
    c.fillStyle = '#c46933'
    c.fillRect(sign * 1.48, -23, 0.042, 26)
    c.fillRect(sign * 9, -23, 0.09, 26)
    pool(c, sign * 9.6, -11, 1, 32, '#ff542d71')
    for (let i = 0; i < 28; i++) {
      const x = sign * (1.76 + (i % 14) * 0.12)
      const z = i < 14 ? -1.8 : -2.4
      c.fillStyle = '#ca743b'
      c.beginPath()
      c.moveTo(x, z)
      c.lineTo(x + sign * 0.06, z)
      c.lineTo(x + sign * 0.25, z + 0.25)
      c.lineTo(x + sign * 0.19, z + 0.25)
      c.fill()
    }
  }
  for (const z of bays) {
    pool(c, 0, z, 14, 3.5, '#73929f4d')
    for (const x of lamps) {
      const k = 1.64 / (4.5 + 1.64)
      pool(c, x * k, z * k, 0.46, 1.1, '#85c7dd4d')
      pool(c, x * k, z * k, 0.15, 0.55, '#cfe9ff44')
    }
  }
  for (const { x, y, z, radius } of rangeTargets) {
    const k = 1.64 / (y + 1.64)
    pool(c, x, z, radius * 2.4, radius * 2, '#02060992')
    pool(c, x * k, z * k, radius * 0.75, 1.25, '#d7ecf731')
    pool(c, x * k, z * k, radius * 0.38, 0.8, '#fb582a44')
  }
  // Rub marks and scratches cut across the concrete expansion joints.
  c.lineWidth = 0.012
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 20 - 10
    const z = Math.random() * 26 - 23
    c.strokeStyle = i % 2 ? '#0c161b42' : '#73848b42'
    c.beginPath()
    c.moveTo(x, z)
    c.lineTo(x + (Math.random() - 0.5) * 0.44, z + Math.random() * 0.18)
    c.stroke()
  }
  return finish(c, 25)
}

function wallMap() {
  const c = ink(1536, 384)
  c.fillStyle = '#111b23'
  c.fillRect(0, 0, 1536, 384)
  for (let j = 0; j < 4; j++) {
    const x = j * 384
    c.fillStyle = '#31414a'
    c.fillRect(x + 2, 8, 380, 352)
    // Slanted rubber traps under the acoustic tiles.
    for (let i = 0; i < 15; i++) {
      const y = 164 + i * 13
      c.fillStyle = '#131c26'
      c.fillRect(x, y, 384, 9)
      c.fillStyle = '#465764'
      c.fillRect(x, y + 10, 384, 2)
    }
    pool(c, x + 192, 0, 196, 370, '#96cadd8f')
    pool(c, x + 195, 375, 460, 95, '#ff682f6e')
    for (const dx of [18, 366])
      for (const y of [26, 145]) {
        c.fillStyle = '#1f2831'
        c.beginPath()
        c.arc(x + dx, y, 2.8, 0, Math.PI * 2)
        c.fill()
      }
    c.fillStyle = '#142028ed'
    c.fillRect(x + 1, 98, 382, 4)
    c.fillStyle = '#d86536'
    c.fillRect(x, 157, 384, 5)
  }
  return finish(c, 24)
}

function bayMap() {
  const c = ink(768, 640)
  const paint = c.createLinearGradient(0, 0, 0, 640)
  paint.addColorStop(0, '#344550')
  paint.addColorStop(1, '#0f141d')
  c.fillStyle = paint
  c.fillRect(0, 0, 768, 640)
  c.fillStyle = '#081521'
  for (let j = 0; j < 80; j++) c.fillRect(9.6 * j, 0, 3, 640)
  c.fillStyle = '#202d38'
  c.fillRect(0, 116, 768, 186)
  c.fillStyle = '#cf6139'
  c.fillRect(0, 296, 768, 6)
  c.font = '88px Anton, sans-serif'
  c.fillStyle = '#93a9ae'
  c.fillText('SEOUL BLACKOUT', 62, 240, 465)
  c.fillStyle = '#f16b36'
  c.font = 'bold 40px monospace'
  c.fillText('// 01', 573, 240)
  return finish(c, 14)
}

function faceMap() {
  const c = ink(768, 768)
  c.translate(384, 384)
  const disc = (ratio: number, color: string) => {
    c.beginPath()
    c.arc(0, 0, 384 * ratio, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  disc(1.01, '#e7e7dc')
  disc(0.98, '#192329')
  disc(0.88, '#65727a')
  disc(0.87, '#192329')
  disc(0.75, '#99a5a7')
  disc(0.742, '#1a272c')
  disc(0.6, '#c6d0cc')
  disc(0.4, '#536067')
  disc(0.39, '#c6d0cc')
  disc(0.225, '#0a1418')
  disc(0.2, '#ff481e')
  disc(0.046, '#ffecce')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold 38px monospace'
  for (const s of [-1, 1]) {
    c.fillStyle = '#f5f3de'
    c.fillText('1', 308 * s, 0)
    c.fillStyle = '#1a252d'
    c.fillText('5', 190 * s, 0)
  }
  for (let i = 0; i < 60; i++) {
    c.fillStyle = '#f1efdf'
    c.fillRect(-1.8, 355, 3.6, i % 5 === 0 ? 19 : 8)
    c.rotate(Math.PI / 30)
  }
  return finish(c, 11)
}

function distanceMap(meters: number) {
  const c = ink(384, 128)
  c.fillStyle = '#0a1218'
  c.fillRect(0, 0, 384, 128)
  c.fillStyle = '#ff602c'
  c.fillRect(4, 5, 12, 118)
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.font = '118px Anton, sans-serif'
  c.fillStyle = '#f2fcf9'
  c.fillText(String(meters).padStart(2, '0'), 143, 70, 158)
  c.font = 'bold 74px monospace'
  c.fillStyle = '#99bbc6'
  c.fillText('M', 270, 73)
  return finish(c)
}

export function createRangeScene(scene: T.Scene) {
  scene.background = new T.Color(0x101b24)
  scene.fog = new T.FogExp2(0x28414d, 0.023)
  const key = new T.DirectionalLight(0xdaf4ff, 1.85)
  key.position.set(-2, 4, 2)
  scene.add(new T.HemisphereLight(0xd1ebff, 0x9ba7ba, 1.15), key)
  const plane = new T.PlaneGeometry()
  function panel(map: T.Texture, x: number, y: number, z: number, w: number, h: number, yaw = 0) {
    const mesh = new T.Mesh(plane, new T.MeshBasicMaterial({ map }))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, 1)
    mesh.rotation.y = yaw
    scene.add(mesh)
    return mesh
  }
  panel(floorMap(), 0, 0, -10, 20, 26).rotation.x = -Math.PI / 2
  const wall = wallMap()
  const booth = bayMap()
  for (const s of [-1, 1]) panel(wall, s * 10, 2.5, -10, 26, 5, (-s * Math.PI) / 2)
  panel(wall, 0, 2.5, -23, 20, 5)
  panel(wall, 0, 2.5, 3, 20, 5, Math.PI)

  // Batch fixed structural steel and emission separately.
  const solid: [T.Matrix4, T.Color][] = []
  const bulbs: typeof solid = []
  const unit = new T.BoxGeometry()
  const transform = new T.Object3D()
  function beam(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, power = 0, slope = 0) {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, d)
    transform.rotation.x = slope
    transform.updateMatrix()
    const batch = power ? bulbs : solid
    batch.push([transform.matrix.clone(), new T.Color(tint).multiplyScalar(power || 1)])
  }
  beam(0, 5.06, -10, 20, 0.12, 26, 0x192b32)
  for (const z of bays) {
    beam(0, 4.74, z, 20, 0.36, 0.52, 0x364650, 0, -0.29)
    beam(0, 4.6, z + 0.23, 20, 0.035, 0.13, 0x677683)
    for (const x of lamps) {
      if (x === 3.7 && z === -19) continue // clear the carrier and its 20 m sign
      beam(x, 4.65, z, 0.4, 0.35, 2.8, 0x374852)
      beam(x, 4.46, z, 0.32, 0.04, 2.72, 0x0b1015)
      beam(x, 4.43, z, 0.21, 0.026, 2.53, 0xaff1ff, 2.9)
    }
    for (const s of [-1, 1]) {
      beam(9.84 * s, 2.5, z, 0.29, 5, 0.34, 0x3d515d)
      beam(9.68 * s, 2.5, z, 0.025, 4.33, 0.11, 0x9dc6cd, 1.5)
    }
  }
  for (const s of [-1, 1]) {
    beam(9.75 * s, 0.2, -10, 0.46, 0.4, 26, 0x252e39)
    beam(9.51 * s, 0.34, -10, 0.025, 0.052, 26, 0xff5728, 2.5)
    beam(0, 0.19, s === 1 ? 2.8 : -22.8, 20, 0.38, 0.36, 0x303b45)
    beam(0, 0.28, s === 1 ? 2.61 : -22.61, 20, 0.047, 0.02, 0xff5324, 2.3)
    for (const x of [2.53, 5.35, 8.56]) {
      beam(x * s, 4.85, -10, 0.24, 0.24, 26, 0x52616d)
      beam((x + 0.26) * s, 4.88, -10, 0.09, 0.09, 26, 0xbe4b2c)
    }
    for (const z of [-1.2, 2]) {
      beam(s * 1.45, 2.5, z, 0.25, 5, 0.22, 0x334457)
      beam(s * 1.45, 1.25, z + 0.12, 0.16, 2.5, 0.03, 0xe8753b)
      beam(s * 1.314, 3.15, z, 0.016, 2.1, 0.033, 0xff6129, 1.65)
      for (const y of [0.65, 1.42, 2.2, 3.6]) {
        beam(s * 1.45, y, z, 0.285, 0.12, 0.24, 0x505d66)
      }
    }
    panel(booth, s * 1.413, 1.25, 0.4, 3.02, 2.5, (-s * Math.PI) / 2)
    beam(s * 1.48, 1.25, 0.4, 0.12, 2.5, 3.02, 0x242e39)
    beam(s * 1.48, 2.5, 0.4, 0.17, 0.09, 3.02, 0x727d83)
  }
  // Fire door at the rear of the booth.
  beam(0, 1.35, 2.67, 2.18, 2.7, 0.32, 0x414c51)
  for (const s of [-1, 1]) {
    beam(0.48 * s, 1.25, 2.49, 0.945, 2.5, 0.065, 0x253544)
    beam(0.48 * s, 1, 2.42, 0.79, 0.09, 0.115, 0x889296)
    beam(0.48 * s, 1.78, 2.449, 0.77, 0.39, 0.017, 0x111d25)
    beam(0.48 * s, 1.91, 2.437, 0.77, 0.025, 0.01, 0x596b70)
  }
  beam(0, 2.6, 2.5, 1.16, 0.044, 0.08, 0x5de5d2, 2.1)
  const face = new T.MeshBasicMaterial({ map: faceMap(), fog: false })
  const faceGeo = new T.CircleGeometry(1, 80)
  const casing = new T.MeshPhongMaterial({ color: 0x223140, shininess: 35 })
  const shell = new T.CylinderGeometry(1.08, 1.08, 0.17, 80)
  const ring = new T.RingGeometry(1.022, 1.048, 80)
  const targets = [...rangeTargets, bladeTarget].map(({ x, y, z, radius: r }) => {
    const mount = new T.Group()
    mount.position.set(x, y, z)
    mount.scale.setScalar(r)
    scene.add(mount)
    const plate = new T.Mesh(shell, casing)
    plate.rotation.x = Math.PI / 2
    plate.position.z = -0.1
    const indicator = new T.Mesh(ring, new T.MeshBasicMaterial({ color: 0x6fabbc, fog: false }))
    indicator.position.z = -0.01
    mount.add(plate, new T.Mesh(faceGeo, face), indicator)
    if (z === bladeTarget.z) {
      const post = new T.Mesh(unit, casing)
      post.scale.set(0.45, y / r, 0.21)
      post.position.set(0, (-0.5 * y) / r, -0.44)
      mount.add(post)
    } else {
      const bottom = y + r * 1.15
      const signHeight = Math.min(r * 0.67, 4.13 - bottom)
      const height = bottom + signHeight / 2
      beam(x, 4.35, -10, 0.16, 0.17, 26, 0x3b4f59)
      beam(x, 4.23, z - 0.2, 0.47, 0.19, 0.85, 0x495c69)
      for (const s of [-1, 1]) beam(x + s * 0.105, (y + 4.2) / 2, z - 0.28, 0.043, 4.2 - y, 0.07, 0x768590)
      beam(x, height, z - 0.12, 1.84 * r, signHeight, 0.16, 0x576571)
      panel(distanceMap(-z), x, height, z - 0.036, 1.76 * r, signHeight * 0.92)
    }
    return { mount, indicator, z }
  })
  for (const batch of [solid, bulbs]) {
    const mat = batch === solid ? new T.MeshPhongMaterial({ shininess: 18 }) : new T.MeshBasicMaterial()
    const mesh = new T.InstancedMesh(unit, mat, batch.length)
    batch.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    scene.add(mesh)
  }

  function update(m: Mission) {
    const impacts = m.range!.impacts
    for (const { mount, indicator, z } of targets) {
      mount.visible = z !== bladeTarget.z || m.weapon === 'knife'
      const glow = indicator.material.color.setHex(0x6fabbc)
      for (let j = impacts.length - 1; j >= 0; j--) {
        const hit = impacts[j]
        const age = m.time - hit.time
        if (age > 0.35) break
        if (hit.z !== z) continue
        glow.setHex(hit.points === 10 ? 0xffa83c : 0x69ffe6).multiplyScalar(1 + 3 * (1 - age / 0.35) ** 2)
        break
      }
    }
  }
  // All resources, including the shared textures, are graph-owned.
  return { update, dispose() {} }
}

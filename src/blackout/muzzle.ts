import * as T from 'three'
import { muzzleLength, type Gun, type GunParts } from './mission'
import type { WeaponState } from './weapon'

// One mip chain for both weapons. Each quarter is padded so the fine
// tendrils don't pick up neighbouring colours when the bore is far away.
let atlas: Uint8Array | undefined

function paintAtlas() {
  const stepX = 128 * 4, stepY = stepX * 256
  const pixels = new Uint8ClampedArray(256 * 256 * 4)
  let seed = 58397
  const cells = new Float32Array(64 * 64)
  for (let i = 0; i < cells.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    cells[i] = seed / 2147483648 - 1
  }
  function noise(x: number, y: number) {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const a = i & 63, b = (i + 1) & 63, c = (j & 63) * 64, d = ((j + 1) & 63) * 64
    const u = x - i, v = y - j
    const f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v)
    const l = cells[a + c] + f * (cells[b + c] - cells[a + c])
    const h = cells[a + d] + f * (cells[b + d] - cells[a + d])
    return l + g * (h - l)
  }
  const fade = T.MathUtils.smoothstep
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const k = (x + y * 256) * 4
      const halo = k + stepX, ember = k + stepY, smoke = ember + stepX
      const u = (x + 0.5) / 128, v = (y + 0.5) / 128 - 0.5
      const curl = noise(5 * u, 4 * v)
      const p = 8 * u + noise(4 * v, 6 * u), q = 10 * v - curl
      const grain = 0.56 * noise(p, q) + 0.26 * noise(2 * p, 2 * q) + 0.12 * noise(4 * p, 4 * q) + 0.06 * noise(8 * p, 8 * q)
      const r = (u - 0.5) ** 2 + v * v
      // Short dense plume with an uneven edge that breaks into hot islands.
      const edge = Math.abs(v + curl * u * 0.092)
      const taper = 0.13 + 0.28 * fade(u, 0.05, 0.64) - 0.11 * fade(u, 0.42, 1)
      const heat = (1.08 - edge / taper) + grain * (0.84 + 1.1 * u) - u * 1.4
      const mask = fade(u, 0.03, 0.095) * (1 - fade(u, 0.67, 0.965)) * (1 - fade(edge, 0.31, 0.426))
      pixels[k] = 255
      pixels[k + 1] = 108 + 169 * heat
      pixels[k + 2] = 46 + 168 * heat
      pixels[k + 3] = 245 * mask * fade(heat, -0.54, 0.86) * (1 - 0.72 * u)
      // Halo for light scattered in the surrounding air.
      pixels[halo] = 255
      pixels[halo + 1] = 115 + 90 * Math.exp(-35 * r)
      pixels[halo + 2] = 42
      pixels[halo + 3] = 207 * Math.exp(-21 * r) * (1 - fade(r, 0.11, 0.207)) * (1 + 0.5 * grain)
      // Fragments dragged by the jet, tapering towards the tail.
      pixels[ember] = 255
      pixels[ember + 1] = 148 + 100 * u
      pixels[ember + 2] = 55 + 112 * u
      pixels[ember + 3] = 255 * fade(u, 0.04, 0.81) * (1 - fade(r, 0.09, 0.2)) * (1 - fade(Math.abs(v), 0, 0.41))
      // A thin sheet of cooled gas folded back on itself.
      const roll = 1 - fade(Math.abs(grain - 0.1), 0, 0.18)
      const mist = 0.34 + 0.46 * roll + 0.66 * grain + 0.26 * curl
      pixels[smoke] = 172 + grain * 64
      pixels[smoke + 1] = 193 + grain * 64
      pixels[smoke + 2] = 211 + grain * 64
      pixels[smoke + 3] = 255 * mist * (1 - fade(r, 0, 0.19))
    }
  }
  return new Uint8Array(pixels.buffer)
}

function plumeMap() {
  // Keep the immutable 256 KiB backing store across chapters. Each rig
  // owns its GPU texture so it can be released or restored independently.
  atlas ??= paintAtlas()
  const map = new T.DataTexture(atlas, 256, 256)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// All tongues, port vents and incandescent grains of a single flash
// share the pre-linked sprite program and one indexed draw.
function cards(count: number) {
  const geometry = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(count * 12), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(count * 8), 2).setUsage(T.DynamicDrawUsage)
  const indices: number[] = []
  for (let i = 0; i < count * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  geometry.setIndex(indices)
  geometry.setAttribute('position', xyz)
  geometry.setAttribute('uv', uv)
  let next = 0
  function quad(cell: number, x: number, y: number, dx: number, dy: number, width: number) {
    const k = width * 0.5 / Math.max(0.001, Math.hypot(dx, dy))
    const a = -dy * k, b = dx * k
    const u = (cell & 1) * 0.5, v = (cell >> 1) * 0.5
    xyz.setXY(next, x - a, y - b)
    xyz.setXY(next + 1, x + dx - a, y + dy - b)
    xyz.setXY(next + 2, x + dx + a, y + dy + b)
    xyz.setXY(next + 3, x + a, y + b)
    uv.setXY(next, u, v)
    uv.setXY(next + 1, u + 0.5, v)
    uv.setXY(next + 2, u + 0.5, v + 0.5)
    uv.setXY(next + 3, u, v + 0.5)
    next += 4
  }
  function commit() {
    geometry.setDrawRange(0, next * 1.5)
    xyz.needsUpdate = uv.needsUpdate = true
    next = 0
  }
  return { geometry, quad, commit }
}

export function createDischarge(scene: T.Scene, rifle: T.Group, pistol: T.Group) {
  const map = plumeMap()
  // Peak load is the brake with a halo, core, two axial jets, six vents and nine sparks.
  const plume = cards(19)
  const flash = new T.Sprite(new T.SpriteMaterial({ map, blending: T.AdditiveBlending, depthWrite: false }))
  flash.geometry = plume.geometry
  flash.visible = false
  flash.frustumCulled = false
  scene.add(flash)
  const smoke = cards(1)
  smoke.quad(3, -0.5, 0, 1, 0, 1)
  smoke.commit()
  const puffs = Array.from({ length: 4 }, () => {
    const sprite = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
    sprite.geometry = smoke.geometry
    sprite.visible = false
    scene.add(sprite)
    return { sprite, pos: new T.Vector3(), dir: new T.Vector3(), birth: -1, yaw: 0, spin: 0, size: 0 }
  })
  const lamps = {
    rifle: new T.PointLight(0xffb465, 0, 1160, 0),
    pistol: new T.PointLight(0xffb465, 0, 780, 0),
  }
  rifle.add(lamps.rifle)
  pistol.add(lamps.pistol)
  let index = 0
  let start = 0
  const offset = new T.Vector3()
  const axial = new T.Vector3()
  const side = new T.Vector3()
  const up = new T.Vector3(0, 1, 0)

  function pulse(gun: Gun, muzzle: GunParts['muzzle'], age: number, aim: number) {
    const pos = flash.position
    const long = gun === 'rifle'
    const brake = muzzle === 'brake', quiet = muzzle === 'suppressor'
    const drift = T.MathUtils.clamp(age / 0.05, 0, 1)
    const size = (long ? 1 : 0.49) * (quiet ? 0.31 : 1) * (1 - aim * 0.24)
    const length = (brake ? 214 : 343) * size * (1 + 0.75 * drift)
    // Project each 3D endpoint onto the plane through the crown. This
    // preserves roll and perspective, even as the receiver tucks by a wall.
    const z = pos.z / (pos.z + axial.z * length)
    const x = (pos.x + axial.x * length) * z - pos.x
    const y = (pos.y + axial.y * length) * z - pos.y
    const halo = (brake ? 360 : 331) * size
    plume.quad(1, x * 0.36 - halo / 2, y * 0.36, halo, 0, halo)
    plume.quad(0, 0, 0, x, y, size * 134)
    const phase = index * 2.4
    const sides = brake ? 2 : quiet ? 1 : 5
    for (let i = 0; i < sides; i++) {
      const theta = phase + i * 2.39 + drift * 0.25
      const reach = (41 + 20 * Math.sin(phase * 6 + 4.3 * i)) * size * (1 + drift * 0.62)
      const dx = reach * Math.cos(theta), dy = reach * Math.sin(theta)
      plume.quad(0, x * 0.09, y * 0.09, dx + x * 1.14, dy + y * 1.14, 2.2 * reach)
    }
    if (brake) {
      const half = (long ? 24 : 15) * 0.92
      const block = muzzleLength[gun].brake - (long ? 499 : 212)
      // Same port centres as the barrel mesh in weapon-parts.ts.
      for (let sign = -1; sign <= 1; sign += 2) {
        for (let j = 0; j < 3; j++) {
          const slot = block * (0.71 - 0.24 * j) + 3
          offset.copy(side).multiplyScalar(sign * half).addScaledVector(axial, -slot)
          const near = pos.z / (pos.z + offset.z)
          const sx = (pos.x + offset.x) * near - pos.x
          const sy = (pos.y + offset.y) * near - pos.y
          const span = size * (92 + 31 * j + 36 * Math.sin(phase * 3 + j + sign)) * (1 + 0.51 * drift)
          offset.addScaledVector(side, span * sign).addScaledVector(axial, -span * 0.15)
          const far = pos.z / (pos.z + offset.z)
          const dx = (pos.x + offset.x) * far - pos.x - sx
          const dy = (pos.y + offset.y) * far - pos.y - sy + (j - 0.62) * 19 * size
          plume.quad(0, sx, sy, dx, dy, (96 + 35 * j) * size)
        }
      }
    }
    if (!quiet) {
      for (let i = 0; i < 9; i++) {
        const theta = brake ? i * Math.PI + 0.4 * Math.sin(i * 2.3 + phase) : phase + i * 2.4
        const span = size * (0.82 + 1.46 * drift) * (19 + 68 * (1 + Math.sin(2.84 * i + phase))) * (brake ? 1.42 : 1)
        const dx = Math.cos(theta) * span + x * 0.28, dy = Math.sin(theta) * span + y * 0.28
        plume.quad(2, dx, dy, dx * 0.19, dy * 0.19, size * (4.1 + i * 0.44))
      }
    }
    plume.commit()
  }

  function update(s: WeaponState, lum: number) {
    const gun = s.weapon
    lamps.rifle.intensity = lamps.pistol.intensity = 0
    flash.visible = gun !== 'knife' && s.flash > 0.01
    if (gun !== 'knife' && (s.shot || flash.visible)) {
      const muzzle = s.parts.muzzle
      const long = gun === 'rifle'
      const mount = long ? rifle : pistol
      const tip = muzzleLength[gun][muzzle] + 3
      mount.updateWorldMatrix(true, false)
      flash.position.set(0, long ? -100 : -23, -tip).applyMatrix4(mount.matrixWorld)
      axial.set(0, 0, -1).transformDirection(mount.matrixWorld)
      side.set(1, 0, 0).transformDirection(mount.matrixWorld)
      if (s.shot) {
        start = s.time
        const puff = puffs[index++ % puffs.length]
        puff.birth = start
        puff.yaw = s.yaw
        puff.size = (long ? 1 : 0.64) * (muzzle === 'suppressor' ? 0.75 : 1)
        puff.spin = Math.sin(index * 7.73)
        puff.pos.copy(flash.position)
        puff.dir.copy(axial).multiplyScalar(280 * puff.size)
        puff.dir.x += 41 * puff.spin * puff.size
      }
      if (flash.visible) {
        const lamp = lamps[gun]
        lamp.position.set(long ? -81 : -52, long ? 36 : 51, -tip + (long ? 62 : 48))
        lamp.intensity = s.flash * (long ? 6.2 : 3.1)
        flash.material.opacity = s.flash * (1 - 0.46 * s.aim)
        pulse(gun, muzzle, s.time - start, s.aim)
      }
    }
    // Work in the view frame after release. Fresh recoil must not yank a
    // previous plume backwards. Compensate heading changes as it dissipates.
    for (const puff of puffs) {
      const t = (s.time - puff.birth) / 0.46
      const spr = puff.sprite
      spr.visible = puff.birth >= 0 && t >= 0 && t < 1
      if (!spr.visible) continue
      const advance = 1 - Math.exp(-3.4 * t)
      spr.position.copy(puff.pos).addScaledVector(puff.dir, advance).applyAxisAngle(up, s.yaw - puff.yaw)
      spr.position.y += puff.size * (38 * t + 157 * t * t)
      spr.material.rotation = 2.2 * puff.spin + 1.24 * t
      spr.material.opacity = 0.44 * (1 - t) * (0.39 + 0.61 * lum) * (1 - s.aim * 0.48)
      spr.scale.setScalar((118 + 277 * advance + 52 * t) * puff.size)
    }
  }
  function clear() {
    start = index = 0
    flash.visible = false
    lamps.rifle.intensity = lamps.pistol.intensity = 0
    for (const puff of puffs) {
      puff.birth = -1
      puff.sprite.visible = false
    }
  }
  return { flash, update, clear }
}

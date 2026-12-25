import * as T from 'three'

// Both indoor levels share an 18 × 86 m footprint. Rasterize each bank of
// practical lights once, with the same solids used by the simulation.
// The light sources move neither with the player nor with the reflection camera.
type Emitter = {
  x: number
  y: number
  z: number
  width: number
  depth: number
  color: number
  intensity: number
}
function bakeLights(cover: number[][], emitters: Emitter[]) {
  const density = 9,
    w = 18 * density,
    h = 86 * density
  const data = new Uint8Array(w * h * 4)
  for (const { x, y, z, width, depth, color, intensity } of emitters) {
    const rgb = new T.Color(color).multiplyScalar(255 * intensity)
    const x1 = Math.max(0, Math.floor((x - width + 9) * density))
    const x2 = Math.min(w, Math.ceil((x + width + 9) * density))
    const z1 = Math.max(0, Math.floor((z - depth + 43) * density))
    const z2 = Math.min(h, Math.ceil((z + depth + 43) * density))
    const blockers = cover
      .filter(([u, v, a, , b]) => Math.abs(u - x) < width + a * 0.5 && Math.abs(v - z) < depth + b * 0.5)
      .map(([u, v, a, t, b]) => ({
        x1: u - x - a * 0.5,
        x2: u - x + a * 0.5,
        z1: v - z - b * 0.5,
        z2: v - z + b * 0.5,
        near: Math.max(0, 1 - t / y),
      }))
    for (let j = z1; j < z2; j++) {
      const dz = (j + 0.5) / density - 43 - z
      for (let i = x1; i < x2; i++) {
        const dx = (i + 0.5) / density - 9 - x
        const d = (dx / width) ** 2 + (dz / depth) ** 2
        if (d >= 1) continue
        const ix = 1 / (dx || 1e-6),
          iz = 1 / (dz || 1e-6)
        // A ground texel is in shadow if its segment to the emitter
        // intersects an occluder below the top face.
        let visibility = 1
        for (let k = 0; k < blockers.length; k++) {
          const b = blockers[k]
          const a = (ix < 0 ? b.x2 : b.x1) * ix,
            c = (iz < 0 ? b.z2 : b.z1) * iz
          const e = (ix < 0 ? b.x1 : b.x2) * ix,
            f = (iz < 0 ? b.z1 : b.z2) * iz
          const enter = Math.max(b.near, a, c),
            leave = Math.min(1, e, f)
          if (leave > enter) {
            visibility = Math.min(visibility, Math.max(0.086, 1 - (leave - enter) * 19))
            if (visibility < 0.09) break
          }
        }
        const flux = (visibility * (1 - d) * (1 - d)) / (1 + d * 2)
        const p = (i + j * w) * 4
        data[p] = Math.min(255, data[p] + rgb.r * flux + 0.5)
        data[p + 1] = Math.min(255, data[p + 1] + rgb.g * flux + 0.5)
        data[p + 2] = Math.min(255, data[p + 2] + rgb.b * flux + 0.5)
      }
    }
  }
  const map = new T.DataTexture(data, w, h)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function stationBanks(blocks: number[][]) {
  const normal: Emitter[] = [],
    battery: Emitter[] = []
  for (let z = -39; z <= 39; z += 6) {
    for (const x of [-6.8, -2.7, 2.7, 6.8]) {
      const warm = x === 6.8 || (z % 15 === 0 && x < 0)
      normal.push({ x, y: 4.4, z, width: 4.7, depth: 6.1, color: warm ? 0xffd8a8 : 0xdeeae5, intensity: 0.37 })
    }
  }
  for (let z = -36; z <= 36; z += 12) {
    for (const side of [-1, 1]) {
      battery.push({ x: side * 3.64, y: 3.62, z, width: 4.9, depth: 5.88, color: 0xff6033, intensity: 0.46 })
    }
    const store = {
      x: -8.64,
      y: 2.81,
      z,
      width: 4.5,
      depth: 7.6,
      color: z % 36 === 0 ? 0xffb477 : 0xc8d7e8,
      intensity: 0.27,
    }
    normal.push(store)
    battery.push({ ...store, intensity: 0.15 })
    battery.push({ x: 8.32, y: 4.08, z, width: 3.52, depth: 4.64, color: 0xff8a36, intensity: 0.25 })
    if (z % 24 === 0) {
      normal.push({ x: -1.4, y: 3.47, z, width: 4.8, depth: 4.7, color: 0xffac34, intensity: 0.29 })
    }
  }
  return { stationNormal: { value: bakeLights(blocks, normal) }, stationBackup: { value: bakeLights(blocks, battery) } }
}

export function mallBank(blocks: number[][]) {
  const lights: Emitter[] = []
  const palette = [0xffd6a0, 0xc1d5cc, 0xc1d7ee, 0xeebc7d]
  for (let k = -7; k <= 6; k++) {
    const z = k * 6 + 3
    for (const s of [-1, 1]) {
      lights.push({ x: s * 8.68, y: 2.53, z, width: 5.47, depth: 5.11, color: palette[(k + 7) % 4], intensity: 0.24 })
      if ((k + 7) % 4 !== 2) {
        lights.push({ x: s * 8.82, y: 0.42, z, width: 2.7, depth: 4.84, color: 0xffb878, intensity: 0.17 })
      }
      if (z % 9 === 0)
        lights.push({ x: s * 2.46, y: 3.34, z, width: 3.91, depth: 6.22, color: 0xe8f8dc, intensity: 0.37 })
    }
  }
  for (const [i, [x, z, w, h, d]] of blocks.entries()) {
    if (h < 3) continue
    for (const s of [-1, 1]) {
      lights.push({
        x,
        y: 2.4,
        z: z + s * (d * 0.5 + 0.09),
        width: w + 1.7,
        depth: 3.3,
        color: palette[i % 4],
        intensity: 0.21,
      })
      lights.push({
        x: x + s * (w * 0.5 + 0.09),
        y: 2.6,
        z,
        width: 2.7,
        depth: d + 1.33,
        color: palette[i % 4],
        intensity: 0.13,
      })
    }
  }
  for (const [x, z] of [
    [1.21, 24],
    [5.76, 0],
    [0, -42],
  ]) {
    lights.push({ x, y: 2.7, z, width: 4.15, depth: 4.15, color: z === 0 ? 0xc5e5d2 : 0xffbe7a, intensity: 0.19 })
  }
  lights.push({ x: -8.6, y: 3.17, z: -20, width: 4.5, depth: 4.8, color: 0xbfe0d8, intensity: 0.47 })
  return bakeLights(blocks, lights)
}

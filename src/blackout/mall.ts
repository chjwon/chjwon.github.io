import * as T from 'three'
import type { Mission } from './mission'
import { Tile, paintMall } from './mall-art'
import { mallMaterials, Surfaces, type V3 } from './mall-scene'

const dark = 0x192331,
  rim = 0x8c989b,
  copper = 0xb77c63,
  steel = 0x566475,
  pale = 0xffffff
const jewel = 0x55ffe8,
  lilac = 0xd987ff,
  amber = 0xffbc49,
  gold = 0xfed296,
  ink = 0x0a1117
const fixtures = [
  [-6.8, 15, 1.14, 1.85, 0.82],
  [6.6, -14, 1.14, 1.85, 0.82],
]

function shops(b: Surfaces, random: () => number) {
  for (const side of [-1, 1]) {
    const axis = side === 1 ? '-x' : 'x'
    b.box(9.45 * side, 2, 0, 0.5, 4, 86, ink)
    b.box(9.02 * side, 0.025, 0, 0.52, 0.047, 86, 0x363c41)
    b.box(8.93 * side, 0.095, 0, 0.21, 0.19, 86, dark)
    b.box(8.96 * side, 3.51, 0, 0.25, 0.18, 86, steel)
    for (let k = -7; k < 7; k++) {
      const z = k * 6 + 3
      const n = k + 7 + (side > 0 ? 4 : 0)
      const tint = [jewel, lilac, 0x7dbdff, 0xffac78][n % 4]
      const closed = n % 4 !== 2
      b.box(side * 9.06, 3.01, z, 0.36, 0.91, 5.85, dark)
      b.face(axis, 8.864 * side, 3.02, z, 4.28, 0.81, Tile.Photo + (n % 12), pale, 1.27)
      for (const s of [-1, 1]) {
        b.face(axis, 8.861 * side, 3.02, z + s * 2.53, 0.66, 0.73, Tile.Vent)
        b.box(side * 8.92, 1.38, z + s * 2.81, 0.28, 2.48, 0.18, steel)
        b.box(side * 8.74, 1.49, z + s * 2.78, 0.065, 2.21, 0.047, tint, n % 3 === 0 ? 0.77 : 0.06)
      }
      b.box(8.9 * side, 2.53, z, 0.3, 0.11, 5.73, rim)
      b.box(side * 8.73, 2.49, z, 0.12, 0.033, 5.54, tint, 0.72)
      b.box(8.86 * side, 1.86, z - 2.99, 0.27, 3.72, 0.21, dark)
      if (closed) {
        // A few damaged shutters hang askew above warm backroom light.
        const a = 0.19 + random() * 0.54,
          d = 0.19 + random() * 0.24
        b.face(axis, 9.17 * side, 0.48, z, 5.5, 0.89, Tile.Vent, gold, 0.38)
        b.box(9.118 * side, 0.164, z, 0.072, 0.092, 5.5, gold, 1.19)
        for (let j = -2; j <= 2; j++) b.box(9.1 * side, 0.38, z + j * 1.04, 0.092, 0.72, 0.031, dark)
        for (let j = 0; j < 5; j++)
          b.box(
            side * 9.133,
            0.161,
            z + random() * 3.6 - 1.8,
            0.13,
            0.12 + random() * 0.46,
            0.28 + random() * 0.35,
            copper,
          )
        const bottom = (s: number) => (s === 1 ? a : d)
        const left = z + 2.69 * side,
          right = z - 2.69 * side
        b.quad(
          [9.02 * side, bottom(-1), right],
          [9.02 * side, bottom(1), left],
          [9.02 * side, 2.49, left],
          [9.02 * side, 2.49, right],
          0xc4cdda,
          Tile.Shutter,
        )
        b.pipe([9.01 * side, a, left], [9.01 * side, d, right], 0.049, steel)
        b.pipe([9.044 * side, a - 0.075, left], [9.044 * side, d - 0.075, right], 0.024, amber, 1.55)
        if (n % 3 === 1) {
          b.box(8.94 * side, 1.45, z, 0.145, 1.42, 2.18, ink)
          b.face(axis, 8.855 * side, 1.45, z, 2.07, 1.32, Tile.Print + (n % 4), pale, 0.58)
          b.box(8.78 * side, 2.18, z, 0.2, 0.043, 2.1, tint, 1)
        }
      } else {
        b.face(axis, 9.14 * side, 1.37, z, 5.48, 2.39, n % 3 ? Tile.Books : Tile.Clothes, pale, 0.13)
        // Broken triangular fragments left in the window frame.
        for (let j = 0; j < 10; j++) {
          const from = z - 2.6 + j * 0.51
          const high = 0.29 + random() * 0.81
          b.quad(
            [8.978 * side, 2.43, from],
            [8.978 * side, 2.43, from + 0.49 * side],
            [8.972 * side, 2.43 - high, from + 0.16 * side],
            [8.972 * side, 2.43 - high, from + 0.15 * side],
            0x779eb9,
            Tile.Glass,
            0.25,
          )
          b.pipe([8.965 * side, 2.43, from], [8.965 * side, 2.43 - high, from + 0.16 * side], 0.007, 0x9abcc4, 0.23)
        }
        for (const dz of [-1.84, 0, 1.84]) {
          b.box(9 * side, 1.4, z + dz, 0.12, 2.43, 0.051, rim)
          b.box(8.89 * side, 1.39, z + dz, 0.086, 0.41, 0.062, copper)
        }
        b.face(axis, 8.925 * side, 1.42, z - 0.92, 1.78, 2.23, Tile.Glass, 0xdedbea, 0.22)
        for (const y of [0.38, 2.19]) b.box(9 * side, y, z, 0.18, 0.09, 5.46, dark)
        b.box(8.95 * side, 0.44, z, 0.12, 0.018, 5.48, amber, 0.94)
      }
      if (n % 2 === 0) {
        // Projecting light boxes above head height catch the eye end-on.
        b.box(8.06 * side, 3.29, z + 1.68, 1.73, 0.64, 0.18, ink)
        for (const s of [-1, 1])
          b.face(
            s === 1 ? 'z' : '-z',
            8.06 * side,
            3.29,
            z + 1.68 + 0.1 * s,
            1.6,
            0.55,
            Tile.Photo + (n % 12),
            pale,
            1.23,
          )
        b.box(7.2 * side, 3.29, z + 1.68, 0.046, 0.62, 0.21, tint, 1.22)
      }
    }
  }
}

function ceiling(b: Surfaces) {
  b.box(0, 4.29, 0, 18.52, 0.36, 86, 0x233443)
  for (const s of [-1, 1]) {
    b.box(s * 5.85, 3.9, 0, 5.97, 0.37, 86, steel)
    b.box(s * 5.85, 3.705, 0, 5.84, 0.058, 86, dark)
    for (let i = 0; i < 5; i++) {
      const x = s * (3.1 + i * 1.37)
      b.box(x, 3.645, 0, 0.063, 0.119, 86, steel)
      if (i === 0 || i === 4) b.box(x, 3.58, 0, 0.043, 0.029, 86, i === 4 ? lilac : jewel, 0.53)
    }
    for (let i = 0; i < 5; i++) {
      const x = s * (0.31 + i * 0.455),
        r = i === 1 ? 0.228 : 0.121
      const y = i === 1 ? 3.802 : 3.9
      b.pipe([x, y, -43], [x, y, 43], r, [steel, copper, dark, rim, 0x997772][i])
      for (let j = -40; j <= 40; j += 8) b.pipe([x, y, j], [x, y, j + 0.13], r + 0.025, steel)
    }
    for (let z = -39; z <= 39; z += 6) {
      b.box(2.46 * s, 3.56, z, 0.29, 0.388, 5.91, 0x36404d)
      b.box(2.46 * s, 3.381, z, 0.32, 0.082, 5.84, ink)
      b.box(2.46 * s, 3.34, z, 0.121, 0.033, 5.59, z % 9 === 0 ? lilac : jewel, z % 9 === 0 ? 0.82 : -1.22)
      for (const x of [3.76, 5.13, 6.51, 7.88]) {
        b.face('-y', s * x, 3.667, z, 1.21, 5.84, Tile.Vent, 0x8da2a7)
      }
      if (z % 9 === 0) {
        b.box(s * 5.04, 3.55, z, 0.42, 0.11, 2.35, steel)
        b.box(s * 5.04, 3.477, z, 0.33, 0.047, 2.24, 0xbffffe, -1.32)
      }
    }
  }
  for (let z = -42; z <= 42; z += 3) {
    b.box(0, 3.53, z, 4.84, 0.121, 0.093, steel)
    for (const x of [-5.89, 5.89]) b.box(x, 3.58, z, 5.99, 0.096, 0.162, steel)
    if (Math.abs(z % 12) === 6 && z !== -42) {
      for (let i = 0; i < 3; i++) {
        const wire = (u: number): V3 => [
          -3.16 + 3.8 * u,
          3.59 - Math.sin(u * Math.PI) * (0.36 + i * 0.087),
          z + 0.05 * i + 0.27 * u,
        ]
        for (let k = 0; k < 7; k++) b.pipe(wire(k / 7), wire((k + 1) / 7), 0.018, i === 1 ? 0x9e3726 : ink)
      }
    }
  }
  for (const z of [-36, -24, -12, 0, 12, 24, 36]) {
    const x = z === 24 ? 1.21 : z === 0 ? 5.76 : z === 12 ? -3.28 : z === -24 ? -2.48 : 0
    for (const s of [-1, 1]) b.box(x + s * 1.17, 3.41, z, 0.039, 0.62, 0.039, rim)
    b.box(x, 3.03, z, 3.19, 0.7, 0.26, ink)
    b.box(x, 2.704, z, 3.14, 0.035, 0.28, amber, 0.29)
    b.face('z', x, 3.03, z + 0.134, 3.07, 0.62, Tile.Exit, pale, 0.81)
    b.face('-z', x, 3.03, z - 0.134, 3.07, 0.62, Tile.Back, pale, 0.91)
  }
}

function furniture(b: Surfaces, cover: number[][], random: () => number) {
  cover.forEach(([x, z, w, h, d], index) => {
    const tall = h >= 3
    const hue = [jewel, lilac, 0xa6b4ff, 0xffbd7a][index % 4]
    b.box(x, 0.101, z, w - 0.1, 0.2, d - 0.1, ink)
    b.box(x, 0.222, z, w, 0.053, d, steel)
    b.box(x, h * 0.5, z, w - 0.1, h - 0.16, d - 0.1, 0x2b3544)
    for (const side of [-1, 1]) {
      const u = x + side * (w * 0.5 - 0.066),
        v = z + side * (d * 0.5 - 0.066)
      for (const end of [-1, 1]) {
        b.box(u, h * 0.5, z + end * (d * 0.5 - 0.066), 0.12, h - 0.16, 0.12, steel)
        b.box(u, h * 0.67, z + end * (d * 0.5 - 0.034), 0.048, h * 0.51, 0.049, hue, 0.81)
      }
      if (tall) {
        // Glossy kiosk sides, lit sign boxes, exposed grilles and roller shutters.
        b.face(
          side > 0 ? 'x' : '-x',
          x + side * (w * 0.5 - 0.031),
          1.39,
          z,
          d - 0.31,
          2.15,
          index % 3 ? Tile.Shutter : Tile.Marble,
          0xa8bace,
        )
        b.face(
          side > 0 ? 'x' : '-x',
          x + side * (w * 0.5 - 0.012),
          1.48,
          z,
          Math.min(2.05, d - 0.42),
          1.55,
          index % 3 ? Tile.Print + (index % 4) : Tile.Map,
          pale,
          0.62,
        )
        b.face(side > 0 ? 'x' : '-x', x + side * (w * 0.5 - 0.027), 2.91, z, d - 0.29, 0.46, Tile.Level, pale, 0.73)
        b.face(
          side > 0 ? 'z' : '-z',
          x,
          1.41,
          z + side * (d * 0.5 - 0.03),
          w - 0.31,
          2.06,
          index % 2 ? Tile.Glass : Tile.Clothes,
          pale,
          0.18,
        )
        b.face(
          side > 0 ? 'z' : '-z',
          x,
          2.86,
          z + side * (d * 0.5 - 0.02),
          w - 0.35,
          0.66,
          Tile.Photo + (index % 12),
          pale,
          1.01,
        )
        b.box(x, 2.45, v, w - 0.07, 0.07, 0.13, rim)
        b.box(x, 2.4, v, w - 0.16, 0.025, 0.141, hue, 0.77)
        for (let k = 0; k < 3; k++) {
          b.box(x + (k - 1) * w * 0.238, 1.42, v, 0.043, 1.94, 0.126, steel)
        }
        b.face(side > 0 ? 'z' : '-z', x, 0.65, z + side * (d * 0.5 - 0.011), w - 0.33, 0.61, Tile.Vent, 0xb3bccc)
      } else {
        b.face(side > 0 ? 'x' : '-x', x + side * (w * 0.5 - 0.021), h * 0.52, z, d - 0.27, h * 0.43, Tile.Vent)
        b.face(
          side > 0 ? 'z' : '-z',
          x,
          h * 0.51,
          z + side * (d * 0.5 - 0.022),
          w - 0.26,
          h * 0.43,
          index % 3 === 1 ? Tile.Clothes : Tile.Books,
          pale,
          0.16,
        )
        for (let j = -1; j <= 1; j++) b.box(x + w * 0.234 * j, h * 0.5, v, 0.042, h * 0.54, 0.122, copper)
        b.box(x, h * 0.759, v, w - 0.14, 0.027, 0.119, hue, 0.82)
      }
    }
    if (tall) {
      b.box(x, 0.28, z, w, 0.048, d, hue, 0.31)
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          b.box(x + s * (w * 0.5 - 0.089), 2.87, z + t * (d * 0.5 - 0.028), 0.113, 0.81, 0.048, steel)
          b.box(x + s * (w * 0.5 - 0.091), 0.84, z + t * (d * 0.5 - 0.031), 0.07, 1.32, 0.039, copper)
          for (const y of [0.43, 1.42, 2.59, 3.12])
            b.box(x + s * (w * 0.5 - 0.091), y, z + t * (d * 0.5 - 0.011), 0.039, 0.037, 0.031, rim)
        }
      }
      b.box(x, 3.26, z, w, 0.153, d, ink)
      b.box(x, 3.37, z, w, 0.046, d, hue, 0.94)
      b.box(x, 3.49, z, w, 0.206, d, dark)
    } else {
      b.box(x, h - 0.119, z, w, 0.142, d, 0x543f47)
      for (const s of [-1, 1]) {
        b.box(x, h - 0.064, z + s * d * 0.489, w - 0.12, 0.028, 0.032, copper)
        for (const q of [-1, 1]) {
          b.box(x + q * w * 0.39, h * 0.53, z + s * d * 0.498, 0.136, 0.18, 0.025, dark)
          b.box(x + q * w * 0.39, h * 0.59, z + s * d * 0.503, 0.116, 0.019, 0.029, rim)
        }
      }
      b.box(x, h - 0.036, z, w, 0.071, d, 0xae9392)
      b.face('y', x, h + 0.001, z, w - 0.08, d - 0.09, Tile.Cloth, 0xc5b8b6)
      for (let k = 0; k < 5; k++)
        b.face(
          'y',
          x + w * (random() - 0.5) * 0.62,
          h + 0.004 + k * 0.002,
          z + d * (random() - 0.5) * 0.51,
          0.267,
          0.18,
          k % 2 ? Tile.Print + (index % 4) : Tile.Map,
          pale,
          0.17,
        )
    }
  })
}

function fusePanel(b: Surfaces, x: number, z: number, index: number) {
  b.box(x, 0.89, z, 1.07, 1.78, 0.763, 0x202733)
  b.box(x, 0.107, z, 1.14, 0.212, 0.82, ink)
  b.box(x, 1.8, z, 1.14, 0.098, 0.82, rim)
  b.box(x, 0.267, z, 1.14, 0.071, 0.82, amber, 0.33)
  for (const side of [-1, 1]) {
    b.box(x + side * 0.518, 1, z, 0.083, 1.49, 0.802, 0xda8b22)
    b.face(side === 1 ? 'x' : '-x', x + side * 0.56, 0.998, z, 0.71, 0.61, Tile.Vent)
    b.face(
      side === 1 ? 'x' : '-x',
      x + side * 0.564,
      1.51,
      z,
      0.72,
      0.36,
      index === 0 ? Tile.FuseA : Tile.FuseB,
      pale,
      0.81,
    )
    b.box(x + side * 0.564, 0.462, z, 0.023, 0.14, 0.48, ink)
    const panel = side > 0 ? 'z' : '-z'
    const v = z + side * 0.399
    b.face(panel, x, 1.52, v, 0.913, 0.398, index === 0 ? Tile.FuseA : Tile.FuseB, pale, 0.78)
    b.face(panel, x, 0.476, v, 0.92, 0.197, Tile.Caution)
    b.face(panel, x, 0.952, v, 0.911, 0.62, Tile.Panel, pale, 0.074)
  }
  const fuse = new Surfaces(),
    lamp = new Surfaces()
  for (const side of [-1, 1]) {
    const v = z + side * 0.415
    fuse.box(x, 1, v, 0.784, 0.46, 0.066, 0xa9560b)
    for (const s of [-1, 1]) {
      fuse.box(x + s * 0.269, 1, v, 0.127, 0.382, 0.139, copper)
      fuse.box(x + s * 0.182, 1, v, 0.023, 0.294, 0.163, amber, 1.33)
    }
    fuse.pipe([x - 0.188, 1, v + side * 0.059], [x + 0.188, 1, v + side * 0.059], 0.116, 0xff9714, 1.52)
    fuse.box(x, 1, v + side * 0.155, 0.29, 0.034, 0.036, 0xffffe2, 1.15)
    fuse.box(x, 1.183, v + side * 0.066, 0.451, 0.026, 0.037, dark)
    fuse.box(x, 1.746, v, 0.93, 0.035, 0.1, 0xffb234, 1.72)
    for (let k = 0; k < 5; k++) lamp.box(x + (k - 2) * 0.123, 1.03, v, 0.069, 0.127, 0.057, jewel, 1.88)
    lamp.box(x, 1.746, v, 0.93, 0.035, 0.098, jewel, 1.72)
  }
  return { fuse, lamp }
}

function exit(b: Surfaces) {
  b.box(0, 2, 43.17, 18, 4, 0.34, dark)
  b.face('-z', 0, 1.56, 42.987, 6.26, 2.63, Tile.Marble, 0x929daa)
  b.face('-z', 0, 2.47, 42.96, 3.2, 0.65, Tile.Level, pale, 0.76)
  b.face('-z', 0, 1.29, 42.95, 2.15, 1.36, Tile.Map, pale, 0.48)
  const gate = new Surfaces()
  for (const side of [-1, 1]) {
    b.box(side * 5.52, 1.94, -43.2, 6.92, 3.88, 0.42, dark)
    for (const [v, y] of [
      [-42.977, 1.75],
      [42.978, 1.65],
    ]) {
      b.face(v > 0 ? '-z' : 'z', side * 5.54, y, v, 6.8, 3.21, Tile.Shutter)
      b.face(
        v > 0 ? '-z' : 'z',
        side * 5.72,
        y,
        v - Math.sign(v) * 0.025,
        2.47,
        1.34,
        Tile.Print + (side === 1 ? 2 : 1),
        pale,
        0.42,
      )
    }
    b.box(side * 2.03, 1.52, -42.977, 0.187, 3.05, 0.25, rim)
    b.box(side * 1.93, 1.53, -42.823, 0.062, 3.06, 0.078, jewel, 0.81)
    b.box(side * 2.12, 2.93, -46, 0.3, 5.86, 6.1, steel)
    b.box(side * 1.89, 2.88, -46, 0.046, 1.16, 6, jewel, 0.97)
    b.pipe([side * 1.7, 0.93, -43], [side * 1.7, 3.67, -48.25], 0.05, gold)
    gate.box(side * 0.963, 1.45, 0, 0.177, 2.9, 0.087, steel)
    gate.box(side * 0.982, 1.1, 0.09, 0.049, 0.82, 0.081, copper)
    gate.box(side * 0.085, 1.46, 0, 0.052, 2.92, 0.115, amber, 0.45)
  }
  gate.box(0, 1.45, 0, 1.97, 2.91, 0.081, 0x313c4b)
  gate.face('z', 0, 1.475, 0.047, 1.91, 2.74, Tile.Shutter)
  gate.face('z', 0, 0.76, 0.062, 1.91, 0.24, Tile.Caution, pale, 0.33)
  gate.box(0, 1.92, 0.055, 1.41, 0.78, 0.038, dark)
  gate.face('z', 0, 1.92, 0.079, 1.29, 0.65, Tile.Glass, pale, 0.17)
  gate.box(0, 1.474, 0.067, 1.48, 0.029, 0.032, amber, 0.41)
  b.box(0, 4.14, -43.19, 18, 0.24, 0.46, dark)
  b.box(0, 3.47, -43, 4.42, 1.12, 0.31, dark)
  b.face('z', 0, 3.306, -42.836, 3.55, 0.71, Tile.Exit, pale, 1.27)
  b.box(0, 4, -48.92, 4.22, 7.98, 0.178, 0xffe3b8, 1.61)
  for (let i = 0; i < 16; i++) {
    b.box(0, i * 0.18, -43.16 - 0.35 * i, 4, 0.279, 0.351, 0x857d7b)
    b.box(0, i * 0.18 + 0.141, -43.038 - 0.35 * i, 4, 0.018, 0.092, amber, 1)
  }
  return gate
}

function debris(b: Surfaces, random: () => number) {
  for (let i = 0; i < 42; i++) {
    const x = random() * 15.4 - 7.7,
      z = random() * 83 - 41.5
    for (let k = 0; k < 11; k++) {
      const angle = random() * Math.PI * 2
      const size = random() * 0.16 + 0.032
      const u = Math.cos(angle) * size,
        v = Math.sin(angle) * size
      const px = x + (random() - 0.5) * 1.77,
        pz = z + (random() - 0.5) * 1.94
      const point = (x: number, z: number, h = 0): V3 => [
        px + x * u + z * v,
        0.005 + k * 0.0006 + h,
        pz - x * v + z * u,
      ]
      b.quad(
        point(-1, 0.64),
        point(1, 0.64),
        point(1, -0.64),
        point(-1, -0.64, random() * 0.036),
        k % 2 ? 0xc6d3d1 : 0x8b8587,
        k < 5 ? Tile.Metal : Tile.Print + (i % 4),
        0.111,
      )
    }
  }
  for (let z = -37; z < 43; z += 10) {
    const side = z % 3 === 0 ? 1 : -1
    for (let j = 0; j < 2; j++) {
      // Against the shop wall, out of the eye-level path.
      const end = (u: number): V3 => [side * 8.86, 3.62 - u * 2.43 + 0.073 * Math.sin(3 * u), z + u * 2 + j * 0.092]
      for (let i = 0; i < 6; i++) b.pipe(end(i / 6), end((i + 1) / 6), 0.029, ink)
    }
  }
}

export function createMall(scene: T.Scene, cover: number[][]) {
  let seed = 863
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const model = mallMaterials(paintMall(random), [...cover, ...fixtures], random)
  const { surface, uniforms, floor } = model
  const arch = new Surfaces()
  shops(arch, random)
  ceiling(arch)
  furniture(arch, cover, random)
  debris(arch, random)
  const gate = exit(arch)
  const panels = fixtures.map(([x, z], i) => {
    const { fuse, lamp } = fusePanel(arch, x, z, i)
    return { fuse: fuse.mesh(surface), lamp: lamp.mesh(surface) }
  })
  const left = gate.mesh(surface),
    right = left.clone()
  const group = new T.Group()
  group.add(floor, arch.mesh(surface), left, right)
  for (const p of panels) group.add(p.fuse, p.lamp)
  const ceilingLight = new T.HemisphereLight(0xc6e5fe, 0x493455, 1.3)
  const rimLight = new T.DirectionalLight(0xa0fae8, 1.71)
  rimLight.position.set(-6, 8, 3)
  const fill = new T.DirectionalLight(0xc983ff, 1.17)
  fill.position.set(8, 3, -4)
  // Dust in the torch beam gives the enclosed concourse parallax even
  // during quiet stretches. The unlit particles fade completely away.
  const motes = new T.BufferGeometry()
  const positions = new Float32Array(7200)
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = random() * 18 - 9
    positions[i + 1] = random() * 3.61
    positions[i + 2] = random() * 86 - 43
  }
  motes.setAttribute('position', new T.BufferAttribute(positions, 3))
  const particles = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec4 state;
      uniform vec3 eye,direction;
      varying float opacity;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-state.z*.14,3.6);
        p.x+=sin(p.z*4.+state.z*.86)*.16;
        vec3 ray=p-eye;
        float z=length(ray);
        float alignment=dot(normalize(ray),direction);
        opacity=(.04+(state.x*.64+state.y*.32)*smoothstep(.923,.986,alignment))
          *smoothstep(.33,2.,z)*(1.-smoothstep(3.,13.,z));
        gl_PointSize=clamp(9./z,1.,4.);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main(){
        float intensity=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.82,.99,1.,intensity*opacity);
        #include <colorspace_fragment>
      }`,
  })
  group.add(ceilingLight, rimLight, fill, new T.Points(motes, particles))
  scene.add(group)
  scene.background = uniforms.mist.value.clone()
  scene.fog = new T.FogExp2(uniforms.mist.value, 0.03)
  let door = 0
  return {
    setReflections: model.setReflections,
    update(m: Mission, dt: number, camera: T.PerspectiveCamera) {
      uniforms.eye.value.copy(camera.position)
      camera.getWorldDirection(uniforms.direction.value)
      uniforms.state.value.set(m.flashlight ? 1 : 0, m.flash, m.time, m.power)
      const bank = uniforms.bank.value
      bank.x = m.power >= 1 ? Math.min(1, bank.x + dt * 1.4) : 0
      bank.y = m.power >= 2 ? Math.min(1, bank.y + dt * 1.4) : 0
      ceilingLight.intensity = 1.3 + (bank.x + bank.y) * 0.26
      door = m.power === 2 && m.eta <= 1.3 ? Math.min(1, door + dt * 0.88) : 0
      uniforms.door.value = T.MathUtils.smoothstep(door, 0, 1)
      const offset = 0.996 + T.MathUtils.smoothstep(door, 0, 1) * 2.03
      left.position.set(-offset, 0, -43.136)
      right.position.set(offset, 0, -43.136)
      for (let i = 0; i < panels.length; i++) {
        panels[i].fuse.visible = m.power <= i
        panels[i].lamp.visible = m.power > i
      }
    },
    dispose() {
      scene.remove(group)
      group.traverse((child) => {
        if (child instanceof T.Mesh && child !== floor && child !== right) child.geometry.dispose()
      })
      motes.dispose()
      particles.dispose()
      model.dispose()
    },
  }
}

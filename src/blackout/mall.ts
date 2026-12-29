import { introSeconds } from './story'
import { torchOn } from './entry'
import * as T from 'three'
import { model as loadModel, stationFinish, releaseModel } from './asset'
import { aidroom } from './aidroom'
import { bookshop, dressing, mallBeams, wardBackup } from './mall-dressing'
import { bookstall } from './mall-bookshop'
import type { Mission } from './mission'
import { shopWindows } from './glass'
import { Tile, paintMall } from './mall-art'
import { mallMaterials, Surfaces, type V3 } from './mall-scene'

const dark = 0x192331,
  rim = 0x8c989b,
  copper = 0xb77c63,
  steel = 0x566475,
  pale = 0xffffff
const online = 0x55e59a,
  tube = 0xdbefe8,
  amber = 0xffbc49,
  gold = 0xfed296,
  ink = 0x0a1117
const fixtures = [
  [-6.8, 15, 1.14, 1.85, 0.82],
  [6.6, -14, 1.14, 1.85, 0.82],
]

// From the stairs back to the platforms, one sign per tenant.
const shopsByBay = [
  [null, Tile.Hair, null, null, Tile.Music, null, Tile.Beauty, null, null, Tile.Clock, null, Tile.Optics, null, null],
  [Tile.Shoes, null, null, Tile.Bloom, null, null, null, Tile.Photo, null, null, null, null, null, null],
]

function shops(b: Surfaces, backup: Surfaces, counters: Surfaces, random: () => number) {
  for (const side of [-1, 1]) {
    const axis = side === 1 ? '-x' : 'x'
    // Leave recesses behind the three glass displays and clinic.
    // Their panes remain exactly on the playable boundary.
    const spans =
      side > 0
        ? [
            [-43, 0.29],
            [5.71, 43],
          ]
        : [
            [-43, -21.2],
            [-18.8, -17.71],
            [-12.29, 18.29],
            [23.71, 24.29],
            [29.71, 43],
          ]
    for (const [a, bZ] of spans) b.box(9.45 * side, 2, (a + bZ) / 2, 0.5, 4, bZ - a, ink)

    if (side < 0) {
      b.box(-9.45, 3.21, -20, 0.5, 1.58, 2.4, ink)
      b.box(-9.45, 3.24, 21, 0.5, 1.58, 5.44, ink)
      b.box(-10.66, 1.34, 21, 0.35, 2.66, 5.54, ink)
    }
    b.box(9.02 * side, 0.025, 0, 0.52, 0.047, 86, 0x363c41)
    b.box(8.93 * side, 0.095, 0, 0.21, 0.19, 86, dark)
    b.box(8.96 * side, 3.51, 0, 0.25, 0.18, 86, steel)
    for (let k = -7; k < 7; k++) {
      const z = k * 6 + 3
      // The shelter door occupies one entire bay on the west wall.
      if (side < 0 && z === -21) {
        // One emergency lamp above the doors. The blank wall leaves room
        // for both leaves to slide away when the release circuit is live.
        b.box(-8.79, 3.28, -20, 0.38, 0.138, 2.71, steel)
        b.box(-8.71, 3.19, -20, 0.179, 0.048, 2.55, tube, 0.92)
        continue
      }
      const shop = shopsByBay[side > 0 ? 1 : 0][k + 7]
      const closed = shop !== Tile.Photo && shop !== Tile.Optics && shop !== Tile.Music
      const tint = z > 0 ? 0xe8ddb9 : 0xb6c7ce
      if (shop === null && k % 2 === 0) {
        b.face(axis, 9.13 * side, 1.87, z, 5.98, 3.54, Tile.Marble, 0xad9d89)
        b.box(side * 9.09, 2.56, z, 0.086, 0.19, 5.98, 0x6d553a)
        b.box(side * 9.09, 0.34, z, 0.086, 0.2, 5.98, steel)
        if (z === -9 && side > 0) {
          b.box(side * 8.98, 1.48, z, 0.23, 1.44, 2.28, ink)
          b.face(axis, 8.85 * side, 1.48, z, 2.17, 1.32, Tile.Map, pale, 0.25)
        } else {
          for (const j of [-1, 1]) b.face(axis, 9.1 * side, 1.49, z + j * 1.16, 1.83, 0.91, Tile.Vent)
        }
        continue
      }
      b.box(side * 9.06, 3.01, z, 0.36, 0.91, 5.85, dark)
      if (shop !== null) b.face(axis, 8.864 * side, 3.02, z, 3.56, 0.81, shop, pale, k % 2 ? 0.18 : 0.38)
      else b.face(axis, 8.864 * side, 3.02, z, 4.28, 0.81, Tile.Vent)
      for (const s of [-1, 1]) {
        b.face(axis, 8.861 * side, 3.02, z + s * 2.53, 0.66, 0.73, Tile.Vent)
        b.box(side * 8.92, 1.38, z + s * 2.81, 0.28, 2.48, 0.18, steel)
        b.box(side * 8.74, 1.49, z + s * 2.78, 0.065, 2.21, 0.047, rim)
      }
      b.box(8.9 * side, 2.53, z, 0.3, 0.11, 5.73, rim)
      b.box(side * 8.73, 2.49, z, 0.12, 0.033, 5.54, tint, shop !== null && k % 2 === 0 ? 0.44 : 0)
      b.box(8.86 * side, 1.86, z - 2.99, 0.27, 3.72, 0.21, dark)
      if (shop === null || (closed && k % 2)) {
        // This blind stays down until the kitchen has been decoded.
        const blind = side < 0 && z === 21 ? counters : b
        blind.face(axis, 9.05 * side, 1.33, z, 5.45, 2.39, Tile.Shutter, 0xb1ad99)
        b.box(9 * side, 0.18, z, 0.072, 0.103, 5.44, steel)
      } else if (closed) {
        // A few damaged shutters hang askew above warm backroom light.
        const a = 0.19 + random() * 0.54,
          d = 0.19 + random() * 0.24
        b.face(axis, 9.17 * side, 0.48, z, 5.5, 0.89, Tile.Vent, gold, 0.38)
        b.box(9.118 * side, 0.164, z, 0.072, 0.092, 5.5, gold, 0.48)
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
      } else {
        b.box(9.83 * side, 2, z, 0.23, 4, 5.54, ink)
        backup.face(axis, 9.14 * side, 1.37, z, 5.48, 2.39, shop === Tile.Music ? Tile.Books : Tile.Vent, pale, 0.13)
        for (const dz of [-0.9, 0.9]) backup.box(9 * side, 1.36, z + dz, 0.12, 2.17, 0.08, rim)
        for (const y of [0.24, 2.44]) backup.box(9 * side, y, z, 0.18, 0.1, 5.46, dark)
      }
      if (shop === Tile.Photo || shop === Tile.Shoes) {
        // Projecting light boxes above head height catch the eye end-on.
        b.box(8.06 * side, 3.29, z + 1.68, 1.73, 0.64, 0.18, ink)
        for (const s of [-1, 1])
          b.face(s === 1 ? 'z' : '-z', 8.06 * side, 3.29, z + 1.68 + 0.1 * s, 1.6, 0.55, shop, pale, 0.33)
        b.box(7.2 * side, 3.29, z + 1.68, 0.046, 0.62, 0.21, rim)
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
      b.box(2.46 * s, 3.34, z, 0.121, 0.033, 4.89, z % 9 === 0 ? gold : tube, z % 9 === 0 ? 0.83 : -1.15)
      for (const x of [3.76, 5.13, 6.51, 7.88]) {
        b.face('-y', s * x, 3.667, z, 1.21, 5.84, Tile.Vent, 0x8da2a7)
      }
      if (z % 9 === 0) {
        b.box(s * 5.04, 3.55, z, 0.42, 0.11, 2.35, steel)
        b.box(s * 5.04, 3.477, z, 0.33, 0.047, 2.24, tube, -1.05)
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
  for (const [x, z, art] of [
    [1.21, 24, Tile.Exit],
    [5.76, 0, Tile.Shelter],
  ]) {
    for (const s of [-1, 1]) b.box(x + s * 1.17, 3.41, z, 0.039, 0.62, 0.039, rim)
    b.box(x, 3.03, z, 3.19, 0.7, 0.26, ink)
    b.box(x, 2.704, z, 3.14, 0.035, 0.28, rim)
    b.face('z', x, 3.03, z + 0.134, 3.07, 0.62, art, pale, 0.61)
    b.face('-z', x, 3.03, z - 0.134, 3.07, 0.62, Tile.Back, pale, 0.45)
  }
}

// These kiosks use existing combat cover. All other tall volumes are
// service installations and information boards.
const kiosks = new Map<number, [Tile, Tile]>([
  [2, [Tile.Bookshop, Tile.Books]],
  [4, [Tile.Tailor, Tile.Clothes]],
  [8, [Tile.Cafe, Tile.Shutter]],
  [13, [Tile.Pharmacy, Tile.Glass]],
])

// A dropped receiver, keypad and a lit return slot keep the lure
// identifiable on a slow connection or after a failed GLB transfer.
function phoneBackup(b: Surfaces) {
  b.box(3.52, 1.366, 26.35, 0.103, 2.266, 1.94, dark)
  for (const s of [-1, 1]) b.box(3.23, 1.367, 26.35 + s * 0.926, 0.52, 2.23, 0.113, 0x2b8078)
  b.box(3.23, 2.307, 26.35, 0.52, 0.326, 1.844, 0x186655)
  b.box(3.205, 2.12, 26.35, 0.144, 0.061, 1.557, tube, 1.1)
  b.box(3.279, 1.422, 26.35, 0.356, 1.14, 0.708, rim)
  b.box(3.091, 1.729, 26.45, 0.092, 0.127, 0.32, 0x599c7a, 0.67)
  for (let y = 0; y < 4; y++) {
    for (let i = 0; i < 3; i++) b.box(3.072, 1.493 - y * 0.08, 26.37 + i * 0.08, 0.09, 0.059, 0.063, 0xcbd7da, 0.47)
  }
  b.box(3.08, 1.12, 26.16, 0.09, 0.086, 0.15, 0xcd3125, 0.67)
  b.pipe([3.11, 1.16, 26.016], [3.02, 0.852, 25.815], 0.02, ink)
  b.pipe([3.02, 0.852, 25.815], [3.02, 0.409, 25.783], 0.032, 0xca3920, 0.22)
  for (const h of [0.764, 0.451]) b.pipe([3.09, h, 25.799], [2.96, h, 25.799], 0.081, 0xca3920, 0.42)
}

function furniture(main: Surfaces, fallback: Surfaces, counters: Surfaces, cover: number[][], random: () => number) {
  cover.forEach(([x, z, w, h, d], index) => {
    const b = index === 0 || index === 11 ? fallback : main
    const tall = h >= 3
    const kiosk = kiosks.get(index)
    const hue = [tube, 0x8c7e6d, 0xb9bcb7, 0xffd69d][index % 4]
    b.box(x, 0.101, z, w - 0.1, 0.2, d - 0.1, ink)
    b.box(x, 0.222, z, w, 0.053, d, steel)
    const recess = index === 2 ? 0.64 : index === 4 ? 0.87 : 0
    // A recessed phone opens into the information point. Only its shell
    // moves inward; the four outside corners still match the collision box.
    const inset = index === 1 ? 0.66 : 0
    b.box(x + inset / 2, h * 0.5, z - recess / 2, w - 0.1 - inset, h - 0.16, d - 0.1 - recess, 0x2b3544)
    if (inset) {
      for (const [a, end] of [
        [24.55, 25.4],
        [27.3, 29.45],
      ]) {
        b.box(3.334, h * 0.5, (a + end) / 2, 0.668, h - 0.16, end - a, 0x2b3544)
      }
      b.box(3.334, 3, 26.35, 0.668, 1.04, 1.91, 0x2b3544)
    }
    for (const side of [-1, 1]) {
      const u = x + side * (w * 0.5 - 0.066),
        v = z + side * (d * 0.5 - 0.066)
      for (const end of [-1, 1]) {
        b.box(u, h * 0.5, z + end * (d * 0.5 - 0.066), 0.12, h - 0.16, 0.12, steel)
        b.box(u, h * 0.67, z + end * (d * 0.5 - 0.034), 0.048, h * 0.51, 0.049, rim)
      }
      if (tall) {
        const face = side > 0 ? 'z' : '-z',
          flank = side > 0 ? 'x' : '-x'
        const end = z + side * (d * 0.5 - 0.03)
        const edge = x + side * (w * 0.5 - 0.03)
        if (inset && side < 0) {
          b.face(flank, edge, 1.42, 25.03, 0.76, 2.13, Tile.Marble, 0xb8b8ab)
          b.face(flank, edge, 1.42, 28.32, 2.06, 2.13, Tile.Marble, 0xb8b8ab)
          phoneBackup(counters)
          b.box(3.029, 1.888, 26.45, 0.072, 0.085, 0.399, dark)
          for (let i = 0; i < 3; i++) b.box(2.987, 1.888, 26.332 + i * 0.118, 0.017, 0.04, 0.095, 0x74fff3, 11 + i)
        } else b.face(flank, edge, 1.42, z, d - 0.3, 2.13, kiosk ? Tile.Shutter : Tile.Marble, 0xb8b8ab)
        b.face(flank, edge, 2.89, z, d - 0.38, 0.47, Tile.Vent)
        if (!kiosk) {
          // Information point, fire equipment and refuge wayfinding.
          b.face(face, x, 1.42, end, w - 0.29, 2.14, Tile.Marble, 0x8b948e)
          const offset = end + side * 0.019
          if (index === 1) {
            b.face(face, x, 2.86, end, w - 0.27, 0.62, Tile.Level, pale, 0.37)
            b.face(face, x, 1.62, offset, w - 0.47, 1.15, side > 0 ? Tile.Print : Tile.Map, pale, 0.31)
            b.box(x, 2.29, end, w - 0.28, 0.082, 0.11, steel)
            b.box(x, 2.238, end, w - 0.51, 0.025, 0.11, tube, 0.68)
          } else if (index === 6) {
            b.box(x, 1.24, end - side * 0.025, w - 0.72, 1.86, 0.083, 0x712920)
            for (let j = -1; j <= 1; j++) {
              const cx = x + (j * (w - 0.77)) / 3
              b.box(cx, 1.23, end, (w - 0.85) / 3, 1.74, 0.047, 0x832e21)
              b.box(cx + 0.39, 1.31, end + side * 0.024, 0.046, 0.27, 0.028, rim)
              b.face(face, cx, 0.72, end + 0.026 * side, 0.79, 0.34, Tile.Vent)
            }
            b.face(face, x, 1.59, end + 0.026 * side, 1.26, 0.68, Tile.Warning, pale, 0.21)
            b.box(x, 2.32, end, 0.17, 0.104, 0.093, 0xff4321, 0.83)
            b.face(face, x, 2.89, end, w - 0.45, 0.5, Tile.Vent)
          } else {
            b.face(face, x, 2.87, end, w - 0.42, 0.63, side > 0 ? Tile.Shelter : Tile.Back, pale, 0.48)
            b.face(face, x, 1.46, offset, 2.49, 1.34, Tile.Map, pale, 0.13)
          }
          continue
        }
        const [shop, display] = kiosk
        if (index !== 2 || side < 0) {
          const front = index === 4 && side > 0 ? counters : b
          front.face(face, x, 1.41, end, w - 0.31, 2.06, side > 0 ? display : Tile.Shutter, pale, 0.075)
        }
        b.face(face, x, 2.86, end, w - 0.35, 0.66, shop, pale, 0.33)
        b.box(x, 2.45, v, w - 0.07, 0.07, 0.13, rim)
        b.box(x, 2.4, v, w - 0.16, 0.025, 0.141, hue, side > 0 ? 0.35 : 0)
        if (recess && side > 0) continue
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
          index === 5 ? Tile.Clothes : index === 0 ? Tile.Books : Tile.Vent,
          pale,
          0.16,
        )
        for (let j = -1; j <= 1; j++) b.box(x + w * 0.234 * j, h * 0.5, v, 0.042, h * 0.54, 0.122, copper)
        b.box(x, h * 0.759, v, w - 0.14, 0.027, 0.119, hue)
      }
    }
    if (tall) {
      b.box(x, 0.28, z, w, 0.048, d, rim)
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          b.box(x + s * (w * 0.5 - 0.089), 2.87, z + t * (d * 0.5 - 0.028), 0.113, 0.81, 0.048, steel)
          b.box(x + s * (w * 0.5 - 0.091), 0.84, z + t * (d * 0.5 - 0.031), 0.07, 1.32, 0.039, copper)
          for (const y of [0.43, 1.42, 2.59, 3.12])
            b.box(x + s * (w * 0.5 - 0.091), y, z + t * (d * 0.5 - 0.011), 0.039, 0.037, 0.031, rim)
        }
      }
      b.box(x, 3.26, z, w, 0.153, d, ink)
      b.box(x, 3.37, z, w, 0.046, d, steel)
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
      if (index === 11) {
        const px = x - 0.84
        // A clipboard and unrolled bandages by the shutter.
        b.box(px, h + 0.019, z, 0.51, 0.034, 0.39, 0x704c30)
        b.face('y', px, h + 0.037, z, 0.46, 0.32, Tile.Map)
        b.box(px, h + 0.04, z - 0.16, 0.155, 0.012, 0.042, steel)
        for (let i = 0; i < 4; i++)
          b.pipe([x + 0.46, h + 0.067, z - 0.2 + i * 0.15], [x + 0.87, h + 0.067, z - 0.2 + i * 0.15], 0.067, 0xe3d4bb)
      }
      for (let k = 0; k < index % 5; k++)
        b.face(
          'y',
          x + w * (random() - 0.5) * 0.62,
          h + 0.004 + k * 0.002,
          z + d * (random() - 0.5) * 0.51,
          0.267,
          0.18,
          k % 2 ? Tile.Print : Tile.Map,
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
    for (let k = 0; k < 5; k++) lamp.box(x + (k - 2) * 0.123, 1.03, v, 0.069, 0.127, 0.057, online, 1.88)
    lamp.box(x, 1.746, v, 0.93, 0.035, 0.098, online, 1.72)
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
      if (v < 0)
        b.face(
          'z',
          side * 4.87,
          y,
          v + 0.029,
          side > 0 ? 1.42 : 2.2,
          side > 0 ? 0.8 : 1.18,
          side > 0 ? Tile.Note : Tile.Print,
          pale,
          0.24,
        )
    }
    b.box(side * 2.03, 1.52, -42.977, 0.187, 3.05, 0.25, rim)
    b.box(side * 1.93, 1.53, -42.823, 0.062, 3.06, 0.078, tube, 0.46)
    b.box(side * 2.12, 2.93, -46, 0.3, 5.86, 6.1, steel)
    b.box(side * 1.89, 2.88, -46, 0.046, 1.16, 6, tube, 0.54)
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
  b.face('z', 0, 3.306, -42.836, 3.55, 0.71, Tile.Exit, pale, 0.7)
  b.box(0, 4, -48.92, 4.22, 7.98, 0.178, 0xffe3b8, 1.61)
  for (let i = 0; i < 16; i++) {
    b.box(0, i * 0.18, -43.16 - 0.35 * i, 4, 0.279, 0.351, 0x857d7b)
    b.box(0, i * 0.18 + 0.141, -43.038 - 0.35 * i, 4, 0.018, 0.092, amber, 1)
  }
  return gate
}

function debris(b: Surfaces, random: () => number) {
  for (let i = 0; i < 26; i++) {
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
        k < 7 ? Tile.Metal : i % 2 ? Tile.Print : Tile.Map,
        0.111,
      )
    }
  }
  // Torn conduit drops over closed shutters. Keep it off the glass,
  // where a cable would appear to stop a shot at the wrong depth.
  for (const [side, z] of [
    [-1, -37],
    [1, -27],
    [-1, -10],
    [1, -3],
    [-1, 13],
    [-1, 23.29],
    [1, 33],
  ]) {
    for (let j = 0; j < 2; j++) {
      const drop = 1.78 + Math.sin(z + j * 0.56) * 0.59
      const end = (u: number): V3 => [
        side * (8.71 + 0.15 * Math.exp(-10 * u)),
        3.56 - u * drop,
        z + 0.37 * (1 - Math.exp(-u * 7)) + 0.09 * Math.sin(u * 5 + j) + 0.08 * j,
      ]
      for (let i = 0; i < 8; i++) b.pipe(end(i / 8), end((i + 1) / 8), 0.023, ink)
      b.pipe(end(1), end(1.029), 0.012, copper)
    }
  }
}

export function createMall(scene: T.Scene, cover: number[][], probe: T.Texture | null = null) {
  let seed = 863
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const model = mallMaterials(paintMall(random), [...cover, ...fixtures], random)
  const { surface, uniforms, floor } = model
  const arch = new Surfaces()
  const display = new Surfaces()
  const shelves = new Surfaces()
  shops(arch, display, shelves, random)
  ceiling(arch)
  const spare = new Surfaces()
  furniture(arch, spare, shelves, cover, random)
  dressing(arch, cover)
  debris(arch, random)
  const gate = exit(arch)
  const panels = fixtures.map(([x, z], i) => {
    const { fuse, lamp } = fusePanel(arch, x, z, i)
    return { fuse: fuse.mesh(surface), lamp: lamp.mesh(surface) }
  })
  const left = gate.mesh(surface),
    right = left.clone()
  const group = new T.Group()
  const backup = spare.mesh(surface)
  const rays = mallBeams(uniforms)
  group.add(floor, arch.mesh(surface), left, right, backup, rays)
  const equipment = new T.Group()
  scene.add(equipment)
  bookshop(shelves)
  const books = bookstall(equipment, probe, shelves.mesh(surface), cover[2], uniforms)
  const glass = shopWindows(equipment, probe, display.mesh(surface), uniforms)
  const curtains = new Surfaces()
  wardBackup(curtains)
  const clinic = aidroom(equipment, probe, curtains.mesh(surface), uniforms)
  const rescue = loadModel(equipment, 'dongho-rescue', (unit) => {
    const bed = unit.getObjectByName('AidStretcher'),
      kit = unit.getObjectByName('AidCache')
    if (!bed || !kit) throw Error('Incomplete triage equipment')
    stationFinish(unit, probe)
    bed.position.x = -0.68
    kit.position.x = 1.14
    for (const index of [0, 11]) {
      const [x, z, w, h, d] = cover[index]
      const set = index ? unit.clone() : unit
      set.position.set(x, 0, z)
      set.rotation.y = index ? Math.PI : 0
      set.scale.set(w / 3.5, h / 1.2, d / 1.1)
      equipment.add(set)
    }
    const treatment = bed.clone()
    treatment.position.set(-11.22, 0, -20.55)
    treatment.rotation.y = -Math.PI * 0.5
    equipment.add(treatment)
    backup.visible = false
  })
  for (const p of panels) group.add(p.fuse, p.lamp)
  const ceilingLight = new T.HemisphereLight(0xc1d4dd, 0x554e46, 1.13)
  const rimLight = new T.DirectionalLight(0xc4dadb, 1.38)
  rimLight.position.set(-6, 8, 3)
  const fill = new T.DirectionalLight(0xffd0a6, 0.97)
  const hallKey = fill.color.clone()
  const shelterKey = new T.Color(0xffce99)
  const hallRim = rimLight.color.clone()
  const shelterRim = new T.Color(0x9ae2ef)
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
  // The kitchen shares the airborne dust draw. A point below the ground
  // encodes a steam seed, so a missing counter never leaves vapour in midair.
  for (let i = 0; i < 84; i++) positions[i * 3 + 1] = -(i + 1) / 84
  motes.setAttribute('position', new T.BufferAttribute(positions, 3))
  const particles = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec4 state;
      uniform vec3 eye,direction;
      uniform vec2 bank;
      uniform float frontage;
      varying vec4 tint;
      void main(){
        vec3 p=position;
        if(p.y<0.){
          float t=state.z;
          float rise=fract(-p.y+t*.54);
          float pot=step(0.,p.x);
          float sway=sin(8.*p.z+t*2.+rise*4.);
          p=vec3(-9.35+.38*rise*rise+sway*(.022+.075*rise),
                 1.29+pot*.1+rise*.63,
                 21.45+pot*.53+cos(13.*position.x+rise*4.+t)*(.074+.11*rise));
          vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
          float falloff=1.-smoothstep(.36,.98,rise);
          tint=vec4(mix(vec3(1.,.79,.52),vec3(.78,.86,.95),bank.x),
                    .094*frontage*falloff*smoothstep(0.,.2,rise));
          gl_PointSize=clamp((34.+rise*93.)/max(.29,clip.w),1.,166.);
          gl_Position=clip;
          return;
        }
        p.y=mod(p.y-state.z*.14,3.6);

        p.x+=sin(p.z*4.+state.z*.86)*.16;
        vec3 ray=p-eye;
        float z=length(ray);
        float alignment=dot(normalize(ray),direction);
        float opacity=(.04+(state.x*.64+state.y*.32)*smoothstep(.923,.986,alignment))
          *smoothstep(.33,2.,z)*(1.-smoothstep(3.,13.,z));
        tint=vec4(.82,.99,1.,opacity);
        gl_PointSize=clamp(9./z,1.,4.);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec4 tint;
      void main(){
        float intensity=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(tint.rgb,intensity*tint.a);
        #include <colorspace_fragment>
      }`,
  })
  group.add(ceilingLight, rimLight, fill, new T.Points(motes, particles))
  scene.add(group)
  scene.background = uniforms.mist.value.clone()
  scene.fog = new T.FogExp2(uniforms.mist.value, 0.03)
  let door = 0
  return {
    ready: Promise.all([model.ready, rescue, glass.ready, books.ready, clinic.ready]),
    setReflections: model.setReflections,
    update(m: Mission, dt: number, camera: T.PerspectiveCamera, cinematicSeconds?: number) {
      glass.update(m)
      books.update(m)
      // Mission time keeps the LCD and the sound in step across pauses.
      const elapsed = m.phoneAt < 0 ? -1 : m.time - m.phoneAt
      const bell = elapsed < 4.1 ? elapsed - 3 : elapsed - 4.1
      const glow = T.MathUtils.smoothstep(bell, 0, 0.04) * (1 - T.MathUtils.smoothstep(bell, 0.55, 0.9))
      uniforms.call.value.set(elapsed, glow)
      clinic.update(m, dt)
      uniforms.eye.value.copy(camera.position)
      camera.getWorldDirection(uniforms.direction.value)
      const prelude = m.status === 'playing' && cinematicSeconds !== undefined
      const remaining = prelude ? introSeconds(2) - cinematicSeconds : 0
      const ignite = prelude && remaining < 4.4 ? T.MathUtils.smoothstep(torchOn - remaining, 0, 0.09) : 1
      uniforms.state.value.set(m.flashlight ? ignite : 0, m.flash, m.time - remaining, m.power)
      const bank = uniforms.bank.value
      bank.x = m.power >= 1 ? Math.min(1, bank.x + dt * 1.4) : 0
      bank.y = m.power >= 2 ? Math.min(1, bank.y + dt * 1.4) : 0
      // Overhead fluorescent spill at the threshold. The side light
      // falls back as soon as the party walks away from the doorway.
      const visit = m.rescued
        ? (1 - T.MathUtils.smoothstep(m.evacDistance, 0, 3.5)) *
          (1 - T.MathUtils.smoothstep(Math.hypot(camera.position.x + 8.5, camera.position.z + 20), 2, 5))
        : 0
      ceilingLight.intensity = 1.13 + (bank.x + bank.y) * 0.24 - visit * 0.77
      rimLight.intensity = 1.38 + visit * 1.68
      fill.intensity = 0.97 + visit * 0.99
      fill.color.lerpColors(hallKey, shelterKey, visit)
      fill.position.set(8 - visit * 3.5, 3, -4 + visit * 9)
      rimLight.color.lerpColors(hallRim, shelterRim, visit)
      rimLight.position.set(-6, 8 - visit * 4.3, 3 - visit * 9)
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
      scene.remove(group, equipment)
      releaseModel(equipment)
      rays.material.dispose()
      group.traverse((child) => {
        if (child instanceof T.Mesh && child !== floor && child !== right) child.geometry.dispose()
      })
      motes.dispose()
      particles.dispose()
      model.dispose()
    },
  }
}

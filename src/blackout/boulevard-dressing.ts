import { Tile } from './boulevard-art'
import type { Geometry, Lights } from './boulevard-mesh'

const steel = 0x72808a,
  dark = 0x1b262f,
  rubber = 0x121c26,
  zinc = 0xaebbc3,
  brass = 0xb68e60

// A thin cable or strap in the same batch as the architecture. Argument
// positions follow the curb, all raised fixtures beyond the playable lanes.
function line(
  b: Geometry,
  x: number,
  z: number,
  y: number,
  x1: number,
  z1: number,
  y1: number,
  w: number,
  tint = dark,
) {
  b.quad([x, y, z], [x, y + w, z], [x1, y1 + w, z1], [x1, y1, z1], tint)
  b.quad([x - w * 0.5, y, z], [x + w * 0.5, y, z], [x1 + w * 0.5, y1, z1], [x1 - w * 0.5, y1, z1], tint)
}

export function shopfront(b: Geometry, l: Lights, s: number, z: number, shop: Tile) {
  const cafe = shop === Tile.Coffee
  const hotel = shop === Tile.Hotel
  const pharmacy = shop === Tile.Pharmacy
  const mart = shop === Tile.Mart
  const warm = cafe || hotel || shop === Tile.Chicken
  const plate = hotel ? brass : mart ? 0x337172 : pharmacy ? 0x446558 : cafe ? 0x775441 : 0x653438
  const lamp = warm ? 0xffd499 : 0xc1f3ed
  // Recessed mullions immediately behind the broad strip sign, a canopy
  // with alternating fabric folds, and light pools around the door jambs.
  for (const d of [-1, 1]) {
    for (const u of [1.25, 2.74, 4.1]) {
      b.box(s * 18.155, 2.16, z + d * u, 0.23, 4.02, 0.097, plate)
      b.box(s * 18.026, 2.25, z + d * u, 0.016, 3.63, 0.026, steel)
    }
    b.box(s * 18.028, 0.46, z + d * 2.72, 0.456, 0.64, 2.94, plate)
    b.box(s * 17.768, 0.779, z + d * 2.72, 0.093, 0.076, 2.96, steel)
    b.box(s * 18.106, 3.48, z + d * 2.72, 0.314, 0.087, 2.92, dark)
    if (mart || pharmacy || cafe) {
      for (let j = 0; j < 4; j++) {
        const y = 1.04 + j * 0.418
        b.box(s * 17.877, y, z + d * 2.75, 0.56, 0.048, 2.76, steel)
        b.box(s * 17.61, y - 0.027, z + d * 2.75, 0.035, 0.049, 2.71, plate)
        for (let k = 0; k < 9; k++) {
          const h = 0.19 + 0.096 * ((j + 3 * k) % 3)
          b.box(
            s * 17.87,
            y + h * 0.5 + 0.027,
            z + d * (1.55 + 0.289 * k),
            0.28,
            h,
            0.214,
            cafe ? 0x785239 : [0x98acb6, 0x7a8b93, 0xa35336, 0xa68a56][(j + k * 7) % 4],
          )
        }
      }
      b.box(s * 17.619, 2.863, z + d * 2.75, 0.092, 0.037, 2.6, lamp, true)
      b.box(s * 17.59, 1.76, z + d * 2.75, 0.052, 2.135, 0.039, steel)
    }
    if (hotel || cafe) {
      b.box(s * 17.78, 2.48, z + d * 1.34, 0.349, 1.16, 0.201, dark)
      b.box(s * 17.6, 2.48, z + d * 1.34, 0.072, 1.01, 0.162, lamp, true)
      for (const a of [-1, 1]) b.box(s * 17.67, 2.48 + a * 0.45, z + d * 1.34, 0.244, 0.071, 0.198, brass)
      l.add(17.52 * s, 2.48, z + d * 1.34, 0.92, lamp, 0.21, 1.74)
    }
  }
  const span = hotel ? 2.04 : 1.29
  for (let j = 0; j < 16; j++) {
    const at = z - 3.95 + j * 0.497
    const hue = j % 2 === 1 && cafe ? 0xbe986c : plate
    b.quad(
      [s * 18.09, 4.27, at],
      [s * (18.09 - span), 3.92, at],
      [s * (18.09 - span), 3.92, at + 0.498],
      [s * 18.09, 4.27, at + 0.498],
      hue,
    )
    b.box(s * (18.09 - span), 3.832, at + 0.249, 0.046, 0.19, 0.497, hue)
    if (j % 4 === 0) line(b, 17.98 * s, at, 3.32, (18.09 - span) * s, at, 3.89, 0.059, steel)
  }
  b.box((18.081 - span) * s, 3.741, z, 0.062, 0.043, 7.979, mart ? 0xeb8142 : brass)
  b.box((18.18 - span) * s, 3.713, z, 0.047, 0.045, 6.921, lamp, true)
  l.add((18.12 - span) * s, 3.694, z, 3.91, lamp, 0.142, 0.69)
  // Projecting pharmacy marker and brass hotel entry piers.
  if (pharmacy) {
    const x = 16.82 * s,
      at = z + 3.31
    b.box(x, 5.693, at, 1.67, 1.71, 0.23, dark)
    for (const d of [-1, 1]) {
      b.box(x, 5.693, at + d * 0.139, 0.456, 1.37, 0.071, 0x75ffac, true)
      b.box(x, 5.693, at + d * 0.141, 1.37, 0.456, 0.071, 0x75ffac, true)
      l.add(x, 5.7, at + d * 0.297, 2.12, 0x4aff95, 0.34)
    }
  }
  if (hotel)
    for (const t of [-1, 1]) {
      b.box(s * 16.39, 2.03, z + t * 3.53, 0.392, 3.85, 0.414, dark)
      for (let i = 0; i < 3; i++) b.box(s * 16.176, 2, z + t * 3.53 + i * 0.109 - 0.11, 0.07, 3.61, 0.049, brass)
    }
}

export function streetFixtures(b: Geometry, l: Lights) {
  for (const s of [-1, 1]) {
    // Stranded construction traffic. Paired rain channels and cast grates
    // at the curb alternate with cable joint boxes and utility poles.
    for (let i = -5; i <= 5; i++) {
      const at = i * 11 + 1.54 * s
      b.box(s * 13.71, 0.007, at, 0.401, 0.012, 1.319, rubber)
      for (let k = 0; k < 11; k++) b.box(s * 13.72, 0.016, at + k * 0.114 - 0.57, 0.388, 0.013, 0.043, steel)
      b.box(s * 14.2, 0.171, at, 0.164, 0.049, 1.41, steel)
    }
    for (let i = -3; i <= 3; i++) {
      const at = i * 16 + 6
      b.box(s * 14.74, 1.26, at, 0.518, 0.883, 0.541, metallic(i))
      b.box(s * 14.463, 1.231, at, 0.074, 0.639, 0.453, steel)
      for (let j = 0; j < 6; j++) b.box(s * 14.417, 1.001 + 0.041 * j, at, 0.019, 0.013, 0.317, dark)
      for (const y of [2.17, 3.11, 7.03, 7.81]) b.box(s * 14.78, y, at, 0.199, 0.103, 0.211, zinc)
      line(b, s * 14.78, at, 6.92, s * 12.18, at, 8.11, 0.11, metallic(i))
      // Break up the raised silhouette of the facades with service spans.
      for (let k = 0; k < 6; k++) {
        const h = (t: number) => 8.67 - 0.73 * Math.sin((t * Math.PI) / 6)
        line(b, 16.76 * s, at + (16 * k) / 6, h(k), 16.76 * s, at + (16 * (k + 1)) / 6, h(k + 1), 0.041, dark)
      }
      b.box(s * 17.58, 8.74, at, 1.91, 0.14, 0.129, steel)
      b.box(s * 16.76, 8.76, at, 0.142, 0.283, 0.156, coal)
    }
    for (const z of [8.5, -15.5, -50.5]) {
      const x = 14.66 * s
      b.box(x, 2.704, z, 0.431, 1.056, 0.251, dark)
      b.box(x, 2.704, z + 0.128, 0.361, 0.92, 0.081, coal)
      b.box(x, 2.866, z + 0.183, 0.225, 0.283, 0.054, 0xef3124, true)
      b.box(x, 2.483, z + 0.167, 0.235, 0.264, 0.044, 0x21443c)
      b.box(x, 3.023, z + 0.258, 0.419, 0.049, 0.239, steel)
      l.add(x, 2.84, z + 0.226, 0.573, 0xef3124, 0.282)
    }
    // A knee-high blast screen and emergency storage at the bus stops.
    const at = s > 0 ? 37.31 : 33.89
    for (let j = 0; j < 2; j++) {
      const z = at + 0.86 * j,
        x = 15.89 * s
      b.box(x, 0.723, z, 0.741, 1.159, 0.781, j ? metallic(j) : 0x82543a)
      b.box(x, 1.324, z, 0.831, 0.111, 0.833, steel)
      b.box(x - s * 0.391, 0.754, z, 0.061, 0.87, 0.694, j ? coal : 0x5e372c)
      for (const k of [-1, 1]) b.box(x - s * 0.427, 0.754, z + k * 0.237, 0.056, 1.092, 0.068, steel)
      b.panel(s > 0 ? '-x' : 'x', x - s * 0.455, 0.941, z, 0.406, 0.147, Tile.Warning)
      b.box(x - s * 0.442, 0.644, z, 0.071, 0.098, 0.145, zinc)
    }
  }
}

const coal = 0x25333c
function metallic(i: number) {
  return i % 2 === 0 ? 0x394550 : 0x51565a
}

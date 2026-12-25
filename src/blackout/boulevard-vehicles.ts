import { Tile } from './boulevard-art'
import { Geometry, Lights } from './boulevard-mesh'

const rubber = 0x101722,
  steel = 0x5b6c78,
  white = 0xd6e4ec,
  red = 0xd5222d,
  tail = 0xff2e1f

export function rescue(b: Geometry, l: Lights) {
  // Rear-facing double doors, striped safety skirt and continuous waist rail.
  b.box(0, 0.48, 0, 2.32, 0.42, 6.71, rubber)
  b.taper(0, 0.44, 0, 2.42, 6.76, 0.28, 2.54, 6.85, white)
  b.taper(0, 0.72, 0, 2.54, 6.85, 0.6, 2.56, 6.88, white)
  b.taper(0, 1.32, 0, 2.56, 6.88, 0.94, 2.47, 6.84, white)
  b.taper(0, 2.26, 0, 2.47, 6.84, 0.47, 2.39, 6.77, white)
  b.taper(0, 2.73, 0, 2.39, 6.77, 0.118, 2.13, 6.56, steel)
  b.box(0, 1.09, 0, 2.576, 0.36, 6.905, red)
  b.box(0, 1.32, 0, 2.582, 0.042, 6.91, red)
  b.box(0, 0.61, 0, 2.566, 0.055, 6.91, 0xe1a537)
  b.box(0, 0.43, 0, 2.57, 0.165, 6.992, 0x2c3643)
  b.box(0, 2.62, 0, 2.436, 0.05, 6.812, red)
  b.box(0, 2.85, 1.6, 1.59, 0.23, 1.59, 0x879ca4)
  for (let i = 0; i < 9; i++) b.box(0, 2.87, 2.39 - i * 0.128, 1.35, 0.16, 0.042, rubber)
  b.box(0, 2.865, 0, 1.94, 0.098, 0.44, rubber)
  b.box(0, 2.886, 2.699, 2.18, 0.098, 0.306, rubber)

  b.box(0, 1.695, 3.446, 2.01, 1.973, 0.055, rubber)
  for (const s of [-1, 1]) {
    const x = s * 0.49
    b.box(x, 1.685, 3.471, 0.957, 1.925, 0.02, 0xb9c8d2)
    b.box(x, 1.095, 3.485, 0.945, 0.401, 0.01, red)
    b.box(x, 2.002, 3.485, 0.846, 0.916, 0.012, rubber)
    b.panel('z', x, 2.002, 3.492, 0.79, 0.85, Tile.Cabin)
    b.box(x, 2.002, 3.496, 0.816, 0.022, 0.004, steel)
    for (const y of [0.845, 1.455, 2.48]) {
      b.box(s * 0.987, y, 3.468, 0.081, 0.096, 0.047, steel)
      b.box(s * 0.99, y, 3.495, 0.051, 0.046, 0.004, rubber)
    }
    b.box(s * 0.87, 1.383, 3.485, 0.13, 0.061, 0.018, rubber)
    b.box(s * 1.118, 1.006, 3.455, 0.207, 0.89, 0.035, rubber)
    b.box(s * 1.118, 0.677, 3.476, 0.161, 0.112, 0.015, 0xcdd7d9)
    b.box(s * 1.118, 1.376, 3.476, 0.174, 0.09, 0.016, 0xffa022, true)
    for (let i = 0; i < 7; i++) b.box(s * 1.118, 0.787 + 0.082 * i, 3.476, 0.175, 0.058, 0.021, tail, true)
    l.add(s * 1.118, 1, 3.505, 0.59, tail, 0.96, 0.98)
    b.box(s * 1.073, 2.494, 3.413, 0.173, 0.111, 0.043, tail, true)
    b.box(s * 0.712, 2.977, 2.698, 0.812, 0.124, 0.278, s > 0 ? 0x1d73ff : tail, true)
    b.box(s * 0.712, 2.973, -2.673, 0.792, 0.145, 0.331, s > 0 ? 0x1d73ff : tail, true)
    for (const z of [-2.67, 2.69]) {
      l.add(s * 0.7, 3.055, z, 2.43, s > 0 ? 0x0d61ff : 0xff1108, 1.4, 1.21, s)
      l.add(s * 0.7, 3.026, z, 1.69, s > 0 ? 0x3584ff : 0xff4a11, 1, 0.24, s)
    }
    const face = s === 1 ? 'x' : '-x'
    b.box(1.274 * s, 1.932, 0.07, 0.033, 1.087, 6.273, rubber)
    for (let i = 0; i < 5; i++) {
      const z = -2.459 + i * 1.251
      const occupied = i === (s > 0 ? 3 : 2) ? Tile.Family : i === 1 || (i === 4 && s < 0) ? Tile.Passenger : Tile.Cabin
      b.panel(face, 1.293 * s, 1.945, z, 1.184, 0.96, occupied)
      b.box(1.294 * s, 2.167, z, 0.008, 0.023, 1.2, steel)
      b.box(1.292 * s, 1.383, z, 0.012, 0.041, 0.171, rubber)
    }
    b.panel(face, 1.296 * s, 1.092, 0.012, 3.21, 0.346, Tile.Emergency)
    for (const z of [-2.195, 2.186]) {
      b.box(s * 1.273, 0.546, z, 0.021, 0.527, 0.915, rubber)
      b.box(s * 1.289, 0.77, z + 0.681, 0.011, 0.067, 0.19, 0xfba33e, true)
    }
    b.box(1.265 * s, 0.56, 0, 0.062, 0.19, 2.89, rubber)
    b.box(1.286 * s, 0.528, 0, 0.027, 0.028, 2.72, steel)
    b.box(0.941 * s, 0.843, -3.444, 0.507, 0.218, 0.064, 0xdeffff, true)
    b.box(0.941 * s, 0.704, -3.45, 0.498, 0.047, 0.054, 0xf8ae4e, true)
    l.add(0.94 * s, 0.85, -3.51, 2.33, 0xbcfaff, 0.86, 1.55)
    b.box(s * 1.223, 1.712, -3.414, 0.134, 0.349, 0.135, steel)
  }
  b.box(0, 1.092, 3.492, 1.62, 0.554, 0.012, white)
  b.panel('z', 0, 1.095, 3.499, 1.567, 0.553, Tile.Rescue)
  b.panel('z', 0, 0.674, 3.488, 0.628, 0.144, Tile.Plate)
  // Rear maintenance steps and dark sill rubber.
  for (const x of [-0.67, 0.67]) {
    b.box(x, 0.345, 3.437, 0.406, 0.039, 0.106, steel)
    b.box(x, 1.506, 3.48, 0.298, 0.051, 0.027, rubber)
    b.box(x, 1.506, 3.496, 0.234, 0.023, 0.003, steel)
  }
  b.box(0, 2.204, 3.496, 1.426, 0.309, 0.006, rubber)
  b.panel('z', 0, 2.206, 3.5, 1.397, 0.305, Tile.Back)
  b.box(0, 2.601, 3.487, 0.736, 0.046, 0.017, tail, true)
  l.add(0, 2.601, 3.51, 0.94, tail, 0.72, 0.27)
  b.panel('z', 0, 0.455, 3.498, 1.747, 0.126, Tile.Warning)
  b.box(0, 1.981, -3.425, 2.269, 1.072, 0.061, rubber)
  b.panel('-z', 0, 1.982, -3.457, 2.19, 1.015, Tile.Cabin)
  b.box(0, 0.836, -3.448, 1.306, 0.478, 0.063, rubber)
  for (let i = 0; i < 6; i++) b.box(0, 0.67 + 0.066 * i, -3.481, 1.185, 0.023, 0.012, steel)
  b.panel('-z', 0, 1.268, -3.464, 0.9, 0.262, Tile.Rescue)
  b.panel('-z', 0, 0.568, -3.488, 0.602, 0.152, Tile.Plate)
}

export function sedan(
  b: Geometry,
  l: Lights,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  paint: number,
  lit: boolean,
  direction: number,
) {
  const first = b.vertexCount
  const u = w / 2,
    v = d / 2
  b.box(x, 0.317, z, w - 0.14, 0.234, d - 0.2, rubber)
  b.taper(x, 0.273, z, w - 0.13, d - 0.14, 0.245, w, d, paint)
  b.taper(x, 0.518, z, w, d, 0.342, w - 0.056, d - 0.083, paint)
  b.taper(x, 0.86, z, w - 0.056, d - 0.083, 0.102, w - 0.156, d - 0.194, paint)
  b.taper(x, 0.962, z + 0.12, w - 0.17, d * 0.707, h - 1.032, w - 0.474, d * 0.419, 0xd4e6f1, 0.115, true)
  b.taper(x, h - 0.07, z + 0.235, w - 0.469, d * 0.42, 0.071, w - 0.653, d * 0.354, paint)
  if (paint === 0xe6d67c) {
    b.box(x, h + 0.035, z - 0.17, 0.62, 0.065, 0.251, rubber)
    b.taper(x, h + 0.063, z - 0.17, 0.53, 0.202, 0.147, 0.413, 0.14, 0xd6bd68)
  }
  b.box(x, 0.697, z + v - 0.009, w - 0.32, 0.022, 0.025, steel)
  b.box(x, 0.841, z + v - 0.036, w - 0.132, 0.037, 0.042, 0x1b2228)
  b.box(x, 0.728, z + v - 0.007, 0.092, 0.061, 0.021, 0x839797)
  b.box(x, 0.566, z + v - 0.006, 0.621, 0.21, 0.029, rubber)
  b.box(x, 0.963, z + d * 0.365, w - 0.29, 0.033, 0.14, rubber)
  b.box(x, 0.992, z + d * 0.367, 0.446, 0.041, 0.087, lit ? tail : 0x5b1125)
  for (const t of [-1, 1]) {
    const lo = z + 0.12 + t * d * 0.3535,
      hi = z + 0.235 + t * d * 0.2095
    for (const s of [-1, 1]) {
      b.quad(
        [x + s * (u - 0.084), 0.963, lo + 0.005 * t],
        [x + s * (u - 0.19), 0.963, lo + 0.005 * t],
        [x + s * (u - 0.31), h - 0.068, hi + 0.006 * t],
        [x + s * (u - 0.23), h - 0.068, hi + 0.006 * t],
        paint,
      )
    }
  }
  for (const s of [-1, 1]) {
    // Sloped quarter windows with trim, door seams and hub hardware.
    const a = x + (u - 0.081) * s,
      c = x + (u - 0.23) * s
    const low = z + 0.12,
      high = z + 0.235
    b.quad(
      [a, 0.976, low + d * 0.317 * s],
      [a, 0.976, low - d * 0.319 * s],
      [c, h - 0.085, high - d * 0.199 * s],
      [c, h - 0.085, high + d * 0.199 * s],
      0xbdd5e2,
      Tile.Cabin,
      0.79,
    )
    b.quad([a, 0.97, z + 0.25], [a, 0.97, z + 0.16], [c, h - 0.072, z + 0.13], [c, h - 0.072, z + 0.234], rubber)
    b.box(x + s * (u - 0.072), 0.958, z + 0.094, 0.571 * 0.02, 0.026, d * 0.66, steel)
    b.box(x + s * (u - 0.021), 0.839, z + 0.15, 0.023, 0.019, d * 0.794, steel)
    b.box(x + s * (u - 0.019), 0.923, z - 0.846, 0.092, 0.114, 0.218, rubber)
    b.box(x + s * (u - 0.027), 0.987, z - 0.838, 0.11, 0.044, 0.219, paint)
    for (const j of [-1, 1]) {
      const pz = z + j * d * 0.308
      b.box(x + s * (u - 0.046), 0.469, pz, 0.05, 0.49, 0.81, rubber)
      b.wheel(x + s * (u - 0.044), 0.361, pz, s)
      b.box(x + s * (u - 0.003), 0.75, z + 0.439 + j * 0.548, 0.016, 0.041, 0.194, steel)
    }
    b.box(x + s * (u - 0.36), 0.746, z + v - 0.017, 0.613, 0.146, 0.048, 0x38101a)
    for (let j = 0; j < 5; j++)
      b.box(x + s * (u - 0.174 - j * 0.092), 0.749, z + v + 0.01, 0.076, 0.099, 0.014, lit ? tail : 0x831e27, true)
    b.box(x + s * (u - 0.36), 0.755, z - v + 0.016, 0.554, 0.124, 0.054, lit ? white : 0x516875, true)
    b.box(x + s * (u - 0.36), 0.615, z - v + 0.012, 0.44, 0.041, 0.029, 0xb55e1e)
    if (lit) {
      l.add(x + s * (u - 0.36), 0.747, z - direction * (v + 0.021), 0.814, tail, 0.66, 0.455)
      l.add(x + s * (u - 0.36), 0.753, z + direction * (v + 0.042), 1.256, 0xceebff, 0.64, 0.746)
    }
    b.panel(s === 1 ? 'z' : '-z', x, 0.533, z + s * (v + 0.013), 0.527, 0.117, Tile.Metal, 0xadbdc6)
  }
  b.box(x, 0.684, z - v + 0.017, 0.723, 0.25, 0.042, rubber)
  for (let i = 0; i < 4; i++) b.box(x, 0.614 + 0.045 * i, z - v - 0.006, 0.64, 0.016, 0.009, steel)
  b.box(x, 0.401, z + v - 0.014, w - 0.24, 0.082, 0.06, rubber)
  if (direction > 0) b.turnAround(first, x, z)
}

export function barricade(b: Geometry, x: number, z: number, w: number, h: number, d: number) {
  b.taper(x, 0, z, w, d, 0.17, w, d, 0x778187)
  b.taper(x, 0.17, z, w, d, h * 0.3, w - 0.09, d * 0.432, 0x8d8b82)
  b.taper(x, 0.17 + h * 0.3, z, w - 0.09, d * 0.432, h * 0.7 - 0.17, w - 0.119, d * 0.362, 0x989b96)
  for (const s of [-1, 1]) {
    b.box(x + s * w * 0.362, h + 0.045, z, 0.123, 0.09, 0.136, 0xff6b1b)
    b.panel(s > 0 ? 'z' : '-z', x, h * 0.767, z + d * 0.213 * s, w - 0.18, h * 0.326, Tile.Warning)
    for (let i = 0; i < 4; i++)
      b.box(x - w * 0.351 + i * w * 0.233, 0.109, z + s * d * 0.497, 0.17, 0.121, 0.026, rubber)
  }
}

import { loadingBay } from './boarding'
import { dispatch } from './hall-dispatch'
import { interlock } from './hall-interlock'
import { rescueCrew } from './hall-crew'
import * as T from 'three'
import { Batch, lamps, sequence } from './bridge-mesh'
import { hallSigns, skyline } from './hall-art'
import { hallLighting } from './hall-lighting'
import { introSeconds } from './story'
import type { Mission } from './mission'

const iron = 0x29323a,
  steel = 0x78838b,
  nickel = 0xb5b9b5,
  chalk = 0xd5d1c1
const black = 0x121a22,
  yellow = 0xe4a047,
  brick = 0xa7633f,
  white = 0xffffff
const sides = [-1, 1]

// The old platform roof remains above two new glazed galleries. Its rib
// spacing lines up with the three pairs of structural columns on the floor.
function canopy(b: Batch, lit: Batch, random: () => number) {
  const arc = (x: number) => 11.8 - 0.052 * x * x
  for (const z of [-25, -21, -14, -7, 0, 7, 14, 21, 25]) {
    for (let i = -8; i < 8; i++) {
      const a = arc(i),
        c = arc(i + 1)
      b.beam([i, a, z], [i + 1, c, z], 0.22, 0.26, steel)
      b.beam([i, a - 0.81, z], [i + 1, c - 0.81, z], 0.14, 0.21, iron)
      b.beam([i, a - (i % 2 ? 0.81 : 0), z], [i + 1, c - (i % 2 ? 0 : 0.81), z], 0.097, 0.11, steel)
      if (z === 0) {
        b.box(i, a + 0.07, 0, 0.075, 0.13, 50, iron)
        // Smoked glass above the central nave, laid in narrow curved bays.
        b.beam([i, a + 0.12, 0], [i + 1, c + 0.12, 0], 0.025, 50, i % 3 === 0 ? 0x263848 : 0x344960)
      }
      if (Math.abs(z) === 25) b.box(i, (8 + a) / 2, z, 0.094, a - 8, 0.13, steel)
    }
  }
  for (const side of sides) {
    b.box(side * 10.09, 4.42, 0, 4.78, 0.47, 50, steel)
    b.box(side * 7.52, 4.63, 0, 0.38, 0.97, 50, iron)
    b.box(side * 7.43, 4.96, 0, 0.23, 0.16, 50, steel)
    b.box(side * 7.43, 4.23, 0, 0.23, 0.079, 50, brick)
    b.box(side * 7.71, 5.84, 0, 0.074, 0.075, 50, nickel)
    b.box(side * 7.71, 5.52, 0, 0.04, 0.051, 50, steel)
    b.box(side * 10.25, 7.96, 0, 4.51, 0.15, 50, black)
    b.box(side * 8, 7.57, 0, 0.54, 0.94, 50, iron)
    b.box(side * 12.33, 0.32, 0, 0.28, 0.64, 50, iron)
    b.box(side * 12.32, 0.67, 0, 0.44, 0.07, 50, steel)
    for (const y of [2.66, 4.17, 5.83, 7.84]) b.box(side * 12.36, y, 0, 0.13, 0.12, 50, black)
    for (let z = -25; z <= 25; z += 1.56) {
      b.box(side * 12.36, 4, z, 0.24, 8, 0.085, iron)
      b.box(side * 7.71, 5.37, z, 0.065, 0.95, 0.068, steel)
      if (z < 22) b.box(side * 8, 6.21, z, 0.09, 2.82, 0.07, brick)
    }
    for (const z of [-21, -14, -7, 0, 7, 14, 21]) {
      b.beam([side * 8, 5, z], [side * 6.62, 8.38, z], 0.31, 0.33, steel)
      b.beam([side * 8, 5, z], [side * 9.79, 7.96, z], 0.23, 0.23, iron)
      b.box(side * 8, 6.33, z, 0.48, 2.94, 0.65, steel)
      b.box(side * 9.97, 4.04, z, 4.54, 0.31, 0.42, iron)
      b.box(side * 8, 7.22, z, 0.65, 0.38, 0.79, iron)
    }
    for (let i = 0; i < 9; i++) b.box(side * (8.46 + i * 0.32), 4.09, 0, 0.092, 0.15, 50, 0x8a7965)
    for (const z of [-23, -18, -10, -4, 4, 10, 18, 23]) {
      b.box(side * 9.47, 3.87, z, 0.52, 0.16, 3.21, steel)
      const color = random() > 0.27 ? 0xffc183 : 0xc2eaff
      lit.box(side * 9.47, 3.774, z, 0.36, 0.049, 2.99, color)
      b.box(side * 6.45, 7.82, z, 0.59, 0.27, 0.59, steel)
      b.box(side * 6.45, 8.84, z, 0.08, 1.84, 0.08, iron)
      if (random() > 0.33) lit.box(side * 6.45, 7.66, z, 0.45, 0.071, 0.45, 0xd6eeff)
    }
    // Transfer signs on the south and north aprons.
    b.box(side * 5.22, 3.32, side * 13.87, 3.68, 0.96, 0.21, black)
    for (const x of [4.13, 6.51]) {
      const y = arc(x) - 0.81
      b.box(side * x, (y + 3.74) / 2, side * 13.88, 0.04, y - 3.7, 0.04, steel)
    }
    b.box(-side * 6.78, 3.43, -14, 0.19, 0.83, 3.24, black)
    for (const z of [-15.24, -12.76]) b.box(-side * 6.81, 6.63, z, 0.035, 5.75, 0.035, steel)
  }
}

function portal(b: Batch, lit: Batch) {
  for (const end of sides) {
    const z = end * 25
    b.box(0, 4.07, z, 25, 1.76, 0.38, 0x52606a)
    b.box(0, 3.73, z - end * 0.45, 6.18, 1.51, 0.56, iron)
    b.box(0, 6.3, z, 7.02, 3.59, 0.76, black)
    for (let i = -12; i <= 12; i += 2) b.box(i, 6.25, z, 0.104, 4, 0.24, steel)
    b.box(0, 7.98, z, 25, 0.16, 0.37, iron)
    for (const side of sides) {
      const x = side * 7.49
      b.box(x, 1.63, z, 9.95, 3.26, end < 0 ? 0.18 : 0.39, steel)
      b.box(x, 0.15, z - end * 0.24, 9.95, 0.31, 0.16, black)
      b.box(x, 2.82, z - end * 0.24, 9.95, 0.21, 0.16, brick)
      b.box(side * 2.52, 1.62, z - end * 0.31, 0.55, 3.24, 0.18, iron)
      b.box(side * 8.53, 1.52, z - end * 0.28, 3.74, 2.69, 0.21, black)
      for (let i = 0; i < 19; i++) b.box(side * 8.53, 0.29 + i * 0.124, z - end * 0.41, 3.62, 0.064, 0.09, steel)
      for (let i = 0; i < 8; i++) b.box(side * (3 + i * 1.26), 1.6, z - end * (end < 0 ? 0.098 : 0.21), 0.019, 3.2, 0.035, iron)
      if (end === 1) lit.box(side * 2.17, 1.51, z - 0.44, 0.051, 2.95, 0.048, 0xff642e)
      lit.box(side * 5.43, 3.03, z - end * 0.37, 4.12, 0.039, 0.1, end === 1 ? 0xd47535 : 0x81eece)
    }
  }
  // The lower concourse shutter behind spawn is jammed shut.
  b.box(0, 1.59, 25.17, 5.13, 3.24, 0.17, iron)
  for (let i = 0; i < 23; i++) b.box(0, 0.12 + i * 0.135, 25, 5.12, 0.045, 0.19, steel)
  b.box(0, 1.76, 24.88, 5.15, 0.13, 0.11, yellow)
  b.box(0, 3.03, -24.56, 4.49, 0.15, 0.28, steel)
  lit.box(0, 2.924, -24.53, 4.29, 0.068, 0.19, 0xffe4b4)
}

function boardingBay(b: Batch, lit: Batch) {
  // Match the rear loading doors, red belt and roof beacons of bus 07 in
  // the street chapter. Here its cabin is open for boarding.
  b.box(0, -0.09, -31, 15, 0.18, 12, steel)
  b.box(0, 3.61, -31, 15, 0.31, 12, iron)
  b.box(0, 1.86, -37, 15, 3.72, 0.22, black)
  for (const side of sides) {
    b.box(side * 6.3, 1.72, -31, 0.48, 3.48, 12, iron)
    for (const z of [-26, -29, -32, -35]) {
      b.box(side * 6.03, 1.74, z, 0.18, 3.48, 0.38, steel)
      lit.box(side * 5.89, 2.12, z, 0.13, 1.51, 0.11, 0xbaddec)
    }
    lit.box(side * 1.97, 3.4, -29, 0.15, 0.073, 6, 0xffcd8a)
  }
}

function openCoach(b: Batch, lit: Batch) {
  b.box(0, 2.76, -33.4, 2.43, 0.17, 6.76, chalk)
  b.box(0, 0.47, -33.405, 2.49, 0.24, 6.75, iron)
  for (const side of sides) {
    b.box(side * 1.2, 1.58, -33.44, 0.13, 2.18, 6.86, chalk)
    b.box(side * 1.27, 1.08, -33.44, 0.08, 0.37, 6.86, 0xd5222d)
    b.box(side * 1.26, 1.97, -33.44, 0.11, 1.12, 6.38, black)
    b.box(side * 1.29, 2.17, -33.44, 0.11, 0.05, 6.38, steel)
    b.box(side * 0.51, 2.68, -33.64, 0.13, 0.09, 5.68, iron)
    lit.box(side * 0.51, 2.61, -33.64, 0.11, 0.051, 5.54, 0xffdbaa)
    for (const z of [-31.19, -32.44, -33.69, -34.94, -36.19]) {
      b.box(side * 1.31, 1.97, z, 0.09, 1.22, 0.087, steel)
      b.box(side * 0.94, 1.02, z, 0.47, 0.168, 1.16, iron, 0, true)
      b.box(side * 0.985, 0.75, z, 0.35, 0.37, 1.24, black)
      b.box(side * 1.08, 1.32, z, 0.11, 0.68, 1.12, 0x315063, 0, true)
      b.box(side * 0.89, 2.06, z, 0.036, 1.19, 0.04, yellow)
    }
    for (const z of [-31.21, -35.5]) {
      b.part(new T.CylinderGeometry(0.447, 0.447, 0.22, 20), black, side * 1.15, 0.45, z, [0, 0, Math.PI / 2])
      b.part(new T.CylinderGeometry(0.22, 0.22, 0.23, 14), steel, side * 1.17, 0.45, z, [0, 0, Math.PI / 2])
    }
    b.box(side * 1.116, 1.55, -29.96, 0.279, 2.39, 0.19, chalk)
    b.box(side * 1.116, 1.04, -29.84, 0.24, 0.91, 0.079, iron)
    for (let i = 0; i < 7; i++) lit.box(side * 1.116, 0.731 + 0.09 * i, -29.79, 0.183, 0.061, 0.032, 0xff4636)
    b.box(side * 0.71, 2.86, -30.38, 0.91, 0.12, 0.41, black)
    lit.box(side * 0.71, 2.983, -30.38, 0.8, 0.135, 0.283, side > 0 ? 0x366eff : 0xf72f16)
    b.box(side * 1.76, 1.62, -29.93, 0.96, 2.07, 0.097, chalk)
    b.box(side * 1.76, 1.08, -29.87, 0.94, 0.41, 0.039, 0xb61f2c)
    b.box(side * 1.76, 2.07, -29.87, 0.84, 0.87, 0.052, black)
    b.box(side * 1.76, 2.07, -29.84, 0.77, 0.803, 0.023, 0x34455a)
    b.box(side * 1.76, 2.15, -29.82, 0.77, 0.031, 0.019, steel)
    b.box(side * 1.35, 1.42, -29.82, 0.089, 0.048, 0.061, black)
    for (const y of [0.78, 1.5, 2.51]) b.box(side * 1.25, y, -29.82, 0.11, 0.09, 0.036, steel)
  }
  b.box(0, 2.66, -29.967, 1.95, 0.22, 0.083, black)
  lit.box(0, 2.54, -29.93, 1.86, 0.048, 0.093, 0xffebd1)
  // Match the GLB and the foot solver even if the coach fails to load.
  // Rotate around the contact plane, not the centre of the deck.
  const length = Math.hypot(1.63, 0.59)
  const slope = Math.atan2(0.59, 1.63)
  const deck = new T.BoxGeometry(1.71, 0.072, length).translate(0, -0.037, 0)
  b.part(deck, iron, 0, 0.295, -29.215, [slope, 0, 0])
  for (const side of sides)
    b.part(new T.BoxGeometry(0.055, 0.083, length), yellow, 0.81 * side, 0.262, -29.215, [slope, 0, 0])
  for (let i = 0; i < 13; i++) {
    const rib = new T.BoxGeometry(1.54, 0.014, 0.025).translate(0, -0.007, length * (6 - i) / 13)
    b.part(rib, steel, 0, 0.295, -29.215, [slope, 0, 0])
  }
}

function furniture(b: Batch, lit: Batch, cover: number[][], random: () => number, scraps = true) {
  for (const [x, z, w, h, d] of cover) {
    if (h > 5) {
      b.box(x, 4, z, w - 0.09, 8, d - 0.09, 0xa29d90)
      b.box(x, 0.24, z, w, 0.48, d, iron)
      b.box(x, 0.48, z, w, 0.057, d, nickel)
      b.box(x, 2.32, z, w, 1, d, iron)
      b.box(x, 1.87, z, w + 0.02, 0.06, d + 0.02, brick)
      b.box(x, 3.93, z, w + 0.09, 0.38, d + 0.09, steel)
      for (const s of sides) {
        b.box(x + s * 0.887, 2.25, z, 0.08, 1.22, 0.37, black)
        lit.box(x + s * 0.931, 2.25, z, 0.025, 1.031, 0.21, 0xfed6a4)
        for (let i = 0; i < 5; i++) b.box(x - 0.64 + i * 0.32, 1.16, z + s * 0.86, 0.017, 1.34, 0.019, steel)
        for (let i = 0; i < 5; i++) b.box(x + s * 0.86, 1.16, z - 0.64 + i * 0.32, 0.019, 1.34, 0.017, steel)
      }
    } else if (w > 3.55) {
      // Islands of disused ticket readers with sliding waist-high gates.
      b.box(x, 0.054, z, w, 0.1, d, iron)
      for (let i = -1; i <= 1; i++) {
        const cx = x + i * 1.56
        b.box(cx, 0.54, z, 0.43, 0.88, d - 0.12, steel)
        b.box(cx, 1.04, z, 0.49, 0.24, d, iron, 0, true)
        b.box(cx, 1.179, z + 0.35, 0.32, 0.048, 0.34, black)
        lit.box(cx, 1.209, z + 0.35, 0.19, 0.014, 0.14, 0xb38a42)
        for (const side of sides) {
          b.box(cx, 0.69, z + side * 0.54, 0.32, 0.57, 0.052, iron)
          lit.box(cx, 0.86, z + side * 0.57, 0.15, 0.04, 0.011, 0xff4a27)
          b.box(cx, 0.29, z + side * 0.54, 0.37, 0.22, 0.08, nickel)
        }
      }
      for (const side of sides) {
        b.box(x + side * 0.78, 0.696, z, 1.13, 0.62, 0.16, brick)
        b.box(x + side * 0.78, 0.94, z, 1.12, 0.051, 0.19, yellow)
        for (let i = -3; i <= 3; i++) b.box(x + side * 0.78 + i * 0.134, 0.64, z, 0.032, 0.42, 0.19, iron)
      }
    } else {
      // A temporary quarantine barrier and wheeled equipment cabinets.
      b.box(x, h / 2, z, w - 0.07, h - 0.09, d - 0.06, x === 0 ? chalk : 0x566767, 0, true)
      b.box(x, h - 0.06, z, w, 0.12, d, steel)
      b.box(x, 0.13, z, w, 0.22, d, iron)
      for (const side of sides) {
        const face = z + side * d * 0.5
        b.box(x, h - 0.19, face, w, 0.081, 0.035, black)
        b.box(x, 0.29, face, w, 0.079, 0.032, steel)
        for (const s of sides) {
          b.box(x + s * (w / 2 - 0.09), h * 0.53, z, 0.15, h - 0.03, d + 0.03, iron)
          lit.box(x + s * (w / 2 - 0.21), h - 0.19, face + side * 0.027, 0.16, 0.033, 0.022, 0xffad5b)
        }
        if (x !== 0) for (let i = 0; i < 11; i++) b.box(x, 0.42 + i * 0.05, face, 1.23, 0.024, 0.024, iron)
      }
    }
  }
  if (!scraps) return
  for (let i = 0; i < 72; i++) {
    const x = random() * 21 - 10.5,
      z = random() * 46 - 23
    const scrap = new T.PlaneGeometry(0.158 + random() * 0.09, 0.231 + random() * 0.11)
    b.part(scrap, random() < 0.4 ? nickel : chalk, x, 0.005 + i * 0.00005, z, [-Math.PI / 2, 0, random() * 6])
  }
}

function security(b: Batch, lit: Batch) {
  // Emergency release console, with recessed display, pushbutton, speaker
  // grille, and two cables returning to the floor duct.
  b.box(-3, 0.06, 1.5, 0.92, 0.12, 0.62, iron)
  b.box(-3, 0.601, 1.5, 0.65, 1.07, 0.36, steel)
  b.box(-3, 1.33, 1.5, 0.91, 0.93, 0.46, yellow, 0, true)
  b.box(-3, 1.27, 1.728, 0.78, 0.52, 0.053, black)
  b.box(-3, 1.008, 1.78, 0.79, 0.122, 0.086, iron)
  b.box(-3.22, 1.012, 1.84, 0.242, 0.069, 0.063, 0xe6351c)
  for (let i = 0; i < 6; i++) b.box(-3, 0.31 + i * 0.057, 1.684, 0.41, 0.026, 0.037, iron)
  for (const side of sides) {
    b.box(-3 + side * 0.33, 0.5, 1.38, 0.063, 0.92, 0.06, black)
    lit.box(-3 + side * 0.408, 1.28, 1.738, 0.027, 0.42, 0.02, 0xffc94d)
  }
  // Overhead scanner on the main truss, with a mirrored status board.
  b.box(0, 3.26, 0, 3.71, 0.95, 1.07, iron)
  b.box(0, 3.25, 0, 3.22, 0.75, 1.15, black)
  b.box(0, 2.84, 0, 4.18, 0.32, 1.31, steel)
  b.box(0, 2.66, 0, 3.84, 0.17, 1.08, iron)
  b.box(0, 2.56, 0, 3.44, 0.12, 0.35, black)
  for (const side of sides) {
    const x = side * 1.86
    b.box(x, 3.37, 0, 0.28, 0.91, 1.03, 0xbb7435)
    for (let i = 0; i < 8; i++) b.box(x, 3.12 + i * 0.066, side * 0.527, 0.169, 0.028, 0.061, black)
    for (let i = 0; i < 5; i++) b.box(-1.35 + i * 0.675, 2.794, side * 0.662, 0.53, 0.056, 0.054, iron)
  }
}

export function createHall(scene: T.Scene, cover: number[][], probe: T.Texture | null) {
  const random = sequence(230847)
  const model = hallLighting(cover)
  const { surface, uniforms } = model
  const b = new Batch(),
    lit = new Batch()
  canopy(b, lit, random)
  portal(b, lit)
  boardingBay(b, lit)
  const vehicle = new Batch(), lenses = new Batch()
  openCoach(vehicle, lenses)
  const bay = loadingBay(scene, probe, [vehicle.mesh(surface), lenses.mesh(lamps(1.62))])
  furniture(
    b,
    lit,
    cover.filter(([x]) => x !== 0),
    random,
  )
  const securityBody = new Batch(),
    securityLit = new Batch()
  security(securityBody, securityLit)
  furniture(
    securityBody,
    securityLit,
    cover.filter(([x]) => x === 0),
    random,
    false,
  )
  const fallback = [securityBody.mesh(surface), securityLit.mesh(lamps(1.54))]
  scene.add(...fallback)
  const lock = interlock(scene, probe, fallback, bay.registerTrim)
  for (const side of sides) {
    const x = 1.86 * side
    b.box(x, 7.18, 0, 0.109, 7.64, 0.122, steel)
    b.box(x, 4.35, 0, 0.19, 1.23, 0.24, black)
    b.beam([x, 4.18, 0], [x * 2.42, 9.97, 0], 0.044, 0.051, iron)
    for (const d of [-1, 1]) {
      b.beam([x, 4.25, d * 0.12], [x, 10.65, d * 3.47], 0.027, 0.027, nickel)
      b.box(x, 4.71, d * 0.11, 0.31, 0.18, 0.24, steel)
    }
  }
  scene.background = uniforms.mist.value
  scene.fog = new T.FogExp2(uniforms.mist.value, 0.023)
  scene.add(model.floor, b.mesh(surface), lit.mesh(lamps(1.62)))
  const signs = hallSigns(scene)
  const weather = skyline(scene, random)
  const staff = rescueCrew(scene, probe)
  const cabin = new T.HemisphereLight(0xcce3ff, 0x805445, 0.74)
  const key = new T.DirectionalLight(0xffdab4, 1.94)
  key.position.set(-4, 4, 3)
  const rim = new T.DirectionalLight(0xb4e1ff, 2.38)
  rim.position.set(2.7, 2, -4.6)
  scene.add(rim)
  const spill = new T.PointLight(0xe45520, 13, 6)
  spill.position.set(-0.5, 2.41, -1.03)
  scene.add(cabin, key, spill)

  const gate = new Batch()
  gate.box(0, 1.5, 0, 2.19, 3, 0.16, iron)
  gate.box(0, 1.75, 0.08, 2.04, 2.19, 0.088, 0x435c68)
  // Match the openings, kick plate and warning bands on the two steel
  // doors while the transfer post streams in. Mirror only the proxy.
  gate.box(0, 0.58, 0.132, 1.9, 0.83, 0.04, steel)
  gate.box(0.45, 1.785, 0.132, 0.675, 1.04, 0.024, black)
  gate.box(-0.452, 1.769, 0.132, 1.04, 1.035, 0.035, iron)
  for (let i = 0; i < 5; i++) gate.box(-0.452, 1.479 + 0.143 * i, 0.156, 0.72, 0.026, 0.02, steel)
  for (const y of [1.145, 2.377]) gate.box(0, y, 0.134, 2.02, 0.147, 0.05, yellow)
  for (const y of [1.402, 1.621, 1.97, 2.162]) gate.box(0.45, y, 0.164, 0.58, 0.017, 0.018, black)
  gate.box(0.895, 1.785, 0.185, 0.038, 0.52, 0.055, nickel)
  const left = new T.Group().add(gate.mesh(surface)),
    right = left.clone()
  right.children[0].scale.x = -1
  scene.add(left, right)
  const alarm = new Batch()
  for (const side of sides) {
    alarm.box(side * 2.17, 1.51, -24.56, 0.051, 2.95, 0.048, white)
    alarm.box(0, 2.602, side * 0.42, 3.27, 0.08, 0.096, white)
    alarm.box(0, 2.692, side * 0.68, 3.94, 0.034, 0.04, white)
    alarm.box(side * 1.77, 2.58, 0, 0.27, 0.07, 1.03, white)
  }
  const light = lamps()
  const post = dispatch(scene, probe, left, right, light)
  scene.add(alarm.mesh(light))
  const integrity = new T.Mesh(new T.BoxGeometry(3.27, 0.049, 1.389), new T.MeshBasicMaterial())
  integrity.position.y = 2.795
  scene.add(integrity)
  const curtain = new T.Mesh(
    new T.CylinderGeometry(0.91, 1.83, 2.56, 32, 1, true).scale(1, 1, 0.68),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
      vertexShader: `
        varying vec2 st;
        void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader: `
        uniform vec3 beacon;
        uniform vec4 state;
        varying vec2 st;
        void main(){
          float scan=abs(st.y-.52-.44*sin(state.x*2.68));
          float trace=exp(-scan*141.)*.31+exp(-scan*13.)*.071;
          float rim=exp(-st.y*180.)+.18*pow(st.y,3.);
          float ribs=pow(max(0.,sin(st.x*150.796)),16.);
          gl_FragColor=vec4(beacon,rim+trace+.007+.048*ribs*st.y);
          #include <colorspace_fragment>
        }`,
    }),
  )
  curtain.position.y = 1.28
  scene.add(curtain)
  let clock = 0,
    release = 0,
    defending = 0,
    previousHealth = 100,
    flinch = 0
  return {
    get boardingReady() { return bay.detailed && staff.portraits },
    backstage: [staff.boarding, { group: bay.bus, ready: bay.ready }],
    ready: Promise.all([staff.ready, lock.ready, model.ready, post, bay.ready]),
    steps: staff.steps,
    friendlyNear: staff.friendlyNear,
    setReflections: model.setReflections,
    update(m: Mission, dt: number, camera: T.PerspectiveCamera, cinematicSeconds?: number, reducedFlashes = false) {
      clock += dt
      // A player waiting at the exit can finish on the last drone kill.
      // Advance the doors and cast together only after cutting to boarding.
      const boarding = m.status === 'won' && cinematicSeconds !== undefined
      release = m.freedom === 2 ? Math.max(release + dt, boarding ? 7.3 : 0) : 0
      defending = m.freedom === 1 ? Math.min(defending + dt * 2, 1) : Math.max(0, defending - dt * 3)
      flinch = m.hostageHP < previousHealth ? 1 : Math.max(0, flinch - 2.35 * dt)
      previousHealth = m.hostageHP
      const open = T.MathUtils.smoothstep(release, 0, 1.14)
      const beacon = uniforms.beacon.value
      beacon.setHex([0xfb3016, 0xff861f, 0x52ebc3][m.freedom])
      const pulse = 1 + 0.18 * Math.cos(clock * (m.hostageHP < 35 ? 8 : 4))
      camera.getWorldDirection(uniforms.aim.value)
      uniforms.state.value.set(clock, m.flashlight ? 1 : 0, m.flash, open)
      left.position.set(-1.104 - 2.29 * open, 0, -25.21)
      right.position.set(-left.position.x, 0, -25.21)
      // The leaves are completely recessed once the crew reaches the bay.
      left.visible = right.visible = open < 1
      curtain.visible = m.freedom === 0 || (m.freedom === 1 && defending < 1)
      curtain.scale.y = 1 - 0.99 * defending
      curtain.position.y = 2.56 - 1.28 * curtain.scale.y
      integrity.visible = m.freedom === 1
      integrity.scale.x = m.hostageHP / 100
      integrity.material.color.setHex(m.hostageHP < 35 || flinch > 0.5 ? 0xff3c17 : 0xffec9c)
      bay.update(clock, open, reducedFlashes)
      uniforms.dock.value = bay.detailed ? open : 0
      // Once the gate is out of view, use the existing light to follow
      // the party from the exit to the overhead lamp at the rear doors.
      if (boarding) {
        const aisle = T.MathUtils.smoothstep(cinematicSeconds, 0.4, 4.15)
        // Hand the warm key from the doorway to the cabin strip. Let
        // the ramp rail and the two faces catch it on opposite sides.
        const roof = T.MathUtils.smoothstep(cinematicSeconds, 4.78, 7.09)
        spill.position.set(0.31 - 0.85 * aisle + 0.31 * roof, 2.89 - 0.52 * aisle + 0.34 * roof, -24.66 - 4.96 * aisle - 2.91 * roof)
        spill.color.setHex(0xffd7a5)
        spill.intensity = 3.8 - 1.76 * aisle + 0.22 * roof
      } else {
        spill.position.set(-0.5, 2.41, -1.03)
        spill.color.copy(beacon)
        spill.intensity = (8.7 + flinch * 2) * pulse
      }
      const elapsed = boarding ? introSeconds(3) + cinematicSeconds : cinematicSeconds ?? introSeconds(3)
      lock.advance(m.time + elapsed, camera.position.z)
      lock.update(clock, beacon, pulse, m.freedom, defending)
      light.color.copy(beacon).multiplyScalar(2.75 * pulse)
      signs(m.freedom)
      weather(clock)
      staff.update(m, dt, clock, release, defending, cinematicSeconds)
    },
    dispose: model.dispose,
  }
}

import type { StageParts } from './asset'
import { introSeconds } from './story'
import * as T from 'three'
import { namsan } from './namsan'
import { installSignals, type SignalSite } from './boulevard-signals'
import { wrecks, type Stranded } from './boulevard-wrecks'
import { shopfront, streetFixtures } from './boulevard-dressing'
import { rescueBus, routeDisplay } from './boulevard-bus'
import { roadSections, type Mission } from './mission'
import { rescueWalkway } from './boot-scene'
import { Tile, streetAtlas } from './boulevard-art'
import { Geometry, Lights, fire, embers } from './boulevard-mesh'
import { streetRain } from './boulevard-rain'
import { grain, asphalt } from './boulevard-road'
import { beams, lacquer, spill } from './boulevard-lighting'
import { barricade, sedan, rescue } from './boulevard-vehicles'

const metal = 0x455666,
  dark = 0x101c2a,
  white = 0xe4faff,
  brake = 0xff361c

function tower(b: Geometry, x: number, z: number, w: number, d: number, h: number, tile: Tile, tint: number) {
  const u = w / 2,
    v = d / 2
  const stories = Math.ceil(h / (tile === Tile.Skyline ? 48 : 19))
  for (let j = 0; j < stories; j++) {
    const y = (h * (j + 0.5)) / stories,
      k = h / stories
    const darkFloor = Math.abs(Math.round(z) + j * 5) % 3 === 1
    for (const s of [-1, 1]) {
      b.panel(s === 1 ? 'x' : '-x', x + s * u, y, z, d, k, tile, tint, darkFloor ? 0.23 : 1)
      b.panel(s === 1 ? 'z' : '-z', x, y, z + s * v, w, k, tile, tint, darkFloor ? 0.26 : 0.83)
    }
  }
  b.box(x, h, z, w + 0.3, 0.42, d + 0.3, metal)
  b.box(x, h + 1, z, w * 0.46, 2, d * 0.66, dark)
  b.box(x, h + 2.8, z, 0.132, 5.6, 0.13, metal)
  b.box(x, h + 5.7, z, 0.3, 0.38, 0.3, brake, true)
}

// The evacuation point sits beside the convoy's starting position.
// Painted aluminium posts, downlights and the two handrails frame a dark stairwell.
function concourse(b: Geometry, l: Lights) {
  const x = 16.25,
    z = 32
  for (const s of [-1, 1]) {
    b.box(x + s * 1.46, 0.63, z, 0.17, 0.96, 6.9, 0x364244)
    b.box(x + s * 1.46, 1.21, z, 0.082, 0.073, 6.9, 0x858e8e)
    for (const d of [-3.23, 0, 3.23]) {
      b.box(x + s * 1.46, 1.72, z + d, 0.13, 3.12, 0.167, metal)
    }
    b.box(x + s * 1.11, 0.82, z + 2.39, 0.067, 1.34, 0.071, 0x738489)
    b.box(x + s * 1.11, 1.45, z + 1.91, 0.077, 0.079, 1.16, 0x859aa0)
    b.box(x + s * 1.12, 3.19, z, 0.11, 0.046, 5.76, 0xddd8bd, true)
    l.add(x + s * 1.12, 3.15, z + 2.67, 1.93, 0xffdda9, 0.28, 0.61)
  }
  b.box(x, 0.165, z, 2.86, 0.024, 6.36, 0x030508)
  b.box(x, 0.177, z + 3.24, 2.77, 0.031, 0.31, 0xbb9434)
  b.box(x, 1.66, z - 3.41, 3.06, 3.05, 0.11, dark)
  b.box(x, 3.37, z, 3.43, 0.32, 7.49, 0x536060)
  b.box(x, 3.27, z + 3.76, 3.49, 0.84, 0.13, 0x182728)
  b.panel('z', x - 1.286, 3.27, z + 3.838, 0.773, 0.768, Tile.Exit)
  b.panel('z', x + 0.393, 3.27, z + 3.838, 2.565, 0.768, Tile.Concourse)
  b.box(x - 1.709, 3.26, z - 2.01, 0.14, 0.841, 3.51, 0x182728)
  b.panel('-x', x - 1.79, 3.26, z - 0.73, 0.774, 0.768, Tile.Exit)
  b.panel('-x', x - 1.79, 3.26, z - 2.41, 2.57, 0.768, Tile.Concourse)
}

// Each block has its own frontage. Most shops have pulled down their shutters.
const shopAt: Partial<Record<number, Tile>> = {
  50: Tile.Coffee,
  22: Tile.Mart,
  14: Tile.Chicken,
  [-14]: Tile.Pharmacy,
  [-32]: Tile.Hotel,
  [-58]: Tile.Market,
}
const bladeAt: Partial<Record<number, Tile>> = { 14: Tile.Karaoke, 4: Tile.Clinic, [-32]: Tile.Inn }

function district(b: Geometry, north: Geometry, l: Lights, random: () => number) {
  concourse(b, l)
  for (const s of [-1, 1]) {
    for (let i = -10; i <= 10; i++) {
      const z = i * 13 + random() * 7,
        x = (50 + random() * 38) * s
      tower(b, x, z, 16 + random() * 18, 17, 35 + random() * 84, Tile.Skyline, 0x889ea9)
    }
    // Pavement, steel railings and brushed-granite frontage.
    b.box(17.75 * s, -0.04, 0, 7.46, 0.38, 225, 0x394955)
    b.box(14.061 * s, 0.049, 0, 0.18, 0.255, 225, 0x89949c)
    for (let i = -18; i <= 18; i++) {
      const z = i * 4
      b.box(17.82 * s, 0.152, z, 7.19, 0.01, 0.032, 0x18222a)
      if (Math.abs(z) === 52 || z === -16 || z === 20 || (s === 1 && z === 36)) continue
      b.box(14.34 * s, 0.61, z, 0.107, 1.21, 0.113, metal)
      b.box(14.34 * s, 1.16, z, 0.121, 0.061, 4.1, 0x758da0)
      b.box(14.34 * s, 0.72, z, 0.064, 0.089, 4.1, metal)
      b.box(14.34 * s, 0.998, z, 0.132, 0.113, 0.136, i % 2 ? 0xe58234 : white)
    }
    for (let i = -5; i <= 5; i++) {
      const k = i + 5 + (s === 1 ? 1 : 0),
        z = i * 18 + 4 * s
      const style = (k % 4) + 1
      const sign = shopAt[z]
      const front = 21 + random() * 3
      const h = 28 + random() * 54,
        edge = front * s
      tower(b, (front + 11) * s, z, 22, 17.28, h, style, 0xadc1c9)
      for (let j = -4; j <= 4; j++) {
        b.box(
          edge,
          4 + h * 0.46,
          z + j * 2.1,
          0.35,
          h * 0.905,
          j % 4 === 0 ? 0.293 : 0.085,
          style === 3 ? 0x413c41 : 0x273848,
        )
      }
      if (k % 3 !== 2) {
        b.box(edge - 0.16 * s, h * 0.48 + 5, z + 8.41, 0.17, h * 0.9, 0.191, k % 3 ? 0x465565 : 0x785f4b)
        b.box(edge - 0.16 * s, h * 0.48 + 5, z - 8.42, 0.16, h * 0.9, 0.094, 0x506580)
      }
      b.box(20.214 * s, 3.25, z, 3.83, 6.5, 17.956, 0x25313c)
      const face = s === 1 ? '-x' : 'x'
      const entrance = k % 3 === 1 ? 1 : -1
      for (const dir of [-1, 1]) {
        const mid = z + dir * 4.39
        const shop = dir === entrance ? sign : undefined
        const lit = shop === Tile.Pharmacy || shop === Tile.Hotel || shop === Tile.Mart
        const material = lit
          ? shop === Tile.Hotel
            ? Tile.Glass
            : Tile.Shop
          : (k + dir) % 3 === 0
            ? Tile.Office
            : Tile.Shutter
        b.panel(face, 18.27 * s, 2.31, mid, 8.48, 4.35, material, 0xffffff, lit ? 0.75 : 0.58)
        if (shop !== undefined) b.panel(face, 18.24 * s, 5.42, mid, 8.44, 1.62, shop, 0xffffff, lit ? 0.81 : 0.27)
        b.box(18.13 * s, 4.48, mid, 0.77, 0.21, 8.735, metal)
        if (shop !== undefined) shopfront(b, l, s, mid, shop)
        if (lit) {
          const lamp = shop === Tile.Hotel ? 0xffc387 : 0xd0dbcf
          b.box(17.72 * s, 4.41, mid, 0.105, 0.089, 4.821, lamp, true)
          l.add(17.7 * s, 4.42, mid, 3.73, lamp, 0.16, 1.34)
        }
        b.box(18.13 * s, 2.38, mid, 0.36, 4.77, 0.171, dark)
        b.box(18.154 * s, 2.38, mid + dir * 4.23, 0.41, 4.71, 0.346, 0x38485b)
      }
      b.box(18.12 * s, 6.563, z, 0.532, 0.33, 17.9, 0x556069)
      if (sign !== undefined || k % 4 === 3) {
        // Recessed shop entrances and gabled awnings.
        const cz = z + 4.4 * entrance
        b.box(18.104 * s, 2.04, cz, 0.276, 4.07, 2.34, dark)
        b.panel(face, 17.945 * s, 2.06, cz, 2.12, 3.67, Tile.Cabin)
        for (const side of [-1, 1]) b.box(17.913 * s, 1.75, cz + side * 0.16, 0.06, 0.672, 0.039, 0xb8c5c7)
        if (sign === undefined) {
          b.box(17.808 * s, 4.138, cz, 0.99, 0.279, 7.193, k % 3 === 1 ? 0x6f2829 : 0x104844)
          b.box(17.331 * s, 4.093, cz, 0.069, 0.037, 7.199, 0x987547)
        }
        b.box(17.876 * s, 0.185, cz, 1.38, 0.08, 3.11, 0x607284)
        b.box(17.811 * s, 0.24, cz, 0.91, 0.078, 2.81, metal)
      }
      const vertical = bladeAt[z]
      if (vertical !== undefined) {
        const blade = 16.98 * s,
          cz = z - 5.19
        b.box(blade, 7.79, cz, 1.49, 6.62, 0.41, dark)
        b.box(blade, 5.16, cz, 2.72, 0.18, 0.18, metal)
        for (const f of [-1, 1])
          b.panel(
            f > 0 ? 'z' : '-z',
            blade,
            7.79,
            cz + f * 0.219,
            1.34,
            6.44,
            vertical,
            0xffffff,
            vertical === Tile.Karaoke ? 0.21 : 0.65,
          )
      }
      if (z === -22 || z === 40) b.panel(face, 17.986 * s, 3, z - 0.68, 1.211, 1.59, Tile.Park, 0x9babb5)
    }

    for (let j = -6; j <= 6; j++) {
      const x = j * 14.43,
        z = (97 + random() * 17) * s
      const bank = s < 0 && Math.abs(j) <= 1 ? north : b
      tower(bank, x, z, 14.05, 16, 22 + random() * 73, Tile.Skyline, 0x91a8ba)
      if (j % 3 === 0) bank.box(x, 34, z - 8.12 * s, 0.36, 49, 0.25, 0x646455)
    }
  }
  // The road through the closure continues into the steel arch that
  // opens the next chapter. All of it lies beyond the playable street.
  b.box(0, -0.47, -106, 27, 1.24, 77, 0x253240)
  const rise = (a: number) => 1.1 + 12.8 * (1 - a * a)
  for (const side of [-1, 1]) {
    const x = 10.8 * side
    b.box(x, 0.66, -108, 1, 1.2, 69, 0x243942)
    for (let j = 0; j < 12; j++) {
      const z = -78 - 5 * j
      const h = rise((j - 6) / 6)
      const next = rise((j - 5) / 6)
      b.quad([x, h, z], [x, next, z - 5], [x, next + 1.15, z - 5], [x, h + 1.15, z], 0x476778)
      b.box(x, 0.5 * h, z, 0.51, h, 0.58, 0x354f5c)
      if (j % 2 === 1) {
        b.box(x * 0.5, h + 0.67, z, Math.abs(x), 0.51, 0.55, 0x365562)
        b.box(x, h + 1.35, z, 0.27, 0.38, 0.27, brake, true)
        b.box(x * 0.95, 1.32, z, 0.35, 0.21, 0.63, 0xffc588, true)
      }
    }
  }
  for (const s of [-1, 1]) {
    tower(north, 1 + s * 4.21, -94, 7.6, 9, 66 + s * 6, Tile.Glass, 0x7ea7bc)
    north.box(1 + s * 7.981, 39, -89.41, 0.29, 58, 0.17, 0x8397a0)
    north.box(1 + s * 4.21, 66 + s * 6, -89.46, 7.6, 0.45, 0.17, 0xbacbd2, true)
  }
}

// All raised pavement fixtures sit beyond the playable curb. The wreck
// fragments on the road are less than a hand's height, keeping lanes open.
function debris(b: Geometry, lights: Lights, cover: number[][]) {
  let seed = 817
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (const [x, z, , , d] of cover) {
    if (d < 4) continue
    const nose = z - Math.sign(x) * d * 0.44
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2
      const r = 0.87 + rand() * 1.98
      const px = x + r * Math.cos(a),
        pz = nose + r * Math.sin(a)
      const size = 0.015 + 0.128 * rand() ** 2
      b.quad(
        [px, 0.006, pz],
        [px + size, 0.009, pz + size * 0.54],
        [px + size * 0.51, 0.014, pz + size * 0.94],
        [px - 0.012, 0.011 + rand() * 0.022, pz + size * 0.64],
        i % 4 ? 0x7c949b : 0x3e4549,
      )
    }
  }
  for (const direction of [-1, 1]) {
    // Racked bus-stop shelter with timetable, smoked glass and steel bench.
    const z = direction > 0 ? 41.5 : 29
    const x = direction * 15.76
    const face = direction > 0 ? '-x' : 'x'
    b.box(x, 3.04, z, 2.58, 0.21, 6.42, 0x283540)
    b.box(x, 3.166, z, 2.32, 0.075, 6.21, 0x536572)
    b.box(x - direction * 0.98, 2.924, z, 0.119, 0.025, 5.93, 0xe9d99c, true)
    b.panel(face, x - direction * 1.306, 2.986, z, 4.27, 0.47, Tile.Concourse)
    for (const k of [-2.8, 0, 2.8]) {
      b.box(x + direction * 0.8, 1.55, z + k, 0.124, 2.88, 0.12, metal)
      b.box(x + direction * 0.8, 0.265, z + k, 0.25, 0.22, 0.25, dark)
    }
    for (const side of [-1, 1]) {
      const at = z + side * 1.4
      b.panel(face, x + direction * 0.81, 1.676, at, 2.64, 2.34, Tile.Glass, 0x515664)
      b.box(x + direction * 0.786, 1.22, at, 0.044, 0.082, 2.68, 0x919996)
      b.box(x + 0.32 * direction, 0.416, at, 0.42, 0.53, 0.079, metal)
    }
    for (let i = 0; i < 6; i++) b.box(x + direction * (0.066 + 0.087 * i), 0.679, z, 0.078, 0.056, 3.98, 0x77715f)
    b.box(x, 1.64, z + 2.85, 1.68, 2.64, 0.099, dark)
    b.panel('z', x, 1.658, z + 2.91, 1.49, 2.4, Tile.Park, 0xacb8bc, 0.62)
    lights.add(x, 2.894, z, 2.12, 0xe9c290, 0.23, 0.72)
    // Rubber channelizers with reflective bands at the two closures.
    for (const stop of [16, -14, -49]) {
      for (let i = 0; i < 4; i++) {
        const px = 14.77 * direction
        const at = stop + i * 0.96
        b.box(px, 0.192, at, 0.364, 0.086, 0.364, dark)
        b.taper(px, 0.23, at, 0.29, 0.29, 0.34, 0.198, 0.198, 0xc45219)
        b.taper(px, 0.57, at, 0.198, 0.198, 0.135, 0.148, 0.148, 0xd5d8cc)
        b.taper(px, 0.705, at, 0.148, 0.148, 0.19, 0.082, 0.082, 0xee622b)
      }
    }
  }
}

function traffic(b: Geometry, l: Lights) {
  const poles: number[][] = []
  const proxy = new Geometry()
  const sites: SignalSite[] = []
  for (const s of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      const z = i * 16 + 6
      proxy.box(s * 14.78, 4.11, z, 0.161, 8.24, 0.166, metal)
      proxy.box(s * 14.78, 0.708, z, 0.366, 1.422, 0.366, 0x2c3641)
      proxy.box(s * 13.02, 8.15, z, 3.59, 0.154, 0.14, metal)
      proxy.box(s * 11.02, 8.11, z, 1.549, 0.22, 0.72, dark)
      const lit = (i % 2 === 0 ? 1 : -1) === s
      proxy.box(s * 11.02, 7.976, z, 1.476, 0.073, 0.632, lit ? 0xf5ead7 : 0x52616d, lit)
      sites.push(['RoadLamp', s * 14.78, 0, z, lit, s === 1 ? 0 : Math.PI])
      if (lit) {
        poles.push([s * 11.02, 7.928, z])
        l.add(s * 11.02, 7.927, z, 3.41, 0xf9e3cb, 0.39, 1.99)
        l.add(s * 11.02, 7.927, z, 5.08, 0xe0d9c1, 0.21, 0.48)
      }
      if ((z === 38 && s < 0) || (z === -26 && s > 0)) {
        b.box(s * 14.82, 4.57, z, 2.34, 0.994, 0.162, metal)
        b.panel('z', s * 14.82, 4.57, z + 0.088, 2.265, 0.927, Tile.City)
      }
    }
  }
  for (const z of [-50, -15, 9, 54]) {
    sites.push(['RouteGantry', 0, 0, z, false])
    for (const s of [-1, 1]) {
      proxy.box(14.54 * s, 3.63, z, 0.261, 7.32, 0.244, metal)
      proxy.box(14.54 * s, 1.15, z, 0.41, 2.3, 0.42, dark)
    }
    for (const h of [5.62, 6.17]) proxy.box(0, h, z, 29.11, 0.16, 0.19, metal)
    for (let x = -14; x < 15; x++) proxy.box(x, 5.92, z, 0.07, 0.61, 0.125, dark)
    const direction = z === -50 ? Tile.Bridge : z === 9 ? Tile.Gangnam : z === -15 ? Tile.Safety : undefined
    if (direction !== undefined) {
      const x = direction === Tile.Safety ? 0 : 3.31
      for (const side of [-1, 1]) {
        b.box(x + side * 2.52, 6.53, z + 0.196, 0.124, 1.84, 0.241, metal)
      }
      b.box(x, 6.637, z + 0.395, 6.41, 2.08, 0.159, dark)
      b.panel('z', x, 6.637, z + 0.487, 6.285, 1.957, direction, 0xffffff, direction === Tile.Safety ? 1 : 0.64)
      b.box(x, 7.72, z + 0.37, 6.39, 0.094, 0.52, metal)
    }
    for (const s of [-1, 1]) {
      const live = z === 9 || z === -50
      for (const mid of [s * 4.7, s * 10.14]) {
        sites.push(['LaneSignal', mid, 5.207, z, live])
        proxy.box(mid, 5.202, z, 2.41, 0.641, 0.45, 0x08131a)
        for (let j = 0; j < 4; j++) {
          const px = mid - 0.84 + j * 0.56
          proxy.box(px, 5.207, z, 0.41, 0.427, 0.49, live && j === 0 ? brake : 0x23313b, true)
        }
        // Opposite faces both have the stop aspect on the driver's left.
        if (live) for (const f of [-1, 1]) l.add(mid - 0.84 * f, 5.207, z + 0.295 * f, 1.21, brake, 0.54, 0.564)
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let x = -12; x < 14; x += 4) barricade(b, x, s * 64, 3.896, 1.45, 1.13)
    for (let x = -11; x <= 11; x += 4.4)
      sedan(b, l, x, s * (68 + Math.abs(x * 0.348)), 2.056, 1.56, 4.6, metal, false, -Math.sign(x))
  }
  return { poles, proxy, sites }
}

export function createBoulevard(
  scene: T.Scene,
  cover: number[][],
  probe: T.Texture | null = null,
  stage?: StageParts,
) {
  let seed = 420
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const texture = streetAtlas(random)
  const noise = grain(random)
  const clock = { value: 0 },
    busPos = { value: 36 },
    flash = { value: 0 }
  const city = new Geometry(),
    lamps = new Lights(),
    parked = new Geometry(),
    backup = new Geometry(),
    bus = new Geometry(),
    beacon = new Lights()
  const headlights: number[][] = [],
    taillights: number[][] = []
  const cars: Stranded[] = []
  const fires: [number, number, number][] = []
  const north = new Geometry()
  district(city, north, lamps, random)
  streetFixtures(city, lamps)
  const { poles, proxy: temporary, sites } = traffic(city, lamps)
  for (const [index, [x, z, w, h, d]] of cover.entries()) {
    if (roadSections[4].includes(index)) continue
    if (d < 4) barricade(parked, x, z, w, h, d)
    else {
      const hot = [1, 4, 7].includes(index)
      const direction = x < 0 ? 1 : -1
      const taxi = index === 2
      const color = hot
        ? [0x986556, 0x687885, 0x998b83][(index - 1) / 3]
        : taxi
          ? 0xfda335
          : [0x7289b4, 0xd2d7d9, 0xa85b4c, 0x958077, 0x566270, 0x336068][index % 6]
      const lit = [2, 5, 10, 11, 14].includes(index)
      cars.push({ box: cover[index], hot, lit, color, taxi })
      sedan(backup, lamps, x, z, w, h, d, hot ? 0x454850 : taxi ? 0xe6d67c : color, lit, direction)
      if (lit)
        for (const sign of [-1, 1]) {
          const lens = x + sign * (w * 0.5 - 0.36)
          headlights.push([lens, 0.753, z + direction * (d * 0.5 + 0.042), direction])
          taillights.push([lens, 0.747, z - direction * (d * 0.5 + 0.021), direction])
        }
      if (hot) {
        fires.push([x, 0.937, z + direction * 1.51])
        lamps.add(x, 1.51, z + direction * 1.616, 3.98, 0xff4203, 0.61, 3.68)
        lamps.add(x, 1.284, z + direction * 1.546, 2.05, 0xff9c21, 0.47, 1.69)
      }
    }
  }
  debris(parked, lamps, cover)
  rescue(bus, beacon)
  const flux = spill(fires, headlights, taillights)
  const rain = streetRain(noise, flux, clock, busPos)
  const base = lacquer(texture, noise, flux, clock, busPos, flash, true)
  const paint = lacquer(texture, noise, flux, clock, busPos, flash, false)
  const road = asphalt(
    cover.filter((_, i) => !roadSections[4].includes(i)),
    noise,
    random,
    flux,
  )
  const walkway = rescueWalkway(scene, noise, probe, stage)
  const fore = beams(
    [
      [-0.941, 0.843, -3.5],
      [0.941, 0.843, -3.5],
    ],
    true,
    clock,
    noise,
  )
  const stranded = beams(headlights, true, clock, noise)
  const shafts = beams(poles, false, clock, noise)
  const coach = new T.Group()
  const strobe = beacon.mesh(clock)
  const distress = fire([[0, 1.5, -3.3]], clock, noise)
  distress.scale.set(0.62, 0.52, 1)
  distress.visible = false
  const axle = new Geometry()
  for (const s of [-1, 1]) axle.wheel(s * 1.233, 0.452, 0, s)
  const front = axle.mesh(paint)
  front.geometry.translate(0, -0.452, 0)
  front.position.set(0, 0.452, -2.195)
  const rear = front.clone()
  rear.position.z = 2.186
  coach.add(bus.mesh(paint), front, rear)
  const ambulance = rescueBus(coach, probe, paint, stage)
  const panel = routeDisplay(coach)
  let brakes = 1
  coach.add(fore, strobe, distress)
  const street = new T.Group()
  const signals = installSignals(street, temporary.mesh(base), sites, noise)
  const terminus = north.mesh(base)
  street.add(terminus)
  // Keep each proxy visible until its replacement has linked.
  const horizon = namsan(scene, false, () => {
    terminus.visible = false
  }, stage)
  const proxy = backup.mesh(paint)
  street.add(proxy)
  const finish = lacquer(texture, noise, flux, clock, busPos, flash, false, true)
  const fleet = wrecks(street, cars, proxy, finish, stage)
  const sparks = embers(fires, clock)
  street.add(sparks)
  const smoke = fire(fires, clock, noise)
  const gloss = lamps.mesh(clock)
  gloss.renderOrder = 2
  const ambient = new T.HemisphereLight(0xc1d9ff, 0x682d25, 1.33)
  const key = new T.DirectionalLight(0xaaaaff, 1.97)
  key.position.set(2, 5, 6)
  street.add(city.mesh(base), shafts, stranded, parked.mesh(paint), coach, smoke, gloss, ambient, key)
  // Distant haze and low, moving storm clouds follow the camera.
  const sky = new T.Mesh(
    new T.SphereGeometry(165, 24, 12),
    new T.ShaderMaterial({
      uniforms: { noise: { value: noise }, clock },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 look;
      void main(){
        look=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 look;
      uniform sampler2D noise;
      uniform float clock;
      void main(){
        vec3 d=normalize(look);
        vec2 s=d.xz/max(.06,d.y)+clock*vec2(.004,.002);
        float c=.59*texture2D(noise,s*.018).x+.29*texture2D(noise,s*.04).y+.12*texture2D(noise,s*.134).z;
        vec3 h=mix(vec3(.028,.062,.106),vec3(.002,.007,.022),smoothstep(.0,.77,d.y));
        // City light reflected under the incoming bank of rain.
        float avenue=exp(-4.9*length(d-vec3(-.05,.18,-.98)));
        float scallop=smoothstep(.31,.69,c);
        h+=vec3(.038,.069,.112)*avenue*(.73+.39*scallop);
        h+=vec3(.16,.055,.025)*avenue*exp(-abs(d.y-.075)*8.);
        gl_FragColor=vec4(h*(.45+c*.97),1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.renderOrder = -100
  street.add(sky, rain.veil)
  const background = scene.background,
    atmosphere = scene.fog
  scene.background = new T.Color(0x142942)
  scene.fog = new T.FogExp2(0x263e57, 0.0098)
  scene.add(street, road.floor)
  return {
    // From behind the bus the occupant and glove are never drawn.
    // Let their uniforms resolve during the drive, before the close-up.
    backstage: [{ group: coach, ready: ambulance.ready }],
    streetAtlas: texture,
    ready: Promise.all([ambulance.ready, walkway.ready, fleet.ready, horizon.ready, signals.ready]),
    get wiping() {
      return ambulance.wiping
    },
    get touchingGlass() {
      return ambulance.touchingGlass
    },
    get windowOccupied() {
      return ambulance.occupied
    },
    setReflections(enabled: boolean) {
      road.setReflections(enabled)
      rain.detail(enabled)
    },
    update(m: Mission, dt: number, camera: T.PerspectiveCamera, cinematicSeconds?: number, reducedFlashes = false) {
      const time =
        cinematicSeconds === undefined
          ? m.time
          : m.status === 'won'
            ? m.time + cinematicSeconds
            : cinematicSeconds - introSeconds(4)
      clock.value = time
      sky.position.copy(camera.position)
      horizon.update(time)
      fleet.update(camera)
      signals.update(camera)
      flash.value = m.flash
      busPos.value = m.busZ
      // Read axle travel, including the short pull-away delay after the gate.
      const stopped = Math.abs(coach.position.z - m.busZ) < 1e-5
      brakes = T.MathUtils.damp(brakes, stopped ? 1 : 0, stopped ? 19 : 8, dt)
      panel.display(cinematicSeconds === undefined ? m : undefined, ambulance.detailed)
      coach.position.z = m.busZ
      // Rolling without slipping, including stops at each ambush.
      front.rotation.x = rear.rotation.x = (m.busZ - 36) / 0.452
      ambulance.update(
        camera, time, m.busZ, m.busHP, brakes,
        m.status === 'won' ? cinematicSeconds : undefined, reducedFlashes, m,
      )
      distress.visible = m.busHP < 35
      coach.position.y = 0.009 * Math.sin(time * 8)
      rain.update(dt, reducedFlashes)
      road.update(time, m.busZ, m.flash, brakes, m.gateAge, reducedFlashes)
      walkway.update(m)
      key.position.x = 2 + camera.position.x * 0.13
      if (dt > 0) coach.rotation.z = 0.0024 * Math.sin(time * 3)
    },
    dispose() {
      signals.dispose()
      fleet.dispose()
      panel.dispose()
      ambulance.dispose()
      scene.remove(street, road.floor)
      scene.background = background
      scene.fog = atmosphere
      road.dispose()
      street.traverse((o) => {
        if (o instanceof T.Mesh && o !== rear) o.geometry.dispose()
      })
      fore.material.dispose()
      shafts.material.dispose()
      stranded.material.dispose()
      flux.dispose()
      texture.dispose()
      noise.dispose()
      base.dispose()
      paint.dispose()
      gloss.material.dispose()
      smoke.material.dispose()
      sparks.geometry.dispose()
      sparks.material.dispose()
      distress.material.dispose()
      strobe.material.dispose()
      sky.material.dispose()
      rain.veil.material.dispose()
    },
  }
}

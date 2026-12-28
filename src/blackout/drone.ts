import * as THREE from 'three'
import { heavyScale, type Enemy, type Point } from './mission'
import type { PatrolLibrary } from './patrol'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const droneTypes = ['scout', 'heavy', 'interceptor', 'sniper'] as const
type Variant = (typeof droneTypes)[number]
const graphite = 0x252d36
const rubber = 0x0b1018
const steel = 0x77838d
const porcelain = 0xe9e5d7
const ember = 0xff1807
const tau = Math.PI * 2
const quarter = Math.PI / 2

// Bake hard points and their paint into one vertex-coloured mesh per finish.
// Local space is metres, +Z points toward the target.
class Parts {
  private parts: THREE.BufferGeometry[] = []
  mount = new THREE.Matrix4()

  add(g: THREE.BufferGeometry, paint: number, x: number, y: number, z: number) {
    const part = g.index ? g.toNonIndexed() : g
    part.translate(x, y, z).applyMatrix4(this.mount)
    const color = new THREE.Color(paint)
    const attr = new THREE.BufferAttribute(new Float32Array(part.attributes.position.count * 3), 3)
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, color.r, color.g, color.b)
    part.setAttribute('color', attr)
    this.parts.push(part)
  }

  box(paint: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, bevel = 0) {
    const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d)
    this.add(g.rotateZ(roll), paint, x, y, z)
  }

  tube(paint: number, x: number, y: number, z: number, r: number, d: number, sides = 12, back = r) {
    this.add(new THREE.CylinderGeometry(r, back, d, sides).rotateX(quarter), paint, x, y, z)
  }

  // The indicators and lens share one material. Put the flat-colour
  // indicators in a white corner of the lens texture, then add the eye.
  finishLights() {
    for (const part of this.parts) part.attributes.uv.array.fill(0.025)
    this.add(new THREE.CircleGeometry(0.196, 36), 0xffffff, 0, 0, 0.39)
    return this.bake()
  }

  bake() {
    const mesh = mergeGeometries(this.parts)
    this.parts = []
    return mesh
  }
}

function buildChassis(kind: Variant) {
  const heavy = kind === 'heavy',
    interceptor = kind === 'interceptor',
    sniper = kind === 'sniper'
  const hull = new Parts()
  const lit = new Parts()
  const blades = new Parts()
  const paint = heavy ? 0x697784 : interceptor ? 0xdf7620 : sniper ? 0x53677c : porcelain
  const stripe = heavy ? 0xff9a22 : interceptor ? 0x361d16 : sniper ? 0x8eb7d5 : 0xc02619
  const signal = interceptor ? 0xffb63b : sniper ? 0x74cbff : ember
  const fanMounts: THREE.Matrix4[] = []

  // Battery case, heat exchanger and undercarriage.
  hull.box(graphite, 0, 0, -0.082, 0.575, 0.432, 0.535, 0, 0.084)
  hull.box(paint, 0, 0.124, -0.108, 0.61, 0.24, 0.455, 0, 0.049)
  hull.box(rubber, 0, 0.145, -0.353, 0.368, 0.115, 0.024)
  hull.box(steel, 0, -0.018, -0.353, 0.31, 0.066, 0.022, 0, 0.006)
  hull.box(graphite, 0, -0.018, -0.367, 0.296, 0.052, 0.01)
  for (let i = -3; i <= 3; i++) hull.box(rubber, i * 0.038, -0.018, -0.375, 0.024, 0.037, 0.007)
  for (let i = -4; i <= 4; i++) hull.box(steel, i * 0.037, 0.145, -0.369, 0.015, 0.098, 0.012, 0.28)
  hull.box(graphite, 0, -0.184, -0.1, 0.365, 0.175, 0.479, 0, 0.033)
  hull.box(steel, 0, -0.263, -0.016, 0.254, 0.045, 0.374, 0, 0.017)
  lit.box(signal, 0, -0.083, -0.353, 0.234, 0.019, 0.01)
  for (let i = 0; i < 3; i++) hull.box(rubber, 0, 0.246, -0.211 + i * 0.032, 0.238, 0.009, 0.018)

  // Armoured optical assembly, range scale and illuminated nested apertures.
  hull.tube(graphite, 0, 0, 0.141, 0.25, 0.27, 12, 0.29)
  hull.tube(steel, 0, 0, 0.253, 0.233, 0.086, 24, 0.256)
  hull.tube(rubber, 0, 0, 0.31, 0.225, 0.085, 24)
  hull.tube(0x652324, 0, 0, 0.34, 0.199, 0.052, 24)
  hull.tube(rubber, 0, 0, 0.363, 0.179, 0.027, 32)
  hull.add(new THREE.RingGeometry(0.215, 0.221, 32), steel, 0, 0, 0.354)
  for (let i = 0; i < 20; i++) {
    const angle = (i * tau) / 20
    hull.box(
      i % 5 ? graphite : steel,
      0.223 * Math.cos(angle),
      0.223 * Math.sin(angle),
      0.314,
      0.02,
      0.03,
      0.073,
      angle,
    )
  }

  for (const s of [-1, 1]) {
    // Sloping brow and segmented cheek shields. The heavy variant carries
    // additional ceramic plating and a separate guidance array.
    hull.box(paint, 0.153 * s, 0.24, 0.139, 0.323, 0.113, 0.35, 0.127 * s, 0.024)
    hull.box(graphite, 0.19 * s, 0.207, 0.258, 0.25, 0.056, 0.138, 0.127 * s, 0.012)
    hull.box(steel, 0.178 * s, 0.229, 0.328, 0.224, 0.009, 0.005, 0.127 * s)
    hull.box(rubber, 0.138 * s, 0.263, 0.316, 0.103, 0.025, 0.007, 0.127 * s)
    hull.box(steel, 0.126 * s, 0.26, 0.322, 0.067, 0.009, 0.008, 0.127 * s)
    hull.tube(graphite, 0.263 * s, 0.269, 0.318, 0.012, 0.008, 6)
    hull.tube(rubber, 0.263 * s, 0.269, 0.324, 0.006, 0.005, 6)
    hull.box(stripe, 0.21 * s, 0.26, 0.316, 0.027, 0.052, 0.005, 0.127 * s)
    hull.box(graphite, 0.282 * s, 0.226, 0.155, 0.042, 0.108, 0.25, 0.215 * s)
    hull.box(paint, 0.285 * s, 0.025, 0.24, 0.092, 0.31, 0.151, -0.236 * s, 0.025)
    hull.box(graphite, 0.282 * s, 0.017, 0.314, 0.044, 0.101, 0.008, -0.236 * s)
    for (let i = 0; i < 3; i++) {
      hull.box(steel, (0.276 + 0.007 * i) * s, -0.012 + i * 0.029, 0.32, 0.041, 0.009, 0.009, -0.236 * s)
    }
    hull.tube(steel, 0.306 * s, 0.115, 0.318, 0.012, 0.008, 6)
    if (heavy) {
      hull.box(porcelain, 0.316 * s, -0.006, 0.149, 0.171, 0.402, 0.212, -0.163 * s, 0.029)
      for (let i = 0; i < 4; i++) {
        hull.box(rubber, 0.441 * s, -0.12, -0.074 + i * 0.041, 0.034, 0.127, 0.021, 0.122 * s)
      }
      hull.box(stripe, 0.377 * s, 0.039, 0.262, 0.037, 0.299, 0.027, -0.163 * s, 0.008)
      for (let i = 0; i < 3; i++)
        hull.box(graphite, (0.381 + i * 0.004) * s, 0.069 + 0.023 * i, 0.276, 0.037, 0.01, 0.006, 0.309 * s)
      hull.box(graphite, 0.379 * s, -0.12, 0.041, 0.153, 0.208, 0.374, 0.122 * s, 0.034)
      hull.box(steel, 0.168 * s, 0.324, -0.18, 0.075, 0.217, 0.114, -0.26 * s, 0.015)
      lit.box(ember, 0.187 * s, 0.388, -0.119, 0.042, 0.042, 0.015, -0.26 * s)
    } else if (interceptor) {
      // Swept stabilisers and a reinforced underbody for the diving pair.
      hull.box(graphite, s * 0.482, -0.112, -0.103, 0.69, 0.097, 0.327, -s * 0.62, 0.02)
      hull.box(paint, s * 0.635, -0.244, -0.052, 0.38, 0.106, 0.268, -s * 0.62, 0.02)
      for (let i = 0; i < 3; i++) {
        hull.box(stripe, s * (0.676 - 0.059 * i), -0.272 + 0.042 * i, 0.086, 0.032, 0.128, 0.01, -s * 0.33)
      }
      hull.tube(rubber, s * 0.76, -0.336, -0.015, 0.073, 0.372, 8)
      hull.tube(steel, s * 0.76, -0.336, 0.2, 0.047, 0.072, 8, 0.071)
      lit.tube(signal, s * 0.76, -0.336, 0.237, 0.034, 0.006, 10)
    } else if (sniper) {
      // A vertical receiver and a suspended, stabilised rangefinder.
      hull.box(graphite, s * 0.176, -0.36, -0.028, 0.146, 0.34, 0.335, s * 0.21, 0.023)
      hull.box(stripe, s * 0.15, -0.494, -0.043, 0.091, 0.13, 0.248, s * 0.21, 0.011)
      hull.tube(graphite, s * 0.095, -0.55, -0.014, 0.108, 0.39, 10)
      hull.tube(steel, s * 0.095, -0.55, 0.203, 0.094, 0.061, 12)
      hull.tube(rubber, s * 0.095, -0.55, 0.238, 0.079, 0.009)
      lit.tube(signal, s * 0.095, -0.55, 0.245, 0.049, 0.009)
      hull.box(paint, s * 0.127, 0.398, -0.112, 0.085, 0.411, 0.244, -s * 0.13, 0.016)
      hull.box(steel, s * 0.16, 0.615, -0.15, 0.018, 0.22, 0.045, -s * 0.13)
      lit.box(signal, s * 0.139, 0.493, 0.015, 0.029, 0.126, 0.011, -s * 0.13)
    } else {
      hull.box(steel, 0.225 * s, 0.312, -0.195, 0.013, 0.212, 0.024, -0.34 * s)
      hull.box(graphite, 0.25 * s, 0.396, -0.195, 0.026, 0.08, 0.029, -0.34 * s)
    }

    // Paired gun cradles, heat shields, guide rails and bored muzzles.
    const x = s * 0.25
    const y = -0.209
    hull.box(graphite, x, y, 0.063, 0.184, 0.196, 0.435, 0.09 * s, 0.027)
    hull.box(paint, x + 0.057 * s, y, 0.076, 0.1, 0.163, 0.36, 0.09 * s, 0.017)
    hull.box(stripe, x + 0.074 * s, y, 0.172, 0.07, 0.167, 0.046, 0.09 * s)
    hull.tube(rubber, x, y, 0.276, heavy ? 0.1 : 0.083, 0.109, 10)
    hull.tube(steel, x, y, 0.339, 0.056, 0.078, 12, 0.075)
    hull.tube(graphite, x, y, 0.388, heavy ? 0.078 : 0.064, 0.083, 12)
    hull.tube(steel, x, y, 0.426, 0.053, 0.012, 12)
    hull.tube(rubber, x, y, 0.431, 0.04, 0.008, 12)
    lit.tube(signal, x, y, 0.434, 0.023, 0.005, 10)
    for (let i = 0; i < 3; i++) hull.box(rubber, x, y - 0.1, 0.12 - 0.041 * i, 0.144, 0.015, 0.022)

    // Cant each duct upward and toward the target, keeping the props in a
    // separate local transform. The rings are open on both sides.
    const cant = sniper ? 0.89 : interceptor ? -0.53 : 0.39
    const mount = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.36, 0, s * cant))
    mount.setPosition(s * (heavy ? 0.55 : 0.507), heavy ? 0.1 : sniper ? 0.195 : interceptor ? 0.13 : 0.042, -0.01)
    fanMounts.push(mount)
    hull.mount = lit.mount = mount
    const duct = (r: number, h: number, y: number, color: number, inward = false) => {
      const g = new THREE.CylinderGeometry(r, r, h, 24, 1, true, 0, inward ? -tau : tau)
      if (inward) g.computeVertexNormals()
      hull.add(g, color, 0, y, 0)
    }
    duct(0.224, 0.12, 0, graphite)
    duct(0.183, 0.12, 0, rubber, true)
    duct(0.228, 0.067, 0, paint)
    duct(0.23, 0.012, -0.022, stripe)
    for (const side of [1, -1]) {
      hull.add(new THREE.RingGeometry(0.183, 0.224, 24).rotateX(-quarter * side), steel, 0, 0.06 * side, 0)
    }
    hull.box(graphite, 0, -0.049, 0, 0.04, 0.027, 0.392)
    hull.box(graphite, 0, -0.049, 0, 0.392, 0.027, 0.04)
    hull.add(new THREE.CylinderGeometry(0.048, 0.06, 0.126, 12), steel, 0, 0, 0)
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6
      hull.add(new THREE.CylinderGeometry(0.009, 0.011, 0.129, 6), rubber, 0.205 * Math.cos(a), 0, 0.205 * Math.sin(a))
    }
    hull.box(graphite, 0, 0.012, 0.219, 0.146, 0.068, 0.031)
    for (let i = -2; i <= 2; i++) lit.box(signal, i * 0.024, 0.012, 0.237, 0.019, 0.02, 0.009)
    hull.mount = lit.mount = new THREE.Matrix4()
  }

  for (let i = 0; i < 6; i++) {
    blades.mount = new THREE.Matrix4().makeRotationY((i * tau) / 6)
    blades.box(steel, 0, 0.01, 0.109, 0.043, 0.012, 0.124, -0.38)
    blades.box(stripe, 0, 0.01, 0.163, 0.045, 0.013, 0.012, -0.38)
  }
  return { hull: hull.bake(), lit: lit.finishLights(), blades: blades.bake(), fanMounts }
}

const chassis: Partial<Record<Variant, ReturnType<typeof buildChassis>>> = {}
let flareMap: THREE.DataTexture | undefined
let paintMap: THREE.DataTexture | undefined
const eyes: Partial<Record<Variant, THREE.DataTexture>> = {}

function dataMap(pixels: Uint8Array, size: number) {
  const map = new THREE.DataTexture(pixels, size, size)
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

// Render the concentric iris, reflection and status segments at construction
// time so they mip-filter to a single bright point on a distant target.
function lensMap(kind: Variant) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (((i % size) + 0.5) * 2) / size - 1
    const y = ((Math.floor(i / size) + 0.5) * 2) / size - 1
    const r = Math.sqrt(x * x + y * y)
    const a = Math.atan2(y, x)
    const rim = Math.exp(-Math.abs(r - 0.934) * 24)
    const groove = Math.sin(92 * a) * 0.02
    let light = 0.1 + 0.86 * Math.exp(-r * r * 3.8) + 0.46 * rim + groove
    if (r > 0.94 && r < 0.99 && Math.abs(Math.sin(2 * a + 0.11)) > 0.105) light = 1.13
    if (r > 0.8 && r < 0.85 && Math.cos(36 * a) > -0.7) light += 0.25
    if (r > 0.59 && r < 0.633) light = 0.94
    if (r > 0.45 && r < 0.5) light += 0.38
    const spec = 0.36 * Math.exp(-Math.abs(Math.hypot(x - 0.16, y + 0.21) - 1.07) * 45) * Math.max(0, y - x)
    const hotspot = Math.exp(-Math.pow(r * 3.53, 3))
    const rgb = [
      light + spec + hotspot,
      light ** 4 * 0.11 + spec + hotspot * 1.55,
      light * 0.06 + spec + 0.98 * hotspot,
    ]
    if (kind === 'sniper') {
      rgb.reverse()
      rgb[1] += light * 0.57
    } else if (kind === 'interceptor') rgb[1] += light * 0.58
    for (let j = 0; j < 3; j++) pixels[i * 4 + j] = r > 1.11 ? 255 : Math.min(255, 255 * rgb[j])
    pixels[i * 4 + 3] = 255
  }
  const map = dataMap(pixels, size)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// Seeded scuff texture and an additive lens glint, shared across waves.
function texture(size: number, flare: boolean) {
  const pixels = new Uint8Array(size * size * 4)
  let seed = 3097
  const noise = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) * 2) / size - 1
    const y = (Math.floor(i / size) * 2) / size - 1
    const r = Math.sqrt(x * x + y * y)
    const luma = flare ? 255 : 204 + noise() * 51 - (noise() < 0.016 ? 102 : 0)
    const glow = 0.72 * Math.exp(-r * 5.4) + 0.8 * Math.exp(-Math.abs(y) * 83 - Math.abs(x) * 3)
    pixels[4 * i] = pixels[4 * i + 1] = pixels[4 * i + 2] = luma
    pixels[4 * i + 3] = flare ? Math.min(255, glow * 255) : 255
  }
  return dataMap(pixels, size)
}

export function createDrone(kind: Variant, library?: PatrolLibrary) {
  const heavy = kind === 'heavy',
    interceptor = kind === 'interceptor',
    sniper = kind === 'sniper'
  const model = (chassis[kind] ??= buildChassis(kind))
  const root = new THREE.Group()
  root.scale.setScalar(heavy ? heavyScale : 1)
  const proxy = new THREE.Group()
  const airframe = new THREE.Group()
  airframe.add(proxy)
  let production: ReturnType<PatrolLibrary['mount']>
  root.add(airframe)
  const armor = new THREE.MeshPhongMaterial({
    map: (paintMap ??= texture(128, false)),
    vertexColors: true,
    shininess: 43,
    specular: 0x5b6670,
    emissive: 0x10161e,
  })
  const lens = heavy ? 'scout' : kind
  const optics = new THREE.MeshBasicMaterial({ map: (eyes[lens] ??= lensMap(lens)), vertexColors: true, fog: false })
  proxy.add(new THREE.Mesh(model.hull, armor), new THREE.Mesh(model.lit, optics))
  const fans = model.fanMounts.map((mount) => {
    const joint = new THREE.Group()
    joint.applyMatrix4(mount)
    const fan = new THREE.Mesh(model.blades, armor)
    joint.add(fan)
    proxy.add(joint)
    return fan
  })
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: (flareMap ??= texture(128, true)),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  )
  glow.position.z = 0.481
  airframe.add(glow)
  const muzzle = glow.material.clone()
  muzzle.color.setRGB(1, 0.59, 0.25)
  const bursts = [-1, 1].map((s) => {
    const burst = new THREE.Sprite(muzzle)
    burst.position.set(s * 0.25, -0.209, 0.469)
    airframe.add(burst)
    return burst
  })
  const pulse = Math.random() * tau
  let angle = pulse
  function update(time: number, dt: number, charge: number, flash: number, damage: number, power = 1) {
    const dive = interceptor ? THREE.MathUtils.smoothstep(charge, 0.39, 0.58) : 0
    angle = (angle + dt * (heavy ? 27 : 36 + dive * 38)) % tau
    // The stabiliser levels the housing during target lock, then the
    // gun mounts kick the body back against the rotors.
    const drift = Math.sin(time * 2.8 + pulse)
    airframe.rotation.z = 0.054 * drift * (1 - charge) + damage * 0.123 * Math.cos(pulse)
    airframe.rotation.x = 0.024 * Math.sin(time * 3.6 + pulse) - 0.085 * flash + 0.097 * damage + dive * 0.21
    airframe.position.z = -0.081 * flash - 0.061 * damage
    fans[0].rotation.y = angle
    fans[1].rotation.y = -angle
    muzzle.opacity = flash * 2.6
    for (const burst of bursts) {
      burst.visible = flash > 0.01
      if (burst.visible) burst.scale.setScalar(0.3 + 0.42 * flash)
    }
    const hot = charge * charge + flash * 0.47
    armor.emissive.setRGB(0.007 + damage * 0.92 + hot * 0.08, 0.013 + damage * 0.27, 0.023 + damage * 0.108)
    armor.emissive.multiplyScalar(power)
    optics.color.setRGB(1, 1 + hot * 3, 1 + hot).multiplyScalar(power)
    if (sniper) glow.material.color.setRGB(0.042 + hot * 0.22, 0.45 + hot * 0.37, 1)
    else if (interceptor) glow.material.color.setRGB(1, 0.38 + hot * 0.28, 0.026 + hot * 0.06)
    else glow.material.color.setRGB(1, 0.026 + hot * 0.29, 0.015 + hot * 0.06)
    glow.material.opacity = 0.78 + 0.13 * Math.sin(time * 4.8 + pulse) + hot * 1.5
    glow.material.opacity *= power
    glow.scale.setScalar(1.14 + hot * 1.17 + flash * 0.57)
  }
  update(0, 0, 0, 0, 0)
  function track(
    e: Enemy,
    viewer: Point,
    t: number,
    dt: number,
    power: number,
    illumination: number,
    motion: boolean,
    close: boolean,
  ) {
    if (!library || interceptor || sniper) return
    if (!production && close) {
      production = library.mount(heavy)
      if (production) airframe.add(production.craft)
    }
    if (!production) return
    production.craft.visible = close
    proxy.visible = !close
    const anchor = close ? production.head : airframe
    if (glow.parent !== anchor) anchor.add(glow)
    if (!close) return
    production.update(e, viewer, t, dt, power, illumination, motion)
    glow.material.opacity *= 0.63
  }
  return { root, update, track }
}

// Scaled in local metres, with each broken part's resting face pointing up.
export function createWreckage() {
  const duct = new Parts()
  const lens = new Parts()
  const plate = new Parts()
  const arc = tau * 0.86
  for (const side of [-1, 1]) {
    duct.add(
      new THREE.RingGeometry(0.18, 0.225, 21, 1, side > 0 ? 0 : tau - arc, arc).rotateX(-quarter * side),
      steel,
      0,
      0.054 * side,
      0,
    )
  }
  duct.add(new THREE.CylinderGeometry(0.225, 0.225, 0.108, 21, 1, true, quarter, arc), porcelain, 0, 0, 0)
  duct.add(new THREE.CylinderGeometry(0.228, 0.228, 0.022, 21, 1, true, quarter, arc), graphite, 0, 0.019, 0)
  duct.add(new THREE.CylinderGeometry(0.181, 0.181, 0.108, 21, 1, true, quarter, arc), rubber, 0, 0, 0)
  duct.add(new THREE.CylinderGeometry(0.053, 0.058, 0.097, 10), steel, 0, 0, 0)
  duct.box(graphite, 0, -0.03, 0, 0.36, 0.026, 0.036)
  for (let i = 0; i < 4; i++) {
    duct.mount.makeRotationY((i * tau) / 6 + 0.9)
    duct.box(graphite, 0, 0.004, 0.105, 0.039, 0.013, 0.115, 0.36)
    duct.box(0xc02619, 0, 0.004, 0.151, 0.04, 0.014, 0.017, 0.36)
  }
  lens.add(new THREE.CylinderGeometry(0.219, 0.188, 0.145, 20), graphite, 0, 0, 0)
  lens.add(new THREE.CylinderGeometry(0.204, 0.204, 0.022, 20), steel, 0, 0.048, 0)
  lens.add(new THREE.CylinderGeometry(0.178, 0.178, 0.041, 20), rubber, 0, 0.068, 0)
  lens.add(new THREE.RingGeometry(0.134, 0.156, 24).rotateX(-quarter), 0xbb2010, 0, 0.091, 0)
  lens.add(new THREE.CylinderGeometry(0.075, 0.11, 0.014, 16), 0x8b2811, 0, 0.098, 0)
  for (let i = 0; i < 14; i++) {
    lens.mount.makeRotationY((i * tau) / 14)
    lens.box(rubber, 0, 0.015, 0.208, 0.048, 0.084, 0.027)
  }
  plate.box(porcelain, 0, 0, 0, 0.31, 0.062, 0.13, 0, 0.01)
  plate.box(0xb92812, 0.087, 0, 0, 0.032, 0.066, 0.132)
  plate.box(graphite, -0.046, 0.031, 0, 0.122, 0.012, 0.047)
  return [duct.bake(), lens.bake(), plate.bake()]
}

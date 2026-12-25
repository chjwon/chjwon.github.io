import * as T from 'three'
import type { Mission } from './mission'
import { rescueWalkway } from './boot-scene'
import { Tile, streetAtlas } from './boulevard-art'
import { Geometry, Lights, fire } from './boulevard-mesh'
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

function district(b: Geometry, l: Lights, random: () => number) {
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
        if (shop !== undefined) b.panel(face, 18.24 * s, 5.42, mid, 8.44, 1.62, shop, 0xffffff, lit ? 0.77 : 0.13)
        b.box(18.13 * s, 4.48, mid, 0.77, 0.21, 8.735, metal)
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
        b.box(17.808 * s, 4.138, cz, 0.99, 0.279, 7.193, k % 3 === 1 ? 0x6f2829 : 0x104844)
        b.box(17.331 * s, 4.093, cz, 0.069, 0.037, 7.199, 0x987547)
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
      tower(b, x, z, 14.05, 16, 22 + random() * 73, Tile.Skyline, 0x91a8ba)
      if (j % 3 === 0) b.box(x, 34, z - 8.12 * s, 0.36, 49, 0.25, 0x646455)
    }
  }
  // A split crown and lit central mast terminate the main sightline.
  for (const s of [-1, 1]) {
    tower(b, 1 + s * 4.21, -94, 7.6, 9, 66 + s * 6, Tile.Glass, 0x7ea7bc)
    b.box(1 + s * 7.981, 39, -89.41, 0.29, 58, 0.17, 0x8397a0)
    b.box(1 + s * 4.21, 66 + s * 6, -89.46, 7.6, 0.45, 0.17, 0xbacbd2, true)
  }
}

function traffic(b: Geometry, l: Lights) {
  const poles: number[][] = []
  for (const s of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      const z = i * 16 + 6
      b.box(s * 14.78, 4.11, z, 0.161, 8.24, 0.166, metal)
      b.box(s * 14.78, 0.708, z, 0.366, 1.422, 0.366, 0x2c3641)
      b.box(s * 13.02, 8.15, z, 3.59, 0.154, 0.14, metal)
      b.box(s * 11.02, 8.11, z, 1.549, 0.22, 0.72, dark)
      const lit = (i % 2 === 0 ? 1 : -1) === s
      b.box(s * 11.02, 7.976, z, 1.476, 0.073, 0.632, lit ? 0xf5ead7 : 0x52616d, lit)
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
    for (const s of [-1, 1]) {
      b.box(14.54 * s, 3.63, z, 0.261, 7.32, 0.244, metal)
      b.box(14.54 * s, 1.15, z, 0.41, 2.3, 0.42, dark)
    }
    for (const h of [5.62, 6.17]) b.box(0, h, z, 29.11, 0.16, 0.19, metal)
    for (let x = -14; x < 15; x++) b.box(x, 5.92, z, 0.07, 0.61, 0.125, dark)
    const direction = z === -50 ? Tile.Bridge : z === 9 ? Tile.Gangnam : z === -15 ? Tile.Safety : undefined
    if (direction !== undefined) {
      const x = direction === Tile.Safety ? 0 : 3.31
      b.box(x, 6.637, z + 0.395, 6.41, 2.08, 0.159, dark)
      b.panel('z', x, 6.637, z + 0.487, 6.285, 1.957, direction, 0xffffff, direction === Tile.Safety ? 1 : 0.64)
      b.box(x, 7.72, z + 0.37, 6.39, 0.094, 0.52, metal)
    }
    for (const s of [-1, 1]) {
      const live = z === 9 || z === -50
      for (const mid of [s * 4.7, s * 10.14]) {
        b.box(mid, 5.202, z, 2.41, 0.641, 0.45, 0x08131a)
        for (let j = 0; j < 4; j++) {
          const px = mid - 0.84 + j * 0.56
          b.box(px, 5.207, z, 0.41, 0.427, 0.49, live && j === 0 ? brake : 0x23313b, true)
          if (live && j === 0) for (const f of [-1, 1]) l.add(px, 5.2, z + 0.27 * f, 1.31, brake, 0.62)
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let x = -12; x < 14; x += 4) barricade(b, x, s * 64, 3.896, 1.45, 1.13)
    for (let x = -11; x <= 11; x += 4.4)
      sedan(b, l, x, s * (68 + Math.abs(x * 0.348)), 2.056, 1.56, 4.6, metal, false, -Math.sign(x))
  }
  return poles
}

export function createBoulevard(scene: T.Scene, cover: number[][]) {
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
    bus = new Geometry(),
    beacon = new Lights()
  const headlights: number[][] = [],
    taillights: number[][] = []
  const fires: [number, number, number][] = []
  district(city, lamps, random)
  const poles = traffic(city, lamps)
  for (const [index, [x, z, w, h, d]] of cover.entries()) {
    if (d < 4) barricade(parked, x, z, w, h, d)
    else {
      const hot = [1, 4, 7].includes(index)
      const direction = x < 0 ? 1 : -1
      const color = [0x6989a7, 0x874e45, 0xe6d67c, 0x738186, 0xbac8cc][index % 5]
      const lit = [2, 5, 10, 11, 14].includes(index)
      sedan(parked, lamps, x, z, w, h, d, hot ? 0x454850 : color, lit, direction)
      if (lit)
        for (const sign of [-1, 1]) {
          const lens = x + sign * (w * 0.5 - 0.36)
          headlights.push([lens, 0.753, z + direction * (d * 0.5 + 0.042), direction])
          taillights.push([lens, 0.747, z - direction * (d * 0.5 + 0.021), direction])
        }
      if (hot) {
        fires.push([x, 0.937, z + direction * 1.51])
        lamps.add(x, 1.51, z + direction * 1.616, 4.927, 0xff4203, 0.81, 4.31)
        lamps.add(x, 1.284, z + direction * 1.546, 2.71, 0xff9c21, 0.69, 1.96)
      }
    }
  }
  rescue(bus, beacon)
  const flux = spill(fires, headlights, taillights)
  const base = lacquer(texture, noise, flux, clock, busPos, flash, true)
  const paint = lacquer(texture, noise, flux, clock, busPos, flash, false)
  const road = asphalt(cover, noise, random, flux)
  const walkway = rescueWalkway(scene, noise)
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
  coach.add(bus.mesh(paint), fore, strobe, distress, front, rear)
  const street = new T.Group()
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
        gl_FragColor=vec4(h*(.45+c*.97),1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  street.add(sky)
  const background = scene.background,
    atmosphere = scene.fog
  scene.background = new T.Color(0x142942)
  scene.fog = new T.FogExp2(0x263e57, 0.0098)
  scene.add(street, road.floor)
  return {
    setReflections: road.setReflections,
    update(m: Mission, dt: number, camera: T.PerspectiveCamera) {
      clock.value = m.time
      sky.position.copy(camera.position)
      flash.value = m.flash
      busPos.value = m.busZ
      coach.position.z = m.busZ
      // Rolling without slipping, including stops at each ambush.
      front.rotation.x = rear.rotation.x = (m.busZ - 36) / 0.452
      distress.visible = m.busHP < 35
      coach.position.y = 0.009 * Math.sin(m.time * 8)
      road.update(m.time, m.busZ, m.flash)
      walkway(m)
      key.position.x = 2 + camera.position.x * 0.13
      if (dt > 0) coach.rotation.z = 0.0024 * Math.sin(m.time * 3)
    },
    dispose() {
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
      distress.material.dispose()
      strobe.material.dispose()
      sky.material.dispose()
    },
  }
}

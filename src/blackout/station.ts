import * as THREE from 'three'
import { releaseModel } from './asset'
import { fitNightShift } from './station-shift'
import { createGuide } from './station-guide'
import { createBallast } from './ballast'
import { createMetro } from './metro'
import { Art, stationAtlas } from './station-art'
import { createStationDetails } from './station-detail'
import { damagedFixtures, tubeShader } from './station-fixtures'
import { createFloor } from './station-floor'
import {
  cableSparks,
  suspendedMist,
  emergencyLamps,
  powerShader,
  powerUniforms,
  type PowerUniforms,
} from './station-lighting'

type Face = 'x' | '-x' | 'z' | '-z' | 'y' | '-y'
type Point = [number, number, number]
const steel = 0x334854,
  deep = 0x0b1820,
  trim = 0x70838b,
  white = 0xefffff
const cyan = 0x79fff6,
  amber = 0xffb85a,
  red = 0xff422c

// Bake the structure into a few indexed buffers instead of adding thousands
// of draw calls for trim, windows, bolts, ceiling beams and fluorescent tubes.
class Batch {
  private p: number[] = []
  private uv: number[] = []
  private c: number[] = []
  private idx: number[] = []
  private color = new THREE.Color()

  quad(a: Point, b: Point, c: Point, d: Point, color: number, art: Art, shade: number) {
    const start = this.p.length / 3
    this.p.push(...a, ...b, ...c, ...d)
    this.idx.push(start, start + 1, start + 2, start, start + 2, start + 3)
    const x = (art % 4) * 0.25,
      y = 1 - Math.floor(art / 4) * 0.125
    const l = x + 0.002,
      r = x + 0.248,
      t = y - 0.002,
      bt = y - 0.123
    this.uv.push(l, bt, r, bt, r, t, l, t)
    const v = this.color.setHex(color).multiplyScalar(shade)
    const low = art === Art.Steel && a[1] !== c[1] ? 0.71 : 1
    this.c.push(v.r * low, v.g * low, v.b * low, v.r * low, v.g * low, v.b * low, v.r, v.g, v.b, v.r, v.g, v.b)
  }
  panel(axis: Face, x: number, y: number, z: number, w: number, h: number, art: Art, color = 0xffffff, shade = 1) {
    const u = w / 2,
      v = h / 2
    const k = axis[0] === '-' ? -1 : 1
    const a = u * k,
      b = v * k
    if (axis === 'x' || axis === '-x')
      this.quad([x, y - v, z + a], [x, y - v, z - a], [x, y + v, z - a], [x, y + v, z + a], color, art, shade)
    else if (axis === 'z' || axis === '-z')
      this.quad([x - a, y - v, z], [x + a, y - v, z], [x + a, y + v, z], [x - a, y + v, z], color, art, shade)
    else this.quad([x - u, y, z + b], [x + u, y, z + b], [x + u, y, z - b], [x - u, y, z - b], color, art, shade)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, lit = false) {
    this.panel('x', x + w * 0.5, y, z, d, h, Art.Steel, color, lit ? 1 : 0.72)
    this.panel('-x', x - w * 0.5, y, z, d, h, Art.Steel, color, lit ? 1 : 0.55)
    this.panel('z', x, y, z + d * 0.5, w, h, Art.Steel, color)
    this.panel('-z', x, y, z - d * 0.5, w, h, Art.Steel, color, lit ? 1 : 0.91)
    this.panel('y', x, y + h * 0.5, z, w, d, Art.Steel, color, lit ? 1 : 1.2)
    this.panel('-y', x, y - h * 0.5, z, w, d, Art.Steel, color, lit ? 1 : 0.47)
  }
  mesh(material: THREE.Material) {
    const g = new THREE.BufferGeometry()
    g.setIndex(this.idx)
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.computeVertexNormals()
    return new THREE.Mesh(g, material)
  }
}

// Local glows are additive camera-facing quads, drawn in one call. Their
// widths and falloff are in world units, so distant lamps recede naturally.
class Glows {
  private positions: number[] = []
  private hues: number[] = []
  private offsets: number[] = []
  private idx: number[] = []
  add(x: number, y: number, z: number, size: number, color: number, brightness = 0.36, width = 1) {
    const n = this.positions.length / 3
    const c = new THREE.Color(color).multiplyScalar(brightness)
    for (let i = 0; i < 4; i++) {
      this.positions.push(x, y, z)
      this.hues.push(c.r, c.g, c.b)
      this.offsets.push(i === 0 || i === 3 ? -size * width : size * width, i < 2 ? -size : size)
    }
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  mesh(grid: PowerUniforms, moving = false) {
    const g = new THREE.BufferGeometry()
    g.setIndex(this.idx)
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.hues, 3))
    g.setAttribute('offset', new THREE.Float32BufferAttribute(this.offsets, 2))
    const m = new THREE.ShaderMaterial({
      uniforms: { ...grid, moving: { value: moving } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        ${powerShader}
        uniform bool moving;
        attribute vec2 offset;
        attribute vec3 tint;
        varying vec2 uvGlow;
        varying vec3 light;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          // Pull the bloom just in front of its emitter to avoid a hard
          // intersection where a billboard meets the lamp itself.
          p.xyz*=1.-clamp(abs(offset.y)*.44/max(.01,-p.z),0.,.29);
          p.xy+=offset;
          vec2 levels=powerAt(position.xz);
          float backup=position.x>13.? .43 : position.y>4.25 ? 0. : .29;
          float gain=moving?1.:levels.x+levels.y*backup;
          if(!moving&&abs(position.y-4.34)<.001)gain*=tubeAt(position.xz);
          light=tint*gain*exp(-p.z*p.z*.0005);
          int k=gl_VertexID%4;
          uvGlow=vec2(k==0||k==3?-1.:1.,k<2?-1.:1.);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `
        varying vec2 uvGlow;
        varying vec3 light;
        void main(){
          float r=length(uvGlow);
          float a=max(0.,1.-r);
          gl_FragColor=vec4(light,a*a*a*.82);
          #include <colorspace_fragment>
        }`,
    })
    return new THREE.Mesh(g, m)
  }
}

function supports(b: Batch, glow: Glows, arriving: Batch) {
  for (let i = -3; i <= 3; i++) {
    const z = i * 12
    for (const x of [-4.5, 4.5]) {
      b.box(x, 2.78, z, 0.85, 5.6, 0.85, 0x516a71)
      for (const h of [0.74, 1.21, 1.91, 2.26, 4.14, 4.57]) {
        b.box(x, h, z, 0.858, 0.019, 0.858, 0x172b34)
        b.box(x, h + 0.014, z, 0.856, 0.012, 0.856, 0x859393)
      }
      b.box(x, 0.12, z, 1.02, 0.24, 1.02, deep)
      b.box(x, 0.26, z, 1, 0.045, 1, trim)
      b.box(x, 0.5, z, 0.91, 0.45, 0.91, 0x253d44)
      b.box(x, 2.43, z, 0.89, 0.085, 0.89, 0x99394c)
      b.box(x, 2.56, z, 0.89, 0.04, 0.89, 0x93afad)
      b.box(x, 3.18, z, 0.9, 0.9, 0.9, 0x1d2e36)
      b.box(x, 4.91, z, 1.03, 0.28, 1.03, 0x22333b)
      b.box(x, 5.13, z, 1.31, 0.19, 1.31, steel)
      b.box(x, 5.32, z, 1.68, 0.2, 1.68, deep)
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          b.box(x + 0.403 * s, 2.65, z + 0.403 * t, 0.069, 4.65, 0.069, 0x62717b)
          b.box(x + 0.405 * s, 3.2, z + 0.435 * t, 0.062, 0.94, 0.027, 0x546766)
        }
        const face = s === 1 ? 'z' : '-z'
        if (Math.sign(x) === (i % 2 ? 1 : -1)) b.panel(face, x, 3.17, z + 0.454 * s, 0.69, 0.71, Art.Gate)
        if (s > 0 && x < 0 && i === 2) b.panel(face, x, 1.565, z + 0.433, 0.68, 0.51, Art.WorkOrder)
        else if (s > 0 && x > 0 && i === 1) b.panel(face, x, 1.565, z + 0.433, 0.67, 0.46, Art.Assembly)
        else if (i === 0 && s === Math.sign(x))
          b.panel(face, x, 1.565, z + 0.433 * s, 0.62, 0.46, Art.Timetable, 0x879fa0)
        // Edge guards and reflective safety bands
        for (const t of [-1, 1]) {
          b.box(x + 0.414 * t, 1.48, z + 0.425 * s, 0.041, 1.52, 0.036, 0x829a9b)
          b.box(x + 0.414 * t, 0.91, z + 0.429 * s, 0.039, 0.27, 0.038, amber)
          b.box(x + 0.414 * t, 0.86, z + 0.434 * s, 0.043, 0.032, 0.04, deep)
        }
        if (i % 2 && s === -Math.sign(x))
          b.panel(s === 1 ? 'x' : '-x', x + 0.46 * s, 3.17, z, 0.76, 0.56, Art.Name, 0xadc4c7)
      }
      // Battery-backed floodlights above the inner faces of the columns.
      const inner = -Math.sign(x)
      b.box(x + inner * 0.62, 3.97, z, 0.52, 0.11, 0.24, deep)
      b.box(x + inner * 0.83, 3.85, z, 0.34, 0.23, 0.42, steel)
      b.box(x + inner * 0.86, 3.655, z, 0.265, 0.16, 0.36, 0xff391f, true)
      b.box(x + inner * 0.86, 3.58, z, 0.254, 0.038, 0.383, 0xffb07e, true)
      // Emergency intercom, only on the track side.
      if (x < 0 || i % 2) continue
      const s = Math.sign(x)
      b.box(x + 0.47 * s, 1.2, z, 0.092, 0.85, 0.46, 0x681918)
      b.panel(s > 0 ? 'x' : '-x', x + 0.522 * s, 1.37, z, 0.39, 0.25, Art.Warning)
      b.box(x + 0.527 * s, 1.08, z, 0.014, 0.13, 0.16, red, true)
      glow.add(x + 0.565 * s, 1.08, z, 0.25, red, 0.48)
    }
    // Boards are suspended at decision points, clear of the playable volume.
    function hang(x: number, width: number, height: number, art: Art) {
      b.box(x, 3.7, z, width + 0.1, height + 0.1, 0.21, deep)
      b.box(x, 3.64 - height * 0.5, z, width + 0.1, 0.03, 0.23, trim)
      for (const side of [-1, 1]) {
        const face = side === 1 ? 'z' : '-z'
        b.panel(face, x, 3.7, z + 0.11 * side, width, height, art)
        if (art === Art.Departure) arriving.panel(face, x, 3.7, z + 0.122 * side, width, height, Art.Incoming)
        b.box(x + width * 0.36 * side, 4.52, z, 0.041, 1.16, 0.041, steel)
      }
    }
    if (i === 2) {
      hang(-1.58, 0.91, 0.91, Art.Clock)
      hang(0.69, 3.27, 0.84, Art.Departure)
      hang(6.46, 2.65, 0.68, Art.Transfer)
    } else if (i === 0) {
      hang(-1.47, 2.73, 0.68, Art.Exit)
      hang(1.47, 2.73, 0.68, Art.Transfer)
    } else if (i === -2) {
      hang(6.47, 2.77, 0.82, Art.Departure)
    }
  }
}

function canopy(b: Batch, glow: Glows) {
  b.box(-0.25, 5.93, 0, 18.7, 0.27, 86, 0x112029)
  for (let x = -8; x <= 8; x += 2) {
    b.box(x, 5.75, 0, 0.09, 0.15, 86, 0x35494e)
    b.panel('-y', x - 0.5, 5.788, 0, 0.68, 86, Art.Bars, 0x819da2)
  }
  for (const x of [-7.93, -5.2, -0.28, 0, 0.28, 5.2, 8.21]) {
    b.box(x, 5.47, 0, 0.14, 0.17, 86, 0x15232c)
    b.box(x - 0.059, 5.43, 0, 0.032, 0.05, 86, steel)
  }
  // Cross beams and ducts.
  for (let z = -42; z <= 42; z += 3) {
    b.box(-0.25, 5.14, z, 18.7, 0.37, 0.17, deep)
    b.box(-0.25, 4.94, z, 18.7, 0.069, 0.34, 0x475d65)
    if (z % 6 === 0) b.box(-0.25, 4.84, z, 18.7, 0.105, 0.15, steel)
  }
  for (const x of [-8.32, -3.9, 3.9, 8.32]) {
    b.box(x, 4.74, 0, 0.35, 0.25, 86, steel)
    b.box(x, 4.61, 0, 0.36, 0.065, 86, deep)
    b.box(x, 4.59, 0, 0.081, 0.035, 86, 0x626d76)
  }
  for (let z = -39; z <= 39; z += 6) {
    for (const x of [-6.8, -2.7, 2.7, 6.8]) {
      const warm = x === 6.8 || (z % 15 === 0 && x < 0)
      const color = warm ? 0xffe4bd : 0xe3efe7
      b.box(x, 4.58, z, 0.43, 0.22, 4.46, 0x27343c)
      b.box(x, 4.47, z, 0.47, 0.05, 4.51, 0x506572)
      for (const dx of [-0.09, 0.09]) {
        b.box(x + dx, 4.42, z, 0.097, 0.072, 4.28, color, true)
      }
      for (const dz of [-1.66, -0.55, 0.55, 1.66]) glow.add(x, 4.34, z + dz, 0.88, color, 0.082)
      b.panel('-y', x, 5.79, z, 0.77, 5.43, Art.Steel, warm ? 0x765437 : 0x37575b)
      for (const k of [-1.81, 0, 1.81]) {
        b.box(x, 4.41, z + k, 0.45, 0.11, 0.046, 0x3d5156)
        b.box(x, 4.9, z + k, 0.04, 0.64, 0.04, 0x52636a)
      }
    }
  }
  // Exposed conduit hanging below damaged overhead cable trays.
  for (const z of [-32, -12, 6, 29]) {
    for (let k = 0; k < 3; k++) {
      const height = (u: number) => 4.67 - (0.93 + 0.13 * k) * Math.sin(u * Math.PI)
      const x = (u: number) => -7.68 + 4.42 * u
      const d = z + k * 0.076
      const hue = k === 1 ? 0x631312 : 0x061014
      for (let i = 0; i < 16; i++) {
        const a = i / 16,
          bx = (i + 1) / 16,
          ya = height(a),
          yb = height(bx)
        const p: Point = [x(a), ya, d],
          q: Point = [x(bx), yb, d]
        const r: Point = [x(bx), yb + 0.046, d],
          s: Point = [x(a), ya + 0.046, d]
        b.quad(p, q, r, s, hue, Art.Steel, 1)
        b.quad(s, r, q, p, hue, Art.Steel, 1)
        b.quad(q, p, [p[0], ya, d - 0.04], [q[0], yb, d - 0.04], hue, Art.Steel, 0.8)
      }
    }
  }
  // Emergency edge lights.
  for (let z = -36; z <= 36; z += 12) {
    const s = z % 24 ? 1 : -1
    b.box(8.53, 4.35, z, 0.26, 0.42, 0.28, deep)
    b.box(8.53, 4.11, z, 0.2, 0.2, 0.21, s > 0 ? red : amber, true)
    glow.add(8.45, 4.09, z + 0.16, 0.85, s > 0 ? red : amber, 0.29)
    glow.add(8.45, 4.09, z - 0.16, 0.85, s > 0 ? red : amber, 0.29)
  }
}

function stores(b: Batch, glow: Glows) {
  b.box(-9.18, 2.8, 0, 0.34, 5.6, 86, 0x243c49)
  b.box(-8.81, 4.28, 0, 0.47, 0.42, 86, 0x182832)
  b.box(-8.75, 0.16, 0, 0.52, 0.29, 86, 0x131e26)
  b.box(-8.67, 4.13, 0, 0.35, 0.035, 86, 0x92bcbd)
  const names = [Art.Security, null, null, Art.Convenience, null, Art.Bakery, null]
  for (const [i, name] of names.entries()) {
    const z = (i - 3) * 12
    if (name === null) {
      // Worn ceramic tile, skirting and the line 8 band continue behind fixtures.
      for (const s of [-1, 1]) b.panel('x', -8.99, 2.13, z + s * 3, 5.99, 3.94, Art.Tiles, 0x9b9c94)
      b.box(-8.97, 2.73, z, 0.04, 0.17, 11.99, 0xb6395b)
      b.box(-8.97, 2.56, z, 0.04, 0.038, 11.99, 0xedeade)
      b.box(-8.85, 0.38, z, 0.21, 0.15, 11.99, steel)
      for (const s of [-1, 1]) b.box(-8.84, 2.1, z + 5.8 * s, 0.28, 4.03, 0.22, trim)
      if (z === 36 || z === -12) {
        const art = z === 36 ? Art.Assembly : Art.Map
        b.box(-8.82, 1.56, z, 0.21, 1.58, 2.7, deep)
        b.panel('x', -8.705, 1.56, z, 2.56, 1.42, art)
        b.box(-8.72, 2.43, z, 0.39, 0.1, 2.63, steel)
        b.box(-8.6, 2.37, z, 0.09, 0.045, 2.5, 0xfffae4, true)
        glow.add(-8.58, 2.31, z, 0.6, 0xffecc6, 0.19)
      } else {
        b.box(-8.8, 1.72, z, 0.34, 1.06, 3.79, steel)
        b.panel('x', -8.61, 1.72, z, 3.63, 0.92, Art.Name)
      }
      if (z === 12 || z === -24) {
        const pos = z - 3.69
        b.box(-8.75, 1.06, pos, 0.44, 1.5, 1.29, 0x6c2520)
        for (const s of [-1, 1]) {
          b.box(-8.514, 1.06, pos + 0.31 * s, 0.039, 1.42, 0.59, 0x92342c)
          b.box(-8.477, 1.1, pos + 0.084 * s, 0.035, 0.19, 0.03, trim)
        }
        b.panel('x', -8.487, 1.56, pos, 0.54, 0.23, Art.Hose)
        b.box(-8.48, 1.34, pos, 0.06, 0.094, 0.094, red, true)
      }
      continue
    }
    b.box(-8.85, 3.42, z, 0.3, 1.07, 10.56, 0x0a1b20)
    b.panel('x', -8.69, 3.42, z, 3.6, 0.81, name, 0xccccca)
    b.box(-8.62, 2.87, z, 0.16, 0.1, 10.63, steel)
    for (const s of [-1, 1]) {
      b.panel('x', -8.675, 3.44, z + s * 3.83, 2.4, 0.82, Art.Bars)
      b.box(-8.74, 1.65, z + s * 5.51, 0.44, 3.28, 0.63, 0x405361)
      b.box(-8.73, 1.48, z + 2.02 * s, 0.57, 2.83, 0.12, steel)
      b.panel('x', -8.995, 1.5, z + 3.64 * s, 3.08, 2.74, Art.Shutter)
    }
    if (name !== Art.Convenience) {
      b.panel('x', -8.96, 1.48, z, 4.22, 2.69, Art.Shutter)
      if (name === Art.Security) b.panel('x', -8.94, 1.59, z, 1.4, 0.52, Art.Closed, 0xb6b5b0)
    } else {
      b.panel('x', -8.975, 1.42, z, 4.18, 2.55, Art.Shop)
      for (let j = -1; j <= 1; j++) {
        b.box(-8.72, 1.44, z + j * 1.11, 0.14, 2.8, 0.066, steel)
        b.box(-8.63, 1.43, z + j * 1.11, 0.051, 0.53, 0.074, trim)
      }
      b.box(-8.71, 0.47, z, 0.14, 0.138, 4.1, deep)
      b.box(-8.71, 2.36, z, 0.14, 0.096, 4.1, steel)
      b.box(-8.76, 2.53, z, 0.05, 0.05, 3.94, 0xecffff, true)
    }
  }
}

function debris(b: Batch, rng: () => number) {
  // Crumpled timetables, fliers and loose tickets in irregular groups.
  const paper = [Art.Timetable, Art.Map, Art.Steel, Art.Steel, Art.Steel]
  for (let i = 0; i < 26; i++) {
    const tx = rng() * 12.9 - 6.7,
      tz = rng() * 79 - 39
    for (let k = 0; k < 6; k++) {
      const size = 0.035 + rng() * 0.115
      const x = tx + (rng() - 0.5) * 2.43,
        z = tz + (rng() - 0.5) * 3.82
      const a = rng() * Math.PI * 2,
        u = Math.cos(a) * size,
        v = Math.sin(a) * size
      const h = 0.002 + 0.0004 * k
      const corner = (s: number, t: number, dh = 0): Point => [x + s * u - t * v, h + dh, z + s * v + t * u]
      const art = paper[Math.floor(rng() * paper.length)]
      b.quad(
        corner(-1, 0.75),
        corner(1, 0.75),
        corner(1, -0.75, rng() * 0.027),
        corner(-1, -0.75),
        0xbde2e6,
        art,
        0.54 + rng() * 0.7,
      )
    }
  }
}

function track(b: Batch, glow: Glows) {
  b.box(0, -0.36, 0, 18, 0.699, 86, 0x26323b)
  b.box(12.5, -1.61, 0, 7, 0.13, 168, deep)
  for (const x of [10.6, 12.15]) {
    b.box(x, -1.26, 0, 0.13, 0.2, 168, steel)
    b.box(x, -1.15, 0, 0.21, 0.033, 168, trim)
  }
  for (let z = -68; z <= 68; z += 1.12) b.box(11.42, -1.44, z, 4.51, 0.15, 0.32, 0x27353b)
  b.box(8.89, 0.012, 0, 0.17, 0.046, 86, trim)
  b.box(8.59, 0.009, 0, 0.105, 0.013, 86, 0xdbad51)
  b.box(7.69, 0.009, 0, 0.045, 0.018, 86, 0xc5b58f)
  for (let z = -42; z <= 42; z += 2) {
    b.panel('y', 8.07, 0.018, z, 0.44, 1.96, Art.Tactile, 0xc7b8a2)
    b.box(8.78, 0.022, z, 0.075, 0.023, 0.49, amber, true)
  }
  for (let z = -42; z <= 42; z += 6) {
    b.box(15.1, 0.69, z, 0.18, 2.06, 0.18, steel)
    b.box(15.1, 1.78, z, 0.19, 0.17, 0.19, 0xff4021, true)
    glow.add(14.95, 1.81, z, 0.61, red, 0.31)
  }
  for (const y of [0.25, 0.61, 0.97, 1.44]) b.box(15.1, y, 0, 0.08, 0.07, 92, trim)
  for (const side of [-1, 1]) {
    const z = 43 * side
    b.box(0, 0.48, z, 18, 0.95, 0.13, steel)
    b.box(0, 1.33, z, 18, 0.095, 0.16, trim)
    for (let j = -8; j <= 8; j++) b.box(j, 1.15, z, 0.064, 0.42, 0.072, steel)
    for (const x of [side * 5]) {
      b.box(x, 2, z, 0.19, 2.12, 0.14, steel)
      b.box(x, 2.7, z, 1.99, 0.98, 0.18, deep)
      b.panel(side === 1 ? '-z' : 'z', x, 2.7, z - 0.095 * side, 1.88, 0.88, side > 0 ? Art.Closed : Art.Emergency)
      glow.add(x, 2.67, z - 0.14 * side, 0.84, red, 0.17, 1.4)
    }
  }
}

function skyline(b: Batch, glow: Glows, rng: () => number) {
  function tower(x: number, z: number, width: number, height: number, office: boolean) {
    const y = height * 0.5 - 9
    const panel = office ? Art.Window : Art.Facade
    const hue = office ? 0x8497a1 : 0x647789
    b.box(x, y, z, width, height, width, 0x162530)
    for (let h = -15; h < height - 21; h += 11.5) {
      b.box(x, h - 0.5, z, width + 0.21, 0.42, width + 0.21, 0x253647)
      b.panel('-x', x - width * 0.5 - 0.035, h + 4.7, z, width * 0.9, 10.3, panel, hue)
      b.panel(z < 0 ? 'z' : '-z', x, h + 4.7, z - Math.sign(z) * (width * 0.5 + 0.035), width * 0.89, 10.3, panel, hue)
    }
    const top = height - 9
    for (let k = -1; k <= 1; k++) {
      b.box(x - width * 0.5, y, z + k * width * 0.44, 0.35, height, 0.29, 0x1a2c38)
    }
    b.box(x, top, z, width + 0.17, 0.47, width + 0.17, 0x374955)
    b.box(x, top + 1, z, width * 0.62, 2, width * 0.74, deep)
    b.box(x, top + 3, z, 0.21, 3, 0.21, steel)
    b.box(x, top + 4.5, z, 0.16, 0.19, 0.15, red, true)
    glow.add(x, top + 4.5, z, 0.96, red, 0.74)
  }
  for (let i = -5; i <= 5; i++) {
    tower(29 + rng() * 10, i * 14 + 0.2, 7 + rng() * 5, 15 + Math.floor(rng() * 4) * 10, i % 2 !== 0)
    tower(46 + rng() * 16, i * 18 + 1, 13 + rng() * 4, 41 + rng() * 34, false)
  }
  for (const s of [-1, 1]) {
    for (let j = -1; j <= 1; j++) tower(j * 14, s * (61 + rng() * 9), 9 + rng() * 3, 21 + rng() * 31, j === 1)
    for (let j = -2; j <= 2; j++) tower(j * 17 + 4, s * (77 + rng() * 8), 14 + rng() * 2, 40 + rng() * 66, false)
  }
}

function carriage() {
  const b = new Batch(),
    glow = new Glows()
  const paint = 0x8ca9af
  // Four 24 m coaches. The leading side is +Z. The third door on the
  // platform is a real aperture with an interior and two sliding leaves.
  for (let center = -36; center <= 36; center += 24) {
    b.box(11.25, 3.32, center, 3.45, 0.52, 23.78, steel)
    b.box(11.25, 3.07, center, 3.58, 0.25, 23.76, paint)
    b.box(11.25, 0.01, center, 3.5, 0.21, 23.7, deep)
    b.box(11.25, 0.121, center, 3.5, 0.045, 23.68, trim)
    b.box(12.95, 1.63, center, 0.07, 2.97, 23.62, steel)
    b.box(9.56, 2.64, center, 0.12, 0.61, 23.68, paint)
    b.box(9.48, 2.96, center, 0.13, 0.07, 23.68, 0xc3e6e5)
    b.box(9.48, 2.44, center, 0.12, 0.08, 23.68, 0xc73261)
    b.box(9.66, 3.35, center, 0.16, 0.08, 23.7, 0x1c3442)
    for (const side of [-1, 1]) {
      b.box(11.23, 1.52, center + side * 11.84, 3.35, 2.95, 0.14, 0x25313a)
      b.box(11.2, -0.37, center + side * 7, 2.56, 0.77, 3.61, deep)
    }
    for (let offset = -9; offset <= 9; offset += 6) {
      const z = center + offset
      const open = z === -33
      for (const s of [-1, 1]) {
        const w = 1.96,
          mid = z + s * 2.01
        b.box(9.54, 1.17, mid, 0.08, 2.37, w, paint)
        b.box(9.48, 1.61, mid, 0.06, 1.23, w, deep)
        b.box(9.441, 2.25, mid, 0.04, 0.046, w, 0x899fa2)
        b.box(9.41, 0.98, mid, 0.12, 0.053, w, 0x788a91)
        for (let j = 0; j < 4; j++) b.box(9.438, 0.39 + j * 0.041, mid, 0.029, 0.03, w, 0x45535c)
        b.panel('-x', 9.444, 1.61, mid, w - 0.15, 1.06, Art.Interior, 0xb6d6dd)
        b.box(9.43, 0.74, mid, 0.07, 0.24, w, 0xc13360)
        b.box(9.41, 0.29, mid, 0.07, 0.051, w, 0x43555a)
        b.box(9.45, 1.18, z + s * 1.01, 0.14, 2.24, 0.075, steel)
        b.box(9.43, 2.28, z + s * 0.87, 0.1, 0.095, 0.135, open ? cyan : red, true)
      }
      if (open) {
        b.panel('-x', 9.477, 2.68, z, 1.64, 0.41, Art.Board)
        b.panel('-x', 12.9, 1.51, z, 7, 2.78, Art.Interior)
        b.box(11.01, 2.89, z, 2.5, 0.12, 3.15, white, true)
        b.box(9.45, 0.12, z, 0.56, 0.08, 1.99, amber, true)
        for (let j = 0; j < 17; j++) b.box(9.21, 0.14, z - 0.91 + j * 0.114, 0.025, 0.057, 0.055, deep)
        for (const s of [-1, 1]) {
          b.box(9.29, 1.37, z + s * 1.04, 0.046, 1.96, 0.051, cyan, true)
          glow.add(9.19, 1.33, z + s * 1.04, 0.73, cyan, 0.12)
        }
        b.panel('y', 11, 0.149, z, 3, 5, Art.Steel, 0xa6ced3)
        for (const s of [-1, 1]) {
          b.box(10.8, 1.45, z + s * 0.86, 0.053, 2.67, 0.053, 0xcfdbde)
          b.box(11.7, 0.51, z + s * 1.06, 0.71, 0.54, 1.38, 0x215773)
        }
        glow.add(9.2, 2.66, z, 1.75, cyan, 0.45)
      } else {
        b.panel('-x', 9.39, 1.19, z, 1.96, 2.25, Art.TrainDoor)
        b.panel('-x', 9.477, 2.68, z, 1.71, 0.41, offset < 0 ? Art.Coach : Art.Train)
      }
    }
  }
  b.box(11.25, 1.58, 48, 3.41, 2.9, 0.29, paint)
  b.box(11.25, 1.81, 48.16, 3.27, 1.92, 0.12, deep)
  b.panel('z', 11.25, 2.41, 48.226, 2.1, 0.52, Art.Train)
  for (const s of [-1, 1]) {
    const x = 11.25 + 1.21 * s
    b.box(x, 0.68, 48.23, 0.6, 0.25, 0.12, white, true)
    b.box(x, 0.41, 48.23, 0.36, 0.09, 0.08, amber, true)
    glow.add(x, 0.68, 48.46, 2.65, 0xffedc4, 0.88)
    glow.add(x, 0.68, 48.48, 0.36, white, 0.88, 5)
  }
  const leaf = new Batch()
  leaf.box(9.39, 1.22, 0, 0.09, 2.22, 0.975, paint)
  leaf.box(9.33, 1.56, 0, 0.08, 1.04, 0.71, deep)
  leaf.box(9.32, 0.72, 0, 0.08, 0.24, 0.975, 0xcb2c56)
  leaf.panel('-x', 9.283, 1.54, 0, 0.61, 0.91, Art.Interior, 0x7f9b9f)
  return { body: b, glow, leaf }
}

export function createStation(scene: THREE.Scene, camera?: THREE.PerspectiveCamera) {
  // Repeatable city lights and surface grain across restarts.
  let seed = 127
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  scene.background = new THREE.Color(0x19252b)
  scene.fog = new THREE.FogExp2(0x19252b, 0.017)
  const sky = new THREE.HemisphereLight(0xb0e8ff, 0x486a7f, 1.36)
  const key = new THREE.DirectionalLight(0xdcfeff, 2.08)
  key.position.set(6, 12, 3)
  const rim = new THREE.DirectionalLight(0xff8b5e, 1.1)
  rim.position.set(-8, 4, -6)
  scene.add(sky, key, rim)
  const grid = powerUniforms(scene.fog.color)
  const haze = emergencyLamps(grid)
  const fixtures = damagedFixtures(scene, grid)
  const tex = stationAtlas(rng)
  const floor = createFloor(scene, rng, grid)
  const material = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true })
  // Fixed light placement keeps the station architecture to a single
  // opaque draw. The train picks up the same moving light and shadow bands.
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, grid, { stationRelief: floor.relief })
    shader.vertexShader =
      tubeShader +
      'varying vec3 stationPos,stationLocal,stationNormalWS;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        stationLocal=position;
        stationPos=(modelMatrix*vec4(position,1.)).xyz;
        stationNormalWS=mat3(modelMatrix)*normal;
        // Collapse only the two lit glass diffusers. Retain housing,
        // hangers and end plates for the suspended remains.
        if(damagedTubes&&abs(position.y-4.42)<.04&&color.r>.4&&tubeAt(position.xz)<.5)
          transformed=vec3(0.);`,
      )
    shader.fragmentShader =
      powerShader +
      'uniform sampler2D stationRelief;\n' +
      'varying vec3 stationPos,stationLocal,stationNormalWS;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 p=stationPos;
      vec2 state=powerAt(p.xz);
      float mains=state.x*(.35+.65*tubePool(p.xz));
      float backup=state.y;
      float level=max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b);
      float standard=1.-smoothstep(.24,.79,level);
      if(abs(p.x)<13. && abs(p.z)<46.) {
        float lane=abs(mod(p.z,6.)-3.);
        float pool=smoothstep(1.85,3.,lane);
        float alt=cos(.24*p.z-.27*p.x)*.18;
        float cyan=exp(-abs(p.y-3.7)*1.8);
        float led=exp(-abs(p.y-2.8)*2.)*smoothstep(6.,9.,-p.x);
        float alarm=exp(-length(vec3(p.x-8.5,p.y-4.1,mod(p.z+3.,12.)-6.))*.66);
        vec3 cool=vec3(.34,.46,.48);
        vec3 tint=vec3(.77+alt-pool*.41)+cool*(cyan*.8+led*.7)+vec3(2.4,.41,.14)*alarm;
        tint*=.33+.67*smoothstep(.02,1.41,p.y);
        if(p.y<.04) tint=max(tint,vec3(.42));
        // Isolate surface types by atlas cell. Signs and displays retain
        // their sharp ink, and relief travels with each moving carriage.
        vec2 cell=floor(vMapUv*vec2(4.,8.));
        float id=cell.x+4.*(7.-cell.y);
        vec3 n=stationNormalWS;
        vec3 axis=abs(n);
        vec2 face=vec2(stationLocal.x*(1.-axis.x)+stationLocal.z*axis.x,
                       stationLocal.y*(1.-axis.y)+stationLocal.z*axis.y);
        float ceramic=float(id==${Art.Tiles}.);
        float shutter=float(id==${Art.Shutter}.);
        float iron=float(id==${Art.Steel}.||id==${Art.Bars}.);
        float strip=float(id==${Art.Tactile}.);
        float worn=(ceramic+iron+shutter+strip)*standard;
        vec3 relief=texture2D(stationRelief,face*.73).rgb;
        vec3 runoff=texture2D(stationRelief,face*vec2(.21,.031)).rgb;
        float grime=smoothstep(.38,.68,1.-runoff.b+.25*(.5-relief.b));
        float wetness=(grime*.54+.38*smoothstep(4.,9.,p.x))*worn;
        float floorLine=exp(-abs(p.y-.34)*3.6)*smoothstep(6.,8.8,-p.x);
        float drip=(.19+.32*floorLine+.14*ceramic)*grime;
        float speckle=clamp(1.+(relief.b-.52)*.83,.47,1.39);
        vec3 weather=mix(vec3(1.),vec3(.55,.477,.38),drip*1.35);
        float stripPhase=fract(vMapUv.x*20.);
        float contact=mix(1.,.72+.28*smoothstep(.01,.17,stripPhase),strip);
        vec3 mapColor=diffuseColor.rgb*mix(vec3(1.),weather*speckle*contact,worn);
        // Glazed tile rolls into dark grout. Lath ridges break the
        // rolling shutters' long highlights into individual strips.
        vec2 tile=fract(vMapUv*vec2(24.,48.))-.5;
        vec2 bead=sign(tile)*smoothstep(.435,.5,abs(tile));
        float groove=sin(vMapUv.y*1608.495);
        vec2 bump=(relief.rg-.5)*(.059+.058*wetness);
        bump+=ceramic*.084*bead;
        bump.y+=shutter*groove*.21;
        bump.x+=strip*sin(stripPhase*6.283)*.158;
        vec3 tangent=vec3(1.-axis.x,0.,axis.x);
        vec3 bitangent=vec3(0.,1.-axis.y,axis.y);
        n=normalize(n+worn*(tangent*bump.x+bitangent*bump.y));
        vec3 lit=mapColor*mix(vec3(1.),tint,standard);
        float dz=mod(p.z+6.,12.)-6.;
        vec3 lamp=vec3(abs(p.x)-3.64,p.y-3.65,dz);
        float radiance=exp(-1.27*length(lamp*vec3(.76,1.,.8)));
        float rim=exp(-abs(p.y-4.7)*.92-abs(dz)*.38);
        float spill=exp(-abs(p.y-3.34)*1.47-abs(abs(p.x)-4.5)*1.19);
        float edge=smoothstep(1.,9.,p.x);
        // Cool spill from the track mixes with the recessed red lamp wash.
        vec3 blue=vec3(.29,.41,.52)*(.16+edge*.26+.21*spill);
        vec3 warm=vec3(1.,.16,.043)*(radiance*2.24+rim*.14);
        float signMask=smoothstep(.04,.38,level)*step(p.y,4.21);
        vec3 evac=mapColor*(blue+warm)+warm*.013;
        evac+=mapColor*signMask*.26;
        if(p.y>4.25)evac*=.12+.88*standard;
        if(p.x>9.24) evac+=lit*.57;
        // Couple the floor wash to the structure. Steel and glazing pick
        // up the tube nearest to the reflected ray, with grazing Fresnel.
        vec3 view=normalize(cameraPosition-p);
        vec3 ray=reflect(-view,n);
        float fresnel=pow(clamp(1.-dot(n,view),0.,1.),3.);
        vec3 field=stationField(p.xz,state);
        float windows=sideLight(p)*(mains*.8+backup);
        vec3 trackLight=vec3(.32,.45,.58)*windows;
        vec3 fieldTint=mix(vec3(.46),vec3(.98),smoothstep(.2,2.6,p.y));
        vec3 diffuse=lit*(.006+.51*mains)+backup*evac;
        diffuse+=(field*fieldTint+trackLight*max(.036,dot(n,vec3(.85,.47,-.23))))*(mapColor+.016)*standard;
        // The wall wash falls off across shutter slats and beam undersides.
        float store=exp(-abs(p.x+8.8)*1.1-abs(p.y-2.76)*1.53);
        vec3 storefront=mix(vec3(.46,.53,.62),vec3(.84,.56,.29),1.-smoothstep(5.,6.,abs(mod(p.z+18.,36.)-18.)));
        diffuse+=store*storefront*(mapColor*.85+.013)*(mains+backup*.57);
        vec3 specLight=vec3(0.);
        if(abs(ray.y)>.014 && (4.41-p.y)*ray.y>0.){
          vec2 high=p.xz+ray.xz*(4.41-p.y)/ray.y;
          vec2 tube=vec2(abs(abs(high.x)-2.7),abs(abs(high.x)-6.8));
          float mask=exp(-min(tube.x,tube.y)*3.8)*smoothstep(.18,.85,abs(mod(high.y,6.)-3.));
          specLight+=mask*tubeAt(high)*mains*(high.x>5.?vec3(1.,.72,.48):vec3(.76,.86,.9));
          vec2 battery=p.xz+ray.xz*(3.66-p.y)/ray.y;
          vec2 lensDelta=vec2(abs(battery.x)-3.64,mod(battery.y+6.,12.)-6.);
          specLight+=backup*vec3(1.,.072,.022)*exp(-length(lensDelta)*1.74)*step(0.,(3.66-p.y)*ray.y);
        }
        float nearTrack=smoothstep(6.,9.,p.x);
        specLight+=(vec3(.12,.19,.24)*edge*(.58+.42*cos(p.z*1.047))+warm*.34+field*.27)*(mains+backup);
        // Cool strips rake across the glazed wall. Recesses where the
        // deck meets the support grid collect dirt and receive less bounce.
        float nearSoffit=smoothstep(4.88,5.78,p.y);
        float gridEdge=abs(mod(p.z+1.5,3.)-1.5);
        float cavity=nearSoffit*exp(-gridEdge*3.3);
        diffuse*=1.-worn*(.48*cavity+.32*floorLine);
        float sheen=1.+worn*(.28+wetness+.54*ceramic-.46*strip);
        diffuse+=specLight*(.03+.33*fresnel)*(.14+.86*standard)*sheen;
        diffuse+=(field+trackLight+warm*backup)*worn*wetness*.08*fresnel;
        diffuse+=vec3(1.,.77,.52)*headlamp(p)*(mapColor+.14);
        if(p.x>9.24) {
          float carriageRail=.5+.5*cos(p.z*1.047);
          diffuse+=nearTrack*(.48+.52*carriageRail)*mapColor*vec3(.16,.25,.28);
        }
        // Emissive tube diffuser and emergency lens peak above diffuse white.
        bool lens=all(lessThan(abs(lamp),vec3(.149,.095,.197)));
        if(lens)diffuse=vec3(1.75,.22,.075)*backup*(1.+.35*step(p.y,3.60))+vec3(.093,.023,.014)*mains;
        if(abs(p.y-4.42)<.04&&level>.4)diffuse=mapColor*(1.63*mains+.018*backup);
        diffuse+=vec3(.28,.64,1.)*(arcGlow(p)*backup+fault(p))*(mapColor*4.+.082);
        diffuseColor.rgb=diffuse+flare(p)*vec3(1.,.45,.17)*(.29+mapColor);
      }else {
        diffuseColor.rgb*=(.72+.25*cos(p.y*1.56+p.x*.09))*(.056+.944*mains+backup*.58);
      }`,
      )
  }
  createStationDetails(scene, grid)
  const b = new Batch(),
    glow = new Glows(),
    incoming = new Batch()
  canopy(b, glow)
  supports(b, glow, incoming)
  stores(b, glow)
  track(b, glow)
  skyline(b, glow, rng)
  debris(b, rng)
  const station = b.mesh(material)
  const lights = glow.mesh(grid)
  const boards = incoming.mesh(material)
  boards.visible = false
  const shift = fitNightShift(scene, grid, camera)
  const guide = createGuide(scene, grid)
  const ballast = createBallast(scene, grid)
  const sparks = cableSparks(grid, rng)
  const mist = suspendedMist(grid, rng)
  scene.add(mist)
  scene.add(station, lights, boards, haze, sparks)

  const coach = new THREE.Group()
  const { body, glow: headlights, leaf } = carriage()
  const left = leaf.mesh(material),
    right = left.clone()
  const lamps = headlights.mesh(grid, true),
    shell = body.mesh(material)
  coach.add(shell, lamps, left, right)
  const trainReady = createMetro(coach, left, right, grid)
  coach.position.z = -115
  scene.add(coach)
  let open = 0,
    previous = -1,
    priorTime = -1,
    aStart = 0,
    bStart = 0
  const blackout = new THREE.Color(0x07121b),
    normal = new THREE.Color(0x19252b),
    emergency = new THREE.Color(0x0f1821)
  const fog = scene.fog.color,
    bg = scene.background
  return {
    ready: Promise.all([floor.ready, trainReady, ballast.ready, shift.ready]),
    cut: [ballast.root, sparks],
    splash: floor.splash,
    clearWaves: floor.clearWaves,
    grid,
    setReflections(enabled: boolean) {
      floor.setReflections(enabled)
      mist.visible = enabled && grid.arcs.value > 0
    },
    // Sample the same bank and six-metre bay as powerAt in the surface shader.
    illumination(x: number, z: number) {
      const bay = Math.floor(z / 6) * 6 + 3
      const { y: a, z: b } = grid.circuit.value
      const ramp = (time: number, node: number) =>
        THREE.MathUtils.smoothstep(time - Math.abs(bay - node) * 0.014, 0, 0.23)
      return THREE.MathUtils.lerp(ramp(a, 13), ramp(b, -16), THREE.MathUtils.smoothstep(x, -1.85, 1.85))
    },
    update(
      time: number,
      dt: number,
      power: number,
      train: number,
      departing = false,
      intro = 1,
      muzzle?: THREE.Vector3,
      flash = 0,
      brokenLights?: ReadonlySet<number>,
      route = -1,
      transmission: number | null = null,
    ) {
      if (previous < 0 || time < priorTime || power < previous) {
        previous = power
        aStart = bStart = time - 2
      }
      if (previous < 1 && power >= 1) aStart = time
      if (previous < 2 && power >= 2) bStart = time
      priorTime = time
      previous = power
      const a = power >= 1 ? time - aStart : -1,
        b = power >= 2 ? time - bStart : -1
      grid.circuit.value.set(intro, a, b, time)
      fixtures.update(brokenLights)
      ballast.update()
      shift.update(transmission)
      guide(route)
      sparks.visible = grid.arcs.value > 0 && intro > 0.326 && a < 1.01
      grid.muzzleLight.value.set(muzzle?.x ?? 0, muzzle?.y ?? 0, muzzle?.z ?? 0, muzzle ? flash : 0)
      const smooth = THREE.MathUtils.smoothstep
      const initial = 1 - smooth(intro, 0.2, 0.36)
      const restored = 0.5 * (smooth(a, 0, 1) + smooth(b, 0, 1))
      const full = Math.max(initial, restored)
      const battery = smooth(intro, 0.52, 0.75)
      fog.copy(blackout).lerp(emergency, battery).lerp(normal, full)
      bg.copy(fog)
      const gain = 0.035 + 0.61 * battery * (1 - full) + 0.965 * full
      key.intensity = 2.08 * gain
      rim.intensity = 1.1 * gain
      sky.intensity = (1.36 + restored * 0.24) * gain
      boards.visible = power >= 2 && train > 0 && !departing
      coach.position.z = 115 * (train - 1)
      grid.carriage.value = coach.position.z
      coach.visible = Math.abs(coach.position.z) < 95
      // A through train crosses 1 without stopping, keeping its doors shut.
      open = departing ? Math.max(0, open - dt * 1.35) : train === 1 && power === 2 ? Math.min(1, open + dt * 1.16) : 0
      floor.update(time, train > 0 && train < 2 && open === 0, open)
      const spread = 0.502 + THREE.MathUtils.smoothstep(open, 0.1, 1)
      left.position.z = -33 - spread
      right.position.z = -33 + spread
    },
    dispose() {
      releaseModel(coach)
      scene.remove(sky, key, rim, station, lights, boards, coach, haze, sparks)
      sparks.geometry.dispose()
      sparks.material.dispose()
      fixtures.dispose()
      floor.dispose()
      grid.stationNormal.value.dispose()
      grid.stationBackup.value.dispose()
      // The platform and carriage share the atlas and its material.
      for (const mesh of [station, lights, boards]) mesh.geometry.dispose()
      lights.material.dispose()
      haze.material.dispose()
      haze.geometry.dispose()
    },
  }
}

import * as T from 'three'
import { configureSky, createCity } from './city'
import {
  adjacent,
  atlas,
  checkpoints,
  faces,
  gateS,
  goalFace,
  isDream,
  markCount,
  pathAt,
  roadCodes,
  space,
  splitControls,
  wheel,
  type Edge,
  type Face,
  type Path,
  type State,
  type Event,
  type Space,
} from './puzzle'
import type { Settings } from './interface'
import { drawDiagram } from './diagram'
import { deckLight, streetLights } from './lighting'
import {
  afterglow,
  arrival,
  dreamStreet,
  footprints,
  liveStreet,
  releaseLights,
  sameEdge,
  shutterHeight,
  stationPlacement,
  type Street,
} from './release'
import { Art } from './cinema-art'

const pi = Math.PI,
  quarter = pi / 2
const Z = new T.Vector3(0, 0, 1)
const angle = (f: Face) => faces.indexOf(f) * quarter
const local = (f: Face, u: number, h: number, s: number, x = 0, y = 0) =>
  new T.Vector3(u, h - 4, 10 - s).applyAxisAngle(Z, angle(f)).add(new T.Vector3(x, 4 + y, 0))
const smooth = (v: number) => v * v * (3 - 2 * v)
const faceColors = [0x64ecda, 0xffc17d, 0xff8f88, 0xa1baff]
const hardware = 0x243644,
  bronze = 0xba7951,
  cream = 0xffecc5
const white = 0xfff9de
const block = () => new T.BoxGeometry(1, 1, 1)

export function disposeObject(root: T.Object3D) {
  const materials = new Set<T.Material>(),
    geometries = new Set<T.BufferGeometry>()
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) geometries.add(o.geometry)
      if (o instanceof T.InstancedMesh) o.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
    }
  })
  for (const g of geometries) g.dispose()
  for (const m of materials) {
    if ('map' in m && m.map instanceof T.Texture) m.map.dispose()
    if (m instanceof T.MeshStandardMaterial) m.emissiveMap?.dispose()
    m.dispose()
  }
  root.removeFromParent()
}
function canvasMap(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function print(
  parent: T.Object3D,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  flat = false,
) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.15, side: T.DoubleSide }),
  )
  mesh.position.set(x, y, z)
  if (flat) mesh.rotation.x = -pi / 2
  parent.add(mesh)
  return mesh
}
function label(text: string, accent: string, caption = '', scale = 1) {
  return canvasMap(512 * scale, 176 * scale, (c) => {
    c.scale(scale, scale)
    c.fillStyle = '#132b38'
    c.fillRect(0, 0, 512, 176)
    c.strokeStyle = accent
    c.lineWidth = 4
    c.strokeRect(8, 8, 496, 160)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = accent
    c.font = 'bold 84px sans-serif'
    c.fillText(text, 256, caption ? 68 : 91, 452)
    if (caption) {
      c.font = '500 30px monospace'
      c.fillStyle = '#ffeed1'
      c.fillText(caption, 256, 135, 466)
    }
  })
}
function tiles(layer: number) {
  const map = canvasMap(512, 512, (c) => {
    c.fillStyle = layer === 2 ? '#c0d4d9' : layer ? '#ecce9e' : '#465866'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 128,
          y = j * 128
        c.fillStyle = 'rgba(250,237,216,' + (0.05 + Math.random() * 0.08) + ')'
        c.fillRect(x + 1, y + 1, 125, 125)
        c.strokeStyle = layer ? '#625f5b66' : '#111d2a66'
        c.lineWidth = 2
        c.strokeRect(x, y, 128, 128)
        c.fillStyle = '#ffffff22'
        c.fillRect(x + 2, y + 2, 122, 2)
        for (const n of [6, 120])
          for (const m of [6, 120]) {
            c.beginPath()
            c.arc(x + n, y + m, 1.65, 0, 2 * pi)
            c.fillStyle = '#14272f99'
            c.fill()
          }
      }
    for (let i = 0; i < 6500; i++) {
      c.fillStyle = i % 2 ? '#ffffff10' : '#0c1a2815'
      c.fillRect(Math.random() * 512, Math.random() * 512, Math.random() * 10, 0.8)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

// Batch the many small rail, lamp, window and sill pieces in each rigid assembly.
class Parts {
  group = new T.Group()
  boxes: { matrix: T.Matrix4; color: number; lit: boolean }[] = []
  constructor(parent: T.Object3D, face: Face = 'D', s = 0, x = 0, y = 0) {
    parent.add(this.group)
    this.group.position.copy(local(face, 0, 0, s, x, y))
    this.group.rotation.z = angle(face)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    lit = false,
    roll = 0,
  ) {
    const m = new T.Matrix4().makeRotationZ(roll).scale(new T.Vector3(w, h, d))
    m.setPosition(x, y, z)
    this.boxes.push({ matrix: m, color, lit })
  }
  finish() {
    for (const lit of [false, true]) {
      const items = this.boxes.filter((o) => o.lit === lit)
      if (!items.length) continue
      const mesh = new T.InstancedMesh(
        block(),
        lit ? new T.MeshBasicMaterial() : new T.MeshStandardMaterial({ roughness: 0.72 }),
        items.length,
      )
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(color))
      })
      this.group.add(mesh)
    }
  }
}

function symbol(x: number, y: number, z: number, parent: T.Group, sign: string, sub: string) {
  const face = label(sign, '#ffd596', sub)
  print(parent, face, x, y, z, 2.55, 0.88)
}

// At the open end of a deck, the shutter lives on its own surface. Leaving
// fixed full-height walls on every face would cut through the adjacent lanes.
const stop = 0xff785b
function shutter(parts: Parts, z: number, width: number, boxes?: number) {
  const half = width / 2
  const height = 2.65
  // The recessed panel is interrupted by a pair of white-hot warning strips.
  parts.box(0, 1.27, z, width, 2.54, 0.12, 0x243744)
  for (let j = 0; j < 6; j++)
    parts.box(0, 0.31 + j * 0.37, z, width - 0.17, 0.343, 0.16, j % 2 ? 0x40515c : 0x364650)
  if (boxes) mailboxes(parts, z, boxes)
  for (const sign of [-1, 1]) {
    parts.box((half - 0.1) * sign, height / 2, z, 0.21, height, 0.29, hardware)
    parts.box((half - 0.1) * sign, 2.08, z, 0.115, 0.77, 0.31, stop, true)
    if (width > 4) {
      parts.box(sign * 2.09, 1.25, z, 0.19, 2.5, 0.28, hardware)
      for (let j = 0; j < 3; j++)
        parts.box(sign * (2.6 + 0.36 * j), 1.39, z, 0.18, 0.79, 0.22, 0xc56a59, true, sign * 0.48)
    }
  }
  parts.box(0, 2.52, z, width, 0.22, 0.33, hardware)
  parts.box(0, 2.56, z, width - 0.34, 0.076, 0.35, stop, true)
  parts.box(0, 0.15, z, width, 0.085, 0.24, stop, true)
  // A solid silhouette and an X remain legible in monochrome and from afar.
  parts.box(0, 1.54, z, 1.35, 1.35, 0.32, 0x7e8482)
  parts.box(0, 1.54, z, 1.28, 1.28, 0.34, 0x101b26)
  for (const x of [-0.55, 0.55])
    for (const y of [0.99, 2.09]) parts.box(x, y, z, 0.066, 0.066, 0.35, 0xb09d84)
  for (const sign of [-1, 1]) parts.box(0, 1.54, z, 0.16, 1.2, 0.36, stop, true, (sign * pi) / 4)
}

function barrier(group: T.Group, e: Edge, x: number, y: number) {
  const rail = new Parts(group, e.face, e.s, x, y)
  rail.group.position.copy(local(e.face, 3.9 * e.dir, 0, e.s, x, y))
  rail.group.rotateY(-e.dir * quarter)
  shutter(rail, 0, 3.22)
  rail.finish()
  return rail.group
}

type Sign = { edge: Edge; path: Path; open: boolean; parent: T.Group; panel?: T.Group }

function crossingSign({ edge, path, open, parent }: Sign, dream: boolean) {
  const panel = new T.Group()
  parent.add(panel)
  const z = (path.start + path.end) / 2 - edge.s
  const color = open ? faceColors[faces.indexOf(adjacent(edge.face, edge.dir))] : 0xff957b
  // The distance matches the ruler on the unfolded map. Facing back along
  // a street, read the other side of the sign with its arrow reversed.
  for (const way of dream ? [1] : [1, -1]) {
    const right = edge.dir * way > 0
    const distance = Math.round(edge.s) + 'm'
    let text = right ? distance + '  ›' : '‹  ' + distance
    if (dream) text = right ? '›  ›  ›' : '‹  ‹  ‹'
    else if (!open) text = '×  ' + distance
    const side = print(
      panel,
      label(text, '#' + color.toString(16), '', 0.5),
      edge.dir * 2.92,
      0.92,
      z - way * 1.19,
      1.66,
      0.57,
    )
    side.material.side = T.FrontSide
    side.rotation.y = (way === 1 ? 0 : pi) - edge.dir * way * 0.23
  }
  return panel
}

// The banks of locked mailboxes distinguish a path that resumes across a gap.
function mailboxes(parts: Parts, z: number, stage: number) {
  const enamel = stage <= 3 ? 0x396074 : stage <= 6 ? 0x844435 : stage <= 9 ? 0x356660 : 0x775a46
  for (const x of [-1.48, 1.48]) {
    for (let j = 0; j < 4; j++) {
      const y = 0.48 + 0.53 * j
      parts.box(x, y, z + 0.09, 1.04, 0.49, 0.06, enamel)
      parts.box(x, y + 0.08, z + 0.13, 0.65, 0.06, 0.035, hardware)
      parts.box(x, y + 0.135, z + 0.14, 0.69, 0.042, 0.08, bronze)
      parts.box(x - 0.13, y - 0.115, z + 0.13, 0.24, 0.075, 0.025, j === 2 ? bronze : cream)
    }
  }
}

const cyan = 0x67eaff
const gold = 0xffda89
const mint = 0x84ead2
// The luminous edges and dark centres survive both a bright sky and a deep
// shadow. Sprites remain legible when approached edge-on from another wall.
function halo(parent: T.Group, x: number, y: number, z: number, size: number, color: number) {
  const map = canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.44, '#ffffff6e')
    g.addColorStop(0.7, '#ffffff17')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map,
      color,
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: 0.56,
    }),
  )
  glow.position.set(x, y, z)
  glow.scale.setScalar(size)
  parent.add(glow)
  return glow
}

function seal(c: CanvasRenderingContext2D, taken: boolean) {
  const art = new Art(c, false, 0, true)
  const ink = taken ? '#84ead2' : '#ffda89'
  art.circle(128, 128, 126, '#102331')
  art.circle(128, 128, 118, ink)
  art.circle(128, 128, 99, '#102331')
  if (taken) art.path(ink, 19, 69, 130, 111, 171, 190, 88)
  else {
    art.circle(128, 128, 55, '#ffad2b')
    art.circle(128, 128, 42, '#fff5c2')
  }
}

function checkpoint(parts: Parts, z: number, taken: boolean) {
  const ink = taken ? mint : gold
  const map = canvasMap(256, 256, (c) => seal(c, taken))
  for (const sign of [-1, 1]) {
    parts.box(0, 0.03, z + sign * 0.68, 7.68, 0.03, taken ? 0.045 : 0.13, ink, true)
    if (taken) continue
    parts.box(sign * 3.67, 1.18, z, 0.18, 2.36, 0.17, hardware)
    parts.box(sign * 3.67, 1.29, z, 0.092, 2.15, 0.19, ink, true)
    parts.box(sign * 3.67, 2.4, z, 0.25, 0.12, 0.22, cream, true)
    for (let i = 0; i < 4; i++) parts.box(sign * (1.35 + i * 0.56), 0.04, z, 0.14, 0.02, 0.62, ink, true)
  }
  if (taken) {
    print(parts.group, map, 0, 0.08, z, 1.36, 1.36, true)
    return
  }
  const sign = new T.Sprite(new T.SpriteMaterial({ map, alphaTest: 0.35 }))
  sign.position.set(0, 1.82, z)
  sign.renderOrder = 1
  parts.group.add(sign)
  const ring = new T.Mesh(new T.TorusGeometry(1.02, 0.038, 6, 52), new T.MeshBasicMaterial({ color: gold }))
  ring.position.copy(sign.position)
  parts.group.add(ring)
  parts.box(0, 0.48, z, 0.064, 0.9, 0.064, cream, true)
  const centre = parts.group.localToWorld(sign.position.clone())
  return { sign, ring, centre, glow: halo(parts.group, 0, 1.82, z, 4.9, 0xffa633) }
}

function handwheel(device: Parts, x: number, p: State, ko: boolean) {
  const y = 2.18
  const dial = canvasMap(384, 384, (c) => {
    c.translate(192, 192)
    c.fillStyle = '#092535'
    c.beginPath()
    c.arc(0, 0, 190, 0, 2 * pi)
    c.fill()
    for (let i = 0; i < 2; i++) {
      c.rotate(pi)
      c.strokeStyle = c.fillStyle = '#92f6ff'
      c.lineWidth = 13
      c.beginPath()
      c.arc(0, 0, 164, 0.24, pi - 0.37)
      c.stroke()
      c.beginPath()
      c.moveTo(-180, 62)
      c.lineTo(-151, 7)
      c.lineTo(-133, 74)
      c.fill()
    }
  })
  print(device.group, dial, x, y, 0, 2.12, 2.12)
  const hub = new Parts(device.group)
  hub.group.position.set(x, y, 0)
  for (const angle of [0, pi / 3, -pi / 3]) hub.box(0, 0, 0, 0.1, 1.32, 0.21, cyan, true, angle)
  hub.box(0, 0, 0, 0.31, 0.31, 0.29, white, true, pi / 4)
  hub.box(0.55, 0.33, 0, 0.21, 0.21, 0.64, bronze)
  hub.box(0.55, 0.33, 0, 0.14, 0.14, 0.69, white, true)
  const rim = new T.Mesh(
    new T.TorusGeometry(0.66, 0.086, 9, 40),
    new T.MeshStandardMaterial({ color: 0x15526a, emissive: 0x37cce6, metalness: 0.3, roughness: 0.32 }),
  )
  hub.group.add(rim)
  hub.finish()
  // Keep the symbol with the dial, below any marks on the adjoining wall.
  const dual = splitControls(p)
  const { index, target } = wheel(p)
  const n = x < 0 ? 0 : 1
  const code = roadCodes[index][n]
  const angle = -quarter * (dual ? Number(code === '△') : index)
  const side = ko ? ['좌', '우'] : ['L', 'R']
  const text = dual ? side[n] + '   ' + code : ko ? '손잡이' : 'TURN'
  const ink = dual ? (code === roadCodes[target][n] ? '#7fead2' : '#ffc767') : '#84efff'
  const panel = label(text, ink, '', 0.5)
  for (const way of [-1, 1]) {
    const plate = print(device.group, panel, x, 0.77, way * 0.36, 1.59, 0.55)
    if (way === -1) plate.rotation.y = pi
    device.box(x + way * 0.73, 0.63, 0, 0.085, 1.08, 0.68, cyan, true)
  }
  device.box(x, 0.14, 0, 1.82, 0.08, 1.18, cyan, true)
  return { crank: hub.group, angle, glow: halo(device.group, x, y, 0, 4.4, cyan) }
}

function consoleRail(parent: T.Group, station: NonNullable<Street['station']>) {
  const bar = new Parts(parent, station.face, station.rail)
  const lit = Number.parseInt(station.color.slice(1), 16)
  bar.box(0, 0.52, 0, 7.84, 0.24, 0.26, hardware)
  bar.box(0, 0.57, 0, 7.46, 0.067, 0.28, lit, true)
  for (const side of [-1, 1]) {
    for (const u of [1.94, 3.76]) bar.box(side * u, 0.32, 0, 0.14, 0.64, 0.31, hardware)
    bar.box(side * 3.76, 0.64, 0, 0.18, 0.05, 0.34, lit, true)
  }
  bar.finish()
  return bar.group
}

// One draw call per released seam. The instance buffer stays fixed while
// its visible prefix grows, then the complete strip fades into the street.
function powerStrip(parent: T.Group, link: ReturnType<typeof releaseLights>[number]) {
  const { path, lamps, color } = link
  const material = new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false })
  const mesh = new T.InstancedMesh(block(), material, lamps.length)
  mesh.position.copy(local(path.face, 0, 0, 0, path.x, path.y))
  mesh.rotation.z = angle(path.face)
  const matrix = new T.Matrix4()
  lamps.forEach(({ u, s, w, d }, i) => {
    matrix.makeScale(w, 0.01, d).setPosition(u, i < lamps.length - footprints.length ? 0.06 : 0.027, -s)
    mesh.setMatrixAt(i, matrix)
  })
  mesh.computeBoundingSphere()
  parent.add(mesh)
  return { mesh, link }
}

function buildWalkway(p: State, layout: Space, ko: boolean, prior?: Street) {
  const group = new T.Group(),
    lanterns: T.Group[] = []
  const previous = prior?.layout
  const street = isDream(p) ? undefined : liveStreet(p, layout)
  const strips = prior ? releaseLights(p, layout, prior).map((link) => powerStrip(group, link)) : []
  const station = street?.station
  const released = prior?.station
  let rail: T.Group | undefined
  if (station?.rail !== undefined) consoleRail(group, station)
  else if (released?.rail !== undefined && strips.length) rail = consoleRail(group, released)
  const signs: Sign[] = []
  const beacons: NonNullable<ReturnType<typeof checkpoint>>[] = []
  const wheels: ReturnType<typeof handwheel>[] = []
  let doorPanel: T.Group | undefined
  const walls: { path: Path; panel: T.Group; opening?: Edge }[] = []
  const floor = tiles(p.layer)
  const nested = p.layer === 1 && (p.stage === 8 || p.stage === 9)
  const dream = isDream(p)
  const gate = gateS(p)
  const planned = dream ? layout : atlas(p)
  const hasLink = (s: Space, e: Edge) => s.edges.some((q) => sameEdge(q, e))
  const entrance = layout.paths.find((q) => q.face === 'D' && q.end === gate + 1)
  const marks = checkpoints(p)
  const theme = faceColors[faces.indexOf(p.face)]
  let rotor: T.Group | undefined
  let letter: T.Group | undefined
  for (const path of layout.paths) {
    const { face, start: back, end: front, x, y } = path
    const length = front - back,
      mid = (front + back) / 2
    const parts = new Parts(group, face, mid, x, y)
    const tint = faceColors[faces.indexOf(face)]
    const paper = p.layer > 0
    const width = nested && face === 'D' ? 2.1 : 8
    const map = floor.clone()
    map.repeat.set(width / 5, length / 5)
    const slab = new T.Mesh(
      block(),
      new T.MeshStandardMaterial({
        map,
        roughness: 0.54,
        metalness: 0.1,
        emissive: 0xffffff,
        emissiveMap: deckLight(p, path, layout),
      }),
    )
    slab.position.y = -0.14
    slab.scale.set(width, 0.28, length)
    parts.group.add(slab)
    parts.box(0, -0.38, 0, width - 0.08, 0.2, length - 0.04, hardware)
    if (nested && face === 'D' && p.bridge) {
      for (let j = 0; j < 11; j++) {
        parts.box(p.bridge * 2.5, -0.07, 2 - j * 0.4, 3.02, 0.14, 0.36, 0xe29c53)
        parts.box(p.bridge * 2.46, 0.009, 2 - j * 0.4, 0.18, 0.014, 0.34, cream, true)
      }
    }
    const edges = planned.edges.filter((e) => e.face === face && e.s >= back && e.s <= front)
    // Never close the joint between a landing and a docked lift.
    if (!dream) {
      const ends = new Parts(group, face, mid, x, y)
      for (const side of [-1, 1]) {
        const end = side === 1 ? front : back
        if (path === entrance && side === 1) continue
        const joined = layout.paths.some(
          (q) =>
            q !== path && q.face === face && q.x === x && q.y === y && (side === 1 ? q.start : q.end) === end,
        )
        if (joined) continue
        // Recess the shutter behind a raised sill. When the player stops
        // at the lip, the X still fits in the field of view.
        ends.box(0, 0.045, mid - end - side * 0.33, 7.82, 0.14, 0.68, hardware)
        shutter(ends, mid - end - side * 0.68, 7.82, side === 1 && path.partition ? p.stage : undefined)
        const z = mid - end + side * 0.22
        parts.box(0, 0.022, z, 7.9, 0.044, 0.24, hardware)
        for (let j = -6; j <= 6; j++) parts.box(j * 0.58, 0.054, z, 0.38, 0.02, 0.18, 0xff917a, true)
        for (const d of [-1, 1]) {
          parts.box(3.79 * d, 0.39, z, 0.16, 0.8, 0.16, hardware)
          parts.box(3.79 * d, 0.83, z, 0.17, 0.12, 0.17, 0xff917a, true)
        }
      }
      ends.finish()
      walls.push({ path, panel: ends.group })
    }
    for (const side of [-1, 1]) {
      const edge = width / 2
      parts.box((edge - 0.13) * side, 0.02, 0, 0.085, 0.025, length, tint, true)
      parts.box((edge - 0.28) * side, 0.015, 0, 0.023, 0.018, length, hardware)
      if (!dream) {
        // Open the handrail at silver footprints to invite a change in gravity.
        for (let j = 0; j < length; j += 1) {
          const at = back + j + 0.5
          if (edges.some((e) => e.dir === side && Math.abs(e.s - at) < 2.15)) continue
          const w = Math.min(1, length - j),
            z = mid - back - j - w / 2
          parts.box(3.92 * side, 0.85, z, 0.071, 1.7, 0.064, hardware)
          parts.box(3.92 * side, 0.46, z, 0.059, 0.88, w, 0x344757)
          for (const h of [0.94, 1.63]) parts.box(3.92 * side, h, z, 0.1, 0.08, w, h > 1 ? bronze : hardware)
          if (j % 3 === 0) parts.box(3.92 * side, 1.68, z, 0.11, 0.06, 0.31, cream, true)
        }
      }
    }
    // Postal route, with alternating enamel dashes pointing down the passage.
    for (let j = back + 0.5; j < front; j += 1) {
      parts.box(0, 0.013, mid - j, 0.069, 0.014, 0.53, tint, true)
      if (width > 3)
        for (const side of [-1, 1])
          parts.box(2.8 * side, 0.011, mid - j, 0.04, 0.015, 0.94, paper ? bronze : 0x96acb3)
    }
    for (const e of edges) {
      const z = mid - e.s
      const open = hasLink(layout, e)
      if (!open || (previous && !hasLink(previous, e))) {
        walls.push({ path, panel: barrier(group, e, x, y), opening: open ? e : undefined })
      }
      if (open)
        for (const foot of footprints) {
          const xx = e.dir * foot.u
          parts.box(xx, 0.028, z - foot.s, 0.31, 0.025, 0.15, white, true)
          parts.box(xx - e.dir * 0.2, 0.028, z - foot.s, 0.063, 0.023, 0.14, white, true)
        }
      for (const side of [-1, 1]) {
        parts.box(3.84 * e.dir, 0.044, z + side * 1.24, 0.31, 0.04, 0.09, white, true)
        parts.box(3.96 * e.dir, 0.53, z + side * 1.24, 0.05, 1.05, 0.09, white, true)
      }
      signs.push({ edge: e, path, open, parent: parts.group })
    }
    for (const [i, m] of marks.entries()) {
      if (m.face !== face || m.s < back || m.s > front) continue
      const beacon = checkpoint(parts, mid - m.s, !!(p.marks & (1 << i)))
      if (beacon) beacons.push(beacon)
    }
    if (!dream && path === entrance) {
      const z = mid - gate
      if (!layout.exit || previous?.exit === false) {
        const door = new Parts(group, 'D', gate, x, y + 5.2)
        for (let j = 0; j < 12; j++) door.box(0, -0.22 - j * 0.43, -0.12, 4.55, 0.409, 0.13, 0x233b4b)
        door.box(0, -5.04, 0.15, 4.55, 0.09, 0.12, 0xff946a, true)
        if (marks.length) {
          // Mirror the exact row of remaining marks on the shutter.
          const row = canvasMap(256 * marks.length, 256, (c) => {
            for (let i = 0; i < marks.length; i++) {
              seal(c, !!(p.marks & (1 << i)))
              c.translate(256, 0)
            }
          })
          print(door.group, row, 0, -3.94, 0.14, 0.82 * marks.length, 0.82)
        }
        door.finish()
        if (layout.exit) doorPanel = door.group
      }
      for (const side of [-1, 1]) {
        parts.box(2.5 * side, 2.7, z, 0.38, 5.5, 0.7, hardware)
        parts.box(2.28 * side, 2.7, z + 0.35, 0.072, 5.25, 0.06, cream, true)
        parts.box(3.25 * side, 1.4, z, 1.15, 2.8, 0.37, 0x904737)
      }
      parts.box(0, 5.45, z, 6, 0.36, 1, hardware)
      parts.box(0, 5.21, z + 0.2, 4.72, 0.099, 0.16, white, true)
      parts.box(0, 0.033, z + 1, 4.62, 0.036, 0.16, cream, true)
      const destination = p.stage === 10 ? (ko ? '답 장' : 'REPLY') : ko ? '배 달 로' : 'DELIVERY'
      symbol(0, 4.58, z + 0.51, parts.group, '✦  17', layout.exit ? destination : ko ? '잠 김' : 'LOCKED')
      const starHeight = layout.exit ? 2.2 : 2.85
      const ring = new T.Mesh(
        new T.TorusGeometry(0.99, 0.035, 6, 64),
        new T.MeshBasicMaterial({ color: layout.exit ? mint : 0x8193a0 }),
      )
      ring.position.set(0, starHeight, z)
      parts.group.add(ring)
      const starMap = canvasMap(160, 160, (c) => {
        c.textAlign = 'center'
        c.font = '126px Georgia'
        c.fillStyle = layout.exit ? '#fff5bd' : '#91a7b3'
        c.fillText('★', 80, 124)
      })
      print(parts.group, starMap, 0, starHeight, z, 1.65, 1.65)
      if (layout.exit) halo(parts.group, 0, starHeight, z, 5.6, gold)
    }
    parts.finish()
  }
  floor.dispose()

  for (const f of layout.fixtures) {
    const path = layout.paths.find((a) => a.face === f.face && a.start <= f.s && a.end >= f.s)!
    const stamp = f.type === 'stamp'
    const reply = p.stage === 10 && f.type === 'card'
    const { x: standX, inset } = stationPlacement(p, f)
    const device = new Parts(group, f.face, f.s + inset, path.x, path.y)
    const height = stamp ? 0.82 : f.type === 'wheel' ? 1.06 : 1.26
    const dual = f.type === 'wheel' && splitControls(p)
    for (const x of dual ? [standX, -standX] : [standX]) {
      const width = stamp ? 0.78 : 1.38
      device.box(x, 0.11, 0, width, 0.22, 1.08, hardware)
      device.box(x, height / 2, 0, width * 0.55, height, 0.66, f.type === 'wheel' ? hardware : 0x266471)
      device.box(x, height, 0, width, 0.17, 1.04, bronze)
      device.box(x, height + 0.12, 0, width * 0.94, 0.08, 0.89, f.type === 'wheel' ? cyan : cream, true)
      if (f.type === 'wheel') wheels.push(handwheel(device, x, p, ko))
    }
    if (f.type === 'wheel') {
      const dial = wheel(p)
      // A scale model on the controls can turn on any surface without
      // blocking the view through the neighbouring fork.
      const unit = new Parts(group, f.face, f.s + inset, path.x, path.y)
      unit.group.position.copy(
        local(f.face, dual ? 0 : standX, dual ? 3.1 : 4.34, f.s + inset, path.x, path.y),
      )
      rotor = unit.group
      rotor.scale.setScalar(dual ? 0.21 : 0.24)
      rotor.rotation.z = angle(f.face) + dial.index * quarter
      for (const side of [-1, 1]) {
        unit.box(3.5 * side, 0, 0, 1, 8, 3.8, hardware)
        unit.box(0, side * 3.5, 0, 6, 1, 3.8, 0x874933)
        for (let j = -3; j <= 3; j++) {
          unit.box(3.47 * side, j, 1.93, 0.66, 0.71, 0.09, (j + 3) % 3 === 0 ? 0xffcb89 : 0x65839b, true)
          if (Math.abs(j) < 3) unit.box(j, side * 3.54, 1.93, 0.63, 0.64, 0.09, 0x8bb2bf, true)
        }
        unit.box(side * 2.99, 0, 1.92, 0.096, 6, 0.15, 0xffddb1, true)
        unit.box(side * 1.3, -2.1, 1.94, 0.08, 1.8, 0.18, cream, true)
      }
      unit.box(0, -1.17, 1.94, 2.69, 0.1, 0.18, cream, true)
      unit.box(0, -2.9, 0, 2.6, 0.15, 3.9, 0x8a5542)
      unit.finish()
      symbol(
        0,
        3.15,
        2.04,
        rotor,
        p.stage === 2 ? '▰' : roadCodes[dial.index].split('').join('  '),
        ko ? '별 관' : 'ANNEX',
      )
    } else {
      const floating = new T.Group()
      floating.position.set(standX, height + 0.84, 0.11)
      device.group.add(floating)
      lanterns.push(floating)
      const map = canvasMap(512, 340, (c) => {
        c.fillStyle = '#fff1d2'
        c.fillRect(0, 0, 512, 340)
        c.strokeStyle = '#ba5e47'
        c.lineWidth = 12
        c.setLineDash([18, 14])
        c.strokeRect(9, 9, 494, 322)
        c.strokeStyle = '#847765'
        c.lineWidth = 3
        c.setLineDash([])
        for (let i = 0; i < 4; i++) {
          c.beginPath()
          c.moveTo(246, 156 + i * 37)
          c.lineTo(454, 156 + i * 37)
          c.stroke()
        }
        c.fillStyle = '#186373'
        c.fillRect(36, 40, 179, 260)
        c.fillStyle = '#ffc678'
        c.font = '108px Georgia'
        c.fillText(stamp ? '✦' : '★', 78, 190)
        if (f.type === 'lift') new Art(c, ko, 0, true).whale(124, 258, 1.25, true)
        if (f.type === 'fixed' || f.type === 'lift') {
          c.fillStyle = '#1d3e51'
          c.font = 'bold 34px sans-serif'
          c.fillText(f.type === 'fixed' ? (ko ? '벽' : 'WALL') : ko ? '탑승' : 'RIDE', 248, 108)
        }
        c.fillStyle = '#9d483a'
        c.fillRect(383, 41, 81, 84)
        c.fillStyle = creamCss
        c.font = 'bold 46px Georgia'
        c.fillText('17', 398, 99)
      })
      const m = print(floating, map, 0, 0, 0, stamp ? 0.84 : 1.79, stamp ? 0.6 : 1.18)
      m.rotation.y = reply ? 0 : 0.24
      if (f.type === 'card' && p.stage === 6) {
        // The sorter follows its card to the wall or ceiling where it is used.
        const map = canvasMap(600, 360, (c) => drawDiagram(c, p, ko))
        device.box(standX, 3.82, 0, 2.68, 1.65, 0.12, hardware)
        device.box(standX, 3.82, 0.06, 2.54, 1.55, 0.05, bronze)
        print(device.group, map, standX, 3.82, 0.1, 2.44, 1.464)
      }
    }
    if (f.type === 'wheel') {
      for (const side of [-1, 1]) {
        device.box(0, 0.04, inset + side * 1.06, 6.17, 0.025, 0.072, cyan, true)
        device.box(side * 3.06, 0.04, inset, 0.062, 0.03, 2.09, cyan, true)
      }
    } else device.box(0, 0.018, inset, stamp ? 1.85 : 3.86, 0.025, 0.086, cream, true)
    device.finish()
  }

  if (!dream) {
    // Tuck the mail tube into the corner, outside all four camera tracks.
    const carrier = new Parts(group, 'D', 0, entrance?.x, entrance?.y)
    const length = gate + 2
    const tube = new T.Mesh(
      new T.CylinderGeometry(0.31, 0.31, length, 16),
      new T.MeshStandardMaterial({ color: 0xa1efe6, opacity: 0.23, transparent: true, depthWrite: false }),
    )
    tube.position.set(-3.58, 7.58, 1 - length / 2)
    tube.rotation.x = pi / 2
    carrier.group.add(tube)
    const collars = new T.InstancedMesh(
      new T.TorusGeometry(0.325, 0.03, 6, 20),
      new T.MeshStandardMaterial({ color: bronze }),
      Math.ceil(length / 2.1),
    )
    for (let i = 0; i < collars.count; i++)
      collars.setMatrixAt(i, new T.Matrix4().makeTranslation(-3.58, 7.58, 1 - i * 2.1))
    carrier.group.add(collars)
    carrier.box(-3.58, 7.28, 1 - length / 2, 0.043, 0.048, length, 0x8ff5df, true)
    letter = new T.Group()
    carrier.group.add(letter)
    const mail = canvasMap(224, 150, (c) => {
      c.fillStyle = '#fff5cc'
      c.fillRect(0, 0, 224, 150)
      c.strokeStyle = '#b56848'
      c.lineWidth = 5
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(112, 88)
      c.lineTo(224, 0)
      c.stroke()
      c.beginPath()
      c.arc(112, 86, 19, 0, pi * 2)
      c.fillStyle = '#c54933'
      c.fill()
    })
    print(letter, mail, 0, 0, 0, 0.65, 0.44)
    carrier.finish()
  }
  if (dream) {
    // A beacon on the destination surface stays fixed in the world as the
    // player rolls. The HUD keeps the parent layer's forecast upright.
    const frame = new Parts(group, 'D', 11)
    const target = goalFace(p)
    const facing =
      p.layer === 2
        ? target === 'R'
          ? 'R'
          : 'L'
        : p.stage === 7 && p.lift === 2 && target
          ? adjacent(target, 2)
          : target
    for (const f of faces) {
      const n = faces.indexOf(f),
        color = faceColors[n]
      const beacon = new Parts(group, f, 11)
      for (let j = -3; j <= 3; j++) beacon.box(j, 0.09, 0.1, 0.73, 0.14, 0.18, color, true)
      if (f === facing && p.stage !== 9) {
        const ring = new T.Mesh(new T.TorusGeometry(0.91, 0.055, 8, 48), new T.MeshBasicMaterial({ color }))
        ring.position.set(0, 1.35, 0.12)
        beacon.group.add(ring)
        const star = canvasMap(192, 192, (c) => {
          c.fillStyle = '#102f38'
          c.beginPath()
          c.arc(96, 96, 94, 0, 2 * pi)
          c.fill()
          new Art(c, ko, 0, true).star(96, 96, 73, '#ffe498')
        })
        print(beacon.group, star, 0, 1.35, 0.14, 1.8, 1.8)
      }
      beacon.finish()
    }
    const seal = canvasMap(512, 512, (c) => {
      const art = new Art(c, ko, 0, true)
      art.circle(256, 256, 250, '#112e3c')
      art.circle(256, 256, 244, '#ffd494')
      art.circle(256, 256, 235, '#133549')
      c.setLineDash([12, 14])
      c.lineWidth = 4
      c.strokeStyle = '#e9d6a9'
      c.beginPath()
      c.arc(256, 256, 217, 0, 2 * pi)
      c.stroke()
      c.setLineDash([])
      art.text('05:59', 256, 121, 42, '#fff1cb', 248, 'monospace')
      art.text(p.layer === 2 ? 'III' : p.layer === 1 ? 'II' : 'I', 256, 391, 43, '#ffcc7a', 260, 'serif')
      if (p.stage === 4) art.text(roadCodes[wheel(p).target][p.part], 256, 256, 145, '#fff1cb')
      else if (p.stage === 7) art.whale(256, 278, 3.1, true)
      else if (p.stage === 6) {
        art.box(138, 178, 236, 157, '#ffe0a0', 9)
        art.path('#7d5345', 10, 138, 180, 256, 266, 374, 180)
        art.circle(256, 266, 22, '#bc634b')
      } else art.star(256, 256, 85, '#ffd58e')
    })
    print(frame.group, seal, 0, 4, 0, 2.6, 2.6)
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 4; i++) frame.box(sign * (1.74 + i * 0.57), 4, 0, 0.35, 0.04, 0.07, theme, true)
    }
    frame.finish()
  }
  return {
    group,
    layout,
    rotor,
    letter,
    lanterns,
    signs,
    walls,
    doorPanel,
    beacons,
    wheels,
    strips,
    rail,
    street,
  }
}
const creamCss = '#fff1d2'

export class World {
  private renderer: T.WebGLRenderer
  private camera = new T.PerspectiveCamera(66, 1, 0.045, 240)
  private scene = new T.Scene()
  private light = streetLights(this.scene)
  private city?: ReturnType<typeof createCity>
  private scenery?: ReturnType<typeof buildWalkway>
  private street?: Street
  private id = ''
  private sceneID = ''
  private latch?: { rotor: T.Group; start: number; angle: number; scale: number }
  private lastEvent: Event | null = null
  private animation = 0
  private previous = new T.Vector3()
  private rotation = new T.Quaternion()
  private clock = 0
  private signal = 0
  private step = 0
  private turnedSide = 0
  private slow = 0
  private autoLow = false
  private fold = 0
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
  }
  trigger(event: Event) {
    if (event === 'undo') this.signal = -Infinity
    if (event === 'connect' && this.scenery?.rotor) {
      const rotor = this.scenery.rotor
      if (this.latch) disposeObject(this.latch.rotor)
      this.scene.add(rotor)
      this.latch = { rotor, start: this.clock, angle: rotor.rotation.z, scale: rotor.scale.x }
    }
    this.lastEvent = event
    this.animation = 1
    this.previous.copy(this.camera.position)
    this.rotation.copy(this.camera.quaternion)
  }
  dispose() {
    disposeObject(this.scene)
    this.renderer.dispose()
  }
  draw(p: State | null, options: Settings, dt: number) {
    const canvas = this.renderer.domElement
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const { quality, ko, reduced } = options
    if (quality === 'auto' && dt > 0.048 && dt < 0.25 && ++this.slow > 45) this.autoLow = true
    const low = quality === 'low' || (quality === 'auto' && (this.autoLow || width < 760))
    const factor = Math.min(devicePixelRatio, Math.sqrt((low ? 870000 : 2340000) / (width * height)))
    const w = Math.round(factor * width),
      h = Math.round(factor * height)
    if (canvas.width !== w || canvas.height !== h) this.renderer.setSize(w, h, false)
    this.camera.aspect = width / height
    const zoom =
      p && !reduced && (this.lastEvent === 'enter' || this.lastEvent === 'wake')
        ? (this.lastEvent === 'enter' ? 14 : -12) * smooth(this.animation)
        : 0
    this.camera.fov = (p ? (width < height ? 82 : 68) : 54) + zoom
    this.camera.updateProjectionMatrix()
    this.clock += dt
    const name = [p?.level, low].join('.')
    const sceneChanged = this.id !== name
    if (sceneChanged) {
      this.id = name
      this.street = undefined
      if (this.city) disposeObject(this.city.group)
      const gate = p ? gateS(p) : 25
      const landing =
        p?.stage === 7 ? atlas(p).paths.find((q) => q.face === 'D' && q.end === gate + 1) : undefined
      this.city = createCity(p?.stage || 0, p?.layer || 0, !low, p?.level || 0, gate, landing?.y)
      this.city.group.position.x = landing?.x ?? 0
      this.scene.add(this.city.group)
      this.fold = 0
    }
    const key = p
      ? [name, p.layer, p.marks, p.dial, p.second, p.part, p.bridge, p.x, p.y, p.lift, p.riding, ko].join('/')
      : 'menu'
    if (key !== this.sceneID) {
      this.sceneID = key
      this.light(p?.level || 0, p?.layer || 0)
      configureSky(this.scene, p?.stage || 0, p?.layer || 0, p?.level || 0)
      if (this.scenery) disposeObject(this.scenery.group)
      // Keep the last city layout while inside a card or stamp. A successful
      // wake animates only the links that actually opened in the outer maze.
      this.scenery = p ? buildWalkway(p, space(p), ko, isDream(p) ? undefined : this.street) : undefined
      if (this.scenery) this.scene.add(this.scenery.group)
      this.street = p && isDream(p) ? dreamStreet(p, this.street) : this.scenery?.street
      this.turnedSide = p ? Math.sign(p.u) : 0
      this.signal = this.clock
      this.step = this.scenery?.rotor?.rotation.z || 0
    }
    const t = this.clock
    const motion = reduced ? 0 : 1
    if (this.latch) {
      const { rotor, start, angle, scale } = this.latch
      const a = (t - start) / 0.72
      if (a >= 1 || !p?.part || sceneChanged || reduced || this.lastEvent === 'undo') {
        disposeObject(rotor)
        this.latch = undefined
      } else {
        rotor.rotation.z = angle + quarter * smooth(Math.min(1, a * 1.65))
        rotor.scale.setScalar(scale * (1 - smooth(Math.max(0, (a - 0.42) / 0.58))))
      }
    }
    if (p) {
      const here = pathAt(p, this.scenery?.layout)
      const { x, y } = here
      const pos = local(p.face, p.u, 1.6, p.s, x, y)
      const rot = new T.Quaternion()
        .setFromAxisAngle(Z, angle(p.face))
        .multiply(new T.Quaternion().setFromEuler(new T.Euler(p.pitch, -p.yaw, 0, 'YXZ')))
      this.animation = Math.max(0, this.animation - dt / (this.lastEvent === 'step' ? 0.42 : 0.66))
      const weight = motion * smooth(this.animation)
      if (this.lastEvent === 'step') {
        pos.lerp(this.previous, weight)
        rot.slerp(this.rotation, weight)
      }
      this.camera.position.copy(pos)
      this.camera.quaternion.copy(rot)
      if (this.scenery) {
        const { rotor, lanterns, letter, signs, walls, doorPanel, beacons, wheels, layout, strips, rail } =
          this.scenery
        const age = reduced ? Infinity : t - this.signal
        const closed = 1 - smooth(Math.min(1, age / 0.86))
        for (const { mesh, link } of strips) {
          mesh.visible = here === link.path && afterglow(age) > 0
          mesh.material.opacity = afterglow(age)
          mesh.count = Math.ceil(link.lamps.length * Math.min(1, age / arrival))
        }
        if (rail) {
          rail.scale.y = 1 - smooth(Math.min(1, age / 0.24))
          rail.visible = rail.scale.y > 0
        }
        for (const { path, panel, opening } of walls) {
          if (opening)
            panel.scale.y = strips.some(({ link }) => sameEdge(link.edge, opening))
              ? shutterHeight(age)
              : closed
          panel.visible = panel.scale.y > 0 && path.face === p.face && path.x === x && path.y === y
        }
        if (doorPanel) {
          doorPanel.visible = closed > 0
          doorPanel.scale.y = closed
        }
        // A gravity step switches the signs in view without rebuilding the
        // decks, railings, marks or lights on every camera roll.
        for (const sign of signs) {
          if (sign.path === here && !sign.panel) sign.panel = crossingSign(sign, isDream(p))
          if (sign.panel) sign.panel.visible = sign.path === here
        }
        for (const { sign, ring, glow, centre } of beacons) {
          // Cap the projected diameter at close range. A mark at eye height
          // must not eclipse the next junction as the player crosses its band.
          const scale = Math.min(1, pos.distanceTo(centre) / 3.9)
          sign.scale.setScalar(1.68 * scale)
          ring.scale.setScalar(scale)
          glow.scale.setScalar(4.9 * scale)
          sign.position.y = 1.18 + 0.64 * scale + motion * 0.09 * Math.sin(t * 2.2)
          glow.position.y = ring.position.y = sign.position.y
          ring.rotation.x = 0.78 + motion * 0.33 * Math.sin(t * 1.35)
          ring.rotation.y = motion * 0.44 * Math.cos(t * 1.35)
          glow.material.opacity = 0.55 + motion * 0.16 * Math.sin(t * 2.2)
        }
        for (const { crank, glow, angle } of wheels) {
          glow.material.opacity = 0.42 + motion * 0.11 * Math.sin(2 * t)
          const selected = wheels.length === 1 || this.turnedSide === Math.sign(crank.position.x)
          const turn = wheels.length === 2 && angle === 0 ? -quarter : quarter
          crank.rotation.z = angle + (this.lastEvent === 'turn' && selected ? weight * turn : 0)
        }
        if (rotor) rotor.rotation.z = this.step - (this.lastEvent === 'turn' ? quarter * weight : 0)
        for (const thing of lanterns) {
          thing.rotation.z = 0.1 * motion * Math.sin(1.6 * t)
          thing.position.y = (p.layer ? 1.48 : 2.12) + 0.13 * motion * Math.cos(2 * t)
        }
        if (letter) {
          const progress = layout.exit ? 1 : (markCount(p) + 1) / (checkpoints(p).length + 2)
          const end = progress * gateS(p)
          letter.position.set(-3.58, 7.58, 1 - end + closed * 4)
          letter.rotation.y = motion * 0.4 * Math.sin(t)
        }
      }
      this.fold = T.MathUtils.damp(this.fold, p.stage === 9 && p.part > 0 ? 1 : 0, reduced ? 100 : 1.9, dt)
    } else {
      this.camera.position.set(0, 3 + motion * 0.07 * Math.sin(0.26 * t), 10)
      this.camera.lookAt(Math.max(0, 1.1 - width / height) * 14 + motion * 0.3 * Math.sin(t * 0.12), 4, -30)
    }
    this.city?.update(t, this.fold, p?.layer || 0)
    this.renderer.render(this.scene, this.camera)
  }
}

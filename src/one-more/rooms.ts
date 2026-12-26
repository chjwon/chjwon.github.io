import * as T from 'three'
import { SetBuilder, painted } from './decor'
import { createEvidence } from './evidence'
import { passage } from './passage'
import { makeStation, type Props } from './props'
import type { Device, Pose, Room, Simulation } from './simulation'

export type Focus = Device | 'jog' | 'notes'
export type Point = { id: Focus; position: T.Vector3; stand: T.Vector3 }
export const slots = ['A', 'B'] as const
const red = '#a7321e',
  green = '#556359',
  edge = '#252924',
  trim = '#959684',
  gold = '#d6a541'
const half = Math.PI / 2

export function spawn(room: Room): Pose {
  if (room === 4) return { x: -0.09, z: -0.197, yaw: 0, pitch: -0.134 }
  return { x: 0, z: 2.58, yaw: 0, pitch: room === 5 ? -0.16 : -0.08 }
}

function gauge(b: SetBuilder, x: number, y: number, z: number) {
  const map = painted(512, 512, (c) => {
    c.fillStyle = '#a9a688'
    c.fillRect(0, 0, 512, 512)
    c.translate(256, 256)
    c.strokeStyle = '#fffdea'
    c.lineWidth = 58
    c.beginPath()
    c.arc(0, 0, 177, -Math.PI / 2 - 0.53, -Math.PI / 2 + 0.53)
    c.stroke()
    c.fillStyle = '#212724'
    for (let i = 0; i <= 48; i++) {
      c.save()
      c.rotate((i - 24) * 0.067)
      c.fillRect(-2, -204, 4, i % 4 === 0 ? 52 : 24)
      if (i % 8 === 0) {
        c.font = 'bold 26px monospace'
        c.textAlign = 'center'
        c.fillText(String(i / 8), 0, -123)
      }
      c.restore()
    }
    c.font = 'bold 28px sans-serif'
    c.textAlign = 'center'
    c.fillText('평형 압력계', 0, 86)
    c.font = '22px monospace'
    c.fillText('P – 304', 0, 138)
  })
  b.pipe(edge, x, y, z, 0.485, 0.11, 'z')
  b.pipe(trim, x, y, z + 0.061, 0.46, 0.022, 'z')
  const disc = new T.Mesh(
    new T.CircleGeometry(0.211, 64),
    new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0x9b986e }),
  )
  disc.position.set(x, y, z + 0.074)
  b.root.add(disc)
  const needle = new T.Mesh(
    new T.BoxGeometry(0.01, 0.214, 0.009).translate(0, 0.072, 0),
    new T.MeshStandardMaterial({ color: red }),
  )
  needle.position.set(x, y, z + 0.088)
  b.root.add(needle)
  b.pipe(edge, x, y, z + 0.095, 0.045, 0.03, 'z')
  return needle
}

export function dressRoom(room: Room, props: Props, wall: T.Texture) {
  const b = new SetBuilder(wall)
  // Props are shared by successive rooms. Geometry owned by the room itself
  // lives under b.root and can be released without dropping the prop library.
  const root = new T.Group()
  root.add(b.root)
  const devices: Point[] = []
  const blocks: number[][] = []
  const update: ((sim: Simulation, t: number, dt: number) => void)[] = []
  const inspection = room >= 4
  const rear = inspection ? -7.82 : -3.5
  const deckX = inspection ? 0 : -2.07,
    deckZ = inspection ? -1.21 : -2.87
  const exitX = room === 5 ? 2.73 : room === 3 ? 0 : room === 2 ? 2.94 : 1.45
  function target(id: Focus, x: number, y: number, z: number, sx = x, sz = z + 0.7) {
    devices.push({ id, position: new T.Vector3(x, y, z), stand: new T.Vector3(sx, 0, sz) })
  }
  function block(x: number, z: number, w: number, d: number) {
    blocks.push([x - w / 2 - 0.25, z - d / 2 - 0.25, x + w / 2 + 0.25, z + d / 2 + 0.25])
  }
  function place(name: Parameters<Props['clone']>[0], x: number, z: number, angle = 0, y = 0) {
    const o = props.clone(name)
    o.position.set(x, y, z)
    o.rotation.y = angle
    root.add(o)
    return o
  }
  function light(color: number, power: number, range: number, x: number, y: number, z: number) {
    const l = new T.PointLight(color, power, range, 1.8)
    l.position.set(x, y, z)
    root.add(l)
    return l
  }
  function door(x: number, z: number, working: boolean) {
    place('frame', x, z)
    b.box('#131614', x, 1.065, z - 0.064, 1.02, 2.13, 0.025)
    const d = place('door', x, z + 0.016)
    if (!working) return
    target('exit', x, 1.23, z + 0.14, x, z + 1.04)
    const indicator = new T.MeshBasicMaterial()
    b.box(edge, x, 2.39, z, 0.56, 0.158, 0.124)
    b.box(indicator, x, 2.39, z + 0.067, 0.48, 0.106, 0.012)
    b.label(room === 5 ? '퇴  실' : '통  과', x, 2.391, z + 0.08, 0.33, 0.089, 0, '#2c3029', '#f2e9ca')
    const s = b.glow(x, 2.4, z + 0.13, 1.25, 0.46, 0xf55e3c, 0.35)
    b.pipe('#848478', x + 0.687, 1.74, z + 0.035, 0.024, 1.41)
    b.box(green, x + 0.687, 1.05, z + 0.065, 0.124, 0.195, 0.122)
    b.box(indicator, x + 0.687, 1.08, z + 0.137, 0.053, 0.063, 0.03)
    b.plane(passage(wall, b.tile), x, 1.06, z - 0.041, 1, 2.1)
    const spill = light(0xbce7de, 0, 2.15, x, 1.3, z + 0.16)
    let opening = 0
    update.push((sim, t, dt) => {
      opening = T.MathUtils.damp(opening, sim.doorOpen ? 1 : 0, 6, dt)
      // The door runs along the wall on the exposed steel track.
      d.position.x = x - 1.04 * opening
      indicator.color.set(sim.doorOpen ? 0x84ffb2 : 0xe04c27)
      s.material.color.copy(indicator.color)
      spill.intensity = opening * 1.63
    })
    b.box('#393d35', x - 0.47, 2.225, z + 0.104, 2.3, 0.058, 0.1)
    for (let i = 0; i < 11; i++)
      b.box('#dcae50', x - 0.5 + 0.1 * i, 0.006, z + 0.29, 0.055, 0.008, 0.133, -0.38)
  }
  function chair(x: number, z: number, angle: number) {
    place('chair', x, z, angle)
    b.shadow(x, z, 1.45, 1.17, 0.87)
    block(x, z, 0.52, 0.48)
  }
  function pad(id: Device, title: string, x: number, z: number, lever = false, tint = gold) {
    const y = 1.14
    target(id, x, y, z + (lever ? 0.34 : 0.294), x, z + 0.865)
    b.shadow(x, z, 1.64, 1.35, 0.95)
    b.box('#32362e', x, 0.78, z, 0.52, 1.56, 0.27)
    b.box(edge, x, 0.049, z, 0.604, 0.098, 0.47)
    b.box(trim, x, 0.098, z, 0.564, 0.025, 0.387)
    b.box(edge, x, 0.63, z + 0.169, 0.474, 0.018, 0.015)
    b.label('STI   ─   98  /  0' + room, x, 0.568, z + 0.177, 0.244, 0.068, 0, '#272e27', '#babba0')
    b.box(green, x, 0.799, z + 0.041, 0.482, 1.52, 0.25)
    b.box(edge, x, 0.355, z + 0.17, 0.33, 0.35, 0.01)
    for (let i = 0; i < 8; i++) b.box(green, x, 0.2 + i * 0.043, z + 0.18, 0.35, 0.022, 0.02)
    b.label(title, x, y + 0.292, z + 0.171, 0.405, 0.143)
    for (const side of [-1, 1]) {
      if (id !== 'receiver') {
        b.pipe('#74796a', x + side * 0.156, 2.296, z - 0.06, 0.026, 1.51)
        for (const h of [1.63, 2.73, 2.94]) b.pipe(edge, x + side * 0.156, h, z - 0.06, 0.044, 0.06)
      }
      b.box('#74796a', x + side * 0.226, 1.084, z + 0.169, 0.013, 0.926, 0.017)
      for (const v of [0.68, 1.32]) b.pipe(trim, x + side * 0.194, v, z + 0.173, 0.018, 0.014, 'z')
    }
    const led = new T.MeshBasicMaterial({ color: 0xefa454 })
    b.box(edge, x, 1.574, z + 0.08, 0.15, 0.08, 0.082)
    b.box(led, x, 1.584, z + 0.092, 0.095, 0.062, 0.085)
    const halo = b.glow(x, 1.596, z + 0.17, 0.38, 0.33, 0xffad56, 0.33)
    const press = new T.Group()
    b.root.add(press)
    press.position.set(x, y, z + 0.177)
    if (lever) {
      b.box('#1c211c', x, y, z + 0.171, 0.12, 0.409, 0.012)
      for (const sign of [-1, 1]) {
        b.box(trim, x + 0.088 * sign, y, z + 0.18, 0.026, 0.41, 0.018)
        b.pipe(edge, x + 0.086 * sign, y, z + 0.21, 0.068, 0.043, 'z')
      }
      const bar = new T.Mesh(new T.CylinderGeometry(0.021, 0.023, 0.21), b.metal(trim))
      bar.rotation.x = half
      bar.position.z = 0.1
      const grip = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.246, 20), b.metal(tint))
      grip.rotation.z = half
      grip.position.z = 0.211
      press.add(bar, grip)
    } else {
      b.pipe('#191d1a', x, y, z + 0.187, 0.265, 0.081, 'z')
      b.pipe(trim, x, y, z + 0.214, 0.214, 0.074, 'z')
      const cap = new T.Mesh(
        new T.CylinderGeometry(0.089, 0.093, 0.081, 40),
        new T.MeshStandardMaterial({
          color: tint,
          roughness: 0.3,
          emissive: tint,
          emissiveIntensity: 0.32,
        }),
      )
      cap.rotation.x = half
      cap.position.z = 0.101
      press.add(cap)
    }
    block(x, z, 0.49, 0.425)
    update.push((sim, time, dt) => {
      const on = sim.holding(id)
      led.color.set(on ? 0x89ffac : 0xf1a342)
      halo.material.color.copy(led.color)
      if (lever) press.rotation.x = T.MathUtils.damp(press.rotation.x, on ? 0.75 : -0.75, 17, dt)
      else press.position.z = T.MathUtils.damp(press.position.z, z + (on ? 0.144 : 0.177), 23, dt)
    })
  }
  b.roomShell(rear)
  block(-3, 3.11, 2.04, 0.72)
  root.add(new T.HemisphereLight(0xeaf8eb, 0x7a7e71, inspection ? 0.26 : 0.39))
  const main = new T.SpotLight(0xd6ffef, room === 2 ? 14 : 29, 12, 1.11, 0.84, 1.8)
  main.position.set(inspection ? 0.18 : -0.78, 2.999, inspection ? -3.19 : 0.25)
  main.target.position.set(0, 0, inspection ? -4.75 : -1.83)
  main.castShadow = true
  main.shadow.mapSize.set(1024, 1024)
  main.shadow.bias = -0.00035
  main.shadow.normalBias = 0.015
  main.shadow.radius = 2
  root.add(main, main.target)
  const cold = light(0xbdebdc, inspection ? 4.4 : 5.9, 5.9, 1.92, 2.64, inspection ? -5.91 : -2.12)
  light(0xe0f5e9, inspection ? 2.1 : 5.9, 5.64, -2.02, 2.51, inspection ? 0.78 : -2.01)
  b.fluorescent(-1.86, -1.82, !inspection)
  b.fluorescent(1.86, -1.82, !inspection)
  b.fluorescent(-0.64, 0.45, !inspection)
  b.fluorescent(1.92, 2.64, false)
  if (inspection) {
    b.observation(-1.78)
    b.fluorescent(-0.21, -3.32)
    b.fluorescent(2.36, -6.71)
    b.fluorescent(-2.36, -6.71)
    b.fluorescent(0.16, -7.32)
    light(0xe2ffe7, 3.39, 4.4, -2.3, 2.61, -5.8)
    light(0xeddfcb, 1.07, 2.82, -0.044, 2.046, -1.33)
    door(-1.38, rear + 0.11, false)
    chair(2.73, -5.48, -0.41)
  }
  const station = makeStation(props, inspection)
  const evidence = inspection ? undefined : createEvidence()
  if (evidence) {
    evidence.root.position.set(0.615, 0.851, 0.209)
    station.root.add(evidence.root)
    light(0xffe3b4, 0.26, 0.94, deckX + 0.48, 1.3, deckZ + 0.16)
  }
  station.root.position.set(deckX, 0, deckZ)
  root.add(station.root)
  b.shadow(deckX, deckZ, 3.87, 2.1, 0.98)
  block(deckX, deckZ, 2.23, 0.8)
  place('cup', deckX + 0.988, deckZ - 0.264, 0, 0.85)
  place('cup', deckX + 0.836, deckZ - 0.257, 0.45, 0.85)
  b.glow(deckX - 0.261, 1.096, deckZ - 0.045, 0.53, 0.31, 0xffae52, 0.61)
  b.glow(deckX + 0.366, 0.877, deckZ - 0.063, 0.13, 0.105, 0xff280a, 0.81)
  for (const led of [0.28, 0.35]) b.glow(deckX + led, 0.876, deckZ - 0.128, 0.06, 0.05, 0xff2106, 0.78)
  b.glow(deckX - 0.72, 1.19, deckZ + 0.31, 0.726, 0.44, 0x87fd81, 0.115)
  if (!inspection) {
    door(exitX, -3.375, true)
    chair(3.61, 0.865, -1.02)
    target('notes', deckX + 0.68, 0.923, deckZ + 0.167, deckX + 0.6, deckZ + 1.15)
    b.label('서 림 산 업 기 술 원     /     B 3', -2.13, 2.04, -3.465, 1.63, 0.231, 0, '#3c5048', '#e6e3c6')
    b.label(
      ['', '기 상 실', '신 호 실', '평 형 실'][room],
      room === 3 ? -1.08 : -0.085,
      1.59,
      -3.46,
      0.647,
      0.228,
    )
  }
  if (room === 1) {
    pad('button', '문 열림', -2.57, -0.92)
    pad('call', '호 출', 2.708, -3.14, false, '#759276')
    b.observation(3.437)
    b.plane(new T.MeshBasicMaterial({ color: 0x0c1412 }), 0, 1.71, 3.33, 3.54, 1.77, Math.PI)
    b.label('버튼을 누른 채로 유지', -2.57, 0.766, -0.742, 0.441, 0.109)
    light(0xffc364, 1.46, 1.93, -2.24, 1.74, -0.36)
  }
  if (room === 2) {
    pad('lever', '통신 전원', -2.48, -0.83, true)
    pad('receiver', '수 신', 1.15, -1.12, false, '#8cab99')
    b.box(green, 0.21, 1.35, -1.99, 0.165, 2.7, 2.94)
    block(0.21, -1.99, 0.16, 2.91)
    for (let j = 0; j < 16; j++) {
      b.box(edge, 0.21, 1.316, -0.605 - j * 0.175, 0.215, 2.59, 0.095)
    }
    b.box(green, 1.17, 1.33, -1.34, 1.75, 2.66, 0.135)
    for (const side of [-1, 1]) {
      b.box(edge, 1.17 + side * 0.853, 1.338, -1.26, 0.075, 2.676, 0.112)
      for (let i = 0; i < 39; i++)
        b.box(edge, 1.17 + side * 0.55, 0.903 + 0.038 * i, -1.24, 0.352, 0.029, 0.029)
    }
    for (const y of [0.122, 2.521]) b.box(trim, 1.17, y, -1.26, 1.67, 0.035, 0.025)
    b.shadow(1.17, -1.24, 3.36, 1.52)
    block(1.17, -1.34, 1.75, 0.135)
    b.label('방 음 부 스', 1.195, 2.184, -1.266, 1.12, 0.245)
    b.label('●  →  ●●      /      ●●  →  ●●●', 1.19, 1.877, -1.265, 1.293, 0.198)
    const power = light(0xffae49, 0, 2.34, 1.19, 2.015, -0.627)
    update.push((s) => {
      power.intensity = s.powered ? 3.45 : 0.25
    })
  }
  if (room === 3) {
    for (const sign of [-1, 1]) {
      for (const y of [0.3, 0.52, 0.74]) {
        b.pipe('#545d53', sign * 2.4, y, -3.342, 0.135, 3.44, 'x')
        for (let i = 1; i < 5; i++) b.pipe('#262d28', sign * i * 0.835, y, -3.342, 0.165, 0.064, 'x')
      }
      for (let i = 0; i < 13; i++)
        b.box('#a7873e', sign * 2.682, 0.007, -2.49 + i * 0.29, 0.044, 0.009, 0.206)
      b.shadow(sign * 2.682, -2.057, 1.162, 2.787)
    }
    pad('air', '급 기', -2.64, -0.98, true)
    pad('lock', '압력 고정', 2.64, -0.98, true, red)
    for (const x of [-2.64, 2.64]) {
      b.box(green, x, 1.961, -0.98, 0.55, 0.583, 0.23)
      const needle = gauge(b, x, 1.96, -0.832)
      update.push((s) => {
        needle.rotation.z =
          1.584 -
          T.MathUtils.clamp((s.locked ? 12 : Math.min(s.airTime, s.assist ? 15.9 : 24)) / 24, 0, 1) * 3.168
      })
    }
    const wheel = new T.Group()
    wheel.position.set(0.99, 1.131, -3.106)
    b.root.add(wheel)
    wheel.add(new T.Mesh(new T.TorusGeometry(0.255, 0.022, 10, 42), b.metal(red)))
    for (let i = 0; i < 3; i++) {
      const o = new T.Mesh(new T.BoxGeometry(0.495, 0.018, 0.024), b.metal(red))
      o.rotation.z = (i * Math.PI) / 3
      wheel.add(o)
    }
    b.pipe('#737b70', 0.99, 1.131, -3.279, 0.11, 0.39, 'z')
    b.label('격벽 해제', 1.108, 1.628, -3.438, 0.585, 0.159)
    target('wheel', 0.99, 1.131, -3.052)
    update.push((s) => {
      wheel.rotation.z = -s.progress * 8
    })
    for (const x of [-3.92, -3.695, 3.76]) {
      b.pipe('#67756b', x, 1.524, -2.52, 0.231, 3)
      for (const y of [0.17, 1.23, 2.71]) b.pipe('#383e37', x, y, -2.52, 0.27, 0.13)
    }
  }
  if (inspection) {
    // The two tape bays sit close together. Use a single physical interaction
    // point and offer the left/right control on the deck close-up.
    target('jog', -0.108, 0.922, deckZ + 0.081, 0, 0.022)
    target('call', 0.313, 0.926, deckZ - 0.034, 0.05, 0.09)
    if (room === 4) target('document', 0.536, 0.926, deckZ + 0.023, 0.268, 0.1)
    else {
      door(exitX, -1.576, true)
      pad('window', '창가 접점', -2.589, -1.378, true)
      pad('aisle', '통로 접점', -1.71, 0.48, true, red)
      pad('swap', '입회자 교대', 1.58, -1.304)
      target('prepare', 0.73, 0.951, deckZ + 0.21, 0.401, 0.062)
      target('stop', 0.119, 1.456, -1.641, 0, -0.033)
      b.label('시험 중단 준비', 0.705, 1.086, deckZ - 0.316, 0.482, 0.122)
    }
  }
  b.build()
  const bound = inspection ? -1.1 : -3.097
  const hits = (x: number, z: number) => blocks.some(([l, n, r, s]) => x > l && x < r && z > n && z < s)
  function move(p: Pose, dx: number, dz: number) {
    const x = T.MathUtils.clamp(p.x + dx, -3.97, 3.97)
    const z = T.MathUtils.clamp(p.z + dz, bound, 3.081)
    if (!hits(x, p.z)) p.x = x
    if (!hits(p.x, z)) p.z = z
  }
  // Visibility graph for tap-to-walk. The boxes already include the player's
  // radius, so each turn clears the actual walls and instrument cabinets.
  type Step = { x: number; z: number }
  const turns = blocks
    .flatMap(([l, n, r, s]) => [
      { x: l - 0.08, z: n - 0.08 },
      { x: r + 0.08, z: n - 0.08 },
      { x: l - 0.08, z: s + 0.08 },
      { x: r + 0.08, z: s + 0.08 },
    ])
    .filter((p) => !hits(p.x, p.z) && Math.abs(p.x) < 3.97 && p.z > bound && p.z < 3.08)
  function clear(a: Step, b: Step) {
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.048)
    for (let i = 1; i < count; i++)
      if (hits(a.x + ((b.x - a.x) * i) / count, a.z + ((b.z - a.z) * i) / count)) return false
    return true
  }
  function path(p: Pose, target: Point): Step[] {
    const points = [p, target.stand, ...turns]
    const distances = points.map(() => Infinity)
    const prev = points.map(() => -1)
    const done = new Set<number>()
    distances[0] = 0
    while (done.size < points.length) {
      let here = -1
      distances.forEach((d, i) => {
        if (!done.has(i) && d < (here < 0 ? Infinity : distances[here])) here = i
      })
      if (here < 0 || here === 1) break
      done.add(here)
      const a = points[here]
      points.forEach((b, i) => {
        const len = distances[here] + Math.hypot(a.x - b.x, a.z - b.z)
        if (!done.has(i) && len < distances[i] && clear(a, b)) {
          distances[i] = len
          prev[i] = here
        }
      })
    }
    const result: Step[] = []
    for (let k = prev[1]; k > 0; k = prev[k]) result.unshift(points[k])
    return result
  }
  return {
    root,
    devices,
    move,
    path,
    update(
      sim: Simulation,
      t: number,
      dt: number,
      steady: boolean,
      screen?: [string, string],
      beforeEjection = false,
    ) {
      if (screen) station.display(...screen)
      else station.display('재생  ' + sim.count, '재실  ' + sim.occupants)
      // The archive replays the moment before either cassette was removed.
      for (const s of slots) station.eject(s, !beforeEjection && !sim.inserted(s), dt)
      cold.intensity =
        (inspection ? 4.4 : 5.9) *
        (steady ? 1 : 1 + 0.014 * Math.sin(t * 29) - 0.24 * Math.pow(Math.max(0, Math.cos(t * 1.28)), 120))
      update.forEach((f) => f(sim, t, dt))
    },
    dispose() {
      evidence?.dispose()
      station.dispose()
      main.shadow.dispose()
      b.dispose()
      root.removeFromParent()
    },
  }
}

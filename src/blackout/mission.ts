// Simulation in metres and seconds. +X points right, -Z is down the platform.
export type Point = { x: number; y: number; z: number }
export const point = (x: number, y: number, z: number): Point => ({ x, y, z })
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const offset = (p: Point, v: Point, s: number) => point(p.x + v.x * s, p.y + v.y * s, p.z + v.z * s)
export function bearing(yaw: number, pitch: number) {
  return point(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
}
export const controls = () => ({
  right: 0,
  forward: 0,
  fire: false,
  aim: false,
  sprint: false,
  crouch: false,
  jump: false,
  reload: false,
  interact: false,
  grenade: false,
  light: false,
})
export type Controls = ReturnType<typeof controls>
export const relays = [point(-6.8, 1.32, 13), point(6.5, 1.32, -16)]
export const exit = point(8.75, 1.2, -33)
export const radio = point(-7.55, 1, -35)
export const supplies = [point(6, 0.6, 23), point(-7, 0.6, -6), point(1, 0.6, -28)]
export const magazine = 30
export const reloadTime = 1.74
export const arrivalTime = 54
export const maxRange = 84
export const crates = [
  [-2.7, 26, 2.9, 1.28, 1.2],
  [3.4, 19, 2.6, 1.65, 1.3],
  [-2.8, 9, 2.8, 1.26, 1.2],
  [6.8, 6, 1.7, 1.52, 1.2],
  [1.4, 2.4, 2.4, 1.25, 1.2],
  [-6.6, -1, 2, 1.78, 1.35],
  [-1.6, -8, 2.5, 1.34, 1.2],
  [4.3, -10, 2.3, 1.67, 1.28],
  [1.8, -19, 2.6, 1.28, 1.2],
  [-4.1, -20, 2, 1.33, 1.3],
  [-1.3, -26, 2.5, 1.62, 1.28],
  [5.8, -29, 2, 1.24, 1.2],
  [-5.8, -32, 2, 1.7, 1.35],
  [2.7, -37, 3, 1.35, 1.2],
]
export type Chapter = 1 | 2 | 3 | 4
export type District = {
  spawn: Point
  halfWidth: number
  halfLength: number
  cover: number[][]
  nodes: Point[]
  supplies: Point[]
  finish: Point
}
// Cover uses the same metre-space tuples for rendering, line of sight, debris
// and movement. Preserve an escape lane through each bend of the concourse.
export const districts: Record<Chapter, District> = {
  1: { spawn: point(0, 1.64, 33), halfWidth: 9, halfLength: 43, cover: crates, nodes: relays, supplies, finish: exit },
  2: {
    spawn: point(0, 1.64, 35),
    halfWidth: 9,
    halfLength: 43,
    cover: [
      [-4.5, 30, 3.5, 1.2, 1.25],
      [4.2, 27, 2.5, 3.6, 5],
      [-2.5, 22, 4, 3.6, 3.2],
      [6.1, 18, 2.8, 1.15, 1.4],
      [2, 12, 4.5, 3.6, 4],
      [-4.9, 7, 4, 1.34, 1.25],
      [-0.8, 1, 4.8, 3.6, 5.5],
      [6, -3, 3.6, 1.23, 1.4],
      [-5.4, -8, 2.8, 3.6, 5],
      [2, -10, 2.6, 1.24, 1.25],
      [-1, -17, 4, 3.6, 4],
      [5, -22, 3.5, 1.35, 1.6],
      [-5.6, -25, 2, 1.2, 1.3],
      [2.7, -30, 3.4, 3.6, 4],
      [-3.8, -35, 4, 1.22, 1.2],
    ],
    nodes: [point(-6.8, 1.32, 15), point(6.6, 1.32, -14)],
    finish: point(0, 1.2, -42),
    supplies: [point(-6, 0.6, 19), point(6, 0.6, 5), point(-5, 0.6, -21)],
  },
  3: {
    spawn: point(3.7, 1.64, 46),
    halfWidth: 14,
    halfLength: 60,
    cover: [
      [-7, 42, 2, 1.55, 4.7],
      [9, 36, 2.1, 1.6, 4.7],
      [-9, 26, 2.1, 1.55, 4.6],
      [6, 24, 3.3, 1.22, 1],
      [-5.8, 18, 2.05, 1.6, 4.5],
      [7.1, 11, 2.05, 1.57, 4.5],
      [-7.6, 4, 4, 1.33, 1],
      [10, -3, 2.2, 1.6, 4.8],
      [-9, -8, 2.1, 1.56, 4.6],
      [6.5, -13, 3.3, 1.28, 1],
      [-5.9, -20, 2, 1.55, 4.5],
      [8, -25, 2.1, 1.55, 4.6],
      [-9, -32, 3.6, 1.3, 1],
      [6.8, -38, 2.1, 1.57, 4.6],
      [-6, -45, 2.1, 1.55, 4.7],
    ],
    nodes: [],
    finish: point(0, 1.2, -44),
    supplies: [point(4, 0.6, 14), point(-4, 0.6, -6), point(4, 0.6, -29)],
  },
  4: {
    spawn: point(0, 1.64, 40),
    halfWidth: 10,
    halfLength: 50,
    cover: [
      [-4.4, 33, 3.8, 1.2, 1.3],
      [5.4, 28, 3.5, 1.35, 1.2],
      [-1.5, 21, 3.6, 1.45, 1.1],
      [5.6, 15, 3.6, 1.6, 1.2],
      [-6, 8, 3.2, 1.28, 1.3],
      [1.3, 3.5, 3.5, 1.32, 1.2],
      [-3.2, -6, 3.5, 1.65, 1.25],
      [4.9, -14, 3.6, 1.22, 1.26],
      [-6.6, -19, 3.3, 1.32, 1.2],
      [1.3, -23, 3.2, 1.35, 1.2],
      [6.8, -30, 3.2, 1.27, 1.2],
      [-4.4, -35, 3.4, 1.3, 1.25],
    ],
    nodes: [point(-7, 1.32, 15), point(7, 1.32, -8)],
    finish: point(0, 1.2, -43),
    supplies: [point(6, 0.6, 20), point(-7, 0.6, -2), point(0, 0.6, -14), point(6, 0.6, -23)],
  },
}

type Box = { x1: number; y1: number; z1: number; x2: number; y2: number; z2: number }
const box = (x: number, z: number, w: number, h: number, d: number): Box => ({
  x1: x - w / 2,
  y1: 0,
  z1: z - d / 2,
  x2: x + w / 2,
  y2: h,
  z2: z + d / 2,
})
const columns: Box[] = []
for (let z = -36; z <= 36; z += 12) for (const x of [-4.5, 4.5]) columns.push(box(x, z, 1.06, 5, 1.06))
const obstacles = [
  ...columns,
  ...crates.map(([x, z, w, h, d]) => box(x, z, w, h, d)),
  ...relays.map((p) => box(p.x, p.z, 1.14, 1.85, 0.82)),
  box(radio.x, radio.z, 1, 1.1, 0.7),
]
const bounds = [box(-9.4, 0, 1, 12, 90), box(0, -43.5, 20, 8, 1), box(0, 43.5, 20, 8, 1)]
const solids = [...obstacles, ...bounds]
const trainBox = box(11.1, 0, 3.25, 3.9, 96)

// Slab intersections return distance along a unit ray. The small denominator
// keeps exact axis-aligned shots on the face of a box well defined.
function hitBox(o: Point, d: Point, b: Box) {
  const x = d.x || 1e-10,
    y = d.y || 1e-10,
    z = d.z || 1e-10
  const near = Math.max(
    ((x > 0 ? b.x1 : b.x2) - o.x) / x,
    ((y > 0 ? b.y1 : b.y2) - o.y) / y,
    ((z > 0 ? b.z1 : b.z2) - o.z) / z,
  )
  const far = Math.min(
    ((x > 0 ? b.x2 : b.x1) - o.x) / x,
    ((y > 0 ? b.y2 : b.y1) - o.y) / y,
    ((z > 0 ? b.z2 : b.z1) - o.z) / z,
  )
  return near <= far && far > 0 ? Math.max(0, near) : Infinity
}
export function raycast(o: Point, d: Point, train: number, limit = maxRange, blocks = solids) {
  let t = d.y < 0 ? Math.min(limit, -o.y / d.y) : limit
  for (const b of blocks) t = Math.min(t, hitBox(o, d, b))
  if (train > 0 && train < 2) {
    trainBox.z1 = (train - 1) * 115 - 48
    trainBox.z2 = trainBox.z1 + 96
    t = Math.min(t, hitBox(o, d, trainBox))
  }
  return t
}
// Keep surface decals on static cover. Temporary train geometry moves away.
function faceNormal(p: Point, blocks: Box[], area: District) {
  if (p.y < 0.001 && Math.abs(p.x) < area.halfWidth && Math.abs(p.z) < area.halfLength) return point(0, 1, 0)
  for (const b of blocks) {
    if (p.x < b.x1 - 0.001 || p.x > b.x2 + 0.001 || p.z < b.z1 - 0.001 || p.z > b.z2 + 0.001 || p.y > b.y2 + 0.001)
      continue
    if (Math.abs(p.y - b.y2) < 0.001) return point(0, 1, 0)
    if (Math.abs(p.x - b.x1) < 0.001) return point(-1, 0, 0)
    if (Math.abs(p.x - b.x2) < 0.001) return point(1, 0, 0)
    if (Math.abs(p.z - b.z1) < 0.001) return point(0, 0, -1)
    if (Math.abs(p.z - b.z2) < 0.001) return point(0, 0, 1)
  }
}
function sphereHit(o: Point, d: Point, p: Point, r: number) {
  const x = p.x - o.x,
    y = p.y - o.y,
    z = p.z - o.z
  const proj = x * d.x + y * d.y + z * d.z
  const disc = r * r - (x * x + y * y + z * z - proj * proj)
  return disc >= 0 && proj > 0 ? proj - Math.sqrt(disc) : Infinity
}
function slide(p: Point, dx: number, dz: number, radius: number, feet: number, blocks: Box[], area: District) {
  const w = area.halfWidth - 0.18
  const h = area.halfLength - 0.2
  p.x = clamp(
    p.x + dx,
    area === districts[1] ? -8.52 + radius : -w + radius,
    area === districts[1] ? 8.96 - radius : w - radius,
  )
  for (const b of blocks) {
    if (feet >= b.y2 || p.z <= b.z1 - radius || p.z >= b.z2 + radius) continue
    if (p.x > b.x1 - radius && p.x < b.x2 + radius) p.x = dx > 0 ? b.x1 - radius : b.x2 + radius
  }
  p.z = clamp(p.z + dz, -h + radius, h - radius)
  for (const b of blocks) {
    if (feet >= b.y2 || p.x <= b.x1 - radius || p.x >= b.x2 + radius) continue
    if (p.z > b.z1 - radius && p.z < b.z2 + radius) p.z = dz > 0 ? b.z1 - radius : b.z2 + radius
  }
}
export type Enemy = Point & {
  kind: 'heavy' | 'scout'
  stun: number
  sensorCooldown: number
  attacksBus: boolean
  id: number
  track: boolean
  hp: number
  maxHp: number
  cooldown: number
  target: Point | null
  charge: number
  flash: number
  damage: number
  yaw: number
  radius: number
}
export type Sound =
  | 'blackout'
  | 'emergency'
  | 'ready'
  | 'rifle'
  | 'click'
  | 'reload'
  | 'rack'
  | 'step'
  | 'impact'
  | 'critical'
  | 'kill'
  | 'laser'
  | 'warn'
  | 'pain'
  | 'toss'
  | 'blast'
  | 'bounce'
  | 'power'
  | 'alarm'
  | 'radio'
  | 'train'
  | 'supply'
  | 'won'
  | 'lost'
export type Event =
  | { type: 'sound'; name: Sound; at?: Point }
  | { type: 'tracer'; from: Point; to: Point; hostile: boolean }
  | { type: 'mark'; at: Point; normal: Point }
  | { type: 'burst'; at: Point; size: number }
export type Notice =
  | 'mall'
  | 'fuse'
  | 'gate'
  | 'street'
  | 'escort'
  | 'ambush'
  | 'repair'
  | 'bridge'
  | 'pylon'
  | 'unshielded'
  | 'evac'
  | 'cross'
  | 'intro'
  | 'alpha'
  | 'bravo'
  | 'clear'
  | 'secret'
  | 'supply'
  | 'express'
  | 'arriving'
  | 'board'
  | 'empty'
export type Status = 'playing' | 'won' | 'lost'
export type Difficulty = 'recruit' | 'standard' | 'veteran'
export const challenge = {
  recruit: { damage: 0.55, delay: 1.25, health: 0.8 },
  standard: { damage: 1, delay: 1, health: 1 },
  veteran: { damage: 1.45, delay: 0.83, health: 1.2 },
}
export class Mission {
  readonly area: District
  private playerCover: Box[] = obstacles
  private airCover: Box[] = columns
  private walls: Box[] = solids
  private readonly busBox = box(0, 36, 2.6, 3.05, 7)
  busHP = 100
  repairs = 3
  bossPhase = 0
  flashlight = true
  boss: Enemy | null = null
  wreck: { body: Enemy; age: number } | null = null
  busZ = 36
  time = 0
  status: Status = 'playing'
  player = point(0, 1.64, 33)
  yaw = 0
  pitch = 0
  aim = 0
  kick = 0
  slideTime = 0
  private steady = 0
  private lastSlide = -10
  sprint = 0
  crouch = 0
  move = 0
  foot = 0
  height = 0
  velocity = 0
  hp = 100
  pain = 0
  damageYaw = 0
  ammo = magazine
  reserve = 150
  grenades = 3
  reload = 0
  toss = 0
  flash = 0
  hit = 0
  critical = false
  points = 0
  pointsTime = 0
  frags = 0
  shots = 0
  hits = 0
  score = 0
  power = 0
  recovered = false
  train = 0
  eta = arrivalTime
  enemies: Enemy[] = []
  bombs: { p: Point; v: Point; life: number }[] = []
  collected = new Set<number>()
  events: Event[] = []
  notice: Notice = 'intro'
  noticeTime = 5.5
  private wave = 0
  private nextWave = 0
  private serial = 0
  private shotTimer = 0
  private nextStep = 0
  private lastDamage = -10
  private lastTrain = 0
  private passStart = -100
  private nextTrain = 13
  private config
  constructor(
    readonly difficulty: Difficulty = 'standard',
    readonly chapter: Chapter = 1,
  ) {
    this.config = challenge[difficulty]
    this.area = districts[chapter]
    this.player = { ...this.area.spawn }
    if (chapter !== 1) {
      const { cover, nodes, halfWidth: w, halfLength: l } = this.area
      this.playerCover = [
        ...cover.map(([x, z, a, h, d]) => box(x, z, a, h, d)),
        ...nodes.map((n) => box(n.x, n.z, 1.14, 1.85, 0.82)),
      ]
      if (chapter === 3) this.playerCover.push(this.busBox)
      this.airCover = this.playerCover.filter((b) => b.y2 > 1.95)
      this.walls = [
        ...this.playerCover,
        box(w + 0.5, 0, 1, 10, l * 2),
        box(-w - 0.5, 0, 1, 10, l * 2),
        box(0, l + 0.5, w * 2, 8, 1),
        box(0, -l - 0.5, w * 2, 8, 1),
      ]
      if (chapter === 2) {
        this.say('mall', 6)
        this.spawn(-1, 26)
        this.spawn(-6, 22)
        this.spawn(5.6, 13)
        this.eta = 18
      } else if (chapter === 3) {
        this.say('street', 6)
        this.nextWave = 1
      } else {
        this.say('bridge', 6)
        this.spawn(-6, 22)
        this.spawn(6, 23)
        const hp = Math.round(3200 * this.config.health)
        this.boss = {
          x: 0,
          y: 4,
          z: -27,
          kind: 'heavy',
          id: 0,
          hp,
          maxHp: hp,
          radius: 2,
          cooldown: 4,
          charge: 0,
          flash: 0,
          damage: 0,
          yaw: 0,
          target: null,
          track: false,
          attacksBus: false,
          stun: 0,
          sensorCooldown: 0,
        }
      }
      for (const e of this.enemies) e.cooldown += 2
      return
    }
    this.spawn(-1, 19)
    this.spawn(5, 11)
    this.spawn(-6, 4)
    this.wave = 1
    this.nextWave = 10
    // Let new players orient themselves before the first laser lock.
    for (const enemy of this.enemies) enemy.cooldown += 2.3
  }
  private say(n: Notice, duration = 3.6) {
    this.notice = n
    this.noticeTime = duration
  }
  private sound(name: Sound, at?: Point) {
    this.events.push({ type: 'sound', name, at })
  }
  private spawn(x: number, z: number, heavy = false, track = false) {
    const hp = Math.ceil((heavy ? 295 : 112) * this.config.health)
    this.enemies.push({
      x,
      y: 2.25,
      z,
      id: ++this.serial,
      stun: 0,
      sensorCooldown: 0,
      attacksBus: false,
      kind: heavy ? 'heavy' : 'scout',
      hp,
      maxHp: hp,
      track,
      cooldown: 1.2 + Math.random() * 1.8,
      target: null,
      flash: 0,
      damage: 0,
      charge: 0,
      yaw: 0,
      radius: heavy ? 0.76 : 0.54,
    })
  }
  get clear() {
    return this.wave === 2 && this.enemies.length === 0 && this.power < 2
  }
  get destination() {
    if (this.chapter === 3) return point(0, 1.3, this.busZ)
    if (this.boss && this.power === 2) return this.boss
    return this.area.nodes[this.power] ?? this.area.finish
  }
  get canBoard() {
    return this.chapter === 1 && this.power === 2 && this.eta <= 0
  }
  get busGap() {
    return Math.hypot(
      Math.max(0, Math.abs(this.player.x) - 1.3),
      Math.max(0, Math.abs(this.player.z - this.busZ) - 3.5),
    )
  }
  get blocked() {
    return Math.abs(this.player.x) < 1.68 && this.player.z < this.busZ && this.player.z > this.busZ - 4.15
  }
  get nearby() {
    if (this.chapter === 3) {
      if (this.busGap > 2.5) return null
      if (this.busZ <= -44) return 'evacuate'
      return this.repairs > 0 && this.busHP < 98 ? 'repair' : null
    }
    if (this.chapter !== 1) {
      if (distance(this.player, this.destination) > 2.55) return null
      if (this.power < 2) return this.chapter === 2 ? 'fuse' : 'pylon'
      if (this.chapter === 2) return this.eta > 0 ? 'wait' : 'stairs'
      return !this.boss ? 'evacuate' : null
    }
    if (!this.recovered && distance(this.player, radio) < 2.15) return 'radio'
    if (distance(this.player, this.destination) > 2.55) return null
    if (this.power < 2) return this.clear ? 'switch' : 'locked'
    return this.canBoard ? 'board' : 'wait'
  }
  get accuracy() {
    return this.shots ? Math.round((100 * this.hits) / this.shots) : 0
  }
  private interact() {
    switch (this.nearby) {
      case 'fuse':
      case 'pylon':
        this.power++
        this.score += 500
        this.hp = Math.min(100, this.hp + 35)
        this.reserve = Math.max(this.reserve, 120)
        this.sound('power')
        if (this.chapter === 2) {
          this.say(this.power === 1 ? 'fuse' : 'gate', 5)
          if (this.power === 1) {
            this.spawn(-5, 0)
            this.spawn(5, -3)
            this.spawn(-4, 9, true)
          } else {
            this.spawn(-6, -24)
            this.spawn(6, -27, true)
            this.spawn(0, -9)
          }
        } else {
          this.say(this.power === 1 ? 'pylon' : 'unshielded', 5)
          this.spawn(-6, -13, this.power === 2)
          this.spawn(5, -21)
        }
        break
      case 'repair':
        this.repairs--
        this.busHP = Math.min(100, this.busHP + 38)
        this.sound('rack')
        this.say('repair', 2)
        break
      case 'radio':
        this.recovered = true
        this.score += 750
        this.say('secret', 5)
        this.sound('radio')
        break
      case 'switch':
        this.power++
        this.score += 500
        this.hp = 100
        this.reserve = Math.max(this.reserve, 150)
        this.grenades = Math.max(this.grenades, 3)
        this.wave = 0
        this.nextWave = this.time + 2.2
        this.say(this.power === 1 ? 'alpha' : 'bravo', 5)
        this.sound('power')
        break
      case 'stairs':
      case 'evacuate':
      case 'board':
        if (this.chapter === 3) this.score += Math.round(this.busHP * 8)
        this.status = 'won'
        this.score += 1000 + Math.max(0, 1800 - Math.floor(this.time) * 6)
        this.sound('won')
        break
    }
  }
  private station(dt: number) {
    if (this.time >= this.nextTrain && this.power < 2) {
      this.passStart = this.time
      this.nextTrain = this.time + 33
      this.say('express')
      this.sound('alarm')
    }
    const pass = (this.time - this.passStart - 2.5) / 5.6
    this.train = pass > 0 && pass < 2 ? pass : 0
    if (this.power < 2) {
      // Each relay is protected by two squads. Spawn reinforcements early
      // if the current squad is eliminated before its timer expires.
      if (this.wave === 0 && this.time >= this.nextWave) {
        this.spawn(-1, -3)
        this.spawn(6, -5)
        this.spawn(-6, -14, true)
        this.nextWave = this.time + 12
        this.wave = 1
      } else if (this.wave === 1 && (this.time >= this.nextWave || !this.enemies.length)) {
        this.spawn(13.8, this.power === 0 ? 8 : -15, false, true)
        this.spawn(-2, this.power === 0 ? 2 : -28, true)
        this.spawn(3, this.power === 0 ? 7 : -25)
        if (this.power === 1) this.spawn(-7, -24)
        this.wave = 2
      }
      if (this.clear && this.noticeTime <= 0 && this.notice !== 'clear') this.say('clear', 4)
    } else {
      const before = this.eta
      this.eta = Math.max(0, this.eta - dt)
      if (this.time >= this.nextWave && this.wave < 4) {
        const rear = this.wave === 1 || this.wave === 3
        const z = rear ? clamp(this.player.z + 16, -18, 40) : -40
        this.spawn(-6.7, z, this.wave >= 2)
        this.spawn(1, z + 1)
        this.spawn(6.6, z, this.wave === 3)
        this.wave++
        this.nextWave = this.time + 13
      }
      if (this.eta < 11) {
        if (this.eta + dt >= 11) {
          this.sound('alarm')
          this.say('arriving', 5)
        }
        this.train = 1 - Math.pow(clamp((this.eta - 1.5) / 9.5), 2)
        if (this.eta === 0 && before > 0) this.say('board', 5)
      }
    }
    if (this.lastTrain === 0 && this.train > 0) this.sound('train')
    this.lastTrain = this.train
  }
  private mall(dt: number) {
    if (this.power === 2 && this.eta > 0) {
      this.eta = Math.max(0, this.eta - dt)
      if (this.eta < 11 && this.wave === 0) {
        this.spawn(-5, -37, true)
        this.spawn(4, -38)
        this.spawn(7, -18)
        this.wave = 1
      }
      if (!this.eta) {
        this.sound('power')
        this.say('cross')
      }
    }
  }
  private escort(dt: number) {
    if (this.busZ <= -44) return
    // At each junction the bus stops until the ambush is cleared. It will
    // never run the player over or leave them behind while resupplying.
    if (this.wave < 5 && this.busZ <= 36 - 17 * this.wave && this.time >= this.nextWave) {
      for (const x of [-6, 5, 10, -10]) {
        const z = this.busZ + (x === -10 ? 13 : -12) + (x === 5 ? -5 : 0)
        this.spawn(x, z, this.wave >= 2 && x === 5)
      }
      this.wave++
      this.say('ambush')
      this.sound('alarm')
    }
    if (this.enemies.length || this.time < this.nextWave || this.busGap > 10 || this.blocked) return
    this.busZ = Math.max(-44, this.busZ - 3.65 * dt)
    this.busBox.z1 = this.busZ - 3.5
    this.busBox.z2 = this.busZ + 3.5
    if (this.busZ === -44) {
      this.say('evac')
      this.sound('power')
    }
  }
  private bridge(dt: number) {
    const b = this.boss
    if (!b) {
      // The command link fails at the killing shot. The carrier keeps falling
      // independently, so its hulk can never lock on or take a second hit.
      if (!this.wreck) return
      const { body, age } = this.wreck
      const t = (this.wreck.age += dt)
      body.y += (2.6 - 9.81 * (t - dt / 2)) * dt
      body.yaw += dt * 0.57
      for (const side of [-1, 1]) {
        const failure = side < 0 ? 0.18 : 0.53
        if (age < failure && t >= failure) {
          const at = offset(body, point(Math.cos(body.yaw), 0, -Math.sin(body.yaw)), side * 3)
          this.events.push({ type: 'burst', at, size: 1.6 })
          this.sound('kill', at)
        }
      }
      if (body.y <= 1.2) {
        this.wreck = null
        this.events.push({ type: 'burst', at: body, size: 4.4 })
        this.sound('blast', body)
      }
      return
    }
    const p = this.player
    b.yaw = Math.atan2(p.x - b.x, p.z - b.z)
    b.damage = Math.max(0, b.damage - dt * 6)
    b.flash = Math.max(0, b.flash - dt * 9)
    if (b.hp / b.maxHp < 0.5 && !this.bossPhase) {
      this.bossPhase = 1
      this.spawn(-7, -25)
      this.spawn(6, -31)
      this.sound('alarm')
    }
    if (!b.target) {
      b.x = ease(b.x, 5 * Math.sin(this.time * 0.67), 3, dt)
      b.y = 4.5 + 0.7 * Math.cos(this.time * 1.83)
      b.z = -27 + Math.sin(0.4 * this.time) * 3
      b.cooldown -= dt
      if (b.cooldown <= 0) {
        b.target = point(p.x, 0.04, p.z)
        b.charge = 0.001
        this.sound('warn')
      }
    } else {
      b.charge += dt / ((this.bossPhase ? 1.25 : 1.85) * this.config.delay)
      if (b.charge >= 1) {
        const at = b.target
        this.events.push({ type: 'tracer', from: { ...b }, to: at, hostile: true }, { type: 'burst', at, size: 2.4 })
        this.sound('blast', at)
        if (Math.hypot(p.x - at.x, p.z - at.z) < 3.6) {
          this.damagePlayer(32, b)
        }
        b.target = null
        b.charge = 0
        b.flash = 1
        b.cooldown = (this.bossPhase ? 1.5 : 2.7) * this.config.delay
      }
    }
  }
  private damagePlayer(amount: number, source: Point) {
    this.hp = Math.max(0, this.hp - amount * this.config.damage)
    this.lastDamage = this.time
    this.pain = 1
    this.damageYaw = Math.atan2(source.x - this.player.x, this.player.z - source.z)
    this.sound('pain')
  }
  private mission(dt: number) {
    if (this.chapter === 1) this.station(dt)
    else if (this.chapter === 2) this.mall(dt)
    else if (this.chapter === 3) this.escort(dt)
    else this.bridge(dt)
    const { supplies } = this.area
    // An empty platform must never leave the player without a way to finish.
    if (!this.ammo && !this.reserve && this.collected.size === supplies.length) this.collected.clear()
    for (let i = 0; i < supplies.length; i++) {
      if (
        !this.collected.has(i) &&
        distance(this.player, supplies[i]) < 1.95 &&
        (this.hp < 96 || this.reserve < 121 || this.grenades < 3)
      ) {
        this.hp = Math.min(100, this.hp + 45)
        this.reserve += 60
        this.grenades++
        this.collected.add(i)
        this.say('supply', 2.4)
        this.sound('supply')
      }
    }
  }
  private hurt(enemy: Enemy, amount: number, critical: boolean) {
    if (enemy === this.boss && this.power < 2) {
      this.sound('click')
      if (this.noticeTime < 0.2) this.say('bridge', 2)
      return
    }
    enemy.hp -= amount
    enemy.damage = 1
    this.hit = 1
    this.critical = critical
    if (enemy.hp <= 0) {
      this.frags++
      this.points = (enemy.kind === 'heavy' ? 250 : 100) + (critical ? 50 : 0)
      this.pointsTime = 1
      this.score += this.points
      this.sound('kill', enemy)
      this.events.push({ type: 'burst', at: enemy, size: 1.3 })
      if (enemy === this.boss) {
        this.wreck = { body: { ...enemy, target: null }, age: 0 }
        this.boss = null
        for (const drone of this.enemies) this.events.push({ type: 'burst', at: drone, size: 1.3 })
        this.enemies.length = 0
        this.score += 2500
        this.sound('blast', enemy)
        this.events.push({ type: 'burst', at: enemy, size: 3.6 })
        this.say('evac', 6)
      } else {
        this.enemies.splice(this.enemies.indexOf(enemy), 1)
        if (this.chapter === 3 && !this.enemies.length) {
          this.score += 250
          this.say('escort')
          this.sound('power')
          this.reserve = Math.max(this.reserve, 90)
        }
      }
    } else this.sound(critical ? 'critical' : 'impact', enemy)
  }
  get targets() {
    return this.boss ? [...this.enemies, this.boss] : this.enemies
  }
  private trace(o: Point, d: Point, limit = maxRange) {
    return raycast(o, d, this.train, limit, this.walls)
  }
  private shoot() {
    this.shotTimer = 0.099
    this.ammo--
    this.shots++
    const p = this.player
    const spread = (0.005 + 0.013 * this.kick + 0.009 * this.move) * (1 - 0.91 * this.aim) * (1 - 0.35 * this.crouch)
    const d = bearing(this.yaw + (Math.random() - 0.5) * spread, this.pitch + (Math.random() - 0.5) * spread)
    let t = this.trace(p, d)
    let victim: Enemy | undefined
    for (const e of this.targets) {
      const hit = sphereHit(p, d, e, e.radius)
      if (hit < t) {
        victim = e
        t = hit
      }
    }
    const at = offset(p, d, t)
    this.sound('rifle')
    if (victim) {
      this.hits++
      const optic = offset(victim, point(Math.sin(victim.yaw), 0, Math.cos(victim.yaw)), victim.radius * 0.71)
      const critical = sphereHit(p, d, optic, victim === this.boss ? 0.85 : victim.radius * 0.38) < Infinity
      this.hurt(victim, critical ? 95 : 38, critical)
    }
    if (!victim && t < maxRange) {
      const normal = faceNormal(at, this.walls, this.area)
      if (normal) this.events.push({ type: 'mark', at, normal })
    }
    if (t < maxRange) this.events.push({ type: 'burst', at, size: victim ? 0.42 : 0.22 })
    const barrel = offset(p, d, 0.75)
    barrel.x += Math.cos(this.yaw) * 0.21 * (1 - this.aim)
    barrel.z += Math.sin(this.yaw) * 0.21 * (1 - this.aim)
    barrel.y -= 0.15
    this.events.push({ type: 'tracer', from: barrel, to: at, hostile: false })
    this.flash = 1
    this.kick = Math.min(1, this.kick + 0.6)
    const climb = 0.012 * (1 - 0.47 * this.aim) * (1 - 0.24 * this.crouch)
    this.pitch = clamp(this.pitch + climb, -1.45, 1.45)
    this.steady += climb * 0.72
    this.yaw += (Math.random() - 0.5) * 0.008
  }
  private weapons(i: Controls, dt: number) {
    const returnAngle = this.steady * (1 - Math.exp(-dt * 8))
    this.pitch = clamp(this.pitch - returnAngle, -1.45, 1.45)
    this.steady -= returnAngle
    this.shotTimer = Math.max(0, this.shotTimer - dt)
    this.kick *= Math.exp(-dt * 13)
    this.flash = Math.max(0, this.flash - 20 * dt)
    this.hit = Math.max(0, this.hit - dt * 5)
    if (this.reload > 0) {
      const prev = this.reload
      this.reload += dt / reloadTime
      if (this.reload >= 0.72 && prev < 0.72) this.sound('rack')
      if (this.reload >= 1) {
        const count = Math.min(this.reserve, magazine - this.ammo)
        this.ammo += count
        this.reserve -= count
        this.reload = 0
      }
    } else if (this.toss > 0) {
      const prev = this.toss
      this.toss += dt / 0.65
      if (prev < 0.42 && this.toss >= 0.42) {
        const v = bearing(this.yaw, this.pitch + 0.13)
        this.bombs.push({ p: { ...this.player }, v: point(v.x * 15, v.y * 15 + 3, v.z * 15), life: 1.7 })
      }
      if (this.toss >= 1) this.toss = 0
    } else if (i.grenade && this.grenades) {
      this.grenades--
      this.toss = 0.001
      this.sound('toss')
    } else if ((i.reload || (!this.ammo && this.shotTimer === 0)) && this.ammo < magazine && this.reserve) {
      this.reload = 0.001
      this.sound('reload')
    } else if (i.fire && this.shotTimer === 0 && this.sprint < 0.35) {
      if (this.ammo) this.shoot()
      else {
        this.sound('click')
        this.shotTimer = 0.45
        this.say('empty', 2)
      }
    }
    for (const b of [...this.bombs]) {
      b.life -= dt
      b.v.y -= 15 * dt
      const speed = Math.hypot(b.v.x, b.v.y, b.v.z)
      const dir = point(b.v.x / speed, b.v.y / speed, b.v.z / speed)
      if (this.trace(b.p, dir) < speed * dt + 0.06 && b.p.y > 0.12) {
        b.v.x *= -0.38
        b.v.z *= -0.38
        b.v.y *= 0.4
        this.sound('bounce', b.p)
      }
      b.p = offset(b.p, b.v, dt)
      if (b.p.y < 0.09) {
        if (b.v.y < -1.2) this.sound('bounce', b.p)
        b.v.y = Math.abs(b.v.y) * 0.34
        b.v.x *= 0.64
        b.v.z *= 0.64
        b.p.y = 0.09
      }
      if (b.life <= 0) {
        this.events.push({ type: 'burst', at: b.p, size: 2.4 })
        this.sound('blast', b.p)
        for (const e of [...this.targets]) {
          const dist = distance(e, b.p)
          if (dist < 8) this.hurt(e, Math.max(80, 430 - dist * 46), false)
        }
        this.bombs.splice(this.bombs.indexOf(b), 1)
      }
    }
  }
  private drones(dt: number) {
    for (const e of this.enemies) {
      const p = this.player,
        dist = distance(e, p),
        heavy = e.kind === 'heavy'
      const yaw = Math.atan2(p.x - e.x, p.z - e.z)
      e.yaw = yaw
      e.damage = Math.max(0, e.damage - dt * 7)
      e.flash = Math.max(0, e.flash - dt * 12)
      const t = this.time + e.id * 4
      if (this.chapter === 2) {
        const beam = bearing(this.yaw, this.pitch)
        const dot = ((e.x - p.x) * beam.x + (e.y - p.y) * beam.y + (e.z - p.z) * beam.z) / dist
        e.sensorCooldown = Math.max(0, e.sensorCooldown - dt)
        if (this.flashlight && dot > 0.988 && dist < 14 && !e.sensorCooldown && this.canSee(p, e)) {
          e.sensorCooldown = 6
          e.stun = 1.85
          e.charge = 0
          e.target = null
          e.cooldown = 1
          this.sound('critical', e)
        }
        if (e.stun > 0) {
          e.stun = Math.max(0, e.stun - dt)
          continue
        }
      }
      if (!e.target) {
        if (e.track) {
          e.z = clamp(e.z + clamp(p.z - e.z + Math.sin(t) * 10, -3.4, 3.4) * dt, -41, 41)
        } else {
          const speed = heavy ? 2.5 : 3.9
          const s = clamp((dist - (heavy ? 9 : 10)) / 5, -0.75, 1) * speed
          const strafe = Math.sin(t * 1.25) * speed * 0.5
          slide(
            e,
            (Math.sin(yaw) * s + Math.cos(yaw) * strafe) * dt,
            (Math.cos(yaw) * s - Math.sin(yaw) * strafe) * dt,
            e.radius,
            0,
            this.airCover,
            this.area,
          )
        }
        e.y = ease(e.y, 2.45 + 0.43 * Math.sin(1.7 * t) + (heavy ? 0.27 : 0), 5, dt)
        e.cooldown -= dt
        if (this.chapter === 3 && e.id % 2 === 0 && e.cooldown <= 0 && Math.abs(e.z - this.busZ) < 24) {
          const target = point(Math.sign(e.x) * 1.32, 1.6, this.busZ)
          if (this.canSee(e, target)) {
            e.target = target
            e.charge = 0.001
            e.attacksBus = true
            continue
          }
        }
        if (e.cooldown <= 0 && dist < (this.chapter === 2 && !this.flashlight ? 8 : 26) && this.canSee(e, p)) {
          e.attacksBus = false
          e.target = { ...p }
          e.charge = 0.001
          if (dist < 14) this.sound('warn', e)
        }
      } else {
        e.charge += dt / ((heavy ? 1.2 : 0.85) * this.config.delay)
        if (e.charge >= 1) {
          const target = e.target
          const onBus = e.attacksBus && this.canSee(e, target)
          const hit = !e.attacksBus && distance(p, target) < (heavy ? 1.25 : 0.86) && this.canSee(e, p)
          const dist = Math.max(distance(e, target), 0.001)
          const dir = point((target.x - e.x) / dist, (target.y - e.y) / dist, (target.z - e.z) / dist)
          const to = hit ? { ...p } : onBus ? target : offset(e, dir, this.trace(e, dir))
          this.events.push({ type: 'tracer', from: { ...e }, to, hostile: true })
          this.sound('laser', e)
          if (hit) this.damagePlayer(heavy ? 21 : 12, e)
          else {
            if (onBus) this.busHP = Math.max(0, this.busHP - (heavy ? 6 : 4) * this.config.damage)
            this.events.push({ type: 'burst', at: to, size: 0.35 })
          }
          e.target = null
          e.charge = 0
          e.flash = 1
          e.cooldown = (1.65 + Math.random() * 1.1) * this.config.delay
        }
      }
    }
  }
  canSee(a: Point, b: Point) {
    const dist = distance(a, b)
    if (dist < 0.01) return true
    return this.trace(a, point((b.x - a.x) / dist, (b.y - a.y) / dist, (b.z - a.z) / dist), dist) >= dist - 0.01
  }
  tick(i: Controls, dt: number) {
    if (this.status !== 'playing') return
    this.time += dt
    this.noticeTime = Math.max(0, this.noticeTime - dt)
    this.pointsTime = Math.max(0, this.pointsTime - dt)
    this.pain = Math.max(0, this.pain - dt * 1.8)
    if (this.time - this.lastDamage > 5 && this.hp < 75) this.hp = Math.min(75, this.hp + dt * 6)
    if (i.crouch && this.sprint > 0.8 && i.forward > 0 && this.time - this.lastSlide > 1.6 && !this.height) {
      this.lastSlide = this.time
      this.slideTime = 0.62
      this.sound('toss')
    }
    this.slideTime = i.crouch && i.forward > 0 ? Math.max(0, this.slideTime - dt) : 0
    const sprint = i.sprint && !i.fire && !i.aim && i.forward > 0 && !i.crouch
    this.aim = ease(this.aim, i.aim && !this.reload && !this.toss ? 1 : 0, 19, dt)
    this.sprint = ease(this.sprint, sprint ? 1 : 0, 12, dt)
    this.crouch = ease(this.crouch, i.crouch ? 1 : 0, 15, dt)
    const len = Math.hypot(i.forward, i.right),
      amount = Math.min(1, len)
    this.move = ease(this.move, amount, 12, dt)
    const speed =
      this.slideTime > 0
        ? 2.2 + this.slideTime * 11
        : (sprint ? 7.3 : 4.45) * (1 - 0.42 * this.aim) * (1 - 0.52 * this.crouch)
    const scale = (dt * speed) / Math.max(1, len)
    if (i.jump && this.height === 0 && !i.crouch) this.velocity = 4.4
    this.velocity -= dt * 13.6
    this.height = Math.max(0, this.height + this.velocity * dt)
    if (this.height === 0) this.velocity = 0
    this.foot += dt * amount * speed * 2.4
    if (this.foot > this.nextStep && this.height === 0 && !this.slideTime) {
      this.sound('step')
      this.nextStep = this.foot + Math.PI
    }
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw)
    slide(
      this.player,
      (c * i.right + s * i.forward) * scale,
      (s * i.right - c * i.forward) * scale,
      0.33,
      this.height,
      this.playerCover,
      this.area,
    )
    this.player.y = 1.64 + this.height - this.crouch * 0.64 + 0.024 * Math.sin(this.foot * 2) * this.move
    if (i.light && this.chapter === 2) {
      this.flashlight = !this.flashlight
      this.sound('click')
    }
    if (i.interact) this.interact()
    if (this.status === 'playing') {
      this.mission(dt)
      this.weapons(i, dt)
      this.drones(dt)
      if (this.hp <= 0 || this.busHP <= 0) {
        this.status = 'lost'
        this.sound('lost')
      }
    }
    i.light = i.interact = i.jump = i.grenade = i.reload = false
  }
}

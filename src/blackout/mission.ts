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
export const weapons = ['rifle', 'pistol', 'knife'] as const
export type Weapon = (typeof weapons)[number]
export type Gun = Exclude<Weapon, 'knife'>
export type GunParts = {
  optic: 'standard' | 'reflex'
  muzzle: 'standard' | 'brake' | 'suppressor'
  magazine: 'standard' | 'extended' | 'quick'
  finish: 'graphite' | 'sand' | 'arctic'
}
export type Loadout = Record<Gun, GunParts>
export const magazine = 30
export const reloadTime = 1.74
export const pistolMagazine = 12
export const pistolReload = 1.19

// The renderer and the simulation share the front face of each target.
export const rangeTargets = [
  { x: -2.6, y: 1.64, z: -5, radius: 0.58 },
  { x: 0, y: 1.64, z: -10, radius: 0.82 },
  { x: 4.5, y: 2.2, z: -20, radius: 1.2 },
] as const
export const bladeTarget = { x: 0, y: 1.64, z: -1.7, radius: 0.36 }
type RangeImpact = Point & { points: number; time: number }

function rangeShot(p: Point, d: Point, limit: number) {
  if (d.z >= 0) return
  // The targets are ordered from the firing line to the backstop.
  for (const target of rangeTargets) {
    const t = (target.z - p.z) / d.z
    if (t >= limit) break
    const at = point(p.x + t * d.x, p.y + t * d.y, target.z)
    // A shot on a boundary earns the inner ring despite projection roundoff.
    const r = Math.hypot(at.x - target.x, at.y - target.y) / target.radius - 1e-10
    if (r <= 1) return { at, points: r <= 0.2 ? 10 : r <= 0.6 ? 5 : 1 }
  }
}

// Validate each choice independently so older saved builds can retain their
// compatible parts. Never import computed stats or ammunition from storage.
export function parseLoadout(raw: unknown): Loadout {
  function fields(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  }
  function parts(value: unknown): GunParts {
    const p = fields(value)
    return {
      optic: p.optic === 'reflex' ? p.optic : 'standard',
      muzzle: p.muzzle === 'brake' || p.muzzle === 'suppressor' ? p.muzzle : 'standard',
      magazine: p.magazine === 'extended' || p.magazine === 'quick' ? p.magazine : 'standard',
      finish: p.finish === 'sand' || p.finish === 'arctic' ? p.finish : 'graphite',
    }
  }
  const saved = fields(raw)
  return { rifle: parts(saved.rifle), pistol: parts(saved.pistol) }
}
export const defaultLoadout = (): Loadout => parseLoadout(null)

// Shared by the workbench and the simulation. Reload is in seconds and
// capacity is in rounds. Other values multiply the gun's stock behaviour.
export function gunStats(gun: Gun, parts: GunParts) {
  const pistol = gun === 'pistol'
  const extended = parts.magazine === 'extended'
  const quick = parts.magazine === 'quick'
  const brake = parts.muzzle === 'brake'
  const suppressed = parts.muzzle === 'suppressor'
  return {
    capacity: (pistol ? pistolMagazine : magazine) + (extended ? (pistol ? 6 : 10) : 0),
    reload: (pistol ? pistolReload : reloadTime) * (extended ? 1.2 : quick ? 0.75 : 1),
    recoil: brake ? 0.72 : suppressed ? 0.9 : 1,
    spread: (brake ? 0.9 : 1) * (quick ? 1.08 : 1),
    aimSpeed: (parts.optic === 'reflex' ? 1.3 : 1) * (suppressed ? 0.86 : 1),
    flash: brake ? 1.18 : suppressed ? 0.23 : 1,
  }
}

export const controls = () => ({
  right: 0,
  forward: 0,
  fire: false,
  press: false,
  thrust: false,
  select: null as Weapon | null,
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
export const arrivalTime = 54
export const turnout = point(-7.1, 1.1, -24)
export const logbook = point(3.4, 1.2, -36.8)
export const shelter = point(-8.45, 1.18, -20)
// The group walks single file through the central aisle, then takes the
// service passage around the shuttered shop in front of exit 4.
export const evacuationRoute = [
  point(-8.2, 1.3, -20),
  point(-4.1, 1.3, -21.5),
  point(-0.1, 1.3, -23),
  point(-0.1, 1.3, -27),
  point(-1.1, 1.3, -30),
  point(-0.7, 1.3, -33),
  point(1.2, 1.3, -36),
  point(1.2, 1.3, -39.8),
]
export const maxRange = 84
// The stalled lift cuts the central sightline. The short western lane
// leads past the first-aid case, the exposed trackside lane leads to B.
export const stationLift = [-1.75, -7.4, 3.5, 5, 4.5]
export const crates = [
  [-2.7, 26, 2.9, 1.28, 1.2],
  [3.4, 19, 2.6, 1.65, 1.3],
  [-2.8, 9, 2.8, 1.26, 1.2],
  [6.8, 6, 1.7, 1.52, 1.2],
  [1.4, 2.4, 2.4, 1.25, 1.2],
  [-6.6, -1, 2, 1.78, 1.35],
  stationLift,
  [4.3, -10, 2.3, 1.67, 1.28],
  [1.8, -19, 2.6, 1.28, 1.2],
  [-4.1, -20, 2, 1.33, 1.3],
  [-1.3, -26, 2.5, 1.62, 1.28],
  [5.8, -29, 2, 1.24, 1.2],
  [-5.8, -32, 2, 1.7, 1.35],
  [2.7, -37, 3, 1.35, 1.2],
]
export type Chapter = 1 | 2 | 3 | 4 | 5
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
    spawn: point(0, 1.64, 21),
    halfWidth: 12,
    halfLength: 25,
    cover: [
      [-8, 14, 1.8, 9, 1.8],
      [8, 14, 1.8, 9, 1.8],
      [-8, 0, 1.8, 9, 1.8],
      [8, 0, 1.8, 9, 1.8],
      [-8, -14, 1.8, 9, 1.8],
      [8, -14, 1.8, 9, 1.8],
      [0, 2, 3.5, 1.14, 0.68],
      [-5, 10, 3.6, 1.2, 1.2],
      [5, 10, 3.6, 1.2, 1.2],
      [-5, -9, 3.6, 1.2, 1.2],
      [5, -9, 3.6, 1.2, 1.2],
      [-1.5, -15, 2.1, 1.28, 0.8],
      [2.4, 16, 2.1, 1.28, 0.8],
    ],
    nodes: [point(-3, 1.3, 1.5)],
    finish: point(0, 1.2, -23),
    supplies: [point(-9, 0.6, 7), point(8, 0.6, -6)],
  },
  4: {
    spawn: point(3.7, 1.64, 46),
    halfWidth: 14,
    halfLength: 60,
    cover: [
      [-7, 42, 2, 1.55, 4.7],
      [9, 36, 2.1, 1.6, 4.7],
      [-9, 26, 2.1, 1.55, 4.6],
      [-6, 22, 3.3, 1.22, 1],
      [-5.8, 18, 2.05, 1.6, 4.5],
      [7.1, 8.4, 2.05, 1.57, 4.5],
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
  5: {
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
    supplies: [point(6, 0.6, 20), point(-7, 0.6, -2), point(0, 0.6, -14), point(-4, 0.6, -22)],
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
  box(turnout.x, turnout.z, 1.1, 1.27, 0.82),
]
const bounds = [box(-9.4, 0, 1, 12, 90), box(0, -43.5, 20, 8, 1), box(0, 43.5, 20, 8, 1)]
const solids = [...obstacles, ...bounds]
// Order is shared with the station light grid. Only bullets hit the
// suspended fixtures. They cannot obstruct an enemy's view of the player.
export const stationTubes = Array.from({ length: 14 * 4 }, (_, i) =>
  point([-6.8, -2.7, 2.7, 6.8][i % 4], 4.42, Math.floor(i / 4) * 6 - 39),
)
const fixtures = stationTubes.map(({ x, z }) => ({ ...box(x, z, 0.47, 4.69, 4.51), y1: 4.384 }))
export const platformObstacles = obstacles
const trainBox = box(11.1, 0, 3.25, 3.9, 96)
const rangeWalls = [
  box(-10.5, -10, 1, 5, 26),
  box(10.5, -10, 1, 5, 26),
  box(0, 3.5, 20, 5, 1),
  box(0, -23.5, 20, 5, 1),
  { ...box(0, -10, 20, 6, 26), y1: 5 },
]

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
    if (p.y < b.y1 - 0.001) continue
    if (p.x < b.x1 - 0.001 || p.x > b.x2 + 0.001 || p.z < b.z1 - 0.001 || p.z > b.z2 + 0.001 || p.y > b.y2 + 0.001)
      continue
    if (b.y1 > 0 && Math.abs(p.y - b.y1) < 0.001) return point(0, -1, 0)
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
  role?: 'interceptor' | 'sniper'
  stun: number
  sensorCooldown: number
  attacksBus: boolean
  attacksHostages?: boolean
  id: number
  track: boolean
  hp: number
  maxHp: number
  cooldown: number
  target: Point | null
  charge: number
  flash: number
  damage: number
  impactSide?: number
  lensHit?: { x: number; y: number }
  flight?: { x: number; z: number }
  yaw: number
  radius: number
}
// The patrol gimbal faces local +Z. Keep the optic's weak point at the
// glass even when a crouching player is directly underneath the craft.
export const patrolLensDepth = 0.391
export const heavyScale = 1.38
export function patrolPitch(e: Enemy, viewer: Point) {
  const target = e.target ?? viewer
  return clamp(Math.atan2(e.y - target.y, Math.hypot(target.x - e.x, target.z - e.z)), -0.33, 0.41)
}

function opticCenter(e: Enemy, viewer: Point, station: boolean) {
  const patrol = station && !e.role
  const pitch = patrol ? patrolPitch(e, viewer) : 0
  const depth = patrol ? patrolLensDepth * (e.kind === 'heavy' ? heavyScale : 1) : e.radius * 0.71
  const forward = Math.cos(pitch)
  return offset(e, point(Math.sin(e.yaw) * forward, -Math.sin(pitch), Math.cos(e.yaw) * forward), depth)
}

// Shared by the physics, the bridge rig and the close-up camera.
export const bootsPickup = point(4, 0.85, 25)
export const gateZ = 12.1
export const roadSteps = [
  [8.6, 23, 3.8, 1.55, 3.2],
  [10.2, 18.9, 3.6, 3.1, 3.4],
  [9.6, 14.8, 3.7, 4.65, 3.6],
]
export const gateSwitch = point(9.6, 5.8, 14.2)
export const bridgeSteps = [
  [8.25, -12.6, 3.2, 1.55, 3.35],
  [7.7, -16.9, 3.65, 3.1, 3.3],
  [5.2, -20.9, 4.1, 4.65, 3.7],
]
export const stepImpacts = [3.09, 3.38, 3.67]
export const collapseCover = [
  [5.85, 0, 8.3, 2.3, 2.8],
  [-7.15, -10, 5.7, 1.95, 3.6],
]
export const collapseHits = [2.65, 2.95]
export const phaseThresholds = [0.66, 0.33] as const
export const transformationLength = 4.25
export const busAtBridge = point(2.95, 0, 44.25)
export const waveSpeed = 16
export const waveClearance = 1.35
export const waveLead = 0.85
type Missile = { track: boolean; side: number; from: Point; at: Point; progress: number; radius: number }

export type Sound =
  | 'tube'
  | 'clatter'
  | 'ceramic'
  | 'ricochet'
  | 'splash'
  | 'ignition'
  | 'unfold'
  | 'rupture'
  | 'surge'
  | 'knock'
  | 'boost'
  | 'blackout'
  | 'startup'
  | 'short'
  | 'fuse'
  | 'emergency'
  | 'ready'
  | 'rifle'
  | 'pistol'
  | 'mag'
  | 'holster'
  | 'draw'
  | 'swing'
  | 'stab'
  | 'cut'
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
export type StrikeSurface = 'tile' | 'metal' | 'puddle' | 'glass'
export type Breakup = { yaw: number; size: number; impulse: Point; flight: Point; critical: boolean }
export type Event =
  | { type: 'sound'; name: Sound; at?: Point }
  | { type: 'tracer'; from: Point; to: Point; hostile: boolean }
  | { type: 'mark'; at: Point; normal: Point; surface?: StrikeSurface; tube?: number }
  | {
      type: 'burst'
      at: Point
      size: number
      contact?: { normal: Point; critical: boolean; lethal: boolean }
      breakup?: Breakup
    }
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
  readonly brokenLights = new Set<number>()
  readonly area: District
  readonly range?: { impacts: RangeImpact[] }
  private playerCover: Box[] = obstacles
  private airCover: Box[] = obstacles.filter((b) => b.y2 > 1.95)
  private walls: Box[] = solids
  private readonly busBox = box(0, 36, 2.6, 3.05, 7)
  freedom: 0 | 1 | 2 = 0
  hostageHP = 100
  boots = false
  gateOpen = false
  // The gantry spans the road above the shutter. Vaulting over it from
  // the switch would strand a player on the far side of a locked gate.
  private readonly gate = box(0, gateZ, 28, 8, 0.6)
  private steps: Box[] = []
  private support: Box | null = null
  private launch: Box | null = null
  boosted = false
  get grounded() {
    return this.velocity === 0 && (this.height === 0 || this.support !== null)
  }
  get stepIndex() {
    return this.steps.findIndex((b) => b === (this.support ?? this.launch))
  }
  get coreExposed() {
    return (
      !!this.boss &&
      this.power === 2 &&
      (this.bossPhase !== 2 || (this.stepIndex === 2 && this.height >= bridgeSteps[2][3]))
    )
  }
  busHP = 100
  repairs = 3
  bossPhase = 0
  collapseAge = -1
  get transforming() {
    return this.collapseAge >= 0 && this.collapseAge < transformationLength
  }
  readonly missiles: Missile[] = []
  private missileHit = -Infinity
  private nextMissiles = Infinity
  private nextPulse = Infinity
  waveCharge = 0
  waveZ: number | null = null
  private wavePassed = false
  get waveETA() {
    return this.waveZ === null || this.wavePassed ? Infinity : (this.player.z - this.waveZ - waveLead) / waveSpeed
  }
  get missileETA() {
    let soon = Infinity
    for (const rocket of this.missiles) {
      if (rocket.track && rocket.progress < 0) continue
      if (
        this.height - rocket.at.y < waveClearance &&
        Math.hypot(this.player.x - rocket.at.x, this.player.z - rocket.at.z) < rocket.radius
      )
        soon = Math.min(soon, (1 - rocket.progress) * this.flightTime)
    }
    return soon
  }
  private get flightTime() {
    return 1.55 * this.config.delay
  }
  barrage: 'strike' | 'cross' | 'line' = 'strike'
  readonly flankingBlasts: Point[] = []
  private volleys = 0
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
  weapon: Weapon = 'rifle'
  selected: Weapon = 'rifle'
  ready = 1
  slash = 0
  strike: 0 | 1 | 2 = 0
  private nextSlash: 0 | 1 = 0
  private lastCut = -1
  private held = false
  private buffered = 0
  private readonly tuning: Record<Gun, ReturnType<typeof gunStats>>
  private readonly rounds: Record<Gun, number>
  private readonly spares: Record<Gun, number>
  get parts() {
    return this.loadout[this.weapon === 'pistol' ? 'pistol' : 'rifle']
  }
  get stats() {
    return this.tuning[this.weapon === 'pistol' ? 'pistol' : 'rifle']
  }
  get capacity() {
    return this.weapon === 'knife' ? 0 : this.stats.capacity
  }
  get ammo() {
    return this.weapon === 'knife' ? 0 : this.rounds[this.weapon]
  }
  set ammo(n: number) {
    if (this.weapon !== 'knife') this.rounds[this.weapon] = n
  }
  get reserve() {
    return this.weapon === 'knife' ? 0 : this.spares[this.weapon]
  }
  set reserve(n: number) {
    if (this.weapon !== 'knife') this.spares[this.weapon] = n
  }
  private restock(magazines: number) {
    // The same initial allowance and resupply budget apply to all capacities.
    this.spares.rifle = Math.max(this.spares.rifle, magazines * magazine - this.tuning.rifle.capacity)
    this.spares.pistol = Math.max(this.spares.pistol, magazines * pistolMagazine - this.tuning.pistol.capacity)
  }
  grenades = 3
  reload = 0
  toss = 0
  flash = 0
  hit = 0
  critical = false
  lethal = false
  interrupted = 0
  points = 0
  pointsTime = 0
  frags = 0
  shots = 0
  hits = 0
  score = 0
  power = 0
  recovered = false
  routed = false
  logRead = false
  rescued = false
  evacPosition = { ...evacuationRoute[0] }
  evacStep = 0
  evacDistance = 0
  get evacMoving() {
    return (
      this.rescued &&
      !this.evacArrived &&
      this.flashlight &&
      distance(this.player, this.evacPosition) < 9 &&
      !this.holdForDrones
    )
  }
  get evacArrived() {
    return this.evacStep === evacuationRoute.length - 1
  }
  get holdForDrones() {
    return this.enemies.length > 0 && (this.evacStep === 2 || this.evacStep === 5 || this.evacArrived)
  }
  get ambush() {
    return this.wave
  }
  train = 0
  eta = arrivalTime
  enemies: Enemy[] = []
  bombs: { p: Point; v: Point; life: number }[] = []
  collected = new Set<number>()
  events: Event[] = []
  notice: Notice = 'intro'
  noticeTime = 5.5
  wave = 0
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
    readonly loadout: Loadout = defaultLoadout(),
    rangeWeapon?: Weapon,
  ) {
    this.loadout = parseLoadout(loadout)
    this.tuning = { rifle: gunStats('rifle', this.loadout.rifle), pistol: gunStats('pistol', this.loadout.pistol) }
    this.rounds = { rifle: this.tuning.rifle.capacity, pistol: this.tuning.pistol.capacity }
    this.spares = { rifle: 180 - this.rounds.rifle, pistol: 60 - this.rounds.pistol }
    this.config = challenge[difficulty]
    if (rangeWeapon) {
      this.range = { impacts: [] }
      this.player = point(0, 1.64, 0)
      this.area = {
        spawn: { ...this.player },
        halfWidth: 10,
        halfLength: 23,
        cover: [],
        nodes: [],
        supplies: [],
        finish: point(0, 1.64, -23),
      }
      this.walls = rangeWalls
      this.weapon = this.selected = rangeWeapon
      this.spares.rifle = this.spares.pistol = Infinity
      this.grenades = this.noticeTime = 0
      return
    }
    this.area = districts[chapter]
    this.player = { ...this.area.spawn }
    if (chapter !== 1) {
      const { cover, nodes, halfWidth: w, halfLength: l } = this.area
      this.playerCover = [
        ...cover.map(([x, z, a, h, d]) => box(x, z, a, h, d)),
        ...nodes.map((n) => box(n.x, n.z, 1.14, 1.85, 0.82)),
      ]
      if (chapter === 4) {
        this.steps = roadSteps.map(([x, z, w, h, d]) => box(x, z, w, h, d))
        this.playerCover.push(this.busBox, ...this.steps, this.gate)
      }
      if (chapter === 5) this.playerCover.push(box(busAtBridge.x, busAtBridge.z, 2.6, 3.05, 7))
      this.airCover = this.playerCover.filter((b) => b.y2 > 1.95 || this.steps.includes(b))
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
        this.eta = 3.5
      } else if (chapter === 3) {
        this.noticeTime = 0
        this.spawn(-4, -4)
        this.spawn(4, -5)
      } else if (chapter === 4) {
        this.say('street', 6)
        this.nextWave = 1
      } else {
        this.boots = true
        this.say('bridge', 6)
        this.spawn(-6, 22)
        this.spawn(6, 23)
        const hp = Math.round((difficulty === 'recruit' ? 3400 : 5600) * this.config.health)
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
    const id = ++this.serial
    // Teach the ordinary laser first. Snipers can cover the tracks, while
    // interceptors on the boulevard always chase the escort, not the bus.
    let role: Enemy['role']
    if (!heavy && (this.chapter !== 1 || id > 3)) {
      if (track || id % 4 === 0) role = 'sniper'
      else if (id % 4 === (this.chapter >= 3 ? 1 : 2)) role = 'interceptor'
    }
    const hp = Math.ceil((heavy ? 295 : role === 'interceptor' ? 85 : 112) * this.config.health)
    this.enemies.push({
      x,
      y: 2.25,
      z,
      id,
      role,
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
    if (this.chapter === 1 && this.power === 2 && !this.routed) return turnout
    if (this.chapter === 2 && this.power === 2) {
      if (!this.rescued) return shelter
      if (!this.evacArrived) return this.evacPosition
    }
    if (this.chapter === 3)
      return this.freedom === 0 ? this.area.nodes[0] : this.freedom === 1 ? point(0, 1.3, 0) : this.area.finish
    if (this.chapter === 4) {
      if (this.atGate)
        return !this.boots ? bootsPickup : this.stepIndex === 2 ? gateSwitch : this.nextLanding(roadSteps)
      return point(0, 1.3, this.busZ)
    }
    if (this.boss && this.power === 2 && !this.coreExposed) return this.nextLanding(bridgeSteps)
    if (this.rebootPylon >= 0) return this.area.nodes[this.rebootPylon]
    if (this.boss && this.power === 2) return this.boss
    return this.area.nodes[this.power] ?? this.area.finish
  }
  private nextLanding(steps: number[][]) {
    const [x, z, , h] = steps[Math.min(2, this.stepIndex + 1)]
    return point(x, h, z)
  }
  get atGate() {
    return (
      this.chapter === 4 && !this.gateOpen && (this.boots || this.busZ <= 26 || (this.wave > 0 && !this.enemies.length))
    )
  }
  get canBoard() {
    return this.chapter === 1 && this.power === 2 && this.routed && this.eta <= 0
  }
  // A and B each have one backup circuit. Overloading a rebooted circuit
  // permanently breaks its link rather than restarting an endless timer.
  get rebootPylon() {
    return this.boss && this.bossPhase > 0 && this.power === 1 ? this.bossPhase - 1 : -1
  }
  pylonOnline(index: number) {
    return this.rebootPylon >= 0 ? index === this.rebootPylon : this.power <= index
  }
  get inBlastZone() {
    const target = this.boss?.target
    if (!target) return false
    const inside = (at: Point) =>
      this.height - at.y < waveClearance && Math.hypot(this.player.x - at.x, this.player.z - at.z) < 3.6
    return inside(target) || this.flankingBlasts.some(inside)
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
    if (this.range) return null
    if (this.chapter === 2 && this.power === 2) {
      if (!this.rescued && distance(this.player, shelter) <= 2.7) return 'shelter'
      if (distance(this.player, this.area.finish) <= 2.55) return this.evacArrived && !this.eta ? 'stairs' : 'wait'
      return null
    }
    if (this.chapter === 1 && this.power === 2) {
      if (!this.routed && distance(this.player, turnout) <= 2.45) return 'turnout'
      if (!this.logRead && distance(this.player, logbook) <= 2.45) return 'logbook'
    }
    if (this.chapter === 3) {
      if (this.freedom === 0 && distance(this.player, this.area.nodes[0]) <= 2.55) return 'release'
      if (this.freedom === 2 && distance(this.player, this.area.finish) <= 2.55) return 'exitHall'
      return null
    }
    if (this.chapter === 4) {
      if (!this.boots && distance(this.player, bootsPickup) <= 2.5) return 'boots'
      if (
        this.boots &&
        !this.gateOpen &&
        this.stepIndex === 2 &&
        this.grounded &&
        distance(this.player, gateSwitch) <= 2.55
      )
        return 'openRoad'
      if (this.busGap > 2.5) return null
      if (this.busZ <= -44) return 'evacuate'
      return this.repairs > 0 && this.busHP < 98 ? 'repair' : null
    }
    if (this.chapter !== 1) {
      if (distance(this.player, this.destination) > 2.55) return null
      if (this.power < 2) return this.chapter === 2 ? 'fuse' : 'pylon'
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
      case 'release':
        this.freedom = 1
        this.nextWave = this.time + 0.65
        this.hp = 100
        this.sound('alarm')
        break
      case 'boots':
        this.boots = true
        this.score += 350
        this.sound('ready')
        break
      case 'openRoad':
        this.gateOpen = true
        this.playerCover = this.playerCover.filter((b) => b !== this.gate)
        this.airCover = this.airCover.filter((b) => b !== this.gate)
        this.walls = this.walls.filter((b) => b !== this.gate)
        this.score += 600
        this.sound('power')
        break
      case 'turnout':
        this.routed = true
        this.score += 500
        this.sound('rack')
        this.hp = Math.min(100, this.hp + 30)
        break
      case 'logbook':
        this.logRead = true
        this.score += 400
        this.hp = 100
        this.grenades = Math.max(4, this.grenades)
        this.restock(7)
        this.sound('supply')
        break
      case 'shelter':
        this.rescued = true
        this.score += 600
        this.hp = 100
        this.flashlight = true
        this.restock(6)
        this.sound('radio')
        this.spawn(-2, -30)
        this.spawn(6, -32)
        break
      case 'fuse':
      case 'pylon':
        this.power++
        this.score += 500
        this.hp = Math.min(100, this.hp + 35)
        this.restock(5)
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
          if (!this.bossPhase) {
            this.spawn(-6, -13, this.power === 2)
            this.spawn(5, -21)
          } else {
            // Clear the current lock on overload, then retaliate before
            // a full magazine of eye shots can skip the next volley.
            const node = this.area.nodes[this.bossPhase - 1]
            this.events.push({ type: 'burst', at: node, size: 1.1 })
            this.sound('blast', node)
            this.cancelBarrage(this.difficulty === 'recruit' ? 2.4 : 0.4)
          }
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
        this.restock(6)
        this.grenades = Math.max(this.grenades, 3)
        this.wave = 0
        this.nextWave = this.time + 2.2
        this.say(this.power === 1 ? 'alpha' : 'bravo', 5)
        this.sound('power')
        break
      case 'exitHall':
      case 'stairs':
      case 'evacuate':
      case 'board':
        if (this.chapter === 3) this.score += Math.round(this.hostageHP * 10)
        if (this.chapter === 4) this.score += Math.round(this.busHP * 8)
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
      // The train can approach the signal, but cannot enter an unset turnout.
      this.eta = Math.max(this.routed ? 0 : 12, this.eta - dt)
      if (this.eta > 3 && this.time >= this.nextWave && this.enemies.length < 5 && this.wave < 6) {
        const rear = this.wave === 1 || this.wave === 3
        const z = rear ? clamp(this.player.z + 16, -18, 40) : -40
        this.spawn(-6.7, z, this.wave >= 2)
        this.spawn(1, z + 1)
        this.spawn(6.6, z, this.wave === 3)
        this.wave++
        this.nextWave = this.time + (this.difficulty === 'recruit' ? 12 : 9.5)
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
    if (!this.rescued || !this.eta) return
    if (this.evacMoving) {
      const p = this.evacPosition
      const next = evacuationRoute[this.evacStep + 1]
      const gap = distance(p, next)
      const travel = Math.min(gap, dt * 1.28)
      this.evacDistance += travel
      p.x += ((next.x - p.x) * travel) / gap
      p.z += ((next.z - p.z) * travel) / gap
      if (travel >= gap) {
        this.evacStep++
        if (this.evacStep === 2 || this.evacStep === 5 || this.evacArrived) {
          const last = this.evacArrived
          this.spawn(last ? -6 : 6, last ? -32 : -39, this.evacStep === 5)
          this.spawn(last ? 5 : -6, last ? -28 : -33, last)
          if (!last) this.spawn(6, -16)
          this.sound('alarm')
        }
      }
    }
    if (!this.evacArrived || this.enemies.length) return
    this.eta = Math.max(0, this.eta - dt)
    if (!this.eta) {
      this.sound('power')
      this.say('cross')
    }
  }
  private defendHall() {
    if (this.freedom !== 1 || this.time < this.nextWave || this.enemies.length) return
    if (this.wave === 3) {
      this.freedom = 2
      this.score += 750
      this.sound('power')
      return
    }
    // Change the line of attack each time. Divers pursue the technician
    // while the gunships lock on to the crew in the centre of the hall.
    const fronts = [
      [
        [-4, -17],
        [3, -17],
        [10, -6],
        [-10, 6],
      ],
      [
        [-5, 18],
        [5, 18],
        [-10, -5],
        [10, 6],
        [0, -19],
      ],
      [
        [-4, -18],
        [5, -16],
        [0, 18],
        [10, -6],
        [-10, 7],
        [4, 17],
      ],
    ]
    for (const [x, z] of fronts[this.wave]) this.spawn(x, z, this.wave > 0 && x < 0 && Math.abs(z) > 10)
    this.wave++
    this.restock(4)
    this.sound('alarm')
    this.nextWave = this.time + 8
  }
  private escort(dt: number) {
    if (this.busZ <= -44) return
    // At each junction the bus stops until the ambush is cleared. It will
    // never run the player over or leave them behind while resupplying.
    if (this.wave < 5 && this.busZ <= 36 - 17 * this.wave && this.time >= this.nextWave) {
      for (const x of [-6, 5, 10, -10]) {
        const z = this.busZ + (x === -10 ? 13 : -12) + (x === 5 ? (this.wave === 0 ? -3 : -5) : 0)
        this.spawn(x, this.wave === 0 && x === 10 ? 28 : z, this.wave >= 2 && x === 5)
      }
      this.wave++
      this.say('ambush')
      this.sound('alarm')
    }
    if (this.enemies.length || this.time < this.nextWave || this.busGap > 10 || this.blocked) return
    this.busZ = Math.max(this.gateOpen ? -44 : 26, this.busZ - 3.65 * dt)
    this.busBox.z1 = this.busZ - 3.5
    this.busBox.z2 = this.busZ + 3.5
    if (this.busZ === -44) {
      this.say('evac')
      this.sound('power')
    }
  }
  private cancelBarrage(cooldown: number) {
    if (!this.boss) return
    this.flankingBlasts.length = 0
    this.boss.target = null
    this.boss.charge = 0
    this.boss.cooldown = cooldown
  }
  private dropOrdnance() {
    this.missiles.length = 0
    this.waveCharge = 0
    this.waveZ = null
    this.nextMissiles = this.nextPulse = Infinity
  }
  private launcher(b: Enemy, side: number) {
    const x = side * (this.bossPhase === 1 ? 1.85 : 2.13)
    const z = this.bossPhase === 1 ? 0.53 : 0.61
    return point(
      b.x + x * Math.cos(b.yaw) + z * Math.sin(b.yaw),
      b.y + (this.bossPhase === 1 ? 1.78 : 2.14),
      b.z - x * Math.sin(b.yaw) + z * Math.cos(b.yaw),
    )
  }
  private impactHeight(x: number, z: number) {
    let y = 0.06
    for (const step of this.steps)
      if (x >= step.x1 - 0.33 && x <= step.x2 + 0.33 && z >= step.z1 - 0.33 && z <= step.z2 + 0.33)
        y = Math.max(y, step.y2 + 0.06)
    return y
  }
  private startSalvo(b: Enemy) {
    // The side impacts fence off two escape lanes. Later shots lock the
    // player's new position only when they leave the launch rails.
    const count = this.difficulty === 'recruit' ? 4 : this.bossPhase === 2 || this.difficulty === 'veteran' ? 6 : 5
    for (let i = 0; i < count; i++) {
      const p = this.player
      const side = i % 2 === 0 ? 1 : -1
      const dx = i === 1 || i === 2 ? side * 5 : 0
      const at = point(clamp(p.x + dx, -9.5, 9.5), 0.06, p.z)
      at.y = this.impactHeight(at.x, at.z)
      const from = this.launcher(b, side)
      this.missiles.push({
        track: i >= 3,
        side,
        from,
        at,
        progress: -i * 0.24,
        radius: this.bossPhase === 1 ? 2.65 : 2.95,
      })
    }
    this.sound('ignition')
    b.flash = 1
    // Don't add a simultaneous lock-on while the player is avoiding rockets.
    b.cooldown = this.flightTime * (1 + (count - 1) * 0.24) + 0.25
    this.nextMissiles = this.time + (this.bossPhase === 1 ? 7.2 : 8.1) * this.config.delay
  }
  private ordnance(dt: number, b: Enemy) {
    // The first surge can travel down the bridge during the salvo. Even
    // sprinting towards it with a knife leaves time for two jump presses
    // after the last impact. Near the north end delay the launch instead.
    const lastMissile = this.missiles[this.missiles.length - 1]
    const earliestContact = 1.25 + Math.max(0, this.player.z + 49 - waveLead) / (waveSpeed + 8.3)
    const separated = !lastMissile || (1 - lastMissile.progress) * this.flightTime + 0.8 < earliestContact
    if (!b.target && separated && this.time >= this.nextPulse && !this.waveCharge && this.waveZ === null) {
      this.waveCharge = 0.001
      this.sound('surge')
      this.nextPulse = this.time + 9.5 * this.config.delay
      b.cooldown = Math.max(b.cooldown, 1.75)
    } else if (
      this.time >= this.nextMissiles &&
      !b.target &&
      !this.waveCharge &&
      (this.waveZ === null || this.wavePassed) &&
      !this.missiles.length
    ) {
      this.startSalvo(b)
    }
    const p = this.player
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const missile = this.missiles[i]
      const { at, from } = missile
      const before = missile.progress
      missile.progress += dt / this.flightTime
      if (before < 0 && missile.progress >= 0) {
        Object.assign(from, this.launcher(b, missile.side))
        if (missile.track) {
          at.x = p.x
          at.z = p.z
          at.y = this.impactHeight(at.x, at.z)
        }
        b.flash = 1
      }
      if (missile.progress < 1) continue
      this.missiles.splice(i, 1)
      this.events.push({ type: 'burst', at, size: 2.05 })
      this.sound('blast', at)
      if (
        this.time - this.missileHit > 0.65 &&
        this.height - at.y < waveClearance &&
        Math.hypot(p.x - at.x, p.z - at.z) < missile.radius
      ) {
        this.damagePlayer(this.bossPhase === 2 ? 29 : 24, at)
        this.missileHit = this.time
      }
    }
    if (this.waveCharge) {
      this.waveCharge += dt / 1.25
      if (this.waveCharge >= 1) {
        this.waveCharge = 0
        this.waveZ = -49
        this.wavePassed = false
        b.flash = 1
        this.sound('laser')
      }
    }
    if (this.waveZ !== null) {
      this.waveZ += dt * waveSpeed
      if (!this.wavePassed && this.waveZ >= p.z - waveLead) {
        this.wavePassed = true
        if (this.height < waveClearance || (this.bossPhase === 1 && !this.boosted)) this.damagePlayer(32, b)
        else this.sound('swing')
      }
      if (this.waveZ > 50) this.waveZ = null
    }
  }
  private dropSpan([x, z, w, h, d]: number[], landing = false) {
    const rubble = box(x, z, w, h, d)
    if (landing) this.steps.push(rubble)
    this.playerCover.push(rubble)
    this.walls.push(rubble)
    this.airCover.push(rubble)
    // A runner underneath the falling truss is swept to the nearest free
    // edge. Never resume inside debris, inside a barrier, or over the rail.
    const displace = (p: Point, r: number, blocks: Box[]) => {
      const overlaps = (b: Box, x: number, z: number) => x > b.x1 - r && x < b.x2 + r && z > b.z1 - r && z < b.z2 + r
      if (!overlaps(rubble, p.x, p.z)) return
      const a = r + 0.05
      const exits = [
        [p.x, rubble.z1 - a],
        [p.x, rubble.z2 + a],
        [rubble.x1 - a, p.z],
        [rubble.x2 + a, p.z],
        [0, z],
      ]
      exits.sort(([ax, az], [bx, bz]) => Math.hypot(ax - p.x, az - p.z) - Math.hypot(bx - p.x, bz - p.z))
      for (const [nx, nz] of exits) {
        if (Math.abs(nx) > this.area.halfWidth - r - 0.18 || blocks.some((other) => overlaps(other, nx, nz))) continue
        p.x = nx
        p.z = nz
        return
      }
    }
    displace(this.player, 0.33, this.playerCover)
    for (const e of this.enemies) displace(e, e.radius, this.airCover)
    const at = point(x, 1, z)
    this.events.push({ type: 'burst', at, size: 3.2 })
    this.sound('blast', at)
  }
  private transform(dt: number) {
    const b = this.boss!
    const t0 = this.collapseAge
    const t = (this.collapseAge += dt)
    b.x = ease(b.x, 0, 4, dt)
    b.y = ease(b.y, 5.1, 4, dt)
    b.z = ease(b.z, t < 1.85 ? -19 : -33, 4, dt)
    b.yaw = ease(b.yaw, 0, 4, dt)
    b.damage = Math.max(0, b.damage - 5 * dt)
    b.flash = clamp(1 - Math.abs(t - 1.93) * 4)
    if (t0 < 1.82 && t >= 1.82) this.sound('rupture')
    for (let j = 0; j < collapseHits.length; j++)
      if (t0 < collapseHits[j] && t >= collapseHits[j]) this.dropSpan(collapseCover[j])
    for (const [j, hit] of stepImpacts.entries()) if (t0 < hit && t >= hit) this.dropSpan(bridgeSteps[j], true)
    if (!this.transforming) {
      this.nextPulse = this.time
      this.nextMissiles = this.time + 4
      this.sound('ready')
    }
  }
  private rebootShield() {
    this.bossPhase++
    if (this.bossPhase === 1) {
      this.nextMissiles = this.time + 0.35
      this.nextPulse = this.time + 1.1
    } else {
      this.dropOrdnance()
      this.collapseAge = 0
      this.aim = this.kick = this.flash = this.pain = this.buffered = 0
      for (const e of this.enemies) {
        e.charge = 0
        e.target = null
        e.cooldown = Math.max(1.4, e.cooldown)
      }
      this.sound('unfold')
    }
    this.power = 1
    this.cancelBarrage(1.4)
    this.sound('alarm')
    this.say('bridge', 4)
    this.spawn(-7, this.bossPhase === 1 ? 5 : -1)
    if (this.difficulty !== 'recruit') this.spawn(6, this.bossPhase === 1 ? 9 : -17, this.bossPhase === 2)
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
    const phase = this.bossPhase
    if (phase) this.ordnance(dt, b)
    if (this.rebootPylon >= 0) {
      const cap = Math.round(b.maxHp * (phaseThresholds[phase - 1] + 0.06))
      b.hp = Math.min(cap, b.hp + b.maxHp * 0.008 * dt)
    }
    if (!b.target) {
      // A wounded carrier closes the gap between volleys, breaking out of
      // its original orbit. Keep it clear of the arch and the service gantry.
      const t = this.time * (1 + phase * 0.31)
      b.x = ease(b.x, 5 * Math.sin(t * 0.67), 2.4, dt)
      b.y = ease(b.y, (phase === 2 ? 6.8 : 4.8) + (0.7 + phase * 0.42) * Math.cos(t * 1.83), 3.5, dt)
      b.z = ease(b.z, (phase === 2 ? -33 : -27 + phase * 3.2) + Math.sin(0.4 * t) * (3 + phase), 1.8, dt)
      b.cooldown -= dt
      if (b.cooldown <= 0 && !this.missiles.length && !this.waveCharge && this.waveETA > 1.35) {
        b.target = point(p.x, this.impactHeight(p.x, p.z), p.z)
        b.charge = 0.001
        const salvo = this.volleys++
        this.barrage = !phase || (phase === 1 && salvo % 3 === 0) ? 'strike' : salvo % 2 ? 'cross' : 'line'
        if (this.barrage !== 'strike') {
          for (const side of [-6.1, 6.1]) {
            const x = p.x + (this.barrage === 'cross' ? side : 0)
            const z = p.z + (this.barrage === 'line' ? side : 0)
            if (Math.abs(x) < 10 && Math.abs(z) < 50) this.flankingBlasts.push(point(x, this.impactHeight(x, z), z))
          }
        }
        this.sound('warn')
      }
    } else {
      b.charge += dt / ((1.85 - phase * 0.24) * this.config.delay)
      if (b.charge >= 1) {
        for (const at of [b.target, ...this.flankingBlasts]) {
          this.events.push({ type: 'tracer', from: { ...b }, to: at, hostile: true }, { type: 'burst', at, size: 2.4 })
        }
        this.sound('blast', b.target)
        // Overlapping warning circles are a single volley, never a one-shot.
        if (this.inBlastZone) this.damagePlayer(33 + phase * 4, b)
        b.flash = 1
        this.cancelBarrage((2.15 - phase * 0.52) * this.config.delay)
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
    else if (this.chapter === 3) this.defendHall()
    else if (this.chapter === 4) this.escort(dt)
    else this.bridge(dt)
    const { supplies } = this.area
    // An empty platform must never leave the player without a way to finish.
    if (
      this.collected.size === supplies.length &&
      ((!this.rounds.rifle && !this.spares.rifle) || (!this.rounds.pistol && !this.spares.pistol))
    )
      this.collected.clear()
    for (let i = 0; i < supplies.length; i++) {
      if (
        !this.collected.has(i) &&
        distance(this.player, supplies[i]) < 1.95 &&
        (this.hp < 96 || this.spares.rifle < 121 || this.spares.pistol < 36 || this.grenades < 3)
      ) {
        this.hp = Math.min(100, this.hp + 45)
        this.spares.rifle += 60
        this.spares.pistol += 24
        this.grenades++
        this.collected.add(i)
        this.say('supply', 2.4)
        this.sound('supply')
      }
    }
  }
  private hurt(enemy: Enemy, amount: number, critical: boolean, origin = this.player) {
    if (enemy === this.boss && !this.coreExposed) {
      this.sound('click')
      if (this.noticeTime < 0.2) this.say('bridge', 2)
      return
    }
    enemy.hp -= amount
    if (enemy === this.boss && this.bossPhase < 2) {
      const threshold = Math.round(enemy.maxHp * phaseThresholds[this.bossPhase])
      if (enemy.hp <= threshold && enemy.hp + amount > threshold) {
        enemy.hp = threshold
        this.rebootShield()
      }
    }
    enemy.damage = 1
    this.hit = 1
    this.critical = critical
    this.lethal = enemy.hp <= 0
    if (enemy.hp <= 0) {
      this.interrupted = 0
      this.frags++
      this.points = (enemy.kind === 'heavy' ? 250 : 100) + (critical ? 50 : 0)
      this.pointsTime = 1
      this.score += this.points
      this.sound('kill', enemy)
      if (this.chapter === 1 && !this.range) {
        const direction = offset(enemy, origin, -1)
        const impulse = offset(
          point(0, 0, 0),
          direction,
          (origin === this.player ? 2.6 : 5.4) / Math.max(0.1, distance(enemy, origin)),
        )
        const flight = point(enemy.flight?.x ?? 0, 0, enemy.flight?.z ?? 0)
        const breakup = { yaw: enemy.yaw, size: enemy.kind === 'heavy' ? heavyScale : 1, impulse, flight, critical }
        this.events.push({ type: 'burst', at: point(enemy.x, enemy.y, enemy.z), size: 1.3, breakup })
      } else this.events.push({ type: 'burst', at: enemy, size: 1.3 })
      if (enemy === this.boss) {
        this.cancelBarrage(0)
        this.dropOrdnance()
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
        if (this.chapter === 4 && !this.enemies.length) {
          this.score += 250
          this.say('escort')
          this.sound('power')
          this.restock(4)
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
  private rangeHit(at: Point, points: number) {
    if (!this.range) return
    const { impacts } = this.range
    impacts.push({ ...at, points, time: this.time })
    if (impacts.length > 96) impacts.shift()
    this.hit = this.pointsTime = 1
    this.critical = points === 10
    this.points = points
    // The practice pad provides knife feedback without changing gun accuracy.
    if (points) {
      this.hits++
      this.score += points
      this.sound(this.critical ? 'critical' : 'impact', at)
    }
  }
  private shoot() {
    const sidearm = this.weapon === 'pistol'
    const stats = this.stats
    this.shotTimer = sidearm ? 0.19 : 0.099
    this.ammo--
    this.shots++
    const p = this.player
    const spread =
      (sidearm ? 0.003 + 0.015 * this.kick + 0.005 * this.move : 0.005 + 0.013 * this.kick + 0.009 * this.move) *
      (1 - 0.91 * this.aim) *
      (1 - 0.35 * this.crouch) *
      stats.spread
    const d = bearing(this.yaw + (Math.random() - 0.5) * spread, this.pitch + (Math.random() - 0.5) * spread)
    let t = this.trace(p, d)
    const station = this.chapter === 1 && !this.range
    let fixture = -1
    if (station && d.y > 0) {
      for (let i = 0; i < fixtures.length; i++) {
        const hit = hitBox(p, d, fixtures[i])
        if (hit < t) {
          fixture = i
          t = hit
        }
      }
    }
    let victim: Enemy | undefined
    for (const e of this.targets) {
      const hit = sphereHit(p, d, e, e.radius)
      if (hit < t) {
        victim = e
        t = hit
      }
    }
    const target = this.range && rangeShot(p, d, t)
    const at = target?.at ?? offset(p, d, t)
    this.sound(sidearm ? 'pistol' : 'rifle')
    if (target) this.rangeHit(at, target.points)
    if (victim) {
      this.hits++
      const optic = opticCenter(victim, p, this.chapter === 1)
      const critical = sphereHit(p, d, optic, victim === this.boss ? 0.85 : victim.radius * 0.38) < Infinity
      const previous = victim.hp
      this.hurt(victim, sidearm ? (critical ? 145 : 63) : critical ? 95 : 38, critical)
      // Record the entry normal while the target and the shot still share
      // this simulation tick. A shield deflection must not confirm damage.
      if (victim.hp < previous) {
        const delta = offset(at, victim, -1)
        const normal = offset(point(0, 0, 0), delta, 1 / Math.max(0.001, distance(at, victim)))
        victim.impactSide = normal.x * Math.cos(victim.yaw) - normal.z * Math.sin(victim.yaw)
        if (station && critical && !victim.role && !victim.lensHit) {
          // Project the bullet onto the glass, in the same local axes as
          // the YXZ camera joint. This stays with the sensor when it moves.
          const front = offset(optic, victim, -1)
          const reach = distance(optic, victim)
          const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z
          const slope = dot(front, d)
          const u = Math.abs(slope) > 0.0001 ? dot(front, offset(optic, p, -1)) / slope : t
          const mark = offset(offset(p, d, u), optic, -1)
          const side = point(Math.cos(victim.yaw), 0, -Math.sin(victim.yaw))
          const pitch = patrolPitch(victim, p)
          const vertical = point(
            Math.sin(victim.yaw) * Math.sin(pitch),
            Math.cos(pitch),
            Math.cos(victim.yaw) * Math.sin(pitch),
          )
          const x = dot(mark, side),
            y = dot(mark, vertical)
          const scale = 1 / Math.max((0.172 * reach) / patrolLensDepth, Math.hypot(x, y) / 0.78)
          victim.lensHit = { x: x * scale, y: y * scale }
        }
        // A charged lens can be shorted before the weapon discharges.
        // A hit on the shell, or destroying the target, has no stun bonus.
        if (this.chapter === 1 && victim.target && critical && victim.hp > 0 && victim.charge > 0) {
          victim.target = null
          victim.charge = 0
          victim.cooldown = 0.65
          victim.stun = 0.88
          victim.flight = undefined
          this.interrupted = 0.84
          this.sound('short', at)
        }
        this.events.push({ type: 'burst', at, size: 0.42, contact: { normal, critical, lethal: this.lethal } })
      } else this.events.push({ type: 'burst', at, size: 0.22 })
    }
    if (!victim && t < maxRange) {
      const normal = target ? point(0, 0, 1) : fixture >= 0 ? point(0, -1, 0) : faceNormal(at, this.walls, this.area)
      if (station && normal) {
        const fresh = fixture >= 0 && !this.brokenLights.has(fixture)
        if (fresh) this.brokenLights.add(fixture)
        const floor = at.y < 0.001
        const ceramic =
          floor ||
          columns.some(
            (b) => at.x >= b.x1 - 0.001 && at.x <= b.x2 + 0.001 && at.z >= b.z1 - 0.001 && at.z <= b.z2 + 0.001,
          )
        const surface = fresh ? 'glass' : floor && at.x > 6.25 ? 'puddle' : ceramic ? 'tile' : 'metal'
        this.events.push({ type: 'mark', at, normal, surface, tube: fixture >= 0 ? fixture : undefined })
        this.sound(fresh ? 'tube' : surface === 'puddle' ? 'splash' : ceramic ? 'ceramic' : 'ricochet', at)
      } else {
        if (normal) this.events.push({ type: 'mark', at, normal })
        this.events.push({ type: 'burst', at, size: 0.22 })
      }
    }
    const barrel = offset(p, d, sidearm ? 0.52 : 0.75)
    const right = (sidearm ? 0.085 : 0.033) * (1 - this.aim)
    const down = (sidearm ? 0.087 : 0.081) * (1 - 0.38 * this.aim)
    barrel.x += Math.cos(this.yaw) * right + Math.sin(this.yaw) * Math.sin(this.pitch) * down
    barrel.z += Math.sin(this.yaw) * right - Math.cos(this.yaw) * Math.sin(this.pitch) * down
    barrel.y -= Math.cos(this.pitch) * down
    this.events.push({ type: 'tracer', from: barrel, to: at, hostile: false })
    this.flash = stats.flash
    this.kick = Math.min(1, this.kick + (sidearm ? 0.95 : 0.6) * stats.recoil)
    const climb = (sidearm ? 0.032 : 0.012) * (1 - 0.47 * this.aim) * (1 - 0.24 * this.crouch) * stats.recoil
    this.pitch = clamp(this.pitch + climb, -1.45, 1.45)
    this.steady += climb * (sidearm ? 0.86 : 0.72)
    this.yaw += (Math.random() - 0.5) * 0.008 * stats.recoil
  }

  // Resolve contact once, when the blade crosses the reticle. A slash sweeps
  // a wide arc, while the longer thrust must be lined up more precisely.
  private cut() {
    const p = this.player,
      d = bearing(this.yaw, this.pitch)
    const stab = this.strike === 2,
      reach = stab ? 2.55 : 2.05
    const contacts: { target: Enemy | typeof bladeTarget; rank: number }[] = []
    for (const e of this.range ? [bladeTarget] : this.targets) {
      const r = distance(p, e)
      if (r - e.radius > reach || !this.canSee(p, e)) continue
      const dot = (e.x - p.x) * d.x + (e.y - p.y) * d.y + (e.z - p.z) * d.z
      if (dot <= 0 || dot < (r - e.radius * 0.22) * (stab ? 0.94 : 0.72)) continue
      contacts.push({ target: e, rank: r - e.radius + 2 * (r - dot) })
    }
    if (contacts.length) {
      // Resolve the arc before removing any drones from the live enemy list.
      contacts.sort((a, b) => a.rank - b.rank)
      for (const { target } of contacts.slice(0, stab ? 1 : 2)) {
        if (this.chapter === 5 && !this.boss) break
        const at = 'kind' in target ? offset(target, d, -target.radius) : point(target.x, target.y, target.z)
        this.events.push({ type: 'burst', at, size: stab ? 0.59 : 0.34 })
        if ('kind' in target) this.hurt(target, stab ? 360 : 145, false)
        else this.rangeHit(at, 0)
      }
      this.sound('cut', contacts[0].target)
      this.kick = stab ? 0.72 : 0.45
    } else {
      const hit = this.trace(p, d, reach)
      if (hit < reach) {
        const at = offset(p, d, hit)
        this.events.push({ type: 'burst', at, size: 0.22 })
        this.sound('cut', at)
        this.kick = 0.28
      }
    }
  }
  private equip(dt: number) {
    if (this.weapon !== this.selected) {
      if (this.ready === 1) this.sound('holster')
      this.ready = Math.max(0, this.ready - dt / 0.136)
      this.reload = 0
      this.buffered = 0
      if (!this.ready) {
        this.weapon = this.selected
        if (this.range) this.hit = this.pointsTime = 0
        this.kick = this.shotTimer = this.flash = this.aim = 0
        this.sound(this.weapon === 'knife' ? 'draw' : 'rack')
      }
    } else this.ready = Math.min(1, this.ready + dt / 0.205)
  }
  private weapons(i: Controls, dt: number) {
    const returnAngle = this.steady * (1 - Math.exp(-dt * 8))
    this.pitch = clamp(this.pitch - returnAngle, -1.45, 1.45)
    this.steady -= returnAngle
    this.shotTimer = Math.max(0, this.shotTimer - dt)
    this.kick *= Math.exp(-dt * 13)
    this.flash = Math.max(0, this.flash - 20 * dt * this.stats.flash)
    this.hit = Math.max(0, this.hit - dt * 5)
    this.interrupted = Math.max(0, this.interrupted - dt)
    const trigger = i.press || (i.fire && !this.held)
    this.held = i.fire
    const blade = this.weapon === 'knife'
    const pistol = this.weapon === 'pistol'
    this.buffered = Math.max(0, this.buffered - dt)
    if (trigger && !this.reload && !this.toss) this.buffered = 0.15
    if (this.slash > 0) {
      const prev = this.slash
      this.slash += dt / (this.strike === 2 ? 0.67 : 0.408)
      if (prev < 0.36 && this.slash >= 0.36) this.cut()
      if (this.slash >= 1) this.slash = 0
    } else if (!this.toss && (this.weapon !== this.selected || this.ready < 1)) {
      this.equip(dt)
    } else if (this.reload > 0) {
      const prev = this.reload
      this.reload += dt / this.stats.reload
      if (this.reload >= 0.72 && prev < 0.72) this.sound('rack')
      if (this.reload >= 1) {
        const count = Math.min(this.reserve, this.capacity - this.ammo)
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
    } else if (blade) {
      if (i.fire || this.buffered || i.thrust) {
        this.slash = 0.001
        this.strike = i.thrust ? 2 : this.time - this.lastCut < 0.89 ? this.nextSlash : 0
        this.lastCut = this.time
        this.nextSlash = this.strike === 0 ? 1 : 0
        this.sound(i.thrust ? 'stab' : 'swing')
        this.buffered = 0
      }
    } else if ((i.reload || (!this.ammo && this.shotTimer === 0)) && this.ammo < this.capacity && this.reserve) {
      this.reload = 0.001
      this.sound(pistol ? 'mag' : 'reload')
    } else if ((this.buffered > 0 || (!pistol && i.fire)) && this.shotTimer === 0 && this.sprint < 0.35) {
      this.buffered = 0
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
          if (dist < 8) this.hurt(e, Math.max(80, 430 - dist * 46), false, b.p)
        }
        this.bombs.splice(this.bombs.indexOf(b), 1)
      }
    }
  }
  private drones(dt: number) {
    for (const e of this.enemies) {
      const p = this.player,
        dist = distance(e, p),
        heavy = e.kind === 'heavy',
        interceptor = e.role === 'interceptor',
        sniper = e.role === 'sniper'
      const yaw = Math.atan2(p.x - e.x, p.z - e.z)
      e.yaw = e.target ? Math.atan2(e.target.x - e.x, e.target.z - e.z) : yaw
      e.damage = Math.max(0, e.damage - dt * 7)
      e.flash = Math.max(0, e.flash - dt * 12)
      const t = this.time + e.id * 4
      if (this.chapter === 1 && e.stun > 0) {
        e.stun = Math.max(0, e.stun - dt)
        // The rotors coast during sensor reset. Keep the drone above cover.
        e.y = ease(e.y, e.stun > 0.28 ? 2.03 : 2.42, 7, dt)
        continue
      }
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
          // A sniper only holds its perch while it has a sightline. Without
          // one it advances, instead of backing away behind the same column.
          const perched = sniper && this.canSee(e, p)
          const speed = interceptor ? 6.1 : heavy ? 2.5 : 3.9
          const hold = interceptor ? 5 : perched ? 17 : heavy ? 9 : 10
          const s = clamp((dist - hold) / 5, -0.75, 1) * speed
          const strafe = interceptor ? Math.sin(t * 3.35) * 4.7 : Math.sin(t * 1.25) * speed * (perched ? 0.12 : 0.5)
          let vx = Math.sin(yaw) * s + Math.cos(yaw) * strafe
          let vz = Math.cos(yaw) * s - Math.sin(yaw) * strafe
          if (this.chapter === 1) {
            // Bank into the turn, then bleed lateral speed before locking
            // the beam. The heavy airframe takes longer to change course.
            const flight = (e.flight ??= { x: 0, z: 0 })
            const brake =
              e.cooldown > 0 && e.cooldown < 0.44 && dist < 26 && this.canSee(e, p)
                ? 0.17 + 0.83 * (e.cooldown / 0.44)
                : 1
            vx = flight.x = ease(flight.x, vx * brake, heavy ? 4 : 7.8, dt)
            vz = flight.z = ease(flight.z, vz * brake, heavy ? 4 : 7.8, dt)
          }
          slide(e, vx * dt, vz * dt, e.radius, 0, this.airCover, this.area)
        }
        const altitude = sniper
          ? 2.98 + 0.16 * Math.sin(t)
          : interceptor
            ? 2.2 + 0.24 * Math.sin(3.35 * t)
            : 2.45 + 0.43 * Math.sin(1.7 * t) + (heavy ? 0.27 : 0)
        e.y = ease(e.y, altitude, 5, dt)
        e.cooldown -= dt
        if (this.chapter === 3 && this.freedom === 1 && !interceptor && e.cooldown <= 0) {
          const crew = point(((e.id % 3) - 1) * 0.72, 1.26, 0)
          if (this.canSee(e, crew)) {
            e.target = crew
            e.charge = 0.001
            e.attacksHostages = true
            this.sound('warn', e)
            continue
          }
        }
        if (this.chapter === 4 && e.id % 2 === 0 && e.cooldown <= 0 && Math.abs(e.z - this.busZ) < 24) {
          const target = point(Math.sign(e.x) * 1.32, 1.6, this.busZ)
          if (this.canSee(e, target)) {
            e.target = target
            e.charge = 0.001
            e.attacksBus = true
            continue
          }
        }
        const range = interceptor ? 6.75 : this.chapter === 2 && !this.flashlight ? 8 : sniper ? 38 : 26
        if (e.cooldown <= 0 && dist < range && this.canSee(e, p)) {
          e.attacksHostages = false
          e.attacksBus = false
          e.target = { ...p }
          e.flight = undefined
          e.charge = 0.001
          if (dist < 14 || sniper) this.sound('warn', e)
        }
      } else {
        const windup = e.attacksHostages ? 2.25 : sniper ? 1.65 : interceptor ? 1.13 : heavy ? 1.2 : 0.85
        e.charge += dt / (windup * this.config.delay)
        const target = e.target
        if (interceptor && e.charge > 0.48) {
          // Commit to the old position after the warning. Leaving the lock
          // or baiting a dive into cover creates a window for a knife strike.
          const dx = target.x - e.x,
            dz = target.z - e.z
          const gap = Math.hypot(dx, dz)
          if (gap > 1.24) {
            const step = Math.min(gap - 1.24, (13 * dt) / this.config.delay) / gap
            slide(e, dx * step, dz * step, e.radius, 0, this.airCover, this.area)
          }
          e.y = ease(e.y, 1.91, 7, dt)
        }
        if (e.charge >= 1) {
          const protectedTarget = (e.attacksBus || e.attacksHostages) && this.canSee(e, target)
          const radius = sniper ? 0.62 : heavy || interceptor ? 1.25 : 0.86
          const hit =
            !e.attacksBus &&
            !e.attacksHostages &&
            distance(p, target) < radius &&
            (!interceptor || distance(p, e) < 2.45) &&
            this.canSee(e, p)
          const dist = Math.max(distance(e, target), 0.001)
          const dir = point((target.x - e.x) / dist, (target.y - e.y) / dist, (target.z - e.z) / dist)
          const to = hit
            ? { ...p }
            : protectedTarget
              ? target
              : offset(e, dir, this.trace(e, dir, interceptor ? 2.45 : maxRange))
          this.events.push({ type: 'tracer', from: { ...e }, to, hostile: true })
          this.sound('laser', e)
          if (hit) this.damagePlayer(sniper ? 28 : interceptor ? 19 : heavy ? 21 : 12, e)
          else {
            if (protectedTarget && e.attacksHostages)
              this.hostageHP = Math.max(0, this.hostageHP - (heavy ? 12 : sniper ? 10 : 7) * this.config.damage)
            if (protectedTarget && e.attacksBus)
              this.busHP = Math.max(0, this.busHP - (heavy ? 6 : 4) * this.config.damage)
            this.events.push({ type: 'burst', at: to, size: 0.35 })
          }
          e.target = null
          e.charge = 0
          e.flash = 1
          e.cooldown = ((sniper ? 3.15 : 1.65) + Math.random() * 1.1) * this.config.delay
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
    if (this.transforming) {
      this.transform(dt)
      i.select = null
      i.press = i.thrust = i.light = i.interact = i.jump = i.grenade = i.reload = false
      return
    }
    if (this.collapseAge >= 0) this.collapseAge += dt
    if (i.select) this.selected = i.select
    const canAim =
      this.weapon !== 'knife' && this.ready === 1 && this.weapon === this.selected && !this.reload && !this.toss
    this.aim = ease(this.aim, i.aim && canAim ? 1 : 0, 19 * this.stats.aimSpeed, dt)
    // The firing line uses the campaign weapon loop without movement or waves.
    if (this.range) this.weapons(i, dt)
    else this.campaignTick(i, dt)
    i.select = null
    i.press = i.thrust = i.light = i.interact = i.jump = i.grenade = i.reload = false
  }
  // A charge belongs to the current flight. Only touching a real surface
  // restores it. Walking off a ledge also allows one recovery boost.
  private vertical(jump: boolean, dt: number) {
    if (jump && this.grounded) {
      this.velocity = 4.4
      this.launch = this.support
      this.support = null
    } else if (jump && this.boots && !this.boosted) {
      this.boosted = true
      this.velocity = 7
      this.sound('boost')
    }
    this.velocity -= dt * 13.6
    const previous = this.height
    this.height += this.velocity * dt
    if (this.velocity > 0) return
    let floor = 0
    this.support = null
    const { x, z } = this.player
    if (this.boots) {
      for (const b of this.playerCover) {
        if (b.y2 > previous || b.y2 < this.height || b.y2 <= floor) continue
        if (x > b.x1 - 0.33 && x < b.x2 + 0.33 && z > b.z1 - 0.33 && z < b.z2 + 0.33) {
          floor = b.y2
          this.support = b
        }
      }
    }
    if (this.height <= floor) {
      if (this.boosted || this.velocity < -6) this.sound('step')
      this.height = floor
      this.velocity = 0
      this.boosted = false
      this.launch = null
    }
  }
  private campaignTick(i: Controls, dt: number) {
    this.pain = Math.max(0, this.pain - dt * 1.8)
    if (this.time - this.lastDamage > 5 && this.hp < 75) this.hp = Math.min(75, this.hp + dt * 6)
    if (i.crouch && this.sprint > 0.8 && i.forward > 0 && this.time - this.lastSlide > 1.6 && !this.height) {
      this.lastSlide = this.time
      this.slideTime = 0.62
      this.sound('toss')
    }
    this.slideTime = i.crouch && i.forward > 0 ? Math.max(0, this.slideTime - dt) : 0
    const blade = this.weapon === 'knife'
    // A short tap must lower the weapon out of sprint until its queued shot can fire.
    const sprint =
      !this.slash && !i.thrust && i.sprint && !i.fire && !this.buffered && !i.aim && i.forward > 0 && !i.crouch
    this.sprint = ease(this.sprint, sprint ? 1 : 0, 12, dt)
    this.crouch = ease(this.crouch, i.crouch ? 1 : 0, 15, dt)
    const len = Math.hypot(i.forward, i.right),
      amount = Math.min(1, len)
    this.move = ease(this.move, amount, 12, dt)
    const speed =
      this.slideTime > 0
        ? 2.2 + this.slideTime * 11
        : (sprint ? 7.3 : 4.45) * (1 - 0.42 * this.aim) * (1 - 0.52 * this.crouch)
    const scale = (dt * speed * (blade ? 1.13 : 1)) / Math.max(1, len)
    // Use the same swept movement constraints as walking so a lunge stops at cover.
    const lunge =
      this.strike === 2 && this.slash > 0 && this.slash < 0.36 && !this.height
        ? dt * 7 * Math.sin((Math.PI * this.slash) / 0.36)
        : 0
    this.vertical(i.jump && !i.crouch, dt)
    this.foot += dt * amount * speed * 2.4
    if (this.foot > this.nextStep && this.grounded && !this.slideTime) {
      this.sound('step')
      this.nextStep = this.foot + Math.PI
    }
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw)
    slide(
      this.player,
      (c * i.right + s * i.forward) * scale + s * lunge,
      (s * i.right - c * i.forward) * scale - c * lunge,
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
      if (!this.transforming) this.drones(dt)
      if (this.hp <= 0 || this.busHP <= 0 || this.hostageHP <= 0) {
        this.status = 'lost'
        this.sound('lost')
      }
    }
  }
}

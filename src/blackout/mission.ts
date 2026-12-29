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
// In millimetres from the view model's attachment frame. Use the same
// dimensions for the physical bore, clearance checks and the visible rig.
export const muzzleLength = {
  rifle: { standard: 627, brake: 596, suppressor: 732 },
  pistol: { standard: 212, brake: 253, suppressor: 349 },
}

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
  secondTap: false,
  landingBuffer: 0,
  reload: false,
  interact: false,
  grenade: false,
  light: false,
})
export type Controls = ReturnType<typeof controls>

// Keep both down edges when a slow render spans two separate taps. Holding
// Space never supplies an extra edge. Pause and cutscenes clear
// the whole input object, including the short landing buffer.
export function pressJump(i: Controls) {
  if (i.jump) i.secondTap = true
  else i.jump = true
}
export const relays = [point(-6.8, 1.32, 13), point(6.5, 1.32, -16)]
export const exit = point(8.75, 1.2, -33)
export const radio = point(-7.55, 1, -35)
export const supplies = [point(6, 0.6, 23), point(-7, 0.6, -6), point(1, 0.6, -28)]
export const arrivalTime = 54
export const turnout = point(-7.1, 1.1, -24)
export const logbook = point(3.4, 1.2, -36.8)
export const shelter = point(-8.45, 1.18, -20)
// Keep the acoustic source just outside the kiosk wall, on the aisle side.
export const payphone = point(2.89, 1.36, 26.3)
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
    supplies: [point(-6, 0.6, 19), point(6, 0.6, 5), point(-5, 0.6, -19.36)],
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
// The panes sit flush against closed shopfronts. Glass can fragment
// independently of the solid wall, including on an oblique hit.
export const mallWindows = [
  ...[
    [-9, 27],
    [-9, -15],
    [9, 3],
  ].flatMap(([x, z]) => [-1.8, 0, 1.8].map((d) => ({ x, y: 1.36, z: z + d, w: 1.72, h: 2.12 }))),
  { x: 4.2, y: 1.605, z: 29.5, w: 2.04, h: 1.29 },
  ...[-0.91, 0.91].map((dx) => ({ x: -2.5 + dx, y: 1.44, z: 23.6, w: 1.77, h: 1.88 })),
]

// The lightweight roadside barriers are assembled in pairs. Splitting
// the collision bounds here keeps cover, navigation and live hits in sync.
export const roadSections: Record<4 | 5, number[]> = { 4: [3, 6, 9, 12], 5: [0, 3, 5, 8, 11] }
export type Barrier = {
  bounds: Box
  hits: Point[]
  broken?: { at: number; direction: Point; blast: boolean }
}
export const barrierStrength = 4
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
// Clip a segment against the obstacles inflated by the actor radius.
// A route exactly parallel to a wall can run along its outside face.
function clearPath(a: Point, dx: number, dz: number, radius: number, blocks: Box[], feet = -Infinity) {
  const parallelX = Math.abs(dx) < 1e-8
  const parallelZ = Math.abs(dz) < 1e-8
  for (const b of blocks) {
    if (feet >= b.y2) continue
    if (parallelX && (a.x <= b.x1 - radius || a.x >= b.x2 + radius)) continue
    if (parallelZ && (a.z <= b.z1 - radius || a.z >= b.z2 + radius)) continue
    const x0 = parallelX ? -Infinity : (b.x1 - radius - a.x) / dx
    const x1 = parallelX ? Infinity : (b.x2 + radius - a.x) / dx
    const z0 = parallelZ ? -Infinity : (b.z1 - radius - a.z) / dz
    const z1 = parallelZ ? Infinity : (b.z2 + radius - a.z) / dz
    const enter = Math.max(0, Math.min(x0, x1), Math.min(z0, z1))
    const exit = Math.min(1, Math.max(x0, x1), Math.max(z0, z1))
    if (enter + 1e-8 < exit) return false
  }
  return true
}
// Plan in the same horizontal clearance space as slide(). Low cover still
// breaks a lock, but doesn't force a flight around a waist-high crate.
function flank(e: Enemy, player: Point, blocks: Box[], area: District): Point | undefined {
  const radius = e.radius - 0.001
  const clear = (a: Point, b: Point) => clearPath(a, b.x - a.x, b.z - a.z, radius, blocks)
  if (clear(e, player)) return
  // Only recompute a route while occluded. A corner beyond the actor's
  // radius gives the banking airframe room to finish its turn.
  const nodes = [e as Point, player]
  const margin = e.radius + 0.32
  for (const b of blocks) {
    for (const x of [b.x1 - margin, b.x2 + margin]) {
      if (
        x < (area === districts[1] ? -8.52 : -area.halfWidth + 0.18) + e.radius ||
        x > area.halfWidth - 0.18 - e.radius
      )
        continue
      for (const z of [b.z1 - margin, b.z2 + margin]) {
        if (Math.abs(z) <= area.halfLength - 0.2 - e.radius) nodes.push(point(x, e.y, z))
      }
    }
  }
  const costs = new Float32Array(nodes.length).fill(Infinity)
  const first = new Uint16Array(nodes.length)
  const done = new Uint8Array(nodes.length)
  costs[0] = 0
  for (;;) {
    let best = -1
    for (let j = 0; j < nodes.length; j++) {
      if (!done[j] && costs[j] < (best < 0 ? Infinity : costs[best])) best = j
    }
    if (best < 0) return
    if (best === 1) return nodes[first[best]]
    done[best] = 1
    const a = nodes[best]
    for (let j = 1; j < nodes.length; j++) {
      if (done[j]) continue
      const b = nodes[j],
        cost = costs[best] + Math.hypot(a.x - b.x, a.z - b.z)
      if (cost < costs[j] && clear(a, b)) {
        costs[j] = cost
        first[j] = best === 0 ? j : first[best]
      }
    }
  }
}

export const carrierDrop = 0.76
export const podRadius = 0.42
export function mountedPod(e: Enemy, yaw = e.yaw) {
  return point(e.x + 0.25 * Math.sin(yaw), e.y - carrierDrop, e.z + 0.25 * Math.cos(yaw))
}
export type BreachPod = Point & {
  id: number
  source: number
  aim: 'crew' | 'bus'
  from: Point
  to: Point
  flight: number
  fuse: number
  age: number
}
export const podRemaining = (pod: BreachPod) => Math.max(0, pod.flight + pod.fuse - pod.age)
export const podBeats = [0.17, 0.39, 0.58, 0.72, 0.83, 0.92, 0.974]

export type Enemy = Point & {
  carrier?: boolean
  podLaunch?: number
  coveredLaunch?: boolean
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
  bank?: number
  motorDamage?: number // -X rotor = 1, +X rotor = 2, in aircraft space
  shellHits?: (Point & { motorDepth?: number })[]
  lensHit?: { x: number; y: number }
  flight?: { x: number; z: number }
  turn?: Point
  nextPlan?: number
  // Position samples are fixed when light or noise is lost. Never store
  // a live reference to the player in a search or a committed attack.
  search?: Point
  searchUntil?: number
  sidestep?: number
  yaw: number
  radius: number
}
// The patrol gimbal faces local +Z. Keep the optic's weak point at the
// glass even when a crouching player is directly underneath the craft.
export const patrolLensDepth = 0.391
export const heavyScale = 1.38
// The blades sweep out a short cylinder inside each metal duct. Keep
// their envelope independent of render LOD, camera shake and roll damping.
// X, Y and Z below are in the same metres as the Blender export.
export const motorSpan = (heavy: boolean) => (heavy ? 0.594 : 0.55)

// Banking changes the target silhouette. Calculate it in simulation time
// so the rendered wings, damage coordinates and exhaust use one pose.
export function patrolRoll(e: Enemy) {
  return (e.bank ?? 0) - 0.29 * e.damage * (e.impactSide ?? 0) + Math.min(1, e.stun * 3) * 0.45
}
// These craft bank around their fixed sight, unlike the patrol gimbal.
// Keep the wing pivots on the simulation clock through pool and LOD changes.
export function specialistRoll(e: Enemy, t: number, reduced = false) {
  const bank = e.role === 'interceptor'
    ? -0.31 * Math.cos(3.35 * (t + e.id * 4)) * (1 - e.charge)
    : 0.052 * Math.sin(t * 2.1 + e.id)
  const drift = reduced ? 0 : 0.054 * Math.sin(2.8 * t + e.id) * (1 - e.charge)
  const stagger = reduced ? 0 : 0.29 * e.damage * (e.impactSide ?? 0)
  return bank + drift - stagger + Math.min(1, e.stun * 3) * 0.45
}

function armRamp(charge: number, a: number, b: number) {
  const u = clamp((charge - a) / (b - a))
  return u * u * (3 - 2 * u)
}

export function brakeAngle(charge: number) {
  return 1.4 - 1.35 * armRamp(charge, 0.08, 0.31) * (1 - armRamp(charge, 0.36, 0.48))
}

export function specialistArm(e: Enemy, side: number, t: number, reduced = false) {
  const sniper = e.role === 'sniper'
  const wind = armRamp(e.charge, 0.02, sniper ? 0.68 : 0.39)
  const commit = sniper ? armRamp(e.charge, 0.68, 1) : armRamp(e.charge, 0.39, 0.54)
  const sway = reduced ? 0 : side * Math.sin(t * 3.41 + e.id) * 0.061 * (1 - wind)
  const hit = e.shellHits?.at(-1)
  const struck = !reduced && hit && hit.x === e.impactSide && hit.x * side > 0.39
  const kick = struck ? Math.abs(hit.x) * Math.sin((1 - e.damage) * 10) * e.damage * e.damage : 0
  const broken = (e.motorDamage ?? 0) & (side < 0 ? 1 : 2)
  const sag = broken ? (sniper ? 0.34 : 0.215) : 0
  const shake = broken && !reduced ? 0.045 * Math.sin(t * 13 + side) : 0
  // XYZ Euler angles in the mirrored mount frame. The marksman braces
  // upright, the interceptor sweeps its skids aft for the committed dive.
  return point(
    (sniper ? -0.28 + 0.29 * wind + (reduced ? 0 : 0.1 * e.flash) : 0.07 + 0.37 * commit) + shake,
    (sniper ? 0.07 * commit : 0.09 + 0.35 * commit) + 0.57 * kick,
    (sniper ? -0.3 + 0.27 * wind : -0.06 + 0.23 * wind - 0.35 * commit) + sway - sag - 0.18 * kick,
  )
}

// Columns of the arm's rotation matrix, shared by forward placement
// (sound, exhaust) and the inverse ray transform (armour and motors).
function armBasis(a: Point) {
  const x = Math.cos(a.x), y = Math.cos(a.y), z = Math.cos(a.z)
  const u = Math.sin(a.x), v = Math.sin(a.y), w = Math.sin(a.z)
  return {
    right: point(y * z, x * w + u * v * z, u * w - x * v * z),
    up: point(-y * w, x * z - u * v * w, u * z + x * v * w),
    nose: point(v, -u * y, x * y),
  }
}

const armPivot = point(0.244, 0.093, -0.054)
const heronHub = point(0.241, 0.086, -0.031)
const kiteHub = point(0.251, 0.075, -0.035)

export function specialistMotorCenter(e: Enemy, side: number, t: number, reduced = false) {
  const { right, up, nose } = armBasis(specialistArm(e, side, t, reduced))
  const hub = e.role === 'sniper' ? heronHub : kiteHub
  const p = offset(offset(offset(armPivot, right, hub.x), up, hub.y), nose, hub.z)
  const roll = specialistRoll(e, t, reduced)
  const x = p.x * side * Math.cos(roll) - p.y * Math.sin(roll)
  const y = p.x * side * Math.sin(roll) + p.y * Math.cos(roll)
  return point(
    e.x + x * Math.cos(e.yaw) + p.z * Math.sin(e.yaw),
    e.y + y,
    e.z - x * Math.sin(e.yaw) + p.z * Math.cos(e.yaw),
  )
}

function inHull(e: Enemy, v: Point, bank = patrolRoll(e)) {
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw)
  const cb = Math.cos(bank), sb = Math.sin(bank)
  const x = c * v.x - s * v.z
  return point(cb * x + sb * v.y, cb * v.y - sb * x, s * v.x + c * v.z)
}
function rotorHit(o: Point, d: Point, e: Enemy, side: number) {
  const heavy = e.kind === 'heavy'
  const scale = heavy ? heavyScale : 1
  const p = inHull(e, offset(o, e, -1))
  const v = inHull(e, d)
  p.x -= side * motorSpan(heavy) * scale
  p.y -= 0.075 * scale
  p.z += 0.01 * scale
  // Rest orientation Rx(.39) Rz(±.42). The cowl flattens when braced.
  const bent = (e.motorDamage ?? 0) & (side < 0 ? 1 : 2)
  const cant = 0.42 - 0.11 * e.charge - (bent ? 0.218 : 0) + 0.21 * clamp(e.stun / 0.24)
    - side * 0.66 * (e.bank ?? 0)
  const axial = Math.cos(cant)
  const axis = point(-side * Math.sin(cant), axial * Math.cos(0.39), axial * Math.sin(0.39))
  return ductHit(p, v, axis, 0.237 * scale, 0.05 * scale, 0.222 * scale, 0.07 * scale)
}
function ductHit(p: Point, v: Point, axis: Point, rim: number, lip: number, bore: number, throat: number) {
  const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z
  const height = dot(p, axis), slope = dot(v, axis)
  const speed = 1 - slope * slope
  const distance2 = dot(p, p) - height * height
  const along = dot(p, v) - height * slope

  // The mouth tapers at each end. Sweep the blades rather than sampling
  // their frame-dependent spin. Never let a cap extend past the cowling.
  function cylinder(radius: number, half: number) {
    let enter = 0, leave = Infinity
    if (Math.abs(slope) < 1e-8) {
      if (Math.abs(height) > half) return Infinity
    } else {
      const a = (-half - height) / slope, b = (half - height) / slope
      enter = Math.max(0, Math.min(a, b))
      leave = Math.max(a, b)
      if (leave < enter) return Infinity
    }
    const gap = distance2 - radius * radius
    if (speed < 1e-10) return gap <= 0 ? enter : Infinity
    const disc = along * along - speed * gap
    if (disc < 0) return Infinity
    const root = Math.sqrt(disc)
    enter = Math.max(enter, (-along - root) / speed)
    leave = Math.min(leave, (-along + root) / speed)
    return enter <= leave ? enter : Infinity
  }
  return Math.min(cylinder(rim, lip), cylinder(bore, throat))
}

// Clip against the extruded armour outlines from specialists.py. Work in
// the moving joint's space so the gap between skid and fan stays open.
function panelPlanes(back: number, front: number, outline: number[][]) {
  // Millimetres. Walk clockwise with inward normals on the right.
  const planes = outline.map(([x, y], i) => {
    const [a, b] = outline[(i + 1) % outline.length]
    return { x: b - y, y: x - a, w: (x * b - a * y) / 1000 }
  })
  return (p: Point, v: Point) => {
    const dz = v.z || 1e-12
    let near = Math.max(0, ((dz > 0 ? back : front) / 1000 - p.z) / dz)
    let far = ((dz > 0 ? front : back) / 1000 - p.z) / dz
    for (const n of planes) {
      const projection = v.x * n.x + v.y * n.y
      const gap = n.w - p.x * n.x - p.y * n.y
      if (projection > 0) near = Math.max(near, gap / projection)
      else if (projection < 0) far = Math.min(far, gap / projection)
      else if (gap > 0) return Infinity
      if (near > far) return Infinity
    }
    return near
  }
}
const kiteSkid = panelPlanes(-103, 127, [
  [9, -8], [138, -38], [521, -297], [488, -361], [346, -333], [111, -220], [21, -167],
])
const kiteEdge = panelPlanes(10, 171, [[69, -57], [152, -75], [528, -311], [512, -385], [424, -375], [84, -208]])
const kiteTip = panelPlanes(-26, 191, [[415, -269], [486, -257], [566, -357], [584, -448], [500, -389]])
const heronMast = panelPlanes(-121, 94, [
  [-24, -17], [-41, 294], [-28, 477], [18, 516], [76, 510], [103, 267], [105, 134], [65, 16],
])
const heronFoot = panelPlanes(-79, 75, [[34, -56], [82, 51], [316, -63], [429, -208], [261, -181], [84, -115]])
const aerial = { x1: 0.009, x2: 0.039, y1: 0.51, y2: 0.625, z1: -0.036, z2: -0.006 }
const vanes = { x1: 0.067, x2: 0.117, y1: 0.325, y2: 0.43, z1: -0.141, z2: 0.077 }
const brake = { x1: -0.128, x2: 0.128, y1: -0.168, y2: 0.003, z1: -0.014, z2: 0.014 }
const brakePivot = point(0.306, -0.315, 0.104)

function brakeHit(p: Point, v: Point, charge: number) {
  const a = brakeAngle(charge)
  function local(u: Point) {
    const x = u.x * Math.cos(0.458) - u.y * Math.sin(0.458)
    const y = u.x * Math.sin(0.458) + u.y * Math.cos(0.458)
    return point(x, y * Math.cos(a) + u.z * Math.sin(a), u.z * Math.cos(a) - y * Math.sin(a))
  }
  return hitBox(local(offset(p, brakePivot, -1)), local(v), brake)
}

// The old single 54 cm radius hid the inboard halves of both fans and
// swallowed rounds passing over the fuselage. Clip the plated chassis
// separately from the narrower tail and the suspended stereo detector.
const kiteHull = panelPlanes(-70, 323, [
  [-355, 68], [-347, 340], [-130, 342], [130, 342], [347, 340], [355, 68], [289, -215],
  [207, -322], [-207, -322], [-289, -215],
])
const heronHull = panelPlanes(0, 331, [
  [-320, -173], [-320, 278], [-257, 326], [257, 326], [320, 278], [320, -173], [175, -286], [-175, -286],
])
const emitter = { x1: 0.185, x2: 0.316, y1: -0.274, y2: -0.144, z1: -0.194, z2: 0.426 }
const rails = { x1: -0.175, x2: 0.175, y1: -0.409, y2: -0.212, z1: -0.183, z2: 0.136 }
const drive = { x1: -0.28, x2: 0.28, y1: -0.236, y2: 0.256, z1: -0.407, z2: 0.02 }
const sensor = { x1: -0.203, x2: 0.203, y1: -0.101, y2: 0.111, z1: -0.222, z2: 0.263 }

function specialistHull(o: Point, d: Point, e: Enemy, t: number, reduced: boolean) {
  const roll = specialistRoll(e, t, reduced)
  const p = inHull(e, offset(o, e, -1), roll), v = inHull(e, d, roll)
  const body = e.role === 'sniper' ? heronHull : kiteHull
  const front = sphereHit(o, d, opticCenter(e, o, true), e.radius * 0.38)
  let entry = Math.min(
    body(p, v), hitBox(p, v, drive), front >= 0 ? front : Infinity,
    hitBox(p, v, emitter), hitBox(point(-p.x, p.y, p.z), point(-v.x, v.y, v.z), emitter),
  )
  if (e.role === 'sniper') {
    entry = Math.min(entry, hitBox(p, v, rails))
    const wind = armRamp(e.charge, 0.02, 0.68)
    const y = -0.414 - 0.122 * wind
    const z = 0.042 * wind - (reduced ? 0 : 0.068 * e.flash)
    const aim = e.target ?? o
    const pitch = clamp(Math.atan2(e.y + y - aim.y, Math.hypot(aim.x - e.x, aim.z - e.z)), -0.25, 0.34)
    const c = Math.cos(pitch), s = Math.sin(pitch)
    const local = (a: Point) => point(a.x, a.y * c + a.z * s, a.z * c - a.y * s)
    entry = Math.min(entry, hitBox(local(point(p.x, p.y - y, p.z - z)), local(v), sensor))
  }
  return entry
}

function armHit(o: Point, d: Point, e: Enemy, side: number, t: number, reduced: boolean, limit: number) {
  const { right, up, nose } = armBasis(specialistArm(e, side, t, reduced))
  const roll = specialistRoll(e, t, reduced)
  function local(u: Point, translate: boolean) {
    const q = inHull(e, u, roll)
    q.x *= side
    const r = translate ? offset(q, armPivot, -1) : q
    const dot = (a: Point) => a.x * r.x + a.y * r.y + a.z * r.z
    return point(dot(right), dot(up), dot(nose))
  }
  const p = local(offset(o, e, -1), true), v = local(d, false)
  const sniper = e.role === 'sniper'
  const a = sniper ? 0.63 : 0.86
  const hub = sniper ? heronHub : kiteHub
  const rotor = ductHit(offset(p, hub, -1), v, point(0, Math.sin(a), Math.cos(a)), 0.217, 0.047, 0.199, 0.073)
  const flap = sniper ? Infinity : brakeHit(p, v, e.charge)
  const spar = sniper
    ? Math.min(heronMast(p, v), heronFoot(p, v), hitBox(p, v, aerial), hitBox(p, v, vanes))
    : Math.min(kiteSkid(p, v), kiteEdge(p, v), kiteTip(p, v), flap)
  const entry = Math.min(rotor, spar)
  if (entry >= limit) return
  // Undo the arm's motion before writing a scar. The vertex shader keeps
  // bind-pose coordinates on each moving plate, mirrored at the shoulder.
  let contact = offset(p, v, entry)
  if (entry === flap) {
    const a = Math.cos(0.458), b = Math.sin(0.458)
    const angle = brakeAngle(0) - brakeAngle(e.charge)
    const q = offset(contact, brakePivot, -1)
    const x = a * q.x - b * q.y
    const y = b * q.x + a * q.y
    const z = Math.sin(angle) * y + Math.cos(angle) * q.z
    const h = Math.cos(angle) * y - Math.sin(angle) * q.z
    contact = offset(brakePivot, point(a * x + b * h, a * h - b * x, z), 1)
  }
  const bind = offset(armPivot, contact, 1)
  bind.x *= side
  return { entry, bind, motor: rotor <= spar }
}

export function patrolPitch(e: Enemy, viewer: Point) {
  const target = e.target ?? e.search ?? viewer
  return clamp(Math.atan2(e.y - target.y, Math.hypot(target.x - e.x, target.z - e.z)), -0.33, 0.41)
}

function opticCenter(e: Enemy, viewer: Point, tracking: boolean) {
  const patrol = tracking && !e.role
  const pitch = patrol ? patrolPitch(e, viewer) : 0
  const depth = patrol ? patrolLensDepth * (e.kind === 'heavy' ? heavyScale : 1) : e.radius * 0.71
  const forward = Math.cos(pitch)
  return offset(e, point(Math.sin(e.yaw) * forward, -Math.sin(pitch), Math.cos(e.yaw) * forward), depth)
}

// Shared by the physics, the bridge rig and the close-up camera.
export const bootsPickup = point(4, 0.85, 25)
export const gateZ = 12.1
export const gateHeight = 7.4
export const gateRun = 1.15
export const roadSteps = [
  [8.6, 23, 3.8, 1.55, 3.2],
  [10.2, 18.9, 3.6, 3.1, 3.4],
  [9.6, 14.8, 3.7, 4.65, 3.6],
]
export const gateSwitch = point(9.6, 5.94, 12.61)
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
const gravity = 13.6
export const waveLead = 0.85
type Missile = {
  track: boolean
  side: number
  from: Point
  at: Point
  progress: number
  radius: number
  intercepted?: boolean
  port?: number
}

// Launcher-local coordinates, also used by the Blender cassette and its
// fallback. Symmetric banks have separate feed rails for the next volley.
export const cellX = (port: number) => (port % 2 ? -0.266 : 0.266)
export const cellY = (port: number) => (1 - Math.floor(port / 2)) * 0.534
export const releaseDepth = 0.978

export function launcherPose(open: number, spread: number, recoil: number) {
  return {
    x: 1.78 + 0.3 * spread,
    y: 0.19 + open * 1.23 + spread * 0.55,
    z: -0.76 + open * 0.68 - recoil * 0.18,
    pitch: -1.52 + open * 0.95 + 0.37 * spread,
    bank: -0.24 * open - 0.21 * spread,
  }
}

export function carrierPose(t: number, phase: number, damage: number) {
  return {
    bank: 0.044 * Math.sin(1.76 * t) + 0.035 * damage,
    pitch: 0.021 * Math.sin(t * 2.7) + phase * 0.019 * (0.42 + 0.58 * Math.sin(t * 9) ** 2),
  }
}

// Compose the same Z then X rotations as the aircraft's XYZ Euler joints.
// Keep this in simulation space so a hidden / late model can't change a shot.
export function releasePoint(b: Enemy, time: number, phase: number, side: number, port: number) {
  function hinge(x: number, y: number, z: number, pose: { pitch: number; bank: number }) {
    const c = Math.cos(pose.bank), s = Math.sin(pose.bank)
    const up = x * s + y * c
    const a = Math.cos(pose.pitch), d = Math.sin(pose.pitch)
    return point(x * c - y * s, up * a - z * d, up * d + z * a)
  }
  const rack = launcherPose(1, phase === 2 ? 1 : 0, 0)
  const tip = hinge(cellX(port), cellY(port), releaseDepth, rack)
  const p = hinge(side * (rack.x + tip.x), rack.y + tip.y, rack.z + tip.z, carrierPose(time, phase, b.damage))
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw)
  return point(b.x + p.x * c + p.z * s, b.y + p.y, b.z - p.x * s + p.z * c)
}

// The seeker, its smoke trail and the shot test must follow one arc.
// Reuse the renderer's output vectors when sampling the exhaust.
export function missileAt(shot: Missile, t = shot.progress, out = point(0, 0, 0), axis?: Point) {
  const { from, at, side } = shot
  const dx = at.x - from.x, dy = at.y - from.y, dz = at.z - from.z
  const peak = clamp(4.6 + Math.abs(dz) * 0.19, 5.3, 11.7)
  const sweep = side * 1.8
  const arc = 4 * t * (1 - t)
  out.x = from.x + dx * t + sweep * arc
  out.y = from.y + dy * t + peak * arc
  out.z = from.z + dz * t
  if (axis) {
    const slope = 4 - 8 * t
    axis.x = dx + sweep * slope
    axis.y = dy + peak * slope
    axis.z = dz
  }
  return out
}

function missileContact(p: Point, d: Point, shot: Missile) {
  if (shot.progress < 0 || shot.progress >= 1) return Infinity
  const axis = point(0, 0, 0)
  const centre = missileAt(shot, shot.progress, undefined, axis)
  const inv = 1 / Math.max(0.001, Math.hypot(axis.x, axis.y, axis.z))
  // Overlapping volumes along the fuselage give distant, moving rounds a
  // small angular tolerance. The much wider exhaust is never a target.
  const r = 0.29 + Math.min(0.23, distance(centre, p) * 0.007)
  const t = Math.min(
    sphereHit(p, d, offset(centre, axis, -0.45 * inv), r),
    sphereHit(p, d, centre, r),
    sphereHit(p, d, offset(centre, axis, 0.49 * inv), r),
  )
  return t > 0 ? t : Infinity
}

type WardenHit = {
  kind: 'shield' | 'shutter' | 'core' | 'hull'
  time: number
  local: Point
  before: number
}

// At 33% the nacelles turn forward, stretching the protective field.
// The shield is absent while the aircraft is folding.
export function fieldRadii(phase: number) {
  const wide = phase === 2 ? 1 : 0
  return point(4.87 + wide, 2.91 + (phase ? 0.32 : 0) + wide * 1.32, 3.18 + wide * 0.88)
}

function localVector(foe: Enemy, v: Point) {
  const c = Math.cos(foe.yaw), s = Math.sin(foe.yaw)
  return point(c * v.x - s * v.z, v.y, s * v.x + c * v.z)
}

function fieldContact(p: Point, d: Point, boss: Enemy, phase: number) {
  const scale = fieldRadii(phase)
  const unit = (v: Point) => point(v.x / scale.x, v.y / scale.y, v.z / scale.z)
  const a = unit(localVector(boss, offset(p, boss, -1)))
  const b = unit(localVector(boss, d))
  const dot = a.x * b.x + a.y * b.y + a.z * b.z
  const len = b.x ** 2 + b.y ** 2 + b.z ** 2
  const disc = dot * dot - len * (a.x ** 2 + a.y ** 2 + a.z ** 2 - 1)
  if (disc < 0) return Infinity
  const entry = (-dot - Math.sqrt(disc)) / len
  return entry > 0 ? entry : Infinity
}

export type Sound =
  | 'craze'
  | 'shatter'
  | 'crush'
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
  | 'dial'
  | 'ring'
  | 'shelter'
  | 'umbrella'
  | 'shutter'
  | 'pane'
  | 'touchGlass'
  | 'handset'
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
  | 'releaseMag'
  | 'dropMag'
  | 'seatRifle'
  | 'seatPistol'
  | 'tug'
  | 'slideClose'
  | 'holster'
  | 'unholster'
  | 'draw'
  | 'swing'
  | 'stab'
  | 'cut'
  | 'click'
  | 'reload'
  | 'rack'
  | 'step'
  | 'impact'
  | 'deflect'
  | 'fracture'
  | 'core'
  | 'podLaunch'
  | 'podClamp'
  | 'podTick'
  | 'podBreak'
  | 'podBlast'
  | 'coachHit'
  | 'coachPatch'
  | 'flyby'
  | 'pulse'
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
export type Breakup = {
  yaw: number
  size: number
  impulse: Point
  flight: Point
  critical: boolean
  variant: NonNullable<Enemy['role']> | Enemy['kind']
  side: number
}
export type PodBreak = { yaw: number; released: boolean; safe: boolean }
export type CoachHit = Point & { at: number; heavy: boolean; damage: number; sealedAt?: number }
export type Event =
  | {
      type: 'sound'
      name: Sound
      at?: Point
      interceptVelocity?: Point
      part?: 'core' | 'lens' | 'plate' | 'motor'
      strength?: number
    }
  | { type: 'tracer'; from: Point; to: Point; hostile: boolean }
  | { type: 'mark'; at: Point; normal: Point; surface?: StrikeSurface; tube?: number; transient?: boolean }
  | {
      type: 'burst'
      at: Point
      size: number
      emp?: Point[]
      contact?: { normal: Point; critical: boolean; lethal: boolean }
      deflection?: Point
      airburst?: boolean
      interceptVelocity?: Point
      pod?: PodBreak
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
type Grenade = { p: Point; v: Point; life: number }

// Sweep the grenade centre against expanded cover. Only the incoming
// normal component reverses, so a grazing hit skips along a wall. Keep
// the unused part of the step for a second collision in a corner.
function bounceGrenade(b: Grenade, dt: number, walls: Box[], train: number, bus: Box, vehicleSpeed: number) {
  const r = 0.09
  const { p, v } = b
  const expanded = box(0, 0, 1, 1, 1)
  let impact = 0
  if (train > 0 && train < 2) {
    trainBox.z1 = (train - 1) * 115 - 48
    trainBox.z2 = trainBox.z1 + 96
  }
  const count = walls.length + (train > 0 && train < 2 ? 1 : 0)
  v.y -= 15 * dt
  for (let pass = 0; pass < 3 && dt > 1e-6; pass++) {
    let t = dt
    let surfaceSpeed = 0
    let axis: 'x' | 'y' | 'z' | undefined
    if (v.y < 0 && p.y + v.y * dt <= r) {
      t = Math.max(0, (r - p.y) / v.y)
      axis = 'y'
    }
    for (let i = 0; i < count; i++) {
      const wall = walls[i] ?? trainBox
      // The bus and train have already moved this tick. Rewind by the
      // remaining time and sweep in their frame, even for a resting grenade.
      const speed = wall === bus || wall === trainBox ? vehicleSpeed : 0
      const relative = speed ? point(v.x, v.y, v.z - speed) : v
      expanded.x1 = wall.x1 - r
      expanded.y1 = wall.y1 - r
      expanded.z1 = wall.z1 - r - speed * dt
      expanded.x2 = wall.x2 + r
      expanded.y2 = wall.y2 + r
      expanded.z2 = wall.z2 + r - speed * dt
      // v is in metres per second. Slab distances are therefore seconds.
      const u = hitBox(p, relative, expanded)
      if (u > t) continue
      const normal =
        Math.abs(p.x + v.x * u - (v.x > 0 ? expanded.x1 : expanded.x2)) < 1e-6
          ? 'x'
          : Math.abs(p.z + relative.z * u - (relative.z > 0 ? expanded.z1 : expanded.z2)) < 1e-6
            ? 'z'
            : Math.abs(p.y + v.y * u - (v.y > 0 ? expanded.y1 : expanded.y2)) < 1e-6
              ? 'y'
              : undefined
      if (!normal || !relative[normal]) continue
      axis = normal
      surfaceSpeed = normal === 'z' ? speed : 0
      t = u
    }
    p.x += v.x * t
    p.y += v.y * t
    p.z += v.z * t
    if (!axis) break
    const incoming = v[axis] - surfaceSpeed
    impact = Math.max(impact, Math.abs(incoming))
    p[axis] -= Math.sign(incoming) * 0.00001
    const resting = axis === 'y' && incoming < 0 && incoming > -1.15
    const drag = resting ? Math.exp(-5.5 * dt) : axis === 'y' ? 0.64 : 0.86
    v.x *= drag
    v.z *= drag
    v[axis] = resting ? 0 : surfaceSpeed - incoming * (axis === 'y' ? 0.34 : 0.38)
    dt -= t
  }
  return impact
}

export type Shell = { p: Point; v: Point; time: number; pistol: boolean; support?: Box }

// Continue the viewmodel's ejection arc in metres, outside the frustum.
// Crouching shortens the fall and turning changes which ear hears it.
export function eject(m: Mission, pistol: boolean): Shell {
  const i = (m.shots + 2) % 3
  // Cycle the three port poses with a little deterministic variation
  // so a sustained burst leaves a scatter, not three coincident piles.
  const side = (pistol ? 1.344 : 1.88 + i * 0.153) + Math.sin(m.shots * 2.37) * 0.09
  const back = (pistol ? 0.634 : 0.168 + i * 0.064) + Math.sin(m.shots * 4.37) * 0.19
  const c = Math.cos(m.yaw)
  const s = Math.sin(m.yaw)
  return {
    p: { ...m.player, y: m.player.y - 0.16 },
    v: { x: c * side - s * back, y: pistol ? 1.35 : 1.29 - i * 0.094, z: s * side + c * back },
    time: m.time,
    pistol,
  }
}

export function landed(shell: Shell, m: Mission) {
  const { p, v } = shell
  const dt = m.time - shell.time
  shell.time = m.time
  const x = p.x + v.x * dt
  const z = p.z + v.z * dt
  const y = p.y + dt * (v.y - 4.905 * dt)
  v.y -= dt * 9.81
  let floor = m.chapter === 1 && x > 9 ? -1.17 : 0
  let bounce = false
  let surface: Box | undefined
  for (const b of m.obstacles) {
    if (x < b.x1 || x > b.x2 || z < b.z1 || z > b.z2 || Math.max(p.y, y) < b.y1) continue
    if (p.y < b.y2) bounce = true
    else if (b.y2 > floor) {
      floor = b.y2
      surface = b
    }
  }
  if (bounce) {
    v.x *= -0.32
    v.z *= -0.32
  } else {
    p.x = x
    p.z = z
  }
  p.y = Math.max(y, floor + 0.012)
  shell.support = y <= floor + 0.012 ? surface : undefined
  return y <= floor + 0.012
}

export type IncomingAttack =
  | Enemy['kind']
  | NonNullable<Enemy['role']>
  | 'strike'
  | 'cross'
  | 'line'
  | 'missile'
  | 'surge'
export type DamageReport = {
  attack: IncomingAttack
  at: number
  amount: number
  // World bearing at impact, independent of subsequent movement. A
  // detonation under the player's feet has no horizontal direction.
  yaw: number | null
}

export class Mission {
  reducedMotion = false
  readonly brokenLights = new Set<number>()
  readonly crackedWindows = new Map<number, Point>()
  readonly brokenWindows = new Map<number, Point>()
  readonly barriers: Barrier[] = []
  readonly area: District
  readonly range?: { impacts: RangeImpact[] }
  private playerCover: Box[] = obstacles
  private airCover: Box[] = obstacles.filter((b) => b.y2 > 1.95)
  private walls: Box[] = solids
  get obstacles(): readonly Box[] {
    return this.walls
  }
  private readonly busBox = box(0, 36, 2.6, 3.05, 7)
  freedom: 0 | 1 | 2 = 0
  hostageHP = 100
  readonly pods: BreachPod[] = []
  disarmed = 0
  podResult = 0
  podLoss = false
  boots = false
  gateOpen = false
  private gateStart = -Infinity
  get gateAge() {
    return this.gateOpen ? this.time - this.gateStart : 0
  }
  get gateTravel() {
    const t = clamp((this.gateAge - 0.25) / (gateRun - 0.25))
    return t * t * (3 - 2 * t)
  }
  private lowerGate() {
    if (!this.gateOpen || this.gate.y2 <= 0) return
    this.gate.y2 = gateHeight * (1 - this.gateTravel)
    if (this.gate.y2 <= 0) {
      this.playerCover = this.playerCover.filter((b) => b !== this.gate)
      this.airCover = this.airCover.filter((b) => b !== this.gate)
      this.walls = this.walls.filter((b) => b !== this.gate)
    }
  }
  // The gantry spans the road above the shutter. Vaulting over it from
  // the switch would strand a player on the far side of a locked gate.
  private readonly gate = box(0, gateZ, 28, gateHeight, 0.6)
  private steps: Box[] = []
  private support: Box | null = null
  private launch: Box | null = null
  boosted = false
  strideWeight = 1
  jumpedAt = -Infinity
  boostAt = -Infinity
  landedAt = -Infinity
  landingSpeed = 0
  landingStep = -1
  checkpointFlash = 0
  // Each landmark is monotone within its chapter. In particular the two
  // bridge relays lose power again, so they cannot identify the boss phase.
  get landmark() {
    if (this.range) return 0
    switch (this.chapter) {
      case 1:
        return this.routed ? 3 : this.power
      case 2:
        return this.rescued ? (this.evacStep > 2 ? 4 : 3) : this.power
      case 3:
        return this.freedom === 1 ? Math.max(1, this.wave) : 0
      case 4:
        return this.gateOpen ? (this.wave >= 4 ? 3 : 2) : Number(this.boots)
      case 5:
        return this.bossPhase ? 1 + this.bossPhase : Number(this.power === 2)
    }
  }
  // Keep an immutable save in the game session. Clone the whole graph in
  // one pass to preserve shared gate, bus, platform and support references.
  checkpointCopy() {
    const copy: Mission = Object.assign(Object.create(Mission.prototype), structuredClone({ ...this, events: [] }), {
      area: this.area,
    })
    // A released gate always finishes its descent before a checkpoint retry.
    copy.gateStart = -Infinity
    copy.breachAt = -Infinity
    copy.wardenHits.length = 0
    copy.lowerGate()
    copy.bombs.length = 0
    copy.podResult = 0
    copy.repairAt = -1
    copy.recentCoachHits.length = 0
    // Keep physical damage on the vehicle without replaying the impact
    // or jolting a passenger every time we return to the checkpoint.
    for (const hit of copy.coachImpacts) hit.at = Math.min(hit.at, copy.time - 3)
    copy.incoming.length = 0
    copy.aim = copy.hit = copy.pain = copy.kick = copy.flash = copy.slideTime = copy.sprint = 0
    copy.buffered = copy.pointsTime = copy.slash = copy.toss = copy.move = copy.shotTimer = 0
    copy.held = false
    copy.jumpedAt = copy.boostAt = copy.landedAt = -Infinity
    copy.strideWeight = 1
    copy.landingSpeed = 0
    copy.landingStep = -1
    copy.checkpointFlash = copy.diverted = copy.interrupted = 0
    copy.divertedBy = -1
    // Never revive in a confirmed blast. Discard transient locks without
    // refunding ammunition, damage, time, repairs or objective rewards.
    for (const drone of copy.enemies) {
      drone.charge = drone.flash = 0
      drone.target = null
      drone.attacksBus = drone.attacksHostages = false
      drone.cooldown = Math.max(1.6, drone.cooldown)
    }
    if (copy.boss) {
      copy.cancelBarrage(Math.max(1.6, copy.boss.cooldown))
      copy.dropOrdnance()
      if (copy.bossPhase) {
        copy.nextMissiles = copy.time + 2.8
        copy.nextPulse = copy.time + 1.3
      }
    }
    return copy
  }
  get grounded() {
    return this.velocity === 0 && (this.height === 0 || this.support !== null)
  }
  // The hands lag behind takeoff, float on descent and compress on
  // contact. Sample simulation time rather than integrating a render-only
  // spring, so two impulses in one frame still produce the same motion.
  get jumpLoad() {
    if (this.reducedMotion || this.transforming) return 0
    const impulse = (start: number, rate: number) => {
      const t = (this.time - start) * rate
      return t >= 0 && t < 11 ? t * Math.exp(1 - t) : 0
    }
    const contact = (this.time - this.landedAt) * 21
    const catchWeight = contact < 10
      ? Math.sin(contact) * Math.exp(-0.6 * contact) * Math.min(2.6, this.landingSpeed * 0.31)
      : 0
    const fall = clamp(-this.velocity / 5) * (1 - this.strideWeight)
    const load = 0.52 * impulse(this.jumpedAt, 18) + impulse(this.boostAt, 14) + catchWeight - 0.34 * fall
    return clamp(load, -0.6, 1.24)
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
  readonly coachImpacts: CoachHit[] = []
  // Clearing a mark with a repair must not cut a passenger's flinch short.
  readonly recentCoachHits: CoachHit[] = []
  get lastCoachHit() {
    return this.recentCoachHits.at(-1)
  }
  private coachStrikes = 0
  repairAt = -1
  repairFrom = 100
  repairSide = 1
  repairZ = 0
  get patchHP() {
    return this.repairs ? Math.min(38, 100 - this.busHP) : 0
  }
  bossPhase = 0
  breachAt = -Infinity
  readonly wardenHits: WardenHit[] = []
  interceptions = 0
  collapseAge = -1
  get transforming() {
    return this.collapseAge >= 0 && this.collapseAge < transformationLength
  }
  readonly missiles: Missile[] = []
  private missileHit = -Infinity
  private nextMissiles = Infinity
  private feedRail = 0
  private relief?: Enemy
  // These survive an interception. A missing missile still left its tube.
  readonly ports = Array<number>(12).fill(-Infinity)
  private nextPulse = Infinity
  waveCharge = 0
  waveZ: number | null = null
  private wavePassed = false
  private travelX = 0
  private travelZ = 0
  private get waveGap() {
    return this.waveZ === null || this.wavePassed ? Infinity : this.player.z - this.waveZ - waveLead
  }
  // Estimate when the moving front reaches the player if they keep the
  // current input. A stopped sprint can resume in midair over a barrier.
  // Only the real contact in ordnance() decides whether it does damage.
  get waveETA() {
    const gap = this.waveGap
    const vx = clamp(this.travelX, -8.3, 8.3)
    const vz = clamp(this.travelZ, -8.3, 8.3)
    const eta = gap / (waveSpeed - vz)
    if (Math.abs(vz) < 1e-6 || gap <= 0 || !Number.isFinite(gap)) return eta
    const p = this.player
    const x = p.x + vx * eta
    const z = p.z + vz * eta
    if (
      Math.abs(z) <= this.area.halfLength - 0.53 && Math.abs(x) <= this.area.halfWidth - 0.51 &&
      clearPath(p, vx * eta, vz * eta, 0.33, this.playerCover, 0)
    ) return eta

    // Match the X then Z slide, including glancing approaches and the
    // end rail. Interpolate the crossing inside the final predictor step.
    const probe = { ...p }
    let feet = this.height
    let speed = this.velocity
    let left = gap
    const step = 1 / 25
    let elapsed = 0
    // Even unobstructed retreat cannot keep ahead of the wave.
    const limit = gap / (waveSpeed - Math.max(0, vz))
    for (; elapsed < limit; elapsed += step) {
      const old = probe.z
      const next = feet + step * (speed - 0.5 * gravity * (step + 0.008))
      speed -= gravity * step
      const floor = next < feet ? this.floorBelow(feet, next, probe)?.y2 ?? 0 : 0
      feet = Math.max(next, floor)
      if (next <= floor) speed = 0
      slide(probe, vx * step, vz * step, 0.33, feet, this.playerCover, this.area)
      if (feet === 0 && probe.z === old && Math.abs(vx) < 1e-6) return elapsed + left / waveSpeed
      const closing = waveSpeed * step - (probe.z - old)
      if (closing >= left) return elapsed + (step * left) / closing
      left -= closing
    }
    return elapsed + left / (waveSpeed - vz)
  }
  // A vault can restore forward motion halfway through the jump.
  // Reserve a little extra airtime on that approach without changing
  // the displayed countdown or overriding either of the player's taps.
  surgeLead(eta: number) {
    if (this.travelZ < 0.01 || !Number.isFinite(eta)) return 0.86
    const open = this.waveGap / (waveSpeed - Math.min(8.3, this.travelZ))
    return 0.86 - clamp(open - eta, 0, 0.11)
  }
  get surgeCommand() {
    const eta = this.surgeETA
    return eta < this.surgeLead(eta) && !this.boosted ? (this.grounded ? 1 : 2) : 0
  }
  surgeTime = -Infinity
  surgeResult: 'clear' | 'boost' | 'hit' | undefined
  get aboveSurge() {
    return this.bossPhase === 2 && this.height >= 1.55 && (this.grounded || this.stepIndex >= 0)
  }
  get surgeETA() {
    return this.aboveSurge ? Infinity : this.waveETA
  }
  // Forecast an impact at the current horizontal position. A boost can
  // clear the surge but still put the player back in a marked blast by
  // detonation. Never use this estimate to assign actual damage.
  private floorBelow(ceiling = this.height, minimum = 0, position = this.player) {
    if (!this.boots) return null
    const { x, z } = position
    let base: Box | null = null
    for (const block of this.playerCover) {
      if (block.y2 > ceiling || block.y2 < minimum || block.y2 <= (base?.y2 ?? 0)) continue
      if (x > block.x1 - 0.33 && x < block.x2 + 0.33 && z > block.z1 - 0.33 && z < block.z2 + 0.33) base = block
    }
    return base
  }
  private atImpact(eta: number) {
    if (this.grounded) return this.height
    // Use the edge of a simulation substep on descent to avoid suppressing
    // a warning when the top of the blast just catches a falling boot.
    const t = eta + (this.velocity - gravity * eta < 0 ? 0.01 : 0)
    return Math.max(this.floorBelow()?.y2 ?? 0, this.height + this.velocity * t - 0.5 * gravity * t * t)
  }
  get barrageETA() {
    if (!this.boss?.target) return Infinity
    const eta = (1 - this.boss.charge) * this.barrageTime
    return this.barrageImpact(this.atImpact(eta)) ? eta : Infinity
  }
  get missileETA() {
    let soon = Infinity
    for (const rocket of this.missiles) {
      if (rocket.track && rocket.progress < 0) continue
      if (
        this.atImpact((1 - rocket.progress) * this.flightTime) - rocket.at.y < waveClearance &&
        Math.hypot(this.player.x - rocket.at.x, this.player.z - rocket.at.z) < rocket.radius
      )
        soon = Math.min(soon, (1 - rocket.progress) * this.flightTime)
    }
    return soon
  }
  get flightTime() {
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
  readonly incoming: DamageReport[] = []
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
  diverted = 0
  private divertedBy = -1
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
  phoneAt = -1
  private phoneRings = 0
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
  bombs: Grenade[] = []
  collected = new Set<number>()
  events: Event[] = []
  notice: Notice = 'intro'
  noticeTime = 5.5
  wave = 0
  private nextWave = 0
  private serial = 0
  private shotTimer = 0
  // Render particles and procedural sounds are free to draw as much noise
  // as needed. Once the level starts, only combat advances this stream.
  // A scalar state survives structuredClone along with a checkpoint.
  private sequence = Math.floor(Math.random() * 0x100000000)
  private sample() {
    this.sequence = (Math.imul(this.sequence, 1664525) + 1013904223) >>> 0
    return this.sequence / 0x100000000
  }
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
        ...cover.flatMap(([x, z, a, h, d], i) => {
          if ((chapter !== 4 && chapter !== 5) || !roadSections[chapter].includes(i)) return [box(x, z, a, h, d)]
          return [-1, 1].map((side) => {
            const bounds = box(x + side * a * 0.25, z, a * 0.5, h, d)
            this.barriers.push({ bounds, hits: [] })
            return bounds
          })
        }),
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
    const carrier = heavy && (this.chapter === 3 || this.chapter === 4)
    this.enemies.push({
      x,
      y: carrier ? 3.16 : 2.25,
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
      carrier: carrier || undefined,
      cooldown: carrier ? 0.43 + this.sample() * 0.22 : 1.2 + this.sample() * 1.8,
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
  get barrageTime() {
    return (1.85 - this.bossPhase * 0.24) * this.config.delay
  }
  // Camera-relative walk headings, also reachable with a keyboard. Never
  // suggest walking off a landing or through an intact half of a barrier.
  // Only committed impact sites count. A tracking missile chooses its site
  // at launch, so its initial marker cannot yet rule out an escape.
  escapeHeading() {
    const p = this.player
    const boss = this.boss
    const target = boss?.target
    const zones: { at: Point; radius: number }[] = []
    if (target) {
      const feet = this.atImpact((1 - boss.charge) * this.barrageTime)
      for (const at of [target, ...this.flankingBlasts])
        if (feet - at.y < waveClearance) zones.push({ at, radius: 3.6 })
    }
    for (const shot of this.missiles)
      if (
        (!shot.track || shot.progress >= 0) &&
        this.atImpact((1 - shot.progress) * this.flightTime) - shot.at.y < waveClearance
      )
        zones.push(shot)
    if (!zones.length) return
    const floor = this.floorBelow()
    // A tracker still in its tube has no target yet. If several exits
    // are equally close, leave space to keep moving once it fires.
    const followUp = !floor && this.missiles.some((shot) => shot.track && shot.progress < 0)
    let best = Infinity,
      heading: number | undefined
    const feet = floor?.y2 ?? 0
    directions: for (const step of [0, 2, -2, 4, 1, -1, 3, -3]) {
      const turn = (step * Math.PI) / 4
      const dx = Math.sin(this.yaw + turn),
        dz = -Math.cos(this.yaw + turn)
      // Solve the exit along this ray, including overlapping blasts. A
      // fixed stride can skip the last safe strip on a narrow landing.
      let dist = 0
      for (let pass = 0; pass < zones.length; pass++) {
        const before = dist
        for (const { at, radius } of zones) {
          const x = at.x - p.x,
            z = at.z - p.z
          const reach = (radius + 0.17) ** 2 - (x * dz - z * dx) ** 2
          if (reach <= 0) continue
          const along = x * dx + z * dz
          const half = Math.sqrt(reach)
          if (along - half <= dist) dist = Math.max(dist, along + half)
        }
        if (before === dist) break
      }
      if (dist <= 0 || dist > 6 || dist >= best - 1e-6) continue
      const x = p.x + dx * dist,
        z = p.z + dz * dist
      if (Math.abs(x) > this.area.halfWidth - 0.51 || Math.abs(z) > this.area.halfLength - 0.53) continue
      if (floor && (x < floor.x1 || x > floor.x2 || z < floor.z1 || z > floor.z2)) continue

      // A new lock can be laid just beyond an earlier missile's radius.
      // Do not route the return trip through that still-live impact site.
      if (this.missiles.length > 1) {
        for (const { at, radius } of zones) {
          const rx = at.x - p.x,
            rz = at.z - p.z
          if (rx * rx + rz * rz < radius * radius) continue
          const along = clamp(rx * dx + rz * dz, 0, dist)
          if ((rx - dx * along) ** 2 + (rz - dz * along) ** 2 < radius * radius) continue directions
        }
      }
      if (!clearPath(p, dx * dist, dz * dist, 0.33, this.playerCover, feet)) continue
      if (followUp) {
        const reach = dist + 2.8
        const pinch =
          Math.abs(p.x + dx * reach) > this.area.halfWidth - 0.51 ||
          Math.abs(p.z + dz * reach) > this.area.halfLength - 0.53 ||
          !clearPath(p, dx * reach, dz * reach, 0.33, this.playerCover, feet)
        if (pinch) dist += 0.24
        if (dist >= best - 1e-6) continue
      }
      best = dist
      heading = turn
    }
    return heading
  }
  // The surge and a locked blast can overlap. Preserve the direction for
  // the latter while counting down the jump. On narrow slabs a vertical
  // dodge may be the only way to stay on the route to the core.
  get evasion() {
    const barrage = this.barrageETA
    const missile = this.missileETA
    const impact = Math.min(barrage, missile)
    const danger = Number.isFinite(impact)
    const direction = danger ? this.escapeHeading() : undefined
    const jump = this.surgeETA
    const surge =
      jump < 1.4 ||
      (!danger && !this.missiles.length && (Number.isFinite(jump) || (this.waveCharge > 0 && !this.aboveSurge)))
    const vertical = danger && direction === undefined && this.boots && !this.boosted && impact < jump
    const pulse = surge || vertical
    const eta = vertical ? impact : surge ? jump : impact
    const horizon = surge && !vertical ? 3.8 : barrage <= missile ? this.barrageTime : this.flightTime
    const active = pulse || danger || this.missiles.length > 0
    const attack = !danger ? null : barrage <= missile ? 'strike' : 'missile'
    const lead = vertical ? 0.86 : this.surgeLead(jump)
    // The current heading can buy almost an extra second while running
    // away. Warn before a sudden halt would erase the two-tap window.
    // After boosting, braking can instead let the front pass underfoot.
    // Never ask the player to stop while a blast needs a lateral dodge.
    let pace: 'run' | 'stop' | undefined
    if (surge && !vertical && !danger && this.travelZ > 2 && Number.isFinite(jump)) {
      const stopped = this.waveGap / waveSpeed
      if (this.grounded && jump >= lead && stopped < 0.86 && jump - stopped > 0.18) {
        pace = 'run'
      } else if (this.boosted && jump > stopped + 0.1 && stopped > 0.12) {
        const altitude = (t: number) => this.height + t * (this.velocity - 0.5 * gravity * (t + 0.01))
        if (altitude(jump) < waveClearance && altitude(stopped) > waveClearance + 0.06) pace = 'stop'
      }
    }
    return { active, attack, direction, vertical, pulse, eta, horizon, lead, pace }
  }
  get inBlastZone() {
    return !!this.barrageImpact(this.height)
  }
  private barrageImpact(feet: number) {
    const target = this.boss?.target
    if (!target) return
    let nearest: Point | undefined
    let radius = 3.6
    for (let i = -1; i < this.flankingBlasts.length; i++) {
      const at = i < 0 ? target : this.flankingBlasts[i]
      const gap = Math.hypot(this.player.x - at.x, this.player.z - at.z)
      if (feet - at.y < waveClearance && gap < radius) {
        radius = gap
        nearest = at
      }
    }
    return nearest
  }
  // A bearing to a pod on the opposite flank can point straight into
  // the bus. Guide the player around a corner until the first clear shot.
  get podDetour() {
    const pod = this.pods[0]
    if (pod?.aim !== 'bus') return
    const p = this.player
    if (p.y > this.busBox.y2) return
    const span = point(pod.x - p.x, pod.y - p.y, pod.z - p.z)
    if (hitBox(p, span, this.busBox) >= 1) return
    const side = Math.sign(pod.to.x)
    const dz = p.z - this.busZ
    // Front and rear are both open. Stay on the closer end while crossing
    // the lane and allow room for the player's 33 cm collision radius.
    const across = Math.abs(dz) > 3.9 || Math.abs(p.x) < 1.63
    const end = dz > 0 ? 1 : -1
    return point((across ? side : -side) * 2.1, 0.12, this.busZ + end * 4.3)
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
    if (
      this.chapter === 2 && this.power < 2 && this.phoneAt < 0 &&
      this.player.x < payphone.x && distance(this.player, payphone) < 2.1
    ) return 'phone'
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
      case 'phone':
        this.phoneAt = this.time
        this.sound('dial', payphone)
        break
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
        this.gateStart = this.time
        this.score += 600
        this.sound('shutter')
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
        this.patchCoach()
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
    // Run the delayed callback on the mission clock. Pausing or restoring
    // a checkpoint must not duplicate a ring or leave a timer in another map.
    if (this.phoneAt >= 0 && this.phoneRings < 2 && this.time - this.phoneAt >= 3 + 1.1 * this.phoneRings) {
      this.phoneRings++
      this.sound('ring', payphone)
      this.alertNearby(payphone, 24)
    }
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
    if (this.freedom !== 1 || this.time < this.nextWave || this.enemies.length || this.pods.length) return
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
  private coachTarget(e: Enemy) {
    // Choose a bay at lock-on. Keep the tracer, impact and damaged panel
    // on the same ray, without consuming randomness used by enemy AI.
    const shot = this.coachStrikes
    const side = e.x < 0 ? -1 : 1
    const bay = ((e.id + 3 * shot) % 5) - 2
    const offset = ((e.id * 13 + shot * 5) % 7) - 3
    const z = bay * 1.245 + offset * 0.091
    const y = (shot + (e.id >> 1)) % 2 ? 1.96 + offset * 0.026 : 1.26 + offset * 0.014
    const target = point(side * 1.32, y, this.busZ + clamp(z, -2.58, 2.58))
    return this.canSee(e, target) ? target : point(side * 1.32, 1.6, this.busZ)
  }
  private damageCoach(at: Point, points: number, heavy: boolean) {
    const damage = Math.min(this.busHP, points * this.config.damage)
    if (damage <= 0) return
    this.busHP -= damage
    this.coachStrikes++
    // Store marks in coach space. A pod explodes above the side panel.
    const x = at.x < 0 ? -1.32 : 1.32
    if (this.coachImpacts.length === 8) this.coachImpacts.shift()
    const hit = { x, y: at.y, z: at.z - this.busZ, heavy, at: this.time, damage }
    this.coachImpacts.push(hit)
    if (this.recentCoachHits.length === 8) this.recentCoachHits.shift()
    this.recentCoachHits.push(hit)
    if (!heavy) this.sound('coachHit', at)
  }
  private patchCoach() {
    const gain = this.patchHP
    if (gain <= 0) return
    this.repairFrom = this.busHP
    this.busHP += gain
    this.repairs--
    this.repairAt = this.time
    this.repairSide = this.player.x < 0 ? -1 : 1
    this.repairZ = clamp(this.player.z - this.busZ, -2.58, 2.58)
    const marks = this.coachImpacts
    const remaining = (100 - this.busHP) / (100 - this.repairFrom)
    const keep = remaining > 0 ? Math.max(1, Math.round(marks.length * remaining)) : 0
    if (marks.length > keep) {
      for (const hit of marks.splice(0, marks.length - keep)) hit.sealedAt = this.time
    }
    this.sound('coachPatch', point(this.repairSide * 1.34, 1.12, this.busZ + this.repairZ))
    this.say('repair', 2)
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
    if (this.enemies.length || this.pods.length || this.time < this.nextWave || this.busGap > 10 || this.blocked) return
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
    this.surgeResult = undefined
    this.nextMissiles = this.nextPulse = Infinity
    this.ports.fill(-Infinity)
    this.feedRail = 0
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
      const port = 2 * Math.floor(i / 2) + this.feedRail
      const from = releasePoint(b, this.time, this.bossPhase, side, port)
      this.ports[port + (side > 0 ? 6 : 0)] = this.time + i * 0.24 * this.flightTime
      this.missiles.push({
        port,
        track: i >= 3,
        side,
        from,
        at,
        progress: -i * 0.24,
        radius: this.bossPhase === 1 ? 2.65 : 2.95,
      })
    }
    this.feedRail = 1 - this.feedRail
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
        const port = missile.port ?? 0
        Object.assign(from, releasePoint(b, this.time, this.bossPhase, missile.side, port))
        this.ports[port + (missile.side > 0 ? 6 : 0)] = this.time - missile.progress * this.flightTime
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
      this.breakCover(at, missile.radius, true)
      if (
        this.time - this.missileHit > 0.65 &&
        this.height - at.y < waveClearance &&
        Math.hypot(p.x - at.x, p.z - at.z) < missile.radius
      ) {
        this.damagePlayer(this.bossPhase === 2 ? 29 : 24, at, 'missile')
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
        this.surgeTime = this.time
        if (this.height < waveClearance || (this.bossPhase === 1 && !this.boosted)) {
          this.surgeResult = !this.grounded && !this.boosted ? 'boost' : 'hit'
          this.damagePlayer(32, point(p.x, p.y, p.z - waveLead), 'surge')
        } else {
          this.surgeResult = 'clear'
        }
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
    // The heavy used to wait directly under the second falling cage,
    // then pop out of the steel when its collision box was installed.
    // It now flies up the centre lane and banks out behind the impact.
    if (this.relief) {
      const guard = this.relief
      const u = clamp((t - 1.93) / (transformationLength - 1.93))
      const travel = u * u * (3 - 2 * u)
      const arc = Math.sin(u * Math.PI)
      const peel = clamp((travel - 0.85) / 0.15)
      guard.z = -31.8 + 15.36 * travel
      guard.y = 2.25 + 0.78 * arc
      guard.x = 0.8 + 0.62 * travel + 2.52 * peel * peel * (3 - 2 * peel)
      guard.bank = -0.24 * Math.sin(Math.PI * peel)
      guard.yaw = 0.38 * Math.sin(Math.PI * peel)
      if (!this.transforming) this.relief = undefined
    }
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
      this.breachAt = this.time
      const b = this.boss!
      this.sound('fracture', point(b.x - 3.25 * Math.cos(b.yaw), b.y + 0.8, b.z + 3.25 * Math.sin(b.yaw)))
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
    if (this.difficulty !== 'recruit') {
      if (this.bossPhase === 1) this.spawn(6, 9)
      else {
        this.spawn(0.8, -31.8, true)
        this.relief = this.enemies[this.enemies.length - 1]
      }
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
      if (b.cooldown <= 0 && !this.missiles.length && !this.waveCharge && this.waveGap > 1.35 * waveSpeed) {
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
      b.charge += dt / this.barrageTime
      if (b.charge >= 1) {
        for (const at of [b.target, ...this.flankingBlasts]) {
          this.breakCover(at, 3.6, true)
          this.events.push({ type: 'tracer', from: { ...b }, to: at, hostile: true }, { type: 'burst', at, size: 2.4 })
        }
        this.sound('blast', b.target)
        // Overlapping warning circles are a single volley, never a one-shot.
        const impact = this.barrageImpact(this.height)
        if (impact) this.damagePlayer(33 + phase * 4, impact, this.barrage)
        b.flash = 1
        this.cancelBarrage((2.15 - phase * 0.52) * this.config.delay)
      }
    }
  }
  private damagePlayer(amount: number, source: Point, attack: IncomingAttack) {
    // A second attacker may still finish firing during the lethal tick.
    // The hit that actually took the last HP must remain the cause of loss.
    if (this.hp <= 0) return
    const loss = Math.min(this.hp, amount * this.config.damage)
    this.hp -= loss
    this.lastDamage = this.time
    this.pain = 1
    const dx = source.x - this.player.x
    const dz = this.player.z - source.z
    const yaw = Math.hypot(dx, dz) < 0.2 ? null : Math.atan2(dx, dz)
    if (this.incoming.length === 8) this.incoming.shift()
    this.incoming.push({ attack, at: this.time, amount: loss, yaw })
    this.sound('pain', point(source.x, source.y, source.z))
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
  private hurt(enemy: Enemy, amount: number, critical: boolean, origin = this.player, impact?: Point, motor = false) {
    if (enemy === this.boss && !this.coreExposed) {
      this.sound('deflect', impact ?? enemy)
      this.hit = 0
      if (this.noticeTime < 0.2) this.say('bridge', 2)
      return
    }
    const phase = this.bossPhase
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
      if (enemy !== this.boss && !this.range) {
        const direction = offset(enemy, origin, -1)
        const impulse = offset(
          point(0, 0, 0),
          direction,
          (origin === this.player ? 2.6 : 5.4) / Math.max(0.1, distance(enemy, origin)),
        )
        const flight = point(enemy.flight?.x ?? 0, 0, enemy.flight?.z ?? 0)
        const breakup: Breakup = {
          yaw: enemy.yaw,
          size: enemy.kind === 'heavy' ? heavyScale : 1,
          impulse,
          flight,
          critical,
          variant: enemy.role ?? enemy.kind,
          side: critical ? 0 : (enemy.shellHits?.at(-1)?.x ?? 0),
        }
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
    } else if (motor) {
      this.events.push({ type: 'sound', name: 'impact', at: impact, part: 'motor' })
    } else if (enemy !== this.boss || phase === this.bossPhase) {
      this.sound(critical ? (enemy === this.boss ? 'core' : 'critical') : 'impact', impact ?? enemy)
    }
  }
  get targets() {
    return this.boss ? [...this.enemies, this.boss] : this.enemies
  }
  private trace(o: Point, d: Point, limit = maxRange) {
    return raycast(o, d, this.train, limit, this.walls)
  }
  private get barrelReach() {
    const gun = this.weapon === 'pistol' ? 'pistol' : 'rifle'
    const tips = muzzleLength[gun]
    return (gun === 'pistol' ? 0.52 : 0.75) + (tips[this.parts.muzzle] - tips.standard) * 0.001
  }
  // Test the sight line and the two shoulders of the handguard. This
  // catches a window sill or a column beside the barrel, even when the
  // central ray has a view of the far wall. No animation drives aiming.
  get wallPressure() {
    if (this.range || this.weapon === 'knife') return 0
    const reach = this.barrelReach
    const look = bearing(this.yaw, this.pitch)
    const back = Math.sin(this.pitch) * 0.13
    const x = Math.sin(this.yaw)
    const z = -Math.cos(this.yaw)
    const bore = offset(this.player, point(x * back, -Math.cos(this.pitch) * 0.13, z * back), 1)
    let gap = this.trace(this.player, look, reach + 0.4)
    for (const side of [-0.036, 0.104]) {
      const start = offset(bore, point(-z, 0, x), side)
      gap = Math.min(gap, this.trace(start, look, gap))
    }
    return clamp((reach + 0.31 - gap) / (reach - 0.1))
  }
  // Retract the origin of the tracer and point light together. Keep
  // both segments (eye to muzzle, muzzle to contact) on the near side
  // of cover, without changing which round hit or its point of impact.
  private shotOrigin(aim: Point, at: Point) {
    const p = this.player
    const range = distance(p, at)
    const reach = this.barrelReach
    const length = Math.min(reach, Math.max(0, range - 0.12))
    const scale = length / reach
    const right = (this.weapon === 'pistol' ? 0.085 : 0.033) * (1 - this.aim) * scale
    const down = (this.weapon === 'pistol' ? 0.087 : 0.081) * (1 - 0.38 * this.aim) * scale
    const muzzle = offset(p, aim, length)
    muzzle.x += Math.cos(this.yaw) * right + Math.sin(this.yaw) * Math.sin(this.pitch) * down
    muzzle.z += Math.sin(this.yaw) * right - Math.cos(this.yaw) * Math.sin(this.pitch) * down
    muzzle.y -= Math.cos(this.pitch) * down
    if (this.canSee(p, muzzle) && this.canSee(muzzle, at)) return muzzle
    // At grazing angles the shoulder can be screened even with a clear
    // crosshair. Tuck to the firing line instead of drawing through stone.
    return offset(p, aim, length)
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
  private fracture(index: number, at: Point, full: boolean) {
    if (this.brokenWindows.has(index)) return false
    const shattered = full || this.crackedWindows.has(index)
    if (shattered) this.brokenWindows.set(index, { ...at })
    else this.crackedWindows.set(index, { ...at })
    this.sound(shattered ? 'shatter' : 'craze', at)
    this.alertNearby(at, shattered ? 17 : 8)
    return true
  }
  private paneHit(at: Point, normal: Point, full = false) {
    if (this.chapter !== 2 || normal.y) return false
    const index = mallWindows.findIndex(({ x, y, z, w, h }) => {
      if (Math.abs(at.y - y) > h / 2) return false
      return Math.abs(x) === 9
        ? normal.x === -Math.sign(x) && Math.abs(at.x - x) < 0.002 && Math.abs(at.z - z) <= w / 2
        : normal.z === 1 && Math.abs(at.z - z) < 0.002 && Math.abs(at.x - x) <= w / 2
    })
    return index >= 0 && this.fracture(index, at, full)
  }
  private collapseSection(panel: Barrier, at: Point, direction: Point, blast = false) {
    panel.broken = { at: this.time, direction, blast }
    const b = panel.bounds
    this.walls = this.walls.filter((w) => w !== b)
    this.playerCover = this.playerCover.filter((w) => w !== b)
    if (this.support === b) this.support = null
    if (this.launch === b) this.launch = null
    this.sound('crush', at)
  }
  private breakCover(center: Point, radius: number, overhead = false) {
    if (this.chapter === 2) {
      mallWindows.forEach(({ x, y, z, w, h }, i) => {
        if (this.brokenWindows.has(i)) return
        const side = Math.abs(x) === 9
        const bound = (v: number, c: number, w: number) => clamp(v, c - w / 2, c + w / 2)
        const near = point(side ? x : bound(center.x, x, w), bound(center.y, y, h), side ? bound(center.z, z, w) : z)
        // Test from the front of the frame so the solid backing doesn't
        // shadow the display or shatter a pane through a shop wall.
        if (side ? Math.abs(center.x) >= 9 : center.z <= z) return
        if (distance(near, center) < radius && this.canSee(center, near)) this.fracture(i, near, true)
      })
    }
    // Establish exposure before removing any collision bounds. A blast
    // from the side stops at the intact face even when that face fails.
    const exposed: [Barrier, Point, Point][] = []
    for (const panel of this.barriers) {
      if (panel.broken) continue
      const b = panel.bounds
      const nearest = point(clamp(center.x, b.x1, b.x2), clamp(center.y, 0, b.y2), clamp(center.z, b.z1, b.z2))
      if (distance(nearest, center) >= radius || (!overhead && !this.canSee(center, nearest))) continue
      const dx = (b.x1 + b.x2) * 0.5 - center.x,
        dz = (b.z1 + b.z2) * 0.5 - center.z
      const len = Math.max(0.01, Math.hypot(dx, dz))
      exposed.push([panel, nearest, point(dx / len, 0, dz / len)])
    }
    for (const [panel, nearest, direction] of exposed) this.collapseSection(panel, nearest, direction, true)
  }
  private strikeSurface(at: Point, normal: Point, fixture = -1) {
    if (this.paneHit(at, normal)) return
    const floor = at.y < 0.001
    const atFace = (b: Box) =>
      at.x >= b.x1 - 0.001 && at.x <= b.x2 + 0.001 && at.z >= b.z1 - 0.001 && at.z <= b.z2 + 0.001
    if (!floor) {
      const panel = this.barriers.find(({ bounds: b, broken }) => !broken && at.y <= b.y2 + 0.001 && atFace(b))
      if (panel) {
        panel.hits.push({ ...at })
        if (panel.hits.length >= barrierStrength) this.collapseSection(panel, at, point(-normal.x, 0, -normal.z))
        else this.sound('ceramic', at)
        this.events.push({ type: 'mark', at, normal, surface: 'tile', transient: true })
        return
      }
    }
    const boundary = Math.abs(at.x) >= this.area.halfWidth - 0.001 || Math.abs(at.z) >= this.area.halfLength - 0.001
    // Open-air maps use invisible limit planes. Never hang a scar in air.
    if (boundary && this.chapter >= 4) return
    const fresh = fixture >= 0 && !this.brokenLights.has(fixture)
    if (fresh) this.brokenLights.add(fixture)
    const wet = floor && ((this.chapter === 1 && at.x > 6.25) || this.chapter === 4 || this.chapter === 5)
    const ceramic = floor || (this.chapter === 1 && columns.some(atFace)) || (boundary && this.chapter <= 3)
    const surface = fresh ? 'glass' : wet ? 'puddle' : ceramic ? 'tile' : 'metal'
    // The bus and gate leave their original positions during play.
    const transient = this.chapter === 4 && !floor && (atFace(this.busBox) || atFace(this.gate))
    this.events.push({ type: 'mark', at, normal, surface, tube: fixture >= 0 ? fixture : undefined, transient })
    this.sound(fresh ? 'tube' : wet ? 'splash' : ceramic ? 'ceramic' : 'ricochet', at)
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
    const d = bearing(this.yaw + (this.sample() - 0.5) * spread, this.pitch + (this.sample() - 0.5) * spread)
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
    let shield = false
    let motor = 0
    let armMark: Point | undefined
    for (const e of this.targets) {
      let shell: number
      if (e.role && !this.range) {
        if (sphereHit(p, d, e, 1.15) >= t && distance(p, e) > 1.15) continue
        shell = specialistHull(p, d, e, this.time, this.reducedMotion)
        const limit = Math.min(shell, t)
        const left = armHit(p, d, e, -1, this.time, this.reducedMotion, limit)
        const right = armHit(p, d, e, 1, this.time, this.reducedMotion, left?.entry ?? limit)
        const arm = right ?? left
        if (arm) {
          t = arm.entry
          victim = e
          shield = false
          motor = arm.motor ? (right ? 1 : -1) : 0
          armMark = arm.bind
          continue
        }
      } else shell = sphereHit(p, d, e, e.radius)
      const field = e === this.boss && this.power < 2 ? fieldContact(p, d, e, this.bossPhase) : Infinity
      const hit = Math.min(shell, field)
      if (hit >= 0 && hit < t) {
        victim = e
        t = hit
        shield = field < shell
        motor = 0
        armMark = undefined
      }
      if (e === this.boss || e.role || this.range) continue
      for (const side of [-1, 1]) {
        const entry = rotorHit(p, d, e, side)
        if (entry < t) {
          t = entry
          victim = e
          shield = false
          motor = side
          armMark = undefined
        }
      }
    }
    let rack: Enemy | undefined
    for (const e of this.enemies) {
      if (!e.carrier) continue
      const hit = Math.max(0, sphereHit(p, d, mountedPod(e), 0.335))
      if (hit < t) {
        rack = e
        victim = undefined
        t = hit
      }
    }
    let disabled: BreachPod | undefined
    for (const pod of this.pods) {
      const hit = Math.max(0, sphereHit(p, d, pod, podRadius))
      if (hit < t) {
        disabled = pod
        rack = undefined
        victim = undefined
        t = hit
      }
    }
    let intercepted: Missile | undefined
    for (const rocket of this.missiles) {
      const hit = missileContact(p, d, rocket)
      if (hit < t) {
        intercepted = rocket
        disabled = undefined
        victim = undefined
        t = hit
      }
    }
    const target = this.range && rangeShot(p, d, t)
    const at = target?.at ?? offset(p, d, t)
    this.sound(sidearm ? 'pistol' : 'rifle')
    if (target) this.rangeHit(at, target.points)
    if (rack) {
      this.hits++
      rack.carrier = false
      rack.podLaunch = this.time
      rack.damage = 1
      this.breakLock(rack, 1.62)
      this.podReward(mountedPod(rack), 225, rack.yaw)
    }
    if (disabled) {
      this.hits++
      this.destroyPod(disabled, true)
    }
    if (intercepted) {
      this.missiles.splice(this.missiles.indexOf(intercepted), 1)
      intercepted.intercepted = true
      this.hits++
      this.interceptions++
      this.hit = this.pointsTime = 1
      this.critical = this.lethal = false
      this.points = 125
      this.score += this.points
      // Carry the last tangent through removal. Debris and its sound
      // start at the same point with the same velocity in metres/second.
      const axis = point(0, 0, 0)
      missileAt(intercepted, intercepted.progress, undefined, axis)
      const seconds = this.flightTime
      const interceptVelocity = point(axis.x / seconds, axis.y / seconds, axis.z / seconds)
      this.events.push({ type: 'burst', at, size: 2.1, airburst: true, interceptVelocity })
      this.events.push({ type: 'sound', name: 'blast', at, interceptVelocity })
    }
    if (victim) {
      this.hits++
      const tracked = victim !== this.boss && !this.range
      const optic = opticCenter(victim, p, tracked)
      const critical = !motor && !armMark && sphereHit(p, d, optic, victim === this.boss ? 0.85 : victim.radius * 0.38) < Infinity
      // Capture local damage before hurt() can remove the airframe. Its
      // last hit determines which plate breaks off first in the wreck.
      const delta = offset(at, victim, -1)
      const normal = offset(point(0, 0, 0), delta, 1 / Math.max(0.001, distance(at, victim)))
      const c = Math.cos(victim.yaw)
      const s = Math.sin(victim.yaw)
      const bank = victim.role ? specialistRoll(victim, this.time, this.reducedMotion) : 0
      const armDepth = armMark ? Math.max(0.001, Math.hypot(armMark.x, armMark.y, armMark.z)) : 0
      const localHit = armMark
        ? point(armMark.x / armDepth, armMark.y / armDepth, armMark.z / armDepth)
        : inHull(victim, normal, motor ? patrolRoll(victim) : bank)
      const lateral = localHit.x
      if (tracked && !critical) {
        const hits = (victim.shellHits ??= [])
        const mark = localHit
        // A grazing ray along a fan would smear a spherical mark across
        // the whole ring. Retain distance as well as direction in bind space.
        if (armMark) hits.push({ ...mark, motorDepth: armDepth })
        else if (motor) {
          const scale = victim.kind === 'heavy' ? heavyScale : 1
          hits.push({ ...mark, motorDepth: distance(at, victim) / scale })
        } else hits.push(mark)
        if (hits.length > 3) hits.shift()
      }
      const previous = victim.hp
      const warden = victim === this.boss
      if (warden) {
        const kind = shield ? 'shield' : !this.coreExposed ? 'shutter' : critical ? 'core' : 'hull'
        const local = localVector(victim, delta)
        this.wardenHits.push({ time: this.time, kind, local, before: previous })
        if (this.wardenHits.length > 6) this.wardenHits.shift()
      }
      if (motor) victim.motorDamage = (victim.motorDamage ?? 0) | (motor < 0 ? 1 : 2)
      const damage = sidearm ? (critical ? 145 : 63) : critical ? 95 : 38
      this.hurt(victim, damage, critical, p, warden || motor || armMark ? at : undefined, !!motor)
      // Record the entry normal while the target and the shot still share
      // this simulation tick. A shield deflection must not confirm damage.
      if (victim.hp < previous) {
        victim.impactSide = lateral
        if (tracked && critical && !victim.lensHit) {
          // Project the bullet onto the glass, in the same local axes as
          // the YXZ camera joint. This stays with the sensor when it moves.
          const front = offset(optic, victim, -1)
          const reach = distance(optic, victim)
          const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z
          const slope = dot(front, d)
          const u = Math.abs(slope) > 0.0001 ? dot(front, offset(optic, p, -1)) / slope : t
          const mark = offset(offset(p, d, u), optic, -1)
          const side = point(Math.cos(victim.yaw), 0, -Math.sin(victim.yaw))
          const pitch = victim.role ? 0 : patrolPitch(victim, p)
          const vertical = point(
            Math.sin(victim.yaw) * Math.sin(pitch),
            Math.cos(pitch),
            Math.cos(victim.yaw) * Math.sin(pitch),
          )
          const x = dot(mark, side),
            y = dot(mark, vertical)
          const radius = victim.role ? 0.196 : (0.172 * reach) / patrolLensDepth
          const scale = 1 / Math.max(radius, Math.hypot(x, y) / 0.78)
          victim.lensHit = {
            x: (Math.cos(bank) * x + Math.sin(bank) * y) * scale,
            y: (Math.cos(bank) * y - Math.sin(bank) * x) * scale,
          }
        }
        // A charged lens can be shorted before the weapon discharges.
        // A hit on the shell, or destroying the target, has no stun bonus.
        if (tracked && victim.target && critical && victim.hp > 0 && victim.charge > 0) {
          this.breakLock(victim, 0.88)
          this.interrupted = 0.84
          this.sound('short', at)
        } else if (tracked && victim.hp > 0 && victim.target && (victim.attacksBus || victim.attacksHostages)) {
          // A body hit draws the shot away from the evacuees. Give the new
          // target a full warning instead of transferring a nearly ripe hit.
          victim.attacksBus = victim.attacksHostages = false
          victim.target = { ...p }
          victim.charge = 0.001
          victim.flight = undefined
          this.diverted = 1.15
          this.divertedBy = victim.id
          this.sound('warn', victim)
        }
        this.events.push({ type: 'burst', at, size: 0.42, contact: { normal, critical, lethal: this.lethal } })
      } else {
        let n = normal
        if (shield) {
          const r = fieldRadii(this.bossPhase)
          const v = localVector(victim, delta)
          const x = v.x / (r.x * r.x), y = v.y / (r.y * r.y), z = v.z / (r.z * r.z)
          const length = Math.hypot(x, y, z)
          n = point((x * c + z * s) / length, y / length, (z * c - x * s) / length)
        }
        const reflected = offset(d, n, -2 * (d.x * n.x + d.y * n.y + d.z * n.z))
        this.events.push({ type: 'burst', at, size: 0.22, deflection: reflected })
      }
    }
    if (!victim && !rack && !intercepted && !disabled && t < maxRange) {
      const normal = target ? point(0, 0, 1) : fixture >= 0 ? point(0, -1, 0) : faceNormal(at, this.walls, this.area)
      if (!this.range && normal) {
        this.strikeSurface(at, normal, fixture)
      } else {
        if (normal) this.events.push({ type: 'mark', at, normal })
        this.events.push({ type: 'burst', at, size: 0.22 })
      }
    }
    // Hearing a shot can rotate the lens. Resolve contact against its pre-shot pose.
    if (this.chapter === 2) {
      this.alertNearby(p, this.parts.muzzle === 'suppressor' ? 6 : 27)
      if (victim && victim.hp > 0 && !victim.stun) {
        victim.search = { ...p }
        victim.searchUntil = this.time + 3.4
      }
    }
    const barrel = this.shotOrigin(d, at)
    this.events.push({ type: 'tracer', from: barrel, to: at, hostile: false })
    this.flash = stats.flash
    this.kick = Math.min(1, this.kick + (sidearm ? 0.95 : 0.6) * stats.recoil)
    const climb = (sidearm ? 0.032 : 0.012) * (1 - 0.47 * this.aim) * (1 - 0.24 * this.crouch) * stats.recoil
    this.pitch = clamp(this.pitch + climb, -1.45, 1.45)
    this.steady += climb * (sidearm ? 0.86 : 0.72)
    this.yaw += (this.sample() - 0.5) * 0.008 * stats.recoil
  }

  // Resolve contact once, when the blade crosses the reticle. A slash sweeps
  // a wide arc, while the longer thrust must be lined up more precisely.
  private cut() {
    const p = this.player,
      d = bearing(this.yaw, this.pitch)
    const stab = this.strike === 2,
      reach = stab ? 2.55 : 2.05
    const contacts: { target: Enemy | BreachPod | typeof bladeTarget; rank: number }[] = []
    for (const e of this.range ? [bladeTarget] : this.targets) {
      const r = distance(p, e)
      if (r - e.radius > reach || !this.canSee(p, e)) continue
      const dot = (e.x - p.x) * d.x + (e.y - p.y) * d.y + (e.z - p.z) * d.z
      if (dot <= 0 || dot < (r - e.radius * 0.22) * (stab ? 0.94 : 0.72)) continue
      contacts.push({ target: e, rank: r - e.radius + 2 * (r - dot) })
    }
    for (const pod of this.pods) {
      const r = distance(p, pod)
      if (r - podRadius > reach || !this.canSee(p, pod)) continue
      const dot = (pod.x - p.x) * d.x + (pod.y - p.y) * d.y + (pod.z - p.z) * d.z
      if (dot > 0 && dot >= (r - podRadius * 0.22) * (stab ? 0.94 : 0.72))
        contacts.push({ target: pod, rank: r - podRadius + 2 * (r - dot) })
    }
    if (contacts.length) {
      // Resolve the arc before removing any drones from the live enemy list.
      contacts.sort((a, b) => a.rank - b.rank)
      for (const { target } of contacts.slice(0, stab ? 1 : 2)) {
        if (this.chapter === 5 && !this.boss) break
        const at = 'kind' in target ? offset(target, d, -target.radius) : point(target.x, target.y, target.z)
        this.events.push({ type: 'burst', at, size: stab ? 0.59 : 0.34 })
        if ('fuse' in target) this.destroyPod(target, true)
        else if ('kind' in target) this.hurt(target, stab ? 360 : 145, false)
        else this.rangeHit(at, 0)
      }
      this.sound('cut', contacts[0].target)
      this.kick = stab ? 0.72 : 0.45
    } else {
      const hit = this.trace(p, d, reach)
      if (hit < reach) {
        const at = offset(p, d, hit)
        const normal = faceNormal(at, this.walls, this.area)
        if (normal && this.paneHit(at, normal, stab)) {
          this.kick = 0.28
          return
        }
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
        this.sound(this.weapon === 'knife' ? 'draw' : 'unholster')
      }
    } else this.ready = Math.min(1, this.ready + dt / 0.205)
  }
  private weapons(i: Controls, dt: number, vehicleSpeed = 0) {
    const returnAngle = this.steady * (1 - Math.exp(-dt * 8))
    this.pitch = clamp(this.pitch - returnAngle, -1.45, 1.45)
    this.steady -= returnAngle
    this.shotTimer = Math.max(0, this.shotTimer - dt)
    this.kick *= Math.exp(-dt * 13)
    this.flash = Math.max(0, this.flash - 20 * dt * this.stats.flash)
    this.hit = Math.max(0, this.hit - dt * 5)
    this.interrupted = Math.max(0, this.interrupted - dt)
    this.diverted = Math.max(0, this.diverted - dt)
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
      // Cross the same contact poses as the view models. Keep short clips
      // separate so a switch cancels future cues and a fast magazine
      // reaches the well earlier without pitching the audio up.
      const crossed = (pose: number) => prev < pose && this.reload >= pose
      if (crossed(!this.ammo ? 0.115 : 0.184)) this.sound('releaseMag')
      if (!this.ammo && crossed(0.115 + 0.446 / this.stats.reload)) this.sound('dropMag')
      if (crossed(0.602)) this.sound(pistol ? 'seatPistol' : 'seatRifle')
      if (!this.ammo && crossed(0.718)) this.sound(pistol ? 'slideClose' : 'rack')
      if (this.ammo && !pistol && crossed(0.687)) this.sound('tug')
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
      if (bounceGrenade(b, dt, this.walls, this.train, this.busBox, vehicleSpeed) > 1.2)
        this.sound('bounce', { ...b.p })
      if (b.life <= 0) {
        const links: Point[] = []
        let interrupted = false
        this.events.push({ type: 'burst', at: b.p, size: 2.4, emp: links })
        this.sound('pulse', b.p)
        this.sound('blast', b.p)
        for (const e of [...this.targets]) {
          const dist = distance(e, b.p)
          if (dist >= 11 || !this.canSee(b.p, e)) continue
          if (e !== this.boss) links.push(point(e.x, e.y, e.z))
          if (dist < 8) this.hurt(e, Math.max(80, 430 - dist * 46), false, b.p)
          // The outer induction pulse disables mobile sensors without
          // bypassing the Warden's relay shield or destroying hostages.
          if (e !== this.boss && e.hp > 0) {
            if (e.target) interrupted = true
            this.breakLock(e, 1.35)
          }
        }
        for (let j = this.pods.length - 1; j >= 0; j--) {
          const pod = this.pods[j]
          if (distance(pod, b.p) < 11 && this.canSee(b.p, pod)) {
            links.push(point(pod.x, pod.y, pod.z))
            this.destroyPod(pod, true)
          }
        }
        // A kill clears the previous cue. Show the result of the whole pulse.
        // Cover still shields actors from this blast. The opening is
        // available to the next projectile, regardless of target order.
        this.breakCover(b.p, 2.65)
        if (interrupted) this.interrupted = 0.84
        this.bombs.splice(this.bombs.indexOf(b), 1)
      }
    }
  }
  private breakLock(e: Enemy, duration: number) {
    // An EMP can catch an idle drone during its initial grace period.
    e.cooldown = e.target ? 0.65 : Math.max(0.65, e.cooldown)
    e.target = null
    e.attacksBus = e.attacksHostages = false
    e.charge = 0
    e.flight = undefined
    e.stun = Math.max(e.stun, duration)
  }

  // The drone releases a single independent payload. Check the entire
  // launch corridor, including the width of its folded claws. Never send
  // a projectile through the bus to reach the window on the other side.
  private podApproach(e: Enemy, bus: boolean) {
    const side = e.x < 0 ? -1 : 1
    const to = bus
      ? point(side * 1.96, 1.93, this.busZ + clamp((e.z - this.busZ) * 0.2, -2.58, 2.58))
      : point(side * 0.94, 1.85, e.z < 0 ? -1.25 : 1.25)
    const from = mountedPod(e, Math.atan2(to.x - e.x, to.z - e.z))
    const length = distance(from, to)
    if (length < 0.95) return
    const d = point((to.x - from.x) / length, (to.y - from.y) / length, (to.z - from.z) / length)
    for (const b of this.walls) {
      const padding = podRadius
      if (b.y2 + padding < Math.min(from.y, to.y)) continue
      if (hitBox(from, d, {
        x1: b.x1 - padding, y1: b.y1 - padding, z1: b.z1 - padding,
        x2: b.x2 + padding, y2: b.y2 + padding, z2: b.z2 + padding,
      }) < length) return
    }
    return to
  }
  private releasePod(e: Enemy, target: Point) {
    const from = mountedPod(e, e.yaw)
    const pod: BreachPod = {
      ...from, from, to: { ...target }, id: e.id, source: e.id,
      aim: e.attacksBus ? 'bus' : 'crew',
      flight: clamp(distance(from, target) / 10, 0.85, 2.1),
      fuse: 3.6 * this.config.delay, age: 0,
    }
    this.pods.push(pod)
    this.sound('podLaunch', from)
    e.carrier = false
    e.podLaunch = this.time
    e.target = null
    e.charge = 0
    e.attacksHostages = e.attacksBus = false
    e.flash = 0.7
    // Leave one uninterrupted defusal window before this carrier can lock again.
    e.cooldown = pod.flight + pod.fuse
  }
  private podReward(at: Point, points: number, yaw: number) {
    this.events.push({
      type: 'burst', at, size: 0.68, airburst: true,
      pod: { yaw, released: points === 125, safe: true },
    })
    this.sound('podBreak', at)
    this.disarmed++
    this.hit = this.pointsTime = 1
    this.critical = this.lethal = false
    this.podResult = 1.1
    this.points = points
    this.score += this.points
  }
  private destroyPod(pod: BreachPod, prevented: boolean) {
    this.pods.splice(this.pods.indexOf(pod), 1)
    const at = point(pod.x, pod.y, pod.z)
    const flying = pod.age < pod.flight
    const yaw = flying
      ? Math.atan2(pod.to.x - pod.from.x, pod.to.z - pod.from.z)
      : Math.atan2(-pod.to.x, pod.aim === 'bus' ? 0 : -pod.to.z)
    if (prevented) return this.podReward(at, flying ? 200 : 125, yaw)
    this.events.push({ type: 'burst', at, size: 2.7, airburst: true, pod: { yaw, released: true, safe: false } })
    this.sound('podBlast', at)
    this.podResult = -1.25
    if (pod.aim === 'bus') this.damageCoach(at, 18, true)
    else this.hostageHP = Math.max(0, this.hostageHP - 20 * this.config.damage)
    this.podLoss = (pod.aim === 'bus' ? this.busHP : this.hostageHP) === 0
  }
  private tickPods(dt: number) {
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const pod = this.pods[i]
      const previous = pod.age
      pod.age += dt
      // Smooth acceleration and magnetic braking as the clamps extend.
      if (pod.age < pod.flight) {
        const u = pod.age / pod.flight
        const t = u * (1.18 + 0.64 * u - 0.82 * u * u)
        pod.x = pod.from.x + (pod.to.x - pod.from.x) * t
        pod.y = pod.from.y + (pod.to.y - pod.from.y) * t
        pod.z = pod.from.z + (pod.to.z - pod.from.z) * t
        continue
      }
      if (previous < pod.flight) {
        Object.assign(pod, pod.to)
        this.sound('podClamp', pod.to)
      }
      if (podRemaining(pod) <= 1e-8) {
        this.destroyPod(pod, false)
        continue
      }
      for (const beat of podBeats) {
        const stamp = pod.flight + pod.fuse * beat
        if (previous < stamp && pod.age >= stamp) this.sound('podTick', { ...pod })
      }
    }
  }

  // A lower charge on a scout can still reach the bus first.
  windup(e: Enemy, crew = e.attacksHostages, bus = e.attacksBus) {
    if (e.carrier && (crew || bus)) return 1.62 * this.config.delay
    const seconds = crew
      ? 2.25
      : e.role === 'sniper'
        ? 1.65
        : e.role === 'interceptor'
          ? 1.13
          : e.kind === 'heavy'
            ? 1.2
            : 0.85
    return seconds * this.config.delay
  }

  // Stagger impacts, not the start of the lasers. A sniper and a scout
  // can acquire together because their firing cycles are different.
  // Holding a drone in flight here never changes an existing telegraph.
  private clearToLock(e: Enemy, target: 'crew' | 'bus' | 'player') {
    const eta = this.windup(e, target === 'crew', target === 'bus')
    const gap = 0.29 * this.config.delay
    const hallPlayer = this.chapter === 3 && target === 'player'
    for (const pod of this.pods) {
      // Leave the runner time to reach a clamped claw after dodging.
      if (hallPlayer && e.role === 'sniper' && podRemaining(pod) < eta + 1.2) return false
      if (pod.aim === target && Math.abs(podRemaining(pod) - eta) < gap) return false
    }
    for (const other of this.enemies) {
      if (!other.target || other.stun > 0) continue
      const aim = other.attacksBus ? 'bus' : other.attacksHostages ? 'crew' : 'player'
      // A blue sniper and a diver take turns. Both need a clear warning
      // even when their impacts would be staggered.
      if (hallPlayer && aim === target && (e.role === 'sniper' || other.role === 'sniper')) return false
      if (aim === target && Math.abs((1 - other.charge) * this.windup(other) - eta) < gap) return false
    }
    if (target === 'player' && this.boss) {
      if (this.boss.target && Math.abs((1 - this.boss.charge) * this.barrageTime - eta) < gap) return false
      if (Math.abs(this.surgeETA - eta) < gap) return false
      for (const rocket of this.missiles) {
        if (Math.abs((1 - rocket.progress) * this.flightTime - eta) < gap) return false
      }
    }
    return true
  }

  // Feed the warning and actual hit test from one decision. A commitment
  // is to the old position, and stepping behind cover cancels the warning.
  threatensPlayer(e: Enemy) {
    if (!e.target || e.stun > 0 || e.attacksHostages || e.attacksBus) return false
    const radius = e.role === 'sniper' ? 0.62 : e.kind === 'heavy' || e.role === 'interceptor' ? 1.25 : 0.86
    return distance(this.player, e.target) < radius && this.canSee(e, this.player)
  }
  private alertNearby(source: Point, radius: number) {
    for (const e of this.enemies) {
      if (e.stun || e.target) continue
      const d = distance(source, e)
      if (d > radius || (d > radius * 0.48 && !this.canSee(e, source))) continue
      e.search = { ...source }
      e.searchUntil = this.time + 3.4
      e.nextPlan = 0
    }
  }
  // The flight path is independent of the sensor. Turn along the shorter
  // arc while braking, and only begin a warning once the lens is aligned.
  private turnHallDrone(e: Enemy, yaw: number, dt: number) {
    const delta = yaw - e.yaw
    const arc = Math.atan2(Math.sin(delta), Math.cos(delta))
    const step = 5 * dt
    if (Math.abs(arc) > step) {
      e.yaw += Math.sign(arc) * step
      return false
    }
    e.yaw = yaw
    return true
  }
  // In the second and third waves the sniper covers one breach attempt.
  // Breaking the carrier’s lock early or staying behind a column denies
  // that shot. The usual player lock still commits to a fixed point.
  private coversLaunch(e: Enemy) {
    if (e.coveredLaunch || this.wave < 2) return false
    const launching =
      this.pods.length > 0 || this.enemies.some((other) => other.carrier && other.attacksHostages && other.target)
    return launching && this.canSee(e, this.player) && this.clearToLock(e, 'player')
  }
  private drones(dt: number) {
    for (const e of this.enemies) {
      const p = this.player,
        dist = distance(e, p),
        heavy = e.kind === 'heavy',
        interceptor = e.role === 'interceptor',
        sniper = e.role === 'sniper'
      const dark = this.chapter === 2 && !this.flashlight
      const searching = this.chapter === 2 && ((dark && dist >= 8) || !this.canSee(e, p))
      if (this.chapter === 2 && !searching && !e.stun) {
        if (!e.search) e.search = { ...p }
        else Object.assign(e.search, p)
        e.searchUntil = this.time + 2.7
      }
      if (searching && this.time >= (e.searchUntil ?? 0)) e.search = undefined
      // An ambush is called to the alarm at the junction. Once a drone
      // loses the technician it can still find that fixed meeting point.
      const pursuit = searching ? (e.search ?? (this.holdForDrones ? this.evacPosition : undefined)) : p
      const bearingTo = e.target ?? pursuit
      const yaw = bearingTo ? Math.atan2(bearingTo.x - e.x, bearingTo.z - e.z) : e.yaw + 0.77 * dt
      const gunship = this.chapter === 3 && this.freedom === 1 && !interceptor && !e.target && !e.stun
      if (!gunship || !e.flight) e.yaw = yaw
      e.damage = Math.max(0, e.damage - dt * 7)
      e.flash = Math.max(0, e.flash - dt * 12)
      const t = this.time + e.id * 4
      if (!e.role) {
        const vx = e.flight?.x ?? 0
        const vz = e.flight?.z ?? 0
        const across = e.stun || e.target ? 0 : vx * Math.cos(e.yaw) - vz * Math.sin(e.yaw)
        const drift = 0.053 * Math.sin(this.time * 2.1 + e.id) * (1 - e.charge)
        e.bank = ease(e.bank ?? 0, drift + clamp(-across * 0.087, -0.28, 0.28), 8, dt)
      }
      if (this.chapter !== 2 && e.stun > 0) {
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
          this.sound('short', e)
        }
        if (e.stun > 0) {
          e.stun = Math.max(0, e.stun - dt)
          continue
        }
      }
      if (!e.target) {
        // Losing thrust reduces powered movement, never the separation
        // impulse or a committed attack. Repeated hits cannot stack drag.
        const thrust = !e.motorDamage ? 1 : e.motorDamage === 3 ? 0.51 : 0.74
        if (e.track) {
          e.z = clamp(e.z + clamp(p.z - e.z + Math.sin(t) * 10, -3.4, 3.4) * thrust * dt, -41, 41)
        } else {
          // A sniper only holds its perch while it has a sightline. Without
          // one it advances, instead of backing away behind the same column.
          const visible = !!pursuit && this.canSee(e, pursuit)
          const perched = sniper && visible && !searching
          const speed = (interceptor ? 6.1 : heavy ? 2.5 : 3.9) * thrust
          const hold = interceptor ? 5 : perched ? 17 : heavy ? 9 : 10
          const s = searching
            ? pursuit
              ? clamp(distance(e, pursuit) - 1.7) * speed * 0.84
              : 0
            : clamp((dist - hold) / 5, -0.75, 1) * speed
          const strafe = searching
            ? 0
            : perched && e.sidestep && e.cooldown > 1.7
              ? e.sidestep * speed * 0.83
              : interceptor
                ? Math.sin(t * 3.35) * 4.7 * thrust
                : Math.sin(t * 1.25) * speed * (perched ? 0.12 : 0.5)
          let vx = Math.sin(yaw) * s + Math.cos(yaw) * strafe
          let vz = Math.cos(yaw) * s - Math.sin(yaw) * strafe
          if (visible || !pursuit) e.turn = undefined
          else if (this.time >= (e.nextPlan ?? 0)) {
            e.turn = flank(e, pursuit, this.airCover, this.area)
            e.nextPlan = this.time + 0.29 + 0.021 * (e.id % 5)
          }
          if (e.turn) {
            const dx = e.turn.x - e.x,
              dz = e.turn.z - e.z
            const d = Math.hypot(dx, dz)
            if (d < 0.44) e.nextPlan = 0
            const scale = speed / Math.max(d, 0.63)
            vx = dx * scale
            vz = dz * scale
          }
          // Separate free flyers. A drone that has already telegraphed a
          // shot stays where the player saw it commit to that attack.
          for (const other of this.enemies) {
            if (e === other || other.track) continue
            const dx = e.x - other.x,
              dz = e.z - other.z
            const span = 1.46 * (other.radius + e.radius)
            const d2 = dx * dx + dz * dz
            if (d2 >= span * span) continue
            const d = Math.sqrt(d2)
            const repel = 5.2 * (1 - d / span)
            vx += d < 0.001 ? (e.id > other.id ? repel : -repel) : (dx / d) * repel
            if (d > 0.001) vz += (dz / d) * repel
          }
          const flight = (e.flight ??= { x: 0, z: 0 })
          const brake =
            e.cooldown > 0 && e.cooldown < 0.44 && dist < 26 && visible ? 0.17 + 0.83 * (e.cooldown / 0.44) : 1
          const response = heavy ? 4 : interceptor ? 12 : 7.8
          vx = flight.x = ease(flight.x, vx * brake, response, dt)
          vz = flight.z = ease(flight.z, vz * brake, response, dt)
          slide(e, vx * dt, vz * dt, e.radius, 0, this.airCover, this.area)
        }
        const altitude = sniper
          ? 2.98 + 0.16 * Math.sin(t)
          : interceptor
            ? 2.2 + 0.24 * Math.sin(3.35 * t)
            : 2.45 + 0.43 * Math.sin(1.7 * t) + (heavy ? 0.27 : 0)
        e.y = ease(e.y, e.carrier ? 3.19 + 0.12 * Math.sin(t) : altitude, 5, dt)
        e.cooldown -= dt
        if (gunship) {
          const braking = e.cooldown < 0.44
          const screen = braking && sniper && dist < 38 && this.coversLaunch(e)
          if (braking && !screen) {
            const crew = e.carrier ? this.podApproach(e, false) : point(((e.id % 3) - 1) * 0.72, 1.26, 0)
            if (crew && this.canSee(e, crew)) {
              const ready = this.turnHallDrone(e, Math.atan2(crew.x - e.x, crew.z - e.z), dt)
              if (!ready || e.cooldown > 0 || !this.clearToLock(e, 'crew')) continue
              e.target = crew
              e.charge = 0.001
              e.attacksHostages = true
              this.sound('warn', e)
              continue
            }
          }
          if (!this.turnHallDrone(e, yaw, dt)) continue
          if (screen && e.cooldown <= 0) e.coveredLaunch = true
        }
        if (this.chapter === 4 && e.id % 2 === 0 && e.cooldown <= 0 && Math.abs(e.z - this.busZ) < 24) {
          const target = e.carrier ? this.podApproach(e, true) : this.coachTarget(e)
          if (target && this.canSee(e, target)) {
            if (!this.clearToLock(e, 'bus')) continue
            e.target = target
            e.charge = 0.001
            e.attacksBus = true
            this.sound('warn', e)
            continue
          }
        }
        const range = interceptor ? 6.75 : this.chapter === 2 && !this.flashlight ? 8 : sniper ? 38 : 26
        if (e.cooldown <= 0 && dist < range && this.canSee(e, p) && this.clearToLock(e, 'player')) {
          e.attacksHostages = false
          e.attacksBus = false
          e.target = { ...p }
          e.flight = undefined
          e.charge = 0.001
          if (dist < 14 || sniper) this.sound('warn', e)
        }
      } else {
        e.charge += dt / this.windup(e)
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
          if (e.carrier && protectedTarget) {
            this.releasePod(e, target)
            continue
          }
          const hit = this.threatensPlayer(e) && (!interceptor || distance(p, e) < 2.45)
          const dist = Math.max(distance(e, target), 0.001)
          const dir = point((target.x - e.x) / dist, (target.y - e.y) / dist, (target.z - e.z) / dist)
          const to = hit
            ? { ...p }
            : protectedTarget
              ? target
              : offset(e, dir, this.trace(e, dir, interceptor ? 2.45 : maxRange))
          this.events.push({ type: 'tracer', from: { ...e }, to, hostile: true })
          this.sound('laser', e)
          if (hit) this.damagePlayer(sniper ? 28 : interceptor ? 19 : heavy ? 21 : 12, e, e.role ?? e.kind)
          else {
            if (protectedTarget && e.attacksHostages)
              this.hostageHP = Math.max(0, this.hostageHP - (heavy ? 12 : sniper ? 10 : 7) * this.config.damage)
            if (protectedTarget && e.attacksBus) this.damageCoach(to, heavy ? 6 : 4, false)
            // Project the listener onto the *clipped* shot. No flyby if
            // the solid it hit was in front of the listener.
            if (!interceptor) {
              const along = (p.x - e.x) * dir.x + (p.y - e.y) * dir.y + (p.z - e.z) * dir.z
              if (along > 0 && along < distance(e, to)) {
                const pass = offset(e, dir, along)
                if (distance(p, pass) < 2.15) this.sound('flyby', pass)
              }
            }
            const normal = protectedTarget ? undefined : faceNormal(to, this.walls, this.area)
            if (normal) this.strikeSurface(to, normal)
            else this.events.push({ type: 'burst', at: to, size: 0.35 })
          }
          e.target = null
          e.charge = 0
          e.flash = 1
          if (sniper && !e.track) {
            // Break the sightline after firing and favour the clearer side.
            // Evaluate the actual path round the nearest wall before banking.
            const room = (side: number) => {
              const x = Math.cos(yaw) * side,
                z = -Math.sin(yaw) * side
              const probe = { x: e.x + x * 4, y: e.y, z: e.z + z * 4 }
              return this.trace(e, point(x, 0, z), 4) + (this.canSee(probe, p) ? 1 : 0)
            }
            const left = room(-1),
              right = room(1)
            e.sidestep = left === right ? -(e.sidestep ?? 1) : left > right ? -1 : 1
          }
          e.cooldown = ((sniper ? 3.15 : 1.65) + this.sample() * 1.1) * this.config.delay
        }
      }
    }
  }
  canSee(a: Point, b: Point) {
    const dist = distance(a, b)
    if (dist < 0.01) return true
    return this.trace(a, point((b.x - a.x) / dist, (b.y - a.y) / dist, (b.z - a.z) / dist), dist) >= dist - 0.01
  }
  // Reticle brackets must not promise a shot through the carrier, a
  // shield, a crossing escort or a fallen slab. Test the centre sightline.
  missileVisible(centre: Point) {
    const p = this.player
    const dist = distance(centre, p)
    if (dist < 0.01) return false
    const d = point((centre.x - p.x) / dist, (centre.y - p.y) / dist, (centre.z - p.z) / dist)
    if (this.trace(p, d, dist) < dist) return false
    if (this.boss && this.power < 2 && fieldContact(p, d, this.boss, this.bossPhase) < dist) return false
    for (const e of this.targets) {
      if (e.role) {
        if (specialistHull(p, d, e, this.time, this.reducedMotion) < dist) return false
        if (armHit(p, d, e, -1, this.time, this.reducedMotion, dist)) return false
        if (armHit(p, d, e, 1, this.time, this.reducedMotion, dist)) return false
      } else {
        const t = sphereHit(p, d, e, e.radius)
        if (t >= 0 && t < dist) return false
      }
    }
    return true
  }
  tick(i: Controls, dt: number) {
    if (this.status !== 'playing') return
    this.time += dt
    if (this.podResult) this.podResult = Math.sign(this.podResult) * Math.max(0, Math.abs(this.podResult) - dt)
    this.checkpointFlash = Math.max(0, this.checkpointFlash - dt)
    this.noticeTime = Math.max(0, this.noticeTime - dt)
    this.pointsTime = Math.max(0, this.pointsTime - dt)
    if (this.transforming) {
      this.transform(dt)
      i.secondTap = false
      i.landingBuffer = 0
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
    i.press = i.thrust = i.light = i.interact = i.grenade = i.reload = false
    i.jump = i.secondTap && this.boots && !i.crouch && !this.grounded
    i.secondTap = false
  }
  // A charge belongs to the current flight. Only touching a real surface
  // restores it. Walking off a ledge also allows one recovery boost.
  private vertical(i: Controls, dt: number) {
    // Carry a late press across a landing only after the aerial impulse
    // has been used. A ledge fall still gets its immediate recovery boost.
    if (i.crouch) i.landingBuffer = 0
    else if (i.jump && this.boosted && this.velocity < 0) i.landingBuffer = 0.09
    const jump = i.jump && !i.crouch
    if (this.grounded && (jump || i.landingBuffer > 0)) {
      i.landingBuffer = 0
      this.jumpedAt = this.time - dt
      this.velocity = 4.4
      this.launch = this.support
      this.support = null
    } else if (jump && this.boots && !this.boosted) {
      this.boosted = true
      this.boostAt = this.time - dt
      // Keep half the remaining upward kinetic energy. A rapid double tap
      // clears the wave at the first cue, but waiting until the apex still
      // buys the most height. Falling never contributes upward energy.
      this.velocity = Math.sqrt(7 * 7 + 0.5 * Math.max(0, this.velocity) ** 2)
      this.sound('boost')
    }
    i.landingBuffer = Math.max(0, i.landingBuffer - dt)
    const airborne = !this.grounded
    this.velocity -= dt * gravity
    const previous = this.height
    this.height += this.velocity * dt
    if (this.velocity > 0) return
    this.support = this.floorBelow(previous, this.height)
    const floor = this.support?.y2 ?? 0
    if (this.height <= floor) {
      if (airborne) {
        this.landedAt = this.time
        this.landingSpeed = -this.velocity
        this.landingStep = this.support ? this.steps.indexOf(this.support) : -1
      }
      if (this.boosted || this.velocity < -6) {
        this.sound('step')
        // The landing supplies this footfall, even if a stride threshold
        // was crossed in the air. Don't double the contact on this tick.
        this.nextStep = this.foot + Math.PI
      }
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
    if (this.chapter === 4) this.lowerGate()
    this.vertical(i, dt)
    this.strideWeight = ease(this.strideWeight, this.grounded ? 1 : 0, 21, dt)
    this.foot += dt * amount * speed * 2.4 * this.strideWeight
    if (this.foot > this.nextStep && this.grounded && !this.slideTime) {
      this.sound('step')
      if (this.chapter === 2 && sprint) this.alertNearby(this.player, 14)
      this.nextStep = this.foot + Math.PI
    }
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw)
    const dx = (c * i.right + s * i.forward) * scale + s * lunge
    const dz = (s * i.right - c * i.forward) * scale - c * lunge
    slide(this.player, dx, dz, 0.33, this.height, this.playerCover, this.area)
    this.travelX = dt > 0 ? dx / dt : 0
    this.travelZ = dt > 0 ? dz / dt : 0
    this.player.y = 1.64 + this.height - this.crouch * 0.64 + 0.024 * Math.sin(this.foot * 2) * this.move * this.strideWeight
    if (i.light && this.chapter === 2) {
      this.flashlight = !this.flashlight
      this.sound('click')
    }
    if (i.interact) this.interact()
    if (this.status === 'playing') {
      const previousTrain = this.train
      const previousBusZ = this.busZ
      this.mission(dt)
      const dz = this.train ? Math.max(0, this.train - previousTrain) * 115 : this.busZ - previousBusZ
      this.weapons(i, dt, dt > 0 ? dz / dt : 0)
      if (this.pods.length) this.tickPods(dt)
      if (!this.transforming) this.drones(dt)
      if (this.diverted && !this.enemies.some((e) => e.id === this.divertedBy && this.threatensPlayer(e)))
        this.diverted = 0
      if (this.hp <= 0 || this.busHP <= 0 || this.hostageHP <= 0) {
        this.status = 'lost'
        this.sound('lost')
      }
    }
  }
}

// A fresh chapter owns its own slot. Keep this outside the simulation so
// the snapshot cannot recursively contain its own previous snapshots.
export class Checkpoints {
  private saved?: Mission
  capture(m: Mission) {
    if (
      typeof structuredClone !== 'function' ||
      m.status !== 'playing' ||
      m.transforming ||
      !m.grounded ||
      m.toss ||
      m.bombs.length ||
      m.pods.length ||
      !m.landmark ||
      m.landmark <= (this.saved?.landmark ?? 0)
    )
      return
    this.saved = m.checkpointCopy()
    m.checkpointFlash = 2.1
  }
  get available() {
    return !!this.saved
  }
  restore(chapter: Chapter, difficulty: Difficulty) {
    const match = this.saved
    return match && match.chapter === chapter && match.difficulty === difficulty ? match.checkpointCopy() : undefined
  }
}

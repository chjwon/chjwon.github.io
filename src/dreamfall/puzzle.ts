import { groupOf, variantOf } from './levels'
import { mazes } from './mazes'

// Coordinates on the inner surfaces of a square passage. The direction of
// travel (s) stays parallel to the hinge even when the local down axis changes.
export const faces = ['D', 'R', 'U', 'L'] as const
export type Face = (typeof faces)[number]
export const adjacent = (face: Face, dir: number) => faces[(faces.indexOf(face) + dir + 4) % 4]
export interface Pose {
  face: Face
  s: number
  u: number
  yaw: number
  pitch: number
}
export interface State extends Pose {
  marks: number
  street?: Pose
  level: number
  v: number
  stage: number
  layer: number
  part: number
  dial: number
  second: number
  bridge: number
  x: number
  y: number
  lift: number
  riding: boolean
  done: boolean
}
export type Event = 'turn' | 'connect' | 'step' | 'enter' | 'wake' | 'blocked' | 'undo' | 'cancel' | 'clear'
export type Station = 'wheel' | 'card' | 'stamp' | 'fixed' | 'lift'
export interface Point {
  face: Face
  s: number
}
export interface Fixture extends Point {
  type: Station
}
export interface Edge extends Point {
  dir: number
  back: boolean
}
export type Path = { face: Face; start: number; end: number; x: number; y: number; partition?: boolean }
export interface Space {
  paths: Path[]
  fixtures: Fixture[]
  edges: Edge[]
  exit: boolean
}
export const roadCodes = ['○○', '△△', '△○', '○△']
export const board = ['.....####', '.........', '..##.....', '.........', '...#*#...']
export const boards = [
  board,
  ['...#.....', '#..#....#', '..##.....', '.....#...', '...#*#...'],
  ['.........', '#......#.', '......#..', '...#.....', '...#*#...'],
  ['....#....', '......##.', '.....#...', '#.....#..', '...#*#...'],
  ['...#.#...', '#....#.##', '..##...##', '..#.....#', '...#*#...'],
]
export const directions: Record<Face, [number, number]> = { D: [0, 1], R: [1, 0], U: [0, -1], L: [-1, 0] }

export function slide(x: number, y: number, face: Face, board = boards[0]) {
  const [dx, dy] = directions[face]
  while (board[y + dy]?.[x + dx] && board[y + dy][x + dx] !== '#') {
    x += dx
    y += dy
  }
  return { x, y }
}

// Search from the actual position so requesting a hint after a detour is safe.
export function route(x: number, y: number, board = boards[0]) {
  const queue = [{ x, y, moves: '' }]
  const seen = new Set<number>()
  for (const p of queue) {
    if (board[p.y][p.x] === '*') return p.moves
    const id = p.x + p.y * 9
    if (seen.has(id)) continue
    seen.add(id)
    for (const f of faces) queue.push({ ...slide(p.x, p.y, f, board), moves: p.moves + f })
  }
  return ''
}
const spawn = (s = 0): Pose => ({ face: 'D', s, u: 0, yaw: 0, pitch: 0 })
export function initial(level: number): State {
  const stage = groupOf(level),
    v = variantOf(level)
  return {
    ...spawn(stage === 9 ? 2 : 0),
    stage,
    marks: 0,
    level,
    v,
    layer: 0,
    part: stage === 6 && v > 0 ? 1 : 0,
    dial: 0,
    second: stage === 2 ? 0 : 2,
    bridge: stage === 9 ? (v === 0 || v % 2 ? 1 : -1) : 0,
    x: 0,
    y: 4,
    lift: 0,
    riding: false,
    done: false,
  }
}

export const isDream = (p: State) => p.layer > 0
// Coordinates are distances along the street. Gaps split a surface into islands.
// A link's last number is the number of mechanisms needed to open that crossing.
type Street = {
  spans: [Face, number, number, boolean?][]
  links: [Face, Face, number, number?][]
  marks: Point[]
  devices: Point[]
  gate: number
}
const at = (face: Face, s: number): Point => ({ face, s })
const streets: Street[] = [
  // 01. The direct route reaches the door, but misses both stamps.
  {
    spans: [
      ['D', -2, 5],
      ['L', 2, 11],
      ['R', 2, 21],
      ['U', 8, 17],
      ['D', 18, 26],
    ],
    links: [
      ['D', 'R', 3.5],
      ['D', 'L', 3.5],
      ['L', 'U', 9.5],
      ['U', 'R', 15.5],
      ['R', 'D', 19.5],
    ],
    marks: [at('L', 6.5), at('U', 12.5)],
    devices: [],
    gate: 25,
  },
  // 02. Two independent forks either side of the ceiling.
  {
    spans: [
      ['D', -2, 5],
      ['L', 2, 10],
      ['R', 2, 10],
      ['U', 7, 17],
      ['R', 14, 22],
      ['L', 14, 22],
      ['D', 19, 26],
    ],
    links: [
      ['D', 'R', 3.5],
      ['D', 'L', 3.5],
      ['R', 'U', 8.5],
      ['L', 'U', 8.5],
      ['U', 'L', 15.5],
      ['U', 'R', 15.5],
      ['L', 'D', 20.5],
      ['R', 'D', 20.5],
    ],
    marks: [at('R', 6), at('L', 18)],
    devices: [],
    gate: 25,
  },
  ...mazes.map(readMaze),
]

// The lift has its own approach before the maze. In all other chapters
// the first floor strip extends backwards to the spawn point.
function readMaze(plan: string[], index: number): Street {
  const stage = groupOf(index + 3)
  const start = stage === 7 ? 23 : stage === 9 ? 6 : -2
  const distance = (i: number) => start + 6 + i * 2.5
  const gate = distance(plan[0].length - 1) + 6
  const street: Street = { spans: [], links: [], marks: [], devices: [], gate }
  faces.forEach((face, row) => {
    const lane = plan[2 * row]
    const crossings = plan[2 * row + 1]
    for (const match of lane.matchAll(/[^.]+/g)) {
      const i = match.index!
      const j = i + match[0].length - 1
      street.spans.push([
        face,
        face === 'D' && i === 0 ? start : distance(i) - 1.7,
        face === 'D' && j === lane.length - 1 ? gate + 1 : distance(j) + 1.7,
        // Mark broken strips that resume beyond a gap with a physical partition.
        j < lane.length - 1 && lane.slice(j + 1).includes('-'),
      ])
    }
    for (let i = 0; i < lane.length; i += 2) {
      const s = distance(i)
      if (lane[i] === '*') street.marks.push(at(face, s))
      if (Number(lane[i])) street.devices[Number(lane[i]) - 1] = at(face, s)
      if (crossings[i] !== '.') street.links.push([face, adjacent(face, 1), s, Number(crossings[i]) || 0])
    }
  })
  return street
}
export const gateS = (p: State) => streets[p.level - 1].gate
export function checkpoints(p: State): Point[] {
  return isDream(p) ? [] : streets[p.level - 1].marks
}
export const markCount = (p: State) => checkpoints(p).filter((_, i) => p.marks & (1 << i)).length

// The first console on these streets is a short, closed practice bay.
// Its rail and the first crossing share the same latch, including after undo.
const practiceLevels = new Set([4, 7, 8, 11, 14, 18, 26])
export function practiceStation(p: State) {
  return !isDream(p) && p.part === 0 && practiceLevels.has(p.level)
}
export function streetPose(p: State): Pose {
  return p.street ?? pose(p)
}

// The map includes dormant stations and crossings, even from a nested dream.
export function atlas(p: State): Space {
  return citySpace({ ...p, ...streetPose(p), layer: 0 }, true)
}
export function order(p: State): string {
  const seq: Record<number, string[]> = {
    4: ['RU', 'LU', 'UR'],
    5: ['RR', 'LR', 'UL', 'RU'],
    7: ['RU', 'UL', 'LU'],
    8: ['RL', 'LR', 'UR', 'LU'],
    9: ['RU', 'LU', 'RUR', 'LUL', 'RULU'],
    10: ['L', 'U'],
  }
  return seq[p.stage]?.[p.v] || ''
}
// Roof junctions have reversible side tracks. R and L are relative to the
// city; up is reached via the left bridge, as in the stamp lessons.
type Roof = { x: number; y: number; links: Partial<Record<Face, number>> }
const sidings: [number, Face][][] = [
  [[0, 'L']],
  [
    [0, 'R'],
    [1, 'L'],
  ],
  [
    [0, 'L'],
    [1, 'R'],
    [2, 'L'],
  ],
  [
    [0, 'R'],
    [1, 'L'],
    [2, 'R'],
  ],
  [
    [0, 'L'],
    [1, 'R'],
    [2, 'R'],
    [3, 'L'],
  ],
]
export function roofPlan(p: State) {
  const nodes: Roof[] = [{ x: 0, y: 0, links: {} }]
  function connect(from: number, direction: Face) {
    const node = nodes[from]
    const [dx, dy] = directions[direction]
    node.links[direction] = nodes.length
    const links: Roof['links'] = {}
    if (direction !== 'U') links[adjacent(direction, 2)] = from
    nodes.push({ x: node.x + dx, y: node.y + dy, links })
  }
  const track = order(p)
  for (const [i, direction] of [...track].entries()) connect(i, direction as Face)
  for (const [from, direction] of sidings[p.v]) connect(from, direction)
  return { nodes, goal: track.length }
}

export function goalFace(p: State): Face | undefined {
  const track = order(p)
  if (p.stage === 9 && p.lift > track.length) return adjacent(sidings[p.v][p.lift - track.length - 1][1], 2)
  return track[p.stage === 9 ? p.lift : p.part] as Face | undefined
}
// After the coupled demonstration, each side has its own brass wheel.
export function splitControls(p: State) {
  return (p.stage === 3 && p.v > 0) || p.stage === 4 || (p.stage === 9 && p.v >= 2)
}
export const controlSide = (p: State) => (p.u < -0.6 ? -1 : p.u > 0.6 ? 1 : 0)
export function wheel(p: State) {
  const second = p.stage !== 9 && p.part > 0
  const goals: Record<number, number[][]> = {
    2: [
      [1, 2],
      [3, 1],
      [2, 3],
    ],
    3: [
      [3, 0],
      [2, 3],
      [1, 0],
      [3, 1],
    ],
    4: [[1], [0], [3]],
    9: [[2], [3], [1], [3], [2]],
  }
  const target = goals[p.stage]?.[p.v][p.stage <= 3 ? p.part : 0] ?? 0
  return { index: second ? p.second : p.dial, target, second }
}
export function offset(p: State, lift = p.lift) {
  const { nodes, goal } = roofPlan(p)
  return { x: (nodes[lift].x - nodes[goal].x) * 4.6, y: (nodes[goal].y - nodes[lift].y) * 3.6 }
}
export function space(p: State): Space {
  if (!isDream(p)) return citySpace(p, false)
  const paths: Path[] = [],
    fixtures: Fixture[] = [],
    edges: Edge[] = []
  const path = (face: Face, start: number, end: number, x = 0, y = 0) =>
    paths.push({ face, start, end, x, y })
  const edge = (face: Face, dir: number, s: number) => {
    edges.push({ face, s, dir, back: false }, { face: adjacent(face, dir), s, dir: -dir, back: true })
  }
  const station = (type: Station, s: number, face: Face = 'D') => fixtures.push({ type, s, face })
  const { stage, layer, v } = p
  // A stamp moves the missing section of floor in the postcard, never the city.
  const nested = layer === 1 && (stage === 8 || stage === 9)
  // Use a two-surface room to introduce the first postcard, stamp, lift
  // and sorter. The elbow's second leg adds the ceiling after one slide.
  const corner = (p.level === 11 || p.level === 23 || p.level === 26) && p.part === 0
  const elbow = p.level === 18 && p.part === 0
  const left = (!nested || p.bridge === -1) && !(stage === 5 && v === 0) && !corner && !elbow
  const right = !nested || p.bridge === 1
  path('D', 0, 11)
  if (left) {
    path('L', 0, 11)
    edge('D', -1, 5)
  }
  if (right) {
    path('R', 0, 11)
    edge('D', 1, 5)
  }
  if (layer !== 2 && (stage !== 5 || v >= 2) && !corner && !(elbow && p.x === 0)) {
    path('U', 0, 11)
    if (left) edge('L', -1, 5)
    if (right && !nested) edge('R', 1, 5)
  }
  if (nested) station('stamp', 5)
  return { paths, fixtures, edges, exit: false }
}

function citySpace(p: State, plan: boolean): Space {
  const street = streets[p.level - 1]
  const paths: Path[] = [],
    fixtures: Fixture[] = [],
    edges: Edge[] = []
  const { stage, lift, part } = p
  let x = 0,
    y = 0
  const floor = (start: number, end: number, dx = 0, dy = 0) =>
    paths.push({ face: 'D', start, end, x: dx, y: dy })
  if (stage === 7) {
    const [first, second] = [...order(p)].map((f) => directions[f as Face])
    const midX = first[0] * 6,
      midY = -first[1] * 3.6
    x = midX + second[0] * 6
    y = midY - second[1] * 3.6
    floor(-2, 6)
    floor(6, 10, lift >= 1 ? midX : 0, lift >= 1 ? midY : 0)
    floor(10, 14, midX, midY)
    if (lift === 2) floor(19, 23, x, y)
    else floor(14, 18, midX, midY)
    if (plan || lift === 0) fixtures.push({ ...at('D', 8), type: 'lift' })
    if (plan || (lift > 0 && part !== 2)) {
      // Learn to ride before introducing a second, remote control.
      if (p.v > 0) fixtures.push({ ...at('D', 11.55), type: 'fixed' })
      fixtures.push({ ...at('D', lift === 2 ? 21 : 16.2), type: 'lift' })
    }
  } else if (stage === 9) {
    const roof = offset(p)
    floor(-2, 6, roof.x, roof.y)
    if (plan || lift !== order(p).length) fixtures.push({ ...at('D', 3.8), type: 'lift' })
  }
  const landed = stage === 7 ? part === 2 : stage !== 9 || lift === order(p).length
  // The first sorting room alone has a separate elbow demonstration.
  const solved = stage === 6 && p.v > 0 ? part - 1 : part
  for (const [face, start, end, partition] of street.spans) paths.push({ face, start, end, x, y, partition })
  for (const [a, b, s, required = 0] of street.links) {
    if (!plan && (!landed || solved < required)) continue
    const dir = adjacent(a, 1) === b ? 1 : -1
    edges.push({ face: a, s, dir, back: false }, { face: b, s, dir: -dir, back: true })
  }
  street.devices.forEach((point, i) => {
    if (!plan && (!landed || i !== solved)) return
    const wheel = stage <= 3 || stage === 9 || (stage === 4 && i === 2)
    fixtures.push({ ...point, type: wheel ? 'wheel' : 'card' })
  })
  const exit = landed && solved >= street.devices.length && markCount(p) === street.marks.length
  // The address in the last chapter is itself a postcard. Only waking
  // from that card completes the delivery, walking past it never does.
  if (stage === 10 && (plan || exit)) fixtures.push({ ...at('D', street.gate - 2.8), type: 'card' })
  return { paths, fixtures, edges, exit }
}

export function pathAt(p: State, layout: Space = space(p)) {
  return layout.paths.find((a) => a.face === p.face && p.s >= a.start && p.s <= a.end)!
}
export function stationAt(p: State, layout: Space = space(p)) {
  return layout.fixtures.find(
    (f) =>
      f.face === p.face &&
      Math.abs(f.s - p.s) <= (f.type === 'lift' && p.stage === 7 ? 1.6 : 2.15) &&
      (practiceStation(p) ||
        (f.type === 'wheel' && splitControls(p)) ||
        Math.abs(p.u) < (f.type === 'stamp' ? 0.7 : 2.9)),
  )
}
const inRange = (p: State, e: Edge) => e.face === p.face && (isDream(p) || Math.abs(e.s - p.s) < 1.35)
export function atCrossing(p: State, layout: Space = space(p)) {
  return layout.edges.some((edge) => inRange(p, edge))
}
export function edgeAt(p: State, layout: Space = space(p)) {
  const side = p.u + Math.sin(p.yaw) * 1.65
  return layout.edges.find((e) => inRange(p, e) && side * e.dir > 0.68)
}
function pose(p: Pose): Pose {
  return { s: p.s, u: p.u, face: p.face, yaw: p.yaw, pitch: p.pitch }
}
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
export function move(p: State, right: number, forward: number, dt: number, layout: Space = space(p)) {
  const k = (Math.min(0.12, dt) * 4.95) / Math.max(1, Math.hypot(right, forward))
  const du = (Math.cos(p.yaw) * right + Math.sin(p.yaw) * forward) * k
  const ds = (Math.cos(p.yaw) * forward - Math.sin(p.yaw) * right) * k
  const here = pathAt(p, layout)
  // Adjacent decks can only be traversed when their height and offset match.
  const joined = (s: number) =>
    layout.paths.some(
      (q) => q.face === p.face && q.x === here.x && q.y === here.y && s >= q.start && s <= q.end,
    )
  p.s = clamp(
    p.s + ds,
    here.start + (joined(here.start - 0.1) ? -1 : 0.45),
    here.end - (joined(here.end + 0.1) ? -1 : 0.45),
  )
  let min = -3.46,
    max = 3.46
  if (p.layer === 1 && (p.stage === 8 || p.stage === 9)) {
    // The stamp and its movable footbridge share this short landing.
    p.s = clamp(p.s, 3.7, 6.8)
    if (p.face === 'D') {
      if (p.bridge !== -1) min = -0.62
      if (p.bridge !== 1) max = 0.62
    }
  }
  p.u = clamp(p.u + du, min, max)
  if (!isDream(p)) {
    if (practiceStation(p)) p.s = Math.min(p.s, layout.fixtures[0].s)
    checkpoints(p).forEach((m, i) => {
      if (m.face === p.face && Math.abs(p.s - m.s) < 0.78) p.marks |= 1 << i
    })
    if (p.face === 'D') {
      if (!layout.exit || p.stage === 10) p.s = Math.min(gateS(p) - 2, p.s)
      else if (p.s >= gateS(p) - 1 && Math.abs(p.u) < 2.4) p.done = true
    }
  }
}

export function forecast(p: State, face: Face = p.face): Partial<State> | null {
  const { stage, part, lift, layer } = p
  if (layer === 2) {
    if (face === 'R' || face === 'L') return { bridge: face === 'R' ? 1 : -1 }
    return null
  }
  switch (stage) {
    case 4:
    case 5:
      return face === goalFace(p) ? { part: part + 1 } : null

    case 6: {
      if (part === 0) {
        if (p.x === 0 && face === 'R') return { x: 1 }
        if (p.x === 1 && face === 'U') return { part: 1, x: 0 }
        if (p.x === 1 && face === 'L') return { x: 0 }
        return null
      }
      const board = boards[p.v]
      const next = slide(p.x, p.y, face, board)
      if (next.x === p.x && next.y === p.y) return null
      return { ...next, part: board[next.y][next.x] === '*' ? 2 : 1 }
    }
    case 7:
      if (lift === 0) return face === goalFace(p) ? { lift: 1, part: 1 } : null
      if (lift === 1 && face === goalFace(p)) return { lift: 2, part: p.riding ? 2 : 1 }
      if (lift === 2 && face === adjacent(goalFace(p)!, 2)) return { lift: 1 }
      return null
    case 8:
      return face === goalFace(p) ? { part: part + 1, bridge: 0 } : null
    case 9: {
      const next = roofPlan(p).nodes[lift].links[face]
      return next === undefined ? null : { lift: next }
    }
    case 10:
      return face === goalFace(p) ? { done: true } : null
  }
  return null
}

type Frame = { state: State; depth: number }
export class Puzzle {
  p: State
  private stack: Frame[] = []
  private history: { state: State; stack: Frame[] }[] = []
  // Store absolute dream-entry positions even when old undo records are evicted.
  private dropped = 0
  constructor(level: number) {
    this.p = initial(level)
  }
  get canUndo() {
    return this.history.length > 0
  }
  private remember() {
    if (this.history.length >= 100) {
      this.history.shift()
      this.dropped++
    }
    this.history.push({ state: { ...this.p }, stack: this.stack.slice() })
  }
  action(key: 'step' | 'use' | 'undo' | 'cancel'): Event | null {
    const p = this.p
    if (p.done) return null
    if (key === 'undo') {
      const snapshot = this.history.pop()
      if (!snapshot) return null
      this.p = snapshot.state
      this.stack = snapshot.stack
      return 'undo'
    }
    if (key === 'cancel') {
      const old = this.stack.pop()
      if (!old) return null
      this.p = { ...old.state }
      this.history.length = clamp(old.depth - this.dropped, 0, this.history.length)
      return 'cancel'
    }
    if (key === 'step') {
      const edge = edgeAt(p)
      if (!edge) return null
      this.remember()
      p.face = adjacent(p.face, edge.dir)
      p.u = 0
      p.yaw = 0
      p.pitch = 0
      return 'step'
    }
    const nearby = stationAt(p)
    if (nearby) {
      if (nearby.type === 'wheel' && splitControls(p) && !controlSide(p)) return null
      this.remember()
      if (nearby.type === 'wheel') {
        const { index, target, second } = wheel(p)
        let next = (index + 1) % 4
        if (splitControls(p)) {
          const end = controlSide(p) < 0 ? 0 : 1
          const code = roadCodes[index]
          next = roadCodes.findIndex((c) => c[end] !== code[end] && c[1 - end] === code[1 - end])
        }
        if (second) p.second = next
        else p.dial = next
        if (next === target) {
          p.part++
          return 'connect'
        }
        return 'turn'
      }
      this.stack.push({ state: { ...p }, depth: this.dropped + this.history.length - 1 })
      if (p.layer === 0) {
        p.riding = nearby.type === 'lift'
        p.street = pose(p)
      }
      Object.assign(p, spawn(5), { layer: p.layer + 1 })
      return 'enter'
    }
    if (!isDream(p)) return null
    const effect = forecast(p)
    if (!effect) return 'blocked'
    this.remember()
    const previous = this.stack.pop()
    const from = p.lift
    if (previous) Object.assign(p, pose(previous.state), { layer: p.layer - 1 })
    Object.assign(p, effect)
    if (p.stage === 7 && p.riding && from === 1 && p.lift === 2) p.s = 21
    if (p.layer === 0) {
      p.riding = false
      delete p.street
    }
    return p.done ? 'clear' : 'wake'
  }
}

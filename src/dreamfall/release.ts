import {
  pathAt,
  practiceStation,
  space,
  splitControls,
  type Edge,
  type Fixture,
  type Space,
  type State,
} from './puzzle'

// Fixtures are mounted just beyond the point at which the player uses them.
// A single wheel on the left wall sits low enough to see from the floor.
export function stationPlacement(p: State, f: Fixture) {
  if (practiceStation(p)) return { x: f.type === 'wheel' && splitControls(p) ? -1.8 : -1.28, inset: 3.2 }
  if (p.stage === 10 && f.type === 'card') return { x: 0, inset: 2.45 }
  if (f.type === 'stamp') return { x: -0.5, inset: 2.7 }
  if (f.type === 'fixed') return { x: 2.3, inset: 0.7 }
  const right = f.type === 'wheel' && f.face === 'L' && !splitControls(p)
  return { x: right ? 2.05 : -2.05, inset: 0.7 }
}

// Keep the outer mechanism's physical location, including while inside a
// postcard. After it clicks into place the next fixture may be on another face.
export function liveStreet(p: State, layout: Space) {
  const device = layout.fixtures.find((f) => f.type === 'wheel' || f.type === 'card')
  const station = device && {
    ...device,
    ...stationPlacement(p, device),
    rail: practiceStation(p) ? device.s + 0.55 : undefined,
    color: device.type === 'wheel' ? '#67eaff' : '#ffce79',
  }
  return { layout, station, level: p.level, part: p.part, lift: p.lift }
}
export type Street = ReturnType<typeof liveStreet>

// Undo can restore the inside of a card after its street has already opened.
// Reconstruct that earlier street so a second successful wake also lights it.
export function dreamStreet(p: State, prior?: Street) {
  if (prior?.level === p.level && prior.part === p.part && prior.lift === p.lift) return prior
  const outer = { ...p, ...p.street, layer: 0 }
  return liveStreet(outer, space(outer))
}

export const sameEdge = (a: Edge, b: Edge) => a.face === b.face && a.s === b.s && a.dir === b.dir
export const footprints = Array.from({ length: 6 }, (_, i) => ({
  u: 1 + i * 0.48,
  s: i % 2 ? -0.18 : 0.18,
}))

// Only light new, local connections. Never draw a solution across a gap,
// across an unopened lock, or around a corner the player has yet to explore.
export function releaseLights(p: State, layout: Space, prior: Street) {
  const src = prior.station
  if (!src || src.face !== p.face || prior.level !== p.level || prior.part >= p.part) return []
  const path = pathAt(p, layout)
  const x = src.type === 'wheel' && splitControls(p) ? Math.sign(p.u) * Math.abs(src.x) : src.x
  const start = src.s + src.inset
  return layout.edges
    .filter(
      (e) =>
        e.face === path.face &&
        e.s >= path.start &&
        e.s <= path.end &&
        Math.abs(e.s - src.s) <= 10 &&
        !prior.layout.edges.some((q) => sameEdge(q, e)),
    )
    .map((edge) => {
      const lamps = []
      const count = Math.ceil(Math.hypot(edge.s - start, x) / 0.36)
      for (let i = 0; i < count; i++) {
        const t = i / count
        lamps.push({ u: x * (1 - t), s: start + (edge.s - start) * t, w: 0.21, d: 0.21 })
      }
      // End the light under each silver footprint, from heel to hinge.
      for (const foot of footprints) {
        lamps.push({ u: edge.dir * (foot.u - 0.06), s: edge.s + foot.s, w: 0.65, d: 0.34 })
      }
      return { path, edge, lamps, color: src.color }
    })
}

export const arrival = 0.5
export const afterglow = (age: number) => Math.max(0, Math.min(1, (1.65 - age) / 0.75))
export function shutterHeight(age: number) {
  const t = Math.min(1, Math.max(0, (age - arrival) / 0.38))
  return 1 - t * t * (3 - 2 * t)
}

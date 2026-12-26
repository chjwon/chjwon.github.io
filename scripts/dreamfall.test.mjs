import assert from 'node:assert/strict'
import { setMaxListeners } from 'node:events'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Exercise the same simulation as the browser without a WebGL context on Node 20.
async function moduleURL(name, levelsURL, puzzleURL) {
  const source = await readFile(new URL('../src/dreamfall/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  let code = levelsURL ? outputText.replaceAll('./levels', levelsURL) : outputText
  if (name === 'puzzle') code = code.replaceAll('./mazes', mazesURL)
  if (puzzleURL) code = code.replaceAll('./puzzle', puzzleURL)
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
}
const levelsURL = await moduleURL('levels')
const { counts, firstLevel, groupOf, variantOf, total, stageNames, milestones, restorationStart } =
  await import(levelsURL)
const mazesURL = await moduleURL('mazes')
const puzzleURL = await moduleURL('puzzle', levelsURL)
const {
  Puzzle,
  space,
  atlas,
  checkpoints,
  markCount,
  pathAt,
  stationAt,
  move,
  adjacent,
  faces,
  slide,
  route,
  roofPlan,
  streetPose,
  boards,
  forecast,
  goalFace,
  gateS,
  wheel,
  roadCodes,
  splitControls,
  practiceStation,
  edgeAt,
} = await import(puzzleURL)
const { liveStreet, dreamStreet, releaseLights, afterglow, shutterHeight } = await import(
  await moduleURL('release', levelsURL, puzzleURL)
)
const { guidance, hint, goal, firstLesson } = await import(await moduleURL('guide', levelsURL, puzzleURL))

test('each stage maps to exactly one story scene and has Korean and English titles', () => {
  assert.equal(stageNames.length, 36)
  assert.equal(total, stageNames.length)
  assert.equal(counts.length, 10)
  assert.deepEqual(milestones, [3, 6, 10, 13, 17, 22, 25, 29, 34, 36])
  let level = 1
  for (const [index, count] of counts.entries()) {
    assert.equal(firstLevel(index + 1), level)
    for (let variant = 0; variant < count; variant++, level++) {
      assert.equal(groupOf(level), index + 1)
      assert.equal(variantOf(level), variant)
      assert.ok(stageNames[level - 1].every((title) => title.trim().length > 0))
    }
  }
})

// No teleporting: approach the visible fixtures and hinges using movement inputs.
function walk(game, s, u = 0) {
  if (game.dragTo) return game.dragTo(s, u)
  const p = game.p
  const layout = space(p)
  const near = (value) => Math.abs(value) < 0.09
  for (let i = 0; i < 600; i++) {
    assert.ok(pathAt(p, layout), 'the player must remain on a walkable surface')
    if (near(p.s - s) && near(p.u - u)) return
    move(p, near(u - p.u) ? 0 : Math.sign(u - p.u), near(s - p.s) ? 0 : Math.sign(s - p.s), 1 / 60, layout)
  }
  assert.fail(`cannot reach (${s}, ${u}) from ${p.face} at (${p.s}, ${p.u})`)
}

function approach(game, type) {
  const fixture = space(game.p).fixtures.find((f) => f.type === type)
  assert.ok(fixture, `no ${type} on ${game.p.face}`)
  navigate(game, fixture)
  assert.equal(stationAt(game.p)?.type, type)
}

function enter(game, type = 'card') {
  const layer = game.p.layer
  approach(game, type)
  assert.equal(game.action('use'), 'enter')
  assert.equal(game.p.layer, layer + 1)
}

function step(game, edge) {
  assert.ok(edge, `missing hinge from ${game.p.face}`)
  const { face, s, dir } = edge
  assert.equal(game.p.face, face)
  walk(game, s, dir * 1.45)
  assert.equal(game.action('step'), 'step')
  assert.equal(game.p.face, adjacent(face, dir))
  assert.ok(pathAt(game.p))
}

function wake(game, face) {
  // From the floor reach the ceiling via the left wall or the right wall.
  const p = game.p
  const layer = p.layer
  const layout = space(p)
  assert.equal(p.face, 'D')
  if (face !== 'D') {
    const wall = layout.edges.find((e) => e.face === 'D' && (face === 'U' || adjacent('D', e.dir) === face))
    assert.ok(wall, `no route to ${face}`)
    step(game, wall)
    if (face === 'U')
      step(
        game,
        layout.edges.find((e) => e.face === p.face && adjacent(p.face, e.dir) === 'U'),
      )
  }
  assert.equal(p.face, face)
  const preview = forecast(p)
  assert.ok(preview, `no forecast when waking on ${face}`)
  assert.equal(game.action('use'), p.stage === 10 ? 'clear' : 'wake')
  assert.equal(p.layer, Math.max(0, layer - 1))
  for (const [key, value] of Object.entries(preview)) assert.equal(p[key], value)
  assert.ok(pathAt(p))
}

function turnWheel(game) {
  const p = game.p
  approach(game, 'wheel')
  const { index, target } = wheel(p)
  if (splitControls(p)) {
    assert.equal(game.action('use'), null, 'centered between wheels')
    const ends = [0, 1].filter((i) => roadCodes[index][i] !== roadCodes[target][i])
    assert.ok(ends.length)
    for (const [i, end] of ends.entries()) {
      walk(game, p.s, end === 0 ? -1.5 : 1.5)
      assert.equal(game.action('use'), i + 1 === ends.length ? 'connect' : 'turn')
    }
    return
  }
  const turns = (target - index + 4) % 4 || 4
  for (let i = 1; i < turns; i++) {
    assert.equal(game.action('use'), 'turn')
    assert.equal(space(p).exit, false)
  }
  assert.equal(game.action('use'), 'connect')
}

// Plan only across live surfaces. Retrace an actual route with movement and
// step inputs, including a lift that has physically docked with the next deck.
function navigate(game, point) {
  const layout = space(game.p)
  const start = pathAt(game.p, layout)
  const queue = new Map([[start, []]])
  for (const [path, steps] of queue) {
    const contains = (e) => e.face === path.face && e.s >= path.start && e.s <= path.end
    if (contains(point)) {
      for (const e of steps) step(game, e)
      walk(game, point.s)
      return
    }
    for (const e of layout.edges.filter(contains)) {
      const next = pathAt({ face: adjacent(e.face, e.dir), s: e.s }, layout)
      if (!queue.has(next)) queue.set(next, [...steps, e])
    }
    for (const other of layout.paths) {
      if (
        other.face === path.face &&
        other.x === path.x &&
        other.y === path.y &&
        other.start <= path.end &&
        other.end >= path.start &&
        !queue.has(other)
      )
        queue.set(other, steps)
    }
  }
  assert.fail(`stage ${game.p.level}: no live route to ${point.face} at ${point.s}`)
}

function cross(game, s, to) {
  const p = game.p
  const edge = space(p).edges.find((e) => e.face === p.face && e.s === s && adjacent(e.face, e.dir) === to)
  assert.ok(edge, `stage ${p.level}: no crossing from ${p.face} to ${to} at ${s}`)
  step(game, edge)
}

function project(game, station) {
  enter(game, station)
  const p = game.p
  const direction = goalFace(p)
  if (p.stage === 8 || p.stage === 9) {
    const bridge = direction === 'R' ? 1 : -1
    if (p.bridge !== bridge) {
      enter(game, 'stamp')
      wake(game, bridge === 1 ? 'R' : 'L')
      assert.equal(p.bridge, bridge)
    }
  }
  wake(game, direction)
}

function solve(game, level) {
  const p = game.p
  assert.equal(p.level, level)
  assert.equal(p.stage, groupOf(level))
  assert.equal(p.v, variantOf(level))
  switch (p.stage) {
    case 2:
    case 3:
      turnWheel(game)
      turnWheel(game)
      break
    case 4:
    case 5:
    case 7:
    case 8:
      for (let i = 0; i < 2; i++) project(game, p.stage === 7 ? 'lift' : 'card')
      if (p.stage === 4) turnWheel(game)
      break
    case 6: {
      if (p.part === 0) {
        enter(game)
        wake(game, 'R')
        enter(game)
        wake(game, 'U')
      }
      for (const face of route(p.x, p.y, boards[p.v])) {
        enter(game)
        wake(game, face)
      }
      assert.equal(boards[p.v][p.y][p.x], '*')
      break
    }
    case 9:
      for (let i = 0; i < 8 && goalFace(p); i++) project(game, 'lift')
      turnWheel(game)
      break
  }
  for (const [i, mark] of checkpoints(p).entries()) {
    if (p.marks & (1 << i)) continue
    assert.equal(space(p).exit, false, 'missing marks keep the gate locked')
    navigate(game, mark)
    assert.ok(p.marks & (1 << i))
  }
  assert.equal(markCount(p), checkpoints(p).length)
  assert.ok(space(p).exit, 'solving the puzzle opens the exit')
  assert.equal(p.done, false, 'the player should still have to cross')
  if (p.stage === 10) {
    navigate(game, { face: 'D', s: gateS(p) - 2 })
    assert.equal(p.done, false)
    enter(game)
    assert.equal(game.action('use'), 'blocked')
    wake(game, goalFace(p))
  } else navigate(game, { face: 'D', s: gateS(p) - 0.8 })
  assert.equal(p.layer, 0)
  assert.ok(p.done)
  assert.equal(game.action('undo'), null)
}

for (let level = 1; level <= total; level++) {
  test(`walk from spawn to exit in ${level} · ${stageNames[level - 1][1]}`, () => {
    const game = new Puzzle(level)
    solve(game, level)
  })
}

test('holding forward cannot skip a puzzle or cross an open gap, even at low frame rates', () => {
  for (let level = 1; level <= total; level++) {
    const { p } = new Puzzle(level)
    const layout = space(p)
    for (let i = 0; i < 80; i++) move(p, 0, 1, 0.12, layout)
    assert.ok(pathAt(p, layout))
    assert.ok(p.s < gateS(p) - 1 && !p.done, `stage ${level} can be bypassed`)
  }
})

test('every crossing, mark and control on the route map has a walkable surface', () => {
  for (let level = 1; level <= total; level++) {
    const { p } = new Puzzle(level)
    const before = { ...p }
    const map = atlas(p)
    assert.deepEqual(p, before, 'opening the map must not change the puzzle')
    assert.ok(checkpoints(p).length >= 2)
    for (const point of [...checkpoints(p), ...map.fixtures]) {
      assert.ok(pathAt(point, map), `stage ${level}: unsupported point on ${point.face} at ${point.s}`)
    }
    for (const edge of map.edges) {
      const to = adjacent(edge.face, edge.dir)
      const label = `stage ${level}: crossing ${edge.face} to ${to} at ${edge.s}`
      assert.ok(
        map.edges.some((e) => e.s === edge.s && e.face === to && e.dir === -edge.dir),
        label,
      )
      // Test the edges of the usable zone, not just the center of the hinge.
      for (const offset of [-1.34, 0, 1.34]) {
        const from = { ...p, face: edge.face, s: edge.s + offset, u: edge.dir * 1.5 }
        assert.ok(pathAt(from, map), label)
        const chosen = edgeAt(from, map)
        assert.equal(chosen?.dir, edge.dir, label)
        assert.ok(pathAt({ ...from, face: to }, map), label)
      }
    }
  }
})

test('stepping early or without picking a side does nothing, and undo restores a fork', () => {
  const game = new Puzzle(1)
  const hinge = space(game.p).edges.find((e) => e.face === 'D' && e.dir === 1)
  walk(game, hinge.s - 1.7, 1.5)
  assert.equal(game.action('step'), null)
  walk(game, hinge.s)
  assert.equal(game.action('step'), null)
  assert.equal(game.canUndo, false)
  walk(game, hinge.s, 1.5)
  const floor = { ...game.p }
  assert.equal(game.action('step'), 'step')
  assert.equal(game.p.face, 'R')
  assert.equal(edgeAt(game.p), undefined)
  assert.equal(guidance(game.p, true, false).canStep, false)
  walk(game, hinge.s, -2.8)
  assert.equal(edgeAt(game.p)?.back, true)
  assert.equal(game.action('undo'), 'undo')
  assert.deepEqual(game.p, floor)
  walk(game, hinge.s, -1.45)
  const left = { ...game.p }
  cross(game, hinge.s, 'L')
  walk(game, 6.5)
  assert.equal(markCount(game.p), 1)
  assert.equal(game.action('undo'), 'undo')
  assert.deepEqual(game.p, left)
})

test('the HUD waits for the player to choose a surface before showing the step target', () => {
  const game = new Puzzle(1)
  walk(game, 3.5)
  for (const touch of [false, true]) {
    const hud = guidance(game.p, true, touch)
    assert.equal(hud.canStep, false)
    assert.ok(!hud.action)
  }
  const choices = []
  for (const side of [-1.5, 1.5]) {
    walk(game, 3.5, side)
    const hud = guidance(game.p, true, false)
    assert.equal(hud.canStep, true)
    assert.ok(hud.action)
    choices.push(hud.action)
  }
  assert.notEqual(...choices)
  assert.equal(game.canUndo, false)
})

test('gold bands are identified on approach and disappear from local cues once collected', () => {
  const game = new Puzzle(1)
  assert.match(goal(1, true, game.p), /금빛 띠/)
  assert.match(hint(game.p, false, 1), /gold band/i)
  cross(game, 3.5, 'L')
  walk(game, 5.2)
  assert.match(guidance(game.p, false, true).message, /gold band/i)
  assert.match(guidance(game.p, true, false).message, /금빛 띠/)
  walk(game, 6.5)
  assert.equal(markCount(game.p), 1)
  assert.equal(guidance(game.p, true, true).message, '')
  // The next mark is within four metres on the right wall, but beyond a gap.
  const gap = new Puzzle(5)
  cross(gap, 9, 'R')
  walk(gap, 10.2)
  assert.ok(checkpoints(gap.p).some((q) => q.face === gap.p.face && Math.abs(q.s - gap.p.s) < 4))
  assert.doesNotMatch(guidance(gap.p, false, true).message, /gold band/i)
})

test('wheel cues agree with the map and never enable a control before reaching it', () => {
  const game = new Puzzle(4)
  assert.match(goal(4, false, game.p), /cyan wheel/i)
  assert.match(hint(game.p, true, 1), /청록색 톱니/)
  walk(game, 0.8)
  const nearby = guidance(game.p, false, true)
  assert.match(nearby.message, /cyan wheel/i)
  assert.equal(nearby.canUse, false)
  walk(game, 4)
  assert.match(guidance(game.p, true, true).message, /손잡이/)
  assert.equal(guidance(game.p, true, true).canUse, true)
})

test('the second hint adds information at every starting position', () => {
  for (let level = 1; level <= total; level++) {
    const { p } = new Puzzle(level)
    const before = { ...p }
    for (const ko of [false, true]) {
      const first = hint(p, ko, 1)
      const second = hint(p, ko, 2)
      assert.ok(first?.trim() && second?.trim(), 'missing hint at ' + level)
      assert.notEqual(first, second, 'stage ' + level)
    }
    assert.deepEqual(p, before)
  }
})

test('blindly walking forward and pressing step and use cannot solve the street puzzles', () => {
  for (let level = 1; level <= total; level++) {
    const game = new Puzzle(level)
    for (let i = 0; i < 120; i++) {
      move(game.p, 0, 1, 0.1)
      if (i % 4 === 0) game.action('use')
      assert.equal(game.action('step'), null, 'unintended turn on stage ' + level)
    }
    assert.equal(markCount(game.p), 0)
    assert.equal(space(game.p).exit, false)
    assert.equal(game.p.done, false)
  }
})

test('the shortcut to the door misses both marks but the player can backtrack and clear', () => {
  const game = new Puzzle(1)
  cross(game, 3.5, 'R')
  cross(game, 19.5, 'D')
  for (let i = 0; i < 30; i++) move(game.p, 0, 1, 0.12)
  assert.equal(markCount(game.p), 0)
  assert.equal(space(game.p).exit, false)
  assert.ok(game.p.s < 24 && !game.p.done)
  assert.match(guidance(game.p, true, true).message, /표식 2개 필요/)
  assert.match(guidance(game.p, false, false).message, /2 marks needed/)
  cross(game, 19.5, 'R')
  cross(game, 15.5, 'U')
  cross(game, 9.5, 'L')
  assert.equal(markCount(game.p), 1)
  assert.equal(space(game.p).exit, false)
  walk(game, 6.5)
  assert.equal(markCount(game.p), 2)
  cross(game, 9.5, 'U')
  cross(game, 15.5, 'R')
  cross(game, 19.5, 'D')
  assert.equal(space(game.p).exit, true)
  walk(game, 24.1)
  assert.equal(game.p.done, true)
})

// Deliberately make the player stronger: give them the complete map, all
// doors already unlocked, perfect turns, and no required device visits. At
// each coordinate explore every sequence of transfers and carry every set of
// stamps collected so far. Gaps prevent forward travel on a single surface.
// Adjacent non-coincident events are farther apart than their pickup radii.
function forwardOnly(p, map) {
  const marks = checkpoints(p)
  const stations = [...new Set([...map.edges, ...marks].map((q) => q.s))].sort((a, b) => a - b)
  let states = [{ face: 'D', mask: 0, s: p.stage === 7 ? 23 : p.stage === 9 ? 6 : 0 }]
  for (const s of [...stations, gateS(p)]) {
    const next = new Map()
    function arrive(face, mask) {
      const i = marks.findIndex((q) => q.s === s && q.face === face)
      if (i >= 0) mask |= 1 << i
      const key = face + mask
      if (next.has(key)) return
      next.set(key, { face, mask, s })
      for (const e of map.edges) {
        if (e.face === face && e.s === s) arrive(adjacent(face, e.dir), mask)
      }
    }
    for (const state of states) {
      if (map.paths.some((q) => q.face === state.face && q.start <= state.s && q.end >= s))
        arrive(state.face, state.mask)
    }
    states = [...next.values()]
  }
  return states.some((q) => q.face === 'D' && q.mask === (1 << marks.length) - 1)
}

test('every maze forces backtracking even with perfect turns and all transfers unlocked', () => {
  const shapes = new Set()
  for (let level = 1; level <= total; level++) {
    const { p } = new Puzzle(level)
    const full = atlas(p)
    assert.equal(forwardOnly(p, full), level <= 2, 'stage ' + level)
    if (level <= 2) continue
    const junctions = full.paths.filter(
      (q) => full.edges.filter((e) => e.face === q.face && e.s >= q.start && e.s <= q.end).length >= 3,
    )
    assert.ok(junctions.length >= 1, 'no real branch in stage ' + level)
    assert.ok(full.edges.length >= 14, 'too few transfers on stage ' + level)
    const key = JSON.stringify(full.edges)
    assert.ok(!shapes.has(key), 'reused plan at ' + level)
    shapes.add(key)
  }
})

test('unlocked maze crossings are reversible and every mark is reachable from the final deck', () => {
  for (let level = 3; level <= total; level++) {
    const { p } = new Puzzle(level)
    const plan = atlas(p)
    const seen = new Set([pathAt({ face: 'D', s: gateS(p) }, plan)])
    for (const q of seen) {
      for (const e of plan.edges) {
        if (e.face !== q.face || e.s < q.start || e.s > q.end) continue
        seen.add(pathAt({ face: adjacent(e.face, e.dir), s: e.s }, plan))
      }
    }
    for (const mark of checkpoints(p)) assert.ok(seen.has(pathAt(mark, plan)), 'orphan mark in ' + level)
    assert.ok(plan.edges.length / 2 >= seen.size, 'no loop in ' + level)
  }
})

test('one matching socket is insufficient and undoing a connection restores the obstruction', () => {
  const game = new Puzzle(firstLevel(3))
  approach(game, 'wheel')
  const beforeEdges = space(game.p).edges
  const matchingSockets = () => {
    const { index, target } = wheel(game.p)
    return [...roadCodes[index]].filter((code, i) => code === roadCodes[target][i]).length
  }
  assert.equal(matchingSockets(), 1)
  assert.equal(game.action('use'), 'turn')
  assert.equal(matchingSockets(), 1)
  assert.deepEqual(space(game.p).edges, beforeEdges)
  assert.equal(game.action('use'), 'turn')
  assert.equal(matchingSockets(), 0)
  const before = { ...game.p }
  assert.equal(game.action('use'), 'connect')
  assert.ok(space(game.p).edges.length > beforeEdges.length)
  assert.equal(game.action('undo'), 'undo')
  assert.deepEqual(game.p, before)
  assert.deepEqual(space(game.p).edges, beforeEdges)
})

test('the independent wheels change just one road end and a wrong turn is recoverable', () => {
  const game = new Puzzle(firstLevel(3) + 1)
  approach(game, 'wheel')
  const { index, target } = wheel(game.p)
  const original = roadCodes[index]
  assert.equal(original[1], roadCodes[target][1])
  walk(game, game.p.s, 1.5)
  assert.equal(game.action('use'), 'turn')
  const changed = roadCodes[wheel(game.p).index]
  assert.equal(changed[0], original[0])
  assert.notEqual(changed[1], original[1])
  assert.equal(game.p.part, 0)
  assert.equal(game.action('use'), 'turn')
  assert.equal(wheel(game.p).index, index)
  walk(game, game.p.s, -1.5)
  assert.equal(game.action('use'), 'connect')
  assert.equal(game.p.part, 1)
  assert.equal(space(game.p).exit, false)
})

test('the fixed lift control sends an empty car but cannot carry the player', () => {
  for (let level = firstLevel(7) + 1; level < firstLevel(8); level++) {
    const game = new Puzzle(level)
    project(game, 'lift')
    approach(game, 'fixed')
    const initial = game.p.s
    const reverse = adjacent(goalFace(game.p), 2)
    project(game, 'fixed')
    assert.equal(game.p.lift, 2)
    assert.equal(game.p.s, initial)
    assert.equal(space(game.p).exit, false)
    for (let i = 0; i < 50; i++) move(game.p, 0, 1, 0.1)
    assert.ok(game.p.s < 14)
    enter(game, 'fixed')
    wake(game, reverse)
    assert.equal(game.p.lift, 1)
    project(game, 'lift')
    assert.ok(game.p.s > 19)
    assert.equal(space(game.p).exit, false)
    assert.ok(space(game.p).edges.length > 0, 'the maze is now accessible')
  }
})

test('the return marker on the city map survives two layers and a cancelled stamp', () => {
  const game = new Puzzle(26)
  approach(game, 'card')
  const { face, s, u, yaw, pitch } = game.p
  const street = { face, s, u, yaw, pitch }
  enter(game)
  assert.deepEqual(streetPose(game.p), street)
  enter(game, 'stamp')
  assert.deepEqual(streetPose(game.p), street)
  assert.ok(pathAt(street, atlas(game.p)))
  assert.equal(game.action('cancel'), 'cancel')
  assert.deepEqual(streetPose(game.p), street)
  assert.equal(game.action('cancel'), 'cancel')
  assert.equal(game.p.street, undefined)
})

test('all side tracks in the five roof plans lead back to a reachable finish', () => {
  for (let level = 30; level <= 34; level++) {
    const game = new Puzzle(level)
    const { nodes, goal } = roofPlan(game.p)
    assert.ok(nodes.length > goal + 1)
    assert.equal(new Set(nodes.map((n) => [n.x, n.y].join(','))).size, nodes.length)
    for (const [i, node] of nodes.entries()) {
      if (i === goal) continue
      for (const dir of faces) {
        const next = forecast({ ...game.p, layer: 1, lift: i }, dir)
        assert.equal(next?.lift, node.links[dir])
      }
      let at = i
      for (let j = 0; j < nodes.length && at !== goal; j++) {
        const state = { ...game.p, layer: 1, lift: at }
        at = forecast(state, goalFace(state)).lift
      }
      assert.equal(at, goal)
    }
  }
})

test('a postcard can be cancelled before or after a nested change, and undo restores the stamp', () => {
  const game = new Puzzle(firstLevel(8))
  approach(game, 'card')
  const city = { ...game.p }
  enter(game)
  const card = { ...game.p }
  assert.equal(space(game.p).edges.length, 0, 'the missing bridge prevents a direct step')
  enter(game, 'stamp')
  assert.equal(game.action('cancel'), 'cancel')
  assert.deepEqual(game.p, card)
  enter(game, 'stamp')
  wake(game, 'R')
  assert.equal(game.p.layer, 1)
  assert.equal(game.p.bridge, 1)
  assert.equal(game.p.part, city.part)
  assert.equal(game.action('undo'), 'undo')
  assert.equal(game.p.layer, 2)
  assert.equal(game.p.bridge, city.bridge)
  assert.equal(game.p.face, 'R')
  assert.equal(game.action('use'), 'wake')
  assert.equal(game.action('cancel'), 'cancel')
  assert.deepEqual(game.p, city)
  assert.equal(game.canUndo, false, 'no hidden turns before the practice card')
  assert.equal(game.action('cancel'), null)
  project(game, 'card')
  approach(game, 'card')
  const next = { ...game.p }
  enter(game)
  enter(game, 'stamp')
  assert.equal(game.action('cancel'), 'cancel')
  assert.equal(game.action('cancel'), 'cancel')
  assert.deepEqual(game.p, next)
  assert.equal(game.canUndo, true, 'prior maze turns remain undoable')
  assert.equal(game.action('undo'), 'undo')
  assert.equal(game.p.layer, 0)
})

test('cancelling a long dream cannot leave undo records inside the discarded dream', () => {
  const game = new Puzzle(firstLevel(5))
  project(game, 'card')
  approach(game, 'card')
  const city = { ...game.p }
  enter(game)
  for (let i = 0; i < 110; i++) {
    const other = game.p.face === 'D' ? 'R' : 'D'
    step(
      game,
      space(game.p).edges.find((e) => e.face === game.p.face && adjacent(e.face, e.dir) === other),
    )
  }
  assert.equal(game.action('cancel'), 'cancel')
  assert.deepEqual(game.p, city)
  // The undo history is capped at 100 so the first card was evicted too.
  assert.equal(game.action('undo'), null)
})

for (const [index, board] of boards.entries()) {
  test(`sorting room ${index + 1} has a working hint from every reachable stop`, () => {
    const stops = new Map([['0,4', { x: 0, y: 4 }]])
    for (const pos of stops.values()) {
      if (board[pos.y][pos.x] === '*') continue
      for (const face of faces) {
        const next = slide(pos.x, pos.y, face, board)
        assert.notEqual(board[next.y][next.x], '#')
        assert.deepEqual(slide(next.x, next.y, face, board), next)
        stops.set(`${next.x},${next.y}`, next)
      }
    }
    if (index === 0) {
      assert.equal(stops.size, 13)
      assert.equal(route(0, 4), 'URD')
    }
    for (const [origin, pos] of stops) {
      let stop = pos
      for (const face of route(stop.x, stop.y, board)) {
        const next = slide(stop.x, stop.y, face, board)
        assert.notDeepEqual(next, stop)
        stop = next
      }
      assert.equal(board[stop.y][stop.x], '*', `no route from ${origin}`)
    }
  })
}

// Drive the actual level/scene/save controller with a deterministic clock.
// Stub the media surfaces only. solve() still walks the real puzzle.
async function controller(width = 800, height = 600, touch = false) {
  const source = await readFile(new URL('../src/dreamfall/game.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  let state,
    game,
    draw,
    saved,
    frame,
    clock = 0
  let event, surface
  class Renderer {
    trigger(action) {
      event = action
    }
    draw() {}
    dispose() {}
  }
  class Sound {
    event() {}
    stopLine() {}
    set() {}
    dispose() {}
  }
  const deps = {
    './levels': await import(levelsURL),
    './puzzle': {
      ...(await import(puzzleURL)),
      Puzzle: function (level) {
        game = new Puzzle(level)
        return game
      },
    },
    './guide': { guidance, firstLesson },
    './audio': { Ambience: Sound },
    './world': { World: Renderer },
    './fallback': { Fallback: Renderer },
    './cinema': { durations: Array(11).fill(15), drawScene() {} },
    './restoration': {
      restorationDuration: 4.8,
      drawRestoration(_, stage) {
        draw = stage
      },
    },
  }
  const api = {}
  const window = new EventTarget()
  runInNewContext(outputText, {
    exports: api,
    require: (name) => deps[name],
    AbortController: class extends AbortController {
      constructor() {
        super()
        // One mount shares a signal across both canvases, window and document.
        setMaxListeners(16, this.signal)
      }
    },
    window,
    document: new EventTarget(),
    localStorage: {
      getItem: () => saved || '{"sound":false}',
      setItem: (_, data) => {
        saved = data
      },
    },
    matchMedia: (query) => ({ matches: touch && query === '(pointer:coarse)' }),
    navigator: { language: 'ko' },
    devicePixelRatio: 1,
    innerWidth: width,
    innerHeight: height,
    performance: { now: () => clock },
    requestAnimationFrame: (f) => {
      frame = f
      return 1
    },
    cancelAnimationFrame() {},
  })
  const mount = () => {
    surface = new EventTarget()
    surface.setPointerCapture = () => {}
    return api.mount(surface, new EventTarget(), { getContext: () => ({}) }, (view) => {
      state = view
    })
  }
  const tick = (n, ms = 100) => {
    for (let i = 0; i < n; i++) frame((clock += ms))
  }
  const pointer = (type, x, y, id = 1) => {
    surface.dispatchEvent(
      Object.assign(new Event(type), { pointerId: id, pointerType: 'touch', clientX: x, clientY: y }),
    )
  }
  return {
    mount,
    tick,
    pointer,
    key(code, options = {}, type = 'keydown') {
      const event = Object.assign(new Event(type, { cancelable: true }), { code, ...options })
      window.dispatchEvent(event)
      return event.defaultPrevented
    },
    get state() {
      return state
    },
    get game() {
      return game
    },
    get draw() {
      return draw
    },
    get saved() {
      return saved
    },
    action(driver, key) {
      event = null
      driver.handle(key)
      return event
    },
  }
}

test('restoration plays at all ten milestones and survives pause, replay, reload and the last stamp', async () => {
  const run = await controller()
  const { mount, tick } = run
  let driver = mount()
  for (const [i, level] of milestones.entries()) {
    driver.handle('level', level)
    assert.equal(run.state.mode, 'play')
    solve(run.game, level)
    tick(12)
    assert.equal(run.state.mode, 'restore')
    assert.equal(run.state.scene, restorationStart + i)
    assert.equal(run.draw, i + 1)
    assert.equal(JSON.parse(run.saved).restoring, true)
    if (i === 0) {
      driver.dispose()
      driver = mount()
      driver.handle('continue')
      assert.equal(run.state.mode, 'restore')
      driver.handle('pause')
      driver.handle('replay', restorationStart)
      driver.handle('skip')
      assert.equal(run.state.mode, 'pause')
      driver.handle('back')
      assert.equal(run.state.mode, 'restore')
    }
    if (i % 2) driver.handle('skip')
    else tick(50)
    assert.equal(run.state.mode, 'story')
    assert.equal(run.state.scene, i + 1)
    assert.equal(JSON.parse(run.saved).restoring, false)
    if (level !== total) {
      assert.ok(run.state.seenIntros.includes(i + 1))
      driver.handle('skip')
      assert.equal(run.state.p.level, level + 1)
      assert.equal(run.state.mode, 'play')
    }
  }
  driver.handle('skip')
  assert.ok(run.state.waiting)
  driver.handle('stamp')
  driver.handle('skip')
  assert.equal(run.state.mode, 'complete')
  assert.ok(run.state.finished)
  assert.equal(run.state.completedLevels.length, milestones.length)
  driver.dispose()
})

// Feed touch gestures through the actual canvas listeners, with no keyboard
// input. The solver may use a contextual button only while the HUD offers it.
for (const [width, height] of [
  [390, 844],
  [844, 390],
]) {
  test(`phone ${width}×${height}: drag, look, map, interrupted gestures and all 36 stages`, async () => {
    const run = await controller(width, height, true)
    const { mount, tick, pointer } = run
    const driver = mount()
    const x = 65,
      y = height - 72
    driver.handle('new')
    driver.handle('skip')
    assert.equal(run.state.touch, true)
    pointer('pointerdown', x, y)
    pointer('pointermove', x, y - 52)
    pointer('pointerdown', width - 100, 180, 2)
    pointer('pointermove', width - 155, 156, 2)
    pointer('pointerup', width - 155, 156, 2)
    tick(3)
    assert.ok(run.state.p.yaw < 0 && run.state.p.pitch > 0 && run.state.p.s > 0)
    pointer('lostpointercapture', x, y - 52)
    const stop = run.game.p.s
    tick(5)
    assert.equal(run.game.p.s, stop)
    pointer('pointerdown', x, y)
    driver.handle('map')
    assert.equal(run.state.mode, 'map')
    driver.handle('map')
    pointer('pointermove', x, y - 52)
    tick(5)
    assert.equal(run.game.p.s, stop)
    const phone = {
      get p() {
        return run.game.p
      },
      dragTo(s, u) {
        pointer('pointerdown', x, y)
        const direction = (d) => (Math.abs(d) < 0.09 ? 0 : Math.sign(d))
        for (let i = 0; i < 600; i++) {
          const dx = direction(u - this.p.u),
            dy = direction(this.p.s - s)
          if (this.p.done || (!dx && !dy)) {
            pointer('pointerup', x, y)
            return
          }
          pointer('pointermove', x + 42 * dx, y + 42 * dy)
          const before = this.p.marks
          tick(1, 1000 / 60)
          if (this.p.marks !== before) {
            const count = markCount(this.p)
            assert.ok(run.state.notice.includes(`${count} / ${checkpoints(this.p).length}`))
            if (space(this.p).exit)
              assert.match(run.state.notice, this.p.stage === 10 ? /마지막 엽서/ : /별 문 열림/)
            else assert.doesNotMatch(run.state.notice, /별 문 열림/)
          }
        }
        assert.fail('Touch movement stuck on stage ' + this.p.level)
      },
      action(key) {
        if (key === 'step') assert.ok(run.state.guide.canStep)
        if (key === 'use' && !run.state.guide.canUse) return null
        const event = run.action(driver, key)
        tick(4)
        if ((event === 'connect' || event === 'wake') && space(this.p).exit)
          assert.match(run.state.notice, /별 문 열림/)
        return event
      },
    }
    for (let level = 1; level <= total; level++) {
      driver.handle('level', level)
      if (run.state.mode === 'story') driver.handle('skip')
      solve(phone, level)
    }
    driver.dispose()
  })
}

test('first-use consoles stop forward movement and open a visible crossing before the maze', () => {
  const opening = (layout) => layout.edges.filter((e) => e.face === 'D' && e.s <= 10.7).map((e) => e.s)
  for (const level of [4, 7, 8, 11, 14, 18, 26]) {
    const game = new Puzzle(level)
    const p = game.p
    assert.equal(practiceStation(p), true)
    const before = space(p)
    assert.equal(before.fixtures.length, 1)
    const street = liveStreet(p, before)
    assert.equal(street.station.rail, 4.55)
    assert.deepEqual(opening(before), [])
    for (let i = 0; i < 32; i++) move(p, 0, 1, 0.1)
    assert.equal(p.s, 4)
    assert.equal(stationAt(p)?.s, p.s)
    if (level === 4) assert.equal(game.action('use'), 'connect')
    else if (level === 7 || level === 8) turnWheel(game)
    else if (level === 18) {
      enter(game)
      assert.deepEqual(
        space(p).paths.map((q) => q.face),
        ['D', 'R'],
      )
      wake(game, 'R')
      assert.equal(practiceStation(p), true)
      enter(game)
      assert.deepEqual(
        space(p).paths.map((q) => q.face),
        ['D', 'R', 'U'],
      )
      wake(game, 'U')
    } else project(game, 'card')
    assert.equal(practiceStation(p), false)
    assert.deepEqual(opening(space(p)), [9])
    const strips = releaseLights(p, space(p), street)
    assert.equal(strips.length, 1)
    assert.equal(strips[0].edge.s, 9)
    assert.equal(strips[0].lamps[0].s, street.station.s + street.station.inset)
    assert.equal(Math.sign(strips[0].lamps.at(-1).u), strips[0].edge.dir)
    assert.equal(space(p).exit, false)
    walk(game, 9)
    assert.equal(game.action('undo'), 'undo')
    if (game.p.layer) assert.equal(game.action('cancel'), 'cancel')
    assert.equal(practiceStation(game.p), true)
    assert.deepEqual(opening(space(game.p)), [])
  }
})

test('undoing a postcard restores its shutter and relights the same route on waking', () => {
  const game = new Puzzle(11)
  enter(game)
  assert.deepEqual(
    space(game.p).paths.map((q) => q.face),
    ['D', 'R'],
  )
  assert.equal(game.action('use'), 'blocked')
  wake(game, 'R')
  const open = liveStreet(game.p, space(game.p))
  assert.equal(game.action('undo'), 'undo')
  const closed = dreamStreet(game.p, open)
  assert.ok(closed.station.rail)
  assert.equal(game.p.face, 'R')
  assert.equal(game.action('use'), 'wake')
  assert.equal(releaseLights(game.p, space(game.p), closed).length, 1)
  assert.equal(releaseLights(game.p, space(game.p), open).length, 0)
  assert.equal(shutterHeight(0), 1)
  assert.equal(shutterHeight(1), 0)
  assert.equal(afterglow(1.7), 0)
  assert.equal(shutterHeight(Infinity), 0)
  assert.equal(afterglow(Infinity), 0)
})

test('the first lift and rooftop let the player ride before routing or recalling', () => {
  const lift = new Puzzle(23)
  assert.ok(!atlas(lift.p).fixtures.some((f) => f.type === 'fixed'))
  enter(lift, 'lift')
  assert.deepEqual(
    space(lift.p).paths.map((q) => q.face),
    ['D', 'R'],
  )
  wake(lift, 'R')
  assert.deepEqual(
    space(lift.p).fixtures.map((f) => f.type),
    ['lift'],
  )
  project(lift, 'lift')
  assert.equal(lift.p.part, 2)
  assert.ok(atlas(new Puzzle(24).p).fixtures.some((f) => f.type === 'fixed'))
  const roof = new Puzzle(30)
  enter(roof, 'lift')
  assert.equal(roof.p.bridge, 1)
  wake(roof, 'R')
  assert.equal(roof.p.lift, 1)
})

test('first crossing responds to real movement, either wall, undo and dismissal', async () => {
  for (const [side, direction] of [
    ['KeyA', 'left'],
    ['KeyD', 'right'],
  ]) {
    const run = await controller()
    const driver = run.mount()
    driver.handle('new')
    assert.equal(run.state.lesson, null)
    driver.handle('skip')
    assert.equal(run.state.lesson, 'walk')
    const hold = (code, frames) => {
      run.key(code)
      run.tick(frames)
      run.key(code, {}, 'keyup')
    }
    hold('KeyW', 7)
    assert.equal(run.state.lesson, 'choose')
    hold(side, 2)
    assert.equal(run.state.lesson, direction)
    run.key('KeyF')
    run.tick(5)
    assert.equal(run.state.lesson, direction === 'left' ? 'band' : 'map')
    if (direction === 'right') {
      run.key('Tab')
      run.key('Tab')
      assert.equal(run.state.lesson, null)
    }
    run.key('KeyZ')
    run.tick(6)
    assert.equal(run.state.lesson, direction)
    driver.handle('dismissLesson')
    assert.equal(run.state.lesson, null)
    driver.handle('level', 2)
    assert.equal(run.state.lesson, null)
    driver.dispose()
  }
})

test('Tab toggles the map, H toggles hints and native focus keys remain available', async () => {
  const run = await controller()
  const driver = run.mount()
  const { key } = run
  assert.equal(key('Tab'), false)
  driver.handle('new')
  assert.equal(key('Tab'), false)
  driver.handle('skip')
  assert.equal(key('KeyP'), false)
  assert.equal(key('Tab', { shiftKey: true }), false)
  assert.equal(key('Tab', { ctrlKey: true }), false)
  assert.equal(run.state.mode, 'play')
  for (const [code, mode] of [
    ['Tab', 'map'],
    ['KeyH', 'letter'],
  ]) {
    assert.equal(key(code), true)
    assert.equal(run.state.mode, mode)
    if (mode === 'letter') assert.equal(key('Tab'), false)
    assert.equal(key(code, { repeat: true }), true)
    assert.equal(run.state.mode, mode)
    assert.equal(key(code), true)
    assert.equal(run.state.mode, 'play')
    key(code)
    key('Escape')
    assert.equal(run.state.mode, 'play')
  }
  driver.dispose()
})

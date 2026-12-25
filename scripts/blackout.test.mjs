import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { beforeEach, test } from 'node:test'
import ts from 'typescript'

// Load the dependency-free simulation directly on Node 20, without Next or WebGL.
const source = await readFile(new URL('../src/blackout/mission.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { Mission, controls, distance, point, raycast, magazine, reloadTime, arrivalTime } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

beforeEach((t) => {
  let seed = 815
  t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
})

const dt = 1 / 60
function advance(m, seconds, input = {}) {
  const keys = { ...controls(), ...input }
  for (let i = 0; i < Math.round(seconds / dt); i++) m.tick(keys, dt)
}
function countSound(m, name) {
  return m.events.filter((e) => e.type === 'sound' && e.name === name).length
}

test('standing exposes the player over a crate, crouching protects them, and movement slides along it', () => {
  const m = new Mission()
  advance(m, 0.6, { right: -1 })
  advance(m, 2, { forward: 1 })
  const stopped = m.player.z
  assert.ok(stopped > 26.6 && stopped < 27.1)
  assert.ok(m.canSee(m.player, point(-2.7, 1.64, 24)))
  advance(m, 0.5, { crouch: true, right: 1, forward: 1 })
  assert.equal(m.player.z, stopped)
  assert.ok(m.player.x > -2)
  assert.equal(m.canSee(m.player, point(m.player.x, 1, 24)), false)
  advance(m, 0.8, { right: 1, forward: 1 })
  assert.ok(m.player.z < stopped - 1)
})

test('a passing train blocks shots between platform and tracks in both directions', () => {
  for (const [x, dx] of [
    [8, 1],
    [14, -1],
  ]) {
    const cast = (train, height = 2) => raycast(point(x, height, 0), point(dx, 0, 0), train, 6)
    assert.equal(cast(0), 6)
    assert.ok(cast(1) < 2)
    assert.equal(cast(1, 4.5), 6)
    assert.equal(cast(2), 6)
  }
})

test('aim settles, a burst kicks the rifle, and manual reload consumes only the missing rounds', () => {
  const m = new Mission()
  const reserve = m.reserve
  advance(m, 0.4, { aim: true })
  assert.ok(m.aim > 0.99)
  advance(m, 0.25, { fire: true, aim: true })
  assert.ok(m.shots > 1 && m.kick > 0 && m.pitch > 0)
  assert.equal(m.ammo, magazine - m.shots)
  const shots = m.shots
  advance(m, 0.5, { reload: true, fire: true })
  assert.ok(m.reload > 0 && m.aim < 0.01)
  assert.equal(m.shots, shots)
  assert.equal(m.reserve, reserve)
  advance(m, reloadTime)
  assert.equal(m.ammo, magazine)
  assert.equal(m.reserve, reserve - shots)
  assert.equal(countSound(m, 'rack'), 1)
})

test('emptying the magazine starts exactly one automatic reload', () => {
  const m = new Mission()
  const reserve = m.reserve
  advance(m, 3.3, { fire: true })
  assert.equal(m.ammo, 0)
  assert.ok(m.reload > 0)
  advance(m, reloadTime)
  assert.equal(m.ammo, magazine)
  assert.equal(m.reserve, reserve - magazine)
  assert.equal(countSound(m, 'reload'), 1)
})

test('a grenade leaves the hand after wind-up, bounces and detonates once', () => {
  const m = new Mission()
  m.pitch = -0.35
  const before = m.grenades
  advance(m, 0.1, { grenade: true })
  assert.equal(m.grenades, before - 1)
  assert.equal(m.bombs.length, 0)
  advance(m, 0.4)
  assert.equal(m.bombs.length, 1)
  assert.ok(m.bombs[0].p.z < m.player.z)
  advance(m, 2)
  assert.equal(m.bombs.length, 0)
  assert.ok(countSound(m, 'bounce') > 0)
  assert.equal(countSound(m, 'blast'), 1)
  assert.ok(m.frags > 0)
})

test('walking over a supply case replenishes inventory once', () => {
  const m = new Mission()
  const { grenades, reserve } = m
  advance(m, 1.35, { right: 1, grenade: true })
  advance(m, 2.25, { forward: 1 })
  assert.ok(m.collected.has(0))
  assert.equal(m.grenades, grenades)
  assert.ok(m.reserve > reserve)
  advance(m, 1, { grenade: true })
  assert.equal(m.grenades, grenades - 1)
  assert.equal(countSound(m, 'supply'), 1)
})

test('an undefended player dies and later input cannot restart a finished mission', () => {
  const m = new Mission()
  advance(m, 60)
  assert.equal(m.status, 'lost')
  assert.equal(m.hp, 0)
  assert.equal(countSound(m, 'lost'), 1)
  const time = m.time
  advance(m, 1, { forward: 1, fire: true, interact: true })
  assert.equal(m.time, time)
  assert.equal(m.shots, 0)
})

// Move using local controls while tracking a visible drone. Yaw and pitch are
// the same mouse inputs used by the game. Limit turn rate to 270 degrees/sec.
function follow(m, x, z, fight, step) {
  const p = m.player
  const keys = controls()
  const target = fight && m.targets.find((e) => (e !== m.boss || m.power === 2) && m.canSee(p, e))
  if (target) {
    const yaw = Math.atan2(target.x - p.x, p.z - target.z) - m.yaw
    const pitch = Math.asin((target.y - p.y) / distance(p, target)) - m.pitch
    const turn = (d) => Math.sign(d) * Math.min(Math.abs(d), 1.5 * Math.PI * step)
    const delta = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    m.yaw += turn(delta)
    m.pitch += turn(pitch)
    keys.aim = true
    keys.fire = Math.hypot(delta, pitch) < 0.015
  } else if (m.ammo < magazine / 2) keys.reload = true
  const dx = x - p.x,
    dz = z - p.z
  const length = Math.hypot(dx, dz)
  if (length > 0.15) {
    keys.right = (dx * Math.cos(m.yaw) + dz * Math.sin(m.yaw)) / length
    keys.forward = (dx * Math.sin(m.yaw) - dz * Math.cos(m.yaw)) / length
    keys.sprint = !target
  }
  keys.interact = !!m.nearby && (m.nearby !== 'repair' || m.busHP < 70)
  m.tick(keys, step)
}

for (const [difficulty, hz] of [
  ['recruit', 30],
  ['standard', 60],
  ['veteran', 120],
]) {
  for (const rescue of [false, true]) {
    test(`complete ${difficulty} at ${hz} Hz ${rescue ? 'with' : 'without'} the radio`, (t) => {
      const m = new Mission(difficulty)
      const at = (x, z) => Math.hypot(m.player.x - x, m.player.z - z) < 0.25
      function walk(x, z, until = () => at(x, z), fight = true) {
        const deadline = m.time + 90
        while (m.status === 'playing' && !until() && m.time < deadline) follow(m, x, z, fight, 1 / hz)
        assert.ok(
          until(),
          `Route blocked at (${m.player.x}, ${m.player.z}), power ${m.power}, ${m.status}, ${m.enemies.length} drones`,
        )
      }
      // Reach the first panel early and verify that fighting cannot be skipped.
      walk(0, 14.5, undefined, false)
      walk(-6.8, 14.5, undefined, false)
      assert.equal(m.nearby, 'locked')
      assert.equal(m.power, 0)
      // Step out from behind the relay housing to expose drones.
      for (let i = 0; !m.power && i < 5; i++) {
        walk(-2, 14.5)
        walk(-6.8, 14.5)
      }
      assert.equal(m.power, 1)
      assert.equal(m.hp, 100)
      walk(8.25, 14.5)
      walk(8.25, -16, () => m.power === 2)
      const powered = m.time
      assert.equal(countSound(m, 'power'), 2)
      assert.equal(m.canBoard, false)
      walk(8.25, -34)
      if (rescue) {
        walk(-7.55, -34, () => m.recovered)
        walk(8.25, -34)
      }
      assert.equal(m.nearby, 'wait')
      walk(8.25, -34, () => m.status === 'won')
      assert.ok(m.time - powered >= arrivalTime - 1 / hz)
      assert.equal(m.train, 1)
      assert.equal(m.recovered, rescue)
      assert.equal(countSound(m, 'radio'), Number(rescue))
      assert.equal(countSound(m, 'won'), 1)
      assert.ok(m.frags >= 20 && m.score > 0)
      t.diagnostic(`${m.time.toFixed(1)}s, ${m.frags} drones, ${m.shots} shots, ${Math.ceil(m.hp)} HP`)
    })
  }
}

test('hitting the illuminated lens does more damage than a hull hit', () => {
  const fireAt = (offset) => {
    const m = new Mission()
    const p = m.player
    const e = m.enemies[0]
    m.yaw = Math.atan2(e.x - p.x + offset, p.z - e.z)
    m.pitch = Math.atan2(e.y - p.y, Math.hypot(e.x - p.x, e.z - p.z))
    m.tick({ ...controls(), fire: true }, dt)
    assert.equal(m.hits, 1)
    return e.maxHp - e.hp
  }
  assert.ok(fireAt(0) > fireAt(0.39))
})

test('the last empty magazine restores supply sources when all kits are spent', () => {
  const m = new Mission()
  m.collected = new Set([0, 1, 2])
  m.reserve = 0
  m.ammo = 1
  advance(m, 0.2, { fire: true })
  assert.equal(m.collected.size, 0)
  assert.equal(m.ammo, 0)
  advance(m, 1.35, { right: 1 })
  advance(m, 2.25, { forward: 1 })
  advance(m, reloadTime)
  assert.ok(m.collected.has(0))
  assert.equal(m.ammo, magazine)
})

test('sliding requires a sprint and ends on release', () => {
  const m = new Mission()
  advance(m, 0.1, { forward: 1, crouch: true })
  assert.equal(m.slideTime, 0)
  advance(m, 0.45, { forward: 1, sprint: true })
  const z = m.player.z
  advance(m, 0.2, { forward: 1, crouch: true })
  assert.ok(m.slideTime > 0 && m.crouch > 0.9 && z - m.player.z > 1.2)
  advance(m, 0.1)
  assert.equal(m.slideTime, 0)
})

test('recoil settles after a single shot and static impacts leave a surface mark', () => {
  const m = new Mission()
  m.pitch = -0.7
  m.tick({ ...controls(), fire: true }, dt)
  const initial = m.pitch
  advance(m, 0.6)
  assert.ok(m.pitch < initial && m.pitch > -0.7)
  const mark = m.events.find((e) => e.type === 'mark')
  assert.equal(mark.normal.y, 1)
  assert.ok(Math.abs(mark.at.y) < 0.001)
})

test('the flashlight interrupts a close range lock, then the sensor must cool down', () => {
  const m = new Mission('standard', 2)
  const e = m.enemies[0]
  m.yaw = Math.atan2(e.x - m.player.x, m.player.z - e.z)
  m.pitch = Math.atan2(e.y - m.player.y, Math.hypot(e.x - m.player.x, m.player.z - e.z))
  advance(m, 0.1, { light: true })
  assert.equal(m.flashlight, false)
  assert.equal(e.stun, 0)
  advance(m, 0.1, { light: true })
  assert.ok(e.stun > 1 && !e.target)
  advance(m, 2)
  assert.ok(!e.stun && e.sensorCooldown > 0)
})

test('a convoy cannot drive through the player, and repair charges are limited', () => {
  const m = new Mission('standard', 3)
  m.player = point(0, 1.64, m.busZ - 3.9)
  m.busHP = 60
  m.tick({ ...controls(), interact: true }, dt)
  assert.equal(m.busHP, 98)
  assert.equal(m.repairs, 2)
  advance(m, 0.3)
  assert.equal(m.busZ, 36)
  m.busHP = 0
  advance(m, 1)
  assert.equal(m.status, 'lost')
})

test('the Warden is immune until both pylons are down. Leaving a telegraphed blast prevents damage', () => {
  const m = new Mission('standard', 4)
  const b = m.boss
  const p = m.player
  m.pitch = Math.atan2(b.y - p.y, p.z - b.z)
  m.tick({ ...controls(), fire: true }, dt)
  assert.ok(m.hits > 0)
  assert.equal(b.hp, b.maxHp)
  assert.equal(m.canBoard, false)
  advance(m, 4.1)
  assert.ok(b.target)
  const hp = m.hp
  advance(m, 1.9, { right: 1 })
  assert.equal(b.target, null)
  assert.equal(m.hp, hp)
})

function route(m, x, z, done = () => Math.hypot(m.player.x - x, m.player.z - z) < 0.34, limit = 32) {
  const deadline = m.time + limit
  while (m.status === 'playing' && !done() && m.time < deadline) follow(m, x, z, true, dt)
  assert.ok(
    done(),
    'Blocked ' +
      JSON.stringify({
        chapter: m.chapter,
        hp: m.hp,
        at: m.player,
        x,
        z,
        power: m.power,
        time: m.time,
        enemies: m.enemies.length,
        bus: m.busZ,
        boss: m.boss?.hp,
      }),
  )
}
for (const level of ['recruit', 'standard', 'veteran']) {
  test('recover fuses and reach street level on ' + level, (t) => {
    const m = new Mission(level, 2)
    for (const [x, z] of [
      [0.9, 26],
      [0.9, 17],
      [-6.7, 17],
      [-3, 14],
      [-1.7, 10],
      [5.6, 9],
      [5.6, 1],
      [3, -1],
      [3, -6],
      [5, -7],
      [6.6, -12],
      [4.7, -12],
      [4.7, -17],
      [2, -20],
      [0, -23],
      [-1, -32],
      [0, -38],
    ])
      route(m, x, z)
    assert.equal(m.power, 2)
    route(m, 0, -41, () => m.status === 'won')
    assert.equal(m.eta, 0)
    t.diagnostic('Mall ' + m.time.toFixed(1) + 's')
  })
  test('escort bus and return to it after five ambushes on ' + level, (t) => {
    const m = new Mission(level, 3)
    while (m.status === 'playing' && m.time < 120) {
      const pass = m.enemies.length && !m.enemies.some((e) => m.canSee(m.player, e))
      const flank = m.enemies[0]?.z > m.busZ ? 7 : -7
      follow(m, 3.5, m.busZ + (pass ? flank : 1), true, dt)
    }
    assert.equal(
      m.busZ,
      -44,
      'Ambush position ' + JSON.stringify([m.player, m.busHP, m.hp, m.enemies.map(({ x, z }) => [x, z])]),
    )
    assert.equal(m.frags, 20)
    assert.equal(m.status, 'won')
    t.diagnostic('Boulevard ' + m.time.toFixed(1) + 's')
  })
  test('disable pylons, hit the Warden and extract on ' + level, (t) => {
    const m = new Mission(level, 4)
    for (const [x, z] of [
      [1.7, 35],
      [1.7, 18],
      [-7, 17],
      [-3, 16],
      [-3, 7],
      [-2, 0],
      [7, 0],
      [7, -6],
    ])
      route(m, x, z)
    assert.equal(m.power, 2)
    for (let k = 0; k < 10 && m.boss; k++) route(m, k % 2 ? 6 : 0, -10)
    assert.equal(m.boss, null)
    for (const [x, z] of [
      [0, -10],
      [0, -18],
      [-2, -21],
      [-2, -29],
      [0, -31],
      [0, -40],
    ])
      route(m, x, z)
    route(m, 0, -42, () => m.status === 'won')
    t.diagnostic('Bridge ' + m.time.toFixed(1) + 's')
  })
}

test('the carrier loses its escort and cannot fire again during its fall', () => {
  const m = new Mission('standard', 4)
  m.power = 2
  m.boss.hp = 1
  m.boss.target = { ...m.player }
  m.pitch = Math.atan2(m.boss.y - m.player.y, m.player.z - m.boss.z)
  m.tick({ ...controls(), fire: true }, dt)
  assert.equal(m.boss, null)
  assert.ok(m.wreck)
  assert.equal(m.targets.length, 0)
  assert.equal(m.destination, m.area.finish)
  advance(m, 1.5)
  assert.equal(m.wreck, null)
  assert.equal(m.hp, 100)
  assert.equal(countSound(m, 'blast'), 2)
})

test('the bus waits for a distant escort and shields the player from shots across the road', () => {
  const m = new Mission('standard', 3)
  m.wave = 1
  m.player = point(4, 1.64, 55)
  advance(m, 2)
  assert.equal(m.busZ, 36)
  const across = (z) => m.canSee(point(-5, 1.6, z), point(5, 1.6, z))
  assert.equal(across(36), false)
  m.player = point(3, 1.64, 36)
  advance(m, 2)
  assert.ok(m.busZ < 30)
  assert.equal(across(36), true)
  assert.equal(across(m.busZ), false)
})

test('the mall shutter cannot be bypassed before the fuses and countdown', () => {
  const m = new Mission('standard', 2)
  m.player = point(0, 1.64, -41)
  m.tick({ ...controls(), interact: true }, dt)
  assert.equal(m.status, 'playing')
  m.power = 2
  assert.equal(m.nearby, 'wait')
  m.tick({ ...controls(), interact: true }, dt)
  assert.equal(m.status, 'playing')
  assert.ok(m.eta > 17)
})

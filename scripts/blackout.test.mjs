import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { beforeEach, test } from 'node:test'
import ts from 'typescript'

// Load the dependency-free simulation directly on Node 20, without Next or WebGL.
const source = await readFile(new URL('../src/blackout/mission.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const {
  Mission,
  stationTubes,
  controls,
  distance,
  point,
  raycast,
  magazine,
  reloadTime,
  arrivalTime,
  defaultLoadout,
  parseLoadout,
  gunStats,
  rangeTargets,
  bladeTarget,
  roadSteps,
  bridgeSteps,
  gateSwitch,
  gateZ,
  bootsPickup,
} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))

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

test('a single tap during a sprint fires exactly once as each gun comes up', () => {
  for (const gun of ['rifle', 'pistol']) {
    const m = new Mission()
    advance(m, 0.6, { select: gun })
    const run = { forward: 1, sprint: true }
    advance(m, 0.4, run)
    assert.ok(m.sprint > 0.95)
    advance(m, dt, { ...run, fire: true, press: true })
    assert.equal(m.shots, 0)
    advance(m, 0.4, run)
    assert.equal(m.shots, 1)
    assert.ok(m.sprint > 0.95)
  }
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
function follow(m, x, z, fight, step, climb = false) {
  const p = m.player
  const keys = controls()
  const dodging = m.waveETA < 0.68 && m.waveETA > 0
  keys.jump = !m.transforming && (climb || dodging) && (m.grounded || (!m.boosted && m.velocity < 1.6))
  const target = fight && m.targets.find((e) => (e !== m.boss || m.coreExposed) && m.canSee(p, e))
  if (target) {
    const yaw = Math.atan2(target.x - p.x, p.z - target.z) - m.yaw
    const pitch = Math.asin((target.y - p.y) / distance(p, target)) - m.pitch
    const turn = (d) => Math.sign(d) * Math.min(Math.abs(d), 1.5 * Math.PI * step)
    const delta = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    m.yaw += turn(delta)
    m.pitch += turn(pitch)
    // Keep full movement speed to break an artillery lock or dodge a rocket.
    keys.aim = !(m.inBlastZone || m.missileETA < 1.2)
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
      walk(8.25, -21.8)
      walk(-7.1, -21.8)
      assert.equal(m.routed, true)
      walk(-5.8, -21.8)
      walk(-5.8, -28)
      walk(-7.5, -28)
      if (rescue) {
        walk(-7.55, -34, () => m.recovered)
        walk(-7.5, -30)
      } else walk(-7.5, -30)
      walk(-3, -30)
      walk(-3, -33.6)
      walk(8.25, -33.6)
      walk(8.25, -34)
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
  const m = new Mission('standard', 4)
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
  const m = new Mission('standard', 5)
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
// Cross the course using only direction and two distinct jump presses.
function climbRoute(m, steps) {
  for (const [index, [x, z]] of steps.entries()) {
    const start = m.time
    while (m.time - start < 4 && m.status === 'playing' && (m.stepIndex !== index || !m.grounded)) {
      follow(m, x, z, false, dt, true)
    }
    assert.ok(
      m.grounded && m.stepIndex === index,
      'Missed ' + index + ' ' + JSON.stringify([m.player, m.hp, m.stepIndex, m.height, m.time]),
    )
    assert.equal(m.height, steps[index][3])
  }
}
for (const level of ['recruit', 'standard', 'veteran']) {
  test('recover fuses and escort the shelter group on ' + level, (t) => {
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
      [-6.5, -20],
      [-3, -22],
      [0, -23],
    ])
      route(m, x, z)
    assert.equal(m.power, 2)
    assert.equal(m.rescued, true)
    route(m, 0, -23, () => m.evacStep >= 2 && !m.holdForDrones)
    route(m, -0.6, -29)
    route(m, -0.6, -33, () => m.evacStep >= 5 && !m.holdForDrones)
    route(m, 1.2, -37)
    route(m, 0, -41, () => m.status === 'won')
    assert.equal(m.eta, 0)
    t.diagnostic('Mall ' + m.time.toFixed(1) + 's')
  })
  test('defend the three hostages and reach Exit 4 on ' + level, (t) => {
    const m = new Mission(level, 3)
    for (const [x, z] of [
      [0, 14],
      [0, 6],
      [-3, 4],
      [-3, 3],
    ])
      route(m, x, z)
    assert.equal(m.freedom, 1)
    while (m.time < 70 && m.status === 'playing' && m.freedom === 1) {
      const left = Math.floor(m.time / 4) % 2
      follow(m, left ? -3 : 3, 4, true, dt)
    }
    assert.equal(m.freedom, 2)
    assert(m.hostageHP > 0)
    assert.equal(m.frags, 17)
    for (const [x, z] of [
      [1.9, 4],
      [2.7, 0],
      [2.7, -5],
      [1, -13],
      [1, -18],
    ])
      route(m, x, z)
    route(m, 0, -23, () => m.status === 'won')
    t.diagnostic('Hall ' + m.time.toFixed(1) + 's · ' + m.hostageHP + ' crew HP')
  })
  test('escort bus and return to it after five ambushes on ' + level, (t) => {
    const m = new Mission(level, 4)
    // Walk around the bus when a drone takes cover on the far side.
    function escort() {
      const pass = m.enemies.length && !m.enemies.some((e) => m.canSee(m.player, e))
      const flank = m.enemies[0]?.z > m.busZ ? 7 : -7
      follow(m, 3.5, m.busZ + (pass ? flank : 1), true, dt)
    }
    while (m.status === 'playing' && !m.atGate && m.time < 32) escort()
    assert(m.atGate)
    route(m, 4, 25)
    assert(m.boots)
    route(m, 6, 24)
    climbRoute(m, roadSteps)
    route(m, gateSwitch.x, gateSwitch.z, () => m.gateOpen)
    assert(m.gateOpen)
    route(m, 3.5, 25)
    while (m.status === 'playing' && m.time < 120) escort()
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
    const m = new Mission(level, 5)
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
    route(m, 7, -6, () => m.bossPhase === 1)
    assert.equal(m.rebootPylon, 0)
    const path = [
      [-7, 17],
      [-3, 16],
      [-3, 7],
      [-2, 0],
      [7, 0],
      [7, -6],
    ]
    for (const [x, z] of path.slice(0, -1).reverse()) route(m, x, z)
    for (const [x, z] of path.slice(1, 3)) route(m, x, z)
    route(m, -3, 7, () => m.bossPhase === 2)
    assert.equal(m.rebootPylon, 1)
    assert.ok(m.collapseAge >= 0)
    assert(countSound(m, 'boost') > 0 && countSound(m, 'swing') > 0, 'First surge crossed before the bridge fell')
    // The east span now blocks the original approach. Follow the intact seam.
    for (const [x, z] of [
      [-2, 0],
      [0, -3.6],
      [7, -3.6],
      [7, -6],
    ])
      route(m, x, z)
    route(m, 7, -6, () => m.power === 2)
    assert.equal(m.power, 2)
    assert(!m.coreExposed)
    route(m, 8.4, -6)
    route(m, 8.4, -10)
    climbRoute(m, bridgeSteps)
    assert(m.coreExposed)
    route(m, 5.2, -20.9, () => !m.boss)
    assert.equal(m.boss, null)
    for (const [x, z] of [
      [0, -20],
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
  const m = new Mission('standard', 5)
  m.power = 2
  m.bossPhase = 2
  m.boss.hp = 1
  perch(m)
  m.boss.target = { ...m.player }
  m.yaw = Math.atan2(m.boss.x - m.player.x, m.player.z - m.boss.z)
  m.pitch = Math.asin((m.boss.y - m.player.y) / distance(m.boss, m.player))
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
  const m = new Mission('standard', 4)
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
  assert.equal(m.eta, 3.5)
  assert.equal(m.evacDistance, 0)
})

function equip(m, select) {
  advance(m, 0.41, { select })
  assert.equal(m.weapon, select)
  assert.equal(m.ready, 1)
}

test('weapon selection lowers before drawing and does not spend ammo while holstered', () => {
  const m = new Mission()
  advance(m, 0.1, { select: 'pistol', fire: true })
  assert.equal(m.weapon, 'rifle')
  assert.ok(m.ready < 0.5)
  assert.equal(m.ammo, 30)
  assert.equal(m.shots, 0)
  advance(m, 0.1, { select: 'knife' })
  assert.equal(m.weapon, 'knife')
  assert.ok(m.ready < 0.5)
  advance(m, 0.25, { aim: true, reload: true })
  assert.equal(m.aim, 0)
  assert.equal(m.reload, 0)
  assert.equal(countSound(m, 'draw'), 1)
})

test('a pistol press fires once even when held, with independent ammunition and a shorter reload', () => {
  const m = new Mission()
  m.ammo = 17
  m.reserve = 66
  equip(m, 'pistol')
  assert.deepEqual([m.ammo, m.reserve], [12, 48])
  advance(m, 0.65, { fire: true, aim: true })
  assert.equal(m.shots, 1)
  assert.equal(m.ammo, 11)
  assert.ok(m.aim > 0.97)
  advance(m, 0.05)
  advance(m, 0.2, { fire: true })
  assert.equal(countSound(m, 'pistol'), 2)
  advance(m, 1.3, { reload: true })
  assert.deepEqual([m.ammo, m.reserve], [12, 46])
  equip(m, 'rifle')
  assert.deepEqual([m.ammo, m.reserve], [17, 66])
  equip(m, 'pistol')
  assert.deepEqual([m.ammo, m.reserve], [12, 46])
})

test('switching mid-reload never awards a magazine and does not change grenade flight', () => {
  const m = new Mission()
  m.ammo = 5
  advance(m, 0.35, { reload: true })
  assert.ok(m.reload)
  equip(m, 'pistol')
  advance(m, 0.2, { grenade: true })
  advance(m, 0.12, { select: 'knife' })
  assert.equal(m.bombs.length, 1)
  assert.equal(m.weapon, 'pistol')
  advance(m, 0.75)
  assert.equal(m.weapon, 'knife')
  assert.equal(m.bombs.length, 1)
  equip(m, 'rifle')
  assert.deepEqual([m.ammo, m.reserve], [5, 150])
  assert.equal(m.reload, 0)
})

test('a pistol lens hit downs a scout in one round on veteran', () => {
  const m = new Mission('veteran')
  equip(m, 'pistol')
  const e = m.enemies[0]
  Object.assign(e, { x: 0, y: m.player.y, z: 26, yaw: 0 })
  m.tick({ ...controls(), fire: true }, dt)
  assert.equal(m.frags, 1)
  assert.equal(m.hits, 1)
  assert.equal(m.critical, true)
  assert.equal(m.enemies.includes(e), false)
})

test('knife contact follows the swing, chains alternate, and missed swings do not inflate firearm accuracy', () => {
  const m = new Mission()
  equip(m, 'knife')
  const e = m.enemies[0]
  Object.assign(e, { x: 0, y: 1.9, z: 31.3, target: { ...m.player }, charge: 0.01 })
  advance(m, 0.1, { fire: true })
  assert.equal(m.strike, 0)
  assert.equal(m.frags, 0)
  advance(m, 0.12, { fire: true })
  assert.equal(m.frags, 1)
  assert.equal(m.shots, 0)
  assert.equal(m.hits, 0)
  assert.equal(countSound(m, 'cut'), 1)
  advance(m, 0.32, { fire: true })
  assert.equal(m.strike, 1)
  advance(m, 0.4)
  assert.equal(m.frags, 1)
  assert.equal(m.accuracy, 0)
  assert.equal(m.events.filter((e) => e.type === 'tracer' && !e.hostile).length, 0)
})

test('a thrust closes distance while a slash cannot reach a distant or rear target', () => {
  const m = new Mission()
  equip(m, 'knife')
  const [a, b] = m.enemies
  Object.assign(a, { x: 0, y: 2, z: 29.35, target: { ...m.player }, charge: 0.01, hp: 300 })
  Object.assign(b, { x: 0, y: 2, z: 34.5, target: { ...m.player }, charge: 0.01 })
  advance(m, 0.46, { fire: true })
  assert.equal(a.hp, 300)
  assert.equal(b.hp, b.maxHp)
  advance(m, 0.45)
  Object.assign(a, { x: 0, y: 2, z: 29.35, target: { ...m.player }, charge: 0.01 })
  advance(m, 0.32, { thrust: true })
  assert.equal(m.strike, 2)
  assert.ok(m.player.z < 32 && m.player.z > 31.8)
  assert.equal(m.enemies.includes(a), false)
})

test('knife thrust cannot travel or hit a target through a fuse cabinet', () => {
  const m = new Mission('standard', 2)
  equip(m, 'knife')
  m.player = point(-6.8, 1.64, 16)
  const e = m.enemies[0]
  Object.assign(e, { x: -6.8, y: 1.72, z: 14, target: { ...m.player }, charge: 0.01 })
  advance(m, 0.4, { thrust: true })
  assert.ok(m.player.z >= 15.74)
  assert.equal(e.hp, e.maxHp)
  assert.equal(m.events.filter((e) => e.type === 'burst' && e.size === 0.22).length, 1)
})

test('supply cases restock both guns while the knife is out', () => {
  const m = new Mission()
  m.reserve = 0
  equip(m, 'pistol')
  m.reserve = 0
  equip(m, 'knife')
  m.player = point(6, 1.64, 23)
  advance(m, 0.04)
  equip(m, 'pistol')
  assert.equal(m.reserve, 24)
  equip(m, 'rifle')
  assert.equal(m.reserve, 60)
})

test('loadouts validate each part without importing invalid values or stored stats', () => {
  const stock = defaultLoadout()
  for (const raw of [null, false, 'broken', [], { rifle: 7, pistol: [] }]) {
    assert.deepEqual(parseLoadout(raw), stock)
  }
  const parts = parseLoadout({
    rifle: { optic: 'reflex', muzzle: 'unknown', magazine: 999, finish: 'sand', capacity: 999 },
    pistol: { optic: true, muzzle: 'brake', magazine: 'quick', finish: 'unknown' },
  })
  assert.deepEqual(parts.rifle, { ...stock.rifle, optic: 'reflex', finish: 'sand' })
  assert.deepEqual(parts.pistol, { ...stock.pistol, muzzle: 'brake', magazine: 'quick' })
  assert.equal(gunStats('rifle', parts.rifle).capacity, 30)
  const m = new Mission('standard', 1, parts)
  parts.rifle.optic = 'standard'
  assert.equal(m.parts.optic, 'reflex')
  assert.deepEqual(m.stats, gunStats('rifle', m.parts))
  equip(m, 'pistol')
  assert.deepEqual(m.parts, parts.pistol)
  assert.deepEqual(m.stats, gunStats('pistol', m.parts))
  equip(m, 'knife')
  assert.equal(m.capacity, 0)
  assert.equal(m.parts.optic, 'reflex')
})

test('extended magazines draw their extra rounds from reserves and preserve partial reload counts', () => {
  const kit = defaultLoadout()
  kit.rifle.magazine = kit.pistol.magazine = 'extended'
  const m = new Mission('standard', 2, kit)
  assert.deepEqual([m.capacity, m.ammo, m.reserve], [40, 40, 140])
  m.ammo = 5
  m.reserve = 8
  advance(m, 1.82, { reload: true })
  assert.equal(m.ammo, 5)
  assert.ok(m.reload > 0)
  advance(m, 0.33)
  assert.deepEqual([m.ammo, m.reserve], [13, 0])
  equip(m, 'pistol')
  assert.deepEqual([m.capacity, m.ammo, m.reserve], [18, 18, 42])
  m.ammo = 0
  advance(m, 1.24)
  assert.ok(m.reload > 0)
  advance(m, 0.25)
  assert.deepEqual([m.ammo, m.reserve], [18, 24])
  equip(m, 'rifle')
  assert.deepEqual([m.ammo, m.reserve], [13, 0])
})

for (const gun of ['rifle', 'pistol']) {
  function fitted(parts) {
    const kit = defaultLoadout()
    Object.assign(kit[gun], parts)
    const m = new Mission('standard', 1, kit)
    if (gun === 'pistol') equip(m, gun)
    return m
  }

  test(gun + ' workbench stats match shot spread, recoil and flash in combat', () => {
    Math.random.mock.mockImplementation(() => 0.75)
    function shot(parts) {
      const m = fitted(parts)
      m.tick({ ...controls(), fire: true, forward: 1 }, dt)
      const { to } = m.events.find((e) => e.type === 'tracer')
      const angle = Math.atan2(to.x - m.player.x, m.player.z - to.z)
      return { angle, pitch: m.pitch, kick: m.kick, flash: m.flash }
    }
    const stock = shot({})
    assert.deepEqual(shot({ finish: 'arctic' }), stock)
    for (const parts of [{ muzzle: 'brake' }, { muzzle: 'suppressor' }, { magazine: 'quick' }]) {
      const tuned = shot(parts)
      const stats = gunStats(gun, { ...defaultLoadout()[gun], ...parts })
      assert.equal(tuned.flash, stats.flash)
      assert.equal(tuned.pitch, stock.pitch * stats.recoil)
      assert.equal(tuned.kick, stock.kick * stats.recoil)
      assert.ok(Math.abs(tuned.angle / stock.angle - stats.spread) < 1e-8)
    }
  })

  test(gun + ' ADS speed, reload duration and spread reflect part tradeoffs', () => {
    const stock = fitted({})
    const suppressed = fitted({ muzzle: 'suppressor' })
    const reflex = fitted({ optic: 'reflex' })
    const quick = fitted({ magazine: 'quick' })
    for (const m of [stock, suppressed, reflex]) advance(m, 0.08, { aim: true })
    assert.ok(suppressed.aim < stock.aim && stock.aim < reflex.aim)
    assert.equal(suppressed.stats.flash, 0.23)
    assert.ok(quick.stats.spread > stock.stats.spread)
    for (const m of [stock, quick]) {
      m.ammo -= 3
      advance(m, stock.stats.reload * 0.88, { reload: true })
    }
    assert.equal(quick.ammo, quick.capacity)
    assert.equal(stock.ammo, stock.capacity - 3)
  })
}

test('the range equips an isolated draft and stays at the firing line without campaign events', () => {
  const draft = defaultLoadout()
  Object.assign(draft.pistol, { optic: 'reflex', muzzle: 'brake', magazine: 'extended', finish: 'arctic' })
  const m = new Mission('standard', 1, draft, 'pistol')
  assert.equal(m.weapon, 'pistol')
  assert.deepEqual(m.parts, draft.pistol)
  draft.pistol.magazine = 'standard'
  assert.equal(m.ammo, 18)
  assert.equal(m.parts.magazine, 'extended')
  advance(m, 75, { forward: 1, right: 1, sprint: true, crouch: true, jump: true, interact: true, grenade: true })
  assert.deepEqual(m.player, point(0, 1.64, 0))
  assert.equal(m.status, 'playing')
  assert.equal(m.nearby, null)
  assert.deepEqual([m.noticeTime, m.power, m.train, m.grenades, m.score], [0, 0, 0, 0, 0])
  assert.deepEqual([m.events.length, m.enemies.length, m.bombs.length, m.range.impacts.length], [0, 0, 0, 0])
  assert.equal(new Mission().range, undefined)
})

test('range scoring, tracers and decals use the exact circular face of each target', () => {
  Math.random.mock.mockImplementation(() => 0.5)
  for (const target of rangeTargets) {
    for (const [fraction, points] of [
      [0.19, 10],
      [0.2, 10],
      [0.21, 5],
      [0.59, 5],
      [0.6, 5],
      [0.61, 1],
      [0.99, 1],
      [1, 1],
      [1.01, 0],
    ]) {
      const m = new Mission('standard', 1, defaultLoadout(), 'rifle')
      const shift = (fraction * target.radius) / Math.SQRT2
      const x = target.x + shift
      m.yaw = Math.atan2(x, -target.z)
      m.pitch = Math.atan2(target.y + shift - m.player.y, Math.hypot(x, target.z))
      advance(m, dt, { fire: true })
      const mark = m.events.find((e) => e.type === 'mark')
      const tracer = m.events.find((e) => e.type === 'tracer')
      assert.deepEqual(mark.at, tracer.to)
      assert.equal(m.score, points)
      if (!points) {
        assert.equal(m.hits, 0)
        assert.equal(m.range.impacts.length, 0)
        assert.ok(tracer.to.z < target.z)
        continue
      }
      assert.ok(distance(tracer.to, point(x, target.y + shift, target.z)) < 1e-9)
      assert.deepEqual(mark.normal, point(0, 0, 1))
      assert.deepEqual(m.range.impacts, [{ ...mark.at, points, time: m.time }])
      assert.deepEqual([m.hits, m.shots, m.accuracy], [1, 1, 100])
      assert.deepEqual([m.hit, m.pointsTime, m.points, m.critical], [1, 1, points, points === 10])
      assert.equal(countSound(m, points === 10 ? 'critical' : 'impact'), 1)
    }
  }
})

test('off-target shots hit the range walls, ceiling and floor without scoring', () => {
  Math.random.mock.mockImplementation(() => 0.5)
  for (const [yaw, pitch, axis, value] of [
    [Math.PI / 2, 0, 'x', 10],
    [-Math.PI / 2, 0, 'x', -10],
    [Math.PI, 0, 'z', 3],
    [-0.22, 0, 'z', -23], // backstop between the 5 m and 10 m plates
    [0, 1.2, 'y', 5],
    [0, -1.2, 'y', 0],
  ]) {
    const m = new Mission('standard', 1, defaultLoadout(), 'pistol')
    m.yaw = yaw
    m.pitch = pitch
    advance(m, dt, { fire: true })
    const mark = m.events.find((e) => e.type === 'mark')
    assert.ok(Math.abs(mark.at[axis] - value) < 1e-9)
    assert.equal(mark.normal[axis], Math.sign(m.player[axis] - value))
    assert.deepEqual([m.shots, m.hits, m.accuracy, m.score], [1, 0, 0, 0])
  }
})

test('the range uses live ADS, recoil and reload timing but replenishes reserves indefinitely', () => {
  const kit = defaultLoadout()
  Object.assign(kit.pistol, { optic: 'reflex', muzzle: 'suppressor', magazine: 'quick' })
  const m = new Mission('standard', 1, kit, 'pistol')
  advance(m, 0.2, { aim: true })
  assert.ok(m.aim > 0.98)
  advance(m, dt, { aim: true, fire: true })
  assert.ok(m.pitch > 0 && m.kick > 0)
  assert.equal(m.flash, m.stats.flash)
  advance(m, 0.78, { reload: true })
  assert.equal(m.ammo, 11)
  advance(m, 0.2)
  assert.equal(m.ammo, 12)
  equip(m, 'rifle')
  advance(m, 40, { aim: true, fire: true })
  assert.ok(m.shots > 180)
  assert.ok(countSound(m, 'reload') >= 6)
  assert.equal(m.reserve, Infinity)
})

test('sustained practice keeps total score and bounds impact history', () => {
  Math.random.mock.mockImplementation(() => 0.5)
  const m = new Mission('standard', 1, defaultLoadout(), 'rifle')
  for (let n = 0; n < 100; n++) {
    m.pitch = 0
    advance(m, dt, { fire: true })
    advance(m, m.ammo ? 0.2 : 2)
  }
  assert.deepEqual([m.shots, m.hits, m.score], [100, 100, 1000])
  assert.equal(m.range.impacts.length, 96)
  assert.ok(m.range.impacts[0].time > dt)
})

test('the range knife pad reacts once per strike and preserves firearm stats and position', () => {
  const m = new Mission('standard', 1, defaultLoadout(), 'rifle')
  advance(m, dt, { fire: true })
  equip(m, 'knife')
  advance(m, 0.1, { fire: true })
  assert.equal(countSound(m, 'cut'), 0)
  advance(m, 0.1)
  assert.equal(countSound(m, 'cut'), 1)
  assert.ok(m.hit > 0 && !m.critical)
  const impact = m.range.impacts.at(-1)
  assert.equal(impact.z, bladeTarget.z)
  assert.equal(impact.points, 0)
  advance(m, 0.3)
  advance(m, 0.8, { thrust: true })
  assert.equal(countSound(m, 'cut'), 2)
  m.yaw = Math.PI
  advance(m, dt, { fire: true })
  advance(m, 0.5)
  assert.equal(countSound(m, 'cut'), 2)
  assert.deepEqual(m.player, point(0, 1.64, 0))
  assert.deepEqual([m.shots, m.hits, m.accuracy, m.score], [1, 1, 100, 10])
  const reset = new Mission('standard', 1, m.loadout, m.weapon)
  assert.equal(reset.weapon, 'knife')
  assert.deepEqual([reset.shots, reset.hits, reset.score, reset.range.impacts.length], [0, 0, 0, 0])
  equip(m, 'rifle')
  assert.equal(m.ammo, 29)
})
function duelist(role) {
  const m = new Mission()
  const e = m.enemies[0]
  m.enemies = [e]
  Object.assign(e, { x: 0, y: 2.25, z: role === 'sniper' ? 14 : 27, role, cooldown: 0 })
  return [m, e]
}
for (const [role, damage, time] of [
  ['interceptor', 19, 1.13],
  ['sniper', 28, 1.65],
]) {
  test('lock, strike and dodge ' + role, () => {
    for (const hz of [30, 60, 120]) {
      for (const dodge of [false, true]) {
        const [m, e] = duelist(role)
        const keys = controls(),
          dt = 1 / hz
        m.tick(keys, dt)
        assert(e.target)
        const target = { ...e.target }
        keys.right = +dodge
        for (let i = 0; i < Math.floor((time - 0.08) * hz); i++) m.tick(keys, dt)
        assert.equal(m.hp, 100)
        assert.deepEqual(e.target, target)
        assert(e.charge > 0.8)
        if (role === 'interceptor') assert(distance(target, e) < 2)
        else assert(distance(target, e) > 15)
        for (let i = 0; i < Math.ceil(0.15 * hz); i++) m.tick(keys, dt)
        assert.equal(m.hp, dodge ? 100 : 100 - damage)
        assert(!e.target)
        assert.equal(countSound(m, 'laser'), 1)
      }
    }
  })
  test('flashlight interrupts ' + role, () => {
    const m = new Mission('standard', 2)
    const e = m.enemies[0]
    m.enemies = [e]
    Object.assign(e, { role, target: { ...m.player }, charge: 0.5 })
    m.yaw = Math.atan2(e.x - m.player.x, m.player.z - e.z)
    m.pitch = Math.atan2(e.y - m.player.y, Math.hypot(e.x - m.player.x, m.player.z - e.z))
    advance(m, 1)
    assert(e.stun > 0)
    assert.equal(e.target, null)
    assert.equal(m.hp, 100)
  })
}
test('knife counter on dive', () => {
  const [m] = duelist('interceptor')
  m.weapon = m.selected = 'knife'
  advance(m, 0.85)
  advance(m, 0.2, { fire: true })
  assert.equal(m.frags, 1)
  assert.equal(m.hp, 100)
})

test('the train holds outside the station until C is set, and the log kit can only be opened once', () => {
  const m = new Mission()
  m.power = 2
  m.wave = 6
  m.enemies = []
  m.eta = 12.1
  advance(m, 1)
  assert.equal(m.eta, 12)
  assert.equal(m.canBoard, false)
  m.player = point(-7.1, 1.64, -22)
  assert.equal(m.nearby, 'turnout')
  advance(m, 0.2, { interact: true })
  assert.equal(m.routed, true)
  assert(m.eta < 12)
  m.player = point(3.4, 1.64, -35)
  m.hp = 25
  m.grenades = 0
  assert.equal(m.nearby, 'logbook')
  const score = m.score
  advance(m, 0.2, { interact: true })
  assert(m.logRead)
  assert.equal(m.hp, 100)
  assert.equal(m.grenades, 4)
  advance(m, 0.2, { interact: true })
  assert.equal(m.score, score + 400)
  advance(m, 12)
  assert(m.canBoard)
})
test('the shelter group waits in the dark, for a distant guide, and at a contested passage', () => {
  const m = new Mission('standard', 2)
  m.enemies = []
  m.power = 2
  m.player = { ...m.area.finish }
  advance(m, 0.5, { interact: true })
  assert(!m.rescued)
  assert.equal(m.status, 'playing')
  m.player = point(-7, 1.64, -20)
  assert.equal(m.nearby, 'shelter')
  advance(m, 0.5, { interact: true })
  assert(m.rescued)
  assert(m.evacDistance > 0)
  const dist = m.evacDistance
  advance(m, 0.4, { light: true })
  assert(!m.flashlight)
  assert.equal(m.evacDistance, dist)
  m.player = { ...m.area.finish }
  advance(m, 0.4, { light: true })
  assert(m.flashlight)
  assert.equal(m.evacDistance, dist)
  m.player = point(-3, 1.64, -22)
  m.enemies = []
  advance(m, 7)
  assert(m.holdForDrones)
  assert.equal(m.evacStep, 2)
  const stop = m.evacDistance
  advance(m, 0.3)
  assert.equal(m.evacDistance, stop)
  m.enemies = []
  advance(m, 0.3)
  assert(m.evacDistance > stop)
})
test('backup relays intercept overkill, heal and shield the Warden exactly once each, then trigger a counterattack', () => {
  const m = new Mission('standard', 5)
  m.power = 2
  const boss = m.boss
  for (const i of [0, 1]) {
    m.hurt(boss, boss.maxHp, true)
    assert.equal(m.rebootPylon, i)
    assert(m.pylonOnline(i))
    assert(!m.pylonOnline(1 - i))
    if (i === 1) advance(m, 4.3)
    const hp = boss.hp
    m.hurt(boss, 200, true)
    assert.equal(boss.hp, hp)
    m.enemies = []
    advance(m, 0.5)
    assert(boss.hp > hp)
    m.player = { ...m.area.nodes[i], y: 1.64 }
    advance(m, 0.6, { interact: true })
    assert.equal(m.rebootPylon, -1)
    assert.equal(m.power, 2)
    assert(!m.pylonOnline(i))
    assert(boss.target || m.missiles.length || m.waveCharge > 0)
  }
  const hp = boss.hp
  m.hurt(boss, boss.maxHp, true)
  assert.equal(boss.hp, hp)
  perch(m)
  m.hurt(boss, boss.maxHp, true)
  assert.equal(m.boss, null)
})
test('a sweep damages two drones, a thrust commits to one target for higher damage', () => {
  for (const stab of [false, true]) {
    const m = new Mission()
    equip(m, 'knife')
    m.enemies = m.enemies.slice(0, 2)
    m.enemies.forEach((e, i) =>
      Object.assign(e, { x: i * 0.7 - 0.35, y: 1.72, z: 31.2, hp: 500, target: { ...m.player }, charge: 0.01 }),
    )
    advance(m, 0.33, stab ? { thrust: true } : { fire: true })
    const hits = m.enemies.map((e) => 500 - e.hp).sort((a, b) => a - b)
    assert.deepEqual(hits, stab ? [0, 360] : [145, 145])
    assert.equal(countSound(m, 'cut'), 1)
  }
})

test('the station lift blocks gunfire, walking and a charging drone but leaves two open lanes', () => {
  const m = new Mission()
  m.player = point(-1.75, 1.64, -3)
  const enemy = m.enemies[0]
  m.enemies = [enemy]
  Object.assign(enemy, { x: -1.75, y: 1.8, z: -10.3, role: 'interceptor', target: { ...m.player }, charge: 0.53 })
  assert(!m.canSee(m.player, enemy))
  for (const x of [-4.8, 1.2]) assert(m.canSee(point(x, 1.64, -4), point(x, 1.64, -11)))
  advance(m, 0.5, { fire: true, forward: 1 })
  assert.equal(m.hits, 0)
  assert(m.player.z > -5.15)
  assert(enemy.z < -9.65)
  assert.equal(m.hp, 100)
})

// Enter through the same HP thresholds as a live weapon hit.
function woundedWarden(phase) {
  const m = new Mission('standard', 5)
  for (let i = 1; i <= phase; i++) {
    m.power = 2
    m.hurt(m.boss, m.boss.maxHp, true)
    assert.equal(m.boss.hp, Math.round(m.boss.maxHp * (i === 1 ? 0.66 : 0.33)))
  }
  m.enemies = []
  return m
}

test('missiles lock in sequence, respect the indicated radius, and reward moving after lock', () => {
  for (const dodge of [false, true]) {
    const m = woundedWarden(1)
    m.player = point(0, 1.64, 10)
    advance(m, 0.5)
    assert.equal(m.missiles.length, 5)
    assert(m.missiles[0].progress > 0 && m.missiles[1].progress < 0)
    const landing = { ...m.missiles[0].at }
    assert(m.missileETA > 1.3)
    advance(m, 1.2, { forward: +dodge })
    assert.deepEqual(m.missiles[0].at, landing)
    assert.equal(m.hp, 100)
    if (dodge) {
      assert(m.missiles[3].at.z < landing.z)
      assert(m.missileETA > 1 && m.missileETA < 1.55)
    }
    advance(m, 0.3, { forward: +dodge })
    assert.equal(m.hp, dodge ? 100 : 76)
    assert.equal(m.missiles.length, 4)
    assert.equal(countSound(m, 'blast'), 1)
  }
})
test('the transformation suspends control and combat, cancels the salvo and installs permanent collision', () => {
  const m = woundedWarden(1)
  advance(m, 0.5)
  assert(m.missiles.length)
  m.power = 2
  m.hurt(m.boss, m.boss.maxHp, true)
  assert(m.transforming)
  assert.equal(m.missiles.length, 0)
  const pos = point(1, 1.64, 14)
  m.player = { ...pos }
  const a = point(5, 1.62, 2),
    b = point(5, 1.62, -3)
  const c = point(-6, 1.62, -8),
    d = point(-6, 1.62, -13)
  assert(m.canSee(a, b) && m.canSee(c, d))
  const hp = m.boss.hp
  advance(m, 2.8, { fire: true, forward: 1, interact: true, jump: true })
  assert(!m.canSee(a, b) && m.canSee(c, d))
  advance(m, 1.3, { fire: true, right: 1, grenade: true })
  assert.deepEqual(m.player, pos)
  assert.equal(m.shots, 0)
  assert.equal(m.hp, 100)
  assert.equal(m.boss.hp, hp)
  assert.equal(m.power, 1)
  assert(!m.canSee(c, d))
  assert.equal(countSound(m, 'unfold'), 1)
  assert.equal(countSound(m, 'rupture'), 1)
  advance(m, 0.3)
  assert(!m.transforming && m.waveCharge > 0)
  m.player = { ...a }
  advance(m, 0.5, { forward: 1 })
  assert(m.player.z > 1.7)
  assert(m.canSee(point(0, 1.6, 2), point(0, 1.6, -4)))
  const retry = new Mission('standard', 5)
  assert(retry.canSee(a, b) && retry.canSee(c, d))
  assert.equal(retry.collapseAge, -1)
})
test('a falling span releases a player underneath it without pushing them over the railing', () => {
  for (const [x, z] of [
    [9.4, 0],
    [2.3, 1.35],
    [-9.4, -10],
    [-4.9, -8.31],
  ]) {
    const m = woundedWarden(2)
    m.player = point(x, 1.64, z)
    advance(m, 4.3)
    assert.equal(m.hp, 100)
    assert(Math.abs(m.player.x) < 9.5)
    const { x: px, z: pz } = m.player
    assert(px <= 1.37 || Math.abs(pz) >= 1.73)
    assert(px >= -3.97 || Math.abs(pz + 10) >= 2.13)
    advance(m, 0.2)
    assert.equal(m.player.x, px)
    assert.equal(m.player.z, pz)
  }
})
// A fixture for isolated hit and destruction tests. Campaign tests above
// actually jump onto the three slabs without placing the player by hand.
function perch(m) {
  if (!m.steps.length) for (const step of bridgeSteps) m.dropSpan(step, true)
  m.events = []
  const [x, z, , h] = bridgeSteps[2]
  m.player = point(x, h + 1.64, z)
  m.height = h
  m.velocity = 0
  m.support = m.steps[2]
}
test('the shockwave at 66% cannot be cleared with an ordinary jump', () => {
  for (const jumps of [0, 1, 2]) {
    const m = woundedWarden(1)
    m.player = point(0, 1.64, -16.6)
    m.nextMissiles = Infinity
    m.boss.cooldown = 15
    while (m.waveETA > 0.62 && m.time < 10) m.tick(controls(), dt)
    assert(m.waveETA > 0.59 && m.waveETA <= 0.62)
    advance(m, 0.21, { jump: jumps > 0 })
    advance(m, 0.55, { jump: jumps === 2 })
    assert.equal(m.hp, jumps === 2 ? 100 : 68)
    assert.equal(countSound(m, 'surge'), 1)
    assert(m.waveZ !== null)
    m.power = 2
    m.hurt(m.boss, m.boss.maxHp, true)
    assert.equal(m.waveZ, null)
    assert.equal(m.missiles.length, 0)
    assert(m.transforming)
    assert.equal(countSound(m, 'pain'), Number(jumps !== 2))
  }
})
test('the crew can be lost even when the player survives and the exit never opens early', () => {
  const m = new Mission('standard', 3)
  m.player = { ...m.area.finish }
  advance(m, 0.5, { interact: true })
  assert.equal(m.nearby, null)
  m.player = point(-3, 1.64, 3)
  m.enemies = []
  advance(m, 1, { interact: true })
  assert.equal(m.freedom, 1)
  m.hostageHP = 5
  advance(m, 12)
  assert.equal(m.status, 'lost')
  assert.equal(m.hostageHP, 0)
  assert(m.hp > 0)
})
test('the bus and player cannot pass the gate from street level, and boost resets only on landing', () => {
  const m = new Mission('standard', 4)
  m.wave = 1
  m.player = point(3.6, 1.64, 24)
  advance(m, 5)
  assert.equal(m.busZ, 26)
  advance(m, 0.2, { jump: true })
  advance(m, 0.4, { jump: true })
  assert(m.height < 0.8 && !m.boots)
  advance(m, 0.5)
  m.player = { ...bootsPickup, y: 1.64 }
  advance(m, 0.1, { interact: true })
  assert(m.boots)
  m.player = { ...gateSwitch, y: 1.64 }
  assert.notEqual(m.nearby, 'openRoad')
  m.player = point(3.6, 1.64, 15)
  advance(m, 0.24, { jump: true, forward: 1 })
  advance(m, 0.18, { jump: true, forward: 1 })
  const v = m.velocity
  advance(m, 0.18, { jump: true, forward: 1 })
  assert(m.height > 1.55 && m.boosted && m.velocity < v)
  advance(m, 2, { forward: 1, interact: true })
  assert(m.grounded && !m.boosted && m.player.z > gateZ && !m.gateOpen)
  assert.equal(countSound(m, 'boost'), 1)
})

test('vaulting from the third platform cannot strand the player beyond the closed gate', () => {
  const m = new Mission('standard', 4)
  m.boots = true
  m.wave = 1
  m.player = point(6, 1.64, 24)
  climbRoute(m, roadSteps)
  assert(!m.gateOpen)
  m.yaw = 0
  advance(m, 0.25, { jump: true, forward: 1 })
  advance(m, 1.3, { jump: true, forward: 1 })
  assert(m.player.z > gateZ && m.stepIndex === 2)
  assert.equal(m.nearby, 'openRoad')
  advance(m, 1, { interact: true, forward: 1 })
  assert(m.gateOpen && m.player.z < gateZ)
})

test('fallen beams become solid on impact and only landing on the highest one opens the core', () => {
  const m = woundedWarden(2)
  assert(m.boots)
  m.player = point(8.35, 1.64, -9.8)
  advance(m, 3.04)
  assert.equal(m.steps.length, 0)
  advance(m, 1.3)
  assert.equal(m.steps.length, 3)
  m.power = 2
  const boss = m.boss
  const hp = boss.hp
  // Height alone is insufficient. A boost from the second step must end on the third.
  climbRoute(m, bridgeSteps.slice(0, 2))
  advance(m, 0.2, { jump: true })
  advance(m, 0.4, { jump: true })
  assert(m.height > bridgeSteps[2][3])
  m.hurt(boss, 500, true)
  assert.equal(boss.hp, hp)
  advance(m, 1)
  assert.equal(m.stepIndex, 1)
  follow(m, 5.2, -20.9, false, dt, true)
  for (let n = 0; n < 90 && !m.grounded; n++) follow(m, 5.2, -20.9, false, dt, true)
  assert(m.coreExposed)
  m.hurt(boss, 100, true)
  assert.equal(boss.hp, hp - 100)
  m.yaw = 0
  advance(m, 1.7, { right: -1 })
  assert(!m.coreExposed && m.height === 0)
  m.hurt(boss, 500, true)
  assert.equal(boss.hp, hp - 100)
})

test('a round carries a frozen surface normal and distinguishes a lens strike from a hull strike', () => {
  for (const offset of [0, -0.35, 0.35]) {
    const m = new Mission()
    const e = m.enemies[0]
    Object.assign(e, { x: offset, y: m.player.y, z: 26, yaw: 0 })
    m.tick({ ...controls(), fire: true }, dt)
    const impacts = m.events.filter((event) => event.type === 'burst' && event.contact)
    assert.equal(impacts.length, 1)
    const { normal, critical, lethal } = impacts[0].contact
    assert.equal(critical, offset === 0)
    assert.equal(lethal, false)
    assert.ok(Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) < 1e-6)
    assert.ok(normal.z > 0)
    if (offset) assert.equal(Math.sign(e.impactSide), -Math.sign(offset))
    const recorded = { ...normal }
    e.x += 4
    assert.deepEqual(normal, recorded)
  }
})

test('a fatal shot yields a single hull impact and a separate destruction burst', () => {
  const m = new Mission()
  const e = m.enemies[0]
  Object.assign(e, { x: 0, y: m.player.y, z: 26, hp: 1, yaw: 0 })
  m.tick({ ...controls(), fire: true }, dt)
  const bursts = m.events.filter((e) => e.type === 'burst')
  assert.deepEqual([m.frags, m.shots, m.hits, m.lethal], [1, 1, 1, true])
  assert.equal(bursts.filter((b) => b.contact?.lethal).length, 1)
  assert.equal(bursts.filter((b) => b.size > 1).length, 1)
})

test('the Warden shield deflects bullets without a damage confirmation', () => {
  const m = new Mission('standard', 5)
  const hp = m.boss.hp
  Object.assign(m.boss, { x: 0, y: m.player.y, z: m.player.z - 5 })
  m.tick({ ...controls(), fire: true }, dt)
  assert.equal(countSound(m, 'click'), 1)
  assert.equal(m.boss.hp, hp)
  assert.equal(
    m.events.some((e) => e.type === 'burst' && e.contact),
    false,
  )
  assert.equal(m.hit, 0)
})

// Validate the browser assets independently of a running Blender installation.
// Socket names are the attachment points used by the live rig and the armory.
test('the packaged Blender assets decode with the game loader and retain their moving parts', async () => {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  await MeshoptDecoder.ready
  for (const [file, nodes] of Object.entries({
    ar08: ['AR08_Body', 'AR08_Optic'],
    pistol: ['Pistol_Frame', 'Pistol_Slide'],
    hands: [
      'Support',
      'SleeveL',
      'SleeveR',
      'ThumbL',
      'ThumbTipL',
      'IndexR',
      'IndexRTip',
      ...[0, 1, 2, 3].flatMap((i) => ['FingerL' + i, 'FingerL' + i + 'Tip']),
    ],
    satchel: ['Lost property'],
    wreckage: ['Motor', 'Lens', 'Plate', 'Core'],
    patrol: [
      'Patrol_Hull',
      'Patrol_Armor',
      'Patrol_Left',
      'Patrol_Right',
      'Patrol_Gimbal',
      'Patrol_Lights',
      'Rotor_Left',
      'Rotor_Right',
    ],
    bench: ['HaejinBench', 'EveningEdition'],
    radio: ['RadioBody', 'RadioScreen', 'RadioLED'],
    relay: ['RelayCabinet', 'RelayHandle'],
    turnout: ['TurnoutBody', 'TurnoutLever', 'TurnoutLamp'],
    metro: ['DoorBay', 'ShutLeaf', 'SlidingLeaf', 'Vestibule'],
  })) {
    const glb = await readFile(new URL('../public/games/seoul-blackout/models/' + file + '.glb', import.meta.url))
    assert.equal(glb.toString('ascii', 0, 4), 'glTF')
    assert.equal(glb.readUInt32LE(8), glb.length)
    const end = 20 + glb.readUInt32LE(12)
    const data = JSON.parse(glb.toString('utf8', 20, end))
    const binary = glb.subarray(end + 8)
    for (const node of nodes)
      assert.ok(
        data.nodes.some((n) => n.name === node),
        file + ' lacks ' + node,
      )
    if (file === 'hands') assert.equal(data.skins[0].joints.length, 24)
    if (file === 'ar08' || file === 'pistol') assert.ok(data.materials.some((m) => m.name === 'AR08_Coating'))
    for (const view of data.bufferViews) {
      const compression = view.extensions?.EXT_meshopt_compression
      if (!compression) continue
      const { count, byteStride, byteOffset = 0, byteLength, mode, filter } = compression
      assert.equal(count * byteStride, view.byteLength)
      const src = binary.subarray(byteOffset, byteOffset + byteLength)
      assert.equal(src.length, byteLength)
      MeshoptDecoder.decodeGltfBuffer(new Uint8Array(view.byteLength), count, byteStride, src, mode, filter)
    }
  }
})

function lockedPatrol(x = 0) {
  const m = new Mission('standard', 1)
  const drone = m.enemies[0]
  m.enemies = [drone]
  Object.assign(drone, { x, y: m.player.y, z: 26, hp: 240, yaw: 0, charge: 0.66, target: { ...m.player } })
  m.tick({ ...controls(), fire: true }, dt)
  return { m, drone }
}

test('hitting a live patrol lens cancels exactly one lock and permits a later reacquisition', () => {
  const { m, drone } = lockedPatrol()
  assert.ok(m.critical && m.interrupted > 0)
  assert.equal(countSound(m, 'short'), 1)
  assert.equal(drone.target, null)
  assert.ok(drone.stun > 0 && !drone.charge)
  advance(m, 0.66)
  assert.equal(m.hp, 100)
  assert.equal(countSound(m, 'laser'), 0)
  advance(m, 1.04)
  assert.equal(drone.stun, 0)
  assert.equal(m.interrupted, 0)
  assert.ok(drone.target && drone.charge > 0)
  assert.equal(countSound(m, 'short'), 1)
})

test('a shot hitting the shell does not cancel an incoming patrol shot', () => {
  const { m, drone } = lockedPatrol(0.35)
  assert.equal(m.critical, false)
  assert.equal(countSound(m, 'short'), 0)
  assert.equal(drone.stun, 0)
  advance(m, 0.55)
  assert.equal(countSound(m, 'laser'), 1)
  assert.ok(m.hp < 100)
})

test('the weak point follows the tilted glass above a crouching player', () => {
  for (const heavy of [false, true]) {
    for (const [height, critical] of [
      [-0.12, true],
      [0.27, false],
    ]) {
      const m = new Mission('standard', 1)
      m.crouch = 1
      m.player = point(0, 1, 33)
      const drone = m.enemies[0]
      m.enemies = [drone]
      Object.assign(drone, {
        x: 0,
        y: 2.8,
        z: 28.5,
        hp: 300,
        yaw: 0,
        charge: 0.66,
        target: { ...m.player },
        kind: heavy ? 'heavy' : 'scout',
        radius: heavy ? 0.76 : 0.54,
      })
      // Aim just inside the bottom of the glass, then at the top casing.
      const pitch = Math.atan2(1.8, 4.5)
      const reach = 0.391 * (heavy ? 1.38 : 1)
      m.pitch = Math.atan2(1.8 + height * (heavy ? 1.38 : 1) - Math.sin(pitch) * reach, 4.5 - Math.cos(pitch) * reach)
      m.tick({ ...controls(), crouch: true, fire: true }, dt)
      assert.equal(m.hits, 1)
      assert.equal(m.critical, critical)
      assert.equal(drone.stun > 0, critical)
    }
  }
})

test('a lethal lens shot destroys the drone without an extra shutdown sound', () => {
  const m = new Mission()
  const drone = m.enemies[0]
  Object.assign(drone, { x: 0, y: m.player.y, z: 26, hp: 1, yaw: 0, charge: 0.88, target: { ...m.player } })
  m.tick({ ...controls(), fire: true }, dt)
  assert.deepEqual(
    [m.lethal, m.critical, m.interrupted, countSound(m, 'short'), countSound(m, 'kill')],
    [true, true, 0, 0, 1],
  )
})

function fireAt(m, target) {
  const p = m.player
  m.yaw = Math.atan2(target.x - p.x, p.z - target.z)
  m.pitch = Math.atan2(target.y - p.y, Math.hypot(target.x - p.x, target.z - p.z))
  m.tick({ ...controls(), fire: true }, dt)
  return m.events.find((e) => e.type === 'mark')
}

test('only the first shot breaks a lamp, even across power restoration, and a retry starts intact', () => {
  assert.equal(stationTubes.length, 56)
  const m = new Mission()
  m.enemies = []
  const lamp = stationTubes[46]
  assert.deepEqual(lamp, point(2.7, 4.42, 27))
  const mark = fireAt(m, lamp)
  assert.equal(mark.surface, 'glass')
  assert.deepEqual([...m.brokenLights], [46])
  assert.equal(countSound(m, 'tube'), 1)
  assert.equal(m.hits, 0)
  assert.deepEqual(m.events.find((e) => e.type === 'tracer').to, mark.at)
  m.power = 2
  advance(m, 0.21)
  m.events = []
  const second = fireAt(m, lamp)
  assert.equal(second.surface, 'metal')
  assert.equal(countSound(m, 'tube'), 0)
  assert.equal(m.brokenLights.size, 1)
  assert.equal(new Mission().brokenLights.size, 0)
})

test('the near drone and station columns shield an overhead fixture from shots', () => {
  const m = new Mission()
  const p = m.player,
    lamp = stationTubes[46]
  const e = m.enemies[0]
  m.enemies = [e]
  Object.assign(e, { x: (p.x + lamp.x) / 2, y: (p.y + lamp.y) / 2, z: (p.z + lamp.z) / 2 })
  assert.equal(fireAt(m, lamp), undefined)
  assert.equal(m.brokenLights.size, 0)
  assert.equal(m.hits, 1)
  const shielded = new Mission()
  shielded.enemies = []
  shielded.player = point(2.2, 1.64, 33)
  assert.equal(fireAt(shielded, point(6.8, 4.42, 39)).surface, 'tile')
  assert.equal(shielded.brokenLights.size, 0)
})

test('fragile lighting and platform surface types never leak into the indoor practice range', () => {
  const m = new Mission('standard', 1, defaultLoadout(), 'rifle')
  const mark = fireAt(m, point(2.7, 4.42, -3))
  assert.equal(mark.surface, undefined)
  assert.equal(m.brokenLights.size, 0)
  assert.equal(mark.normal.y, -1)
})

test('platform impacts select tile, trackside water and metal responses without crediting kills', () => {
  for (const [x, z, at, surface, sound] of [
    [0, 33, point(0, 0, 31), 'tile', 'ceramic'],
    [7.2, 31, point(7.2, 0, 29), 'puddle', 'splash'],
    [3.4, 23, point(3.4, 1.2, 19.65), 'metal', 'ricochet'],
  ]) {
    const m = new Mission()
    m.enemies = []
    m.player = point(x, 1.64, z)
    const mark = fireAt(m, at)
    assert.equal(mark.surface, surface)
    assert.equal(countSound(m, sound), 1)
    assert.equal(m.hits + m.frags + m.score, 0)
    assert.equal(m.events.filter((e) => e.type === 'mark').length, 1)
  }
})

test('a cracked optic keeps its local mark until the drone goes down', () => {
  const { m, drone } = lockedPatrol(0.081)
  assert.ok(drone.lensHit.x < 0)
  assert.ok(Math.hypot(drone.lensHit.x, drone.lensHit.y) < 1)
  const mark = { ...drone.lensHit }
  advance(m, 0.55)
  assert.deepEqual(drone.lensHit, mark)
  assert.equal(lockedPatrol(0.35).drone.lensHit, undefined)
})

test('a breakup captures momentum at impact and an explosion throws parts away from the blast', () => {
  for (const explosive of [false, true]) {
    const m = new Mission()
    const drone = m.enemies[0]
    m.enemies = [drone]
    Object.assign(drone, { kind: 'heavy', hp: 1, x: 0, y: m.player.y, z: 26, flight: { x: -1.78, z: 0.49 }, yaw: 0.18 })
    if (explosive) {
      m.bombs.push({ p: point(-1, 0.3, 25), life: 0.001, v: point(0, 0, 0) })
      m.tick(controls(), dt)
    } else fireAt(m, drone)
    const burst = m.events.find((e) => e.breakup)
    assert.ok(burst.breakup.size > 1)
    assert.ok(explosive ? burst.breakup.impulse.x > 0 && burst.breakup.impulse.y > 0 : burst.breakup.impulse.z < 0)
    assert.equal(burst.breakup.flight.x, -1.78)
    drone.flight.x = 100
    drone.x = 12
    assert.equal(burst.at.x, 0)
    assert.equal(burst.breakup.flight.x, -1.78)
  }
})

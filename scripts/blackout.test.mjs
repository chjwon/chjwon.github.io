import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { beforeEach, test } from 'node:test'
import ts from 'typescript'
import { createPilot } from './blackout-pilot.mjs'

// Load the dependency-free simulation directly on Node 20, without Next or WebGL.
const source = await readFile(new URL('../src/blackout/mission.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const {
  Mission,
  Checkpoints,
  stationTubes,
  mallWindows,
  payphone,
  roadSections,
  barrierStrength,
  controls,
  eject,
  landed,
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
  collapseCover,
  gateSwitch,
  gateZ,
  gateHeight,
  gateRun,
  fieldRadii,
  missileAt,
  bootsPickup,
} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))

beforeEach((t) => {
  let seed = 815
  t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
})

const { follow, route, reachCollapse } = createPilot({ controls, magazine, distance })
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
  assert.equal(countSound(m, 'seatRifle'), 1)
  assert.equal(countSound(m, 'tug'), 1)
  assert.equal(countSound(m, 'rack'), 0)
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

function exposeCoach(side) {
  const m = new Mission('standard', 4)
  m.player = point(-side * 3, 1.64, m.busZ)
  m.nextWave = Infinity
  m.time = 8
  m.serial = 1
  m.spawn(side * 6, m.busZ)
  m.enemies[0].cooldown = 0
  return m
}

test('coach laser marks, audio and the tracer agree with the original lock and travel with the bus', () => {
  for (const side of [-1, 1]) for (const hz of [30, 60, 120]) {
    const m = exposeCoach(side)
    m.tick(controls(), 1 / hz)
    const lock = m.enemies[0].target
    assert(m.enemies[0].attacksBus && lock)
    for (let n = 0; n < 3 * hz && !m.lastCoachHit; n++) m.tick(controls(), 1 / hz)
    const hit = m.lastCoachHit
    assert.equal(m.busHP, 96)
    assert.equal(hit.x, 1.32 * side)
    assert.equal(hit.heavy, false)
    assert.equal(m.coachImpacts[0], hit)
    assert.deepEqual(point(hit.x, hit.y, m.busZ + hit.z), lock)
    assert.deepEqual(m.events.find((e) => e.type === 'tracer' && e.hostile).to, lock)
    assert.deepEqual(m.events.find((e) => e.name === 'coachHit').at, lock)
    assert.equal(countSound(m, 'coachHit'), 1)
    m.enemies = []
    m.nextWave = 0
    m.wave = 2
    advance(m, 0.6)
    assert(m.busZ < 35)
    assert(Math.abs(m.busZ + hit.z - lock.z + 3.65 * 0.6) < 1e-6)
  }
})

test('an emergency patch removes the oldest scars, keeps the flinch, and does not replay it on retry', () => {
  const m = new Mission('standard', 4)
  m.player = point(-2.5, 1.64, m.busZ + 3.7)
  m.nextWave = Infinity
  m.boots = true
  for (let i = 0; i < 12; i++) {
    m.tick(controls(), dt)
    m.damageCoach(point(1.32, 1.24, m.busZ + 0.1 * i), 4, false)
  }
  assert.equal(m.busHP, 52)
  assert.equal(m.coachImpacts.length, 8)
  assert.equal(m.recentCoachHits.length, 8)
  const last = m.lastCoachHit
  assert.equal(m.patchHP, 38)
  m.tick({ ...controls(), interact: true }, dt)
  assert.equal(m.repairFrom, 52)
  assert.equal(m.busHP, 90)
  assert.equal(m.patchHP, 10)
  assert.equal(m.repairs, 2)
  assert.equal(m.repairSide, -1)
  assert.equal(m.repairZ, 2.58)
  assert.deepEqual(m.events.find((e) => e.name === 'coachPatch').at, point(-1.34, 1.12, m.busZ + 2.58))
  assert.equal(countSound(m, 'rack'), 0)
  assert.equal(m.coachImpacts.length, 2)
  assert.equal(m.coachImpacts.at(-1), last)
  const slot = new Checkpoints()
  slot.capture(m)
  m.tick({ ...controls(), interact: true }, dt)
  assert.equal(m.coachImpacts.length, 0)
  assert.equal(m.busHP, 100)
  assert.equal(m.lastCoachHit, last)
  assert(Math.abs(last.at - dt * 12) < 1e-8)
  assert.equal(countSound(m, 'coachPatch'), 2)
  m.tick({ ...controls(), interact: true }, dt)
  assert.equal(m.repairs, 1)
  const saved = slot.restore(4, 'standard')
  assert.equal(saved.busHP, 90)
  assert.equal(saved.repairs, 2)
  assert.equal(saved.repairAt, -1)
  assert.equal(saved.lastCoachHit, undefined)
  assert.equal(saved.coachImpacts.length, 2)
  assert(saved.coachImpacts.every((hit) => saved.time - hit.at >= 3))
  assert.deepEqual(saved.events, [])
})

test('pod rupture damages the nearest wall without a second laser report', () => {
  const m = new Mission('veteran', 4)
  const pod = { ...point(-1.96, 1.93, m.busZ - 2.12), aim: 'bus', age: 3, flight: 1 }
  pod.to = point(pod.x, pod.y, pod.z)
  m.pods.push(pod)
  m.destroyPod(pod, false)
  assert.equal(m.busHP, 100 - 18 * 1.45)
  assert(m.lastCoachHit.heavy)
  assert.equal(m.lastCoachHit.x, -1.32)
  assert.equal(m.lastCoachHit.z + m.busZ, pod.z)
  assert.equal(countSound(m, 'coachHit'), 0)
  assert.equal(countSound(m, 'podBlast'), 1)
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
    // Check the actual crossing before the collapse clears the attack.
    // A knife swing elsewhere on the route cannot stand in for a dodge.
    let cleared = false
    const tick = m.tick.bind(m)
    m.tick = (...args) => {
      tick(...args)
      cleared ||= m.surgeResult === 'clear'
    }
    reachCollapse(m)
    delete m.tick
    assert.equal(m.rebootPylon, 1)
    assert.ok(m.collapseAge >= 0)
    assert(countSound(m, 'boost') > 0 && cleared && !countSound(m, 'swing'), 'First surge crossed before the bridge fell')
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

  test(gun + ' workbench stats match shot spread, recoil and flash in combat', (t) => {
    t.mock.method(Mission.prototype, 'sample', () => 0.75)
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

test('range scoring, tracers and decals use the exact circular face of each target', (t) => {
  t.mock.method(Mission.prototype, 'sample', () => 0.5)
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

test('off-target shots hit the range walls, ceiling and floor without scoring', (t) => {
  t.mock.method(Mission.prototype, 'sample', () => 0.5)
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

test('sustained practice keeps total score and bounds impact history', (t) => {
  t.mock.method(Mission.prototype, 'sample', () => 0.5)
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
test('the surge countdown predicts impact while running towards or away from the wave', () => {
  for (const hz of [30, 60, 120]) {
    for (const yaw of [0, Math.PI]) {
      const m = woundedWarden(1)
      m.player = point(-3, 1.64, 7)
      m.yaw = yaw
      m.waveZ = -4
      m.boss.cooldown = 10
      m.nextMissiles = m.nextPulse = Infinity
      const input = { ...controls(), forward: 1, sprint: true }
      const step = 1 / hz
      m.tick(input, step)
      const expected = m.waveETA
      let elapsed = 0
      while (Number.isFinite(m.waveETA) && elapsed < 2) {
        m.tick(input, step)
        elapsed += step
      }
      assert.equal(m.hp, 68)
      assert(Math.abs(expected - elapsed) <= step + 1e-6, JSON.stringify({ hz, yaw, expected, elapsed }))
    }
  }
})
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
    assert.equal(m.surgeResult, ['hit', 'boost', 'clear'][jumps])
    assert(m.surgeTime < m.time && m.surgeTime > m.time - 0.25)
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

test('the descent clears high rays first, then ground traffic and cannot replay on a checkpoint', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission('standard', 4)
    m.boots = true
    m.support = m.steps[2]
    m.height = m.support.y2
    m.player = point(9.6, 1.64 + m.height, 14.6)
    m.nextWave = 20
    const blocked = (y) =>
      raycast(point(0, y, gateZ + 1), point(0, 0, -1), 0, 2, m.obstacles) < 2
    assert(blocked(6) && blocked(1))
    assert.equal(m.nearby, 'openRoad')
    m.tick({ ...controls(), interact: true }, 1 / hz)
    assert.equal(countSound(m, 'shutter'), 1)
    let last = gateHeight
    let split = false
    for (let i = 0; i <= Math.ceil(hz * gateRun); i++) {
      const top = gateHeight * (1 - m.gateTravel)
      assert(top <= last && top >= 0)
      if (m.gateAge < 0.25) assert.equal(top, gateHeight)
      for (const height of [1, 3.2, 6]) assert.equal(blocked(height), top > height)
      if (blocked(1) && !blocked(6)) {
        split = true
        const retry = m.checkpointCopy()
        assert(!retry.obstacles.includes(retry.gate))
        assert.equal(retry.gateTravel, 1)
        assert.equal(retry.nearby, null)
        assert(m.obstacles.includes(m.gate))
      }
      last = top
      m.tick({ ...controls(), interact: true }, 1 / hz)
      assert.equal(countSound(m, 'shutter'), 1)
    }
    assert(split && last === 0)
    assert(!m.obstacles.includes(m.gate))
    assert.equal(m.score, 600)
  }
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
  assert.equal(countSound(m, 'click'), 0)
  assert.equal(countSound(m, 'deflect'), 1)
  assert.equal(m.wardenHits[0].kind, 'shield')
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
    knife: ['Knife_Tool', 'Knife_Left', 'Knife_Right', 'Knife_Flex'],
    emp: ['PulseBody', 'PulseLED', 'PulseLever'],
    civilians: [
      'Father', 'Passenger', 'FatherLenses', 'CheekA', 'CheekB', 'CornerA', 'CornerB',
      'Eyes', 'Gaze', 'Brows', 'BrowB', 'Jaw', 'Lips', 'WristA', 'WristB',
    ],
    namsan: ['Namsan_Horizon'],
    roadblock: ['Shoes', 'LowerTie', 'UpperTie', 'FrontL', 'FrontR', 'RearL', 'RearR'],
    glass: ['ArcadeFrame', 'Optician', 'Studio', 'Vinyl'],
    'pistol-gloves': [
      'PistolGloves',
      'Trigger',
      'Support',
      'IndexR',
      'IndexRTip',
      'ThumbR',
      'SleeveR',
      'SleeveL',
      'FingerL0',
      'FingerL3Tip',
    ],
    'rifle-action': [
      'AR08_Magazine',
      'AR08_Feed',
      'AR08_Bolt',
      'AR08_Case',
      'AR08_Spent',
      'SP12_Spent',
      'AR08_Standard',
      'AR08_Quick',
      'AR08_Extended',
    ],
    morning: ['Crook', 'Canopy', 'Tea', 'Handset', 'Pass', 'Transfer'],
    'gangnam-wrecks': ['SedanBurn', 'SedanShell', 'SedanTaxi', 'SedanWheel', 'SedanTraffic'],
    specialists: [
      'Heron_Hull', 'Heron_Pylon', 'Heron_Rangefinder', 'Heron_Shade',
      'Impulse_Rotor', 'Kite_Brake', 'Kite_Hull', 'Kite_Spar',
    ],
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
    receiver: ['SignalCase'],
    shift: ['NightDesk', 'RelayCard', 'ShiftCase'],
    arcade: ['Hangyeol', 'Reply'],
    dispatch: ['Dispatch', 'FirePoint', 'SafetyDoor'],
    control: ['GateBox', 'Hydraulic', 'Throw'],
    triage: ['ReceivingTent', 'MastPair'],
    ballast: ['Junction', 'Cutout'],
    'bridge-jack': ['DeckJack'],
    'guide-lamp': ['GuideLight'],
    'crew-kit': ['Key04', 'RampRails', 'RouteSwitch', 'ScanBand'],
    satchel: ['Lost property'],
    wreckage: ['Motor', 'Lens', 'Plate', 'Core', 'Kite_Skid', 'Heron_Aerial', 'Haetae_Guard', 'Spall', 'OpticalShard'],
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
    'bridge-relay': ['Bridge_Relay'],
    'dongho-clinic': ['ShelterEast', 'ShelterPortal', 'ShelterWest'],
    'dongho-rescue': ['AidCache', 'AidStretcher'],
    interlock: ['BoardingTrim', 'Cordon', 'ReleaseCabinet', 'ReleaseStop', 'ScanEye', 'ScanRail', 'StationClock', 'HourHand', 'MinuteHand', 'SecondHand'],
    jumpkit: ['JumpBoot', 'JumpCase'],
    rescue07: ['RescueAxle', 'RescueShell', 'RescueWiper', 'DriverHead'],
    salvo: ['Salvo'],
    boarding: ['BayDoors', 'FoldingDeck', 'CareCabin', 'Dock'],
    signals: ['LaneSignal', 'RoadLamp', 'RouteGantry'],
    responders: [
      'CrewLamp', 'CrewRadio', 'CrewBadge', 'CrewTechHead', 'CrewLeadHead', 'CrewMedicHead',
      'CrewTechVest', 'CrewLeadVest', 'CrewMedicVest',
      'CrewArm', 'CrewBelt', 'CrewBoot', 'CrewHelmet', 'CrewShin', 'CrewSleeve', 'CrewThigh', 'CrewVest',
      'CrewFace', 'CrewLids', 'CrewIris', 'CrewBrowA', 'CrewBrowB', 'CrewFingers', 'CrewPalm', 'CrewThumb', 'CrewTips', 'CrewVoice',
    ],
    rupture: ['Feed', 'Cowl', 'Latch'],
    carrier: ['HK_Saddle', 'HK_Port', 'HK_Starboard'],
    breach: ['BreachShell', 'BreachRotor', 'BreachClaw', 'BreachTooth'],
    aidroom: ['AidCart', 'PulseMonitor', 'BayCurtain', 'ServiceRail', 'ShelterSignal'],
    promise: ['Palm07', 'Wrist07', 'SignalGlove', 'IndexTip', 'LittleMid', 'ThumbTip'],
    'bridge-span': ['Truss_A', 'Truss_B', 'Cage_01', 'Cage_02', 'Cage_03'],
    warden: [
      'Warden_Barrel',
      'Warden_Boom',
      'Warden_Cannon',
      'Warden_Carriage',
      'Warden_Claw',
      'Warden_Hull',
      'Warden_Launcher',
      'Warden_Seeker',
      'Warden_Iris',
      'Warden_Rotor',
      'Warden_Shutter',
      'Warden_Turbine',
      'Warden_Visor',
    ],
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
    if (file === 'hands' || file === 'pistol-gloves') assert.equal(data.skins[0].joints.length, 24)
    if (file === 'civilians') {
      assert.equal(data.skins[0].joints.length, 40)
      const index = (name) => data.nodes.findIndex((node) => node.name === name)
      for (const finger of ['Index', 'Middle', 'Ring', 'Little', 'Thumb']) {
        let parent = index('WristA')
        for (const segment of ['', 'Mid', 'Tip']) {
          const child = index(finger + segment)
          assert(data.skins[0].joints.includes(child))
          assert(data.nodes[parent].children.includes(child))
          parent = child
        }
      }
      const lenses = data.nodes.findIndex((n) => n.name === 'FatherLenses')
      assert.ok(data.nodes.find((n) => n.name === 'Head').children.includes(lenses))
      assert.equal(data.nodes[lenses].skin, undefined)
      const pair = data.meshes[data.nodes[lenses].mesh].primitives
      assert.equal(pair.length, 1)
      assert.ok('TEXCOORD_0' in pair[0].attributes && 'NORMAL' in pair[0].attributes)
      for (const name of ['Father', 'Passenger']) {
        const person = data.nodes.find((node) => node.name === name)
        assert.equal(data.meshes[person.mesh].primitives.length, 1)
        assert.equal(person.skin, 0)
      }
    }
    if (file === 'triage') {
      for (const mat of ['TentCanvas', 'TentLamp', 'TentHardware'])
        assert.ok(data.materials.some((m) => m.name === mat), 'missing north bank material ' + mat)
    }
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

function motorTest(chapter = 1, heavy = false) {
  const m = new Mission('standard', chapter)
  m.boss = null
  m.enemies = []
  m.spawn(m.player.x, m.player.z - 3, heavy)
  const e = m.enemies[0]
  Object.assign(e, { role: undefined, carrier: false, yaw: 0, y: m.player.y, cooldown: 4 })
  const target = (side) => point(e.x + side * (heavy ? 0.89 : 0.64), e.y + 0.04, e.z)
  return { m, e, target }
}

test('the outer rotor rims take a single hull hit on either side in all five chapters', () => {
  for (const heavy of [false, true]) for (const side of [-1, 1]) for (let chapter = 1; chapter <= 5; chapter++) {
    const { m, e, target } = motorTest(chapter, heavy)
    const at = target(side)
    assert.ok(Math.abs(at.x - e.x) > e.radius)
    const hp = e.hp
    fireAt(m, at)
    assert.equal(e.motorDamage, side < 0 ? 1 : 2)
    assert.equal(e.hp, hp - 38)
    assert.equal(m.hits, 1)
    assert.ok(!m.critical && !e.lensHit)
    const [mark] = e.shellHits
    assert.ok(mark.motorDepth > 0.45 && mark.motorDepth < 0.88)
    assert.equal(Math.sign(mark.x), side)
    const sounds = m.events.filter(v => v.part === 'motor')
    assert.equal(sounds.length, 1)
    assert.equal(sounds[0].name, 'impact')
    assert.deepEqual(sounds[0].at, m.events.find(v => v.type === 'tracer').to)
    assert.deepEqual(sounds[0].at, m.events.find(v => v.contact).at)
  }
})

test('ducts follow local yaw, respect solid cover and leave the air above the arm empty', () => {
  for (const side of [-1, 1]) for (const yaw of [-0.43, 0.43]) {
    const { m, e } = motorTest()
    e.yaw = yaw
    const { x, y, z } = e
    fireAt(m, point(x + 0.69 * side * Math.cos(yaw), y + 0.017, z - 0.69 * side * Math.sin(yaw)))
    assert.equal(e.motorDamage, side < 0 ? 1 : 2)
  }
  for (const reason of ['wall', 'above', 'outside']) {
    const { m, e, target } = motorTest()
    const at = target(1)
    if (reason === 'wall') m.walls = [{ x1: e.x - 1.5, x2: e.x + 1.5, y1: 0, y2: 4, z1: e.z + 1, z2: e.z + 2 }]
    if (reason === 'above') at.y += 0.35
    if (reason === 'outside') at.x += 0.22
    fireAt(m, at)
    assert.equal(m.hits, 0, reason)
    assert.equal(e.motorDamage, undefined)
  }
})

test('a banked or stunned patrol still takes a hit through each visible rotor hub', () => {
  for (const heavy of [false, true]) for (const side of [-1, 1]) {
    for (const [bank, stun, stagger] of [[-0.27, 0, 0], [0.24, 0, 0], [0, 0.8, 0], [-0.23, 0, 0.74]]) {
      const { m, e } = motorTest(1, heavy)
      Object.assign(e, { bank, stun, damage: 1, impactSide: stagger })
      const roll = bank + (stun ? 0.45 : 0) - 0.29 * stagger
      const scale = heavy ? 1.38 : 1
      const x = side * (heavy ? 0.594 : 0.55)
      const y = 0.075
      fireAt(m, point(
        e.x + scale * (x * Math.cos(roll) - y * Math.sin(roll)),
        e.y + scale * (y * Math.cos(roll) + x * Math.sin(roll)),
        e.z - 0.01 * scale,
      ))
      assert.equal(m.hits, 1, JSON.stringify({ heavy, bank, stun, stagger, side }))
      assert.equal(e.motorDamage, side < 0 ? 1 : 2)
      assert.ok(!m.critical)
    }
  }
})

test('a rotor in front of another target stops the round regardless of pool order', () => {
  for (const reverse of [false, true]) {
    const { m, e, target } = motorTest()
    const farther = { ...e, x: e.x + 1.28, z: e.z - 3, id: 83 }
    m.enemies = reverse ? [farther, e] : [e, farther]
    fireAt(m, target(1))
    assert.equal(e.motorDamage, 2)
    assert.equal(farther.hp, farther.maxHp)
    assert.equal(m.hits, 1)
  }
})

test('a surviving rotor strike slows powered travel without interrupting a lock or replaying a sound after restore', () => {
  const { m, e, target } = motorTest(1, true)
  e.target = { ...m.player }
  e.charge = 0.63
  fireAt(m, target(-1))
  assert.ok(e.charge > 0.63 && e.target)
  assert.equal(m.interrupted, 0)
  const copy = m.checkpointCopy()
  function speed(damage, track) {
    const sim = copy.checkpointCopy()
    const d = sim.enemies[0]
    assert.equal(d.motorDamage, 1)
    assert.equal(sim.events.length, 0)
    Object.assign(d, { track, motorDamage: damage, x: 0, z: 19, damage: 0, flight: undefined })
    const start = d.z
    sim.drones(0.01)
    return track ? Math.abs(d.z - start) : Math.hypot(d.flight.x, d.flight.z)
  }
  for (const track of [false, true]) {
    const full = speed(0, track)
    for (const side of [1, 2]) assert.ok(Math.abs(speed(side, track) / full - 0.74) < 0.0001)
    assert.ok(Math.abs(speed(3, track) / full - 0.51) < 0.0001)
  }
})

test('blade damage outlives superficial marks and a lethal hit transfers the correct side to the wreck', async () => {
  const { ductDamage } = await pureHelper('airframe-damage', { three: import.meta.resolve('three') })
  const { e, m, target } = motorTest(1, true)
  const left = target(-1), right = target(1)
  for (const goal of [left, left, right, right, right]) {
    e.damage = 0 // Re-aim between hits after the previous impulse has settled.
    m.events = []
    m.shotTimer = m.kick = 0
    m.yaw = Math.atan2(goal.x - m.player.x, m.player.z - goal.z)
    m.pitch = 0.013
    m.shoot()
    assert.equal(e.motorDamage, goal === left ? 1 : 3)
  }
  assert.equal(e.shellHits.length, 3)
  assert.ok(e.shellHits.every(hit => hit.x > 0))
  assert.ok(ductDamage(e, -1, false) >= 0.68)
  e.hp = 1
  e.damage = 0
  m.events = []
  m.shoot()
  assert.ok(m.events.find(v => v.breakup)?.breakup.side > 0)
  assert.ok(!m.events.some(v => v.part === 'motor'))
  assert.ok(m.events.some(v => v.name === 'kill'))
  assert.equal(ductDamage({}, -1, false), 0)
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

test('mobile patrols in districts 2–5 retain a glass hit and eject fragments away from the shot', () => {
  for (const chapter of [2, 3, 4, 5]) {
    const m = new Mission('standard', chapter)
    m.enemies = []
    m.flashlight = false // Isolate the shot from Dongho's separate light-induced stun.
    m.spawn(m.player.x, m.player.z - 2, true)
    const drone = m.enemies[0]
    Object.assign(drone, { yaw: 0, role: undefined, y: m.player.y, hp: 145, maxHp: 145 })
    fireAt(m, drone)
    assert.ok(drone.lensHit, 'sensor in chapter ' + chapter)
    assert.equal(drone.hp, 50)
    assert.equal(drone.stun, 0)
    m.hurt(drone, 90, false)
    const fragments = m.events.find((e) => e.breakup)
    assert.ok(fragments.breakup.impulse.z < 0)
    assert.ok(m.obstacles.some((w) => w.z1 === m.area.halfLength))
  }
})

test('checkpoints retain only the last stable landmark, never a live object, event list or practice target', () => {
  const slots = new Checkpoints()
  const m = new Mission('standard', 1)
  slots.capture(m)
  assert.equal(slots.available, false)
  m.power = 1
  m.score = 500
  m.rounds.rifle = 11
  m.collected.add(2)
  m.brokenLights.add(9)
  m.events.push({ type: 'sound', name: 'alarm' })
  slots.capture(m)
  assert.equal(slots.available, true)
  m.score = 1234
  m.brokenLights.clear()
  m.rounds.rifle = 0
  slots.capture(m)
  assert.equal(slots.restore(1, 'recruit'), undefined)
  assert.equal(slots.restore(2, 'standard'), undefined)
  const copy = slots.restore(1, 'standard')
  assert.ok(copy.brokenLights.has(9))
  assert.equal(copy.score, 500)
  assert.equal(copy.ammo, 11)
  assert.equal(copy.area, m.area)
  assert.equal(copy.events.length, 0)
  assert.equal(copy.checkpointFlash, 0)
  copy.collected.clear()
  copy.time = 50
  const again = slots.restore(1, 'standard')
  assert.equal(again.time, 0)
  assert.ok(again.collected.has(2))
  const range = new Mission('standard', 1, undefined, 'rifle')
  range.power = 2
  assert.equal(range.landmark, 0)
})
test('restoring the boots preserves the moving coach and its gate and support identities', () => {
  const m = new Mission('standard', 4)
  const slot = new Checkpoints()
  m.boots = true
  m.busHP = 76
  m.repairs = 2
  slot.capture(m)
  m.boots = false
  m.busBox.z1 = 9
  const copy = slot.restore(4, 'standard')
  assert.ok(copy.boots)
  assert.ok(copy.obstacles.includes(copy.busBox))
  assert.notEqual(copy.busBox.z1, 9)
  assert.equal(copy.busHP, 76)
  assert.equal(copy.repairs, 2)
  assert.ok(copy.obstacles.includes(copy.gate))
  copy.support = copy.steps[2]
  copy.height = copy.support.y2
  copy.player = { ...gateSwitch }
  copy.interact()
  assert.ok(copy.gateOpen)
  slot.capture(copy)
  const open = slot.restore(4, 'standard')
  assert.ok(!open.obstacles.includes(open.gate))
  assert.equal(open.stepIndex, 2)
})
test('bridge retry resumes a phase without a stale lock or a second transformation', () => {
  const slot = new Checkpoints()
  const m = woundedWarden(1)
  m.boss.target = { ...m.player }
  m.boss.charge = 0.94
  slot.capture(m)
  const phase = slot.restore(5, m.difficulty)
  assert.equal(phase.boss.target, null)
  assert.equal(phase.bossPhase, 1)
  assert.equal(phase.boss.hp, m.boss.hp)
  phase.power = 2
  phase.hurt(phase.boss, phase.boss.maxHp, true)
  assert.ok(phase.transforming)
  slot.capture(phase)
  assert.equal(slot.restore(5, m.difficulty).bossPhase, 1)
  advance(phase, 4.3)
  slot.capture(phase)
  const final = slot.restore(5, m.difficulty)
  assert.equal(final.bossPhase, 2)
  assert.equal(final.steps.length, 3)
  assert.equal(final.transforming, false)
  assert.equal(final.coreExposed, false)
  assert.equal(final.missiles.length, 0)
  assert.ok(Number.isFinite(final.nextPulse))
  assert.ok(Number.isFinite(final.nextMissiles))
  advance(final, 0.8)
  assert.equal(final.status, 'playing')
  assert.equal(final.waveZ, null)
})

test('a blocked drone banks around the lift before it can lock', () => {
  for (const hz of [30, 60, 120]) {
    const [m, e] = duelist('sniper')
    m.player = point(-1.75, 1.64, -3)
    Object.assign(e, { x: -1.75, z: -10.8 })
    assert(!m.canSee(e, m.player))
    const input = controls()
    for (let n = 0; n < 5 * hz && !e.target; n++) {
      m.tick(input, 1 / hz)
      assert(Math.abs(e.x + 1.75) >= 1.75 + e.radius - 1e-6 || Math.abs(e.z + 7.4) >= 2.25 + e.radius - 1e-6)
    }
    assert(e.target && m.canSee(e, m.player))
  }
})
test('flight separation applies to overlapping hulls and respects committed locks', () => {
  const m = new Mission('standard', 2)
  const [a, b] = m.enemies
  m.enemies = [a, b]
  for (const e of m.enemies) Object.assign(e, { x: 0, z: 28, track: false, cooldown: 12, role: undefined })
  m.flashlight = false
  advance(m, 0.55)
  assert(Math.hypot(a.x - b.x, a.z - b.z) > a.radius + b.radius)
  a.target = { ...m.player }
  const pos = [a.x, a.z]
  advance(m, 0.08)
  assert.deepEqual([a.x, a.z], pos)
})

test('indoor tile, rain on the road and a moving bus each receive the right impact', () => {
  for (const ch of [2, 3, 4, 5]) {
    const m = new Mission('standard', ch)
    m.enemies = []
    const mark = fireAt(m, point(m.player.x, 0, m.player.z - 0.55))
    assert.equal(mark.surface, ch <= 3 ? 'tile' : 'puddle')
    assert.equal(countSound(m, ch <= 3 ? 'ceramic' : 'splash'), 1)
  }
  const road = new Mission('standard', 4)
  road.player = point(4, 1.64, road.busZ)
  const mark = fireAt(road, point(0, 1.61, road.busZ))
  assert.equal(mark.surface, 'metal')
  assert(mark.transient)
})

test('a missed sniper bolt whistles on the correct side, but never through a lift', () => {
  for (const cover of [true, false]) {
    const [m, e] = duelist('sniper')
    m.player = point(-0.75, 1.64, cover ? -3 : 31)
    Object.assign(e, { x: -1.75, y: 1.8, z: cover ? -10.3 : 19, target: point(-1.75, 1.64, m.player.z), charge: 0.999 })
    m.tick(controls(), dt)
    assert.equal(m.hp, 100)
    assert.equal(countSound(m, 'flyby'), +!cover)
    if (!cover) assert(m.events.find((e) => e.name === 'flyby').at.x < m.player.x)
    else assert.equal(m.events.find((e) => e.type === 'mark').surface, 'metal')
  }
})

test('checkpoints wait through a grenade throw and never fire a buffered shot after retry', () => {
  for (const throwing of [true, false]) {
    const m = new Mission('standard', 2)
    m.enemies = []
    const slot = new Checkpoints()
    const node = m.area.nodes[0]
    Object.assign(m.player, { x: node.x, z: node.z + 0.95 })
    if (!throwing) {
      m.tick({ ...controls(), fire: true }, dt)
      m.tick(controls(), dt)
    }
    m.tick({ ...controls(), interact: true, grenade: throwing, fire: !throwing }, dt)
    assert.equal(m.power, 1)
    slot.capture(m)
    if (throwing) {
      assert(m.toss > 0)
      assert(!slot.available)
      advance(m, 0.35)
      assert.equal(m.bombs.length, 1)
      slot.capture(m)
      assert(!slot.available)
      advance(m, 3)
      slot.capture(m)
    } else {
      assert(m.buffered > 0)
    }
    const saved = slot.restore(2, 'standard')
    advance(saved, 0.3)
    assert.equal(saved.shots, m.shots)
    assert.equal(saved.grenades, throwing ? 2 : 3)
    assert.equal(saved.ammo, m.ammo)
  }
})

function loadStory() {
  return pureHelper('story')
}

test('the shelter exchange stays at the rescue checkpoint without disclosing the answer early', async () => {
  const { RadioLog, reunion } = await loadStory()
  const log = new RadioLog()
  const m = new Mission('standard', 2)
  const checkpoints = new Checkpoints()
  Object.assign(m, { player: point(-7, 1.64, -20), time: 35, enemies: [], power: 2 })
  checkpoints.capture(m)
  const before = checkpoints.restore(2, 'standard')
  m.tick({ ...controls(), interact: true }, 1 / 120)
  assert(m.rescued)
  checkpoints.capture(m)
  const saved = checkpoints.restore(2, 'standard')
  assert(saved.rescued)
  const lines = () => log.read(saved, 1).filter((line) => line.time !== 'start')
  log.receive(m.time, reunion[0])
  assert.deepEqual(lines().map((line) => line.text), [reunion[0].slice(1)])
  log.receive(m.time, reunion[1])
  log.receive(m.time + 1, ['medic', 'Go', '출발'])
  log.reset(saved.time)
  assert.deepEqual(lines().map((line) => line.text), [reunion[1].slice(1), reunion[0].slice(1)])
  log.reset(before.time)
  assert.deepEqual(lines(), [])
})

test('departure calls use saved actions, not expired effects or the abandoned attempt', async () => {
  const { RadioLog, departureLine, interludes } = await loadStory()
  const history = new RadioLog()
  const cases = [
    [1, { power: 1 }, { recovered: true }, 0, /track crew/i, /정비반/],
    [1, { power: 1 }, { logRead: true }, 1, /Warden/, /지휘기/],
    [2, { power: 1 }, { phoneAt: 2 }, 1, /payphone/, /공중전화/],
    [3, { freedom: 1 }, { disarmed: 1, podResult: 1.1 }, 1, /pod/, /파쇄기/],
    [4, { boots: true }, { repairAt: 2, repairFrom: 80, repairs: 2 }, 1, /fixed/, /고쳐/],
    [5, { bossPhase: 1 }, { interceptions: 1 }, 1, /missile/, /미사일/],
  ]
  for (const [chapter, landmark, action, index, en, ko] of cases) {
    const m = Object.assign(new Mission('standard', chapter), landmark, { time: 24 })
    const earlier = new Checkpoints()
    earlier.capture(m)
    Object.assign(m, action)
    const later = new Checkpoints()
    later.capture(m)
    const restored = later.restore(chapter, 'standard')
    assert.equal(restored.podResult, 0)
    assert.equal(restored.repairAt, -1)
    const line = departureLine(restored, index)
    assert.match(line[1], en)
    assert.match(line[2], ko)
    for (const state of [restored, earlier.restore(chapter, 'standard'), new Mission('standard', chapter)]) {
      const expected = state === restored ? line : interludes[chapter][index]
      const cut = index / interludes[chapter].length
      assert.equal(departureLine(state, index), expected)
      assert(!history.read(state, 1).some((r) => r.time === 'end'))
      state.status = 'won'
      if (index) assert(!history.read(state, cut - 1e-6).some((r) => r.text[0] === expected[1]))
      assert.deepEqual(history.read(state, cut)[0].text, expected.slice(1))
      assert.equal(history.read(state, 1).filter((r) => r.text[0] === expected[1]).length, 1)
    }
  }
})

test('the two station discoveries combine and later radio lines cannot change a speaking face', async () => {
  const { departureLine, interludes } = await loadStory()
  const station = new Mission()
  for (const recovered of [true, false]) for (const logRead of [false, true]) {
    Object.assign(station, { recovered, logRead })
    assert.equal(departureLine(station, 0) !== interludes[1][0], recovered)
    assert.equal(departureLine(station, 1) !== interludes[1][1], logRead)
  }
  const mall = new Mission('standard', 2)
  Object.assign(mall, { phoneAt: 0, time: 2.999 })
  assert.equal(departureLine(mall, 1), interludes[2][1])
  mall.time = 3
  assert.notEqual(departureLine(mall, 1), interludes[2][1])
  for (const ch of [2, 3, 4, 5]) {
    const m = Object.assign(new Mission('standard', ch), {
      time: 70, phoneAt: 0, repairFrom: 77, disarmed: 3, interceptions: 2,
    })
    interludes[ch].forEach((line, i) => {
      if (i !== 1) assert.equal(departureLine(m, i), line)
      assert.equal(departureLine(m, i)[0], line[0])
    })
  }
})

test('radio playback follows cuts, hides spoilers and rolls back at a checkpoint', async () => {
  const { RadioLog, openings, interludes, outroSeconds } = await loadStory()
  const history = new RadioLog()
  for (const chapter of [1, 2, 3, 4, 5]) {
    const m = new Mission('standard', chapter)
    history.reset()
    assert.equal(history.read(m, 0).length, 1)
    const entered = history.read(m, 1)
    assert.equal(entered.length, openings[chapter].length)
    const received = ['signal', 'Confirmed', '확인했습니다']
    history.receive(62.5, received)
    history.receive(62.9, received)
    history.receive(75, ['driver', 'On the way', '이동 중'])
    m.status = 'lost'
    assert.equal(history.read(m, 1).length, entered.length + 2)
    history.reset(70)
    assert.deepEqual(history.read(m, 1)[0].text, received.slice(1))
    assert.equal(history.read(m, 1)[0].time, '1:02')
    m.status = 'won'
    assert.equal(outroSeconds(chapter), chapter === 5 ? 16 : 8)
    if (chapter === 5) {
      assert.equal(history.read(m, 0.4999)[0].text[0], interludes[5][1][1])
      assert.equal(history.read(m, 0.5)[0].text[0], interludes[5][2][1])
      assert.equal(interludes[5][2][0], 'dad')
      assert.equal(history.read(m, 0.4999)[0].time, 'end')
      assert.equal(history.read(m, 0.5)[0].time, 'ward')
      assert.deepEqual(
        history
          .read(m, 1)
          .slice(0, 4)
          .map((line) => line.time),
        ['ward', 'ward', 'end', 'end'],
      )
    }
    assert.equal(history.read(m, 0)[0].text[0], interludes[chapter][0][1])
    assert.equal(history.read(m, 1)[0].text[1], interludes[chapter].at(-1)[2])
  }
})

test('grazing impacts rebound on the wall normal, preserving travel along it and over the floor', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission()
    m.enemies = []
    const b = { p: point(-8.7, 1.1, 28), v: point(-8, 1, -6), life: 1.7 }
    m.bombs.push(b)
    for (let i = 0; i < 0.05 * hz; i++) m.tick(controls(), 1 / hz)
    assert(b.p.x >= -8.811 && b.v.x > 0 && b.v.z < 0)
    assert.equal(countSound(m, 'bounce'), 1)
    assert(b.p.z < 27.8)
    const floor = { p: point(0, 0.125, 30), v: point(0, -10, -12), life: 1.7 }
    m.bombs = [floor]
    m.tick(controls(), 1 / hz)
    assert(floor.v.y > 0 && floor.v.z < 0 && floor.p.y >= 0.08999)
  }
})

test('a pulse interrupts an exposed drone outside the blast, never through the lift or on the Warden', () => {
  const m = new Mission()
  const [concealed, near, outer] = m.enemies
  Object.assign(concealed, { x: -1.75, z: -10.58, hp: 75 })
  Object.assign(near, { x: -1.75, z: -2, hp: 60 })
  Object.assign(outer, { x: -1.75, z: 5.4, target: { ...m.player }, charge: 0.92 })
  const hp = outer.hp
  m.bombs = [{ p: point(-1.75, 1.25, -4.21), v: point(0, 0, 0), life: 0.001 }]
  m.tick(controls(), dt)
  const pulse = m.events.find((e) => e.emp)
  assert.equal(pulse.emp.length, 2)
  assert.equal(countSound(m, 'pulse'), 1)
  assert.equal(outer.hp, hp)
  assert(outer.stun > 1 && !outer.target)
  assert(near.hp <= 0 && !m.enemies.includes(near))
  assert.equal(concealed.hp, 75)
  assert.equal(concealed.stun, 0)
  const boss = new Mission('standard', 5)
  boss.bombs = [{ p: point(boss.boss.x, boss.boss.y - 1, boss.boss.z), v: point(0, 0, 0), life: 0.001 }]
  boss.tick(controls(), dt)
  assert.equal(boss.boss.stun, 0)
  assert.equal(boss.boss.hp, boss.boss.maxHp)
})

test('directional lock warnings vanish after a dodge or cover and never describe attacks on allies', () => {
  const [m, e] = duelist('sniper')
  e.target = { ...m.player }
  assert(m.threatensPlayer(e))
  e.attacksBus = true
  assert(!m.threatensPlayer(e))
  e.attacksBus = false
  e.attacksHostages = true
  assert(!m.threatensPlayer(e))
  e.attacksHostages = false
  m.player.x += 0.67
  assert(!m.threatensPlayer(e))
  m.player = point(-1.75, 1.64, -3)
  Object.assign(e, { x: -1.75, z: -10.8, target: { ...m.player } })
  assert(!m.threatensPlayer(e))
})
test('a live lens lock can be interrupted in every chapter without resetting a boss phase', () => {
  for (const chapter of [1, 2, 3, 4, 5]) {
    const m = new Mission('standard', chapter)
    m.enemies = []
    m.flashlight = false
    m.spawn(m.player.x, m.player.z - 2, true)
    const e = m.enemies[0]
    Object.assign(e, { y: m.player.y, yaw: 0, charge: 0.81, target: { ...m.player }, hp: 280 })
    fireAt(m, e)
    assert(e.stun > 0 && e.target === null && e.charge === 0)
    assert.equal(countSound(m, 'short'), 1)
    assert.equal(m.bossPhase, 0)
    advance(m, 0.94)
    assert.equal(e.stun, 0)
  }
})

test('an EMP cannot shorten the first patrol cooldown', () => {
  const m = new Mission()
  const e = m.enemies[0]
  e.cooldown = 5.28
  m.yaw = 0.2
  m.pitch = -1.2
  const input = { ...controls(), grenade: true }
  for (let i = 0; i < 205; i++) m.tick(input, 0.01)
  assert(e.stun > 1 && e.hp > 0)
  while (m.time < 5.25) {
    m.tick(input, 0.01)
    assert.equal(e.target, null)
  }
})

test('the lock broken cue survives a simultaneous pulse kill in either target order', () => {
  for (const reverse of [false, true]) {
    const m = new Mission()
    const [near, outer] = m.enemies
    m.enemies = reverse ? [outer, near] : [near, outer]
    Object.assign(near, { x: -1.75, z: -2 })
    Object.assign(outer, { x: -1.75, z: 5.4, target: { ...m.player }, charge: 0.92 })
    m.bombs = [{ p: point(-1.75, 1.25, -4.21), v: point(0, 0, 0), life: 0.001 }]
    m.tick(controls(), dt)
    assert.equal(m.frags, 1)
    assert(outer.stun > 1 && !outer.target)
    assert(m.interrupted > 0)
  }
})

test('the escort bus pushes a grenade ahead of its bumper without trapping the blast inside', () => {
  const m = new Mission('standard', 4)
  m.wave = 1
  m.nextWave = 0
  m.player = point(1.95, 1.64, 33)
  m.yaw = -0.2
  m.pitch = -0.8
  const input = { ...controls(), grenade: true }
  while (m.time < 2 && !m.events.some((e) => e.emp)) m.tick(input, 0.01)
  const { at } = m.events.find((e) => e.emp)
  assert(m.busZ < 29 && Math.abs(at.x) < 1.3)
  assert(at.z <= m.busZ - 3.5 - 0.08999)
  assert(m.canSee(at, point(0, 2, 21)))
})

test('the train deflects a resting grenade even when its nose crosses it in one frame', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission()
    m.passStart = 0
    m.time = 2.5 + ((115 - 48 - 0.11) * 5.6) / 115
    m.train = (m.time - 2.5) / 5.6
    const b = { p: point(11.1, 0.09, 0), v: point(0, 0, 0), life: 1 }
    m.bombs = [b]
    m.tick(controls(), 1 / hz)
    const nose = (m.train - 1) * 115 + 48
    assert(b.p.z >= nose + 0.08999 && b.v.z > 0)
    assert.equal(countSound(m, 'bounce'), 1)
  }
})

test('an unlit mall patrol investigates the last audible position, with a shorter range for a suppressor', () => {
  for (const suppressed of [false, true]) {
    const kit = defaultLoadout()
    if (suppressed) kit.rifle.muzzle = 'suppressor'
    const m = new Mission('standard', 2, kit)
    const e = m.enemies[0]
    m.enemies = [e]
    m.flashlight = false
    Object.assign(e, { x: 0, z: 21, role: undefined, cooldown: 10 })
    m.yaw = Math.PI / 2
    const source = { ...m.player }
    m.tick({ ...controls(), fire: true }, dt)
    assert.equal(m.shots, 1)
    advance(m, 0.7, { forward: 1 })
    assert.equal(m.hp, 100)
    if (suppressed) {
      assert(!e.search && !e.target)
      assert.equal(e.z, 21)
    } else {
      assert.deepEqual(e.search, source)
      assert(e.z > 22 && Math.abs(e.x) < 0.05)
      assert(m.player.x > 2.5)
      m.player = point(8, 1.64, 39)
      advance(m, 3.6)
      assert(!e.search)
      m.player = point(0, 1.64, e.z + 4)
      m.tick(controls(), dt)
      assert.deepEqual(e.search, m.player)
    }
  }
})
test('a patrol retains the last lit position while quiet movement in darkness breaks tracking', () => {
  const m = new Mission('standard', 2)
  const e = m.enemies[0]
  m.enemies = [e]
  Object.assign(e, { x: 0, z: 21, cooldown: 9 })
  m.yaw = Math.PI / 2
  m.tick(controls(), dt)
  const last = { ...m.player }
  m.tick({ ...controls(), light: true }, dt)
  advance(m, 0.6, { forward: 1 })
  assert.deepEqual(e.search, last)
  m.tick({ ...controls(), light: true }, dt)
  assert.deepEqual(e.search, m.player)
  assert.notEqual(e.search, m.player)
})
test('shooting an attacker on the hull draws its fire from a hostage or bus with a fresh dodge window', () => {
  for (const chapter of [3, 4]) {
    const m = new Mission('standard', chapter)
    if (chapter === 3) {
      m.freedom = 1
      m.nextWave = Infinity
    } else m.wave = 1
    m.player = point(3.25, 1.64, 7)
    m.enemies = []
    m.spawn(3.25, 0, true)
    const e = m.enemies[0]
    Object.assign(e, {
      attacksHostages: chapter === 3,
      attacksBus: chapter === 4,
      charge: 0.99,
      target: point(0, 1.3, 0),
    })
    m.pitch = Math.atan2(e.y - m.player.y, 7)
    m.yaw = Math.atan2(0.46, 7)
    m.tick({ ...controls(), aim: true, fire: true }, dt)
    assert(e.hp < e.maxHp && e.hp > 0)
    assert(!e.attacksHostages && !e.attacksBus)
    assert.deepEqual(e.target, m.player)
    assert(e.charge < 0.04 && m.diverted > 0)
    assert.equal(m.hp, 100)
    const aim = { ...e.target }
    assert.equal(m.checkpointCopy().diverted, 0)
    advance(m, 0.52, { right: 1 })
    assert.equal(m.diverted, 0)
    advance(m, 0.88, { right: 1 })
    assert(distance(m.player, aim) > 1.4)
    assert.equal(countSound(m, 'laser'), 1)
    assert.equal(m.hp, 100)
    assert.equal(m.hostageHP, 100)
    assert.equal(m.busHP, 100)
  }
})
test('a sniper changes firing lane between shots, not during the committed aim', () => {
  const [m, e] = duelist('sniper')
  m.tick(controls(), dt)
  const initial = e.x
  advance(m, 1.5)
  assert.equal(e.x, initial)
  advance(m, 1.22)
  assert.equal(countSound(m, 'laser'), 1)
  assert(Math.abs(e.x - initial) > 2)
})

test('a gunshot behind a shop wall is still audible if the flashlight is switched off afterwards', () => {
  const m = new Mission('standard', 2)
  const e = m.enemies[0]
  m.enemies = [e]
  m.player = point(2.25, 1.64, 27)
  Object.assign(e, { x: 6.15, z: 27, cooldown: 7 })
  assert(!m.canSee(e, m.player))
  m.tick({ ...controls(), fire: true }, dt)
  m.tick({ ...controls(), light: true }, dt)
  advance(m, 1.2)
  assert.deepEqual(e.search, m.player)
  assert(e.z < 25)
})

test('a lit flashlight behind the shop wall does not reveal a silent player to an idle patrol', () => {
  const m = new Mission('standard', 2)
  const e = m.enemies[0]
  m.enemies = [e]
  m.player = point(2.25, 1.64, 27)
  Object.assign(e, { x: 6.15, z: 27, cooldown: 7 })
  assert(m.flashlight && !m.canSee(e, m.player))
  advance(m, 1.2)
  assert(!e.search && !e.target)
  assert.equal(e.x, 6.15)
  assert.equal(e.z, 27)
})

test('hearing a crouched shot does not tilt the weak point before testing that round', () => {
  const m = new Mission('standard', 2)
  const e = m.enemies[0]
  m.enemies = [e]
  m.flashlight = false
  Object.assign(e, { x: 0, y: 2.25, z: 25, yaw: 0, search: point(0, 1.64, 35), searchUntil: 2 })
  m.crouch = m.aim = 1
  m.player = point(0, 1, 35)
  // The previous standing sightline puts the glass at y = 2.226 m.
  // Aim inside its top edge, above the rim of the next (lower) pose.
  m.pitch = Math.atan2(2.42 - m.player.y, 9.61)
  m.tick({ ...controls(), fire: true, aim: true, crouch: true }, dt)
  assert(m.critical && e.hp > 0)
  assert.deepEqual(e.search, m.player)
})

test('release, seat and slide sounds follow the animated poses for every magazine speed', () => {
  for (const gun of ['pistol', 'rifle'])
    for (const magazine of ['standard', 'quick', 'extended'])
      for (const dry of [true, false]) {
        const kit = defaultLoadout()
        kit[gun].magazine = magazine
        const m = new Mission('standard', 1, kit, gun)
        m.ammo = dry ? 0 : 3
        m.tick({ ...controls(), reload: true }, dt)
        assert(m.reload > 0)
        const step = 1 / 120
        const seen = []
        while (m.reload) {
          m.events = []
          m.tick(controls(), step)
          for (const e of m.events) if (e.type === 'sound') seen.push([e.name, m.reload])
        }
        const rifle = gun === 'rifle'
        const cues = [
          ['releaseMag', dry ? 0.115 : 0.184],
          [rifle ? 'seatRifle' : 'seatPistol', 0.602],
        ]
        if (dry) cues.push(['dropMag', 0.115 + 0.446 / m.stats.reload], [rifle ? 'rack' : 'slideClose', 0.718])
        else if (rifle) cues.push(['tug', 0.687])
        cues.sort((a, b) => a[1] - b[1])
        assert.deepEqual(
          seen.map((x) => x[0]),
          cues.map((x) => x[0]),
        )
        for (const [i, [, when]] of seen.entries()) assert(Math.abs(when - cues[i][1]) <= step / m.stats.reload + 1e-6)
        assert.equal(m.ammo, m.capacity)
      }
})

test('swapping weapons interrupts a reload and plays only the draw sound', () => {
  const m = new Mission()
  m.ammo = 0
  advance(m, 0.32, { reload: true })
  assert.equal(countSound(m, 'releaseMag'), 1)
  equip(m, 'pistol')
  advance(m, 2)
  assert.equal(countSound(m, 'unholster'), 1)
  for (const cue of ['dropMag', 'seatRifle', 'rack']) assert.equal(countSound(m, cue), 0)
})

function fixtureShot(m, x, y, z) {
  m.yaw = Math.atan2(x - m.player.x, m.player.z - z)
  m.pitch = Math.atan2(y - m.player.y, Math.hypot(x - m.player.x, z - m.player.z))
  m.aim = 1
  m.steady = m.kick = 0
  m.tick({ ...controls(), fire: true, aim: true }, dt)
  advance(m, 0.12)
}
test('each display splinters at the point of impact, separates from its neighbours and retains solid backing', () => {
  for (const [index, p] of mallWindows.entries()) {
    const m = new Mission('standard', 2)
    m.enemies = []
    const side = Math.abs(p.x) === 9
    m.player = side ? point(p.x - Math.sign(p.x) * 1.1, 1.64, p.z + 0.31) : point(p.x + 0.24, 1.64, p.z + 1.12)
    fixtureShot(m, p.x, p.y, p.z)
    assert.equal(m.crackedWindows.size, 1)
    assert(distance(m.crackedWindows.get(index), p) < 0.01)
    assert.equal(countSound(m, 'craze'), 1)
    const copy = m.checkpointCopy()
    fixtureShot(m, p.x, p.y + 0.24, p.z)
    assert.equal(m.brokenWindows.size, 1)
    assert(m.brokenWindows.has(index))
    assert(!copy.brokenWindows.size && copy.crackedWindows.has(index))
    fixtureShot(m, p.x, p.y, p.z)
    assert.equal(countSound(m, 'shatter'), 1)
    assert.equal(countSound(m, 'craze'), 1)
    assert(!m.canSee(m.player, side ? point(p.x * 1.11, p.y, p.z) : point(p.x, p.y, p.z - 0.9)))
    assert(m.checkpointCopy().brokenWindows.has(index))
  }
})

test('a thrust can take out one pane and the EMP only affects the exposed side of a display', () => {
  const m = new Mission('standard', 2)
  m.enemies = []
  m.weapon = m.selected = 'knife'
  m.player = point(4.2, 1.64, 31.43)
  advance(m, 0.3, { thrust: true })
  assert(m.brokenWindows.has(9))
  assert.equal(countSound(m, 'shatter'), 1)
  for (const [x, z, exposed] of [
    [-4.9, 22, 0],
    [5.72, 28.65, 0],
    [4.2, 30.6, 1],
  ]) {
    const n = new Mission('standard', 2)
    n.enemies = []
    n.bombs = [{ p: point(x, 0.96, z), v: point(0, 0, 0), life: 0.001 }]
    n.tick(controls(), dt)
    assert.equal(n.brokenWindows.size, exposed)
  }
})

test('one side of a divider opens a route while the neighbouring side still stops fire and movement', () => {
  for (const ch of [4, 5]) {
    const m = new Mission('standard', ch)
    m.enemies = []
    m.nextWave = Infinity
    assert.equal(m.barriers.length, roadSections[ch].length * 2)
    const [first, second] = m.barriers
    const b = first.bounds
    const x = (b.x1 + b.x2) / 2,
      z = (b.z1 + b.z2) / 2
    const adjacent = (second.bounds.x1 + second.bounds.x2) / 2
    m.player = point(x, 1.64, z + 3)
    const clear = (mission, cx) => mission.canSee(point(cx, 0.9, z + 2), point(cx, 0.9, z - 1.4))
    for (let i = 0; i < barrierStrength - 1; i++) fixtureShot(m, x, 0.86, b.z2)
    assert(!clear(m, x))
    assert(!first.broken)
    const saved = m.checkpointCopy()
    fixtureShot(m, x, 0.86, b.z2)
    assert(first.broken)
    assert.equal(countSound(m, 'crush'), 1)
    assert(clear(m, x) && !clear(m, adjacent))
    assert(!clear(saved, x))
    assert.equal(m.hits, 0)
    assert.equal(m.shots, barrierStrength)
    const after = m.checkpointCopy()
    assert(clear(after, x) && !clear(after, adjacent))
    for (const [mission, cx] of [
      [m, x],
      [after, adjacent],
      [saved, x],
    ]) {
      mission.player = point(cx, 1.64, z + 2.5)
      mission.yaw = 0
      advance(mission, 1.14, { forward: 1 })
      if (mission === m) assert(mission.player.z < z - 1)
      else assert(mission.player.z > b.z2)
    }
  }
})

test('an incoming missile removes the support under a player and gravity takes over immediately', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission('standard', 5)
    const block = m.barriers[0].bounds
    const x = (block.x1 + block.x2) / 2,
      z = (block.z1 + block.z2) / 2
    m.player = point(x, 1.64 + block.y2, z)
    m.height = block.y2
    m.support = block
    m.power = 2
    m.bossPhase = 1
    m.boss.hp = 0.61 * m.boss.maxHp
    m.missiles = [
      { from: point(x, 10, z), side: 1, track: false, at: point(x, 0.06, z), progress: 0.9999, radius: 2.65 },
    ]
    m.tick(controls(), 1 / hz)
    assert(m.barriers[0].broken && !m.obstacles.includes(block))
    assert(!m.support && !m.grounded)
    for (let i = 0; i < hz; i++) m.tick(controls(), 1 / hz)
    assert(m.grounded && !m.height)
    assert.equal(m.player.y, 1.64)
  }
})

test('a drone screened by a collapsing panel is safe from that pulse but exposed to the next one', () => {
  const m = new Mission('standard', 5)
  const drone = m.enemies[0],
    hp = drone.hp
  Object.assign(drone, point(-5.35, 2.25, 31.8))
  m.enemies = [drone]
  const at = point(-5.35, 0.12, 34.1)
  const explode = () => {
    m.bombs = [{ p: { ...at }, v: point(0, 0, 0), life: 0.001 }]
    m.tick(controls(), dt)
  }
  assert(!m.canSee(at, drone))
  explode()
  assert(m.barriers[0].broken?.blast)
  assert.equal(drone.hp, hp)
  assert(m.canSee(at, drone))
  explode()
  assert.equal(m.enemies.length, 0)
})

test('a pulse along a divider hits only the side it faces even when the other side is in range', () => {
  for (const [x, index] of [
    [-6.54, 0],
    [-2.26, 1],
  ]) {
    const m = new Mission('standard', 5)
    m.bombs = [{ p: point(x, 0.37, 33), v: point(0, 0, 0), life: 0.001 }]
    m.tick(controls(), dt)
    assert(m.barriers[index].broken)
    assert(!m.barriers[1 - index].broken)
  }
})

test('the public phone is a single delayed distraction, with the remaining ring preserved on retry', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission('standard', 2)
    m.enemies = []
    assert.notEqual(m.nearby, 'phone')
    m.player = point(3.1, 1.64, 26.3)
    assert.notEqual(m.nearby, 'phone')
    m.player = point(1.5, 1.64, 26.3)
    assert.equal(m.nearby, 'phone')
    m.tick({ ...controls(), interact: true }, 1 / hz)
    assert.equal(countSound(m, 'dial'), 1)
    const rings = []
    let retry
    for (let i = 0; i < hz * 6; i++) {
      const n = countSound(m, 'ring')
      m.tick({ ...controls(), interact: i % 10 === 0 }, 1 / hz)
      if (countSound(m, 'ring') > n) {
        rings.push(m.time - m.phoneAt)
        if (!retry) retry = m.checkpointCopy()
      }
    }
    assert.equal(countSound(m, 'dial'), 1)
    assert.equal(rings.length, 2)
    for (const [i, time] of rings.entries()) assert(Math.abs(time - (3 + i * 1.1)) <= 1 / hz + 1e-6)
    advance(retry, 3)
    assert.equal(countSound(retry, 'ring'), 1)
    assert.notEqual(retry.nearby, 'phone')
    const fresh = new Mission('standard', 2)
    fresh.player = { ...m.player }
    assert.equal(fresh.nearby, 'phone')
    fresh.power = 2
    assert.notEqual(fresh.nearby, 'phone')
  }
})

test('a hidden player can pull a patrol back to the phone without redirecting a committed attack', () => {
  const m = new Mission('standard', 2)
  m.player = point(1.5, 1.64, 26.3)
  const patrol = m.enemies[0]
  m.enemies = []
  m.tick({ ...controls(), interact: true }, dt)
  m.flashlight = false
  m.player = point(-6.8, 1.64, 15)
  advance(m, 2.98)
  Object.assign(patrol, { x: 1.3, y: 2.1, z: 20, cooldown: 10 })
  const target = point(1.5, 1.64, 26.3)
  const committed = { ...patrol, id: 8, x: 5, target, charge: 0.7 }
  m.enemies = [patrol, committed]
  assert.equal(countSound(m, 'ring'), 0)
  advance(m, 0.08)
  assert.equal(countSound(m, 'ring'), 1)
  assert.deepEqual(patrol.search, payphone)
  assert.notEqual(patrol.search, payphone)
  assert.deepEqual(committed.target, target)
  assert.equal(committed.search, undefined)
  assert.deepEqual(m.events.find((e) => e.name === 'ring').at, payphone)
  advance(m, 0.6)
  assert(patrol.z > 21 && !patrol.target)
  m.player = point(0.8, 1.64, 20)
  advance(m, 0.05)
  assert.deepEqual(patrol.search, m.player)
})

test('a suppressed shot can lure a patrol to falling glass without revealing the shooter', () => {
  const kit = defaultLoadout()
  kit.rifle.muzzle = 'suppressor'
  const m = new Mission('standard', 2, kit)
  const e = m.enemies[0]
  m.enemies = [e]
  m.flashlight = false
  m.player = point(0.6, 1.64, 27)
  Object.assign(e, { x: -7.4, z: 16, cooldown: 10 })
  const pane = mallWindows[1]
  fixtureShot(m, pane.x, pane.y, pane.z)
  assert(m.crackedWindows.has(1))
  assert(!e.search)
  fixtureShot(m, pane.x, pane.y, pane.z)
  const impact = m.brokenWindows.get(1)
  assert(impact)
  assert.deepEqual(e.search, impact)
  advance(m, 0.7)
  assert(e.z > 18 && e.x < -7.4)
  assert(!e.target)
  assert(distance(e.search, m.player) > 9)
})

test('the glass distraction tip respects the active weapon and gives way to rescue calls', async () => {
  const { conversation } = await loadStory()
  const cue = conversation()
  const kit = defaultLoadout()
  kit.pistol.muzzle = 'suppressor'
  const m = new Mission('standard', 2, kit)
  m.flashlight = false
  assert.match(cue(m)[2], /불을 끄면/)
  m.time = 5
  assert.equal(cue(m), undefined)
  m.weapon = m.selected = 'pistol'
  assert.match(cue(m)[2], /유리창/)
  m.power = 1
  assert.match(cue(m)[2], /인터폰/)
  m.time += 6
  assert.equal(cue(m), undefined)
  const next = new Mission('standard', 2, kit)
  next.weapon = next.selected = 'pistol'
  next.flashlight = false
  cue(next)
  next.time = 6
  assert.match(cue(next)[1], /glass/)
  next.flashlight = true
  assert.equal(cue(next), undefined)
})

test('visual and audio noise cannot change ballistics or patrol timers after a checkpoint', () => {
  const original = new Mission('standard', 1)
  advance(original, 0.61)
  const run = (noise) => {
    const m = original.checkpointCopy()
    const trace = []
    for (let frame = 0; frame < 426; frame++) {
      m.events = []
      if (noise) for (let j = 0; j < 37 + frame; j++) Math.random()
      m.tick({ ...controls(), fire: frame % 30 < 3, right: frame < 36 ? 1 : 0 }, 1 / 60)
      for (const event of m.events) if (event.type === 'tracer') trace.push([frame, event.hostile, event.to])
    }
    assert(trace.some(([, hostile]) => hostile))
    assert(trace.some(([, hostile]) => !hostile))
    return [trace, m.hp, m.ammo, m.yaw, m.enemies.map((e) => e.cooldown)]
  }
  assert.deepEqual(run(true), run(false))
})

test('every opening hands the frame back in focus, without a black flash, at 30/60/120Hz', async () => {
  const source = await readFile(new URL('../src/blackout/entry.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const { approach, transition, entrance, shoulderSound, signalOn } = await import(
    'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
  )
  const { openings, introSeconds } = await loadStory()
  for (const chapter of [1, 2, 3, 4, 5]) {
    const lines = openings[chapter].length
    const at = (left) => transition(chapter, lines * (1 - left / introSeconds(chapter)), lines, false)
    assert(entrance(chapter) <= 4.4)
    assert(at(entrance(chapter)) > 0.99)
    assert(approach(chapter, shoulderSound, false).ready > 0)
    assert(transition(chapter, 1.999, 2, true) > 0.9)
    const call = chapter === 1 || chapter === 5
    assert.equal(approach(chapter, signalOn, false).wrist > 0.9, call)
    for (const hz of [30, 60, 120])
      for (const reduced of [true, false]) {
        let last = 0
        for (let i = 4.4 * hz; i >= 0; i--) {
          const left = i / hz
          const pose = approach(chapter, left, reduced)
          assert(pose.ready >= last)
          last = pose.ready
          if (left < 0.16) {
            assert.deepEqual(pose, { reveal: true, wrist: 0, ready: 1, settle: 0 })
            assert.equal(at(left), 0)
          }
          if (reduced) assert.equal(pose.wrist + pose.settle, 0)
          if (pose.wrist > 0.01) assert.equal(pose.ready, 0)
        }
      }
  }
})

async function helperUrl(file, imports = {}) {
  const source = await readFile(new URL('../src/blackout/' + file + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const js = outputText.replace(/from (['"])([^'"]+)\1/g, (m, _, name) =>
    Object.hasOwn(imports, name) ? 'from ' + JSON.stringify(imports[name]) : m,
  )
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
}

async function pureHelper(file, imports) {
  return import(await helperUrl(file, imports))
}

test('gaze follows world targets in the moving coach and releases without a jump', async () => {
  const { Bone, Group, Vector3 } = await import('three')
  const { focusEyes } = await pureHelper('expression', { three: import.meta.resolve('three') })
  const coach = new Group(), head = new Bone(), gaze = new Bone(), hand = new Bone()
  coach.add(head, hand)
  head.add(gaze)
  head.position.set(0.8, 1.6, 1.24)
  head.rotation.set(0.18, -0.32, 0.13)
  for (const z of [-3, -12, -45]) {
    coach.position.set(0, 0.2, z)
    coach.rotation.y = 0.1 * z
    coach.scale.setScalar(0.88)
    const viewer = head.localToWorld(new Vector3(0.1, 0.152, 0.85))
    const target = head.localToWorld(new Vector3(-0.8, -0.4, 0.22))
    hand.position.copy(coach.worldToLocal(target))
    gaze.position.set(0, 0, 0)
    focusEyes(gaze, head, viewer, 1)
    assert(Math.abs(gaze.position.x - 0.012 * Math.sin(Math.atan2(0.1, 0.76))) < 1e-10)
    assert(gaze.position.y > 0)
    const start = gaze.position.clone()
    focusEyes(gaze, head, viewer, 0, hand, 1)
    assert.deepEqual(gaze.position, start)
    focusEyes(gaze, head, viewer, 1, hand, 1)
    assert.deepEqual(gaze.position.toArray(), [-0.0036, -0.0022, 0])
  }
})

test('a smile lifts both cheeks at different rates and resets on a cut', async () => {
  const { Bone } = await import('three')
  const { expression } = await pureHelper('expression', { three: import.meta.resolve('three') })
  const sides = [0, 1].map(() => ({ cheek: new Bone(), corner: new Bone() }))
  expression(sides, 0.5, 0)
  const [a, b] = sides
  assert(a.cheek.position.y > b.cheek.position.y && b.cheek.position.y > 0.093)
  assert(a.corner.position.x < 0 && b.corner.position.x > 0)
  for (let i = 0; i < 120; i++) expression(sides, 1, 0, 1)
  assert(a.corner.position.y < 0.059 && b.corner.position.y > 0.056)
  expression(sides, 0, 1)
  assert(a.corner.position.y < 0.056)
  expression(sides, 0, 0)
  for (const { cheek, corner } of sides) {
    assert.equal(cheek.position.distanceTo(cheek.position.clone().set(0, 0.093, 0)), 0)
    assert.equal(corner.position.distanceTo(corner.position.clone().set(0, 0.056, 0)), 0)
  }
})

test('the eye shader leaves older passenger atlases and fallback materials alone', async () => {
  const { MeshStandardMaterial, Texture } = await import('three')
  const { patientLight } = await pureHelper('patient-light', { three: import.meta.resolve('three') })
  for (const size of [0, 128, 384, 432]) {
    const material = new MeshStandardMaterial({ map: size ? new Texture({ width: size, height: size }) : null })
    const key = material.customProgramCacheKey()
    const original = material.onBeforeCompile
    patientLight(material)
    assert.equal(original !== material.onBeforeCompile, size === 432)
    assert.equal(key !== material.customProgramCacheKey(), size === 432)
    material.map?.dispose()
    material.dispose()
  }
})

test('each wet-glass stroke plays once across the intro, live play and pauses at 30, 60 and 120 Hz', async () => {
  const { crossesSweep, sweepPhase, wiperAngle } = await pureHelper('windscreen')
  for (const hz of [30, 60, 120]) {
    const cues = []
    for (let i = -hz * 22; i <= hz * 22; i++) {
      const now = i / hz
      if (crossesSweep((i - 1) / hz, now)) cues.push(now)
      const angle = wiperAngle(sweepPhase(now))
      assert(angle >= 0.061 && angle <= 1.47101)
      assert(!crossesSweep(now, now) && !crossesSweep(now, now - 1 / hz))
    }
    const expected = []
    for (let i = -14; i <= 13; i++) expected.push(i * 1.57, i * 1.57 + 0.61)
    // Include the first outbound stroke of the next cycle, just before 22s.
    expected.push(14 * 1.57)
    assert.equal(cues.length, expected.length)
    cues.forEach((t, i) => assert(Math.abs(t - expected[i]) <= 1 / hz + 1e-8))
    assert(!crossesSweep(-12, 0))
  }
})

test('wheel spray follows actual axle motion and dies away consistently on stops and seeks', async () => {
  const { wheelWake } = await pureHelper('boulevard-rain', { three: import.meta.resolve('three') })
  for (const hz of [30, 60, 120]) {
    let wake = 0
    for (let i = 0; i < hz; i++) wake = wheelWake(36, 36 - 3.65 / hz, 1 / hz, wake)
    assert(wake > 0.999 && wake <= 1)
    assert.equal(wheelWake(36, 36, 0, wake), wake)
    assert.equal(wheelWake(36, 29, 0, wake), 0)
    assert.equal(wheelWake(36, 26, 1 / hz, wake), 0)
    assert.equal(wheelWake(26, 36, 1 / hz, wake), 0)
    for (let i = 0; i < hz; i++) wake = wheelWake(26, 26, 1 / hz, wake)
    assert(Math.abs(wake - Math.exp(-7)) < 1e-8)
  }
})

test('the repair clamp seats against either side, cams shut, and resets with the mission', async () => {
  const { Group, ShaderMaterial, Vector3 } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const data = await readFile(new URL('../public/games/seoul-blackout/models/coach-damage.glb', import.meta.url))
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  const owner = new Group()
  owner.userData.clamp = scene
  const asset = 'data:text/javascript;base64,' + Buffer.from(`
    export function model(owner,file,apply){if (file === 'coach-damage') apply(owner.userData.clamp)}
    export function stationFinish(){}
  `).toString('base64')
  const { coachDamage } = await pureHelper('coach-damage', { three: import.meta.resolve('three'), './asset': asset })
  const cam = scene.getObjectByName('CamLock')
  const plate = scene.getObjectByName('Saddle')
  assert.equal(cam.material.name, 'PressedSteel')
  assert.equal(cam.material, plate.material)
  // The browser renders the actual atlas. Only the mechanical pose needs
  // to run under Node without a canvas implementation.
  const context = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }) }, {
    get: (target, key) => target[key] ?? (() => {}),
  })
  const fallback = new ShaderMaterial()
  const document = globalThis.document
  let damage
  try {
    globalThis.document = { createElement: () => ({ getContext: () => context }) }
    damage = coachDamage(owner, null, fallback)
  } finally {
    if (document === undefined) delete globalThis.document
    else globalThis.document = document
  }
  await damage.ready
  const m = new Mission('standard', 4)
  for (const side of [-1, 1]) {
    m.time += 2
    const t = m.time
    m.player = point(side * 2.4, 1.64, m.busZ + 2.1)
    m.damageCoach(point(side * 1.32, 1.9, m.busZ), 4, false)
    damage.update(m, t, false, false, false)
    assert(fallback.uniforms.proxyCoach.value)
    assert.equal(damage.uniforms.strikeCount.value, 1)
    assert.equal(Math.sign(damage.uniforms.strikes.value[0].x), side)
    m.patchCoach()
    let previous = Infinity
    for (let frame = 0; frame <= 60; frame++) {
      damage.update(m, t + frame / 60, true, false, false)
      assert.equal(damage.uniforms.strikeCount.value, 0)
      const seal = damage.uniforms.sealing.value
      assert.equal(seal.x, frame < 34 ? 1 : 0)
      if (frame <= 8) assert.equal(seal.y, 1)
      if (frame === 21) assert(Math.abs(seal.y - 0.5) < 1e-6)
      if (frame >= 34) assert.equal(seal.y, 0)
      assert(!fallback.uniforms.proxyCoach.value)
      assert(scene.parent.visible)
      assert(cam.rotation.z >= 0 && cam.rotation.z <= previous)
      previous = cam.rotation.z
      if (frame === 0) assert(cam.rotation.z > 1.3)
      if (frame >= 28) assert.equal(cam.rotation.z, 0)
      if (frame >= 12) {
        const axis = new Vector3(0, 0, 1).applyQuaternion(scene.parent.quaternion)
        assert(axis.x * side > 0.9999)
        assert(Math.abs(scene.parent.position.x - 1.309 * side) < 1e-6)
        assert(Math.abs(scene.parent.position.z - 2.1) < 1e-6)
      }
    }
  }
  damage.update(new Mission('standard', 4), 0, true, false, false)
  assert(!scene.parent.visible)
  assert.equal(damage.uniforms.strikeCount.value, 0)
  let released = 0
  damage.uniforms.spall.value.addEventListener('dispose', () => released++)
  damage.dispose()
  assert.equal(released, 1)
})

test('both production wipers stay on the front pane throughout the sweep', async () => {
  const { Box3, Group, Raycaster, ShaderMaterial, Vector3 } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  const data = await readFile(new URL('../public/games/seoul-blackout/models/rescue07.glb', import.meta.url))
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  // Keep the real runtime clone, spindle offsets and animation.
  const mock = 'data:text/javascript;base64,' + Buffer.from(`
    export function model(owner,file,apply){apply(owner.parent.userData.rig)}
    export function stationFinish(){}
    export function releaseModel(){}
    export function coachPassenger(){return {update(){}}}
    export function coachDamage(){}
    export const damageShader=''
    export const windowTouch=coachPassenger
  `).toString('base64')
  const { rescueBus } = await pureHelper('boulevard-bus', {
    three: import.meta.resolve('three'),
    './story': await helperUrl('story'),
    './windscreen': await helperUrl('windscreen'),
    './asset': mock,
    './coach-passenger': mock,
    './coach-damage': mock,
    './window-touch': mock,
  })
  const bus = new Group()
  bus.userData.rig = scene
  const coach = rescueBus(bus, null, new ShaderMaterial())
  await coach.ready
  assert(coach.wiping)
  const head = scene.getObjectByName('DriverHead')
  const lead = (await pureHelper('story')).introSeconds(4)
  coach.update(null, 5.24 - lead, 36, 100)
  assert(head.rotation.y < -0.43, 'check the dispatch radio')
  coach.update(null, 7.28 - lead, 36, 100)
  assert(head.rotation.x > 0.09 && head.rotation.y > 0.3, 'look up for the drones')
  const glance = head.quaternion.clone()
  const struck = new Mission('standard', 4)
  struck.time = 20
  struck.busZ = 31
  struck.damageCoach(point(-1.32, 1.24, 31), 6, false)
  coach.update(null, 20, 31, struck.busHP, 0, undefined, false, struck)
  coach.update(null, 20.165, 31, struck.busHP, 0, undefined, false, struck)
  assert(head.position.y < 1.851, 'duck on a hit')
  coach.update(null, 20.165, 31, struck.busHP, 0, undefined, false, struck.checkpointCopy())
  assert(head.position.y > 1.855, 'old damage must not cause a second flinch on retry')
  coach.update(null, 7.28 - lead, 36, 100)
  assert(glance.angleTo(head.quaternion) < 1e-6, 'a seek restores the original glance')
  const glass = scene.getObjectByName('RescueShell').children.find(o => o.material?.name === 'Cabin')
  // Read decoded vertices. The accessor bounds can predate meshopt quantisation.
  const front = new Box3().setFromObject(glass, true).min.z
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, 1), 0, 0.002)
  const arms = ['RescueWiper', 'PassengerWiper'].map(name => scene.getObjectByName(name))
  const v = new Vector3()
  for (let i = 0; i <= 100; i++) {
    coach.update(null, 0.61 * i / 50, 36, 100)
    bus.updateMatrixWorld(true)
    for (const [side, arm] of arms.entries()) {
      let inner = Infinity, outer = 0, top = 0
      for (let k = 0; k < arm.geometry.attributes.position.count; k++) {
        arm.getVertexPosition(k, v).applyMatrix4(arm.matrixWorld)
        assert(v.z <= front + 0.00001, 'wiper penetrated glass by ' + (v.z - front) + ' m')
        assert(side ? v.x > 0.062 : v.x < 0.062, 'wiper crossed into the other sweep')
        if (v.z < front - 0.0001) continue
        // A bounding box includes the rear and side panes. Hit the actual curved corners.
        ray.ray.origin.set(v.x, v.y, v.z - 0.001)
        const hit = ray.intersectObject(glass, false)[0]
        assert(hit && Math.abs(hit.point.z - v.z) < 0.0001, 'rubber left the windscreen')
        const radius = Math.hypot(v.x - (side ? 0.104 : -0.936), v.y - 1.454)
        top = Math.max(top, v.y)
        inner = Math.min(inner, radius)
        outer = Math.max(outer, radius)
      }
      assert(inner < 0.085 && outer > 0.766, 'rubber must span the cleared rain track')
      if (i === 50) assert(top > 2.21, 'missed the top of the sweep')
      if (!i || i === 100) assert(top < 1.52, 'failed to park')
    }
  }
})

async function testWalker(scale) {
  const { Bone, Group } = await import('three')
  const mesh = new Group()
  mesh.scale.setScalar(scale)
  const hips = new Bone()
  mesh.add(hips)
  const limbs = [-1, 1].map((side) => {
    const thigh = new Bone(),
      shin = new Bone(),
      foot = new Bone()
    hips.add(thigh)
    thigh.add(shin)
    shin.add(foot)
    thigh.position.x = 0.097 * side
    shin.position.y = -0.424
    foot.position.y = -0.412
    return { side, thigh, shin, foot }
  })
  return { mesh, hips, limbs }
}

test('the medic plants a heel during the turn, rolls onto the toe and clears both ramp edges', async () => {
  const three = import.meta.resolve('three')
  const { MathUtils, Vector3 } = await import('three')
  const { gait, route, ramp, aidTravel, aisle } = await pureHelper('hall-steps', {
    three,
    './escort': await helperUrl('escort', { three, './mission': await helperUrl('mission') }),
  })
  const { mesh, hips, limbs } = await testWalker(0.98)
  const solve = gait({ mesh, hips, limbs, sole: 0.094, stride: 2.28 * mesh.scale.x }, 2, true)
  const pose = (seconds) => {
    const turn = MathUtils.smoothstep(seconds, 3.76, 4.96)
    const z = route[2].z - route[2].end - aidTravel(seconds)
    mesh.position.set(MathUtils.lerp(route[2].post, aisle(), turn), ramp(z), z)
    mesh.rotation.y = MathUtils.lerp(5.24, 3.177, turn)
    const cycle = aidTravel(seconds) / (1.38 * mesh.scale.x)
    hips.position.y = 0.906 - (cycle > 0 ? 0.04 * (1 + Math.cos(cycle * 4 * Math.PI)) : 0)
    solve(8, seconds)
    mesh.updateMatrixWorld(true)
    return limbs.map(({ foot }) => [-0.079, 0.186].map((q) => new Vector3(0, -0.094, q).applyMatrix4(foot.matrixWorld)))
  }
  const pivot = pose(3.8)
  const transfer = pose(4.05)
  assert.ok(pivot[0][0].distanceTo(transfer[0][0]) < 0.0001)
  assert.ok(pivot[1][0].distanceTo(transfer[1][0]) > 0.1)
  const replay = pose(5.72)
  for (const hz of [30, 60, 120]) {
    let previous,
      toePush = false
    for (let tick = 4 * hz; tick <= 7.3 * hz; tick++) {
      const feet = pose(tick / hz)
      const gap = (v) => v.y - ramp(v.z)
      for (const [i, [heel, toe]] of feet.entries()) {
        assert.ok(Math.min(gap(heel), gap(toe)) > -0.001)
        if (tick / hz > 5 && gap(toe) < 0.004 && gap(heel) > 0.05) toePush = true
        if (previous) assert.ok(previous[i][0].distanceTo(heel) * hz < 7)
      }
      // At the lip, the arch may touch before either end of the sole.
      const contact = feet.flatMap(([heel, toe]) => {
        const at = MathUtils.clamp((-30.03 - heel.z) / (toe.z - heel.z), 0, 1)
        return [heel, toe, heel.clone().lerp(toe, at)]
      })
      assert.ok(Math.min(...contact.map(gap)) < 0.012)
      previous = feet
    }
    assert.ok(toePush)
  }
  assert.deepEqual(pose(5.72), replay)
})

test('the injured passenger finishes a step when the torch cuts out and restarts without sliding', async () => {
  const { Vector3 } = await import('three')
  const { escortSteps } = await pureHelper('escort', {
    three: import.meta.resolve('three'),
    './mission': await helperUrl('mission'),
  })
  const { mesh, hips, limbs } = await testWalker(0.89)
  for (const hz of [30, 60, 120]) {
    const person = { mesh, hips, limbs, sole: 0.054, stride: 1.16 * mesh.scale.x, walking: 0 }
    const walk = escortSteps(1, person)
    let distance = 0, previous, toeOff = false, heelStrike = false
    const frame = (moving) => {
      if (moving) distance += 1.28 / hz
      const arc = walk.place(distance, 1 / hz, moving)
      hips.position.y = 0.848
      person.walking = +moving
      walk.plant(arc)
      mesh.updateMatrixWorld(true)
      const feet = limbs.map(({ foot }, i) => {
        const at = (z) => new Vector3(0, -person.sole, z).applyMatrix4(foot.matrixWorld)
        const sole = at(0), heel = at(-0.064), toe = at(0.1782)
        assert.ok(Math.min(heel.y, toe.y) > -0.0001)
        if (heel.y - toe.y > 0.04) toeOff = true
        if (toe.y - heel.y > 0.018) heelStrike = true
        if (previous) {
          const delta = previous[i].distanceTo(sole)
          assert.ok(delta * hz < 8)
          if (previous[i].y < 0.00001 && sole.y < 0.00001) assert.ok(delta < 0.000011)
        }
        return sole
      })
      assert.ok(Math.min(...feet.map(p => p.y)) < 0.00001)
      previous = feet
    }
    frame(false)
    for (const [travel, pause] of [[1.32, 0.04], [2.18, 0.72], [4.62, 0.14], [6.93, 0.72]]) {
      while (distance < travel) frame(true)
      for (let i = 0; i < pause * hz; i++) frame(false)
      if (pause > 0.7) for (const foot of previous) {
        assert.ok(Math.abs(foot.y) < 0.00001)
        assert.ok(Math.abs(mesh.worldToLocal(foot.clone()).z) < 0.06)
      }
    }
    assert.ok(toeOff && heelStrike)
  }
})

test('a grounded foot sounds once on landing, stays quiet on seeks, and follows the ramp', async () => {
  const { Group } = await import('three')
  const { footing } = await pureHelper('footing', { three: import.meta.resolve('three') })
  const parent = new Group()
  const grade = (z) => Math.min(0.59, Math.max(0, -z - 28.4) * 0.59 / 1.63)
  const { mesh, hips, limbs } = await testWalker(1)
  parent.add(mesh)
  const person = { mesh, hips, limbs, sole: 0.094, medic: true }
  hips.position.y = 0.424 + 0.412 + person.sole
  const floor = footing(parent, [person], grade)
  const step = (y, dt = 1 / 60) => {
    limbs[1].foot.position.y = -0.412 + y
    floor.update(dt)
    return floor.steps.map((s) => s.surface)
  }
  assert.deepEqual(step(0), [])
  assert.deepEqual(step(0.01), [])
  assert.deepEqual(step(0), [])
  assert.deepEqual(step(0.11), [])
  assert.deepEqual(step(0), ['boot'])
  assert.deepEqual(step(0), [])
  person.medic = false
  step(0.04)
  assert.deepEqual(step(0), ['shoe'])
  step(0.06)
  assert.deepEqual(step(0, 0.23), [])
  step(0.15)
  mesh.position.set(0, grade(-29), -29)
  assert.deepEqual(step(0), [])
  step(0.15)
  assert.deepEqual(step(0), ['ramp'])
  assert.ok(floor.steps[0].weight > 0.5)
  step(0.15)
  mesh.visible = false
  assert.deepEqual(step(0), [])
  assert.equal(parent.getObjectByName('FootContacts').count, 0)
  mesh.visible = true
  assert.deepEqual(step(0), [])
})

async function shotSetup() {
  const { PerspectiveCamera, Vector3 } = await import('three')
  const director = await pureHelper('director', {
    './mission': await helperUrl('mission'),
    three: import.meta.resolve('three'),
    './story': await helperUrl('story'),
    './crossing': await helperUrl('crossing'),
  })
  const cameras = [390 / 844, 3 / 4, 4 / 3, 16 / 9, 21 / 9].map((aspect) => new PerspectiveCamera(60, aspect))
  function check(camera, ...points) {
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const point of points) {
      const { x, y, z } = new Vector3(...point).project(camera)
      assert(Math.abs(x) < 0.91 && Math.abs(y) < 0.7 && Math.abs(z) < 1, JSON.stringify({ point, x, y, z, aspect: camera.aspect }))
    }
  }
  return { ...director, cameras, check }
}

test('the captain presents the exit key above the subtitles and clear of the barrier on phones', async () => {
  const { direct, cameras, check } = await shotSetup()
  for (const camera of cameras) {
    for (const reduced of [false, true]) {
      let start
      for (let tick = 0; tick < 100; tick++) {
        const f = tick / 100
        const focus = direct(camera, 3, (1 + f) / 4, reduced)
        assert(focus > 0)
        if (camera.aspect < 0.92) assert(camera.position.z < 2)
        if (reduced && start) assert.deepEqual(camera.position, start)
        start = camera.position.clone()
        if (f >= 0.27 && f < 0.64) check(camera, [0, 1.628, -0.075], [-0.234, 1.54, 0.136])
      }
    }
  }
})

test('the shelter reply keeps the eyes in frame and reduced motion holds the camera stationary', async () => {
  const { directReunion, cameras, check } = await shotSetup()
  for (const camera of cameras) {
    directReunion(camera, 0, true)
    const start = camera.position.clone()
    for (let i = 0; i <= 120; i++) {
      const t = i / 120
      directReunion(camera, t, true)
      assert(camera.position.equals(start))
      check(camera, [-8.44, 1.394, -20.28])
      const distance = directReunion(camera, t, false)
      assert(distance > 0.8 && distance < 2.4)
      if (t >= 0.5) check(camera, [-8.44, 1.394, -20.28])
    }
  }
})

test('the bus farewell frames both the face and raised palm and falls back to a wide shot without a passenger', async () => {
  const { directDeparture, cameras, check } = await shotSetup()
  for (const camera of cameras) {
    for (const reduced of [true, false]) {
      for (let frame = 0; frame < 344; frame++) {
        const t = frame / 480
        assert.equal(directDeparture(camera, 4, t, reduced, false), 0)
        assert(camera.fov >= 41)
        assert(directDeparture(camera, 4, t, reduced, true) > 0.73)
        assert(camera.position.x > 1.31)
        check(camera, [0.99, 1.926, -42.737])
        if (frame >= 150 && frame <= 289) check(camera, [1.265, 1.923, -42.502])
      }
      assert.equal(directDeparture(camera, 4, 5.74 / 8, reduced, true), 0)
    }
  }
})

test('07 clears the north barrier, passes the last obstacles and brakes alongside the receiving team', async () => {
  const { arrival, northGate, northLane, intake, stopTime, brakeTime } = await pureHelper('crossing')
  const { crossingSeconds } = await loadStory()
  const m = new Mission('standard', 5)
  for (const hz of [30, 60, 120]) {
    let speed = 5
    for (let i = 1; i <= hz * crossingSeconds; i++) {
      const t = i / hz
      const z = arrival(t)
      const rate = (arrival(t - 1 / hz) - z) * hz
      assert(rate >= -1e-8 && rate <= speed + 1e-8)
      if (t <= brakeTime) assert(Math.abs(rate - 5) < 1e-8)
      if (t > stopTime) assert(Math.abs(rate) < 1e-8)
      if (Math.abs(z + 51) <= 4) assert(northGate(t) + 1.4 < 0)
      for (const [x, at, w, , d] of [...m.area.cover, ...collapseCover, ...bridgeSteps]) {
        assert(Math.abs(z - at) > d / 2 + 3.51 || Math.abs(northLane - x) > w / 2 + 1.33)
      }
      speed = rate
    }
  }
  assert(northGate(0) === 0)
  assert(arrival(stopTime) + 3.51 < -51)
  assert(Math.abs(arrival(stopTime) - (intake.z + 2.32)) < 0.1)
  // The ballast fixed to the left lighting mast is the nearest obstruction.
  assert(northLane + 1.51 < intake.x - 3.269 - 0.338)
})

test('the arrival camera holds the vehicle, marshal and stretcher across phone and desktop crops', async () => {
  const { directDeparture, cameras, check } = await shotSetup()
  const { northLane, arrival } = await pureHelper('crossing')
  for (const camera of cameras) {
    for (const reduced of [false, true]) {
      for (let frame = 0; frame < 480; frame++) {
        const t = frame / 60
        directDeparture(camera, 5, t / 8, reduced)
        if (t < 4) check(camera, [northLane, 1.91, arrival(t) - 3.42])
        else check(camera, [3.74, 1.48, -58.48], [5.02, 0.97, -59.38], [6.52, 1.44, -59.38])
      }
    }
  }
})

test('Haejin service hatch stops on both chains and never swings past the end stops', async () => {
  const { hatchAngle, stopAngle, contactTime } = await pureHelper('blackout')
  assert.equal(hatchAngle(-0.01, false), 0)
  assert.equal(hatchAngle(contactTime, false), stopAngle)
  assert(hatchAngle(contactTime + 0.19, false) < stopAngle - 0.1)
  const limit = 2 * 1.78 * Math.sin(stopAngle / 2)
  for (const hz of [30, 60, 120]) {
    for (let j = 0; j < hz * 3; j++) {
      const angle = hatchAngle(j / hz, false)
      assert(angle >= 0 && 2 * 1.78 * Math.sin(angle / 2) <= limit + 1e-8)
      assert.equal(hatchAngle(j / hz, true), stopAngle)
      if (j > hz * 1.14) assert.equal(angle, stopAngle)
    }
  }
})

test('every illuminated Haejin arrow leads along a walkable path and switches off when the goal changes', async () => {
  const { paths, serviceCircuit } = await pureHelper('blackout')
  const scene = new Mission('standard', 1)
  assert.equal(serviceCircuit(scene), -1)
  for (const [circuit, path] of paths.entries()) {
    const m = new Mission('standard', 1)
    Object.assign(m, {
      power: Math.min(2, circuit),
      wave: 2,
      enemies: [],
      nextWave: Infinity,
      routed: circuit === 3,
      eta: circuit === 3 ? 0 : 54,
    })
    assert.equal(serviceCircuit(m), circuit)
    m.player = point(path[0][0], 1.64, path[0][1])
    const input = { ...controls(), forward: 1 }
    for (const [i, [x, z]] of path.entries()) {
      const last = i === path.length - 1
      let ticks = 0
      while (Math.hypot(m.player.x - x, m.player.z - z) > (last ? 1 : 0.12)) {
        assert(++ticks < 150, 'blocked on path ' + circuit + ' heading to ' + [x, z])
        m.yaw = Math.atan2(x - m.player.x, m.player.z - z)
        m.tick(input, 1 / 60)
      }
    }
    assert.equal(m.nearby, ['switch', 'switch', 'turnout', 'board'][circuit])
    m.tick({ ...controls(), interact: true }, dt)
    assert(circuit === 3 ? m.status === 'won' : serviceCircuit(m) !== circuit)
  }
})

test('the escort reports darkness, separation and ambushes before asking the player to lead', async () => {
  const { partySignal, coachSignal } = await loadStory()
  const m = new Mission('standard', 2)
  assert.equal(partySignal(m), undefined)
  m.rescued = true
  m.evacStep = 1
  assert.equal(partySignal(m), 'lost')
  m.flashlight = false
  assert.equal(partySignal(m), 'dark')
  m.evacStep = 2
  assert.equal(partySignal(m), 'cover')
  m.enemies = []
  m.player = { ...m.evacPosition }
  assert.equal(partySignal(m), 'dark')
  m.flashlight = true
  assert.equal(partySignal(m), 'together')
  const road = new Mission('standard', 4)
  road.gateOpen = true
  road.busZ = 0
  road.enemies = [{}]
  assert.equal(coachSignal(road), 'attack')
  road.enemies = []
  assert.equal(coachSignal(road), 'regroup')
  road.player.z = -4
  assert.equal(coachSignal(road), 'escort')
  road.player.x = 0
  assert.equal(coachSignal(road), 'lane')
  road.player.x = 3
  assert.equal(coachSignal(road), 'escort')
  road.busZ = -44
  assert.equal(coachSignal(road), 'finish')
})

test('the medic calls out the first laser hit and Jeongho hears the patch, unless a pod interrupts', async () => {
  const { timedConversation, radioSeconds } = await loadStory()
  for (const interrupt of [false, true]) {
    const m = exposeCoach(1)
    const radio = timedConversation()
    advance(m, 2)
    assert.equal(radio(m).line[0], 'medic')
    assert.match(radio(m).line[2], /한 발만/)
    m.tick({ ...controls(), interact: true }, dt)
    m.time += 0.46
    assert.equal(radio(m), undefined, 'no tutorial should flash before the latch engages')
    m.time += 0.07
    const heard = radio(m)
    assert.equal(heard.line[0], 'dad')
    assert.equal(heard, radio(m))
    if (interrupt) {
      m.pods.push({ aim: 'bus' })
      m.time += 0.1
      assert.match(radio(m).line[2], /파쇄기/)
      m.pods.length = 0
    }
    m.time += radioSeconds + dt
    if (interrupt) assert.notEqual(radio(m)?.line[0], 'signal')
    else assert.equal(radio(m).line[0], 'signal')
    const saved = m.checkpointCopy()
    assert.equal(radio(saved), undefined)
  }
})

test('off-screen protection warning follows time to shot, including a slower sniper', async () => {
  const { nextShooter } = await pureHelper('protection')
  for (const difficulty of ['recruit', 'standard', 'veteran']) {
    const m = new Mission(difficulty, 3)
    const slow = { kind: 'scout', role: 'sniper', charge: 0.7, target: point(0, 1, 0), attacksHostages: true }
    const fast = { kind: 'scout', charge: 0.53, target: slow.target, attacksHostages: true }
    m.enemies = [slow, fast]
    assert.equal(m.windup(slow), m.windup(fast))
    assert.equal(nextShooter(m), slow)
    const road = new Mission(difficulty, 4)
    road.enemies = m.enemies.map((e) => ({ ...e, attacksHostages: false, attacksBus: true }))
    const [sniper, scout] = road.enemies
    assert(road.windup(sniper) > road.windup(scout))
    assert.equal(nextShooter(road), scout)
    sniper.charge = 0.95
    assert.equal(nextShooter(road), sniper)
    sniper.attacksBus = false
    assert.equal(nextShooter(road), scout)
    scout.target = null
    assert.equal(nextShooter(road), undefined)
  }
})

test('camera-relative evasion keys get past the barrier and out of both shapes of Warden fire', () => {
  for (const difficulty of ['recruit', 'standard', 'veteran']) {
    for (const mode of ['cross', 'line', 'missile']) {
      for (let turn = 0; turn < 12; turn++) {
        const m = new Mission(difficulty, 5)
        m.player = point(0, 1.64, 8)
        m.yaw = (turn * Math.PI) / 6
        m.bossPhase = 2
        m.power = 2
        m.enemies = []
        m.boss.cooldown = 12
        if (mode === 'missile') {
          m.missiles.push({ at: point(0, 0, 8), side: 1, progress: 0.01, track: false, radius: 2.95, from: m.boss })
        } else {
          m.boss.target = point(0, 0, 8)
          for (const step of [-6.1, 6.1])
            m.flankingBlasts.push(mode === 'cross' ? point(step, 0, 8) : point(0, 0, 8 + step))
        }
        let tookAction = false
        const input = controls()
        for (let tick = 0; tick < 150 && (m.boss.target || m.missiles.length); tick++) {
          if (tick >= 9 && tick % 3 === 0) {
            input.forward = input.right = 0
            if (m.inBlastZone || Number.isFinite(m.missileETA)) {
              const angle = m.escapeHeading()
              assert(Number.isFinite(angle))
              input.forward = Math.round(Math.cos(angle))
              input.right = Math.round(Math.sin(angle))
              tookAction = true
            }
          }
          m.tick(input, 1 / 60)
        }
        assert(tookAction && !m.boss.target && !m.missiles.length)
        assert.equal(m.hp, 100)
      }
    }
  }
})

test('a tracking rocket is excluded before launch, and prompts never send the player off the top beam', () => {
  const m = new Mission('standard', 5)
  m.bossPhase = 2
  const rocket = { at: point(0, 0, 40), side: 1, progress: -0.2, track: true, radius: 2.95, from: m.boss }
  m.missiles.push(rocket)
  assert.equal(m.missileETA, Infinity)
  assert.equal(m.escapeHeading(), undefined)
  rocket.progress = 0.3
  assert(Number.isFinite(m.escapeHeading()))
  perch(m)
  rocket.at = point(m.player.x, m.height, m.player.z)
  assert.equal(m.escapeHeading(), undefined)
  m.waveZ = m.player.z - 4
  assert.equal(m.surgeETA, Infinity)
  assert(m.waveETA < 0.5)
})

test('landing inside a blast keeps its warning during flight, without advancing damage', () => {
  const m = new Mission('standard', 5)
  m.player = point(0, 3.64, 8)
  m.height = 2
  m.velocity = -1
  m.boosted = true
  m.power = 2
  m.bossPhase = 1
  m.enemies = []
  m.boss.target = point(0, 0, 8)
  m.boss.charge = 1 - 0.7 / m.barrageTime
  assert(!m.inBlastZone)
  assert(Math.abs(m.barrageETA - 0.7) < 1e-6)
  assert(Number.isFinite(m.evasion.direction))
  m.boss.charge = 1 - 0.05 / m.barrageTime
  assert.equal(m.barrageETA, Infinity)
  m.missiles.push({ at: point(0, 0, 8), side: 1, progress: 0.6, track: false, radius: 2.95, from: m.boss })
  assert.equal(m.evasion.attack, 'missile')
  advance(m, 0.1)
  assert.equal(m.hp, 100)
  advance(m, 0.6)
  assert.equal(m.hp, 76)
})

test('on the last beam a locked blast calls for two jumps and ground-level fire stays silent', () => {
  for (const difficulty of ['recruit', 'standard', 'veteran']) {
    const m = new Mission(difficulty, 5)
    m.bossPhase = 2
    m.power = 2
    m.enemies = []
    perch(m)
    m.boss.target = point(m.player.x, m.height, m.player.z)
    m.boss.charge = 1 - 0.72 / m.barrageTime
    assert(m.evasion.vertical)
    assert.equal(m.evasion.direction, undefined)
    advance(m, dt, { jump: true })
    advance(m, 0.2)
    assert(m.evasion.vertical)
    advance(m, dt, { jump: true })
    assert(!m.evasion.active)
    m.missiles.push({ at: point(m.player.x, 0, m.player.z), side: 1, progress: 0.1, track: false, radius: 2.95, from: m.boss })
    assert.equal(m.missileETA, Infinity)
    advance(m, 0.9)
    assert.equal(m.hp, 100)
    assert.equal(m.stepIndex, 2)
  }
})

test('following simultaneous jump and escape cues clears the surge and its follow-up strike', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission('standard', 5)
    m.bossPhase = 1
    m.player = point(0, 1.64, 8)
    m.power = 2
    m.enemies = []
    m.nextPulse = 1.1
    m.nextMissiles = 0.35
    m.boss.cooldown = 1
    const input = controls()
    const steps = Math.ceil(100 / hz)
    let react = Infinity
    let jump = Infinity
    let boost = Infinity
    let combined = false
    for (let frame = 0; frame < hz * 9; frame++) {
      const { pulse, eta, direction } = m.evasion
      if (pulse && eta < 0.86) {
        jump = Math.min(jump, m.time + 0.15)
        if (m.grounded && m.time >= jump) {
          input.jump = true
          boost = m.time + 0.2
        } else if (!m.boosted && m.time >= boost) input.jump = true
      }
      if (pulse && direction !== undefined) combined = true
      react = direction === undefined ? Infinity : Math.min(react, m.time + 0.15)
      input.right = m.time < react ? 0 : Math.round(Math.sin(direction))
      input.forward = m.time < react ? 0 : Math.round(Math.cos(direction))
      for (let k = 0; k < steps; k++) m.tick(input, 1 / (hz * steps))
    }
    assert(combined)
    assert.equal(m.surgeResult, 'clear')
    assert.equal(m.hp, 100)
  }
})

test('the Warden escape route never crosses back into a locked missile during a fresh lock', () => {
  const m = new Mission('standard', 5)
  m.bossPhase = 1
  m.player = point(1, 1.64, 24)
  m.yaw = -Math.PI / 4
  m.power = 2
  m.enemies = []
  m.nextMissiles = 0.35
  m.boss.cooldown = 1
  const input = controls()
  let start = Infinity
  let reacted = false
  for (let frame = 0; frame < 240; frame++) {
    const { attack, direction } = m.evasion
    if (attack) start = Math.min(start, m.time + 0.15)
    else start = Infinity
    if (direction === undefined) input.right = input.forward = 0
    else if (m.time >= start && frame % 3 === 0) {
      reacted = true
      input.right = Math.round(Math.sin(direction))
      input.forward = Math.round(Math.cos(direction))
    }
    m.tick(input, 1 / 120)
    m.tick(input, 1 / 120)
  }
  assert(reacted)
  assert.equal(m.missiles.length, 0)
  assert.equal(m.hp, 100)
})

test('the escape prompt stays usable beside collapsed trusses and at the edge of every beam', (t) => {
  // Keep the placement generator independent of drone, weapon and visual seeds.
  let seed = 422
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
  const samples = process.env.BLACKOUT_STRESS === '1' ? 2300 : 36
  let horizontal = 0
  let vertical = 0
  for (const interval of [4, 2, 1]) {
    for (let n = 0; n < samples; n++) {
      const mode = ['cross', 'line', 'missile'][n % 3]
      const difficulty = ['recruit', 'standard', 'veteran'][Math.floor(n / 3) % 3]
      const index = n % 2 ? -1 : Math.floor(random() * 3)
      const [cx, cz, width, height, depth] = bridgeSteps[index] ?? [2.99, -14.5, 13, 0, 23]
      const x = cx + (random() - 0.5) * width
      const z = cz + (random() - 0.5) * depth
      const yaw = random() * Math.PI * 2
      const m = new Mission(difficulty, 5)
      m.power = 2
      m.bossPhase = 2
      m.enemies = []
      m.boss.cooldown = 10
      for (const debris of collapseCover) m.dropSpan(debris)
      for (const beam of bridgeSteps) m.dropSpan(beam, true)
      // Reject points inside debris or outside the guardrail.
      if (
        Math.abs(x) > 9.49 ||
        m.playerCover.some((b) =>
          height < b.y2 && x > b.x1 - 0.33 && x < b.x2 + 0.33 && z > b.z1 - 0.33 && z < b.z2 + 0.33,
        )
      )
        continue
      m.player = point(x, height + 1.64, z)
      m.yaw = yaw
      m.height = height
      m.support = m.steps[index] ?? null
      const mark = (a, b) => point(a, m.impactHeight(a, b), b)
      if (mode === 'missile') {
        m.missiles.push({ at: mark(x, z), side: 1, progress: 0.001, track: false, radius: 2.95, from: m.boss })
      } else {
        m.barrage = mode
        m.boss.target = mark(x, z)
        m.boss.charge = 0.001
        for (const offset of [-6.1, 6.1]) {
          const side = mark(mode === 'cross' ? x + offset : x, mode === 'line' ? z + offset : z)
          if (Math.abs(side.x) < 10) m.flankingBlasts.push(side)
        }
      }
      if (m.evasion.vertical) vertical++
      else horizontal++
      const input = controls()
      const context = JSON.stringify({ x, z, yaw, index, difficulty, mode, interval })
      let launch = Infinity
      let previous
      for (let i = 0; i < 420 && (m.boss.target || m.missiles.length); i++) {
        const cue = m.evasion
        if (cue.vertical && cue.eta <= 0.86 && !Number.isFinite(launch)) launch = i + 18
        input.jump = i === launch || i === launch + 24
        if (i >= 21 && i % interval === 0) {
          const angle = cue.direction
          if (previous !== undefined && angle !== undefined) assert(Math.cos(angle - previous) > -0.61, context)
          previous = angle
          input.right = angle === undefined ? 0 : Math.round(Math.sin(angle))
          input.forward = angle === undefined ? 0 : Math.round(Math.cos(angle))
        }
        m.tick(input, 1 / 120)
      }
      assert(!m.boss.target && !m.missiles.length, context)
      assert.equal(m.hp, 100, context)
      assert(m.height >= height, context)
    }
  }
  assert(horizontal > 0 && vertical > 0)
  t.diagnostic(`Initial evasion cues: ${horizontal} directions, ${vertical} jumps`)
})

test('a column shortens the visual tracer but never moves the hit or hides a shot behind it', () => {
  for (const gun of ['rifle', 'pistol']) {
    for (const muzzle of ['standard', 'suppressor', 'brake']) {
      const loadout = defaultLoadout()
      loadout[gun].muzzle = muzzle
      const m = new Mission('standard', 1, loadout)
      m.weapon = m.selected = gun
      m.enemies = []
      m.player = point(-4.5, 1.64, 24.87)
      const marker = m.wallPressure
      assert.equal(marker, 1)
      assert.equal(m.shots, 0)
      for (const yaw of [-0.56, 0, 0.56]) {
        for (const aim of [0, 1]) {
          m.pitch = m.kick = 0
          m.aim = aim
          m.yaw = yaw
          m.events = []
          m.shoot()
          const shot = m.events.find((e) => e.type === 'tracer')
          assert(Math.abs(shot.to.z - 24.53) < 1e-6)
          assert(shot.from.z < m.player.z && shot.from.z > shot.to.z)
          assert(m.canSee(m.player, shot.from) && m.canSee(shot.from, shot.to))
          assert.equal(m.events.find((e) => e.type === 'mark').at, shot.to)
        }
      }
      m.yaw = Math.PI
      assert.equal(m.wallPressure, 0)
      assert.equal(m.shots, 6)
    }
  }
})

test('the fore-end reacts to a pillar beside a clear reticle and respects each muzzle length', () => {
  const m = new Mission()
  m.player = point(-5.08, 1.64, 25.15)
  assert(m.canSee(m.player, point(-5.08, 1.64, 23)))
  const stock = m.wallPressure
  assert(stock > 0)
  m.loadout.rifle.muzzle = 'suppressor'
  assert(m.wallPressure > stock)
  m.loadout.rifle.muzzle = 'brake'
  assert(m.wallPressure < stock)
  m.weapon = 'knife'
  assert.equal(m.wallPressure, 0)
  m.weapon = 'rifle'
  m.player.x -= 0.3
  assert.equal(m.wallPressure, 0)
})

test('spent brass lands in world space after a turn and makes earlier contact when crouched', () => {
  for (const hz of [30, 60, 120]) {
    for (const pistol of [false, true]) {
      function drop(y) {
        const m = new Mission()
        m.shots = 1
        m.player.y = y
        const shell = eject(m, pistol)
        const launch = { ...shell.p }
        m.yaw += Math.PI
        m.player.x -= 3
        const contact = (shell.v.y + Math.sqrt(shell.v.y ** 2 + 19.62 * (launch.y - 0.012))) / 9.81
        for (let frame = 1; frame < 2 * hz; frame++) {
          m.time = frame / hz
          if (landed(shell, m)) break
        }
        assert(Math.abs(m.time - contact) <= 1 / hz)
        assert(shell.p.x > launch.x && shell.p.y === 0.012)
        return m.time
      }
      assert(drop(1) < drop(1.64))
    }
  }
})

test('lens and armour hits stay local to each craft and send its own side and parts to the wreck', () => {
  for (const variant of ['scout', 'heavy', 'interceptor', 'sniper']) {
    const m = new Mission()
    const e = m.enemies[0]
    m.enemies = [e]
    const role = variant === 'interceptor' || variant === 'sniper' ? variant : undefined
    Object.assign(e, point(0, 1.64, 30), { kind: variant === 'heavy' ? 'heavy' : 'scout', role, hp: 300, yaw: 0 })
    m.aim = 1
    m.shoot()
    assert(e.lensHit && Math.hypot(e.lensHit.x, e.lensHit.y) < 0.05)
    assert.equal(e.shellHits, undefined)
    for (let i = 0; i < 6; i++) {
      m.yaw = Math.atan2(e.radius * (i % 2 ? 0.65 : -0.65), 3)
      m.pitch = 0
      m.shoot()
    }
    assert.equal(e.shellHits.length, 3)
    assert(e.shellHits[1].x < 0 && e.shellHits[2].x > 0)
    const burst = m.events.find((event) => event.breakup)
    assert.equal(burst.breakup.variant, variant)
    assert.equal(burst.breakup.side, e.shellHits[2].x)
    assert.equal(m.frags, 1)
  }
})

test('large subtitles in a short touch viewport reserve the ammo and interaction lanes', async () => {
  const { captionLayout } = await pureHelper('captions')
  const ctx = {
    save() {},
    restore() {},
    measureText(text) {
      return { width: text.length * Number.parseFloat(this.font.slice(5)) * 0.55 }
    },
  }
  const width = 667 / 0.75
  const height = 320 / 0.75
  for (const line of ['구조팀과 동행해 주세요. 지상으로 가는 마지막 통로입니다.', 'Lead them to the shutter. Keep your light on and stay together.']) {
    const layout = captionLayout(ctx, line, 'RESCUE', width, height, 0.75, false, true, true)
    assert.equal(layout.rows.join(' '), line)
    assert(layout.left > 160 && layout.left + layout.width < width - 160)
    assert(layout.top > height / 2 + 85 && layout.top + layout.height < height)
    assert.equal(layout.size, 22)
  }
})

function bridgeShot(m, at) {
  m.aim = 1
  m.events = []
  m.shotTimer = 0
  fireAt(m, at)
  return m.events.find((e) => e.type === 'tracer' && !e.hostile)?.to
}

test('a glancing round reflects at the rotated shield, outside the hull, in both airframe configurations', () => {
  for (const phase of [0, 1, 2]) {
    const m = new Mission('standard', 5)
    m.player = point(0, 1.64, -10)
    m.enemies = []
    m.bossPhase = phase
    const b = m.boss
    b.yaw = -0.43
    const centre = point(b.x, b.y, b.z)
    const target = point(centre.x + 3.2, centre.y, centre.z)
    assert.equal(m.missileVisible(target), false)
    const end = bridgeShot(m, target)
    assert.ok(distance(end, centre) > b.radius)
    const { local, kind } = m.wardenHits[0]
    assert.equal(kind, 'shield')
    const r = fieldRadii(phase)
    assert.ok(Math.abs(1 - Math.hypot(local.x / r.x, local.y / r.y, local.z / r.z)) < 1e-6)
    const flash = m.events.find((e) => e.deflection)
    assert.deepEqual(flash.at, end)
    const d = flash.deflection
    assert.ok(Math.abs(1 - Math.hypot(d.x, d.y, d.z)) < 1e-6)
    assert.ok(d.x * (end.x - centre.x) + d.y * (end.y - centre.y) + d.z * (end.z - centre.z) > 0)
    assert.equal(m.hit, 0)
    assert.equal(countSound(m, 'deflect'), 1)
    assert.equal(m.events.some((e) => e.type === 'mark' || e.contact), false)
  }
})

test('core shots, the first rupture and the final shutter each get exactly one appropriate response', () => {
  const m = new Mission('standard', 5)
  m.enemies = []
  m.player = point(0, 1.64, -8)
  const b = m.boss
  m.power = 2
  for (let i = 0; i < 8; i++) {
    const hp = b.hp
    bridgeShot(m, b)
    assert.equal(b.hp, hp - 95)
    assert.equal(m.wardenHits.at(-1).kind, 'core')
    assert.equal(m.wardenHits.at(-1).before, hp)
    assert.equal(countSound(m, 'core'), 1)
    assert.equal(countSound(m, 'critical'), 0)
  }
  assert.equal(m.wardenHits.length, 6)
  b.hp = Math.round(b.maxHp * 0.66) + 1
  bridgeShot(m, b)
  assert.equal(countSound(m, 'fracture'), 1)
  assert.equal(countSound(m, 'core'), 0)
  assert.equal(m.bossPhase, 1)
  assert.equal(m.breachAt, m.time)
  const restored = m.checkpointCopy()
  assert.equal(restored.breachAt, -Infinity)
  assert.equal(restored.bossPhase, 1)
  assert.deepEqual(restored.wardenHits, [])
  m.power = 2
  b.hp = Math.round(b.maxHp * 0.33) + 1
  bridgeShot(m, b)
  assert.equal(countSound(m, 'unfold'), 1)
  assert.equal(countSound(m, 'fracture'), 0)
  m.enemies = []
  advance(m, 4.4)
  m.power = 2
  const hp = b.hp
  bridgeShot(m, b)
  assert.equal(m.wardenHits.at(-1).kind, 'shutter')
  assert.equal(countSound(m, 'deflect'), 1)
  assert.equal(b.hp, hp)
})

test('one live missile can be shot out of a five-round salvo without damaging the deck or erasing the next lock', () => {
  const m = new Mission('standard', 5)
  m.player = point(0, 1.64, -6)
  m.power = 2
  m.hurt(m.boss, m.boss.maxHp, true)
  m.enemies = []
  m.nextPulse = Infinity
  m.events = []
  advance(m, 0.35 + 0.39 * m.flightTime)
  const [first, second, , tracker] = m.missiles
  assert.equal(m.missiles.length, 5)
  assert.ok(tracker.progress < 0)
  const axis = point(0, 0, 0)
  const at = missileAt(first, first.progress, undefined, axis)
  const before = missileAt(first, first.progress - 0.001)
  const after = missileAt(first, first.progress + 0.001)
  for (const key of ['x', 'y', 'z']) assert.ok(Math.abs(after[key] - before[key] - axis[key] * 0.002) < 1e-6)
  assert.deepEqual(missileAt(first, 0), first.from)
  assert.ok(distance(missileAt(first, 1), first.at) < 1e-6)
  assert.ok(m.missileVisible(at))
  const score = m.score
  const end = bridgeShot(m, at)
  assert.ok(distance(end, at) < 1)
  assert.equal(m.score - score, 125)
  assert.equal(m.interceptions, 1)
  assert.equal(m.frags, 0)
  assert.equal(m.hit, 1)
  assert.equal(first.intercepted, true)
  assert.equal(m.missiles.length, 4)
  assert.equal(m.missiles[0], second)
  assert.equal(countSound(m, 'blast'), 1)
  assert.deepEqual(m.events.find((e) => e.airburst)?.at, end)
  assert.equal(m.events.some((e) => e.type === 'mark'), false)
  m.player.z += 3
  m.events = []
  advance(m, 1.62 * m.flightTime)
  assert.equal(tracker.at.z, m.player.z)
  assert.equal(m.missiles.length, 0)
  assert.equal(m.events.filter((e) => e.type === 'burst' && !e.airburst && e.size === 2.05).length, 4)
})

test('missile fire cannot pass through cover, hit an unlaunched round or skip a nearer missile', () => {
  const m = new Mission('standard', 5)
  m.player = point(0, 1.64, 10)
  m.enemies = []
  const far = { from: point(0, 6, -27), at: point(0, 0.06, 10), side: 1, track: true, radius: 2.65, progress: 0.48 }
  const ahead = missileAt(far)
  const rack = { ...far, progress: -0.1, from: ahead }
  m.missiles.push(rack)
  bridgeShot(m, ahead)
  assert.equal(m.interceptions, 0)
  m.missiles.push(far)
  const wall = { x1: -3, x2: 3, y1: 0, y2: 8, z1: 7, z2: 8 }
  m.walls.push(wall)
  assert.equal(m.missileVisible(missileAt(far)), false)
  bridgeShot(m, missileAt(far))
  assert.equal(m.interceptions, 0)
  m.walls.pop()
  const middle = missileAt(far)
  const p = m.player
  const near = { ...far, progress: 0, from: point((p.x + middle.x) / 2, (p.y + middle.y) / 2, (p.z + middle.z) / 2) }
  m.missiles.push(near)
  m.weapon = m.selected = 'pistol'
  m.held = false
  bridgeShot(m, middle)
  assert.equal(countSound(m, 'pistol'), 1)
  assert.equal(near.intercepted, true)
  assert.equal(far.intercepted, undefined)
  assert.equal(m.interceptions, 1)
})

test('uncommitted scouts stagger impacts while preserving the full telegraph at 30, 60 and 120 Hz', () => {
  for (const difficulty of ['recruit', 'standard', 'veteran']) {
    for (const hz of [30, 60, 120]) {
      const m = new Mission(difficulty, 1)
      m.enemies = []
      for (const x of [-1, 0, 1]) {
        m.spawn(x, m.player.z - 5)
        Object.assign(m.enemies.at(-1), { cooldown: 0, role: undefined })
      }
      const hits = []
      const locks = new Map()
      const k = controls()
      for (let frame = 0; frame < 3 * hz && hits.length < 3; frame++) {
        const hp = m.hp
        m.tick(k, 1 / hz)
        for (const e of m.enemies) if (e.target && !locks.has(e)) locks.set(e, frame)
        if (m.hp < hp) hits.push(frame)
      }
      assert.equal(hits.length, 3)
      assert.equal(locks.size, 3)
      for (const [i, frame] of [...locks.values()].entries()) {
        if (i) assert.ok((hits[i] - hits[i - 1]) / hz > 0.2)
        assert.ok(Math.abs((hits[i] - frame) / hz - 0.85 * m.config.delay) <= 1 / hz)
      }
    }
  }
})

test('campaign opening pressure leaves a reaction window without suspending fire', (t) => {
  const trials = process.env.BLACKOUT_STRESS === '1' ? 80 : 2
  let seed, impacts = 0
  t.mock.method(Math, 'random', () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
  for (const difficulty of ['standard', 'recruit', 'veteran']) {
    for (let chapter = 1; chapter <= 5; chapter++) {
      for (let trial = 1; trial <= trials; trial++) {
        seed = 12973 * trial
        const m = new Mission(difficulty, chapter)
        const k = controls()
        let lastFrame = -Infinity
        for (let f = 0; f < 13 * 60 && m.status === 'playing'; f++) {
          const step = trial % 2 ? Math.sin(f / 48) : 0
          k.right = Math.abs(step) > 0.6 ? Math.sign(step) * 0.67 : 0
          const hp = m.hp
          m.tick(k, dt)
          m.events.length = 0
          if (m.hp >= hp) continue
          const previous = m.incoming.at(-2)
          if (f - lastFrame <= 12 || previous?.at === m.time) {
            assert.fail(JSON.stringify({ difficulty, chapter, trial, f, hits: m.incoming.slice(-2) }))
          }
          lastFrame = f
          impacts++
        }
        if (trial % 2 === 0) assert.ok(m.hp < 100, 'an unprotected stationary target must still draw fire')
      }
    }
  }
  t.diagnostic(`${15 * trials} opening encounters, ${impacts} impacts`)
})

test('Hangul articulation closes on both lips, rests at punctuation and follows the film clock on replay', async () => {
  const { speechAt, articulate } = await pureHelper('articulation')
  const { reunion } = await loadStory()
  const track = (word) => {
    const line = ['dad', '', word]
    return Array.from({ length: 121 }, (_, frame) => speechAt(line, frame / 120, 1))
  }
  assert(track('아').some((p) => p.jaw > 0.98))
  assert(track('오').some((p) => p.round > 0.98))
  assert(track('이').some((p) => p.spread > 0.98))
  assert.deepEqual(track('마'), track('마'.normalize('NFD')))
  const closed = track('밥').map((p) => p.seal > 0.95)
  assert.equal(closed.filter((v, i) => v && !closed[i - 1]).length, 2)
  const line = reunion[1]
  const rest = speechAt(line, 0, 3.4)
  const frames = Array.from({ length: 409 }, (_, i) => speechAt(line, i / 120, 3.4))
  assert.deepEqual(frames.at(-1), rest)
  assert(frames.slice(60, 240).filter((p) => p.jaw === 0 && p.seal === 0).length >= 18)
  for (const hz of [30, 60, 120]) {
    speechAt(line, 0.2, 1)
    for (let i = hz * 3.4; i >= 0; i--) {
      const p = speechAt(line, i / hz, 3.4)
      assert.deepEqual(p, frames[i * (120 / hz)])
      const face = { jaw: { rotation: { x: 0.028 } }, lips: { scale: { x: 1 }, position: { y: 0, z: 0 } } }
      articulate(face, p)
      assert(face.jaw.rotation.x >= 0 && face.jaw.rotation.x <= 0.114)
      assert(face.lips.scale.x >= 0.83 && face.lips.scale.x <= 1.16)
    }
  }
})

test('the escort shares a single dialogue clock across pauses, interruptions and same-time retries', async () => {
  const { timedConversation, radioSeconds } = await loadStory()
  const dialogue = timedConversation()
  const escort = (time) => {
    const m = new Mission('standard', 2)
    Object.assign(m, { time, rescued: true, flashlight: true, power: 2, evacStep: 1, enemies: [] })
    Object.assign(m.player, m.evacPosition)
    return m
  }
  const m = escort(100)
  const first = dialogue(m)
  assert.equal(first.line[0], 'medic')
  assert.equal(first.since, 100)
  m.time += 0.5
  assert.equal(dialogue(m), first)
  assert.equal(dialogue(m), first)
  m.time = first.since + radioSeconds
  const next = dialogue(m)
  assert.equal(next.line[0], 'dad')
  assert.equal(next.since, m.time)
  m.flashlight = false
  m.time += 0.15
  const interrupt = dialogue(m)
  assert.equal(interrupt.line[0], 'medic')
  assert.match(interrupt.line[2], /불빛/)
  assert.equal(interrupt.since, m.time)
  assert.deepEqual(dialogue(escort(m.time)).line, first.line)
})

test('the shipped rescue glove meets the bus glass without crossing it, even on a seek or replay', async () => {
  const { Group, Vector3 } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  const data = await readFile(new URL('../public/games/seoul-blackout/models/promise.glb', import.meta.url))
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  const mock = 'export function model(owner,file,apply){return apply(owner.parent.userData.rig)}'
  const { windowTouch } = await pureHelper('window-touch', {
    three: import.meta.resolve('three'),
    './story': await helperUrl('story'),
    './asset': 'data:text/javascript;base64,' + Buffer.from(mock).toString('base64'),
  })
  const { paneTouch, crossingSeconds, windowBeat, windowCut } = await loadStory()
  assert(windowBeat(0.5) < 1)
  assert.equal(windowBeat(windowCut / crossingSeconds), 1)
  assert.equal(windowBeat(1), 2)
  const bus = new Group()
  bus.userData.rig = scene
  const hand = windowTouch(bus, null)
  await hand.ready
  const v = new Vector3()
  const press = (t) => {
    const imprint = hand.update(t, true)
    bus.updateMatrixWorld(true)
    let min = Infinity
    bus.traverseVisible((o) => {
      if (!o.isSkinnedMesh) return
      assert.equal(o.skeleton.bones.length, 17)
      o.skeleton.update()
      const count = o.geometry.getAttribute('position').count
      for (let j = 0; j < count; j++) min = Math.min(min, o.getVertexPosition(j, v).applyMatrix4(o.matrixWorld).x)
    })
    assert(min >= 1.31348, 'hand crossed glass at ' + t + 's, x=' + min)
    return { min, imprint }
  }
  assert.equal(hand.update(0, false), 0)
  assert.equal(press(4).min, Infinity)
  hand.update(-1, false)
  assert.equal(press(0).min, Infinity)
  for (const t of [2.56, 2.94, 3.27, 3.4, 3.47, 3.53, paneTouch, 4.73, 4.85, 5.1, 5.52]) {
    assert(Number.isFinite(press(t).min))
  }
  const held = press(4)
  assert.equal(held.imprint, 1)
  assert(held.min < 1.315)
  assert.equal(press(windowCut).min, Infinity)
  assert.deepEqual(press(4), held)
})

test('breach sparks start at the coach skin, replay on the pod clock and respect reduced effects', async () => {
  const { MeshStandardMaterial } = await import('three')
  const { breachContact } = await pureHelper('breach-contact', { three: import.meta.resolve('three') })
  const material = new MeshStandardMaterial({ vertexColors: true })
  for (const side of [-1, 1]) {
    // Exercise both the proxy RGB and the Blender RGBA vertex layout.
    const { mesh, update } = breachContact(material, side < 0 ? 3 : 4)
    const { index, attributes, drawRange } = mesh.geometry
    const eye = point(side * 4.8, 1.64, 2.18)
    assert.equal(mesh.material, material)
    const at = (t, calm = false, aim = 'bus') => {
      update({ ...point(side * 1.96, 1.93, -0.58), aim, flight: 1.4, age: 1.4 + t }, eye, calm)
      if (!mesh.visible) return null
      assert(drawRange.count > 0 && drawRange.count <= index.count)
      const vertices = 1 + Math.max(...index.array.slice(0, drawRange.count))
      const xyz = attributes.position.array.slice(0, vertices * 3)
      assert(xyz.every(Number.isFinite))
      for (let i = 0; i < xyz.length; i += 3) assert(side * xyz[i] >= 1.315, 'spark clipped through coach')
      return { xyz, tint: attributes.color.array.slice(0, vertices * attributes.color.itemSize) }
    }
    assert.equal(at(-0.01), null)
    assert.equal(at(0.22), null)
    const burst = at(0.304)
    assert(burst)
    assert.notDeepEqual(at(0.385), burst)
    assert.equal(at(0.304, true), null)
    assert.equal(at(0.304, false, 'crew'), null)
    assert.equal(at(0.62), null)
    assert.deepEqual(at(0.304), burst)
  }
})

test('sight brackets invert the actual magnified image and stop at the housing', async () => {
  const { sightScale } = await pureHelper('sight')
  for (const low of [true, false]) {
    for (const radius of [0.128, 0.1556]) {
      const scope = { low, radius }
      for (let i = 0; i <= 93; i++) {
        const k = i / 100
        const original = (k * radius * (low ? 1 : 0.99 - 0.025 * k * k)) / 2.45
        const gain = sightScale(scope, 0.6 * original, -0.8 * original)
        assert(Math.abs(2160 * (original * gain - k * radius)) < 0.005)
      }
      for (const k of [0.4, 0.7, 1.2]) assert.equal(sightScale(scope, radius * k, 0), 0)
      assert.equal(sightScale(scope, 0, radius * 2), 0)
      assert.equal(sightScale(scope, -radius * 2, 0), 1)
      assert.equal(sightScale(scope, 0, -radius * 2), 1)
    }
  }
})

test('Salvo keeps every authored triangle on one of twelve rigid panels, including the optics', async () => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const data = await readFile(new URL('../public/games/seoul-blackout/models/salvo.glb', import.meta.url))
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  const { splitShell } = await pureHelper('salvo', {
    three: import.meta.resolve('three'),
    './bridge-mesh': 'data:text/javascript,export function finish(){}',
    './asset': 'data:text/javascript,export function model(){}',
  })
  const hull = scene.getObjectByName('Salvo')
  assert(hull.matrix.equals(hull.matrix.clone().identity()))
  const g = splitShell(hull.geometry)
  const parts = new Set(), lamps = new Set()
  assert.equal(g.index.count, hull.geometry.index.count)
  const { panel, color, position } = g.attributes
  for (let i = 0; i < g.index.count; i++) {
    const v = g.index.getX(i)
    const section = panel.getW(v)
    parts.add(section)
    assert.equal(section, panel.getW(g.index.getX(i - i % 3)))
    if (color.getX(v) > 0.19 && color.getY(v) < 0.001 && color.getZ(v) < 0.001)
      lamps.add(Math.round(color.getX(v) * 100))
    assert.equal(position.getY(v), Math.fround(hull.geometry.attributes.position.getY(hull.geometry.index.getX(i))))
  }
  g.computeBoundingBox()
  assert(Math.abs(g.boundingBox.max.y - 0.845) < 0.001 && Math.abs(g.boundingBox.min.y + 0.67) < 0.001)
  assert.equal(parts.size, 12)
  assert.deepEqual(lamps, new Set([100, 56, 27]))
})

test('the rescue glove stays on the moving shoulder and releases before the shutter', async () => {
  const { Bone, Vector3, Quaternion } = await import('three')
  const { support } = await pureHelper('escort', { three: import.meta.resolve('three'), './mission': await helperUrl('mission') })
  function actor(x, z, scale) {
    const root = new Bone(), body = new Bone(), head = new Bone()
    root.position.set(x, 0, z)
    root.scale.setScalar(scale)
    root.add(body)
    body.add(head)
    const limbs = [-1, 1].map(side => {
      const arm = new Bone(), forearm = new Bone()
      body.add(arm)
      arm.add(forearm)
      arm.position.set(0.203 * side, 0.435, 0)
      forearm.position.y = -0.301
      return { arm, forearm }
    })
    return { body, head, limbs, walking: 0 }
  }
  const party = [actor(0, 0, 1), actor(0.588, -0.096, 0.89), actor(0, -1.1, 0.97)]
  const { forearm } = party[0].limbs[1], shoulder = party[1].limbs[0].arm
  const palm = new Bone()
  palm.name = 'CrewPalmB'
  palm.position.y = -0.257
  function pose(d, t, walking) {
    for (const walker of party) {
      walker.walking = +walking
      walker.body.position.y = 0.95 + 0.025 * Math.sin(t * 7)
      walker.body.rotation.set(walker === party[1] ? 0.27 : 0.11, 0.03 * Math.cos(t), 0)
      walker.head.rotation.set(0, 0, 0)
      for (const { arm, forearm } of walker.limbs) {
        arm.rotation.set(0.08, 0, 0.14)
        forearm.rotation.set(-0.45, 0, 0)
      }
    }
    shoulder.rotation.set(-0.4 + 0.05 * Math.sin(t * 3), 0.24, -0.13)
    support(party, d, t, 0)
  }
  pose(0, 0, false)
  const fallback = forearm.quaternion.clone()
  forearm.add(palm)
  const local = new Vector3(), last = new Quaternion()
  for (let i = 0; i <= 600; i++) {
    const d = i / 24
    pose(d, i / 30, i % 30 > 5)
    if (i === 0) assert.ok(fallback.angleTo(forearm.quaternion) < 1e-6)
    if (i) assert.ok(last.angleTo(forearm.quaternion) < 0.36)
    last.copy(forearm.quaternion)
    if (d === 0 || (d >= 4.21 && d <= 22.26)) {
      // The inner palm pad sits just above the crown of the quilted sleeve.
      palm.localToWorld(local.set(-0.03, -0.055, 0))
      shoulder.worldToLocal(local)
      assert.ok(Math.abs(local.y - 0.078) < 0.004 && Math.abs(local.z) < 0.012 && Math.abs(local.x) < 0.01)
    } else if (d >= 24.5 || (d >= 1.4 && d <= 2.4)) assert.ok(palm.quaternion.angleTo(new Quaternion()) < 1e-6)
  }
})

async function loadHallCrew(patients = false) {
  const three = import.meta.resolve('three')
  const { Scene } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  const data = await readFile(new URL('../public/games/seoul-blackout/models/responders.glb', import.meta.url))
  const scene = new Scene()
  scene.userData.kit = (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')).scene
  if (patients) {
    const bytes = await readFile(new URL('../public/games/seoul-blackout/models/civilians.glb', import.meta.url))
    scene.userData.patients = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene
  }
  const stub = (source) => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
  const utils = 'three/addons/utils/BufferGeometryUtils.js'
  const bevel = 'three/addons/geometries/RoundedBoxGeometry.js'
  const imports = {
    three,
    [utils]: import.meta.resolve(utils),
    './asset': stub(`export function model(owner,name,apply){
        if(name==='responders') apply(owner.userData.kit)
        if(name==='civilians' && owner.userData.patients) apply(owner.userData.patients)
      }
      export function stationFinish(){}`),
    './crew-kit': stub('export function crewKit(){return {update(){},locks:[{},{},{}]}}'),
    './guide-lamp': stub('export function guideLamp(){}'),
    './bridge-mesh': await helperUrl('bridge-mesh', { three, [bevel]: import.meta.resolve(bevel) }),
    './escort': await helperUrl('escort', { three, './mission': await helperUrl('mission') }),
  }
  for (const name of ['footing', 'patient-light', 'spectacles', 'story', 'expression', 'articulation',
    'responder', 'evacuees', 'hall-steps']) imports['./' + name] = await helperUrl(name, imports)
  const { rescueCrew } = await pureHelper('hall-crew', imports)
  const crew = rescueCrew(scene, null)
  await crew.ready
  return { scene, crew }
}

test('all four walkers carry their weight onto the ramp and sound each contact on landing', async () => {
  const { Quaternion, Vector3 } = await import('three')
  const { scene, crew } = await loadHallCrew(true)
  const m = new Mission('standard', 3)
  Object.assign(m, { status: 'won', freedom: 2 })
  const floor = z => Math.min(0.59, Math.max(0, -z - 28.4) * 0.59 / 1.63)
  const point = new Vector3(), turn = new Quaternion()
  const cast = ['Responder2', 'Boarding0', 'Boarding1', 'Boarding2'].map((name, i) => {
    const { geometry, skeleton } = scene.getObjectByName(name)
    const { position, skinIndex, skinWeight } = geometry.attributes
    const feet = ['FootA', 'FootB'].map(key => {
      // Extract the actual lower 20 mm of the Blender boots and shoes.
      // These vertices are rigidly weighted, so one matrix suffices.
      const foot = skeleton.getBoneByName(key)
      const joint = skeleton.bones.indexOf(foot)
      const points = []
      for (let k = 0; k < position.count; k++) {
        if (skinIndex.getX(k) !== joint) continue
        point.fromBufferAttribute(position, k).applyMatrix4(skeleton.boneInverses[joint])
        if (point.y > (i < 2 ? -0.074 : -0.034)) continue
        assert.equal(skinWeight.getX(k), 1)
        points.push(point.clone())
      }
      assert.ok(points.length > 300)
      return { foot, points, last: new Quaternion() }
    })
    return { name, feet, pelvis: skeleton.getBoneByName('Pelvis'), height: 0, velocity: 0 }
  })
  let reference
  for (const hz of [30, 60, 120]) {
    const sounds = []
    const samples = []
    for (let tick = 0; tick <= hz * 8; tick++) {
      const t = tick / hz
      crew.update(m, tick ? 1 / hz : 0, 7.3 + t, 7.3 + t, 0, t)
      scene.updateMatrixWorld(true)
      for (const step of crew.steps) {
        assert.ok(Math.abs(step.y - floor(step.z)) < 0.00026)
        sounds.push(step.surface)
      }
      for (const walker of cast) {
        const { name, feet, pelvis } = walker
        const y = pelvis.matrixWorld.elements[13]
        const velocity = (y - walker.height) * hz
        if (tick > 1) assert.ok(Math.abs(velocity - walker.velocity) * hz < 18, name + ' pelvis pop at ' + t)
        walker.height = y
        walker.velocity = velocity
        if (tick % (hz / 30) === 0) samples.push(y)
        const clearances = feet.map(({ foot, points, last }) => {
          foot.getWorldQuaternion(turn)
          if (tick) assert.ok(last.angleTo(turn) * hz < 8.2, name + ' ankle snap at ' + t)
          last.copy(turn)
          let min = Infinity
          for (const p of points) {
            point.copy(p).applyMatrix4(foot.matrixWorld)
            min = Math.min(min, point.y - floor(point.z))
          }
          return min
        })
        const gap = Math.min(...clearances)
        assert.ok(gap >= -0.00015 && gap < 0.0016, JSON.stringify({ name, t, gap }))
        if (Math.max(...clearances) > 0.072 && (name !== 'Responder2' || (t > 5.18 && t < 6.67))) {
          const support = clearances[0] < clearances[1] ? -1 : 1
          assert.ok(pelvis.position.x * support > 0.01, name + ' leaning away from planted foot at ' + t)
        }
      }
    }
    assert.equal(sounds.length, 76)
    assert.equal(sounds.filter(kind => kind === 'ramp').length, 12)
    if (reference) samples.forEach((y, i) => assert.ok(Math.abs(y - reference[i]) < 1e-6))
    reference = samples
  }
})

test('the hall culling spheres contain the skinned cast in the scanner, escape and boarding shots', async () => {
  const { Vector3 } = await import('three')
  const { scene, crew } = await loadHallCrew()
  const m = new Mission('standard', 3)
  const point = new Vector3()
  const cast = new Set()
  function check() {
    scene.updateMatrixWorld(true)
    scene.traverseVisible(mesh => {
      if (!mesh.isSkinnedMesh || !/^(Boarding|Responder)\d$/.test(mesh.name)) return
      cast.add(mesh.name)
      assert.ok(mesh.frustumCulled && mesh.boundingSphere)
      const { center, radius } = mesh.boundingSphere
      let farthest = 0
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
        farthest = Math.max(farthest, mesh.getVertexPosition(i, point).distanceToSquared(center))
      assert.ok(farthest <= radius * radius, mesh.name + ' escaped its culling sphere at ' + Math.sqrt(farthest))
    })
  }
  crew.update(m, 1 / 60, 5.8, 0, 0, 5.8)
  check()
  assert.equal(cast.size, 3)
  m.freedom = 2
  for (const t of [0.38, 2.1, 5.2, 7.3]) {
    crew.update(m, 1 / 60, t, t, 0)
    check()
  }
  m.status = 'won'
  for (const t of [0, 1.8, 3.2, 4.7, 6.2, 7.9]) {
    crew.update(m, 1 / 60, 7.3 + t, 7.3 + t, 0, t)
    check()
  }
  assert.equal(cast.size, 6)
})

test('the responder glove stays wrapped around the 04 key during presentation and release', async () => {
  const { Matrix4, Vector3 } = await import('three')
  const { scene, crew } = await loadHallCrew()
  const captain = scene.getObjectByName('Responder1')
  const key = scene.getObjectByName('Exit04Key')
  const { bones, boneInverses } = captain.skeleton
  const { position, skinIndex } = captain.geometry.attributes
  const vertices = new Map()
  for (let i = 0; i < skinIndex.count; i++)
    if (/^Crew(Palm|Fingers|Tips|Thumb)A$/.test(bones[skinIndex.getX(i)].name)) vertices.set(i, new Vector3())
  assert(vertices.size > 0)
  const indices = captain.geometry.index.array
  const faces = []
  for (let i = 0; i < indices.length; i += 3)
    if (vertices.has(indices[i])) faces.push([vertices.get(indices[i]), vertices.get(indices[i + 1]), vertices.get(indices[i + 2])])
  const m = new Mission('standard', 3)
  const axis = new Matrix4(), pose = new Matrix4(), v = new Vector3()
  // Signed distance to the three nested boxes of the butt, enamel and number plate.
  function gap(p) {
    const x = Math.abs(p.x), z = Math.abs(p.z)
    return Math.min(
      Math.max(x - 0.041, Math.abs(p.y - 0.007) - 0.0105, z - 0.016),
      Math.max(x - 0.05, Math.abs(p.y - 0.063) - 0.054, z - 0.021),
      Math.max(x - 0.04, Math.abs(p.y - 0.062) - 0.028, z - 0.026),
    )
  }
  for (const turn of [false, true]) {
    if (turn) Object.assign(m, { freedom: 1, wave: 3 })
    for (let i = 0; i <= 180; i++) {
      const t = i / 60
      if (turn) crew.update(m, 1 / 60, t, 0, 1)
      else crew.update(m, 1 / 60, 4.5 + t, 0, 0, 4.5 + t)
      scene.updateMatrixWorld(true)
      axis.copy(key.matrixWorld).invert()
      let last = -1, nearest = Infinity, depth = 0
      for (const [id, p] of vertices) {
        const joint = skinIndex.getX(id)
        if (last !== joint) pose.multiplyMatrices(bones[joint].matrixWorld, boneInverses[joint]).premultiply(axis)
        last = joint
        v.fromBufferAttribute(position, id).applyMatrix4(pose)
        if (i) assert.ok(p.distanceToSquared(v) < 0.012 ** 2)
        nearest = Math.min(nearest, Math.abs(gap(p.copy(v))))
      }
      for (const [a, b, c] of faces) depth = Math.min(depth, gap(v.copy(a).add(b).add(c).multiplyScalar(1 / 3)))
      assert.ok(nearest < 0.001 && depth > -0.004, JSON.stringify({ turn, t, nearest, depth }))
    }
  }
})

test('shared weapon templates preserve the authored bevel, normals and independent paint', async () => {
  const T = await import('three')
  const addon = 'three/addons/geometries/RoundedBoxGeometry.js'
  const { RoundedBoxGeometry } = await import(addon)
  const { batch } = await pureHelper('weapon-mesh', {
    three: import.meta.resolve('three'),
    [addon]: import.meta.resolve(addon),
  })
  const group = new T.Group(), mat = new T.MeshBasicMaterial()
  function assemble() {
    const b = batch()
    b.box(0x101318, 1, 2, 3, 32, 5, 20, 7, 0.52, -0.11, 0.9)
    b.cylinder(0x101318, 4, 8, 1, 9, 32, 'x', 15)
    b.cylinder(0x101318, 8, 6, 5, 4, 20, 'z', 18, 2)
    b.box(0x101318, 1, 2, 3, 32, 5, 20)
    return b.build(group, mat).geometry
  }
  const g = assemble()
  let id = 0
  const a = new T.Vector3(), b = new T.Vector3()
  for (const shape of [
    new RoundedBoxGeometry(32, 5, 20, 1, 7).rotateX(0.52).rotateY(-0.11).rotateZ(0.9).translate(1, 2, 3),
    new T.CylinderGeometry(9, 9, 32, 15).rotateZ(Math.PI / 2).translate(4, 8, 1),
    new T.CylinderGeometry(4, 2, 20, 18).rotateX(Math.PI / 2).translate(8, 6, 5),
    new T.BoxGeometry(32, 5, 20).translate(1, 2, 3),
  ]) {
    const reference = shape.index ? shape.toNonIndexed() : shape
    for (let k = 0; k < reference.attributes.position.count; k++, id++) {
      for (const channel of ['position', 'normal']) {
        a.fromBufferAttribute(reference.attributes[channel], k)
        b.fromBufferAttribute(g.attributes[channel], id)
        assert.ok(a.distanceTo(b) < 0.00001)
      }
    }
  }
  assert.equal(g.attributes.position.count, id)
  const preview = assemble()
  preview.attributes.color.setX(0, 1)
  assert.notEqual(g.attributes.color.getX(0), 1)
})

test('the passenger glass holds breath and hand traces on the cut clock and clears both on exit', async () => {
  const { Group, Mesh, MeshStandardMaterial, ShaderMaterial } = await import('three')
  const mock = 'data:text/javascript;base64,' + Buffer.from(`
    export function model(owner,file,apply){apply(owner.parent.userData.rig)}
    export function stationFinish(){}
    export function releaseModel(){}
    export function coachPassenger(owner){return owner.parent.userData.patient}
    export function coachDamage(){}
    export const damageShader=''
    export function windowTouch(owner){return owner.parent.userData.hand}
  `).toString('base64')
  const { rescueBus } = await pureHelper('boulevard-bus', {
    three: import.meta.resolve('three'),
    './story': await helperUrl('story'),
    './windscreen': await helperUrl('windscreen'),
    './asset': mock,
    './coach-passenger': mock,
    './coach-damage': mock,
    './window-touch': mock,
  })
  const { windowCut } = await pureHelper('story')
  const rig = new Group(), bus = new Group(), axle = new Group()
  const glass = new MeshStandardMaterial({ name: 'Cabin' })
  axle.name = 'RescueAxle'
  rig.add(axle, new Mesh(undefined, glass))
  const patient = { detailed: true, update() {} }
  const hand = { present: true, update(t) { return this.present && t > 3.56 ? 1 : 0 } }
  Object.assign(bus.userData, { rig, patient, hand })
  const coach = rescueBus(bus, null, new ShaderMaterial())
  await coach.ready
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  glass.onBeforeCompile(shader)
  function at(t, time) {
    coach.update(null, time, -44, 100, 0, t)
    return shader.uniforms.film.value.toArray()
  }
  const clear = [-1, 0, 0, 0]
  const held = at(3.8, 43.8)
  assert.equal(held[1], 1)
  assert(held[2] > 0.9 && held[3] > 0.9)
  assert.deepEqual(at(windowCut, 72), clear)
  assert.deepEqual(at(-1, 36), clear)
  assert.deepEqual(at(3.8, 10), held)
  assert(at(5, 40)[2] < held[2] && at(1.1, 36)[3] === 0)
  hand.present = false
  assert.deepEqual(at(3.8, 10), [held[0], 0, held[2], held[3]])
  patient.detailed = false
  assert.deepEqual(at(3.8, 10), clear)
})

test('Jeongho rolls the open palm against the inside of the actual 07 window without twisting his wrist', async () => {
  const three = import.meta.resolve('three')
  const { DoubleSide, Group, Matrix4, PerspectiveCamera, Quaternion, Raycaster, Vector3 } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  async function scene(name) {
    const bytes = await readFile(new URL('../public/games/seoul-blackout/models/' + name + '.glb', import.meta.url))
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene
  }
  const bus = new Group(), detail = new Group()
  bus.add(detail)
  detail.userData.kit = await scene('civilians')
  const cabin = await scene('rescue07')
  cabin.updateMatrixWorld(true)
  const glass = cabin.getObjectByName('RescueShell_5')
  glass.material.side = DoubleSide
  const ray = new Raycaster(new Vector3(1.2, 1.92, 1.5), new Vector3(1, 0, 0))
  const inside = ray.intersectObject(glass)[0].point.x
  assert(Math.abs(inside - 1.309) < 0.001)
  const stub = (body) => 'data:text/javascript;base64,' + Buffer.from(body).toString('base64')
  const utils = 'three/addons/utils/BufferGeometryUtils.js'
  const bevel = 'three/addons/geometries/RoundedBoxGeometry.js'
  const imports = {
    three, [utils]: import.meta.resolve(utils),
    './asset': stub('export async function model(o,n,apply){apply(o.userData.kit)} export function stationFinish(){}'),
    './guide-lamp': stub('export function guideLamp(){}'),
    './bridge-mesh': await helperUrl('bridge-mesh', { three, [bevel]: import.meta.resolve(bevel) }),
    './escort': await helperUrl('escort', { three, './mission': await helperUrl('mission') }),
  }
  for (const name of ['footing', 'patient-light', 'spectacles', 'story', 'expression', 'articulation', 'responder', 'evacuees'])
    imports['./' + name] = await helperUrl(name, imports)
  const { coachPassenger } = await pureHelper('coach-passenger', imports)
  const patient = coachPassenger(detail, null)
  await patient.ready
  const mesh = detail.getObjectByName('Jeongho07')
  const { bones } = mesh.skeleton
  const wrist = mesh.skeleton.getBoneByName('WristA')
  const { skinIndex, skinWeight } = mesh.geometry.attributes
  const digits = ['Index', 'Middle', 'Ring', 'Little', 'Thumb']
  const segments = digits.map((name) => ['', 'Mid', 'Tip'].map((suffix) => mesh.skeleton.getBoneByName(name + suffix)))
  const moving = new Set(segments.flat())
  const arm = new Set([...moving, wrist, mesh.skeleton.getBoneByName('SleeveA')])
  const weighted = new Set()
  const selected = []
  for (let i = 0; i < skinIndex.count; i++) {
    let include = false
    for (let j = 0; j < 4; j++) {
      if (!skinWeight.getComponent(i, j)) continue
      const bone = bones[skinIndex.getComponent(i, j)]
      weighted.add(bone)
      if (arm.has(bone)) include = true
    }
    if (include) selected.push(i)
  }
  assert.equal(bones.length, 40)
  assert.equal(moving.size, 15)
  for (const joint of moving) assert(weighted.has(joint), 'missing skin weights for ' + joint.name)
  const closed = new Map()
  const uncurled = new Map()
  const camera = new PerspectiveCamera(), local = new Matrix4(), vertex = new Vector3()
  camera.position.set(2.14, 1.93, -42.62)
  bus.position.z = -44
  const prev = new Quaternion(), now = new Quaternion()
  for (let frame = 0; frame <= 172; frame++) {
    const t = frame / 30
    bus.position.y = 0.009 * Math.sin(t * 8)
    bus.rotation.z = 0.0024 * Math.sin(t * 3)
    patient.update(camera, 80 + t, t, 0, true)
    bus.updateMatrixWorld(true)
    local.copy(bus.matrixWorld).invert().multiply(mesh.matrixWorld)
    if (frame === 0) for (const joint of moving) closed.set(joint, joint.quaternion.clone())
    if (t >= 1 && t <= 3) {
      for (const [joint] of segments) {
        if (!uncurled.has(joint) && joint.quaternion.angleTo(closed.get(joint)) > 0.07) uncurled.set(joint, frame)
      }
    }
    if (frame === 120) {
      for (const joint of moving) {
        assert(joint.quaternion.angleTo(closed.get(joint)) > 0.036, joint.name + ' did not extend')
      }
      assert.equal(uncurled.size, 5)
      assert(new Set(uncurled.values()).size >= 3, 'the fingers moved in lockstep')
    }
    wrist.getWorldQuaternion(now)
    if (frame) assert(prev.angleTo(now) < 0.2, 'palm snapped at ' + t)
    prev.copy(now)
    const pads = [Infinity, Infinity, Infinity, Infinity, Infinity]
    for (const i of selected) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(local)
      const gap = inside - vertex.x
      assert(gap >= 0, 'inner glass crossing at ' + t)
      if (vertex.y < 1.89 || vertex.y > 2.03) continue
      const pad = vertex.y < 1.935 ? 0 : vertex.z < 1.465 ? 1 : vertex.z < 1.49 ? 2 : vertex.z < 1.53 ? 3 : 4
      pads[pad] = Math.min(pads[pad], gap)
    }
    if (frame === 75) assert(pads[3] < 0.002 && pads[0] > 0.003)
    if (t >= 2.9 && t <= 4.8) assert(pads.every((gap) => gap < 0.002))
  }
})

test('the hall sniper covers a live launch with a dodgeable shot and no competing dive lock', () => {
  for (const hz of [30, 60, 120]) {
    for (const level of ['recruit', 'standard', 'veteran']) {
      for (const dodge of [true, false]) {
        const m = new Mission(level, 3)
        Object.assign(m, {
          freedom: 1, wave: 1, serial: 6, nextWave: 0, enemies: [],
          player: point(-3, 1.64, -6), sequence: 1330057,
        })
        const step = (right = 0) => m.tick({ ...controls(), right }, 1 / hz)
        step()
        const sniper = m.enemies.find((e) => e.role === 'sniper')
        const diver = m.enemies.find((e) => e.role === 'interceptor')
        while (m.time < 3.5 && !sniper.target) step()
        assert(sniper.target && m.threatensPlayer(sniper))
        assert(m.pods.length || m.enemies.some((e) => e.carrier && e.attacksHostages))
        assert(m.events.some((e) => e.type === 'sound' && e.name === 'warn' && e.at === sniper))
        const start = m.time, lock = { ...m.player }
        while (sniper.target && m.time - start < 2.5) {
          assert.deepEqual(sniper.target, lock)
          assert.equal(diver.target, null)
          step(dodge && m.time - start < 0.5 ? 1 : 0)
        }
        assert.equal(sniper.target, null)
        assert(Math.abs(m.time - start - 1.65 * m.config.delay) <= 1 / hz)
        assert.equal(m.hp, dodge ? 100 : 100 - 28 * m.config.damage)
      }
    }
  }
})

test('neutralising the carrier keeps the hall sniper on the crew and its lens turns before locking', () => {
  const m = new Mission('standard', 3)
  Object.assign(m, {
    freedom: 1, wave: 1, serial: 6, nextWave: 0, enemies: [],
    player: point(-3, 1.64, -6), sequence: 1330057,
  })
  advance(m, 0.1)
  const sniper = m.enemies.find((e) => e.role === 'sniper')
  m.enemies = m.enemies.filter((e) => !e.carrier)
  let yaw = sniper.yaw, maxTurn = 0
  while (m.time < 3.5 && !sniper.target) {
    m.tick(controls(), dt)
    const turn = sniper.yaw - yaw
    maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))))
    yaw = sniper.yaw
  }
  assert(sniper.attacksHostages)
  const angle = Math.atan2(sniper.target.x - sniper.x, sniper.target.z - sniper.z) - yaw
  assert(Math.cos(angle) > 0.99999)
  assert(maxTurn < 0.1)
})

test('a late hall sniper cannot take away the last chance to defuse the claw', () => {
  const m = new Mission('standard', 3)
  Object.assign(m, {
    freedom: 1, wave: 1, serial: 6, nextWave: 0, enemies: [],
    player: point(-3, 1.64, -6), sequence: 1330057,
  })
  advance(m, 0.1)
  const sniper = m.enemies.find((e) => e.role === 'sniper')
  m.enemies = m.enemies.filter((e) => e.carrier || e === sniper)
  sniper.cooldown = 10
  while (!m.pods.length && m.time < 4) m.tick(controls(), dt)
  const pod = m.pods[0]
  pod.age = pod.flight + pod.fuse - 2
  sniper.cooldown = 0
  advance(m, 0.5)
  assert(m.canSee(sniper, m.player))
  assert(sniper.attacksHostages && !m.threatensPlayer(sniper))
  assert.equal(m.pods.length, 1)
})

test('the Dongho clock ticks in mission time on both faces with or without the GLB', async () => {
  const { Scene, Vector3 } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  const data = await readFile(new URL('../public/games/seoul-blackout/models/interlock.glb', import.meta.url))
  const kit = (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')).scene
  const { interlock } = await pureHelper('hall-interlock', {
    three: import.meta.resolve('three'),
    './asset': 'data:text/javascript,' + encodeURIComponent(`
      export function stationFinish(){}
      export async function model(scene, name, apply) { if (scene.userData.kit) apply(scene.userData.kit) }
    `),
  })
  for (const asset of [undefined, kit]) {
    const scene = new Scene()
    scene.userData.kit = asset
    const lock = interlock(scene, null, [])
    await lock.ready
    const visible = new Map()
    scene.traverseVisible(o => { if (o.name) visible.set(o.name, o) })
    const pivot = visible.get('StationClock').getWorldPosition(new Vector3())
    assert.ok(pivot.distanceTo(new Vector3(0, 5.61, 0)) < 0.001)
    const second = visible.get('SecondHand')
    const step = -Math.PI / 30
    for (const z of [10, -10, 10]) {
      for (const [elapsed, tick] of [[0, 42], [1 / 12, 42.5], [0.2, 43], [0.9, 43], [17.25, 60], [17.25, 60]]) {
        lock.advance(elapsed, z)
        const seconds = 49 * 60 + 43 + elapsed
        for (const [hand, angle] of [
          [second, step * (49 * 60 + tick)],
          [visible.get('MinuteHand'), step * seconds / 60],
          [visible.get('HourHand'), step * seconds / 720],
        ]) {
          assert.ok(hand.getWorldPosition(new Vector3()).distanceTo(pivot) < 1e-5)
          assert.ok(Math.abs(hand.rotation.z - angle) < 1e-6)
          assert.ok(hand.localToWorld(new Vector3(0, 0, 0.18)).z * z > 0)
        }
      }
    }
  }
})

test('the hall opening frames the clock and the captives and honours reduced motion', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three')
  const { direct } = await pureHelper('director', {
    './mission': await helperUrl('mission'),
    three: import.meta.resolve('three'),
    './story': await helperUrl('story'),
    './crossing': await helperUrl('crossing'),
  })
  for (const aspect of [390 / 844, 4 / 3, 16 / 9, 21 / 9]) {
    const camera = new PerspectiveCamera(66, aspect, 0.04, 200)
    const frame = (t, reduced) => {
      direct(camera, 3, t, reduced)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
    const inShot = (x, y, z) => {
      const p = new Vector3(x, y, z).project(camera)
      assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.65 && Math.abs(p.z) < 1, JSON.stringify(p))
    }
    frame(0.04, false)
    inShot(0, 5.61, 0)
    for (const reduced of [false, true]) {
      frame(0.21, reduced)
      for (const x of [-1.35, 0, 1.35]) inShot(x, 1.2, 0)
    }
    const end = camera.matrixWorld.clone()
    const lens = camera.fov
    frame(0.01, true)
    assert.ok(end.equals(camera.matrixWorld))
    assert.equal(lens, camera.fov)
  }
})

async function patrolBench() {
  const { Scene } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  const scene = new Scene()
  scene.userData.kit = {}
  for (const name of ['patrol', 'specialists']) {
    const data = await readFile(new URL('../public/games/seoul-blackout/models/' + name + '.glb', import.meta.url))
    scene.userData.kit[name] = (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')).scene
  }
  const imports = {
    three: import.meta.resolve('three'),
    './asset': 'data:text/javascript,' + encodeURIComponent('export async function model(o,n,apply){apply(o.userData.kit[n])}'),
  }
  for (const path of ['geometries/RoundedBoxGeometry.js', 'utils/BufferGeometryUtils.js']) {
    const name = 'three/addons/' + path
    imports[name] = import.meta.resolve(name)
  }
  for (const name of ['mission', 'airframe-damage', 'drone-specialists']) imports['./' + name] = await helperUrl(name, imports)
  const { createDrone, droneTypes } = await pureHelper('drone', imports)
  const { patrolLibrary } = await pureHelper('patrol', imports)
  const fleet = patrolLibrary(scene, null)
  await fleet.ready
  return { fleet, createDrone, droneTypes }
}

test('the aiming glass stays on its critical sphere through bank, impact and detail changes', async () => {
  const { Euler, Vector3 } = await import('three')
  const { fleet, createDrone, droneTypes } = await patrolBench()
  const { patrolPitch, patrolLensDepth } = await pureHelper('mission')
  const player = new Vector3(0, 1.64, 3)
  for (const type of droneTypes) {
    const drone = createDrone(type, fleet)
    const { root } = drone
    const role = ['interceptor', 'sniper'].includes(type) ? type : undefined
    const e = {
      x: 0.5, y: 3, z: 0, role, id: 3, yaw: -0.16, charge: 0, flash: 0, stun: 0, impactSide: 0.82,
      shellHits: [{ x: 0.82, y: 0, z: 0.57 }],
    }
    root.position.copy(e)
    for (const reduced of [false, true]) {
      for (const [close, damage] of [[false, 1], [true, 0.83], [false, 0.5], [true, 0.34], [true, 0]]) {
        e.damage = damage
        const kick = reduced ? 0 : damage * e.impactSide
        root.rotation.set(0, e.yaw + 0.18 * kick, 0.05 - 0.29 * kick, 'YXZ')
        drone.update(3, 1 / 60, 0, 0, damage, 1, reduced)
        drone.track(e, player, 0, 1 / 60, 1, 1, reduced, close, reduced)
        const depth = (role ? 0.54 * 0.71 : patrolLensDepth) * root.scale.x
        const pitch = role ? 0 : patrolPitch(e, player)
        const center = new Vector3(0, 0, depth).applyEuler(new Euler(pitch, e.yaw, 0, 'YXZ')).add(e)
        const frame = root.children[0]
        const mount = role || !close ? frame : frame.getObjectByName('Patrol_Gimbal')
        const glass = mount.children.find(o => o.geometry?.type === 'CircleGeometry')
        const rendered = role || close
          ? glass.getWorldPosition(new Vector3())
          : frame.localToWorld(new Vector3(0, 0, patrolLensDepth))
        assert.ok(rendered.distanceTo(center) < 1e-6, type + ' lens drift')
        if (close && !role) {
          const left = root.getObjectByName('Patrol_Left')
          const right = root.getObjectByName('Patrol_Right')
          if (damage === 0.83 && !reduced) assert.ok(right.position.z < left.position.z - 0.05)
          if (!damage || reduced) assert.equal(right.position.z, left.position.z)
        }
      }
    }
  }
})

test('the projector doors brace, cancel, recoil and reset without carrying a flash between rigs', async () => {
  const { Vector3 } = await import('three')
  const { fleet, createDrone } = await patrolBench()
  const player = new Vector3(0, 1.64, 3)
  for (const type of ['scout', 'heavy']) {
    const drone = createDrone(type, fleet)
    assert.equal(drone.mount(), true)
    const { root } = drone
    const gates = ['Left', 'Right'].map(side => root.getObjectByName('Patrol_Shutter_' + side))
    const rest = gates.map(gate => gate.quaternion.clone())
    const e = { id: 6, x: 0, y: 2, z: 0, yaw: 0, damage: 0, stun: 0, kind: type }
    const position = (charge, flash, time, close = true) => {
      Object.assign(e, { charge, flash })
      drone.update(time, dt, charge, flash, 0, 1, false)
      drone.track(e, player, time, dt, 1, 1, false, close)
      return gates.map((gate, i) => rest[i].angleTo(gate.quaternion))
    }
    assert.ok(position(0, 0, 0).every(a => a < 0.001))
    assert.ok(position(0.8, 0, 1).every(a => a > 2))
    assert.ok(position(0, 0, 1.02).every(a => a > 1.9))
    assert.ok(position(0, 0, 1.31).every(a => a < 0.001))
    assert.ok(position(0, 0.6, 2).every(a => a > 2.1))
    const flashes = []
    root.traverse(o => { if (o.isSprite && o.visible && o.position.y < -0.2) flashes.push(o) })
    assert.equal(flashes.length, 2)
    for (const flash of flashes) assert.equal(flash.parent, gates[0].parent)
    position(0, 0.2, 2.03, false)
    for (const flash of flashes) assert.equal(flash.parent, root.children[0])
    e.id++
    assert.ok(position(0, 0, 2.05).every(a => a < 0.001))
  }
})

test('a shell impact does not retrigger a broken lens and pooled optics clear for a fresh drone', async () => {
  const { Vector3 } = await import('three')
  const { glassDamage, mountKick } = await pureHelper('airframe-damage', { three: import.meta.resolve('three') })
  const e = { damage: 0.82, impactSide: -0.81, lensHit: { x: -0.33, y: 0.18 } }
  const fracture = new Vector3()
  assert.ok(glassDamage(e, fracture, false).z > 1)
  assert.equal(glassDamage(e, fracture, true).z, 1)
  e.shellHits = [{ x: -0.81, y: 0.1, z: 0.57 }]
  assert.ok(mountKick(e, -1) > 0.5)
  assert.equal(mountKick(e, 1), 0)
  assert.equal(glassDamage(e, fracture, false).z, 1)
  assert.equal(glassDamage({}, fracture, false).length(), 0)
})

test('the boarding medic wraps the left glove around the handrail and lets go without snapping', async () => {
  const { Vector3 } = await import('three')
  const { scene, crew } = await loadHallCrew()
  const medic = scene.getObjectByName('Responder2')
  const { skinIndex, position } = medic.geometry.attributes
  const { bones } = medic.skeleton
  const glove = []
  for (let i = 0; i < skinIndex.count; i++) {
    const name = bones[skinIndex.getX(i)].name
    if (/^Crew(Palm|Fingers|Tips|Thumb)A$/.test(name))
      glove.push({ i, name, last: new Vector3() })
  }
  assert.ok(glove.length > 0)
  // RampRails has a yellow tube and a wider black sleeve. Use their
  // nominal radii with 0.5 mm tolerance for the faceted cross section.
  function gap(x, y, z, ay, az, by, bz, radius) {
    const dy = by - ay, dz = bz - az
    const t = Math.min(1, Math.max(0, ((y - ay) * dy + (z - az) * dz) / (dy * dy + dz * dz)))
    return Math.hypot(x - 0.817, y - ay - t * dy, z - az - t * dz) - radius
  }
  const m = new Mission('standard', 3)
  Object.assign(m, { status: 'won', freedom: 2 })
  const version = position.version
  const v = new Vector3()
  for (let i = 0; i <= 480; i++) {
    const t = i / 60
    crew.update(m, 1 / 60, 7.3 + t, 7.3 + t, 0, t)
    if (t < 4.5) continue
    scene.updateMatrixWorld(true)
    let closest = Infinity, tips = 0, thumb = 0, travel = 0
    for (const point of glove) {
      medic.getVertexPosition(point.i, v).applyMatrix4(medic.matrixWorld)
      if (t > 4.5) travel = Math.max(travel, v.distanceToSquared(point.last))
      point.last.copy(v)
      if (t < 5.43 || t > 5.96) continue
      const { x, y, z } = v
      closest = Math.min(closest,
        gap(x, y, z, 1.285, -29.595, 0.976, -28.758, 0.022),
        gap(x, y, z, 1.23, -29.446, 1.037, -28.923, 0.025))
      if (point.name === 'CrewTipsA') tips += x - 0.817
      if (point.name === 'CrewThumbA') thumb += x - 0.817
    }
    assert.ok(travel < 0.06 ** 2, JSON.stringify({ t, travel }))
    if (t >= 5.43 && t <= 5.96) {
      assert.ok(closest >= -0.0005 && closest < 0.0025, JSON.stringify({ t, closest }))
      assert.ok(tips > 0 && thumb < 0)
    }
  }
  assert.equal(position.version, version, 'the grip should only move bones')
})

test('lens and armour fragments leave the struck face, cool, settle and clear even on a missing model', async () => {
  const { Scene, Matrix4, Vector3, Color } = await import('three')
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  const data = await readFile(new URL('../public/games/seoul-blackout/models/wreckage.glb', import.meta.url))
  const kit = (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')).scene
  const imports = {
    three: import.meta.resolve('three'),
    './asset': 'data:text/javascript,' + encodeURIComponent(`
      export function stationFinish(){}
      export async function model(group,name,apply) {
        if (group.parent.userData.kit) apply(group.parent.userData.kit)
      }
    `),
  }
  for (const path of ['geometries/RoundedBoxGeometry.js', 'utils/BufferGeometryUtils.js']) {
    const name = 'three/addons/' + path
    imports[name] = import.meta.resolve(name)
  }
  for (const name of ['mission', 'airframe-damage', 'drone-specialists', 'drone', 'wreck'])
    imports['./' + name] = await helperUrl(name, imports)
  const { createImpacts } = await pureHelper('impacts', imports)
  const position = new Vector3(), matrix = new Matrix4(), tint = new Color()
  const m = new Mission('standard', 3)
  m.enemies = []
  for (const asset of [kit, undefined]) {
    const scene = new Scene()
    scene.userData.kit = asset
    const fx = createImpacts(scene, 3, null)
    await fx.ready
    for (const critical of [false, true]) {
      const selected = critical ? 'OpticalShard' : 'Spall'
      const active = scene.getObjectByName(selected)
      const other = scene.getObjectByName(critical ? 'Spall' : 'OpticalShard')
      if (asset) assert.equal(active.geometry, kit.getObjectByName(selected).geometry)
      const at = new Vector3(0, 1.6, 7), normal = new Vector3(1, 0, 0)
      for (const reduced of [false, true]) {
        fx.add({ type: 'burst', size: 0.42, at, contact: { normal, critical, lethal: false } })
        fx.update(m, 1 / 60, reduced)
        assert.equal(active.count, critical ? 7 : 4)
        assert.equal(other.count, 0)
        for (let i = 0; i < active.count; i++) {
          active.getMatrixAt(i, matrix)
          assert.ok(position.setFromMatrixPosition(matrix).sub(at).dot(normal) > 0)
        }
        active.getColorAt(0, tint)
        assert.equal((critical ? tint.b : tint.r) > 2, !reduced)
        for (let frame = 1; frame < 180; frame++) fx.update(m, 1 / 60, reduced)
        active.getColorAt(0, tint)
        assert.ok(Math.max(tint.r, tint.b) < 2)
        const verts = active.geometry.attributes.position
        for (let i = 0; i < active.count; i++) {
          active.getMatrixAt(i, matrix)
          for (let j = 0; j < verts.count; j++)
            assert.ok(position.fromBufferAttribute(verts, j).applyMatrix4(matrix).y >= -1e-6)
        }
        fx.clear()
        assert.equal(active.visible, false)
        assert.equal(active.count, 0)
      }
    }
  }
})

test('the telescopic sight reuses only the reflection from its own main view', async () => {
  const { mainReflection } = await pureHelper('floor-reflection')
  const calls = []
  const floor = {
    onBeforeRender(renderer, scene, camera, geometry, shader) {
      assert.equal(this, floor)
      calls.push([renderer, scene, camera.name, geometry, shader])
    },
  }
  const render = mainReflection(floor)
  for (const name of ['entry', 'strike', 'turn']) {
    render('device', 'world', { name, userData: {} }, 'road', 'wet')
    render('device', 'world', { name: 'scope', userData: { scopeView: true } }, 'road', 'wet')
  }
  assert.deepEqual(calls, ['entry', 'strike', 'turn'].map(name => ['device', 'world', name, 'road', 'wet']))
})

test('the boarding medic supports the passenger without sliding down the sleeve', async () => {
  const { Matrix4, Vector3 } = await import('three')
  const { scene, crew } = await loadHallCrew()
  const medic = scene.getObjectByName('Responder2')
  const arm = scene.getObjectByName('Boarding2').skeleton.getBoneByName('ArmA')
  // Three contact points on the back of the Blender sleeve, in ArmA space.
  // Keep the palm, fingertips and thumb at the fabric as both walkers climb.
  const targets = new Map([
    ['CrewPalmB', new Vector3(-0.0202, -0.1361, -0.0786)],
    ['CrewTipsB', new Vector3(0.0187, -0.1302, -0.077)],
    ['CrewThumbB', new Vector3(-0.037, -0.129, -0.071)],
  ])
  const glove = []
  const ids = medic.geometry.attributes.skinIndex
  for (let i = 0; i < ids.count; i++) {
    const target = targets.get(medic.skeleton.bones[ids.getX(i)].name)
    if (target) glove.push({ i, target, last: new Vector3(), hold: new Vector3() })
  }
  const m = new Mission('standard', 3)
  Object.assign(m, { status: 'won', freedom: 2 })
  const local = new Matrix4(), point = new Vector3()
  let holding = false
  for (let frame = 0; frame <= 426; frame++) {
    const t = frame / 60
    crew.update(m, 1 / 60, 7.3 + t, 7.3 + t, 0, t)
    if (t < 4.2) continue
    scene.updateMatrixWorld(true)
    local.copy(arm.matrixWorld).invert()
    const braced = t >= 5.21 && t <= 6.29
    const touched = new Set()
    let travel = 0, slip = 0
    for (const { i, target, last, hold } of glove) {
      medic.getVertexPosition(i, point).applyMatrix4(medic.matrixWorld)
      if (t > 4.2) travel = Math.max(travel, point.distanceToSquared(last))
      last.copy(point)
      if (!braced) continue
      point.applyMatrix4(local)
      if (point.distanceToSquared(target) < 0.003 ** 2) touched.add(target)
      if (!holding) hold.copy(point)
      slip = Math.max(slip, point.distanceToSquared(hold))
    }
    if (braced) {
      holding = true
      assert.equal(touched.size, targets.size, 'contact at ' + t)
      assert.ok(slip < 0.001 ** 2, JSON.stringify({ t, slip }))
    }
    assert.ok(travel < 0.055 ** 2, JSON.stringify({ t, travel }))
  }
})

test('the passenger looks up and answers the medic inside the boarding shot on desktop and mobile', async () => {
  const { Vector3 } = await import('three')
  const { scene, crew } = await loadHallCrew(true)
  assert.equal(crew.portraits, true)
  const { directDeparture, cameras, check } = await shotSetup()
  const actor = name => scene.getObjectByName(name).skeleton
  const patient = actor('Boarding2'), medic = actor('Responder2')
  const pupil = new Vector3(), sight = new Vector3()
  const m = new Mission('standard', 3)
  Object.assign(m, { status: 'won', freedom: 2 })
  for (let i = 0; i <= 8 * 60; i++) {
    const t = i / 60
    crew.update(m, 1 / 60, 7.3 + t, 7.3 + t, 0, t)
    if (t < 5.25 || t >= 6.89) continue
    scene.updateMatrixWorld(true)
    for (const camera of cameras) {
      const distance = directDeparture(camera, 3, t / 8, false, true)
      assert.ok(distance > 1 && distance < 1.3)
      const faces = [medic, patient].map(cast => {
        const head = cast.getBoneByName('Head')
        return pupil.set(0, 0.121, 0.106).applyMatrix4(head.matrixWorld).toArray()
      })
      check(camera, ...faces)
      // Negative Z is the bus interior. Only the close shot looks out.
      assert(camera.getWorldDirection(sight).z > 0.84)
      for (const [reduced, ready] of [[true, true], [false, false]]) {
        assert.equal(directDeparture(camera, 3, t / 8, reduced, ready), 0)
        assert(camera.getWorldDirection(sight).z < -0.7)
      }
    }
    if (t === 5.8) {
      assert(patient.getBoneByName('Gaze').position.x < -0.002)
      assert(patient.getBoneByName('Head').getWorldDirection(sight).x > 0.67)
      assert(medic.getBoneByName('Head').getWorldDirection(sight).x < -0.61)
    }
    if (i === 370) assert(patient.getBoneByName('Eyes').scale.y < 0.01)
    if (i === 381) assert(patient.getBoneByName('Eyes').scale.y > 0.84)
  }
  assert.equal((await loadHallCrew()).crew.portraits, false)
})

test('collapse shots keep the magazine ends and the three landing centres in frame', async () => {
  const { directCollapse } = await shotSetup()
  const { PerspectiveCamera, Vector3 } = await import('three')
  for (const aspect of [390 / 844, 4 / 3, 16 / 9, 21 / 9]) {
    for (const reduced of [true, false]) {
      const m = woundedWarden(2)
      const camera = new PerspectiveCamera(66, aspect, 0.04, 200)
      const check = (x, y, z) => {
        const v = new Vector3(x, y, z).project(camera)
        assert(Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.87 && v.z < 1, JSON.stringify({ v, aspect, t: m.collapseAge }))
      }
      for (let frame = 0; frame < 254; frame++) {
        m.tick(controls(), 1 / 60)
        directCollapse(camera, m, reduced)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        if (m.collapseAge < 1.85) {
          const b = m.boss
          for (const side of [-1, 1]) check(b.x + side * 2.5, b.y + 3, b.z + 1)
        }
        if (m.collapseAge >= 3.67) {
          for (const [x, z, , y] of bridgeSteps) check(x, y, z)
        }
      }
    }
  }
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

async function source(name) {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
}

const { Mission, Checkpoints, controls, mountedPod, podRadius, podRemaining, point } = await source('mission')
const ambushes = [[3, 1], [3, 2], [4, 2], [4, 3], [4, 4]]
const sounds = m => m.events.filter(e => e.type === 'sound' && e.name.startsWith('pod')).map(e => e.name)
const step = (m, dt = 1 / 120, input = {}) => m.tick(Object.assign(controls(), input), dt)
function aim(m, p) {
  const x = p.x - m.player.x, z = p.z - m.player.z
  m.yaw = Math.atan2(x, -z)
  m.pitch = Math.atan2(p.y - m.player.y, Math.hypot(x, z))
}

// Preserve the campaign serial numbers. Only the formation test varies
// the entire flight, including the crossfire from supporting drones.
function wave(ch, index = 2, difficulty = 'standard', side = 1, dt = 1 / 120, formation) {
  const m = new Mission(difficulty, ch)
  const busZ = 36 - 17 * index
  const serial = ch === 3 ? (index === 1 ? 6 : 11) : 4 * index
  const end = formation?.end ?? 1
  const player = ch === 3 ? point(3 * side, 1.64, end * 6) : point(4 * side, 1.64, busZ + end * 4)
  Object.assign(m, {
    player, serial, enemies: [], busZ, freedom: 1, wave: index, nextWave: 0,
    sequence: formation?.seed ?? (side > 0 ? 287 : 1782),
    gateOpen: true, boots: ch === 4,
  })
  m.busBox.z1 = busZ - 3.5
  m.busBox.z2 = busZ + 3.5
  step(m, dt)
  const carriers = m.enemies.filter(e => e.carrier)
  assert.equal(carriers.length, 1)
  if (!formation) m.enemies = carriers
  return m
}

function launch(m, dt = 1 / 120) {
  const [carrier] = m.enemies
  while (!m.pods.length && m.time < 5) step(m, dt)
  const [p] = m.pods
  assert.ok(p, 'carrier ' + carrier.id + ' failed to deploy in chapter ' + m.chapter)
  assert.equal(p.source, carrier.id)
  assert.equal(p.aim, m.chapter === 3 ? 'crew' : 'bus')
  assert.deepEqual(p.from, mountedPod(carrier))
  assert.equal(carrier.carrier, false)
  assert.ok(carrier.cooldown >= podRemaining(p))
  return p
}

function clampPod(m) {
  const p = launch(m)
  m.enemies = []
  while (p.age < p.flight) step(m)
  return p
}

test('All five carrier ambushes have clear paths and one timed blast at 30, 60 and 120 Hz', () => {
  for (const [ch, index] of ambushes) {
    for (const difficulty of ['recruit', 'standard', 'veteran']) {
      for (const side of [-1, 1]) {
        for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
          const m = wave(ch, index, difficulty, side, dt)
          const p = launch(m, dt)
          const start = m.time, stop = m.busZ
          m.enemies = []
          m.nextWave = 0
          while (m.pods.length && m.time - start < 9) {
            assert.equal(m.hostageHP + m.busHP, 200)
            assert.equal(m.wave, index + 1)
            assert.equal(m.freedom, 1)
            assert.equal(m.busZ, stop)
            if (p.age >= p.flight) assert.deepEqual(point(p.x, p.y, p.z), p.to)
            for (const b of m.walls) {
              const clearance = Math.max(b.x1 - p.x, p.x - b.x2, b.z1 - p.z, p.z - b.z2, b.y1 - p.y, p.y - b.y2)
              assert.ok(clearance >= podRadius, 'pod crossed cover')
            }
            step(m, dt)
          }
          assert.ok(Math.abs(m.time - start - p.flight - p.fuse) <= dt + 1e-8)
          assert.deepEqual(sounds(m), ['podLaunch', 'podClamp', ...Array(7).fill('podTick'), 'podBlast'])
          assert.equal(m.busHP, ch === 4 ? 100 - 18 * m.config.damage : 100)
          assert.equal(m.hostageHP, ch === 3 ? 100 - 20 * m.config.damage : 100)
          assert.equal(m.hp, 100)
          assert.equal(m.disarmed, 0)
          assert.ok(m.podResult < 0)
          step(m, dt)
          if (ch === 4) assert.ok(m.busZ < stop)
          else if (index === 2) assert.equal(m.freedom, 2)
          else assert.equal(m.wave, 3)
        }
      }
    }
  }
})

test('Mounted shell breaks lock and stuns the carrier without damaging or killing the drone', () => {
  const m = wave(3, 1)
  const [e] = m.enemies
  while (!e.target && m.time < 2) step(m)
  assert.ok(e.attacksHostages)
  m.player = point(e.x, 1.64, e.z - 4)
  aim(m, mountedPod(e))
  step(m, 1 / 120, { fire: true })
  assert.equal(e.carrier, false)
  assert.ok(e.stun > 1.6)
  assert.equal(e.target, null)
  assert.equal(e.hp, e.maxHp)
  assert.equal(m.hits, 1)
  assert.equal(m.score, 225)
  assert.equal(m.disarmed, 1)
  for (let i = 0; i < 600; i++) step(m)
  assert.deepEqual(sounds(m), ['podBreak'])
})

test('A flying pod survives its launcher but can be intercepted with either firearm', () => {
  for (const weapon of ['pistol', 'rifle']) {
    const m = wave(4)
    const p = launch(m)
    m.enemies = []
    m.weapon = m.selected = weapon
    while (p.age < p.flight * 0.7) step(m)
    aim(m, p)
    step(m, 1 / 120, { fire: true })
    assert.equal(m.hits, 1)
    assert.equal(m.score, 200)
    assert.equal(m.pods.length, 0)
    assert.equal(m.events.find(e => e.pod)?.pod.safe, true)
    assert.deepEqual(sounds(m), ['podLaunch', 'podBreak'])
  }
})

test('Latched pods accept rifle, pistol, slash, thrust and EMP, then stop warning', () => {
  for (const tool of ['rifle', 'pistol', 'slash', 'stab', 'emp']) {
    const m = wave(4)
    const p = clampPod(m)
    while (p.age < p.flight + 0.94) step(m)
    m.player = point(p.x + 1.68, 1.64, p.z)
    aim(m, p)
    const knife = tool === 'slash' || tool === 'stab'
    if (tool === 'emp') m.bombs.push({ p: { ...m.player }, v: point(0, 0, 0), life: 0 })
    else m.weapon = m.selected = knife ? 'knife' : tool
    step(m, 1 / 120, { thrust: tool === 'stab', fire: tool !== 'stab' && tool !== 'emp' })
    for (let i = 0; i < 50; i++) step(m)
    assert.equal(m.disarmed, 1, tool)
    assert.equal(m.score, 125, tool)
    assert.ok(m.podResult > 0)
    for (let i = 0; i < 440; i++) step(m)
    assert.equal(m.busHP, 100)
    assert.deepEqual(sounds(m), ['podLaunch', 'podClamp', 'podTick', 'podBreak'])
  }
})

test('A solid obstacle blocks launch, rifle, knife and the disabling pulse', () => {
  const m = wave(4)
  const [e] = m.enemies
  assert.ok(m.podApproach(e, true))
  m.walls.push({ x1: -10, x2: 10, y1: 0, y2: 6, z1: e.z + 3, z2: e.z + 4 })
  assert.equal(m.podApproach(e, true), undefined)
  m.walls.pop()
  const p = clampPod(m)
  m.player = point(p.x + 1.9, 1.64, p.z)
  m.walls.push({ x1: p.x + 0.7, x2: p.x + 1.1, y1: 0, y2: 6, z1: p.z - 2, z2: p.z + 2 })
  aim(m, p)
  step(m, 1 / 120, { fire: true })
  assert.equal(m.disarmed, 0)
  m.selected = m.weapon = 'knife'
  step(m, 1 / 120, { thrust: true })
  for (let i = 0; i < 45; i++) step(m)
  assert.equal(m.disarmed, 0)
  m.bombs.push({ p: { ...m.player }, v: point(0, 0, 0), life: 0 })
  step(m)
  assert.equal(m.disarmed, 0)
  assert.equal(m.pods[0], p)
})

test('Nearer drone takes the bullet and prevents scoring through its hull', () => {
  const m = wave(4)
  const p = clampPod(m)
  m.player = point(p.x + 4.2, 1.64, p.z)
  m.spawn(p.x + 2, p.z)
  const [e] = m.enemies
  e.y = 1.76
  aim(m, p)
  step(m, 1 / 120, { fire: true })
  assert.equal(m.hits, 1)
  assert.ok(e.hp < e.maxHp)
  assert.equal(m.pods[0], p)
  assert.equal(m.disarmed, 0)
})

test('A pending blast reserves the same objective but does not block attacks on the player', () => {
  for (const ch of [3, 4]) {
    const m = wave(ch)
    const [e] = m.enemies
    const p = launch(m)
    const eta = m.windup(e, ch === 3, ch === 4)
    p.age = p.flight + p.fuse - eta
    assert.equal(m.clearToLock(e, p.aim), false)
    assert.equal(m.clearToLock(e, 'player'), true)
    p.age += 0.4
    assert.equal(m.clearToLock(e, p.aim), true)
  }
})

test('Checkpoints cannot save a live fuse, replay an award or inherit a fatal blast', () => {
  for (const ch of [3, 4]) {
    const m = wave(ch)
    const checkpoints = new Checkpoints()
    const p = clampPod(m)
    checkpoints.capture(m)
    assert.equal(checkpoints.available, false)
    m.player = point(p.x + 1.8, 1.64, p.z)
    aim(m, p)
    step(m, 1 / 120, { fire: true })
    checkpoints.capture(m)
    const restored = checkpoints.restore(ch, 'standard')
    assert.equal(restored.disarmed, 1)
    assert.equal(restored.podResult, 0)
    assert.equal(restored.pods.length, 0)
    assert.equal(restored.podLoss, false)
    assert.equal(restored.score, 125)
    assert.deepEqual(sounds(restored), [])
  }
})

test('The loss screen distinguishes a lethal pod from later damage to the same objective', () => {
  for (const ch of [3, 4]) {
    const key = ch === 3 ? 'hostageHP' : 'busHP'
    for (const lethal of [false, true]) {
      const m = wave(ch)
      const p = clampPod(m)
      if (lethal) m[key] = 1
      p.age += podRemaining(p) - 0.001
      step(m)
      assert.equal(m.status, lethal ? 'lost' : 'playing')
      assert.equal(m.podLoss, lethal)
      if (!lethal) {
        m[key] = 0
        step(m)
        assert.equal(m.status, 'lost')
        assert.equal(m.podLoss, false)
      }
    }
  }
})

test('The detour guides a runner around either end of the bus and clears as soon as a shot opens', () => {
  for (const index of [2, 3, 4]) {
    for (const dz of [-4, -2, 0, 2, 4]) {
      const m = wave(4, index, 'veteran', -1)
      const p = clampPod(m)
      m.player = point(-4, 1.64, m.busZ + dz)
      const start = m.time
      assert.ok(m.podDetour)
      while (m.podDetour && m.time - start < 2.4) {
        const corner = m.podDetour
        assert.equal(corner.z < m.busZ, dz <= 0)
        aim(m, corner)
        step(m, 1 / 120, { sprint: true, forward: 1 })
        assert.ok(Math.abs(m.player.x) >= 1.63 || Math.abs(m.player.z - m.busZ) >= 3.83)
      }
      assert.equal(m.podDetour, undefined)
      assert.ok(m.canSee(m.player, p))
      aim(m, p)
      step(m, 1 / 120, { fire: true })
      for (let frame = 0; frame < 16; frame++) step(m)
      assert.equal(m.disarmed, 1)
    }
  }
})

test('Supporting fire never lands on the protected target within 200 ms of the pod blast', () => {
  const trials = process.env.BLACKOUT_STRESS === '1' ? 40 : 4
  for (const [ch, index] of ambushes) {
    for (const difficulty of ['recruit', 'standard', 'veteran']) {
      for (let i = 0; i < trials; i++) {
        const m = wave(ch, index, difficulty, i % 2 ? 1 : -1, 1 / 60, {
          seed: 1330057 * (i + 1),
          end: i % 4 < 2 ? 1 : -1,
        })
        const target = ch === 3 ? 'hostageHP' : 'busHP'
        const hits = []
        let blast
        // Leave the squad untouched. Refill only the player's health so
        // an interceptor cannot terminate the observation prematurely.
        while (m.time < 11 && (blast === undefined || m.time - blast < 0.6)) {
          assert.equal(m.status, 'playing')
          m.events.length = 0
          m.hp = 100
          const before = m[target]
          step(m, 1 / 60)
          const lost = before - m[target]
          if (m.events.some(e => e.name === 'podBlast')) {
            assert.equal(blast, undefined)
            assert.ok(Math.abs(lost - (ch === 3 ? 20 : 18) * m.config.damage) < 1e-6)
            blast = m.time
          } else if (lost) hits.push(m.time)
        }
        assert.ok(blast > 0)
        assert.ok(hits.some(t => t < blast))
        assert.ok(hits.every(t => Math.abs(t - blast) >= 0.2 - 1e-6))
      }
    }
  }
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { Group } from 'three'
import ts from 'typescript'

// Exercise the same attack meshes and controller as the bridge. Node has
// no browser preferences or model downloads, so use the fallback rocket.
const url = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
const imports = { './asset': url('export async function model() {}') }
for (const name of ['mission', 'bridge-mesh', 'salvo', 'bridge-shock', 'bridge-wave', 'bridge-induction', 'bridge-attacks']) {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const media = name === 'bridge-attacks' ? 'const matchMedia = () => ({ matches: false })\n' : ''
  imports['./' + name] = url(media + outputText.replace(/from (['"])([^'"]+)\1/g, (_, quote, path) =>
    'from ' + JSON.stringify(imports[path] ?? import.meta.resolve(path))))
}
const { Mission, bridgeSteps, controls, point, pressJump, waveClearance, waveLead, waveSpeed } = await import(imports['./mission'])
const { createAttacks } = await import(imports['./bridge-attacks'])

function encounter() {
  const m = new Mission('standard', 5)
  m.enemies = [m.boss]
  m.bossPhase = 1
  m.boss.cooldown = 10
  m.nextMissiles = m.nextPulse = Infinity
  m.player = point(-3, 1.64, 7)
  const group = new Group()
  const rig = createAttacks(group)
  const surfaces = group.children.filter(o => o.material.uniforms?.command)
  const state = surfaces[0].material.uniforms
  const draw = (safe = false) => {
    rig.update(m, safe)
    const live = group.children.filter(o => o.visible)
    assert.ok(live.length <= 5)
    for (const surface of surfaces) {
      assert.equal(surface.visible, m.waveZ !== null || m.waveCharge > 0)
      assert.equal(surface.material.uniforms.command.value, state.command.value)
    }
    return live
  }
  return { m, state, surfaces, draw }
}

test('the projected jump instruction follows the moving player and the actual boot charge', () => {
  for (const hz of [30, 60, 120]) for (const yaw of [0, Math.PI]) {
    const { m, state, draw } = encounter()
    m.waveZ = -4
    m.yaw = yaw
    const input = { ...controls(), forward: 1, sprint: true }
    m.tick(input, 1 / hz)
    draw()
    assert.equal(state.command.value, yaw === 0 ? 1 : 0)
    input.forward = 0
    const seen = state.command.value ? [state.command.value] : []
    let launch = -1
    for (let i = 0; i < hz * 2; i++) {
      input.jump = launch < 0 ? m.surgeETA < 0.6 : i === launch + Math.round(hz * 0.2)
      if (input.jump && launch < 0) launch = i
      m.tick(input, 1 / hz)
      draw()
      const command = state.command.value
      if (command !== seen.at(-1)) seen.push(command)
      assert.equal(state.front.value, m.waveZ + waveLead)
      if (m.boosted || m.surgeResult) assert.equal(command, 0)
      else if (command) assert.equal(command, m.grounded ? 1 : 2)
    }
    assert.deepEqual(seen, [1, 2, 0])
    assert.equal(m.surgeResult, 'clear')
    assert.equal(m.hp, 100)
    assert(m.grounded)
  }
})

test('the current stays below the safe landings and never signals another jump from them', () => {
  const { m, state, draw, surfaces } = encounter()
  m.bossPhase = 2
  for (const step of bridgeSteps) m.dropSpan(step, true)
  for (const [i, [x, z, , h]] of bridgeSteps.entries()) {
    m.support = m.steps[i]
    m.player = point(x, h + 1.64, z)
    m.height = h
    m.waveZ = z - 6
    draw()
    assert(m.waveETA < 0.86)
    assert.equal(state.command.value, 0)
    assert.equal(state.crown.value, waveClearance)
    assert.ok(state.crown.value < h)
    const body = surfaces.find(o => o.position.z === state.front.value && o.geometry.attributes.position.count > 4)
    const p = body.geometry.attributes.position
    const rim = Array.from({ length: p.count }, (_, j) => j).filter(j => Math.abs(p.getY(j) - waveClearance) < 1e-6)
    assert.equal(rim.length, 2)
    for (const j of rim) assert.ok(Math.abs(body.position.z + p.getZ(j) - state.front.value) < 1e-6)
  }
})

test('reduced flashes retain the jump cue without spray and reset on cancellation', () => {
  const { m, state, draw, surfaces } = encounter()
  assert.equal(draw().length, 0)
  m.waveCharge = 0.5
  assert.equal(draw().length, surfaces.length)
  assert.equal(state.command.value, 0)
  m.waveZ = -4
  m.waveCharge = 0
  m.time = 5
  assert.ok(draw().length > surfaces.length)
  assert.equal(draw(true).length, surfaces.length)
  assert.equal(state.time.value, 0)
  assert.equal(state.command.value, 1)
  assert.ok(state.intensity.value < 1)
  m.dropOrdnance()
  assert.equal(draw().length, 0)
})

test('following the surge cue works from very quick taps through a deliberate second press', () => {
  for (const hz of [15, 24, 30, 45, 60, 90, 120, 144]) {
    const steps = Math.ceil(100 / hz)
    for (const yaw of [0, Math.PI / 2, Math.PI]) {
      for (const reaction of [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3]) {
        for (const gap of [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35]) {
          const m = new Mission('standard', 5)
          m.enemies = []
          m.bossPhase = 1
          m.boss.cooldown = 10
          m.nextMissiles = m.nextPulse = Infinity
          m.player = point(-1.8, 1.64, 7)
          m.yaw = yaw
          m.waveZ = m.player.z - waveLead - (waveSpeed + Math.cos(yaw) * 7.3) * 1.2
          const input = { ...controls(), forward: 1, sprint: true }
          let launch = Infinity
          for (let frame = 0; frame < hz * 2 && !m.surgeResult; frame++) {
            // Establish actual movement before sampling the first cue.
            if (frame && !Number.isFinite(launch) && m.surgeETA < 0.86) launch = frame + Math.round(reaction * hz)
            if (frame === launch) pressJump(input)
            if (frame === launch + Math.round(gap * hz)) pressJump(input)
            for (let j = 0; j < steps; j++) m.tick(input, 1 / (hz * steps))
          }
          assert.equal(m.surgeResult, 'clear', JSON.stringify({ hz, yaw, reaction, gap }))
          assert.equal(m.hp, 100)
          assert.equal(m.events.filter((e) => e.name === 'boost').length, 1)
        }
      }
    }
  }
})

function flight() {
  const m = new Mission('standard', 5)
  m.enemies = []
  m.player = point(-1.8, 1.64, 7)
  const keys = controls()
  const advance = (ticks) => {
    for (let i = 0; i < ticks; i++) m.tick(keys, 0.005)
  }
  return { m, keys, advance }
}

test('a faster tap retains less height than a boost at the apex and never adds a third impulse', () => {
  let previous = 0
  for (const ticks of [0, 8, 30, 64]) {
    const { m, keys, advance } = flight()
    pressJump(keys)
    advance(ticks)
    pressJump(keys)
    advance(5)
    const speed = m.velocity
    pressJump(keys)
    advance(1)
    assert(m.velocity < speed && m.boosted)
    for (let i = 0; i < 110 && m.velocity > 0; i++) advance(1)
    assert(m.height > 2 && m.height < 2.52 && m.height > previous)
    previous = m.height
  }
})

test('a late takeoff request survives only a short descent and requires a real landing', () => {
  for (const action of ['chain', 'too early', 'crouch', 'reset']) {
    const { m, keys, advance } = flight()
    pressJump(keys)
    advance(38)
    pressJump(keys)
    for (let j = 0; j < 340 && (m.velocity >= 0 || m.height > (action === 'too early' ? 1.1 : 0.35)); j++) advance(1)
    assert(m.boosted && m.velocity < 0)
    const boostAt = m.boostAt
    pressJump(keys)
    advance(1)
    assert(m.boosted && m.velocity < 0)
    if (action === 'crouch') keys.crouch = true
    if (action === 'reset') Object.assign(keys, controls())
    for (let i = 0; i < 60 && !m.grounded; i++) advance(1)
    assert(m.grounded && m.landedAt === m.time)
    assert(m.landingSpeed > 7)
    assert(m.landedAt > boostAt && m.jumpedAt < m.landedAt)
    advance(1)
    assert.equal(m.grounded, action !== 'chain')
    assert.equal(keys.landingBuffer, 0)
    assert.equal(m.boostAt, boostAt)
    assert(!m.boosted)
  }
})

test('flight eases out footsteps, reacts to impact once and clears all weight on recovery', () => {
  const { m, keys, advance } = flight()
  assert.equal(m.jumpLoad, 0)
  pressJump(keys)
  advance(10)
  assert(m.jumpLoad > 0.4)
  pressJump(keys)
  advance(15)
  assert(m.strideWeight < 0.08 && m.jumpLoad > 0.9)
  m.reducedMotion = true
  assert.equal(m.jumpLoad, 0)
  m.reducedMotion = false
  for (let i = 0; i < 260 && m.velocity > -4; i++) advance(1)
  assert(m.jumpLoad < 0)
  m.nextStep = -1
  for (let i = 0; i < 200 && !m.grounded; i++) advance(1)
  const contact = m.landedAt
  assert(m.grounded && contact === m.time)
  advance(10)
  assert(m.jumpLoad > 0.8)
  assert.equal(m.events.filter((e) => e.name === 'step').length, 1)
  const copy = m.checkpointCopy()
  assert.equal(copy.jumpLoad, 0)
  assert.equal(copy.landedAt, -Infinity)
  advance(225)
  assert.equal(m.jumpLoad, 0)
  assert.equal(m.landedAt, contact)
  assert(m.strideWeight > 0.999)
})

function crossfire(x, z, difficulty = 'standard') {
  const m = new Mission(difficulty, 5)
  m.enemies = []
  m.bossPhase = 1
  m.power = 2
  m.boss.cooldown = 99
  m.nextMissiles = m.nextPulse = Infinity
  m.player = point(x, 1.64, z)
  return m
}

const stress = process.env.BLACKOUT_STRESS === '1'
const rates = [30, 60, 120]

test('a blocked sprint can resume over cover without losing the two-tap window', () => {
  const offsets = stress ? [-0.3, -0.1, 0, 0.1, 0.2, 0.3] : [-0.3, 0, 0.3]
  for (const hz of rates) for (const knife of [false, true]) for (const sign of [-1, 1]) {
    const steps = Math.ceil(100 / hz)
    const speed = sign * 7.3 * (knife ? 1.13 : 1)
    for (const delay of stress ? [0.14, 0.2, 0.25] : [0.2]) {
      for (const spacing of stress ? [0.13, 0.21, 0.26] : [0.21]) for (const offset of offsets) {
        const z = (sign > 0 ? 21.88 : 20.12) + speed * (0.44 + offset)
        const m = crossfire(-2, z)
        m.yaw = sign > 0 ? 0 : Math.PI
        if (knife) m.weapon = m.selected = 'knife'
        m.waveZ = z - waveLead - (waveSpeed + speed) * 1.3
        const input = { ...controls(), forward: 1, sprint: true }
        let launch = Infinity
        for (let f = 0; f < hz * 4 && !m.surgeResult; f++) {
          if (f && m.surgeCommand === 1 && !Number.isFinite(launch)) {
            assert.ok(m.evasion.eta < m.evasion.lead)
            launch = f + Math.round(delay * hz)
          }
          input.jump = f === launch || f === launch + Math.round(spacing * hz)
          for (let j = 0; j < steps && !m.surgeResult; j++) m.tick(input, 1 / (hz * steps))
        }
        assert.equal(m.surgeResult, 'clear', JSON.stringify({ hz, knife, sign, delay, spacing, offset }))
        assert.equal(m.hp, 100)
      }
    }
  }
})

test('after a premature boost braking can save a retreat, but only on player input', () => {
  for (const brake of [true, false]) {
    const m = crossfire(-1.8, 7)
    m.yaw = Math.PI
    m.waveZ = m.player.z - waveLead - (waveSpeed - 7.3) * 1.3
    const input = { ...controls(), forward: 1, sprint: true }
    for (let f = 0; f < 240 && !m.surgeResult; f++) {
      input.jump = f === 1 || f === 25
      if (brake && f > 43) input.forward = 0
      m.tick(input, 1 / 120)
      if (!f) assert.equal(m.evasion.pace, 'run')
      if (f === 25 || f === 43) assert.equal(m.evasion.pace, 'stop')
    }
    assert.equal(m.surgeResult, brake ? 'clear' : 'hit')
    assert.equal(m.evasion.pace, undefined)
  }
})

test('concurrent tracking shots leave an escape route without sharp cue reversals', () => {
  const positions = [[0, -24], [-2, 8], [0, 8], [7, -6], [-4, 16], [5, 1], [3, 37], [-2, 23],
    [2, 19], [7, 16], [-8, -2], [3, 32]]
  for (const hz of stress ? rates : [60]) for (const difficulty of ['recruit', 'standard', 'veteran']) {
    const steps = Math.ceil(100 / hz)
    for (const [x, z] of stress ? positions : positions.slice(0, 2)) for (let rot = 0; rot < 8; rot++) {
      const m = crossfire(x, z, difficulty)
      m.nextPulse = 1.1
      m.nextMissiles = 0.35
      m.boss.cooldown = 1
      m.yaw = Math.PI * rot / 4
      const input = controls()
      const id = JSON.stringify({ hz, difficulty, x, z, rot })
      let run = Infinity, jump = Infinity, boost = Infinity, last
      for (let f = 0; f < hz * 9; f++) {
        const { pulse, eta, direction, lead, pace } = m.evasion
        if (pulse && eta < lead) {
          jump = Math.min(jump, m.time + 0.15)
          if (m.grounded && m.time >= jump) {
            input.jump = true
            boost = m.time + 0.2
          } else if (!m.boosted && m.time >= boost) input.jump = true
        }
        if (direction !== undefined) {
          assert.equal(pace, undefined, id)
          if (last !== undefined) assert.ok(Math.cos(last - direction) >= -0.61, id)
        }
        last = direction
        run = direction === undefined ? Infinity : Math.min(run, m.time + 0.15)
        input.right = m.time < run ? 0 : Math.round(Math.sin(direction))
        input.forward = m.time < run ? 0 : Math.round(Math.cos(direction))
        for (let j = 0; j < steps; j++) m.tick(input, 1 / (hz * steps))
      }
      assert.equal(m.hp, 100, id)
      assert.equal(m.surgeResult, 'clear', id)
    }
  }
})
